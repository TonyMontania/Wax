//! Tag editor (like Mp3tag): every field of a file, its audio properties and its cover.
//! Writing goes through `library::write_tags`, which calls `apply_fields` here.

use std::collections::HashMap;
use std::fs;
use std::path::Path;

use lofty::config::ParseOptions;
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::picture::{Picture, PictureType};
use lofty::probe::Probe;
use lofty::tag::{Accessor, ItemKey, ItemValue, Tag, TagItem, TagType};
use md5::{Digest, Md5};
use serde::{Deserialize, Serialize};

use crate::data_dir;

/// The editor's fields: id used by the UI → tag key. Track/disc numbers and the year are
/// read and written through lofty's accessors (they map to TRCK, TRACKNUMBER, trkn… per format).
const FIELDS: &[(&str, ItemKey)] = &[
    ("title", ItemKey::TrackTitle),
    ("artist", ItemKey::TrackArtist),
    ("album", ItemKey::AlbumTitle),
    ("albumArtist", ItemKey::AlbumArtist),
    ("genre", ItemKey::Genre),
    ("composer", ItemKey::Composer),
    ("comment", ItemKey::Comment),
    ("subtitle", ItemKey::TrackSubtitle),
    ("grouping", ItemKey::ContentGroup),
    ("lyricist", ItemKey::Lyricist),
    ("conductor", ItemKey::Conductor),
    ("remixer", ItemKey::Remixer),
    ("arranger", ItemKey::Arranger),
    ("producer", ItemKey::Producer),
    ("label", ItemKey::Label),
    ("publisher", ItemKey::Publisher),
    ("copyright", ItemKey::CopyrightMessage),
    ("isrc", ItemKey::Isrc),
    ("barcode", ItemKey::Barcode),
    ("catalog", ItemKey::CatalogNumber),
    ("bpm", ItemKey::Bpm),
    ("key", ItemKey::InitialKey),
    ("mood", ItemKey::Mood),
    ("language", ItemKey::Language),
    ("originalDate", ItemKey::OriginalReleaseDate),
    ("releaseDate", ItemKey::ReleaseDate),
    ("encodedBy", ItemKey::EncodedBy),
    ("compilation", ItemKey::FlagCompilation),
    ("titleSort", ItemKey::TrackTitleSortOrder),
    ("artistSort", ItemKey::TrackArtistSortOrder),
    ("albumSort", ItemKey::AlbumTitleSortOrder),
    ("albumArtistSort", ItemKey::AlbumArtistSortOrder),
];

/// Fields that hold a list: "; " in the editor, one value each in the file.
const MULTI: &[&str] = &["genre", "composer", "lyricist", "conductor", "remixer", "arranger", "producer"];

/// Keys the editor doesn't list under "Other fields" (shown elsewhere or handled by Wax).
fn hidden(k: &ItemKey) -> bool {
    matches!(
        k,
        ItemKey::TrackNumber
            | ItemKey::TrackTotal
            | ItemKey::DiscNumber
            | ItemKey::DiscTotal
            | ItemKey::Year
            | ItemKey::RecordingDate
            | ItemKey::TrackArtists
            | ItemKey::IntegerBpm
            | ItemKey::Lyrics
            | ItemKey::ReplayGainAlbumGain
            | ItemKey::ReplayGainAlbumPeak
            | ItemKey::ReplayGainTrackGain
            | ItemKey::ReplayGainTrackPeak
    ) || FIELDS.iter().any(|(_, f)| f == k)
}

#[derive(Serialize)]
pub struct Extra {
    key: String,
    value: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CoverInfo {
    path: String,
    width: u32,
    height: u32,
    bytes: usize,
    mime: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AudioInfo {
    format: String,
    tag: String,
    bitrate: u32,
    sample_rate: u32,
    bit_depth: u8,
    channels: u8,
    duration: f64,
    size: u64,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct FileTags {
    path: String,
    fields: HashMap<String, String>,
    extra: Vec<Extra>,
    cover: Option<CoverInfo>,
    pictures: usize,
    info: AudioInfo,
    error: Option<String>,
}

fn text(v: &ItemValue) -> Option<String> {
    match v {
        ItemValue::Text(s) | ItemValue::Locator(s) => Some(s.trim_matches('\0').to_string()),
        ItemValue::Binary(_) => None,
    }
}

/// Saves the cover so the editor can show it (named after its content: one file per image).
fn cover_preview(pic: &Picture) -> Option<CoverInfo> {
    let data = pic.data();
    let img = image::load_from_memory(data).ok();
    let (width, height) = img.as_ref().map(|i| (i.width(), i.height())).unwrap_or((0, 0));
    let hash = format!("{:x}", Md5::digest(data));
    let dir = data_dir().join("cache").join("tag-covers");
    fs::create_dir_all(&dir).ok()?;
    let path = dir.join(format!("{}.jpg", &hash[..16]));
    if !path.exists() {
        let img = img?;
        let img = if img.width().max(img.height()) > 600 { img.resize(600, 600, image::imageops::FilterType::Triangle) } else { img };
        let mut out = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 88).encode_image(&img.to_rgb8()).ok()?;
        fs::write(&path, out).ok()?;
    }
    Some(CoverInfo { path: path.to_string_lossy().into_owned(), width, height, bytes: data.len(), mime: pic.mime_type().map(|m| m.as_str().to_string()).unwrap_or_default() })
}

fn read_one(path: &str) -> FileTags {
    let mut out = FileTags { path: path.to_string(), ..Default::default() };
    let p = Path::new(path);
    out.info.size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    let file = match Probe::open(p).map(|x| x.options(ParseOptions::new())).and_then(|x| x.read()) {
        Ok(f) => f,
        Err(e) => {
            out.error = Some(e.to_string());
            return out;
        }
    };
    let pr = file.properties();
    out.info.format = format!("{:?}", file.file_type());
    out.info.bitrate = pr.audio_bitrate().or(pr.overall_bitrate()).unwrap_or(0);
    out.info.sample_rate = pr.sample_rate().unwrap_or(0);
    out.info.bit_depth = pr.bit_depth().unwrap_or(0);
    out.info.channels = pr.channels().unwrap_or(0);
    out.info.duration = pr.duration().as_secs_f64();
    let Some(tag) = file.primary_tag().or_else(|| file.first_tag()) else {
        out.info.tag = format!("{:?}", file.primary_tag_type());
        return out;
    };
    out.info.tag = format!("{:?}", tag.tag_type());

    for (id, key) in FIELDS {
        let mut vals: Vec<String> = Vec::new();
        for s in tag.get_strings(key) {
            let s = s.trim_matches('\0').trim();
            // ID3v2.4 keeps several values in one frame, separated by \0
            for v in s.split('\0').map(str::trim).filter(|v| !v.is_empty()) {
                if !vals.iter().any(|x| x == v) {
                    vals.push(v.to_string());
                }
            }
        }
        if !vals.is_empty() {
            out.fields.insert((*id).into(), vals.join("; "));
        }
    }
    // Several ARTISTS values win over the display string (it's what Wax writes for several artists)
    let artists: Vec<&str> = tag.get_strings(&ItemKey::TrackArtists).flat_map(|s| s.split('\0')).map(str::trim).filter(|s| !s.is_empty()).collect();
    if artists.len() > 1 {
        out.fields.insert("artist".into(), artists.join("; "));
    }
    // ID3v2 (TBPM) and MP4 (tmpo) keep the BPM as a whole number
    if !out.fields.contains_key("bpm") {
        if let Some(b) = tag.get_string(&ItemKey::IntegerBpm).map(str::trim).filter(|s| !s.is_empty()) {
            out.fields.insert("bpm".into(), b.to_string());
        }
    }
    let num = |n: Option<u32>| n.filter(|n| *n > 0).map(|n| n.to_string());
    for (id, v) in [("trackNo", num(tag.track())), ("trackTotal", num(tag.track_total())), ("discNo", num(tag.disk())), ("discTotal", num(tag.disk_total()))] {
        if let Some(v) = v {
            out.fields.insert(id.into(), v);
        }
    }
    let date = tag.get_string(&ItemKey::RecordingDate).or_else(|| tag.get_string(&ItemKey::Year)).map(str::trim).filter(|s| !s.is_empty());
    if let Some(d) = date {
        out.fields.insert("year".into(), d.to_string());
    }

    for item in tag.items() {
        if hidden(item.key()) {
            continue;
        }
        let Some(value) = text(item.value()) else { continue };
        let key = match item.key() {
            ItemKey::Unknown(k) => k.clone(),
            k => k.map_key(tag.tag_type(), true).map(str::to_string).unwrap_or_else(|| format!("{k:?}")),
        };
        out.extra.push(Extra { key, value });
    }

    out.pictures = tag.pictures().len();
    let pics = tag.pictures();
    if let Some(pic) = pics.iter().find(|p| p.pic_type() == PictureType::CoverFront).or_else(|| pics.first()) {
        out.cover = cover_preview(pic);
    }
    out
}

/// Every field of these files, their audio properties and cover.
#[tauri::command]
pub async fn read_tags(paths: Vec<String>) -> Result<Vec<FileTags>, String> {
    tauri::async_runtime::spawn_blocking(move || paths.iter().map(|p| read_one(p)).collect()).await.map_err(|e| e.to_string())
}

#[derive(Deserialize, Default, Debug)]
pub struct ExtraEdit {
    pub key: String,
    /// None removes the field
    pub value: Option<String>,
}

#[derive(Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FieldEdits {
    /// Editor field id → new value ("" removes it)
    #[serde(default)]
    pub fields: HashMap<String, String>,
    #[serde(default)]
    pub extra: Vec<ExtraEdit>,
    /// "remove" takes every picture out; otherwise the path of the image to embed as the cover
    #[serde(default)]
    pub cover: Option<String>,
}

fn split_multi(v: &str) -> Vec<String> {
    v.split(';').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect()
}

/// Applies the editor's changes to a tag (called from `library::apply_update`).
pub fn apply_fields(tag: &mut Tag, e: &FieldEdits) -> Result<(), String> {
    for (id, v) in &e.fields {
        let v = v.trim();
        let n = v.parse::<u32>().ok().filter(|n| *n > 0);
        match id.as_str() {
            "trackTotal" => match n {
                Some(n) => tag.set_track_total(n),
                None => tag.remove_track_total(),
            },
            "discTotal" => match n {
                Some(n) => tag.set_disk_total(n),
                None => tag.remove_disk_total(),
            },
            // "2015" or a full date ("2015-03-02"): the date as written, the year on its own
            "year" => {
                crate::library::set_text(tag, ItemKey::RecordingDate, v);
                let y: String = v.chars().take_while(char::is_ascii_digit).take(4).collect();
                crate::library::set_text(tag, ItemKey::Year, if y.len() == 4 { &y } else { v });
            }
            "bpm" => {
                tag.remove_key(&ItemKey::Bpm);
                tag.remove_key(&ItemKey::IntegerBpm);
                let whole = matches!(tag.tag_type(), TagType::Id3v2 | TagType::Mp4Ilst) && v.parse::<u32>().is_ok();
                crate::library::set_text(tag, if whole { ItemKey::IntegerBpm } else { ItemKey::Bpm }, v);
            }
            _ => {
                let Some((_, key)) = FIELDS.iter().find(|(f, _)| f == id) else { continue };
                if MULTI.contains(&id.as_str()) {
                    crate::library::set_multi(tag, key.clone(), &split_multi(v));
                } else {
                    crate::library::set_text(tag, key.clone(), v);
                }
            }
        }
    }
    let tt = tag.tag_type();
    for x in &e.extra {
        let key = ItemKey::from_key(tt, x.key.trim());
        tag.remove_key(&key);
        if let Some(v) = x.value.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
            // Formats without free-form fields (ID3v1) or keys they can't hold are dropped by lofty: the editor re-reads and reports them
            tag.push(TagItem::new(key, ItemValue::Text(v.to_string())));
        }
    }
    match e.cover.as_deref() {
        None => {}
        Some("remove") => {
            let types: Vec<PictureType> = tag.pictures().iter().map(|p| p.pic_type()).collect();
            for t in types {
                tag.remove_picture_type(t);
            }
        }
        Some(path) => {
            let bytes = fs::read(path).map_err(|e| e.to_string())?;
            let (data, mime) = crate::library::embeddable(bytes).ok_or("That image can't be read")?;
            tag.remove_picture_type(PictureType::CoverFront);
            if tt == TagType::VorbisComments || tt == TagType::Mp4Ilst {
                // These formats show the first picture: the front cover goes first
                let rest: Vec<Picture> = tag.pictures().to_vec();
                let types: Vec<PictureType> = rest.iter().map(|p| p.pic_type()).collect();
                for t in types {
                    tag.remove_picture_type(t);
                }
                tag.push_picture(Picture::new_unchecked(PictureType::CoverFront, Some(mime), None, data));
                for p in rest {
                    tag.push_picture(p);
                }
            } else {
                tag.push_picture(Picture::new_unchecked(PictureType::CoverFront, Some(mime), None, data));
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use lofty::config::WriteOptions;
    use lofty::tag::TagExt;

    /// Every editor field, a custom field and a cover survive a round trip in FLAC, MP3 and M4A
    #[test]
    fn edit_round_trip() {
        let dir = std::env::temp_dir().join("wax_tag_editor");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let img = dir.join("cover.png");
        image::RgbImage::from_pixel(40, 30, image::Rgb([30, 185, 84])).save(&img).unwrap();
        for name in ["a.flac", "b.mp3", "c.m4a"] {
            let path = dir.join(name);
            fs::copy(Path::new("tests/fixtures").join(name), &path).unwrap();
            let mut file = lofty::read_from_path(&path).unwrap();
            if file.primary_tag().is_none() {
                let tt = file.primary_tag_type();
                file.insert_tag(Tag::new(tt));
            }
            let tag = file.primary_tag_mut().unwrap();
            let edits = FieldEdits {
                fields: [("composer", "Alex Turner; Jamie Cook"), ("year", "2013-09-09"), ("trackTotal", "12"), ("label", "Domino"), ("bpm", "92")]
                    .into_iter()
                    .map(|(k, v)| (k.to_string(), v.to_string()))
                    .collect(),
                extra: vec![],
                cover: Some(img.to_string_lossy().into_owned()),
            };
            apply_fields(tag, &edits).unwrap();
            tag.save_to_path(&path, WriteOptions::default()).unwrap();

            let back = read_one(&path.to_string_lossy());
            assert!(back.error.is_none(), "{name}: {:?}", back.error);
            let f = |k: &str| back.fields.get(k).cloned().unwrap_or_default();
            assert_eq!(f("composer"), "Alex Turner; Jamie Cook", "{name}");
            assert!(f("year").starts_with("2013"), "{name}: {}", f("year"));
            assert_eq!(f("trackTotal"), "12", "{name}");
            assert_eq!(f("label"), "Domino", "{name}");
            assert_eq!(f("bpm"), "92", "{name}");
            let cover = back.cover.unwrap_or_else(|| panic!("{name}: no cover"));
            assert_eq!((cover.width, cover.height), (40, 30), "{name}");

            // Removing the cover and a field
            let mut file = lofty::read_from_path(&path).unwrap();
            let tag = file.primary_tag_mut().unwrap();
            let edits = FieldEdits { fields: [("label".to_string(), String::new())].into(), extra: vec![], cover: Some("remove".into()) };
            apply_fields(tag, &edits).unwrap();
            tag.save_to_path(&path, WriteOptions::default()).unwrap();
            let back = read_one(&path.to_string_lossy());
            assert!(back.cover.is_none() && back.pictures == 0, "{name}");
            assert!(!back.fields.contains_key("label"), "{name}");
        }
    }
}
