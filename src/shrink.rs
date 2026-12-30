//! "Reduce size": high-resolution FLAC files become CD quality (16-bit, 44.1 kHz), about half the
//! size. They're still FLAC with the same name, tags and cover. The new file is decoded and
//! compared before the original goes to the Recycle Bin.

use std::fs;
use std::io::{Cursor, Read, Seek};
use std::path::Path;

use flac_codec::encode::{FlacSampleWriter, Options};
use rayon::prelude::*;
use serde::Serialize;

const RATE: u32 = 44_100;
const STREAMINFO: u8 = 0;
const PADDING: u8 = 1;
const SEEKTABLE: u8 = 3;
const CUESHEET: u8 = 5;

/// What a FLAC file has before its audio
struct Head {
    rate: u32,
    channels: u8,
    bits: u32,
    /// Per channel
    samples: u64,
    /// (type, content), the first one is STREAMINFO
    blocks: Vec<(u8, Vec<u8>)>,
    audio_at: u64,
}

impl Head {
    fn read(f: &mut (impl Read + Seek)) -> Result<Head, String> {
        let mut four = [0u8; 4];
        let fill = |f: &mut dyn Read, b: &mut [u8]| f.read_exact(b).map_err(|e| e.to_string());
        fill(f, &mut four)?;
        if &four != b"fLaC" {
            return Err("not a FLAC file".into());
        }
        let mut blocks = Vec::new();
        loop {
            fill(f, &mut four)?;
            let mut data = vec![0; u32::from_be_bytes([0, four[1], four[2], four[3]]) as usize];
            fill(f, &mut data)?;
            blocks.push((four[0] & 0x7f, data));
            if four[0] & 0x80 != 0 {
                break;
            }
        }
        let info = blocks.first().filter(|(t, d)| *t == STREAMINFO && d.len() == 34).ok_or("damaged FLAC file")?;
        let x = u64::from_be_bytes(info.1[10..18].try_into().unwrap());
        Ok(Head {
            rate: (x >> 44) as u32,
            channels: ((x >> 41) & 7) as u8 + 1,
            bits: ((x >> 36) & 31) as u32 + 1,
            samples: x & 0xf_ffff_ffff,
            audio_at: f.stream_position().map_err(|e| e.to_string())?,
            blocks,
        })
    }

    fn open(path: &str) -> Result<Head, String> {
        Head::read(&mut std::io::BufReader::new(fs::File::open(path).map_err(|e| e.to_string())?))
    }

    /// Only the format, from the first bytes: skips the covers, to look at many songs quickly
    fn peek(path: &str) -> Option<Head> {
        let mut b = [0u8; 42];
        fs::File::open(path).ok()?.read_exact(&mut b).ok()?;
        b[4] |= 0x80; // as if there were nothing else
        Head::read(&mut Cursor::new(b)).ok()
    }

    /// More than CD quality, in mono or stereo, with a known length (to check the result) of up to
    /// an hour (it's all in memory)
    fn reducible(&self) -> bool {
        (self.bits > 16 || self.rate > 48_000) && self.channels <= 2 && self.samples > 0 && self.samples / self.rate.max(1) as u64 <= 3600
    }
}

/// Encodes interleaved samples as FLAC
fn encode(pcm: &[i32], rate: u32, bits: u32, channels: u8) -> Result<Vec<u8>, String> {
    let mut out = Cursor::new(Vec::new());
    let options = Options::best().no_padding();
    let mut w = FlacSampleWriter::new(&mut out, options, rate, bits, channels, Some(pcm.len() as u64)).map_err(|e| e.to_string())?;
    w.write(pcm).map_err(|e| e.to_string())?;
    w.finalize().map_err(|e| e.to_string())?;
    Ok(out.into_inner())
}

/// Part of a song (in seconds) at `rate`, as whole numbers of `bits`. Going down to 16 bits adds
/// dither: noise far below hearing that keeps quiet passages from distorting.
fn samples(path: &str, h: &Head, rate: u32, bits: u32, from: f64, secs: f64) -> Result<Vec<i32>, String> {
    let top = (1i64 << (bits - 1)) as f64;
    let mut seed = 0x9e37_79b9_7f4a_7c15u64;
    let mut random = move || {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        (seed >> 32) as f64 / u32::MAX as f64
    };
    let dither = bits < h.bits || rate != h.rate;
    let mut out = Vec::new();
    let mut put = |x: f32| {
        let d = if dither && x != 0.0 { random() - random() } else { 0.0 };
        out.push((x as f64 * top + d).round().clamp(-top, top - 1.0) as i32);
    };
    for (l, r) in crate::audio::decode_at(path, rate, (from * 1000.0) as u64)?.take((secs * rate as f64) as usize) {
        put(l);
        if h.channels == 2 {
            put(r);
        }
    }
    Ok(out)
}

/// The song in CD quality: the whole new file, and its samples
fn reduced(path: &str, h: &Head) -> Result<(Vec<u8>, Vec<i32>), String> {
    let pcm = samples(path, h, RATE, 16, 0.0, f64::MAX)?;
    let (got, expected) = (pcm.len() as u64 / h.channels as u64, h.samples * RATE as u64 / h.rate as u64);
    if got.abs_diff(expected) > 2 {
        return Err(format!("the file is damaged or incomplete ({got} of {expected})"));
    }
    let flac = encode(&pcm, RATE, 16, h.channels)?;
    let new = Head::read(&mut Cursor::new(&flac))?;
    // The original's tags, covers and everything else, as they are; what describes the audio is new
    let own = |t: u8| t == STREAMINFO || t == SEEKTABLE;
    let mut blocks: Vec<&(u8, Vec<u8>)> = new.blocks.iter().filter(|b| own(b.0)).collect();
    blocks.extend(h.blocks.iter().filter(|b| !own(b.0) && b.0 != CUESHEET && b.0 != PADDING));
    let room = (PADDING, vec![0; 4096]); // so editing the tags later is quick
    blocks.push(&room);
    let mut out = b"fLaC".to_vec();
    for (i, (t, data)) in blocks.iter().enumerate() {
        let last = if i + 1 == blocks.len() { 0x80 } else { 0 };
        out.push(t | last);
        out.extend_from_slice(&(data.len() as u32).to_be_bytes()[1..]);
        out.extend_from_slice(data);
    }
    out.extend_from_slice(&flac[new.audio_at as usize..]);
    Ok((out, pcm))
}

/// Writes the reduced song to `to` and reads it back: every sample has to be there
fn write_reduced(path: &str, to: &Path) -> Result<u64, String> {
    let h = Head::open(path)?;
    if !h.reducible() {
        return Err("it's already CD quality".into());
    }
    let (file, pcm) = reduced(path, &h)?;
    fs::write(to, &file).map_err(|e| e.to_string())?;
    let (mut at, mut same) = (0, true);
    crate::audio::decode_blocks(&to.to_string_lossy(), |b, ch, rate| {
        same &= ch == h.channels as usize && rate == RATE && pcm.get(at..at + b.len()).is_some_and(|p| p.iter().zip(b).all(|(&p, &x)| p == (x * 32768.0).round() as i32));
        at += b.len();
    })?;
    if !same || at != pcm.len() {
        return Err("the new file didn't pass the check".into());
    }
    Ok(file.len() as u64)
}

#[derive(Serialize)]
pub struct Reducible {
    path: String,
    bits: u32,
    rate: u32,
    size: u64,
    /// About how much it will take
    after: u64,
}

/// The songs that can be reduced, and how much they'd take: a few seconds of some are tried
#[tauri::command]
pub async fn shrink_info(paths: Vec<String>) -> Result<Vec<Reducible>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let found: Vec<(String, Head, u64)> = paths
            .into_iter()
            .filter(|p| Head::peek(p).is_some_and(|h| h.reducible()))
            .filter_map(|p| Some((Head::open(&p).ok().filter(Head::reducible)?, fs::metadata(&p).ok()?.len(), p)))
            .map(|(h, size, p)| (p, h, size))
            .collect();
        let ratio = |(p, h, _): &(String, Head, u64)| -> Result<f64, String> {
            let from = (h.samples as f64 / h.rate as f64 / 3.0).min(40.0);
            let before = encode(&samples(p, h, h.rate, h.bits, from, 6.0)?, h.rate, h.bits, h.channels)?;
            let after = encode(&samples(p, h, RATE, 16, from, 6.0)?, RATE, 16, h.channels)?;
            Ok(after.len() as f64 / before.len() as f64)
        };
        let some: Vec<_> = found.iter().step_by(found.len().div_ceil(4).max(1)).collect();
        let ratios: Vec<f64> = some.par_iter().filter_map(|s| ratio(s).ok()).collect();
        let r = if ratios.is_empty() { 0.5 } else { ratios.iter().sum::<f64>() / ratios.len() as f64 };
        found
            .into_iter()
            .map(|(path, h, size)| {
                let audio = size.saturating_sub(h.audio_at);
                Reducible { path, bits: h.bits, rate: h.rate, size, after: size - audio + (audio as f64 * r) as u64 }
            })
            .collect()
    })
    .await
    .map_err(|e| e.to_string())
}

/// Reduces a song: how many bytes it takes less. The original goes to the Recycle Bin.
#[tauri::command]
pub async fn shrink_song(path: String) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let p = Path::new(&path);
        let meta = fs::metadata(p).map_err(|e| e.to_string())?;
        let tmp = p.with_extension("flac.wax-part");
        let done = write_reduced(&path, &tmp).and_then(|size| {
            if size >= meta.len() {
                return Err("it wouldn't take less".into());
            }
            // Same date, so it doesn't look like new music
            if let (Ok(t), Ok(f)) = (meta.modified(), fs::File::options().write(true).open(&tmp)) {
                let _ = f.set_modified(t);
            }
            trash::delete(p).map_err(|e| format!("couldn't move the original to the Recycle Bin: {e}"))?;
            if p.exists() {
                return Err("the original wasn't moved to the Recycle Bin".into());
            }
            Ok(meta.len() - size)
        });
        if done.is_err() {
            let _ = fs::remove_file(&tmp);
            return done;
        }
        fs::rename(&tmp, p).map_err(|e| format!("the new file is at {}: {e}", tmp.display()))?;
        done
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use lofty::file::TaggedFileExt;
    use lofty::prelude::*;

    /// 24-bit / 96 kHz with tags and a cover → 16-bit / 44.1 kHz with the same ones, and the same sound
    #[test]
    fn reduces_keeping_everything() {
        let dir = std::env::temp_dir().join("wax_shrink");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        for channels in [1u8, 2] {
            let path = dir.join(format!("{channels}.flac"));
            let tone = |i: u64, rate: f64| (i as f64 / rate * 1000.0 * std::f64::consts::TAU).sin() * 0.5;
            let pcm: Vec<i32> = (0..96_000 * 3).flat_map(|i| vec![(tone(i, 96_000.0) * 8_388_607.0) as i32; channels as usize]).collect();
            fs::write(&path, encode(&pcm, 96_000, 24, channels).unwrap()).unwrap();
            // (The encoder ends with a seek table: this also checks that editing such a file doesn't damage it)
            crate::tags::edit_tag(&path.to_string_lossy(), |tag| {
                tag.set_title("夏ノ雪".into());
                tag.insert_text(ItemKey::Lyrics, "[00:01.00]Hello".into());
                tag.push_picture(lofty::picture::Picture::new_unchecked(lofty::picture::PictureType::CoverFront, Some(lofty::picture::MimeType::Jpeg), None, vec![7; 5000]));
                Ok(())
            })
            .unwrap();

            let (from, to) = (path.to_string_lossy().into_owned(), dir.join("out.flac"));
            let size = write_reduced(&from, &to).unwrap();
            assert!(size * 2 < fs::metadata(&path).unwrap().len());
            let h = Head::open(&to.to_string_lossy()).unwrap();
            assert_eq!((h.rate, h.bits, h.channels, h.samples), (RATE, 16, channels, 44_100 * 3));
            assert!(!h.reducible() && write_reduced(&to.to_string_lossy(), &dir.join("again.flac")).is_err());
            let old = Head::open(&from).unwrap();
            let others = |h: &Head| h.blocks.iter().filter(|b| b.0 == 4 || b.0 == 6).cloned().collect::<Vec<_>>();
            assert!(others(&old).len() == 2 && others(&old) == others(&h));
            // The tags can still be edited
            crate::tags::edit_tag(&to.to_string_lossy(), |t| {
                t.set_album("New".into());
                Ok(())
            })
            .unwrap();
            let f = lofty::read_from_path(&to).unwrap();
            let t = f.primary_tag().unwrap();
            assert_eq!((t.title().as_deref(), t.album().as_deref(), t.pictures().len()), (Some("夏ノ雪"), Some("New"), 1));
            // The same tone, but for noise under -80 dB
            let got = samples(&to.to_string_lossy(), &h, RATE, 16, 0.0, 9.0).unwrap();
            let ch = channels as usize;
            let worst = (20_000..100_000).map(|i| (got[i * ch] as f64 / 32768.0 - tone(i as u64, 44_100.0)).abs()).fold(0.0, f64::max);
            assert!(worst < 1e-4, "{worst}");
        }
        // Cut short: the original stays as the only copy
        let cut = dir.join("cut.flac");
        let whole = fs::read(dir.join("2.flac")).unwrap();
        fs::write(&cut, &whole[..whole.len() / 2]).unwrap();
        assert!(write_reduced(&cut.to_string_lossy(), &dir.join("no.flac")).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    /// On copies of real files: WAX_SHRINK=<folder> cargo test --release -- --ignored shrinks_folder
    #[test]
    #[ignore = "changes the files in WAX_SHRINK and uses the Recycle Bin"]
    fn shrinks_folder() {
        let paths: Vec<String> = fs::read_dir(std::env::var("WAX_SHRINK").unwrap()).unwrap().map(|e| e.unwrap().path().to_string_lossy().into_owned()).collect();
        let info = tauri::async_runtime::block_on(shrink_info(paths)).unwrap();
        for i in info {
            let playing = fs::File::open(&i.path).unwrap(); // as if it were playing
            let t = std::time::Instant::now();
            let saved = tauri::async_runtime::block_on(shrink_song(i.path.clone()));
            println!("{}/{} {} -> estimated {}, saved {saved:?} in {:?}", i.bits, i.rate, i.size, i.after, t.elapsed());
            drop(playing);
        }
    }

    /// Only reads: WAX_LIBRARY=<library.json> cargo test --release -- --ignored estimates_library
    #[test]
    #[ignore = "reads a whole library"]
    fn estimates_library() {
        let tracks: serde_json::Value = serde_json::from_str(&fs::read_to_string(std::env::var("WAX_LIBRARY").unwrap()).unwrap()).unwrap();
        let mut albums = std::collections::BTreeMap::<String, Vec<String>>::new();
        for t in tracks.as_array().unwrap() {
            let p = t["path"].as_str().unwrap();
            if p.ends_with(".flac") {
                albums.entry(Path::new(p).parent().unwrap().to_string_lossy().into_owned()).or_default().push(p.into());
            }
        }
        let (start, total) = (std::time::Instant::now(), albums.len());
        let (mut n, mut songs, mut size, mut after) = (0, 0, 0, 0);
        for (_, paths) in albums {
            if start.elapsed().as_secs() > 60 {
                break;
            }
            for r in tauri::async_runtime::block_on(shrink_info(paths)).unwrap() {
                (songs, size, after) = (songs + 1, size + r.size, after + r.after);
            }
            n += 1;
        }
        println!("{n} of {total} folders in {:?}: {songs} songs, {size} -> {after}", start.elapsed());
    }
}
