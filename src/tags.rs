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
            | ItemKey::Popularimeter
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

fn info_of(file: &lofty::file::TaggedFile, size: u64) -> AudioInfo {
    let pr = file.properties();
    AudioInfo {
        format: format!("{:?}", file.file_type()),
        tag: String::new(),
        bitrate: pr.audio_bitrate().or(pr.overall_bitrate()).unwrap_or(0),
        sample_rate: pr.sample_rate().unwrap_or(0),
        bit_depth: pr.bit_depth().unwrap_or(0),
        channels: pr.channels().unwrap_or(0),
        duration: pr.duration().as_secs_f64(),
        size,
    }
}

/// The audio of a file (format, bitrate, sample rate, bits, channels), for the signal path
#[tauri::command]
pub async fn audio_props(path: String) -> Result<AudioInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let p = Path::new(&path);
        let size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
        let file = Probe::open(p).map(|x| x.options(ParseOptions::new().read_cover_art(false))).and_then(|x| x.read()).map_err(|e| e.to_string())?;
        Ok(info_of(&file, size))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn read_one(path: &str) -> FileTags {
    let mut out = FileTags { path: path.to_string(), ..Default::default() };
    let p = Path::new(path);
    let size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    out.info.size = size;
    let file = match Probe::open(p).map(|x| x.options(ParseOptions::new())).and_then(|x| x.read()) {
        Ok(f) => f,
        Err(e) => {
            out.error = Some(e.to_string());
            return out;
        }
    };
    out.info = info_of(&file, size);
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

/* ───────────── Ratings ─────────────
MP3: the POPM frame as Windows Media Player writes it (what Windows, MusicBee and foobar2000
read): 1, 64, 128, 196, 255. FLAC / OGG: RATING on a 0–100 scale and FMPS_RATING (0–1). */
const POPM_EMAIL: &[u8] = b"Windows Media Player 9 Series";

/// Stars (0–5) in the tag, whatever program wrote them
pub fn rating_of(tag: &Tag) -> u8 {
    // (in Vorbis comments lofty files RATING under Popularimeter, as text)
    let num = |k: &str| tag.get_string(&ItemKey::from_key(tag.tag_type(), k)).and_then(|s| s.trim().parse::<f32>().ok());
    if let Some(f) = num("FMPS_RATING").filter(|f| (0.0..=1.0).contains(f)) {
        return (f * 5.0).round() as u8;
    }
    match num("RATING") {
        // 1–5 (foobar2000) or 0–100 (MusicBee, Mp3tag)
        Some(r) if r <= 5.0 => r.round() as u8,
        Some(r) if r <= 100.0 => (r / 20.0).round() as u8,
        _ => 0,
    }
}

pub fn set_rating(tag: &mut Tag, stars: u8) -> Result<(), String> {
    let stars = stars.min(5);
    match tag.tag_type() {
        // MP3: see write_rating (lofty's generic tag can't write POPM)
        TagType::Id3v2 => return Err("ID3v2 ratings go through write_rating".into()),
        TagType::VorbisComments | TagType::Ape => {
            for (k, v) in [("RATING", (stars as u32 * 20).to_string()), ("FMPS_RATING", format!("{:.1}", stars as f32 / 5.0))] {
                let key = ItemKey::from_key(tag.tag_type(), k);
                tag.remove_key(&key);
                if stars > 0 {
                    tag.push(TagItem::new(key, ItemValue::Text(v)));
                }
            }
        }
        _ => return Err("this file type has no common place for ratings".into()),
    }
    Ok(())
}

/* ───────────── Saving ─────────────
An MP3 is saved through its own ID3v2 tag, split into lofty's generic part (what Wax edits)
and the rest, then merged back. Saving the generic tag alone would drop the frames lofty
doesn't map (POPM ratings from MusicBee or Windows, PRIV, GEOB, RVA2…) and keep only the
last of several values (genres, artists, composers). */

fn is_mpeg(p: &Path) -> bool {
    Probe::open(p).ok().and_then(|x| x.guess_file_type().ok()).and_then(|x| x.file_type()) == Some(lofty::file::FileType::Mpeg)
}

/// Several values of one field become one "A\0B" item (ID3v2.4's separator). lofty's merge
/// joins them too, but can shuffle their order on the way.
fn join_multi(tag: &mut Tag) {
    let mut keys: Vec<ItemKey> = Vec::new();
    for it in tag.items() {
        if matches!(it.value(), ItemValue::Text(_)) && !keys.contains(it.key()) && tag.get_strings(it.key()).nth(1).is_some() {
            keys.push(it.key().clone());
        }
    }
    for k in keys {
        let joined = tag.get_strings(&k).collect::<Vec<_>>().join("\0");
        tag.remove_key(&k);
        tag.push(TagItem::new(k, ItemValue::Text(joined)));
    }
}

/// Opens the MP3's ID3v2 tag, lets `f` change it and saves it.
fn edit_id3v2(p: &Path, f: impl FnOnce(&mut lofty::id3::v2::Id3v2Tag) -> Result<(), String>) -> Result<(), String> {
    use lofty::config::WriteOptions;
    use lofty::tag::TagExt;
    let old = read_id3v2(p).ok_or("Couldn't read the MP3's tag")?.unwrap_or_default();
    // Text frames are written as UTF-8: lofty writes a UTF-16 frame holding several values
    // ("A\0B", ID3v2.4) with only the last one
    let mut id3 = lofty::id3::v2::Id3v2Tag::new();
    id3.set_flags(*old.flags());
    for mut fr in old {
        if let lofty::id3::v2::Frame::Text(t) = &mut fr {
            t.encoding = lofty::TextEncoding::UTF8;
        }
        id3.insert(fr);
    }
    f(&mut id3)?;
    id3.save_to_path(p, WriteOptions::default()).map_err(|e| e.to_string())
}

/// The MP3's ID3v2 tag (Some(None): the file has none)
fn read_id3v2(p: &Path) -> Option<Option<lofty::id3::v2::Id3v2Tag>> {
    let mut fh = fs::File::open(p).ok()?;
    let mut mp3 = <lofty::mpeg::MpegFile as AudioFile>::read_from(&mut fh, ParseOptions::new().read_properties(false)).ok()?;
    Some(mp3.id3v2_mut().map(std::mem::take))
}

/// Without an empty block (padding) at the end of a FLAC's header, lofty writes a byte in the wrong
/// place: in the seek table or at the start of the audio. Those files get that block first.
fn pad_flac(path: &Path) -> std::io::Result<()> {
    let mut b = fs::read(path)?;
    let mut at = if b.starts_with(b"fLaC") { 4 } else { return Ok(()) };
    while let Some(&[t, x, y, z]) = b.get(at..at + 4) {
        let end = at + 4 + u32::from_be_bytes([0, x, y, z]) as usize;
        if t & 0x80 != 0 {
            if t & 0x7f == 1 || end > b.len() {
                return Ok(());
            }
            b[at] = t & 0x7f;
            b.splice(end..end, [0x81, 0, 4, 0].into_iter().chain([0; 1024]));
            return fs::write(path, b);
        }
        at = end;
    }
    Ok(())
}

/// Opens the file's main tag (creating it if needed), lets `f` change it and saves it, keeping
/// whatever Wax doesn't know and the file's modification date (the library sorts "added" by it).
pub fn edit_tag(path: &str, f: impl FnOnce(&mut Tag) -> Result<(), String>) -> Result<(), String> {
    use lofty::config::WriteOptions;
    use lofty::tag::{MergeTag, SplitTag, TagExt};
    let p = Path::new(path);
    let mtime = fs::metadata(p).and_then(|m| m.modified()).ok();
    if is_mpeg(p) {
        edit_id3v2(p, |id3| {
            let (rest, mut tag) = std::mem::take(id3).split_tag();
            let r = f(&mut tag);
            join_multi(&mut tag);
            *id3 = rest.merge_tag(tag);
            r
        })?;
    } else {
        let mut file = lofty::read_from_path(p).map_err(|e| e.to_string())?;
        let file_type = file.file_type();
        if file.primary_tag().is_none() {
            let tt = file.primary_tag_type();
            file.insert_tag(Tag::new(tt));
        }
        let tag = file.primary_tag_mut().ok_or("Couldn't create the tag")?;
        f(tag)?;
        if file_type == lofty::file::FileType::Flac {
            pad_flac(p).map_err(|e| e.to_string())?;
        }
        tag.save_to_path(p, WriteOptions::default()).map_err(|e| e.to_string())?;
    }
    if let Some(t) = mtime {
        if let Ok(f) = fs::File::options().write(true).open(p) {
            let _ = f.set_modified(t);
        }
    }
    Ok(())
}

/// Stars in an MP3's POPM frame (lofty keeps it out of the generic tag)
pub fn mp3_rating(path: &Path) -> Option<u8> {
    use lofty::id3::v2::{Frame, FrameId};
    let mut fh = fs::File::open(path).ok()?;
    let mp3 = <lofty::mpeg::MpegFile as AudioFile>::read_from(&mut fh, ParseOptions::new().read_properties(false).read_cover_art(false)).ok()?;
    let popm = FrameId::Valid(std::borrow::Cow::Borrowed("POPM"));
    match mp3.id3v2()?.get(&popm)? {
        Frame::Popularimeter(f) => Some(stars_of_popm(f.rating)),
        _ => None,
    }
}

fn stars_of_popm(r: u8) -> u8 {
    match r {
        0 => 0,
        1..=31 => 1,
        32..=95 => 2,
        96..=159 => 3,
        160..=223 => 4,
        _ => 5,
    }
}

/// Writes the stars into a file: POPM for MP3, RATING / FMPS_RATING for FLAC and OGG.
pub fn write_rating(path: &str, stars: u8) -> Result<(), String> {
    use lofty::id3::v2::{Frame, FrameId, PopularimeterFrame};
    let p = Path::new(path);
    if !is_mpeg(p) {
        return edit_tag(path, |tag| set_rating(tag, stars));
    }
    let mtime = fs::metadata(p).and_then(|m| m.modified()).ok();
    edit_id3v2(p, |id3| {
        let _ = id3.remove(&FrameId::Valid(std::borrow::Cow::Borrowed("POPM"))).count();
        if stars > 0 {
            let byte = [0u8, 1, 64, 128, 196, 255][stars.min(5) as usize];
            id3.insert(Frame::Popularimeter(PopularimeterFrame::new(String::from_utf8_lossy(POPM_EMAIL).into_owned(), byte, 0)));
        }
        Ok(())
    })?;
    if let Some(t) = mtime {
        if let Ok(f) = fs::File::options().write(true).open(p) {
            let _ = f.set_modified(t);
        }
    }
    Ok(())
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
            let edits = FieldEdits {
                fields: [("composer", "Alex Turner; Jamie Cook"), ("year", "2013-09-09"), ("trackTotal", "12"), ("label", "Domino"), ("bpm", "92")]
                    .into_iter()
                    .map(|(k, v)| (k.to_string(), v.to_string()))
                    .collect(),
                extra: vec![],
                cover: Some(img.to_string_lossy().into_owned()),
            };
            edit_tag(&path.to_string_lossy(), |tag| apply_fields(tag, &edits)).unwrap();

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
            let edits = FieldEdits { fields: [("label".to_string(), String::new())].into(), extra: vec![], cover: Some("remove".into()) };
            edit_tag(&path.to_string_lossy(), |tag| apply_fields(tag, &edits)).unwrap();
            let back = read_one(&path.to_string_lossy());
            assert!(back.cover.is_none() && back.pictures == 0, "{name}");
            assert!(!back.fields.contains_key("label"), "{name}");

            // Ratings: written and read back (MP3 POPM, FLAC RATING); MP4 has no common place
            let r = write_rating(&path.to_string_lossy(), 4);
            if name.ends_with(".m4a") {
                assert!(r.is_err());
                continue;
            }
            r.unwrap();
            let file = lofty::read_from_path(&path).unwrap();
            let stars = if name.ends_with(".mp3") { mp3_rating(&path).unwrap_or(0) } else { rating_of(file.primary_tag().unwrap()) };
            assert_eq!(stars, 4, "{name}");
            // Editing other fields afterwards keeps the rating (MP3: the POPM frame survives)
            edit_tag(&path.to_string_lossy(), |tag| apply_fields(tag, &FieldEdits { fields: [("mood".to_string(), "Calm".to_string())].into(), ..Default::default() })).unwrap();
            let file = lofty::read_from_path(&path).unwrap();
            let stars = if name.ends_with(".mp3") { mp3_rating(&path).unwrap_or(0) } else { rating_of(file.primary_tag().unwrap()) };
            assert_eq!(stars, 4, "{name} after another edit");
            // …and the other fields are still there
            assert_eq!(read_one(&path.to_string_lossy()).fields.get("composer").map(String::as_str), Some("Alex Turner; Jamie Cook"), "{name}");
        }
    }

    /// Whatever block a FLAC's header ends with, editing its tags changes nothing else
    #[test]
    fn editing_a_flac_only_changes_its_tags() {
        // (type, content) of each block, and the audio
        fn parts(b: &[u8]) -> (Vec<(u8, Vec<u8>)>, Vec<u8>) {
            let (mut at, mut out) = (4, Vec::new());
            loop {
                let n = u32::from_be_bytes([0, b[at + 1], b[at + 2], b[at + 3]]) as usize;
                out.push((b[at] & 0x7f, b[at + 4..at + 4 + n].to_vec()));
                let last = b[at] & 0x80 != 0;
                at += 4 + n;
                if last {
                    return (out, b[at..].to_vec());
                }
            }
        }
        let (blocks, audio) = parts(&fs::read(format!("{}/a.flac", crate::test_audio_dir())).unwrap());
        let info = blocks[0].clone();
        let seek = (3u8, (0..18 * 40).map(|i| i as u8).collect::<Vec<u8>>());
        let tags = (4u8, [&3u32.to_le_bytes()[..], b"abc", &1u32.to_le_bytes(), &7u32.to_le_bytes(), b"TITLE=a"].concat());
        let app = (2u8, vec![9; 30]);
        for (n, header) in
            [vec![&info], vec![&info, &seek], vec![&info, &tags], vec![&info, &seek, &tags], vec![&info, &tags, &seek], vec![&info, &seek, &tags, &app]].into_iter().enumerate()
        {
            let mut b = b"fLaC".to_vec();
            for (i, (t, d)) in header.iter().enumerate() {
                b.push(t | if i + 1 == header.len() { 0x80 } else { 0 });
                b.extend_from_slice(&(d.len() as u32).to_be_bytes()[1..]);
                b.extend_from_slice(d);
            }
            b.extend_from_slice(&audio);
            let path = std::env::temp_dir().join(format!("wax_flac_header_{n}.flac"));
            fs::write(&path, b).unwrap();
            for title in ["One", "Two"] {
                edit_tag(&path.to_string_lossy(), |t| {
                    t.set_title(title.into());
                    Ok(())
                })
                .unwrap();
            }
            let (got, sound) = parts(&fs::read(&path).unwrap());
            let others = |v: &[(u8, Vec<u8>)]| v.iter().filter(|b| b.0 != 1 && b.0 != 4).cloned().collect::<Vec<_>>();
            assert_eq!(others(&got), others(&header.iter().map(|b| (*b).clone()).collect::<Vec<_>>()), "header {n}");
            assert!(sound == audio, "audio of header {n}");
            assert_eq!(lofty::read_from_path(&path).unwrap().primary_tag().unwrap().title().as_deref(), Some("Two"));
            let _ = fs::remove_file(&path);
        }
    }
}
