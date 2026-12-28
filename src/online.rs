//! Online services: MusicBrainz (tags) and scrobbling
//! (Last.fm / ListenBrainz).

use std::collections::BTreeMap;
use std::fs;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use md5::{Digest, Md5};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::{data_dir, http, open_url};

/* ───────────── MusicBrainz ───────────── */

static MB_LAST: Mutex<Option<Instant>> = Mutex::new(None);

/// MusicBrainz asks for at most 1 request per second, and when it's overloaded it answers 503
/// to most of them. Each answer is kept for 30 days, and a busy server is asked again with
/// longer and longer pauses (what it says in Retry-After, at least) until `patience` runs out.
pub(crate) fn mb_get_within(path: &str, query: &[(&str, &str)], patience: Duration) -> Result<Value, String> {
    let key = format!("{path}?{}", query.iter().map(|(k, v)| format!("{k}={v}")).collect::<Vec<_>>().join("&"));
    crate::discover::cached("musicbrainz", &key, 30, || {
        let end = Instant::now() + patience;
        let agent = ureq::Agent::new_with_config(
            ureq::Agent::config_builder().http_status_as_error(false).timeout_global(Some(Duration::from_secs(15))).user_agent(crate::USER_AGENT).build(),
        );
        let mut pause = Duration::from_millis(1500);
        loop {
            {
                let mut last = MB_LAST.lock().map_err(|e| e.to_string())?;
                if let Some(t) = *last {
                    std::thread::sleep(Duration::from_millis(1100).saturating_sub(t.elapsed()));
                }
                *last = Some(Instant::now());
            }
            let mut req = agent.get(&format!("https://musicbrainz.org/ws/2/{path}")).query("fmt", "json");
            for (k, v) in query {
                req = req.query(*k, *v);
            }
            let mut r = req.call().map_err(|e| format!("MusicBrainz: {e}"))?;
            match r.status().as_u16() {
                200 => return r.body_mut().read_json::<Value>().map_err(|e| e.to_string()),
                503 | 429 | 502 | 504 => {
                    let asked =
                        r.headers().get("retry-after").and_then(|v| v.to_str().ok()).and_then(|v| v.trim().parse::<u64>().ok()).map(Duration::from_secs).unwrap_or_default();
                    let wait = pause.max(asked);
                    if Instant::now() + wait > end {
                        return Err("MusicBrainz is busy right now".into());
                    }
                    std::thread::sleep(wait);
                    pause = (pause * 2).min(Duration::from_secs(10));
                }
                404 => return Err("MusicBrainz doesn't have it".into()),
                code => return Err(format!("MusicBrainz: error {code}")),
            }
        }
    })
}

pub(crate) fn mb_get(path: &str, query: &[(&str, &str)]) -> Result<Value, String> {
    mb_get_within(path, query, Duration::from_secs(20))
}

pub(crate) fn credit(v: &Value) -> (String, Vec<String>) {
    let mut text = String::new();
    let mut names = Vec::new();
    for c in v.as_array().into_iter().flatten() {
        let name = c["name"].as_str().unwrap_or_default();
        text.push_str(name);
        text.push_str(c["joinphrase"].as_str().unwrap_or_default());
        let real = c["artist"]["name"].as_str().unwrap_or(name);
        if !real.is_empty() {
            names.push(real.to_string());
        }
    }
    (text, names)
}

/* ───────────── Scrobbling ───────────── */

#[derive(Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct ScrobbleCreds {
    #[serde(default)]
    lb_token: String,
    #[serde(default)]
    lastfm_key: String,
    #[serde(default)]
    lastfm_secret: String,
    #[serde(default)]
    lastfm_session: String,
}

#[derive(Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ScrobbleTrack {
    artist: String,
    title: String,
    album: String,
    #[serde(default)]
    album_artist: String,
    duration: u32,
    timestamp: u64,
}

const LASTFM_API: &str = "https://ws.audioscrobbler.com/2.0/";

fn lastfm_sign(params: &BTreeMap<&str, String>, secret: &str) -> String {
    let mut s = String::new();
    for (k, v) in params {
        s.push_str(k);
        s.push_str(v);
    }
    s.push_str(secret);
    format!("{:x}", Md5::digest(s.as_bytes()))
}

fn lastfm_call(mut params: BTreeMap<&str, String>, secret: &str, post: bool) -> Result<Value, String> {
    let sig = lastfm_sign(&params, secret);
    params.insert("api_sig", sig);
    params.insert("format", "json".into());
    let resp = if post {
        http().post(LASTFM_API).send_form(params.iter().map(|(k, v)| (*k, v.as_str())))
    } else {
        let mut r = http().get(LASTFM_API);
        for (k, v) in &params {
            r = r.query(*k, v);
        }
        r.call()
    };
    let v: Value = resp.map_err(|e| format!("Last.fm: {e}"))?.body_mut().read_json().map_err(|e| e.to_string())?;
    if let Some(msg) = v["message"].as_str().filter(|_| v["error"].is_number()) {
        return Err(format!("Last.fm: {msg}"));
    }
    Ok(v)
}

fn lastfm_track(c: &ScrobbleCreds, t: &ScrobbleTrack, now: bool) -> Result<(), String> {
    let mut p = BTreeMap::new();
    p.insert("method", if now { "track.updateNowPlaying" } else { "track.scrobble" }.to_string());
    p.insert("api_key", c.lastfm_key.clone());
    p.insert("sk", c.lastfm_session.clone());
    p.insert("artist", t.artist.clone());
    p.insert("track", t.title.clone());
    if !t.album.is_empty() {
        p.insert("album", t.album.clone());
    }
    if !t.album_artist.is_empty() {
        p.insert("albumArtist", t.album_artist.clone());
    }
    if t.duration > 0 {
        p.insert("duration", t.duration.to_string());
    }
    if !now {
        p.insert("timestamp", t.timestamp.to_string());
    }
    lastfm_call(p, &c.lastfm_secret, true).map(|_| ())
}

fn listenbrainz(c: &ScrobbleCreds, t: &ScrobbleTrack, now: bool) -> Result<(), String> {
    let mut listen = json!({
        "track_metadata": {
            "artist_name": t.artist,
            "track_name": t.title,
            "release_name": t.album,
            "additional_info": {
                "duration_ms": t.duration as u64 * 1000,
                "media_player": "Wax",
                "submission_client": "Wax",
                "submission_client_version": env!("CARGO_PKG_VERSION"),
            }
        }
    });
    if !now {
        listen["listened_at"] = json!(t.timestamp);
    }
    let body = json!({ "listen_type": if now { "playing_now" } else { "single" }, "payload": [listen] });
    http()
        .post("https://api.listenbrainz.org/1/submit-listens")
        .header("Authorization", &format!("Token {}", c.lb_token))
        .send_json(body)
        .map(|_| ())
        .map_err(|e| format!("ListenBrainz: {e}"))
}

#[derive(Serialize, Deserialize)]
struct Pending {
    track: ScrobbleTrack,
    lastfm: bool,
    lb: bool,
}

fn queue_file() -> std::path::PathBuf {
    data_dir().join("scrobble_queue.json")
}

fn submit(c: &ScrobbleCreds, t: &ScrobbleTrack, lastfm: bool, lb: bool) -> (bool, bool, Vec<String>) {
    let mut errs = Vec::new();
    let lf_ok = !lastfm || lastfm_track(c, t, false).map_err(|e| errs.push(e)).is_ok();
    let lb_ok = !lb || listenbrainz(c, t, false).map_err(|e| errs.push(e)).is_ok();
    (lf_ok, lb_ok, errs)
}

/// Sends "now playing" or a finished listen. If the connection fails,
/// the listen is queued (data/scrobble_queue.json) and retried later.
#[tauri::command]
pub async fn scrobble(creds: ScrobbleCreds, track: ScrobbleTrack, now_playing: bool) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let use_lf = !creds.lastfm_key.is_empty() && !creds.lastfm_session.is_empty();
        let use_lb = !creds.lb_token.is_empty();
        if !use_lf && !use_lb {
            return Vec::new();
        }
        if now_playing {
            let mut errs = Vec::new();
            if use_lf {
                if let Err(e) = lastfm_track(&creds, &track, true) {
                    errs.push(e);
                }
            }
            if use_lb {
                if let Err(e) = listenbrainz(&creds, &track, true) {
                    errs.push(e);
                }
            }
            return errs;
        }
        // First, whatever is still pending
        let mut queue: Vec<Pending> = fs::read_to_string(queue_file()).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
        queue.push(Pending { track, lastfm: use_lf, lb: use_lb });
        let mut left = Vec::new();
        let mut errs = Vec::new();
        for (i, p) in queue.into_iter().enumerate() {
            if !errs.is_empty() && i > 0 {
                left.push(p); // offline: stop trying for now
                continue;
            }
            let (lf, lb, e) = submit(&creds, &p.track, p.lastfm, p.lb);
            if !(lf && lb) {
                left.push(Pending { track: p.track, lastfm: !lf, lb: !lb });
                errs.extend(e);
            }
        }
        let _ = fs::write(queue_file(), serde_json::to_string(&left).unwrap_or_default());
        errs
    })
    .await
    .unwrap_or_default()
}

#[derive(Serialize)]
pub struct LastfmAuth {
    token: String,
}

/// Step 1: requests a token and opens the browser to authorize Wax.
#[tauri::command]
pub async fn lastfm_auth_start(key: String, secret: String) -> Result<LastfmAuth, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut p = BTreeMap::new();
        p.insert("method", "auth.getToken".to_string());
        p.insert("api_key", key.clone());
        let v = lastfm_call(p, &secret, false)?;
        let token = v["token"].as_str().ok_or("Last.fm didn't return a token")?.to_string();
        open_url(&format!("https://www.last.fm/api/auth/?api_key={key}&token={token}"));
        Ok(LastfmAuth { token })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
pub struct LastfmSession {
    session: String,
    name: String,
}

/// Step 2: after authorizing in the browser, gets the session.
#[tauri::command]
pub async fn lastfm_auth_finish(key: String, secret: String, token: String) -> Result<LastfmSession, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut p = BTreeMap::new();
        p.insert("method", "auth.getSession".to_string());
        p.insert("api_key", key);
        p.insert("token", token);
        let v = lastfm_call(p, &secret, false)?;
        Ok(LastfmSession {
            session: v["session"]["key"].as_str().ok_or("You haven't authorized Wax on Last.fm yet")?.into(),
            name: v["session"]["name"].as_str().unwrap_or_default().into(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Read-only Last.fm call (artist info, similar artists, top tracks, tags, a user's
/// loved tracks and history). Answers are cached in data/lastfm for `cache_days`
/// (0 = no cache); "not found" answers are cached too, so they aren't asked again.
pub fn lastfm_read(key: &str, method: &str, params: &BTreeMap<String, String>, cache_days: u32) -> Result<Value, String> {
    let dir = data_dir().join("lastfm");
    // "artist.getInfo - Radiohead.json", "album.getInfo - Radiohead - OK Computer.json"
    let what: Vec<&str> = ["artist", "album", "track", "user"].iter().filter_map(|k| params.get(*k).map(String::as_str)).collect();
    let file = dir.join(format!("{}.json", crate::file_name(&format!("{method} - {}", what.join(" - ")))));
    if cache_days > 0 {
        let fresh = fs::metadata(&file).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|age| age < Duration::from_secs(cache_days as u64 * 86400));
        if fresh {
            if let Some(v) = fs::read_to_string(&file).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) {
                return Ok(v);
            }
        }
    }
    let mut r = http().get(LASTFM_API).query("method", method).query("api_key", key).query("format", "json");
    for (k, v) in params {
        r = r.query(k, v);
    }
    // Last.fm answers errors (bad key, "artist not found") with HTTP 4xx and a JSON body
    let mut resp = r.config().http_status_as_error(false).build().call().map_err(|e| format!("Last.fm: {e}"))?;
    let status = resp.status().as_u16();
    if status >= 500 {
        return Err(format!("Last.fm: server error {status}"));
    }
    let v: Value = resp.body_mut().read_json().unwrap_or_else(|_| json!({ "error": status, "message": "unreadable answer" }));
    if v["error"].as_i64().is_some_and(|c| c == 10 || c == 26) {
        return Err("Last.fm: invalid API key".into());
    }
    if cache_days > 0 {
        let _ = fs::create_dir_all(&dir);
        let _ = fs::write(&file, v.to_string());
    }
    Ok(v)
}

#[tauri::command]
pub async fn lastfm_get(key: String, method: String, params: BTreeMap<String, String>, cache_days: u32) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || lastfm_read(&key, &method, &params, cache_days)).await.map_err(|e| e.to_string())?
}

/// ♥ on Wax → "Loved" on Last.fm (and back).
#[tauri::command]
pub async fn lastfm_love(creds: ScrobbleCreds, artist: String, title: String, love: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        if creds.lastfm_key.is_empty() || creds.lastfm_session.is_empty() {
            return Ok(());
        }
        let mut p = BTreeMap::new();
        p.insert("method", if love { "track.love" } else { "track.unlove" }.to_string());
        p.insert("api_key", creds.lastfm_key.clone());
        p.insert("sk", creds.lastfm_session.clone());
        p.insert("artist", artist);
        p.insert("track", title);
        lastfm_call(p, &creds.lastfm_secret, true).map(|_| ())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Checks a ListenBrainz token and returns the user name.
#[tauri::command]
pub async fn listenbrainz_check(token: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let v: Value = http()
            .get("https://api.listenbrainz.org/1/validate-token")
            .header("Authorization", &format!("Token {token}"))
            .call()
            .map_err(|e| format!("ListenBrainz: {e}"))?
            .body_mut()
            .read_json()
            .map_err(|e| e.to_string())?;
        if v["valid"].as_bool() == Some(true) {
            Ok(v["user_name"].as_str().unwrap_or_default().to_string())
        } else {
            Err("The ListenBrainz token isn't valid".into())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    /// Without a real key Last.fm must answer "invalid API key" (and Wax must say so).
    #[test]
    fn lastfm_rejects_bad_key() {
        if std::env::var("WAX_NET").is_err() {
            return;
        }
        let params = BTreeMap::from([("artist".to_string(), "Radiohead".to_string())]);
        let r = tauri::async_runtime::block_on(lastfm_get("0".repeat(32), "artist.getInfo".into(), params, 0));
        println!("bad key: {r:?}");
        assert!(r.unwrap_err().contains("invalid API key"));
    }
}
