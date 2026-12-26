//! Playing on a TV or speaker: DLNA / UPnP renderers (smart TVs, AV receivers, Sonos and many
//! wireless speakers) and Chromecast (Google TV, Nest speakers, Chromecast Audio).
//!
//! Wax finds them on the local network (SSDP and mDNS), serves the song from a small HTTP
//! server on this computer and tells the device to play that address. Formats a device may
//! not play (APE, WavPack, DSD…) are converted to MP3 first. The UI drives it like the audio
//! engine: load, play, pause, seek, volume; the device's position comes back as "cast" events.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

use crate::party::{local_ip, random_hex, serve_file};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Device {
    pub id: String,
    pub name: String,
    /// "dlna" or "chromecast"
    pub kind: String,
    /// DLNA: the AVTransport control URL; Chromecast: ip:port
    pub addr: String,
    #[serde(default)]
    pub av_type: String,
    #[serde(default)]
    pub rc_url: String,
    #[serde(default)]
    pub rc_type: String,
    #[serde(default)]
    pub model: String,
}

/* ───────────── Finding devices ───────────── */

fn tag<'a>(xml: &'a str, name: &str) -> Option<&'a str> {
    let open = format!("<{name}>");
    let a = xml.find(&open)? + open.len();
    let b = a + xml[a..].find(&format!("</{name}>"))?;
    Some(xml[a..b].trim())
}

fn xml_unescape(s: &str) -> String {
    s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&")
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// "http://10.0.0.5:1400/xml/desc.xml" + "/MediaRenderer/AVTransport/Control" → full address
fn join_url(base: &str, rel: &str) -> String {
    if rel.starts_with("http://") || rel.starts_with("https://") {
        return rel.to_string();
    }
    let root = base.find("://").and_then(|i| base[i + 3..].find('/').map(|j| &base[..i + 3 + j])).unwrap_or(base);
    if rel.starts_with('/') {
        format!("{root}{rel}")
    } else {
        format!("{root}/{rel}")
    }
}

/// A renderer from its description: its name and where to send AVTransport / RenderingControl
fn read_description(location: &str, xml: &str) -> Option<Device> {
    let base = tag(xml, "URLBase").map(str::to_string).unwrap_or_else(|| location.to_string());
    let (mut av, mut rc) = (None, None);
    let mut rest = xml;
    while let Some(i) = rest.find("<service>") {
        let end = rest[i..].find("</service>").map(|j| i + j).unwrap_or(rest.len());
        let s = &rest[i..end];
        if let (Some(t), Some(c)) = (tag(s, "serviceType"), tag(s, "controlURL")) {
            if t.contains(":service:AVTransport:") && av.is_none() {
                av = Some((t.to_string(), join_url(&base, c)));
            } else if t.contains(":service:RenderingControl:") && rc.is_none() {
                rc = Some((t.to_string(), join_url(&base, c)));
            }
        }
        rest = &rest[end..];
        if rest.len() <= "</service>".len() {
            break;
        }
        rest = &rest["</service>".len()..];
    }
    let (av_type, addr) = av?;
    let (rc_type, rc_url) = rc.unwrap_or_default();
    Some(Device {
        id: tag(xml, "UDN").map(str::to_string).unwrap_or_else(|| location.to_string()),
        name: xml_unescape(tag(xml, "friendlyName").unwrap_or("Speaker")),
        kind: "dlna".into(),
        addr,
        av_type,
        rc_url,
        rc_type,
        model: xml_unescape(tag(xml, "modelName").unwrap_or("")),
    })
}

fn ssdp(wait: Duration) -> Vec<Device> {
    let Ok(sock) = UdpSocket::bind((local_ip(), 0)).or_else(|_| UdpSocket::bind("0.0.0.0:0")) else { return Vec::new() };
    let _ = sock.set_read_timeout(Some(Duration::from_millis(200)));
    let msg = "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n\r\n";
    for _ in 0..2 {
        let _ = sock.send_to(msg.as_bytes(), "239.255.255.250:1900");
    }
    let mut locations = Vec::new();
    let end = Instant::now() + wait;
    let mut buf = [0u8; 2048];
    while Instant::now() < end {
        if let Ok((n, _)) = sock.recv_from(&mut buf) {
            let text = String::from_utf8_lossy(&buf[..n]);
            for line in text.lines() {
                if let Some((k, v)) = line.split_once(':') {
                    if k.trim().eq_ignore_ascii_case("location") {
                        let v = v.trim().to_string();
                        if !locations.contains(&v) {
                            locations.push(v);
                        }
                    }
                }
            }
        }
    }
    let agent = lan_agent();
    let handles: Vec<_> = locations
        .into_iter()
        .map(|loc| {
            let agent = agent.clone();
            thread::spawn(move || {
                let xml = agent.get(&loc).call().ok()?.body_mut().read_to_string().ok()?;
                read_description(&loc, &xml)
            })
        })
        .collect();
    handles.into_iter().filter_map(|h| h.join().ok().flatten()).collect()
}

fn lan_agent() -> ureq::Agent {
    static A: OnceLock<ureq::Agent> = OnceLock::new();
    A.get_or_init(|| ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(4))).user_agent(crate::USER_AGENT).build().into()).clone()
}

/* mDNS for Chromecast: one question for _googlecast._tcp.local, the answers carry the name
(TXT fn=…), the port (SRV) and the address (A) */

fn dns_name(b: &[u8], mut i: usize) -> Option<(String, usize)> {
    let mut parts = Vec::new();
    let mut end = None;
    for _ in 0..32 {
        let n = *b.get(i)? as usize;
        if n == 0 {
            i += 1;
            break;
        }
        if n & 0xC0 == 0xC0 {
            let p = ((n & 0x3F) << 8) | *b.get(i + 1)? as usize;
            end.get_or_insert(i + 2);
            i = p;
            continue;
        }
        parts.push(String::from_utf8_lossy(b.get(i + 1..i + 1 + n)?).into_owned());
        i += 1 + n;
    }
    Some((parts.join("."), end.unwrap_or(i)))
}

/// The Chromecasts in one mDNS reply
fn read_mdns(b: &[u8], from: IpAddr, out: &mut HashMap<String, Device>) -> Option<()> {
    let count = |o: usize| u16::from_be_bytes([b[o], b[o + 1]]) as usize;
    if b.len() < 12 {
        return None;
    }
    let (qd, records) = (count(4), count(6) + count(8) + count(10));
    let mut i = 12;
    for _ in 0..qd {
        i = dns_name(b, i)?.1 + 4;
    }
    let (mut name, mut model, mut id, mut port, mut ip) = (None, String::new(), None, None, None);
    for _ in 0..records {
        let (_, j) = dns_name(b, i)?;
        let ty = u16::from_be_bytes([*b.get(j)?, *b.get(j + 1)?]);
        let len = u16::from_be_bytes([*b.get(j + 8)?, *b.get(j + 9)?]) as usize;
        let data = b.get(j + 10..j + 10 + len)?;
        match ty {
            16 => {
                // TXT: fn=Living Room TV, md=Chromecast, id=…
                let mut k = 0;
                while k < data.len() {
                    let n = data[k] as usize;
                    let s = String::from_utf8_lossy(data.get(k + 1..k + 1 + n).unwrap_or(&[]));
                    if let Some(v) = s.strip_prefix("fn=") {
                        name = Some(v.to_string());
                    } else if let Some(v) = s.strip_prefix("md=") {
                        model = v.to_string();
                    } else if let Some(v) = s.strip_prefix("id=") {
                        id = Some(v.to_string());
                    }
                    k += 1 + n;
                }
            }
            33 if data.len() >= 6 => port = Some(u16::from_be_bytes([data[4], data[5]])),
            1 if data.len() == 4 => ip = Some(IpAddr::V4(Ipv4Addr::new(data[0], data[1], data[2], data[3]))),
            _ => {}
        }
        i = j + 10 + len;
    }
    let name = name?;
    let addr = SocketAddr::new(ip.unwrap_or(from), port.unwrap_or(8009));
    let id = id.unwrap_or_else(|| addr.to_string());
    out.insert(id.clone(), Device { id, name, kind: "chromecast".into(), addr: addr.to_string(), av_type: String::new(), rc_url: String::new(), rc_type: String::new(), model });
    Some(())
}

fn mdns(wait: Duration) -> Vec<Device> {
    let Ok(sock) = UdpSocket::bind((local_ip(), 0)).or_else(|_| UdpSocket::bind("0.0.0.0:0")) else { return Vec::new() };
    let _ = sock.set_read_timeout(Some(Duration::from_millis(200)));
    let mut q = vec![0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0];
    for part in ["_googlecast", "_tcp", "local"] {
        q.push(part.len() as u8);
        q.extend_from_slice(part.as_bytes());
    }
    // PTR, class IN with "unicast response please"
    q.extend_from_slice(&[0, 0, 12, 0x80, 1]);
    for _ in 0..2 {
        let _ = sock.send_to(&q, "224.0.0.251:5353");
    }
    let mut found = HashMap::new();
    let end = Instant::now() + wait;
    let mut buf = [0u8; 4096];
    while Instant::now() < end {
        if let Ok((n, from)) = sock.recv_from(&mut buf) {
            read_mdns(&buf[..n], from.ip(), &mut found);
        }
    }
    found.into_values().collect()
}

#[tauri::command]
pub async fn cast_discover() -> Vec<Device> {
    tauri::async_runtime::spawn_blocking(|| {
        let wait = Duration::from_millis(2500);
        let cc = thread::spawn(move || mdns(wait));
        let mut all = ssdp(wait);
        all.extend(cc.join().unwrap_or_default());
        all.sort_by_key(|d| d.name.to_lowercase());
        all
    })
    .await
    .unwrap_or_default()
}

/* ───────────── The file server ───────────── */

struct Files {
    port: u16,
    key: String,
    map: Mutex<HashMap<String, PathBuf>>,
}

fn files() -> Result<&'static Files, String> {
    static F: OnceLock<Files> = OnceLock::new();
    static START: Mutex<()> = Mutex::new(());
    let _g = START.lock().unwrap();
    if let Some(f) = F.get() {
        return Ok(f);
    }
    let (server, port) = (47930..47960).find_map(|p| tiny_http::Server::http(("0.0.0.0", p)).ok().map(|s| (s, p))).ok_or("No free port to serve the songs")?;
    let f = F.get_or_init(|| Files { port, key: random_hex(12), map: Mutex::new(HashMap::new()) });
    thread::spawn(move || {
        for req in server.incoming_requests() {
            thread::spawn(move || {
                let Ok(f) = files() else { return };
                let url = req.url().to_string();
                // /<key>/<name>.<ext>
                let mut it = url.trim_start_matches('/').splitn(2, '/');
                let (k, name) = (it.next().unwrap_or(""), it.next().unwrap_or(""));
                let path = if crate::party::same(k, &f.key) { f.map.lock().unwrap().get(name).cloned() } else { None };
                match path {
                    Some(p) => serve_file(req, &p),
                    None => {
                        let _ = req.respond(tiny_http::Response::empty(404));
                    }
                }
            });
        }
    });
    Ok(f)
}

/// The address a device on the network can play `path` from
fn share(path: &Path, name: &str) -> Result<String, String> {
    let f = files()?;
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("bin").to_lowercase();
    let file = format!("{name}.{ext}");
    f.map.lock().unwrap().insert(file.clone(), path.to_path_buf());
    Ok(format!("http://{}:{}/{}/{file}", local_ip(), f.port, f.key))
}

fn mime_of(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase().as_str() {
        "mp3" => "audio/mpeg",
        "flac" => "audio/flac",
        "m4a" | "mp4" | "aac" => "audio/mp4",
        "ogg" | "oga" | "opus" => "audio/ogg",
        "wav" => "audio/wav",
        "png" => "image/png",
        _ => "image/jpeg",
    }
}

/// What each kind of device plays as is; the rest goes as MP3
fn playable(kind: &str, path: &Path) -> bool {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    match kind {
        "chromecast" => matches!(ext.as_str(), "mp3" | "flac" | "m4a" | "mp4" | "aac" | "ogg" | "oga" | "opus" | "wav"),
        _ => matches!(ext.as_str(), "mp3" | "flac" | "m4a" | "aac" | "wav"),
    }
}

/* ───────────── DLNA ───────────── */

fn soap(url: &str, service: &str, action: &str, args: &str) -> Result<String, String> {
    let body = format!(
        r#"<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:{action} xmlns:u="{service}">{args}</u:{action}></s:Body></s:Envelope>"#
    );
    lan_agent()
        .post(url)
        .header("Content-Type", "text/xml; charset=\"utf-8\"")
        .header("SOAPACTION", &format!("\"{service}#{action}\""))
        .send(body.as_bytes())
        .map_err(|e| format!("{action}: {e}"))?
        .body_mut()
        .read_to_string()
        .map_err(|e| e.to_string())
}

fn hms(ms: u64) -> String {
    let s = ms / 1000;
    format!("{}:{:02}:{:02}", s / 3600, s / 60 % 60, s % 60)
}

fn parse_hms(s: &str) -> u64 {
    let mut total = 0.0;
    for p in s.trim().split(':') {
        total = total * 60.0 + p.parse::<f64>().unwrap_or(0.0);
    }
    (total * 1000.0) as u64
}

/* ───────────── Chromecast (Cast v2: protobuf frames over TLS) ───────────── */

fn varint(out: &mut Vec<u8>, mut v: u64) {
    loop {
        let b = (v & 0x7F) as u8;
        v >>= 7;
        if v == 0 {
            out.push(b);
            break;
        }
        out.push(b | 0x80);
    }
}

fn cast_frame(src: &str, dst: &str, ns: &str, payload: &str) -> Vec<u8> {
    let mut m = vec![0x08, 0];
    for (field, s) in [(2u8, src), (3, dst), (4, ns)] {
        m.push(field << 3 | 2);
        varint(&mut m, s.len() as u64);
        m.extend_from_slice(s.as_bytes());
    }
    m.extend_from_slice(&[0x28, 0, 0x32]);
    varint(&mut m, payload.len() as u64);
    m.extend_from_slice(payload.as_bytes());
    let mut out = (m.len() as u32).to_be_bytes().to_vec();
    out.extend(m);
    out
}

/// (namespace, payload) of a Cast message
fn read_frame(m: &[u8]) -> Option<(String, String)> {
    let (mut i, mut ns, mut payload) = (0, String::new(), String::new());
    let rd = |i: &mut usize| -> Option<u64> {
        let (mut v, mut shift) = (0u64, 0);
        loop {
            let b = *m.get(*i)?;
            *i += 1;
            v |= ((b & 0x7F) as u64) << shift;
            if b & 0x80 == 0 {
                return Some(v);
            }
            shift += 7;
        }
    };
    while i < m.len() {
        let key = rd(&mut i)?;
        match key & 7 {
            0 => {
                rd(&mut i)?;
            }
            2 => {
                let n = rd(&mut i)? as usize;
                let v = m.get(i..i + n)?;
                i += n;
                match key >> 3 {
                    4 => ns = String::from_utf8_lossy(v).into_owned(),
                    6 => payload = String::from_utf8_lossy(v).into_owned(),
                    _ => {}
                }
            }
            _ => return None,
        }
    }
    Some((ns, payload))
}

/// Chromecasts use their own certificates: any is accepted (the address came from the network
/// search, and only a song address and its name are ever sent)
#[derive(Debug)]
struct AnyCert(Arc<rustls::crypto::CryptoProvider>);

impl rustls::client::danger::ServerCertVerifier for AnyCert {
    fn verify_server_cert(
        &self,
        _: &rustls::pki_types::CertificateDer<'_>,
        _: &[rustls::pki_types::CertificateDer<'_>],
        _: &rustls::pki_types::ServerName<'_>,
        _: &[u8],
        _: rustls::pki_types::UnixTime,
    ) -> Result<rustls::client::danger::ServerCertVerified, rustls::Error> {
        Ok(rustls::client::danger::ServerCertVerified::assertion())
    }
    fn verify_tls12_signature(
        &self,
        m: &[u8],
        c: &rustls::pki_types::CertificateDer<'_>,
        d: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(m, c, d, &self.0.signature_verification_algorithms)
    }
    fn verify_tls13_signature(
        &self,
        m: &[u8],
        c: &rustls::pki_types::CertificateDer<'_>,
        d: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(m, c, d, &self.0.signature_verification_algorithms)
    }
    fn supported_verify_schemes(&self) -> Vec<rustls::SignatureScheme> {
        self.0.signature_verification_algorithms.supported_schemes()
    }
}

type Tls = rustls::StreamOwned<rustls::ClientConnection, TcpStream>;

const NS_CONN: &str = "urn:x-cast:com.google.cast.tp.connection";
const NS_BEAT: &str = "urn:x-cast:com.google.cast.tp.heartbeat";
const NS_RECV: &str = "urn:x-cast:com.google.cast.receiver";
const NS_MEDIA: &str = "urn:x-cast:com.google.cast.media";
/// Google's Default Media Receiver
const APP_ID: &str = "CC1AD845";

struct Cast {
    tls: Tls,
    buf: Vec<u8>,
    req: u64,
    transport: String,
    session: String,
    media: Option<i64>,
}

impl Cast {
    fn connect(addr: &str) -> Result<Cast, String> {
        let sa: SocketAddr = addr.parse().map_err(|_| "Bad address")?;
        let tcp = TcpStream::connect_timeout(&sa, Duration::from_secs(5)).map_err(|e| format!("Couldn't reach the Chromecast: {e}"))?;
        let provider = Arc::new(rustls::crypto::ring::default_provider());
        let cfg = rustls::ClientConfig::builder_with_provider(provider.clone())
            .with_safe_default_protocol_versions()
            .map_err(|e| e.to_string())?
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(AnyCert(provider)))
            .with_no_client_auth();
        let conn = rustls::ClientConnection::new(Arc::new(cfg), rustls::pki_types::ServerName::IpAddress(sa.ip().into())).map_err(|e| e.to_string())?;
        let mut tls = rustls::StreamOwned::new(conn, tcp);
        // The handshake, before the short read timeouts of the session
        tls.sock.set_read_timeout(Some(Duration::from_secs(5))).ok();
        while tls.conn.is_handshaking() {
            tls.conn.complete_io(&mut tls.sock).map_err(|e| format!("Couldn't connect securely: {e}"))?;
        }
        tls.sock.set_read_timeout(Some(Duration::from_millis(100))).ok();
        let mut c = Cast { tls, buf: Vec::new(), req: 0, transport: String::new(), session: String::new(), media: None };
        c.send("receiver-0", NS_CONN, json!({ "type": "CONNECT" }))?;
        c.request("receiver-0", NS_RECV, json!({ "type": "LAUNCH", "appId": APP_ID }))?;
        // Waits for the player app to open
        let end = Instant::now() + Duration::from_secs(15);
        while c.transport.is_empty() {
            if Instant::now() > end {
                return Err("The Chromecast didn't open its player".into());
            }
            c.read()?;
        }
        let t = c.transport.clone();
        c.send(&t, NS_CONN, json!({ "type": "CONNECT" }))?;
        Ok(c)
    }
    fn send(&mut self, dst: &str, ns: &str, v: Value) -> Result<(), String> {
        self.tls.write_all(&cast_frame("sender-0", dst, ns, &v.to_string())).map_err(|e| format!("The Chromecast stopped answering: {e}"))
    }
    fn request(&mut self, dst: &str, ns: &str, mut v: Value) -> Result<(), String> {
        self.req += 1;
        v["requestId"] = json!(self.req);
        self.send(dst, ns, v)
    }
    /// Reads what arrived; returns the media statuses
    fn read(&mut self) -> Result<Vec<Value>, String> {
        let mut tmp = [0u8; 8192];
        match self.tls.read(&mut tmp) {
            Ok(0) => return Err("The Chromecast closed the connection".into()),
            Ok(n) => self.buf.extend_from_slice(&tmp[..n]),
            Err(e) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(e) => return Err(format!("The Chromecast stopped answering: {e}")),
        }
        let mut out = Vec::new();
        while self.buf.len() >= 4 {
            let n = u32::from_be_bytes([self.buf[0], self.buf[1], self.buf[2], self.buf[3]]) as usize;
            if self.buf.len() < 4 + n {
                break;
            }
            let msg: Vec<u8> = self.buf.drain(..4 + n).skip(4).collect();
            let Some((ns, payload)) = read_frame(&msg) else { continue };
            let v: Value = serde_json::from_str(&payload).unwrap_or(Value::Null);
            match (ns.as_str(), v["type"].as_str().unwrap_or("")) {
                (NS_BEAT, "PING") => self.send("receiver-0", NS_BEAT, json!({ "type": "PONG" }))?,
                (NS_RECV, "RECEIVER_STATUS") => {
                    let app = v["status"]["applications"].as_array().and_then(|a| a.iter().find(|x| x["appId"] == APP_ID).cloned());
                    match app {
                        Some(a) => {
                            self.transport = a["transportId"].as_str().unwrap_or("").to_string();
                            self.session = a["sessionId"].as_str().unwrap_or("").to_string();
                        }
                        // Someone else opened another app on the device
                        None if !self.transport.is_empty() => return Err("The Chromecast is playing something else now".into()),
                        None => {}
                    }
                }
                (NS_MEDIA, "MEDIA_STATUS") => {
                    if let Some(s) = v["status"].as_array().and_then(|a| a.first()) {
                        if let Some(id) = s["mediaSessionId"].as_i64() {
                            self.media = Some(id);
                        }
                        out.push(s.clone());
                    }
                }
                (NS_MEDIA, "LOAD_FAILED") => return Err("The Chromecast couldn't play this song".into()),
                (NS_CONN, "CLOSE") => return Err("The Chromecast closed the connection".into()),
                _ => {}
            }
        }
        Ok(out)
    }
    fn media(&mut self, kind: &str, extra: Value) -> Result<(), String> {
        let Some(id) = self.media else { return Ok(()) };
        let mut v = json!({ "type": kind, "mediaSessionId": id });
        if let (Some(o), Some(e)) = (v.as_object_mut(), extra.as_object()) {
            o.extend(e.clone());
        }
        let t = self.transport.clone();
        self.request(&t, NS_MEDIA, v)
    }
}

/* ───────────── A session ───────────── */

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CastLoad {
    id: u64,
    path: String,
    title: String,
    artist: String,
    album: String,
    cover: Option<String>,
    duration_ms: u64,
    start_ms: u64,
    paused: bool,
}

enum Cmd {
    Load(Box<(CastLoad, String, String, Option<String>)>),
    Play,
    Pause,
    Seek(u64),
    Volume(f64),
    Stop,
}

struct Session {
    tx: Sender<Cmd>,
    device: Device,
}

static SESSION: Mutex<Option<Session>> = Mutex::new(None);

/// What the device does now, for the UI
#[derive(Default)]
struct Now {
    id: u64,
    pos: u64,
    dur: u64,
    playing: bool,
    seen_playing: bool,
    stopping: bool,
    start_at: Option<u64>,
}

fn emit(app: &AppHandle, v: Value) {
    let _ = app.emit("cast", v);
}

fn run_dlna(app: AppHandle, d: Device, rx: Receiver<Cmd>) {
    let av = |action: &str, args: &str| soap(&d.addr, &d.av_type, action, &format!("<InstanceID>0</InstanceID>{args}"));
    let mut now = Now::default();
    let mut errors = 0;
    loop {
        match rx.recv_timeout(Duration::from_millis(900)) {
            Ok(cmd) => {
                let r = match cmd {
                    Cmd::Load(b) => {
                        let (l, url, mime, cover) = *b;
                        now = Now { id: l.id, dur: l.duration_ms, start_at: (l.start_ms > 0).then_some(l.start_ms), ..Now::default() };
                        let art = cover.map(|c| format!("<upnp:albumArtURI>{}</upnp:albumArtURI>", xml_escape(&c))).unwrap_or_default();
                        let didl = format!(
                            r#"<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="1" parentID="0" restricted="1"><dc:title>{}</dc:title><dc:creator>{}</dc:creator><upnp:artist>{}</upnp:artist><upnp:album>{}</upnp:album>{art}<upnp:class>object.item.audioItem.musicTrack</upnp:class><res protocolInfo="http-get:*:{mime}:*" duration="{}.000">{}</res></item></DIDL-Lite>"#,
                            xml_escape(&l.title),
                            xml_escape(&l.artist),
                            xml_escape(&l.artist),
                            xml_escape(&l.album),
                            hms(l.duration_ms),
                            xml_escape(&url)
                        );
                        let _ = av("Stop", "");
                        av("SetAVTransportURI", &format!("<CurrentURI>{}</CurrentURI><CurrentURIMetaData>{}</CurrentURIMetaData>", xml_escape(&url), xml_escape(&didl)))
                            .and_then(|_| if l.paused { Ok(String::new()) } else { av("Play", "<Speed>1</Speed>") })
                    }
                    Cmd::Play => av("Play", "<Speed>1</Speed>"),
                    Cmd::Pause => av("Pause", ""),
                    Cmd::Seek(ms) => {
                        now.pos = ms;
                        av("Seek", &format!("<Unit>REL_TIME</Unit><Target>{}</Target>", hms(ms)))
                    }
                    Cmd::Volume(v) if !d.rc_url.is_empty() => soap(
                        &d.rc_url,
                        &d.rc_type,
                        "SetVolume",
                        &format!("<InstanceID>0</InstanceID><Channel>Master</Channel><DesiredVolume>{}</DesiredVolume>", (v * 100.0).round() as u32),
                    ),
                    Cmd::Volume(_) => Ok(String::new()),
                    Cmd::Stop => {
                        let _ = av("Stop", "");
                        break;
                    }
                };
                if let Err(e) = r {
                    emit(&app, json!({ "kind": "error", "id": now.id, "message": e }));
                }
            }
            Err(RecvTimeoutError::Disconnected) => break,
            Err(RecvTimeoutError::Timeout) => {}
        }
        if now.id == 0 {
            continue;
        }
        // Where the device is
        let (Ok(pos), Ok(state)) = (av("GetPositionInfo", ""), av("GetTransportInfo", "")) else {
            errors += 1;
            if errors >= 8 {
                emit(&app, json!({ "kind": "closed", "message": "The speaker stopped answering" }));
                break;
            }
            continue;
        };
        errors = 0;
        now.pos = parse_hms(tag(&pos, "RelTime").unwrap_or("0"));
        let d_ms = parse_hms(tag(&pos, "TrackDuration").unwrap_or("0"));
        if d_ms > 0 {
            now.dur = d_ms;
        }
        let st = tag(&state, "CurrentTransportState").unwrap_or("");
        now.playing = st == "PLAYING";
        if now.playing {
            now.seen_playing = true;
            if let Some(ms) = now.start_at.take() {
                let _ = av("Seek", &format!("<Unit>REL_TIME</Unit><Target>{}</Target>", hms(ms)));
                now.pos = ms;
            }
        }
        emit(&app, json!({ "kind": "time", "id": now.id, "pos": now.pos, "dur": now.dur, "playing": now.playing }));
        if now.seen_playing && (st == "STOPPED" || st == "NO_MEDIA_PRESENT") && !now.stopping {
            now.stopping = true;
            emit(&app, json!({ "kind": "ended", "id": now.id }));
        }
    }
}

fn run_chromecast(app: AppHandle, mut c: Cast, rx: Receiver<Cmd>) {
    let mut now = Now::default();
    let (mut beat, mut asked) = (Instant::now(), Instant::now());
    let fail = |app: &AppHandle, e: String| emit(app, json!({ "kind": "closed", "message": e }));
    loop {
        match rx.try_recv() {
            Ok(cmd) => {
                let r = match cmd {
                    Cmd::Load(b) => {
                        let (l, url, mime, cover) = *b;
                        now = Now { id: l.id, dur: l.duration_ms, ..Now::default() };
                        c.media = None;
                        let images = cover.map(|u| json!([{ "url": u }])).unwrap_or(json!([]));
                        let t = c.transport.clone();
                        let session = c.session.clone();
                        c.request(
                            &t,
                            NS_MEDIA,
                            json!({ "type": "LOAD", "sessionId": session, "autoplay": !l.paused, "currentTime": l.start_ms as f64 / 1000.0,
                                "media": { "contentId": url, "contentType": mime, "streamType": "BUFFERED", "duration": l.duration_ms as f64 / 1000.0,
                                    "metadata": { "metadataType": 3, "title": l.title, "artist": l.artist, "albumName": l.album, "images": images } } }),
                        )
                    }
                    Cmd::Play => c.media("PLAY", json!({})),
                    Cmd::Pause => c.media("PAUSE", json!({})),
                    Cmd::Seek(ms) => c.media("SEEK", json!({ "currentTime": ms as f64 / 1000.0 })),
                    Cmd::Volume(v) => c.request("receiver-0", NS_RECV, json!({ "type": "SET_VOLUME", "volume": { "level": v.clamp(0.0, 1.0) } })),
                    Cmd::Stop => {
                        let s = c.session.clone();
                        let _ = c.request("receiver-0", NS_RECV, json!({ "type": "STOP", "sessionId": s }));
                        break;
                    }
                };
                if let Err(e) = r {
                    fail(&app, e);
                    break;
                }
                continue;
            }
            Err(std::sync::mpsc::TryRecvError::Disconnected) => break,
            Err(std::sync::mpsc::TryRecvError::Empty) => {}
        }
        let statuses = match c.read() {
            Ok(s) => s,
            Err(e) => {
                // A song the device couldn't play: the UI moves on; the rest ends the session
                if e.contains("couldn't play") {
                    emit(&app, json!({ "kind": "error", "id": now.id, "message": e }));
                    continue;
                }
                fail(&app, e);
                break;
            }
        };
        for s in statuses {
            if let Some(t) = s["currentTime"].as_f64() {
                now.pos = (t * 1000.0) as u64;
            }
            if let Some(d) = s["media"]["duration"].as_f64() {
                now.dur = (d * 1000.0) as u64;
            }
            let st = s["playerState"].as_str().unwrap_or("");
            now.playing = st == "PLAYING" || st == "BUFFERING";
            now.seen_playing |= now.playing;
            emit(&app, json!({ "kind": "time", "id": now.id, "pos": now.pos, "dur": now.dur, "playing": now.playing }));
            if st == "IDLE" && s["idleReason"] == "FINISHED" && !now.stopping && now.id != 0 {
                now.stopping = true;
                emit(&app, json!({ "kind": "ended", "id": now.id }));
            } else if st == "IDLE" && s["idleReason"] == "ERROR" {
                emit(&app, json!({ "kind": "error", "id": now.id, "message": "The Chromecast couldn't play this song" }));
            }
        }
        if beat.elapsed() > Duration::from_secs(5) {
            beat = Instant::now();
            if let Err(e) = c.send("receiver-0", NS_BEAT, json!({ "type": "PING" })) {
                fail(&app, e);
                break;
            }
        }
        if now.playing && asked.elapsed() > Duration::from_secs(1) {
            asked = Instant::now();
            let _ = c.media("GET_STATUS", json!({}));
        }
    }
}

#[tauri::command]
pub async fn cast_connect(app: AppHandle, device: Device) -> Result<(), String> {
    cast_disconnect();
    tauri::async_runtime::spawn_blocking(move || {
        let (tx, rx) = channel();
        files()?;
        let a = app.clone();
        match device.kind.as_str() {
            "chromecast" => {
                let c = Cast::connect(&device.addr)?;
                thread::spawn(move || run_chromecast(a, c, rx));
            }
            _ => {
                // Checks the speaker answers before saying it's connected
                soap(&device.addr, &device.av_type, "GetTransportInfo", "<InstanceID>0</InstanceID>").map_err(|_| format!("{} didn't answer", device.name))?;
                let d = device.clone();
                thread::spawn(move || run_dlna(a, d, rx));
            }
        }
        *SESSION.lock().unwrap() = Some(Session { tx, device });
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

fn send(cmd: Cmd) -> Result<(), String> {
    let s = SESSION.lock().unwrap();
    let s = s.as_ref().ok_or("Not connected to a speaker")?;
    s.tx.send(cmd).map_err(|_| "The connection to the speaker ended".to_string())
}

#[tauri::command]
pub async fn cast_load(load: CastLoad) -> Result<(), String> {
    let kind = SESSION.lock().unwrap().as_ref().map(|s| s.device.kind.clone()).ok_or("Not connected to a speaker")?;
    tauri::async_runtime::spawn_blocking(move || {
        let src = PathBuf::from(&load.path);
        // Formats the device may not play go as MP3 (made once, kept in the cache)
        let file = if playable(&kind, &src) {
            src
        } else {
            use md5::{Digest, Md5};
            let out = crate::data_dir().join("cache").join("cast").join(format!("{:x}.mp3", Md5::digest(load.path.as_bytes())));
            if !out.exists() {
                std::fs::create_dir_all(out.parent().unwrap()).map_err(|e| e.to_string())?;
                crate::library::encode_mp3(&load.path, &out, 320)?;
            }
            out
        };
        let url = share(&file, &format!("t{}", load.id))?;
        let cover = load.cover.as_ref().map(PathBuf::from).filter(|p| p.is_file()).and_then(|p| share(&p, &format!("c{}", load.id)).ok());
        send(Cmd::Load(Box::new((load.clone(), url, mime_of(&file).to_string(), cover))))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn cast_cmd(cmd: String, ms: Option<u64>) -> Result<(), String> {
    send(match cmd.as_str() {
        "play" => Cmd::Play,
        "pause" => Cmd::Pause,
        "seek" => Cmd::Seek(ms.unwrap_or(0)),
        _ => return Err(format!("Unknown command {cmd}")),
    })
}

#[tauri::command]
pub fn cast_volume(volume: f64) -> Result<(), String> {
    send(Cmd::Volume(volume))
}

#[tauri::command]
pub fn cast_disconnect() {
    if let Some(s) = SESSION.lock().unwrap().take() {
        let _ = s.tx.send(Cmd::Stop);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_renderer_description() {
        let xml = r#"<?xml version="1.0"?><root><device><friendlyName>Living Room &amp; Kitchen</friendlyName><modelName>Play:1</modelName><UDN>uuid:RINCON_1</UDN>
          <serviceList><service><serviceType>urn:schemas-upnp-org:service:RenderingControl:1</serviceType><controlURL>/MediaRenderer/RenderingControl/Control</controlURL></service>
          <service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><controlURL>MediaRenderer/AVTransport/Control</controlURL></service></serviceList></device></root>"#;
        let d = read_description("http://10.0.0.5:1400/xml/device_description.xml", xml).unwrap();
        assert_eq!(d.name, "Living Room & Kitchen");
        assert_eq!(d.addr, "http://10.0.0.5:1400/MediaRenderer/AVTransport/Control");
        assert_eq!(d.rc_url, "http://10.0.0.5:1400/MediaRenderer/RenderingControl/Control");
        assert_eq!(d.av_type, "urn:schemas-upnp-org:service:AVTransport:1");
        // Without AVTransport it can't play
        assert!(read_description("http://x/", "<root><friendlyName>TV</friendlyName></root>").is_none());
    }

    #[test]
    fn times_and_frames() {
        assert_eq!(hms(3_725_400), "1:02:05");
        assert_eq!(parse_hms("0:03:45.500"), 225_500);
        let f = cast_frame("sender-0", "receiver-0", NS_CONN, r#"{"type":"CONNECT"}"#);
        let n = u32::from_be_bytes([f[0], f[1], f[2], f[3]]) as usize;
        assert_eq!(n, f.len() - 4);
        assert_eq!(read_frame(&f[4..]), Some((NS_CONN.to_string(), r#"{"type":"CONNECT"}"#.to_string())));
    }

    #[test]
    fn reads_a_chromecast_answer() {
        // A reply with TXT (fn, md), SRV (port 8009) and A (10.0.0.7) records
        let mut b = vec![0, 0, 0x84, 0, 0, 0, 0, 3, 0, 0, 0, 0];
        let name = |b: &mut Vec<u8>| {
            for p in ["Chromecast-abc", "_googlecast", "_tcp", "local"] {
                b.push(p.len() as u8);
                b.extend_from_slice(p.as_bytes());
            }
            b.push(0);
        };
        let rec = |b: &mut Vec<u8>, ty: u16, data: &[u8]| {
            b.extend_from_slice(&[0xC0, 12]);
            b.extend_from_slice(&ty.to_be_bytes());
            b.extend_from_slice(&[0, 1, 0, 0, 0, 120]);
            b.extend_from_slice(&(data.len() as u16).to_be_bytes());
            b.extend_from_slice(data);
        };
        // The first record carries the full name; the others point at it
        name(&mut b);
        b.extend_from_slice(&[0, 16, 0, 1, 0, 0, 0, 120]);
        let mut txt = Vec::new();
        for s in ["id=abc123", "md=Chromecast Audio", "fn=Kitchen speaker"] {
            txt.push(s.len() as u8);
            txt.extend_from_slice(s.as_bytes());
        }
        b.extend_from_slice(&(txt.len() as u16).to_be_bytes());
        b.extend_from_slice(&txt);
        rec(&mut b, 33, &[0, 0, 0, 0, 0x1F, 0x49, 0xC0, 12]);
        rec(&mut b, 1, &[10, 0, 0, 7]);
        let mut out = HashMap::new();
        read_mdns(&b, IpAddr::V4(Ipv4Addr::new(10, 0, 0, 99)), &mut out).unwrap();
        let d = &out["abc123"];
        assert_eq!((d.name.as_str(), d.addr.as_str(), d.model.as_str()), ("Kitchen speaker", "10.0.0.7:8009", "Chromecast Audio"));
    }

    /// Lists the devices on this network (cargo test --release discover_now -- --ignored --nocapture)
    #[test]
    #[ignore]
    fn discover_now() {
        let wait = Duration::from_millis(2500);
        let cc = thread::spawn(move || mdns(wait));
        for d in ssdp(wait).into_iter().chain(cc.join().unwrap()) {
            println!("{:<10} {:<30} {} {}", d.kind, d.name, d.model, d.addr);
        }
    }
}
