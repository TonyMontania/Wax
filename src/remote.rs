//! Phone remote: a page on the local network (open it by scanning a QR code) that shows what's
//! playing and controls Wax — play, pause, skip, seek, volume, stars, the queue and a search.
//!
//! Wax pushes its state here; the page waits for changes (long polling) and sends commands,
//! which reach the interface as `remote-cmd` events. Every request carries a key that only the
//! QR code has; whoever keeps guessing gets blocked for a while.

use std::collections::HashMap;
use std::io::Read;
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tiny_http::{Request, Response, Server};

use crate::party::{header, local_ip, pct_decode, random_hex, reply_json, same, serve_file};

const FIRST_PORT: u16 = 47_900;
const PAGE: &str = include_str!("remote.html");

struct Shared {
    /// What Wax last pushed, and a number that goes up with every change
    state: Mutex<(u64, Value)>,
    changed: Condvar,
    cover: Mutex<Option<PathBuf>>,
    stop: AtomicBool,
    /// Wrong keys per address: (count, since)
    strikes: Mutex<HashMap<IpAddr, (u32, Instant)>>,
}

struct Running {
    shared: Arc<Shared>,
    port: u16,
    key: String,
}

fn slot() -> &'static Mutex<Option<Running>> {
    static S: OnceLock<Mutex<Option<Running>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(None))
}

#[derive(Serialize)]
pub struct RemoteInfo {
    url: String,
    key: String,
    qr: String,
}

pub(crate) fn qr_svg(text: &str) -> String {
    qrcode::QrCode::new(text.as_bytes())
        .map(|c| {
            c.render::<qrcode::render::svg::Color>()
                .min_dimensions(200, 200)
                .quiet_zone(true)
                .dark_color(qrcode::render::svg::Color("#000"))
                .light_color(qrcode::render::svg::Color("#fff"))
                .build()
        })
        .unwrap_or_default()
}

fn info(port: u16, key: &str) -> RemoteInfo {
    let url = format!("http://{}:{port}/#{key}", local_ip());
    RemoteInfo { qr: qr_svg(&url), url, key: key.to_string() }
}

/// Starts the remote (or returns the one running). `key` keeps the phone's bookmark working
/// from one start to the next; empty makes a new one.
#[tauri::command]
pub fn remote_start(app: AppHandle, key: String) -> Result<RemoteInfo, String> {
    start(
        key,
        Arc::new(move |cmd| {
            let _ = app.emit("remote-cmd", cmd);
        }),
    )
}

type Emit = Arc<dyn Fn(Value) + Send + Sync>;

fn start(key: String, emit: Emit) -> Result<RemoteInfo, String> {
    let mut s = slot().lock().unwrap();
    if let Some(r) = s.as_ref() {
        return Ok(info(r.port, &r.key));
    }
    let key = if key.len() >= 16 && key.chars().all(|c| c.is_ascii_alphanumeric()) { key } else { random_hex(12) };
    let (server, port) = (FIRST_PORT..FIRST_PORT + 30).find_map(|p| Server::http(("0.0.0.0", p)).ok().map(|s| (s, p))).ok_or("No free port for the remote")?;
    let shared =
        Arc::new(Shared { state: Mutex::new((1, json!({}))), changed: Condvar::new(), cover: Mutex::new(None), stop: AtomicBool::new(false), strikes: Mutex::new(HashMap::new()) });
    let server = Arc::new(server);
    // A few threads: each long poll holds one for up to 20 s
    for _ in 0..6 {
        let (server, shared, key, emit) = (server.clone(), shared.clone(), key.clone(), emit.clone());
        thread::spawn(move || {
            while !shared.stop.load(Ordering::Relaxed) {
                match server.recv_timeout(Duration::from_millis(500)) {
                    Ok(Some(req)) => handle(req, &shared, &key, &emit),
                    Ok(None) => {}
                    Err(_) => break,
                }
            }
        });
    }
    *s = Some(Running { shared, port, key: key.clone() });
    Ok(info(port, &key))
}

#[tauri::command]
pub fn remote_stop() {
    if let Some(r) = slot().lock().unwrap().take() {
        r.shared.stop.store(true, Ordering::Relaxed);
        r.shared.changed.notify_all();
    }
}

/// Wax's state for the page (and the cover file of what's playing)
#[tauri::command]
pub fn remote_update(state: Value, cover: Option<String>) {
    let s = slot().lock().unwrap();
    let Some(r) = s.as_ref() else { return };
    *r.shared.cover.lock().unwrap() = cover.map(PathBuf::from);
    let mut st = r.shared.state.lock().unwrap();
    st.0 += 1;
    st.1 = state;
    r.shared.changed.notify_all();
}

fn handle(req: Request, sh: &Shared, key: &str, emit: &Emit) {
    let url = req.url().to_string();
    let (path, query) = url.split_once('?').unwrap_or((&url, ""));
    let q: HashMap<String, String> = query.split('&').filter_map(|p| p.split_once('=').map(|(k, v)| (k.to_string(), pct_decode(v)))).collect();
    if path == "/" || path == "/index.html" {
        let r = Response::from_string(PAGE).with_header(header("Content-Type", "text/html; charset=utf-8")).with_header(header("Cache-Control", "no-store"));
        let _ = req.respond(r);
        return;
    }
    if path == "/manifest.json" {
        let m = json!({ "name": "Wax Remote", "short_name": "Wax", "display": "standalone", "background_color": "#121212", "theme_color": "#121212", "start_url": "/" });
        let _ = req.respond(Response::from_string(m.to_string()).with_header(header("Content-Type", "application/manifest+json")));
        return;
    }
    // The API: the key comes in a header (never in the address, which ends up in logs)
    let ip = req.remote_addr().map(|a| a.ip());
    let given = req.headers().iter().find(|h| h.field.equiv("X-Wax-Key")).map(|h| h.value.as_str().to_string()).unwrap_or_default();
    if let Some(ip) = ip {
        let mut strikes = sh.strikes.lock().unwrap();
        strikes.retain(|_, (_, since)| since.elapsed() < Duration::from_secs(600));
        if strikes.get(&ip).is_some_and(|(n, _)| *n >= 20) {
            let _ = req.respond(Response::from_string("Too many wrong keys. Try again in a few minutes.").with_status_code(429));
            return;
        }
        if !same(&given, key) {
            strikes.entry(ip).or_insert((0, Instant::now())).0 += 1;
            drop(strikes);
            reply_json(req, 403, &json!({ "error": "key" }));
            return;
        }
    }
    match path {
        "/api/state" => {
            // Waits (up to 20 s) until the state is newer than `since`
            let since: u64 = q.get("since").and_then(|v| v.parse().ok()).unwrap_or(0);
            let st = sh.state.lock().unwrap();
            let (st, _) = sh.changed.wait_timeout_while(st, Duration::from_secs(20), |st| st.0 <= since && !sh.stop.load(Ordering::Relaxed)).unwrap();
            let body = json!({ "v": st.0, "state": st.1 });
            drop(st);
            reply_json(req, 200, &body);
        }
        "/api/cover" => {
            let cover = sh.cover.lock().unwrap().clone();
            match cover {
                Some(p) => serve_file(req, &p),
                None => reply_json(req, 404, &json!({ "error": "none" })),
            }
        }
        "/api/cmd" => {
            let mut body = String::new();
            let mut req = req;
            let _ = req.as_reader().take(64 * 1024).read_to_string(&mut body);
            match serde_json::from_str::<Value>(&body) {
                Ok(cmd) if cmd.get("cmd").and_then(Value::as_str).is_some() => {
                    emit(cmd);
                    reply_json(req, 200, &json!({ "ok": true }));
                }
                _ => reply_json(req, 400, &json!({ "error": "bad command" })),
            }
        }
        _ => reply_json(req, 404, &json!({ "error": "not found" })),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn page_key_state_and_commands() {
        let got = Arc::new(Mutex::new(Vec::<Value>::new()));
        let g = got.clone();
        let info = start(String::new(), Arc::new(move |v| g.lock().unwrap().push(v))).unwrap();
        let base = info.url.split('#').next().unwrap().trim_end_matches('/').replace(&local_ip().to_string(), "127.0.0.1");
        assert!(info.qr.contains("<svg"));
        let agent = ureq::Agent::new_with_config(ureq::Agent::config_builder().http_status_as_error(false).build());
        // The page is open; the API needs the key
        let page = agent.get(&format!("{base}/")).call().unwrap().into_body().read_to_string().unwrap();
        assert!(page.contains("Wax Remote"));
        assert_eq!(agent.get(&format!("{base}/api/state")).call().unwrap().status(), 403);
        assert_eq!(agent.get(&format!("{base}/api/state")).header("X-Wax-Key", "wrong").call().unwrap().status(), 403);
        let get = |since: u64| -> Value { agent.get(&format!("{base}/api/state?since={since}")).header("X-Wax-Key", &info.key).call().unwrap().body_mut().read_json().unwrap() };
        let first = get(0);
        let v = first["v"].as_u64().unwrap();
        // A long poll answers as soon as Wax sends something new
        let t = thread::spawn(move || {
            thread::sleep(Duration::from_millis(300));
            remote_update(json!({ "title": "Do I Wanna Know?" }), None);
        });
        let next = get(v);
        t.join().unwrap();
        assert_eq!(next["state"]["title"], "Do I Wanna Know?");
        // Commands reach Wax
        let r = agent.post(&format!("{base}/api/cmd")).header("X-Wax-Key", &info.key).send_json(json!({ "cmd": "next" })).unwrap();
        assert_eq!(r.status(), 200);
        assert_eq!(got.lock().unwrap()[0]["cmd"], "next");
        assert_eq!(agent.get(&format!("{base}/api/cover")).header("X-Wax-Key", &info.key).call().unwrap().status(), 404);
        remote_stop();
    }
}
