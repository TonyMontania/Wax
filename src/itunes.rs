//! Importing from iTunes and MusicBee: their library XML ("iTunes Music Library.xml"; MusicBee
//! writes one too: Preferences → Library → "export library as iTunes XML"). Wax takes the play
//! counts, star ratings, loved songs and playlists, and matches them to its own files.

use std::collections::HashMap;
use std::fs;

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

/// A plist value (only what these files use)
#[derive(Debug, Clone)]
enum Pl {
    Dict(Vec<(String, Pl)>),
    Array(Vec<Pl>),
    Str(String),
    Int(i64),
    Bool(bool),
    Other,
}

impl Pl {
    fn get(&self, k: &str) -> Option<&Pl> {
        match self {
            Pl::Dict(v) => v.iter().find(|(key, _)| key == k).map(|(_, v)| v),
            _ => None,
        }
    }
    fn str(&self, k: &str) -> Option<&str> {
        match self.get(k)? {
            Pl::Str(s) => Some(s),
            _ => None,
        }
    }
    fn int(&self, k: &str) -> Option<i64> {
        match self.get(k)? {
            Pl::Int(n) => Some(*n),
            Pl::Str(s) => s.parse().ok(),
            _ => None,
        }
    }
    fn flag(&self, k: &str) -> bool {
        matches!(self.get(k), Some(Pl::Bool(true)))
    }
}

fn unescape(s: &str) -> String {
    if !s.contains('&') {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find('&') {
        out.push_str(&rest[..i]);
        rest = &rest[i..];
        let Some(end) = rest.find(';') else { break };
        let ent = &rest[1..end];
        match ent {
            "amp" => out.push('&'),
            "lt" => out.push('<'),
            "gt" => out.push('>'),
            "quot" => out.push('"'),
            "apos" => out.push('\''),
            _ => {
                let n = ent.strip_prefix("#x").and_then(|h| u32::from_str_radix(h, 16).ok()).or_else(|| ent.strip_prefix('#').and_then(|d| d.parse().ok()));
                match n.and_then(char::from_u32) {
                    Some(c) => out.push(c),
                    None => out.push_str(&rest[..=end]),
                }
            }
        }
        rest = &rest[end + 1..];
    }
    out.push_str(rest);
    out
}

/// A small reader for plist XML: tags and their text, nothing else
struct Reader<'a> {
    s: &'a str,
    i: usize,
}

impl<'a> Reader<'a> {
    /// The next tag: (name, closing, self-closing)
    fn tag(&mut self) -> Option<(&'a str, bool, bool)> {
        loop {
            let start = self.i + self.s[self.i..].find('<')?;
            let end = start + self.s[start..].find('>')?;
            self.i = end + 1;
            let inner = &self.s[start + 1..end];
            if inner.starts_with('?') || inner.starts_with('!') {
                continue;
            }
            let closing = inner.starts_with('/');
            let selfc = inner.ends_with('/');
            let name = inner.trim_start_matches('/').trim_end_matches('/').split_whitespace().next().unwrap_or("");
            return Some((name, closing, selfc));
        }
    }
    /// Text up to the closing tag of `name`
    fn text(&mut self, name: &str) -> String {
        let close = format!("</{name}>");
        match self.s[self.i..].find(&close) {
            Some(n) => {
                let t = unescape(&self.s[self.i..self.i + n]);
                self.i += n + close.len();
                t
            }
            None => String::new(),
        }
    }
    fn value(&mut self, name: &str, selfc: bool) -> Pl {
        match name {
            "dict" if !selfc => {
                let mut v = Vec::new();
                while let Some((n, closing, sc)) = self.tag() {
                    if closing {
                        break;
                    }
                    if n == "key" {
                        let k = self.text("key");
                        let Some((n2, _, sc2)) = self.tag() else { break };
                        v.push((k, self.value(n2, sc2)));
                    } else {
                        self.value(n, sc);
                    }
                }
                Pl::Dict(v)
            }
            "array" if !selfc => {
                let mut v = Vec::new();
                while let Some((n, closing, sc)) = self.tag() {
                    if closing {
                        break;
                    }
                    v.push(self.value(n, sc));
                }
                Pl::Array(v)
            }
            "dict" => Pl::Dict(Vec::new()),
            "array" => Pl::Array(Vec::new()),
            "true" => Pl::Bool(true),
            "false" => Pl::Bool(false),
            "string" if !selfc => Pl::Str(self.text("string")),
            "integer" if !selfc => Pl::Int(self.text("integer").trim().parse().unwrap_or(0)),
            "string" => Pl::Str(String::new()),
            n if !selfc => {
                let _ = self.text(n);
                Pl::Other
            }
            _ => Pl::Other,
        }
    }
}

fn parse(xml: &str) -> Option<Pl> {
    let mut r = Reader { s: xml, i: 0 };
    while let Some((n, closing, sc)) = r.tag() {
        if !closing && n == "dict" {
            return Some(r.value(n, sc));
        }
    }
    None
}

/// file://localhost/C:/Music/a%20b.mp3 → C:\Music\a b.mp3
fn location_to_path(loc: &str) -> Option<String> {
    let rest = loc.strip_prefix("file://")?;
    let rest = rest.strip_prefix("localhost").unwrap_or(rest);
    let decoded = crate::party::pct_decode(&rest.replace('+', "%2B"));
    // Windows drive: /C:/… ; network share: //server/…
    let p = if decoded.len() > 2 && decoded.as_bytes()[2] == b':' { decoded[1..].to_string() } else { decoded };
    Some(if cfg!(windows) { p.replace('/', "\\") } else { p })
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImportTrack {
    path: String,
    artist: String,
    title: String,
    plays: u32,
    /// 0–5 stars (iTunes keeps 0–100)
    stars: u8,
    loved: bool,
}

#[derive(Serialize)]
pub struct ImportPlaylist {
    name: String,
    /// Indexes into `tracks`
    items: Vec<usize>,
}

#[derive(Serialize)]
pub struct LibraryImport {
    source: String,
    tracks: Vec<ImportTrack>,
    playlists: Vec<ImportPlaylist>,
}

fn read_library(xml: &str) -> Result<LibraryImport, String> {
    let root = parse(xml).ok_or("This isn't an iTunes library file")?;
    let Some(Pl::Dict(tracks)) = root.get("Tracks") else {
        return Err("This file has no songs (is it an iTunes or MusicBee library XML?)".into());
    };
    let source = root.str("Application Version").map(|_| "iTunes").unwrap_or("iTunes XML").to_string();
    let mut out = Vec::new();
    let mut by_id: HashMap<i64, usize> = HashMap::new();
    for (id, t) in tracks {
        let Some(path) = t.str("Location").and_then(location_to_path) else { continue };
        let rating = t.int("Rating").unwrap_or(0);
        // A rating iTunes worked out from the album isn't the user's
        let stars = if t.flag("Rating Computed") { 0 } else { ((rating + 10) / 20).clamp(0, 5) as u8 };
        by_id.insert(id.parse().unwrap_or(-1), out.len());
        out.push(ImportTrack {
            path,
            artist: t.str("Artist").unwrap_or("").to_string(),
            title: t.str("Name").unwrap_or("").to_string(),
            plays: t.int("Play Count").unwrap_or(0).max(0) as u32,
            stars,
            loved: t.flag("Loved") || t.flag("Favorited"),
        });
    }
    let mut playlists = Vec::new();
    if let Some(Pl::Array(pls)) = root.get("Playlists") {
        for p in pls {
            // The whole library, and iTunes' own lists (Music, Movies, Podcasts…), aren't playlists of the user
            if p.flag("Master") || p.get("Distinguished Kind").is_some() || p.flag("Folder") || p.get("Smart Info").is_some() {
                continue;
            }
            let name = p.str("Name").unwrap_or("Playlist").to_string();
            let items: Vec<usize> = match p.get("Playlist Items") {
                Some(Pl::Array(v)) => v.iter().filter_map(|it| it.int("Track ID")).filter_map(|id| by_id.get(&id).copied()).collect(),
                _ => Vec::new(),
            };
            if !items.is_empty() {
                playlists.push(ImportPlaylist { name, items });
            }
        }
    }
    Ok(LibraryImport { source, tracks: out, playlists })
}

#[tauri::command]
pub async fn import_itunes(app: AppHandle) -> Result<Option<LibraryImport>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app.dialog().file().set_title("Import an iTunes or MusicBee library").add_filter("Library XML", &["xml"]).blocking_pick_file() else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        let bytes = fs::read(&path).map_err(|e| e.to_string())?;
        read_library(&String::from_utf8_lossy(&bytes)).map(Some)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_tracks_and_playlists() {
        let xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Application Version</key><string>12.13</string>
  <key>Tracks</key><dict>
    <key>101</key><dict><key>Track ID</key><integer>101</integer><key>Name</key><string>Do I Wanna Know?</string>
      <key>Artist</key><string>Arctic Monkeys</string><key>Play Count</key><integer>42</integer><key>Rating</key><integer>80</integer>
      <key>Loved</key><true/><key>Location</key><string>file://localhost/C:/Music/Arctic%20Monkeys/AM/01%20Do%20I%20Wanna%20Know%3F.mp3</string></dict>
    <key>102</key><dict><key>Track ID</key><integer>102</integer><key>Name</key><string>R U Mine?</string><key>Artist</key><string>Arctic Monkeys</string>
      <key>Rating</key><integer>60</integer><key>Rating Computed</key><true/><key>Location</key><string>file://localhost/C:/Music/R%20&amp;%20B.flac</string></dict>
  </dict>
  <key>Playlists</key><array>
    <dict><key>Name</key><string>Library</string><key>Master</key><true/><key>Playlist Items</key><array><dict><key>Track ID</key><integer>101</integer></dict></array></dict>
    <dict><key>Name</key><string>Music</string><key>Distinguished Kind</key><integer>4</integer><key>Playlist Items</key><array><dict><key>Track ID</key><integer>101</integer></dict></array></dict>
    <dict><key>Name</key><string>Night drive</string><key>Playlist Items</key><array><dict><key>Track ID</key><integer>102</integer></dict><dict><key>Track ID</key><integer>101</integer></dict></array></dict>
  </array>
</dict></plist>"#;
        let lib = read_library(xml).unwrap();
        assert_eq!(lib.tracks.len(), 2);
        let a = &lib.tracks[0];
        let sep = if cfg!(windows) { "\\" } else { "/" };
        assert_eq!(a.path, format!("C:{sep}Music{sep}Arctic Monkeys{sep}AM{sep}01 Do I Wanna Know?.mp3"));
        assert_eq!((a.plays, a.stars, a.loved), (42, 4, true));
        assert_eq!(lib.tracks[1].stars, 0, "a computed rating isn't the user's");
        assert!(lib.tracks[1].path.ends_with("R & B.flac"));
        assert_eq!(lib.playlists.len(), 1);
        assert_eq!(lib.playlists[0].name, "Night drive");
        assert_eq!(lib.playlists[0].items, vec![1, 0]);
    }
}
