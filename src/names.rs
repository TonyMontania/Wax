//! Official English names of Japanese, Chinese and Korean songs and albums, from Apple Music's US
//! store and Deezer. Only to show them: files aren't changed. Names that are only the original
//! written in Latin letters (romaji, pinyin) don't count.

use std::collections::BTreeMap;
use std::fs;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::albuminfo::get_json;

#[derive(Deserialize, Clone)]
pub struct Song {
    title: String,
    /// Seconds
    duration: f64,
}

/// Original → English
#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct Names {
    songs: BTreeMap<String, String>,
    album: Option<String>,
}

/// Kana, Han or Hangul
fn asian(s: &str) -> bool {
    s.chars().any(|c| matches!(c as u32, 0x3040..=0x30ff | 0x31f0..=0x31ff | 0x3400..=0x4dbf | 0x4e00..=0x9fff | 0xac00..=0xd7af | 0xff66..=0xff9d))
}

/// Does the whole word read as Japanese syllables? ("yoru", "kakeru", "shinjitsu"; not "snow")
fn romaji_word(w: &str) -> bool {
    let c: Vec<char> = w.chars().collect();
    let vowel = |c: char| "aiueoāīūēōâîûêô".contains(c);
    let mut i = 0;
    while i < c.len() {
        if vowel(c[i]) {
            i += 1;
            continue;
        }
        let rest: String = c[i..].iter().take(3).collect();
        // A doubled consonant: "kitto"
        if c.len() > i + 1 && c[i] == c[i + 1] && "kstpgdbc".contains(c[i]) {
            i += 1;
            continue;
        }
        let start = ["sh", "ch", "ts", "ky", "gy", "ny", "hy", "by", "py", "my", "ry"].iter().find(|s| rest.starts_with(**s)).map_or(1, |s| s.len());
        if start == 1 && c[i] == 'n' && c.get(i + 1).is_none_or(|&n| !vowel(n)) {
            i += 1; // "n" on its own: "kanpai"
            continue;
        }
        if start == 1 && !"kgsztdnhbpmyrwjf".contains(c[i]) || !c.get(i + start).is_some_and(|&v| vowel(v)) {
            return false;
        }
        i += start + 1;
    }
    !c.is_empty()
}

/// An English name for `original`: Latin letters, and not just how the original sounds
fn english(original: &str, name: &str) -> bool {
    if asian(name) || !name.chars().any(|c| c.is_ascii_alphabetic()) || name == original {
        return false;
    }
    // Katakana is for foreign words: "ファンファーレ" is "Fanfare", whatever it sounds like
    if !original.chars().any(|c| asian(&c.to_string()) && !(0x30a0..=0x30ff).contains(&(c as u32))) {
        return true;
    }
    let words: Vec<String> = name.to_lowercase().split(|c: char| !c.is_alphabetic()).filter(|w| !w.is_empty()).map(str::to_string).collect();
    !words.iter().all(|w| romaji_word(w))
}

/// Pairs the songs of the library with a store's, in order and by how long they last (editions
/// may have more or fewer songs). None if too few match for it to be the same album.
fn align(ours: &[Song], theirs: &[(String, f64)]) -> Option<Vec<(usize, usize)>> {
    let (n, m) = (ours.len(), theirs.len());
    let near = |i: usize, j: usize| ours[i].duration > 0.0 && (ours[i].duration - theirs[j].1).abs() <= 3.0;
    let mut best = vec![vec![0usize; m + 1]; n + 1];
    for i in (0..n).rev() {
        for j in (0..m).rev() {
            best[i][j] = best[i + 1][j].max(best[i][j + 1]).max(if near(i, j) { best[i + 1][j + 1] + 1 } else { 0 });
        }
    }
    // One or two songs could last the same by chance: those are looked for on their own
    if n < 3 || best[0][0] * 10 < n * 8 {
        return None;
    }
    let (mut i, mut j, mut out) = (0, 0, Vec::new());
    while i < n && j < m {
        if near(i, j) && best[i][j] == best[i + 1][j + 1] + 1 {
            out.push((i, j));
            i += 1;
            j += 1;
        } else if best[i + 1][j] >= best[i][j + 1] {
            i += 1;
        } else {
            j += 1;
        }
    }
    Some(out)
}

const SEARCH: &str = "https://itunes.apple.com/search";

fn text(v: &Value) -> String {
    v.as_str().unwrap_or_default().to_string()
}

/// An album in a store: its name, its songs' names and lengths, and their names in the store of the
/// album's own country (original → position)
struct Edition {
    title: String,
    tracks: Vec<(String, f64)>,
    originals: BTreeMap<String, usize>,
}

/// To compare original titles: "16号廃墟" and "１６号廃墟" are the same
fn key(s: &str) -> String {
    let half = s.chars().map(|c| if (0xff01..=0xff5e).contains(&(c as u32)) { char::from_u32(c as u32 - 0xfee0).unwrap_or(c) } else { c });
    half.filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

/// The Apple stores that would have the original titles
fn countries(sample: &str) -> &'static [&'static str] {
    if sample.chars().any(|c| (0xac00..=0xd7af).contains(&(c as u32))) {
        &["KR"]
    } else if sample.chars().any(|c| (0x3040..=0x30ff).contains(&(c as u32))) {
        &["JP"]
    } else {
        &["JP", "TW"]
    }
}

/// The songs of an album in a store: (id, name, seconds)
fn apple_songs(id: &str, country: &str) -> Result<Vec<(u64, String, f64)>, String> {
    let v = get_json("https://itunes.apple.com/lookup", &[("id", id), ("entity", "song"), ("country", country), ("limit", "200")], None)?;
    let songs = v["results"].as_array().into_iter().flatten().filter(|t| t["wrapperType"] == "track");
    Ok(songs.map(|t| (t["trackId"].as_u64().unwrap_or(0), text(&t["trackName"]), t["trackTimeMillis"].as_f64().unwrap_or(0.0) / 1000.0)).collect())
}

fn apple(query: &str, sample: &str) -> Result<Vec<Edition>, String> {
    let found = get_json(SEARCH, &[("term", query), ("entity", "album"), ("country", "US"), ("limit", "3")], None)?;
    let mut out = Vec::new();
    for a in found["results"].as_array().into_iter().flatten() {
        let id = a["collectionId"].as_u64().unwrap_or(0).to_string();
        let songs = apple_songs(&id, "US")?;
        let mut originals = BTreeMap::new();
        for c in countries(sample) {
            for (id, name, _) in apple_songs(&id, c)? {
                if let Some(i) = songs.iter().position(|s| s.0 == id).filter(|_| asian(&name)) {
                    originals.entry(key(&name)).or_insert(i);
                }
            }
        }
        out.push(Edition { title: text(&a["collectionName"]), tracks: songs.into_iter().map(|s| (s.1, s.2)).collect(), originals });
    }
    Ok(out)
}

fn deezer(query: &str, _: &str) -> Result<Vec<Edition>, String> {
    let found = get_json("https://api.deezer.com/search/album", &[("q", query), ("limit", "3")], None)?;
    let mut out = Vec::new();
    for a in found["data"].as_array().into_iter().flatten() {
        let v = get_json(&format!("https://api.deezer.com/album/{}/tracks", a["id"].as_u64().unwrap_or(0)), &[("limit", "300")], None)?;
        let tracks = v["data"].as_array().into_iter().flatten().map(|t| (text(&t["title"]), t["duration"].as_f64().unwrap_or(0.0))).collect();
        out.push(Edition { title: text(&a["title"]), tracks, originals: BTreeMap::new() });
    }
    Ok(out)
}

fn take(names: &mut Names, album: &str, songs: &[Song], Edition { title, tracks, originals }: &Edition) {
    // The same original title is the surest; else the same order and lengths
    let mut pairs: Vec<(usize, usize)> = songs.iter().enumerate().filter_map(|(i, s)| Some((i, *originals.get(&key(&s.title))?))).collect();
    let same = align(songs, tracks);
    let whole = same.is_some() || (pairs.len() >= 3 && pairs.len() * 2 >= songs.len());
    pairs.extend(same.into_iter().flatten());
    for (i, j) in pairs {
        let (from, to) = (&songs[i].title, &tracks[j].0);
        if asian(from) && english(from, to) {
            names.songs.entry(from.clone()).or_insert_with(|| to.clone());
        }
    }
    if whole && names.album.is_none() && asian(album) && english(album, title) {
        names.album = Some(title.clone());
    }
}

fn look_up(artist: &str, album: &str, songs: &[Song]) -> Result<Names, String> {
    let mut names = Names::default();
    let missing = |n: &Names| songs.iter().any(|s| asian(&s.title) && !n.songs.contains_key(&s.title)) || (asian(album) && n.album.is_none());
    // The store may know the album by its original name or only by the part in Latin letters
    let latin: String = album.chars().map(|c| if asian(&c.to_string()) || "・ー".contains(c) { ' ' } else { c }).collect();
    let latin = latin.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut queries = vec![format!("{artist} {album}"), album.to_string()];
    if latin != album && latin.chars().filter(|c| c.is_alphabetic()).count() >= 4 {
        queries.push(latin);
    }
    let sample: String = songs.iter().map(|s| s.title.as_str()).chain([album]).collect();
    let mut answered = false;
    let mut error = String::new();
    'all: for source in [apple as fn(&str, &str) -> Result<Vec<Edition>, String>, deezer] {
        for q in &queries {
            match source(q, &sample) {
                Ok(list) => {
                    answered = true;
                    for e in &list {
                        take(&mut names, album, songs, e);
                        if !missing(&names) {
                            break 'all;
                        }
                    }
                }
                Err(e) => error = e,
            }
        }
    }
    // Loose songs: the store's own search understands the original title
    if songs.len() < 3 {
        for s in songs.iter().filter(|s| asian(&s.title)) {
            let v = get_json(SEARCH, &[("term", &format!("{artist} {}", s.title)), ("entity", "song"), ("country", "US"), ("limit", "5")], None)?;
            answered = true;
            let hit = v["results"].as_array().into_iter().flatten().find(|t| (t["trackTimeMillis"].as_f64().unwrap_or(0.0) / 1000.0 - s.duration).abs() <= 2.0);
            if let Some(name) = hit.map(|t| text(&t["trackName"])).filter(|n| english(&s.title, n)) {
                names.songs.insert(s.title.clone(), name);
            }
        }
    }
    if answered {
        Ok(names)
    } else {
        Err(error)
    }
}

/// The English names of an album and its songs. Kept for 90 days (30 when there are none, they may appear).
#[tauri::command]
pub async fn english_names(artist: String, album: String, songs: Vec<Song>) -> Result<Names, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = crate::data_dir().join("cache");
        let file = dir.join(format!("{}.json", crate::file_name(&format!("english {} - {artist} - {album}", songs.len()))));
        let age = fs::metadata(&file).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
        if let Some(n) = fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str::<Names>(&t).ok()) {
            let days = if n == Names::default() { 30 } else { 90 };
            if age.is_some_and(|a| a < Duration::from_secs(days * 86400)) {
                return Ok(n);
            }
        }
        let n = look_up(&artist, &album, &songs)?;
        let _ = fs::create_dir_all(&dir);
        let _ = fs::write(&file, serde_json::to_string(&n).unwrap_or_default());
        Ok(n)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn english_or_romaji() {
        for (o, n) in [
            ("夏ノ雪", "Snow in Summer"),
            ("予感", "Presentiment"),
            ("クロノ・トリガー", "Chrono Trigger"),
            ("夜に駆ける", "Racing into the Night"),
            ("밤편지", "Through the Night"),
            ("ファンファーレ1", "Fanfare 1"),
        ] {
            assert!(english(o, n), "{n}");
        }
        for (o, n) in
            [("夜に駆ける", "Yoru ni Kakeru"), ("紅蓮華", "Gurenge"), ("真実", "Shinjitsu"), ("千本桜", "Senbonzakura"), ("切手", "Kitte"), ("稻香", "稻香"), ("予感", "...")]
        {
            assert!(!english(o, n), "{n}");
        }
    }

    #[test]
    fn pairs_by_length() {
        let ours: Vec<Song> = [35.0, 122.0, 57.0, 169.0].iter().map(|&d| Song { title: "予感".into(), duration: d }).collect();
        let theirs: Vec<(String, f64)> = [35.4, 121.0, 300.0, 58.0, 168.0].iter().map(|&d| (String::new(), d)).collect();
        assert_eq!(align(&ours, &theirs), Some(vec![(0, 0), (1, 1), (2, 3), (3, 4)]));
        let other: Vec<(String, f64)> = [200.0, 121.0, 300.0, 400.0].iter().map(|&d| (String::new(), d)).collect();
        assert_eq!(align(&ours, &other), None);
    }

    #[test]
    fn pairs_by_original_title() {
        assert_eq!(key("１６号廃墟"), key("16号廃墟"));
        let songs = vec![Song { title: "16号廃墟".into(), duration: 94.0 }];
        let e = Edition { title: "X".into(), tracks: vec![("Lab 16's Ruin".into(), 98.0)], originals: [(key("１６号廃墟"), 0)].into() };
        let mut n = Names::default();
        take(&mut n, "X", &songs, &e);
        assert_eq!(n.songs["16号廃墟"], "Lab 16's Ruin");
    }

    /// The real services (WAX_NET=1)
    #[test]
    fn online_names() {
        if std::env::var("WAX_NET").is_err() {
            return;
        }
        let songs: Vec<Song> = [("夏ノ雪", 358.0), ("光ノ風吹ク丘", 233.0), ("不完全ナ石", 247.0), ("青イ鳥", 203.0)].map(|(t, d)| Song { title: t.into(), duration: d }).into();
        let n = look_up("岡部啓一 (MONACA)", "NieR Replicant ver.1.22474487139... オリジナル・サウンドトラック", &songs).unwrap();
        assert!(n.songs["夏ノ雪"].starts_with("Snow in Summer"));
        assert!(n.album.unwrap().contains("Original Soundtrack"));
    }
}
