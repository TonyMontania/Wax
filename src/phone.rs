//! Wax on the phone: the Android app (android/) lists this library and plays or downloads its
//! songs, straight from this computer. At home it uses the local network; away from home, the
//! port that Wax asks the router to open (UPnP) or the computer's public IPv6 address. There's
//! no server in between.
//!
//! The key is only in the QR code: every request is signed with it (HMAC-SHA256, with the time and
//! a number used once), so it never travels and a copied request is useless.

use std::collections::HashMap;
use std::fs;
use std::net::{IpAddr, Ipv6Addr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tiny_http::{Request, Response, Server};

use crate::party::{global_ipv6, header, hex, hmac, local_ip, now_ms, random_hex, reply_json, same, serve_file, upnp_close, upnp_open};

const FIRST_PORT: u16 = 47_960;
const PAGE: &str = include_str!("phone.html");
/// How far apart the phone's clock and ours can be
const WINDOW_MS: u64 = 120_000;
/// Converted songs kept on disk
const KEEP: usize = 40;

/// A song, as the interface sends it. The phone gets everything but the path.
#[derive(Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PhoneSong {
    path: String,
    title: String,
    /// The English name, when it's shown with one
    shown: String,
    artist: String,
    /// Which album of the list
    album: usize,
    track: u32,
    disc: u32,
    duration: f64,
    size: u64,
    start_ms: u64,
    end_ms: u64,
}

#[derive(Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PhoneAlbum {
    title: String,
    shown: String,
    artist: String,
    year: u32,
    added: u64,
    genres: Vec<String>,
    /// Its first song, the name of its cached cover, and its title when it shares a folder with others
    path: String,
    cover: String,
    shared: Option<String>,
}

#[derive(Deserialize, Clone, Default)]
#[serde(default)]
pub struct PhoneList {
    name: String,
    /// Positions in the list of songs
    songs: Vec<usize>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct PhoneLibrary {
    songs: Vec<PhoneSong>,
    albums: Vec<PhoneAlbum>,
    playlists: Vec<PhoneList>,
    favorites: Vec<usize>,
    /// Look for lyrics on LRCLIB too (the interface's setting)
    #[serde(rename = "lyricsOnline")]
    lyrics_online: bool,
    /// Lyrics just downloaded are saved as .lrc / into the file (the interface's settings)
    #[serde(rename = "saveLrc")]
    save_lrc: bool,
    #[serde(rename = "embedLyrics")]
    embed_lyrics: bool,
    /// The language of album descriptions, or empty not to look for them; and the Last.fm key, if any
    about: String,
    lastfm: String,
}

#[derive(Default)]
struct Library {
    about: String,
    lastfm: String,
    lyrics_online: bool,
    save_lrc: bool,
    embed_lyrics: bool,
    version: String,
    json: String,
    songs: HashMap<String, PhoneSong>,
    albums: Vec<PhoneAlbum>,
}

/// The same song keeps its number from one day to the next: the phone names its downloads with it
fn song_id(s: &PhoneSong) -> String {
    use sha2::{Digest, Sha256};
    hex(&Sha256::digest(format!("{}#{}", s.path, s.start_ms))[..8])
}

fn shown<'a>(name: &'a str, original: &'a str) -> &'a str {
    if name.is_empty() {
        original
    } else {
        name
    }
}

fn ext_of(path: &str) -> String {
    Path::new(path).extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase()
}

impl Library {
    fn new(l: PhoneLibrary) -> Library {
        let ids: Vec<String> = l.songs.iter().map(song_id).collect();
        let pick = |v: &[usize]| -> Vec<&String> { v.iter().filter_map(|&i| ids.get(i)).collect() };
        let songs: Vec<Value> = l
            .songs
            .iter()
            .zip(&ids)
            .map(|(s, id)| json!({ "id": id, "t": shown(&s.shown, &s.title), "o": if s.shown.is_empty() { "" } else { &s.title }, "a": s.artist, "al": s.album, "n": s.track, "d": s.disc, "s": s.duration.round(), "b": s.size, "x": ext_of(&s.path), "from": s.start_ms, "to": s.end_ms }))
            .collect();
        let albums: Vec<Value> = l.albums.iter().map(|a| json!({ "t": shown(&a.shown, &a.title), "a": a.artist, "y": a.year, "g": a.genres, "added": a.added })).collect();
        let lists: Vec<Value> = l.playlists.iter().map(|p| json!({ "name": p.name, "songs": pick(&p.songs) })).collect();
        let body = json!({ "songs": songs, "albums": albums, "playlists": lists, "favorites": pick(&l.favorites) }).to_string();
        let version = {
            use sha2::{Digest, Sha256};
            hex(&Sha256::digest(body.as_bytes())[..8])
        };
        Library {
            about: l.about,
            lastfm: l.lastfm,
            lyrics_online: l.lyrics_online,
            save_lrc: l.save_lrc,
            embed_lyrics: l.embed_lyrics,
            version,
            json: body,
            songs: ids.into_iter().zip(l.songs).collect(),
            albums: l.albums,
        }
    }
}

struct Shared {
    key: Vec<u8>,
    lib: Mutex<Library>,
    /// Where the phone can find us: local, IPv6, internet
    addrs: Mutex<Vec<String>>,
    seen: Mutex<HashMap<String, Instant>>,
    strikes: Mutex<HashMap<IpAddr, (u32, Instant)>>,
    stop: AtomicBool,
}

struct Running {
    shared: Arc<Shared>,
    servers: Vec<Arc<Server>>,
    port: u16,
    away: bool,
}

static RUNNING: Mutex<Option<Running>> = Mutex::new(None);
static APP: OnceLock<AppHandle> = OnceLock::new();

#[derive(Serialize)]
pub struct PhoneInfo {
    url: String,
    key: String,
    qr: String,
}

fn info(port: u16, key: &str) -> PhoneInfo {
    let url = format!("http://{}:{port}/#{key}", local_ip());
    PhoneInfo { qr: crate::remote::qr_svg(&url), url, key: key.to_string() }
}

/// `key`: the one phones already have, or empty for a new one. `away`: also from outside the
/// home (asks the router to open the port, and says how it went with a `phone` event).
#[tauri::command]
pub fn phone_start(app: AppHandle, key: String, away: bool) -> Result<PhoneInfo, String> {
    phone_stop();
    let _ = APP.set(app.clone());
    let info = start(key, away)?;
    if away {
        let g = RUNNING.lock().unwrap();
        let r = g.as_ref().ok_or("stopped")?;
        let (shared, port) = (r.shared.clone(), r.port);
        thread::spawn(move || keep_open(&shared, port, |v| drop(app.emit("phone", v))));
    }
    Ok(info)
}

/// Opens the port on the router and renews it every hour (it also notices a new address)
fn keep_open(shared: &Shared, port: u16, emit: impl Fn(Value)) {
    while !shared.stop.load(Ordering::Relaxed) {
        let v4 = upnp_open(port, "Wax: phone");
        if shared.stop.load(Ordering::Relaxed) {
            if v4.is_ok() {
                upnp_close(port);
            }
            return;
        }
        let v6 = global_ipv6();
        let mut addrs = vec![format!("{}:{port}", local_ip())];
        addrs.extend(v4.iter().map(|ip| format!("{ip}:{port}")));
        addrs.extend(v6.map(|ip| format!("[{ip}]:{port}")));
        *shared.addrs.lock().unwrap() = addrs;
        emit(json!({ "ok": v4.is_ok(), "ipv6": v6.is_some(), "message": v4.err(), "port": port }));
        for _ in 0..3600 {
            if shared.stop.load(Ordering::Relaxed) {
                return;
            }
            thread::sleep(Duration::from_secs(1));
        }
    }
}

fn cache_dir() -> PathBuf {
    crate::data_dir().join("phone-cache")
}

fn start(key: String, away: bool) -> Result<PhoneInfo, String> {
    let valid = key.len() == 32 && key.bytes().all(|c| c.is_ascii_hexdigit());
    let key = if valid { key } else { random_hex(16) };
    // Both IPv4 and IPv6 (on Windows each needs its own socket), like Listen Together
    let (servers, port) = (FIRST_PORT..FIRST_PORT + 30)
        .find_map(|p| {
            let v6 = if away { Server::http(SocketAddr::from((Ipv6Addr::UNSPECIFIED, p))).ok() } else { None };
            let v4 = Server::http(("0.0.0.0", p)).ok();
            if v4.is_none() && (cfg!(windows) || v6.is_none()) {
                return None;
            }
            Some((v6.into_iter().chain(v4).map(Arc::new).collect::<Vec<_>>(), p))
        })
        .ok_or("No free port for the phone")?;
    let shared = Arc::new(Shared {
        key: unhex(&key),
        lib: Mutex::new(Library::default()),
        addrs: Mutex::new(vec![format!("{}:{port}", local_ip())]),
        seen: Mutex::new(HashMap::new()),
        strikes: Mutex::new(HashMap::new()),
        stop: AtomicBool::new(false),
    });
    let _ = fs::remove_dir_all(cache_dir());
    for server in &servers {
        let (server, shared) = (server.clone(), shared.clone());
        thread::spawn(move || {
            for req in server.incoming_requests() {
                let shared = shared.clone();
                thread::spawn(move || handle(req, &shared));
            }
        });
    }
    *RUNNING.lock().unwrap() = Some(Running { shared, servers, port, away });
    Ok(info(port, &key))
}

#[tauri::command]
pub fn phone_stop() {
    let Some(r) = RUNNING.lock().unwrap().take() else { return };
    r.shared.stop.store(true, Ordering::Relaxed);
    for s in &r.servers {
        s.unblock();
    }
    if r.away {
        thread::spawn(move || upnp_close(r.port));
    }
}

#[tauri::command]
pub async fn phone_library(library: PhoneLibrary) {
    let lib = Library::new(library);
    if let Some(r) = RUNNING.lock().unwrap().as_ref() {
        *r.shared.lib.lock().unwrap() = lib;
    }
}

fn unhex(s: &str) -> Vec<u8> {
    (0..s.len() / 2).filter_map(|i| u8::from_str_radix(&s[i * 2..i * 2 + 2], 16).ok()).collect()
}

/// What the phone signs: the address asked for, its time and a number it won't use again
fn signature(key: &[u8], url: &str, time: &str, once: &str) -> String {
    hex(&hmac(key, format!("{url}\n{time}\n{once}").as_bytes()))
}

fn authorize(req: &Request, sh: &Shared) -> Result<(), (u16, &'static str)> {
    let get = |k: &'static str| req.headers().iter().find(|h| h.field.equiv(k)).map(|h| h.value.as_str().to_string()).unwrap_or_default();
    let ip = req.remote_addr().map(|a| a.ip());
    let mut strikes = sh.strikes.lock().unwrap();
    strikes.retain(|_, (_, since)| since.elapsed() < Duration::from_secs(600));
    if ip.is_some_and(|ip| strikes.get(&ip).is_some_and(|(n, _)| *n >= 20)) {
        return Err((429, "blocked"));
    }
    let (time, once, sign) = (get("X-Wax-Time"), get("X-Wax-Once"), get("X-Wax-Sign"));
    if !same(&sign, &signature(&sh.key, req.url(), &time, &once)) {
        if let Some(ip) = ip {
            strikes.entry(ip).or_insert((0, Instant::now())).0 += 1;
        }
        return Err((403, "key"));
    }
    drop(strikes);
    if !time.parse::<u64>().is_ok_and(|t| now_ms().abs_diff(t) < WINDOW_MS) {
        return Err((403, "clock"));
    }
    let mut seen = sh.seen.lock().unwrap();
    seen.retain(|_, at| at.elapsed() < Duration::from_millis(WINDOW_MS * 2));
    if seen.insert(sign, Instant::now()).is_some() {
        return Err((403, "repeated"));
    }
    Ok(())
}

/// The app's installer, inside Wax: every kind of install and update brings it (docs/RELEASING.md)
const APK: &[u8] = include_bytes!("../android/Wax.apk");

fn handle(req: Request, sh: &Shared) {
    let url = req.url().to_string();
    let (path, query) = url.split_once('?').unwrap_or((&url, ""));
    let arg = |k: &str| query.split('&').filter_map(|p| p.split_once('=')).find(|(n, _)| *n == k).map(|(_, v)| v).unwrap_or("");
    match path {
        // The page the QR code opens: it hands the key to the app
        "/" => {
            let r = Response::from_string(PAGE).with_header(header("Content-Type", "text/html; charset=utf-8")).with_header(header("Cache-Control", "no-store"));
            let _ = req.respond(r);
            return;
        }
        "/wax.apk" => {
            let r = Response::from_data(APK)
                .with_header(header("Content-Type", "application/vnd.android.package-archive"))
                .with_header(header("Content-Disposition", "attachment; filename=\"Wax.apk\""));
            let _ = req.respond(r);
            return;
        }
        "/api/time" => return reply_json(req, 200, &json!({ "now": now_ms() })),
        _ => {}
    }
    if let Err((code, why)) = authorize(&req, sh) {
        return reply_json(req, code, &json!({ "error": why }));
    }
    let song = |id: &str| sh.lib.lock().unwrap().songs.get(id).cloned();
    match path {
        "/api/hello" => {
            let v = json!({ "version": sh.lib.lock().unwrap().version, "addrs": *sh.addrs.lock().unwrap() });
            reply_json(req, 200, &v)
        }
        "/api/library" => {
            let body = sh.lib.lock().unwrap().json.clone();
            let _ = req.respond(Response::from_string(body).with_header(header("Content-Type", "application/json")));
        }
        p if p.starts_with("/api/file/") => match song(&p[10..]) {
            Some(s) => match converted(&p[10..], &s, arg("q").parse().unwrap_or(0)) {
                Some(mp3) => serve_file(req, &mp3),
                None => serve_file(req, Path::new(&s.path)),
            },
            None => reply_json(req, 404, &json!({ "error": "gone" })),
        },
        p if p.starts_with("/api/cover/") => {
            let album = p[11..].parse::<usize>().ok().and_then(|i| sh.lib.lock().unwrap().albums.get(i).cloned());
            let size = if arg("s") == "640" { 640 } else { 300 };
            match album.and_then(|a| crate::covers::cover_file(Path::new(&a.path), size, a.shared, &a.cover)) {
                Some(f) => serve_file(req, &f),
                None => reply_json(req, 404, &json!({ "error": "none" })),
            }
        }
        p if p.starts_with("/api/about/") => {
            let (album, lang, lastfm) = {
                let lib = sh.lib.lock().unwrap();
                (p[11..].parse::<usize>().ok().and_then(|i| lib.albums.get(i).cloned()), lib.about.clone(), lib.lastfm.clone())
            };
            match album {
                Some(a) if !lang.is_empty() => reply_json(req, 200, &json!(crate::albuminfo::about(&a.artist, &a.title, &lang, &lastfm))),
                _ => reply_json(req, 200, &json!({})),
            }
        }
        p if p.starts_with("/api/lyrics/") => {
            let Some(s) = song(&p[12..]) else { return reply_json(req, 404, &json!({ "error": "gone" })) };
            let (album, online, save_lrc, embed) = {
                let lib = sh.lib.lock().unwrap();
                (lib.albums.get(s.album).map(|a| a.title.clone()).unwrap_or_default(), lib.lyrics_online, lib.save_lrc, lib.embed_lyrics)
            };
            // Inside a CUE sheet the file is the whole album: its lyrics aren't this song's
            let own = s.start_ms == 0 && s.end_ms == 0;
            let file = Path::new(if own { s.path.as_str() } else { "" });
            let again = arg("again") == "1";
            let lyrics = crate::lyrics::find_lyrics(file, &s.title, &s.artist, &album, s.duration, online || again, again);
            let text = lyrics.text().filter(|_| own);
            let done = match (arg("save"), text) {
                ("", Some(t)) if lyrics.fresh() && save_lrc => crate::lyrics::write_lrc(file, t),
                ("", _) => Ok(()),
                ("lrc", Some(t)) => crate::lyrics::write_lrc(file, t),
                // The interface does it: it knows if this computer is playing the song now
                ("embed", Some(t)) => APP.get().ok_or("closed".to_string()).and_then(|a| a.emit("phone-embed", json!({ "path": s.path, "text": t })).map_err(|e| e.to_string())),
                _ => Err("nothing to save".into()),
            };
            match done {
                Err(e) if !arg("save").is_empty() => reply_json(req, 500, &json!({ "error": e })),
                // Written into the file only when the phone finishes playing it: it says when
                _ => reply_json(req, 200, &json!({ "lyrics": lyrics, "own": own, "embed": embed && own && lyrics.fresh() && text.is_some() })),
            }
        }
        _ => reply_json(req, 404, &json!({ "error": "unknown" })),
    }
}

/* ───────────── Quality ───────────── */

/// The MP3 rate to convert a song to, or None to send the file as it is. `kbps` 0 = original.
/// Never makes a file bigger, and a song inside a CUE sheet isn't converted (its file is the album).
fn target(s: &PhoneSong, kbps: u32) -> Option<u32> {
    let ext = ext_of(&s.path);
    if s.start_ms > 0 || s.end_ms > 0 {
        return None;
    }
    let lossless = matches!(ext.as_str(), "flac" | "wav" | "aif" | "aiff" | "ape" | "wv" | "tta");
    // Android doesn't play these at all
    let foreign = matches!(ext.as_str(), "aif" | "aiff" | "ape" | "wv" | "tta");
    if kbps == 0 {
        return foreign.then_some(320);
    }
    let kbps = [128, 192, 256, 320].into_iter().find(|&k| k >= kbps).unwrap_or(320);
    let has = if s.duration > 0.0 { s.size as f64 * 8.0 / s.duration / 1000.0 } else { 0.0 };
    (lossless || has > kbps as f64 * 1.1).then_some(kbps)
}

fn converted(id: &str, s: &PhoneSong, kbps: u32) -> Option<PathBuf> {
    // One conversion per song at a time; whoever asks for the same one waits for it
    type Locks = Mutex<Vec<(PathBuf, Arc<Mutex<()>>)>>;
    static LOCKS: Locks = Mutex::new(Vec::new());
    let kbps = target(s, kbps)?;
    let to = cache_dir().join(format!("{id}-{kbps}.mp3"));
    let lock = {
        let mut all = LOCKS.lock().unwrap();
        let old = all.iter().position(|(p, _)| *p == to).map(|i| all.remove(i));
        let e = old.unwrap_or_else(|| (to.clone(), Arc::new(Mutex::new(()))));
        all.push(e.clone());
        while all.len() > KEEP {
            let (p, _) = all.remove(0);
            let _ = fs::remove_file(p);
        }
        e.1
    };
    let _one = lock.lock().unwrap_or_else(|e| e.into_inner());
    if to.is_file() {
        return Some(to);
    }
    // If it can't be converted, the original
    crate::library::encode_mp3(&s.path, &to, kbps).ok().map(|_| to)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn song(path: &str, size: u64) -> PhoneSong {
        PhoneSong { path: path.into(), title: "T".into(), artist: "A".into(), duration: 200.0, size, ..Default::default() }
    }

    #[test]
    fn quality() {
        let flac = song("a.flac", 25_000_000);
        let mp3 = song("a.mp3", 8_000_000); // 320 kbps
        assert_eq!(target(&flac, 0), None);
        assert_eq!(target(&flac, 320), Some(320));
        assert_eq!(target(&mp3, 0), None);
        assert_eq!(target(&mp3, 320), None); // already that small
        assert_eq!(target(&mp3, 128), Some(128));
        assert_eq!(target(&song("a.aiff", 1), 0), Some(320));
        assert_eq!(target(&PhoneSong { end_ms: 5000, ..flac }, 128), None);
    }

    #[test]
    fn signed_requests() {
        let dir = std::env::temp_dir().join(format!("wax-phone-{}", random_hex(4)));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("song.mp3");
        fs::write(&file, b"0123456789").unwrap();
        let i = start(String::new(), false).unwrap();
        let s = PhoneSong { duration: 0.0, ..song(&file.to_string_lossy(), 10) };
        let id = song_id(&s);
        tauri::async_runtime::block_on(phone_library(PhoneLibrary {
            songs: vec![s],
            albums: vec![PhoneAlbum { title: "Al".into(), ..Default::default() }],
            playlists: vec![PhoneList { name: "Mix".into(), songs: vec![0, 9] }],
            favorites: vec![0],
            ..Default::default()
        }));
        let base = i.url.split("/#").next().unwrap().replace(&local_ip().to_string(), "127.0.0.1");
        let key = unhex(&i.key);
        let agent = ureq::Agent::new_with_config(ureq::Agent::config_builder().http_status_as_error(false).build());
        let send = |url: &str, key: &[u8], time: u64, once: &str, range: Option<&str>| {
            let time = time.to_string();
            let mut r = agent.get(format!("{base}{url}")).header("X-Wax-Time", &time).header("X-Wax-Once", once).header("X-Wax-Sign", signature(key, url, &time, once));
            if let Some(v) = range {
                r = r.header("Range", v);
            }
            let r = r.call().unwrap();
            (r.status().as_u16(), r.into_body().read_to_string().unwrap())
        };
        assert_eq!(send("/api/hello", &key, now_ms(), "1", None).0, 200);
        // The same request again, an old one, another key, and no signature
        let t = now_ms();
        assert_eq!(send("/api/hello", &key, t, "2", None).0, 200);
        assert_eq!(send("/api/hello", &key, t, "2", None), (403, r#"{"error":"repeated"}"#.into()));
        assert_eq!(send("/api/hello", &key, t - 600_000, "3", None), (403, r#"{"error":"clock"}"#.into()));
        assert_eq!(send("/api/hello", b"other", t, "4", None).0, 403);
        assert_eq!(agent.get(format!("{base}/api/library")).call().unwrap().status(), 403);
        // The library, without the computer's paths
        let (_, lib) = send("/api/library", &key, now_ms(), "5", None);
        assert!(lib.contains(&id) && !lib.contains("wax-phone-"));
        let v: Value = serde_json::from_str(&lib).unwrap();
        assert_eq!(v["playlists"][0]["songs"], json!([id]));
        // The song, whole and from the middle
        assert_eq!(send(&format!("/api/file/{id}"), &key, now_ms(), "6", None), (200, "0123456789".into()));
        assert_eq!(send(&format!("/api/file/{id}"), &key, now_ms(), "7", Some("bytes=4-")), (206, "456789".into()));
        assert_eq!(send("/api/file/..%2f..%2fx", &key, now_ms(), "8", None).0, 404);
        // The song's own lyrics, and saving them as .lrc next to it (only when asked)
        fs::write(dir.join("song.txt"), "[00:01.00]Hello").unwrap();
        let (_, l) = send(&format!("/api/lyrics/{id}"), &key, now_ms(), "l1", None);
        assert!(l.contains("Hello") && !dir.join("song.lrc").exists());
        assert_eq!(send(&format!("/api/lyrics/{id}?save=lrc"), &key, now_ms(), "l2", None).0, 200);
        assert_eq!(fs::read_to_string(dir.join("song.lrc")).unwrap(), "[00:01.00]Hello");
        assert_eq!(send(&format!("/api/lyrics/{id}?save=x"), &key, now_ms(), "l3", None).0, 500);
        // The page of the QR code is open, and doesn't have the key
        let app = agent.get(format!("{base}/wax.apk")).call().unwrap().into_body().read_to_vec().unwrap();
        assert!(app == APK && app.starts_with(b"PK"));
        let page = agent.get(format!("{base}/")).call().unwrap().into_body().read_to_string().unwrap();
        assert!(page.contains("wax://pair") && !page.contains(&i.key));
        // Whoever keeps guessing gets blocked
        for n in 0..20 {
            send("/api/hello", b"guess", now_ms(), &format!("g{n}"), None);
        }
        assert_eq!(send("/api/hello", &key, now_ms(), "9", None).0, 429);
        phone_stop();
        let _ = fs::remove_dir_all(dir);
    }

    /// Converting to MP3 keeps the tags, the lyrics and the cover
    #[test]
    fn mp3_keeps_metadata() {
        use lofty::prelude::*;
        use lofty::{
            config::WriteOptions,
            picture::{MimeType, Picture, PictureType},
            tag::{Tag, TagType},
        };
        let dir = std::env::temp_dir().join(format!("wax-phone-{}", random_hex(4)));
        fs::create_dir_all(&dir).unwrap();
        let (wav, mp3) = (dir.join("a.wav"), dir.join("a.mp3"));
        let data = vec![0u8; 44_100 * 4];
        let mut b = b"RIFF".to_vec();
        b.extend((36 + data.len() as u32).to_le_bytes());
        b.extend(b"WAVEfmt \x10\0\0\0\x01\0\x02\0");
        b.extend(44_100u32.to_le_bytes());
        b.extend((44_100u32 * 4).to_le_bytes());
        b.extend(b"\x04\0\x10\0data");
        b.extend((data.len() as u32).to_le_bytes());
        b.extend(data);
        fs::write(&wav, b).unwrap();
        let want = [
            (ItemKey::TrackTitle, "Canción"),
            (ItemKey::AlbumArtist, "Artista"),
            (ItemKey::AlbumTitle, "Álbum"),
            (ItemKey::Composer, "Autor"),
            (ItemKey::TrackNumber, "3"),
            (ItemKey::Genre, "Rock"),
            (ItemKey::Lyrics, "[00:01.00]Hola"),
        ];
        let mut tag = Tag::new(TagType::Id3v2);
        for (k, v) in &want {
            tag.insert_text(k.clone(), v.to_string());
        }
        tag.push_picture(Picture::new_unchecked(PictureType::CoverFront, Some(MimeType::Jpeg), None, vec![1, 2, 3]));
        tag.save_to_path(&wav, WriteOptions::default()).unwrap();
        crate::library::encode_mp3(&wav.to_string_lossy(), &mp3, 128).unwrap();
        let out = lofty::read_from_path(&mp3).unwrap();
        let tag = out.primary_tag().unwrap();
        for (k, v) in &want {
            assert_eq!(tag.get_string(k), Some(*v));
        }
        assert_eq!(tag.pictures()[0].data(), [1, 2, 3]);
        let _ = fs::remove_dir_all(dir);
    }

    /// The same values are checked in the Android app (SignTest.kt)
    #[test]
    fn signature_example() {
        assert_eq!(signature(&unhex("000102030405060708090a0b0c0d0e0f"), "/api/hello", "1700000000000", "abc"), include_str!("../android/app/src/test/sign.txt").trim());
    }
}
