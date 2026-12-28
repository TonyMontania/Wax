//! Album info from several sources: MusicBrainz, Deezer, iTunes (Apple Music) and, with a
//! personal token, Discogs. Searching asks all of them at once and lists what each found, so
//! the tags can be filled in even when one of them is down (MusicBrainz often is).

use std::sync::mpsc::channel;
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::http;
use crate::online::{credit, mb_get, mb_get_within};

#[derive(Serialize, Clone, Debug)]
pub struct Release {
    pub source: String,
    pub id: String,
    pub title: String,
    pub artist: String,
    pub date: String,
    pub country: String,
    pub tracks: u64,
    pub format: String,
    pub thumb: String,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub disc: u64,
    pub number: u64,
    pub title: String,
    pub artist: String,
    pub artists: Vec<String>,
    pub length_ms: u64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Detail {
    pub source: String,
    pub title: String,
    pub artist: String,
    pub year: u32,
    pub genres: Vec<String>,
    pub label: String,
    pub tracks: Vec<Track>,
}

#[derive(Serialize)]
pub struct SearchResult {
    releases: Vec<Release>,
    /// Sources that didn't answer, with why
    failed: Vec<(String, String)>,
}

fn s(v: &Value) -> String {
    v.as_str().unwrap_or_default().to_string()
}

fn year_of(date: &str) -> u32 {
    date.get(..4).and_then(|y| y.parse().ok()).unwrap_or(0)
}

/// "hip hop" → "Hip Hop"; at most 3, no repeats
fn tidy_genres<I: IntoIterator<Item = String>>(list: I) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for g in list {
        let g = g
            .split(' ')
            .map(|w| {
                let mut c = w.chars();
                c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
            })
            .collect::<Vec<_>>()
            .join(" ");
        if !g.is_empty() && !out.iter().any(|x| x.eq_ignore_ascii_case(&g)) && out.len() < 3 {
            out.push(g);
        }
    }
    out
}

pub(crate) fn get_json(url: &str, query: &[(&str, &str)], auth: Option<&str>) -> Result<Value, String> {
    let mut req = http().get(url);
    for (k, v) in query {
        req = req.query(*k, *v);
    }
    if let Some(a) = auth {
        req = req.header("Authorization", a);
    }
    req.call().map_err(|e| e.to_string())?.body_mut().read_json::<Value>().map_err(|e| e.to_string())
}

/* ───────────── MusicBrainz ───────────── */

fn mb_search(artist: &str, album: &str, patience: Duration) -> Result<Vec<Release>, String> {
    let esc = |s: &str| s.replace('"', "");
    let q = format!("release:\"{}\" AND artist:\"{}\"", esc(album), esc(artist));
    let v = mb_get_within("release/", &[("query", &q), ("limit", "12")], patience)?;
    Ok(v["releases"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|r| Release {
            source: "musicbrainz".into(),
            id: s(&r["id"]),
            title: s(&r["title"]),
            artist: credit(&r["artist-credit"]).0,
            date: s(&r["date"]),
            country: s(&r["country"]),
            tracks: r["track-count"].as_u64().unwrap_or(0),
            format: r["media"].as_array().into_iter().flatten().filter_map(|m| m["format"].as_str()).collect::<Vec<_>>().join(" + "),
            thumb: String::new(),
        })
        .collect())
}

fn mb_release(id: &str) -> Result<Detail, String> {
    let v = mb_get(&format!("release/{id}"), &[("inc", "recordings+artist-credits+genres+release-groups+labels")])?;
    let mut genres: Vec<(u64, String)> = v["genres"]
        .as_array()
        .into_iter()
        .chain(v["release-group"]["genres"].as_array())
        .flatten()
        .filter_map(|g| Some((g["count"].as_u64().unwrap_or(0), g["name"].as_str()?.to_string())))
        .collect();
    genres.sort_by_key(|g| std::cmp::Reverse(g.0));
    let mut tracks = Vec::new();
    for m in v["media"].as_array().into_iter().flatten() {
        let disc = m["position"].as_u64().unwrap_or(1);
        for t in m["tracks"].as_array().into_iter().flatten() {
            let (artist, artists) = credit(&t["artist-credit"]);
            tracks.push(Track { disc, number: t["position"].as_u64().unwrap_or(0), title: s(&t["title"]), artist, artists, length_ms: t["length"].as_u64().unwrap_or(0) });
        }
    }
    Ok(Detail {
        source: "musicbrainz".into(),
        title: s(&v["title"]),
        artist: credit(&v["artist-credit"]).0,
        year: year_of(v["date"].as_str().unwrap_or("")),
        genres: tidy_genres(genres.into_iter().map(|g| g.1)),
        label: v["label-info"].as_array().and_then(|l| l.first()).map(|l| s(&l["label"]["name"])).unwrap_or_default(),
        tracks,
    })
}

/* ───────────── Deezer ───────────── */

fn dz_search(artist: &str, album: &str) -> Result<Vec<Release>, String> {
    let mut out: Vec<Release> = Vec::new();
    for q in [format!("artist:\"{artist}\" album:\"{album}\""), format!("{artist} {album}")] {
        let v = get_json("https://api.deezer.com/search/album", &[("q", &q), ("limit", "10")], None)?;
        if let Some(e) = v["error"]["message"].as_str() {
            return Err(e.to_string());
        }
        for a in v["data"].as_array().into_iter().flatten() {
            let id = a["id"].as_u64().unwrap_or(0).to_string();
            if out.iter().any(|r| r.id == id) {
                continue;
            }
            out.push(Release {
                source: "deezer".into(),
                id,
                title: s(&a["title"]),
                artist: s(&a["artist"]["name"]),
                date: String::new(),
                country: String::new(),
                tracks: a["nb_tracks"].as_u64().unwrap_or(0),
                format: s(&a["record_type"]),
                thumb: s(&a["cover_medium"]),
            });
        }
        if !out.is_empty() {
            break;
        }
    }
    Ok(out)
}

/// "Song (feat. A & B)" → ["A", "B"]
fn featured(title: &str) -> Vec<String> {
    let l = title.to_lowercase();
    let Some(i) = ["feat. ", "feat ", "ft. ", "featuring "].iter().find_map(|p| l.find(p).map(|i| i + p.len())) else { return Vec::new() };
    title[i..].trim_end_matches([')', ']']).split([',', '&']).flat_map(|p| p.split(" and ")).map(|p| p.trim().to_string()).filter(|p| !p.is_empty()).collect()
}

fn dz_release(id: &str) -> Result<Detail, String> {
    let a = get_json(&format!("https://api.deezer.com/album/{id}"), &[], None)?;
    if let Some(e) = a["error"]["message"].as_str() {
        return Err(e.to_string());
    }
    let list = get_json(&format!("https://api.deezer.com/album/{id}/tracks"), &[("limit", "500")], None)?;
    let tracks = list["data"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|t| {
            let artist = s(&t["artist"]["name"]);
            let mut artists = vec![artist.clone()];
            artists.extend(featured(t["title"].as_str().unwrap_or("")));
            artists.dedup();
            Track {
                disc: t["disk_number"].as_u64().unwrap_or(1),
                number: t["track_position"].as_u64().unwrap_or(0),
                title: s(&t["title"]),
                artist,
                artists,
                length_ms: t["duration"].as_u64().unwrap_or(0) * 1000,
            }
        })
        .collect();
    Ok(Detail {
        source: "deezer".into(),
        title: s(&a["title"]),
        artist: s(&a["artist"]["name"]),
        year: year_of(a["release_date"].as_str().unwrap_or("")),
        genres: tidy_genres(a["genres"]["data"].as_array().into_iter().flatten().map(|g| s(&g["name"]))),
        label: s(&a["label"]),
        tracks,
    })
}

/* ───────────── iTunes (Apple Music) ───────────── */

fn it_search(artist: &str, album: &str) -> Result<Vec<Release>, String> {
    let v = get_json("https://itunes.apple.com/search", &[("term", &format!("{artist} {album}")), ("entity", "album"), ("limit", "10")], None)?;
    Ok(v["results"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|a| Release {
            source: "itunes".into(),
            id: a["collectionId"].as_u64().unwrap_or(0).to_string(),
            title: s(&a["collectionName"]),
            artist: s(&a["artistName"]),
            date: a["releaseDate"].as_str().unwrap_or("").get(..10).unwrap_or("").to_string(),
            country: s(&a["country"]),
            tracks: a["trackCount"].as_u64().unwrap_or(0),
            format: s(&a["collectionType"]),
            thumb: s(&a["artworkUrl100"]),
        })
        .collect())
}

fn it_release(id: &str) -> Result<Detail, String> {
    let v = get_json("https://itunes.apple.com/lookup", &[("id", id), ("entity", "song"), ("limit", "300")], None)?;
    let items = v["results"].as_array().cloned().unwrap_or_default();
    let album = items.iter().find(|x| x["wrapperType"] == "collection").ok_or("iTunes doesn't have that album")?;
    let tracks = items
        .iter()
        .filter(|x| x["wrapperType"] == "track")
        .map(|t| {
            let artist = s(&t["artistName"]);
            Track {
                disc: t["discNumber"].as_u64().unwrap_or(1),
                number: t["trackNumber"].as_u64().unwrap_or(0),
                title: s(&t["trackName"]),
                artists: artist.split(" & ").flat_map(|p| p.split(", ")).map(str::to_string).collect(),
                artist,
                length_ms: t["trackTimeMillis"].as_u64().unwrap_or(0),
            }
        })
        .collect();
    Ok(Detail {
        source: "itunes".into(),
        title: s(&album["collectionName"]),
        artist: s(&album["artistName"]),
        year: year_of(album["releaseDate"].as_str().unwrap_or("")),
        genres: tidy_genres([s(&album["primaryGenreName"])]),
        label: album["copyright"].as_str().unwrap_or("").trim_start_matches(['℗', '©', ' ']).trim_start_matches(|c: char| c.is_ascii_digit()).trim().to_string(),
        tracks,
    })
}

/* ───────────── Discogs (with the user's personal token) ───────────── */

static DISCOGS_TOKEN: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

/// The user's Discogs token (Settings), for lookups that run on their own (artist photos)
#[tauri::command]
pub fn set_discogs_token(token: String) {
    *DISCOGS_TOKEN.lock().unwrap() = token.trim().to_string();
}

pub(crate) fn discogs_token() -> Option<String> {
    Some(DISCOGS_TOKEN.lock().unwrap().clone()).filter(|t| !t.is_empty())
}

/// Discogs tells namesakes apart with " (2)": not part of the name
pub(crate) fn discogs_name(n: &str) -> String {
    let n = n.trim();
    match n.rfind(" (") {
        Some(i) if n.ends_with(')') && n[i + 2..n.len() - 1].chars().all(|c| c.is_ascii_digit()) => n[..i].to_string(),
        _ => n.to_string(),
    }
}

pub(crate) fn discogs_get(path: &str, query: &[(&str, &str)], token: &str) -> Result<Value, String> {
    get_json(&format!("https://api.discogs.com/{path}"), query, Some(&format!("Discogs token={token}"))).map_err(|e| format!("Discogs: {e}"))
}

fn dc_search(artist: &str, album: &str, token: &str) -> Result<Vec<Release>, String> {
    let v = discogs_get("database/search", &[("type", "release"), ("artist", artist), ("release_title", album), ("per_page", "12")], token)?;
    Ok(v["results"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|r| {
            let full = s(&r["title"]);
            let (ar, ti) = full.split_once(" - ").map(|(a, t)| (discogs_name(a), t.to_string())).unwrap_or((artist.to_string(), full.clone()));
            Release {
                source: "discogs".into(),
                id: r["id"].as_u64().unwrap_or(0).to_string(),
                title: ti,
                artist: ar,
                date: r["year"].as_str().map(str::to_string).or_else(|| r["year"].as_u64().map(|y| y.to_string())).unwrap_or_default(),
                country: s(&r["country"]),
                tracks: 0,
                format: r["format"].as_array().into_iter().flatten().filter_map(|f| f.as_str()).take(3).collect::<Vec<_>>().join(", "),
                thumb: s(&r["thumb"]),
            }
        })
        .collect())
}

/// "Artist A", " & ", "Artist B (2)" → ("Artist A & Artist B", [A, B])
fn dc_artists(list: &Value) -> (String, Vec<String>) {
    let mut text = String::new();
    let mut names = Vec::new();
    for a in list.as_array().into_iter().flatten() {
        let name = discogs_name(a["anv"].as_str().filter(|x| !x.is_empty()).unwrap_or(a["name"].as_str().unwrap_or("")));
        text.push_str(&name);
        let join = a["join"].as_str().unwrap_or("").trim();
        if !join.is_empty() {
            text.push_str(if join == "," { ", " } else { " " });
            if join != "," {
                text.push_str(join);
                text.push(' ');
            }
        }
        names.push(name);
    }
    (text.trim().to_string(), names)
}

/// Discogs positions: "3", "1-3" / "CD2-3" (disc 2), "A1", "B2" (vinyl sides: numbered in order)
fn dc_tracks(list: &Value, album_artist: &str) -> Vec<Track> {
    let mut out = Vec::new();
    let mut counts: std::collections::HashMap<u64, u64> = std::collections::HashMap::new();
    for t in list.as_array().into_iter().flatten().filter(|t| t["type_"].as_str().unwrap_or("track") == "track") {
        let pos = t["position"].as_str().unwrap_or("");
        let disc = pos.split_once(['-', '.']).and_then(|(d, _)| d.trim_start_matches(|c: char| c.is_ascii_alphabetic()).parse().ok()).unwrap_or(1);
        let n = counts.entry(disc).or_default();
        *n += 1;
        let (artist, artists) = if t["artists"].is_array() { dc_artists(&t["artists"]) } else { (album_artist.to_string(), vec![album_artist.to_string()]) };
        let length_ms = t["duration"].as_str().and_then(|d| d.split_once(':')).and_then(|(m, s)| Some((m.parse::<u64>().ok()? * 60 + s.parse::<u64>().ok()?) * 1000)).unwrap_or(0);
        out.push(Track { disc, number: *n, title: s(&t["title"]), artist, artists, length_ms });
    }
    out
}

fn dc_release(id: &str, token: &str) -> Result<Detail, String> {
    let v = discogs_get(&format!("releases/{id}"), &[], token)?;
    let (artist, _) = dc_artists(&v["artists"]);
    let genres = v["styles"].as_array().into_iter().chain(v["genres"].as_array()).flatten().map(s);
    Ok(Detail {
        source: "discogs".into(),
        title: s(&v["title"]),
        tracks: dc_tracks(&v["tracklist"], &artist),
        artist,
        year: v["year"].as_u64().unwrap_or(0) as u32,
        genres: tidy_genres(genres),
        label: v["labels"].as_array().and_then(|l| l.first()).map(|l| discogs_name(l["name"].as_str().unwrap_or(""))).unwrap_or_default(),
    })
}

/* ───────────── About an album ───────────── */

/// What an album's page says about it: a text (Last.fm or Wikipedia) and a few facts (Deezer or Apple Music)
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct About {
    pub text: String,
    pub source: String,
    pub url: String,
    /// "2026-09-12"
    pub date: String,
    pub label: String,
    pub genres: Vec<String>,
}

/// To compare names: only letters and numbers, without "(Deluxe Edition)" or "- Single"
fn plain(name: &str) -> String {
    let l = name.to_lowercase();
    let cut = l.find(['(', '[']).filter(|&i| i > 0).unwrap_or(l.len());
    let l = l[..cut].trim();
    let l = l.strip_suffix("- single").or_else(|| l.strip_suffix("- ep")).unwrap_or(l);
    let p: String = l.chars().filter(|c| c.is_alphanumeric()).collect();
    if p.is_empty() {
        l.to_string()
    } else {
        p
    }
}

fn same_album(r: &Release, artist: &str, album: &str) -> bool {
    let (a, b) = (plain(&r.artist), plain(artist));
    plain(&r.title) == plain(album) && (a.contains(&b) || b.contains(&a))
}

fn about_facts(artist: &str, album: &str) -> Result<About, String> {
    let deezer = dz_search(artist, album).and_then(|l| match l.iter().find(|r| same_album(r, artist, album)) {
        Some(r) => {
            let a = get_json(&format!("https://api.deezer.com/album/{}", r.id), &[], None)?;
            Ok(Some(About {
                date: s(&a["release_date"]),
                label: s(&a["label"]),
                genres: tidy_genres(a["genres"]["data"].as_array().into_iter().flatten().map(|g| s(&g["name"]))),
                ..Default::default()
            }))
        }
        None => Ok(None),
    });
    if let Ok(Some(a)) = deezer {
        return Ok(a);
    }
    let list = it_search(artist, album)?;
    let Some(r) = list.iter().find(|r| same_album(r, artist, album)) else { return deezer.map(Option::unwrap_or_default) };
    let d = it_release(&r.id)?;
    Ok(About { date: r.date.clone(), label: d.label, genres: d.genres, ..Default::default() })
}

/// The introduction of the album's article, if there is one that's surely about this album
fn wikipedia(artist: &str, album: &str, lang: &str) -> Result<About, String> {
    let q = format!("{album} {artist} album");
    let query = [
        ("action", "query"),
        ("format", "json"),
        ("formatversion", "2"),
        ("generator", "search"),
        ("gsrlimit", "5"),
        ("gsrsearch", &q),
        ("prop", "extracts|info"),
        ("exintro", "1"),
        ("explaintext", "1"),
        ("exlimit", "max"),
        ("inprop", "url"),
    ];
    let v = get_json(&format!("https://{lang}.wikipedia.org/w/api.php"), &query, None)?;
    Ok(v["query"]["pages"].as_array().into_iter().flatten().find(|p| wiki_match(p, artist, album)).map_or(About::default(), |p| About {
        text: s(&p["extract"]).trim().to_string(),
        source: "Wikipedia".into(),
        url: s(&p["fullurl"]),
        ..Default::default()
    }))
}

fn wiki_match(page: &Value, artist: &str, album: &str) -> bool {
    let text = page["extract"].as_str().unwrap_or("");
    let start: String = text.chars().take(400).collect::<String>().to_lowercase();
    let song = ["is a song", "is a single", "es una canción", "es un sencillo"].iter().any(|w| start.contains(w));
    !song
        && plain(page["title"].as_str().unwrap_or("")) == plain(album)
        && start.contains(&artist.to_lowercase())
        && ["album", "álbum", " ep", "extended play", "soundtrack", "banda sonora", "mixtape"].iter().any(|w| start.contains(w))
}

fn lastfm_wiki(artist: &str, album: &str, key: &str) -> Result<About, String> {
    let params = [("artist", artist), ("album", album), ("autocorrect", "1")].map(|(k, v)| (k.to_string(), v.to_string())).into();
    let v = crate::online::lastfm_read(key, "album.getInfo", &params, 14)?;
    let wiki = &v["album"]["wiki"];
    let html = wiki["content"].as_str().or(wiki["summary"].as_str()).unwrap_or("");
    let html = html.split("<a ").next().unwrap_or("").split("User-contributed text").next().unwrap_or("");
    Ok(About { text: html.trim().to_string(), source: "Last.fm".into(), url: s(&v["album"]["url"]), ..Default::default() })
}

/// What's known about an album. `lang` "es" prefers a text in Spanish. Kept for 30 days once every source answered.
pub fn about(artist: &str, album: &str, lang: &str, lastfm: &str) -> About {
    let dir = crate::data_dir().join("cache");
    let file = dir.join(format!("{}.json", crate::file_name(&format!("about {lang} - {artist} - {album}"))));
    let fresh = std::fs::metadata(&file).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|age| age < Duration::from_secs(30 * 86400));
    if fresh {
        if let Some(a) = std::fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok()) {
            return a;
        }
    }
    thread::scope(|sc| {
        let facts = sc.spawn(|| about_facts(artist, album));
        let es = sc.spawn(|| if lang == "es" { wikipedia(artist, album, "es") } else { Ok(About::default()) });
        let fm = sc.spawn(|| if lastfm.is_empty() { Ok(About::default()) } else { lastfm_wiki(artist, album, lastfm) });
        let en = sc.spawn(|| wikipedia(artist, album, "en"));
        let facts = facts.join().unwrap_or_else(|_| Err(String::new()));
        let texts = [es, fm, en].map(|t| t.join().unwrap_or_else(|_| Err(String::new())));
        let whole = facts.is_ok() && texts.iter().all(Result::is_ok);
        let facts = facts.unwrap_or_default();
        let text = texts.into_iter().flatten().find(|t| !t.text.is_empty()).unwrap_or_default();
        let out = About { text: text.text, source: text.source, url: text.url, ..facts };
        if whole {
            let _ = std::fs::create_dir_all(&dir);
            let _ = std::fs::write(&file, serde_json::to_string(&out).unwrap_or_default());
        }
        out
    })
}

#[tauri::command]
pub async fn album_about(artist: String, album: String, lang: String, lastfm: String) -> About {
    tauri::async_runtime::spawn_blocking(move || about(&artist, &album, &lang, &lastfm)).await.unwrap_or_default()
}

/* ───────────── Commands ───────────── */

/// Asks every source at once; MusicBrainz gets a few seconds of patience, the others answer fast
#[tauri::command]
pub async fn album_search(artist: String, album: String, discogs: Option<String>) -> SearchResult {
    tauri::async_runtime::spawn_blocking(move || {
        type Answer = (String, Result<Vec<Release>, String>);
        let (tx, rx) = channel::<Answer>();
        let token = discogs.filter(|t| !t.trim().is_empty());
        let mut asked = vec!["musicbrainz", "deezer", "itunes"];
        if token.is_some() {
            asked.push("discogs");
        }
        for src in &asked {
            let (tx, a, b, src, token) = (tx.clone(), artist.clone(), album.clone(), src.to_string(), token.clone());
            thread::spawn(move || {
                let r = match src.as_str() {
                    "musicbrainz" => mb_search(&a, &b, Duration::from_secs(12)),
                    "deezer" => dz_search(&a, &b),
                    "itunes" => it_search(&a, &b),
                    _ => dc_search(&a, &b, token.as_deref().unwrap_or("")),
                };
                let _ = tx.send((src, r));
            });
        }
        drop(tx);
        let end = Instant::now() + Duration::from_secs(16);
        let (mut releases, mut failed) = (Vec::new(), Vec::new());
        let mut answered = Vec::new();
        while let Ok((src, r)) = rx.recv_timeout(end.saturating_duration_since(Instant::now())) {
            answered.push(src.clone());
            match r {
                Ok(list) => releases.extend(list),
                Err(e) => failed.push((src, e)),
            }
        }
        for src in asked.iter().filter(|s| !answered.iter().any(|a| a == *s)) {
            failed.push((src.to_string(), "didn't answer in time".into()));
        }
        SearchResult { releases, failed }
    })
    .await
    .unwrap_or(SearchResult { releases: Vec::new(), failed: Vec::new() })
}

#[tauri::command]
pub async fn album_release(source: String, id: String, discogs: Option<String>) -> Result<Detail, String> {
    tauri::async_runtime::spawn_blocking(move || match source.as_str() {
        "musicbrainz" => mb_release(&id),
        "deezer" => dz_release(&id),
        "itunes" => it_release(&id),
        "discogs" => dc_release(&id, discogs.as_deref().unwrap_or("")),
        _ => Err(format!("Unknown source {source}")),
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn discogs_positions_and_names() {
        assert_eq!(discogs_name("Ghost (2)"), "Ghost");
        assert_eq!(discogs_name("Sunn O)))"), "Sunn O)))");
        let list = json!([
            { "position": "A1", "type_": "track", "title": "One", "duration": "3:05" },
            { "position": "", "type_": "heading", "title": "Side B" },
            { "position": "B1", "type_": "track", "title": "Two", "artists": [{ "name": "X (3)", "join": "Feat." }, { "name": "Y", "join": "" }] },
        ]);
        let t = dc_tracks(&list, "Band");
        assert_eq!(t.len(), 2);
        assert_eq!((t[0].number, t[0].length_ms, t[0].artist.as_str()), (1, 185_000, "Band"));
        assert_eq!((t[1].number, t[1].artist.as_str()), (2, "X Feat. Y"));
        assert_eq!(t[1].artists, vec!["X", "Y"]);
        let cd = dc_tracks(&json!([{ "position": "1-1", "title": "a" }, { "position": "2-1", "title": "b" }, { "position": "CD2-2", "title": "c" }]), "B");
        assert_eq!(cd.iter().map(|t| (t.disc, t.number)).collect::<Vec<_>>(), vec![(1, 1), (2, 1), (2, 2)]);
    }

    #[test]
    fn featured_and_genres() {
        assert_eq!(featured("Song (feat. A & B)"), vec!["A", "B"]);
        assert_eq!(featured("Plain"), Vec::<String>::new());
        assert_eq!(tidy_genres(["hip hop".to_string(), "Hip Hop".into(), "rock".into(), "pop".into(), "jazz".into()]), vec!["Hip Hop", "Rock", "Pop"]);
    }

    #[test]
    fn right_album() {
        assert_eq!(plain("r e v e l a t 1 0 n s"), "revelat10ns");
        assert_eq!(plain("Machine - Single"), "machine");
        assert_eq!(plain("AM (Deluxe Edition)"), "am");
        assert_eq!(plain("[genesys]"), "genesys");
        let page = |t: &str, e: &str| json!({ "title": t, "extract": e });
        assert!(wiki_match(&page("AM (Arctic Monkeys album)", "AM is the fifth studio album by English rock band Arctic Monkeys."), "Arctic Monkeys", "AM"));
        assert!(!wiki_match(&page("Amber", "Amber is an album by Arctic Monkeys."), "Arctic Monkeys", "AM"));
        assert!(!wiki_match(&page("AM", "AM is a song by Arctic Monkeys, from the album AM."), "Arctic Monkeys", "AM"));
        assert!(!wiki_match(&page("AM", "AM is an album by Someone."), "Arctic Monkeys", "AM"));
    }

    /// The real services (WAX_NET=1)
    #[test]
    fn online_sources() {
        if std::env::var("WAX_NET").is_err() {
            return;
        }
        let d = dz_search("Arctic Monkeys", "AM").unwrap();
        let dd = dz_release(&d[0].id).unwrap();
        assert_eq!((dd.year, dd.tracks.len(), dd.tracks[0].title.as_str()), (2013, 12, "Do I Wanna Know?"));
        let i = it_search("Arctic Monkeys", "AM").unwrap();
        let id = &i.iter().find(|r| r.title == "AM").unwrap().id;
        let di = it_release(id).unwrap();
        assert_eq!((di.year, di.tracks.len()), (2013, 12));
        assert_eq!(di.tracks[0].number, 1);
        let f = about_facts("Arctic Monkeys", "AM").unwrap();
        assert!(f.date.starts_with("2013") && !f.label.is_empty());
        for lang in ["es", "en"] {
            assert!(wikipedia("Arctic Monkeys", "AM", lang).unwrap().text.contains("Arctic Monkeys"));
        }
    }
}
