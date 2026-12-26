//! Track analysis: the waveform drawn on the seek bar, the tempo (BPM), the key (with its
//! Camelot code, for DJs) and where the music really ends, so a crossfade doesn't wait through
//! the silence at the end of a song.
//!
//! Everything comes from one decode of the file. Tempo and key use the first 10 minutes,
//! at a quarter of the sample rate: an onset envelope (spectral flux) and its autocorrelation
//! for the tempo, a chromagram against the Krumhansl–Schmuckler profiles for the key.

use std::collections::{HashMap, VecDeque};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use md5::{Digest, Md5};
use rayon::prelude::*;
use rustfft::num_complex::Complex;
use rustfft::{Fft, FftPlanner};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::audio::decode_blocks;
use crate::data_dir;

const WAVE_N: usize = 800;
const FLUX_N: usize = 1024;
const FLUX_HOP: usize = 128;
const CHROMA_N: usize = 4096;
const CHROMA_HOP: usize = 2048;
/// Tempo and key look at this much of the song
const RHYTHM_SECS: f64 = 600.0;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    /// 0 = no steady beat
    pub bpm: f32,
    /// "Am", "C#"… (empty: not tonal enough to tell)
    pub key: String,
    pub camelot: String,
    /// Where the music ends (ms); after it there's only silence or a fade into it
    pub end_ms: u64,
    pub dur_ms: u64,
}

struct Ana {
    rate: u32,
    /// Waveform: the peak of every 20 ms
    peak_block: usize,
    peak_acc: f32,
    peak_n: usize,
    peaks: Vec<f32>,
    /// Level of every 50 ms (sum of squares, count)
    rms_block: usize,
    rms_acc: f64,
    rms_n: usize,
    rms: Vec<f32>,
    frames: u64,
    /// The signal at a quarter of the rate (or so), for tempo and key
    dec: usize,
    dec_acc: f32,
    dec_n: usize,
    hist: VecDeque<f32>,
    since_flux: usize,
    since_chroma: usize,
    low_rate: f64,
    low_count: u64,
    fft_flux: Arc<dyn Fft<f32>>,
    fft_chroma: Arc<dyn Fft<f32>>,
    win_flux: Vec<f32>,
    win_chroma: Vec<f32>,
    prev_spec: Vec<f32>,
    flux: Vec<f32>,
    chroma: [f64; 12],
    scratch: Vec<Complex<f32>>,
}

fn hann(n: usize) -> Vec<f32> {
    (0..n).map(|i| 0.5 - 0.5 * (2.0 * std::f32::consts::PI * i as f32 / n as f32).cos()).collect()
}

impl Ana {
    fn new(rate: u32) -> Ana {
        let dec = ((rate as f64 / 11_025.0).round() as usize).max(1);
        let mut planner = FftPlanner::new();
        Ana {
            rate,
            peak_block: (rate as usize / 50).max(1),
            peak_acc: 0.0,
            peak_n: 0,
            peaks: Vec::new(),
            rms_block: (rate as usize / 20).max(1),
            rms_acc: 0.0,
            rms_n: 0,
            rms: Vec::new(),
            frames: 0,
            dec,
            dec_acc: 0.0,
            dec_n: 0,
            hist: VecDeque::with_capacity(CHROMA_N + 1),
            since_flux: 0,
            since_chroma: 0,
            low_rate: rate as f64 / dec as f64,
            low_count: 0,
            fft_flux: planner.plan_fft_forward(FLUX_N),
            fft_chroma: planner.plan_fft_forward(CHROMA_N),
            win_flux: hann(FLUX_N),
            win_chroma: hann(CHROMA_N),
            prev_spec: vec![0.0; FLUX_N / 2],
            flux: Vec::new(),
            chroma: [0.0; 12],
            scratch: Vec::new(),
        }
    }

    fn push(&mut self, block: &[f32], ch: usize) {
        for f in block.chunks_exact(ch) {
            let m = f.iter().sum::<f32>() / ch as f32;
            self.frames += 1;
            self.peak_acc = self.peak_acc.max(m.abs());
            self.peak_n += 1;
            if self.peak_n == self.peak_block {
                self.peaks.push(self.peak_acc);
                self.peak_acc = 0.0;
                self.peak_n = 0;
            }
            self.rms_acc += (m * m) as f64;
            self.rms_n += 1;
            if self.rms_n == self.rms_block {
                self.rms.push((self.rms_acc / self.rms_n as f64).sqrt() as f32);
                self.rms_acc = 0.0;
                self.rms_n = 0;
            }
            if (self.low_count as f64) < RHYTHM_SECS * self.low_rate {
                self.dec_acc += m;
                self.dec_n += 1;
                if self.dec_n == self.dec {
                    let v = self.dec_acc / self.dec as f32;
                    self.dec_acc = 0.0;
                    self.dec_n = 0;
                    self.low(v);
                }
            }
        }
    }

    fn low(&mut self, v: f32) {
        self.low_count += 1;
        self.hist.push_back(v);
        if self.hist.len() > CHROMA_N {
            self.hist.pop_front();
        }
        self.since_flux += 1;
        self.since_chroma += 1;
        if self.since_flux >= FLUX_HOP && self.hist.len() >= FLUX_N {
            self.since_flux = 0;
            self.flux_frame();
        }
        if self.since_chroma >= CHROMA_HOP && self.hist.len() >= CHROMA_N {
            self.since_chroma = 0;
            self.chroma_frame();
        }
    }

    fn spectrum(&mut self, n: usize) -> Vec<f32> {
        let start = self.hist.len() - n;
        let win = if n == FLUX_N { &self.win_flux } else { &self.win_chroma };
        let mut buf: Vec<Complex<f32>> = self.hist.iter().skip(start).zip(win).map(|(x, w)| Complex::new(x * w, 0.0)).collect();
        let fft = if n == FLUX_N { self.fft_flux.clone() } else { self.fft_chroma.clone() };
        self.scratch.resize(fft.get_inplace_scratch_len(), Complex::new(0.0, 0.0));
        fft.process_with_scratch(&mut buf, &mut self.scratch);
        buf[..n / 2].iter().map(|c| c.norm()).collect()
    }

    fn flux_frame(&mut self) {
        let spec: Vec<f32> = self.spectrum(FLUX_N).into_iter().map(|m| (1.0 + 100.0 * m).ln()).collect();
        let f: f32 = spec.iter().zip(&self.prev_spec).map(|(a, b)| (a - b).max(0.0)).sum();
        self.prev_spec = spec;
        self.flux.push(f);
    }

    fn chroma_frame(&mut self) {
        let spec = self.spectrum(CHROMA_N);
        let hz = self.low_rate / CHROMA_N as f64;
        for (i, m) in spec.iter().enumerate().skip(1) {
            let f = i as f64 * hz;
            if !(55.0..=1760.0).contains(&f) {
                continue;
            }
            let midi = 12.0 * (f / 440.0).log2() + 69.0;
            let class = (midi.round() as i64).rem_euclid(12) as usize;
            self.chroma[class] += (*m as f64).sqrt();
        }
    }

    fn finish(self) -> (Summary, Vec<u8>) {
        let dur_ms = self.frames * 1000 / self.rate.max(1) as u64;
        let summary = Summary { bpm: tempo(&self.flux, self.low_rate / FLUX_HOP as f64), key: String::new(), camelot: String::new(), end_ms: music_end(&self.rms, dur_ms), dur_ms };
        let (key, camelot) = key_of(&self.chroma);
        (Summary { key, camelot, ..summary }, wave(&self.peaks))
    }
}

/// 800 bars of the loudest sample in each (0–255), relative to the song's own peak
fn wave(peaks: &[f32]) -> Vec<u8> {
    if peaks.is_empty() {
        return Vec::new();
    }
    let max = peaks.iter().cloned().fold(1e-6f32, f32::max);
    (0..WAVE_N)
        .map(|i| {
            let a = i * peaks.len() / WAVE_N;
            let b = ((i + 1) * peaks.len() / WAVE_N).max(a + 1).min(peaks.len());
            let p = peaks[a.min(peaks.len() - 1)..b].iter().cloned().fold(0.0f32, f32::max);
            ((p / max).powf(0.7) * 255.0).round() as u8
        })
        .collect()
}

/// Where the last sound loud enough to matter is: 30 dB under the song's typical level
fn music_end(rms: &[f32], dur_ms: u64) -> u64 {
    let db: Vec<f32> = rms.iter().map(|r| 20.0 * r.max(1e-9).log10()).collect();
    let mut loud: Vec<f32> = db.iter().cloned().filter(|d| *d > -60.0).collect();
    if loud.is_empty() {
        return dur_ms;
    }
    loud.sort_by(|a, b| a.total_cmp(b));
    let typical = loud[loud.len() / 2];
    let threshold = (typical - 30.0).max(-60.0);
    match db.iter().rposition(|d| *d > threshold) {
        Some(i) => (((i + 1) as u64) * 50).min(dur_ms),
        None => dur_ms,
    }
}

/// Beats per minute from the onset envelope (0 when there's no steady beat)
fn tempo(flux: &[f32], fps: f64) -> f32 {
    if flux.len() < (fps * 8.0) as usize {
        return 0.0;
    }
    // Onsets: the envelope minus its local average (≈ 0.5 s), only what rises
    let w = (fps * 0.5) as usize;
    let mut sum: f64 = 0.0;
    let mut prefix = Vec::with_capacity(flux.len() + 1);
    prefix.push(0.0);
    for f in flux {
        sum += *f as f64;
        prefix.push(sum);
    }
    let e: Vec<f32> = (0..flux.len())
        .map(|i| {
            let (a, b) = (i.saturating_sub(w), (i + w + 1).min(flux.len()));
            let mean = (prefix[b] - prefix[a]) / (b - a) as f64;
            (flux[i] as f64 - mean).max(0.0) as f32
        })
        .collect();
    let lag_min = (fps * 60.0 / 200.0).floor() as usize;
    let lag_max = ((fps * 60.0 / 55.0).ceil() as usize).min(e.len() / 2);
    let ac = |l: usize| -> f64 { e.iter().zip(&e[l..]).map(|(a, b)| (*a * *b) as f64).sum::<f64>() / (e.len() - l) as f64 };
    let acs: Vec<f64> = (0..=lag_max * 2).map(|l| if l >= lag_min && l < e.len() { ac(l) } else { 0.0 }).collect();
    let energy = ac(0).max(1e-12);
    // A beat's period also shows at twice the lag; tempos near 120 are a little more likely
    let score = |l: usize| -> f64 {
        let bpm = 60.0 * fps / l as f64;
        let prior = (-0.5 * ((bpm / 120.0).log2() / 1.0).powi(2)).exp();
        (acs[l] + 0.5 * acs.get(l * 2).copied().unwrap_or(0.0)) * prior
    };
    let Some(best) = (lag_min..=lag_max).max_by(|a, b| score(*a).total_cmp(&score(*b))) else {
        return 0.0;
    };
    if acs[best] / energy < 0.04 {
        return 0.0;
    }
    // Between two lags: where the peak really is
    let (y0, y1, y2) = (acs[best - 1], acs[best], acs[best + 1]);
    let d = y0 - 2.0 * y1 + y2;
    let shift = if d.abs() > 1e-12 { (0.5 * (y0 - y2) / d).clamp(-0.5, 0.5) } else { 0.0 };
    let mut bpm = 60.0 * fps / (best as f64 + shift);
    while bpm < 70.0 {
        bpm *= 2.0;
    }
    while bpm >= 180.0 {
        bpm /= 2.0;
    }
    ((bpm * 10.0).round() / 10.0) as f32
}

const NAMES: [&str; 12] = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const MAJOR: [f64; 12] = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR: [f64; 12] = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
/// Camelot wheel numbers by root (C = 0)
const CAMELOT_MAJOR: [u8; 12] = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
const CAMELOT_MINOR: [u8; 12] = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];

fn pearson(a: &[f64; 12], b: &[f64; 12], rot: usize) -> f64 {
    let ma = a.iter().sum::<f64>() / 12.0;
    let mb = b.iter().sum::<f64>() / 12.0;
    let (mut num, mut da, mut db) = (0.0, 0.0, 0.0);
    for i in 0..12 {
        let x = a[(i + rot) % 12] - ma;
        let y = b[i] - mb;
        num += x * y;
        da += x * x;
        db += y * y;
    }
    num / (da * db).sqrt().max(1e-12)
}

fn key_of(chroma: &[f64; 12]) -> (String, String) {
    if chroma.iter().sum::<f64>() <= 0.0 {
        return (String::new(), String::new());
    }
    let mut best = (f64::MIN, 0usize, false);
    for root in 0..12 {
        for (minor, prof) in [(false, &MAJOR), (true, &MINOR)] {
            let r = pearson(chroma, prof, root);
            if r > best.0 {
                best = (r, root, minor);
            }
        }
    }
    let (r, root, minor) = best;
    if r < 0.3 {
        return (String::new(), String::new());
    }
    let name = format!("{}{}", NAMES[root], if minor { "m" } else { "" });
    let camelot = format!("{}{}", if minor { CAMELOT_MINOR[root] } else { CAMELOT_MAJOR[root] }, if minor { 'A' } else { 'B' });
    (name, camelot)
}

pub fn analyze(path: &str) -> Result<(Summary, Vec<u8>), String> {
    let mut ana: Option<Ana> = None;
    decode_blocks(path, |block, ch, rate| ana.get_or_insert_with(|| Ana::new(rate)).push(block, ch))?;
    let ana = ana.ok_or("No audio")?;
    Ok(ana.finish())
}

/* ───────────── Saved results ───────────── */

fn summary_file() -> PathBuf {
    data_dir().join("analysis.json")
}
fn wave_file(path: &str) -> PathBuf {
    data_dir().join("cache").join("waves").join(format!("{:x}.bin", Md5::digest(path.as_bytes())))
}
fn read_summaries() -> HashMap<String, Summary> {
    fs::read_to_string(summary_file()).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}
fn write_summaries(m: &HashMap<String, Summary>) {
    let tmp = summary_file().with_extension("tmp");
    if fs::write(&tmp, serde_json::to_string(m).unwrap_or_default()).is_ok() {
        let _ = fs::rename(&tmp, summary_file());
    }
}
fn summaries() -> &'static Mutex<Option<HashMap<String, Summary>>> {
    static S: std::sync::OnceLock<Mutex<Option<HashMap<String, Summary>>>> = std::sync::OnceLock::new();
    S.get_or_init(|| Mutex::new(None))
}
fn with_summaries<R>(f: impl FnOnce(&mut HashMap<String, Summary>) -> R) -> R {
    let mut g = summaries().lock().unwrap();
    f(g.get_or_insert_with(read_summaries))
}

/// Analyzes a file (unless it was already) and keeps the result
fn analyze_and_keep(path: &str) -> Result<(Summary, Vec<u8>), String> {
    let (s, w) = analyze(path)?;
    if let Some(dir) = wave_file(path).parent() {
        let _ = fs::create_dir_all(dir);
    }
    let _ = fs::write(wave_file(path), &w);
    with_summaries(|m| m.insert(path.to_string(), s.clone()));
    Ok((s, w))
}

#[tauri::command]
pub fn load_analysis() -> HashMap<String, Summary> {
    with_summaries(|m| m.clone())
}

#[derive(Serialize)]
pub struct TrackAnalysis {
    summary: Summary,
    wave: Vec<u8>,
    /// True when it was just analyzed (the library's copy needs updating)
    fresh: bool,
}

/// The playing song's analysis: from the saved results, or made now (a second or so)
#[tauri::command]
pub async fn track_analysis(path: String) -> Result<TrackAnalysis, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let saved = with_summaries(|m| m.get(&path).cloned());
        if let (Some(summary), Ok(wave)) = (saved, fs::read(wave_file(&path))) {
            if wave.len() == WAVE_N {
                return Ok(TrackAnalysis { summary, wave, fresh: false });
            }
        }
        let (summary, wave) = analyze_and_keep(&path)?;
        with_summaries(|m| write_summaries(m));
        Ok(TrackAnalysis { summary, wave, fresh: true })
    })
    .await
    .map_err(|e| e.to_string())?
}

/* ───────────── The whole library (in the background) ───────────── */

#[derive(Default)]
pub struct AnalysisScan {
    running: Arc<AtomicBool>,
    cancel: Arc<AtomicBool>,
}

#[derive(Serialize, Clone)]
struct Progress {
    done: usize,
    total: usize,
    finished: bool,
}

#[tauri::command]
pub fn start_analysis_scan(app: AppHandle, state: State<AnalysisScan>, paths: Vec<String>) -> bool {
    if state.running.swap(true, Ordering::SeqCst) {
        return false;
    }
    state.cancel.store(false, Ordering::SeqCst);
    let (running, cancel) = (state.running.clone(), state.cancel.clone());
    std::thread::spawn(move || {
        let todo: Vec<String> = with_summaries(|m| paths.into_iter().filter(|p| !m.contains_key(p)).collect());
        let total = todo.len();
        let done = AtomicUsize::new(0);
        // Two threads: music has to keep playing smoothly
        if let Ok(pool) = rayon::ThreadPoolBuilder::new().num_threads(2).build() {
            pool.install(|| {
                todo.par_iter().for_each(|p| {
                    if cancel.load(Ordering::Relaxed) {
                        return;
                    }
                    let _ = analyze_and_keep(p);
                    let n = done.fetch_add(1, Ordering::Relaxed) + 1;
                    if n.is_multiple_of(25) {
                        with_summaries(|m| write_summaries(m));
                    }
                    if n.is_multiple_of(5) || n == total {
                        let _ = app.emit("analysis-progress", Progress { done: n, total, finished: false });
                    }
                });
            });
        }
        with_summaries(|m| write_summaries(m));
        running.store(false, Ordering::SeqCst);
        let _ = app.emit("analysis-progress", Progress { done: done.load(Ordering::Relaxed), total, finished: true });
    });
    true
}

#[tauri::command]
pub fn stop_analysis_scan(state: State<AnalysisScan>) {
    state.cancel.store(true, Ordering::SeqCst);
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A click track at `bpm` over a chord, with silence at the end
    fn synth(bpm: f64, freqs: &[f64], secs: f64, silence: f64, rate: u32) -> Vec<f32> {
        let n = (secs * rate as f64) as usize;
        let beat = 60.0 / bpm * rate as f64;
        let mut out = vec![0.0f32; n + (silence * rate as f64) as usize];
        let mut seed = 12345u32;
        for (i, o) in out.iter_mut().enumerate().take(n) {
            let t = i as f64 / rate as f64;
            let chord: f64 = freqs.iter().map(|f| (2.0 * std::f64::consts::PI * f * t).sin()).sum::<f64>() / freqs.len() as f64 * 0.3;
            let since = (i as f64 % beat) / rate as f64;
            // A drum hit: a short burst of noise
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let noise = (seed >> 8) as f64 / (1u32 << 24) as f64 * 2.0 - 1.0;
            let click = if since < 0.03 { (1.0 - since / 0.03) * noise * 0.6 } else { 0.0 };
            *o = (chord + click) as f32;
        }
        out
    }

    fn run(samples: &[f32], rate: u32) -> (Summary, Vec<u8>) {
        let mut a = Ana::new(rate);
        for c in samples.chunks(4096) {
            a.push(c, 1);
        }
        a.finish()
    }

    #[test]
    fn tempo_key_end_and_wave() {
        let rate = 44_100;
        // A minor: A C E
        let (s, w) = run(&synth(128.0, &[220.0, 261.63, 329.63], 30.0, 4.0, rate), rate);
        assert!((s.bpm - 128.0).abs() < 1.5, "bpm {}", s.bpm);
        assert_eq!(s.key, "Am");
        assert_eq!(s.camelot, "8A");
        assert!(s.end_ms.abs_diff(30_000) < 300, "end {}", s.end_ms);
        assert_eq!(s.dur_ms, 34_000);
        assert_eq!(w.len(), WAVE_N);
        assert!(w[..700].iter().all(|v| *v > 50) && w[790..].iter().all(|v| *v == 0));
        // G major: G B D, at 90 BPM
        let (s, _) = run(&synth(90.0, &[196.0, 246.94, 293.66], 30.0, 0.0, rate), rate);
        assert!((s.bpm - 90.0).abs() < 1.5, "bpm {}", s.bpm);
        assert_eq!((s.key.as_str(), s.camelot.as_str()), ("G", "9B"));
        assert!(s.end_ms.abs_diff(30_000) < 200);
    }

    #[test]
    fn real_file() {
        let (s, w) = analyze(&format!("{}/a.flac", crate::test_audio_dir())).unwrap();
        assert_eq!(w.len(), WAVE_N);
        assert!(s.dur_ms > 2500 && s.end_ms <= s.dur_ms);
    }

    /// WAX_ANALYZE="a.flac|b.mp3" cargo test --release analysis::tests::files -- --ignored --nocapture
    #[test]
    #[ignore]
    fn files() {
        for p in std::env::var("WAX_ANALYZE").unwrap_or_default().split('|').filter(|p| !p.is_empty()) {
            let t = std::time::Instant::now();
            match analyze(p) {
                Ok((s, _)) => println!("{:>6.1} BPM  {:<4} {:<4} end {:>7} / {:>7} ms  {:>5} ms  {p}", s.bpm, s.key, s.camelot, s.end_ms, s.dur_ms, t.elapsed().as_millis()),
                Err(e) => println!("ERR {e} {p}"),
            }
        }
    }
}
