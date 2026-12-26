'use strict';
/* Wax — track analysis (src/analysis.rs): the waveform on the seek bar, tempo (BPM) and key for
   the song columns and search (bpm:120-130, key:Am), and where the music ends, so a crossfade
   doesn't wait through the silence at the end of a song. Loaded after app.js. */

S.analysis = {};
const Wave = { path: null, url: null };
const analyzable = t => t && !t.cue;

// The playing song: its analysis (saved, or made now in a second or so)
async function analyzeCurrent() {
  const t = S.tracks[P.current];
  if (!analyzable(t)) { paintWave(null); return; }
  const id = audio.id;
  const r = await invoke('track_analysis', { path: t.path }).catch(() => null);
  if (S.tracks[P.current] !== t || !r) return;
  S.analysis[t.path] = r.summary;
  if (r.fresh && (route.view === 'songs' || route.view === 'album')) paintRows(true);
  paintWave(r.wave, t.path);
  // Found after the song started: the engine learns where its music ends
  if (audio.mode === 'rust' && audio.id === id && smartFadeOn()) invoke('audio_music_end', { id, ms: r.summary.endMs || 0 }).catch(() => {});
}
const smartFadeOn = () => S.prefs.smartFade !== false && (S.prefs.crossfade || 0) > 0;
// What the engine needs to know when it loads a song (engine.js asks)
function musicEndOf(t) { return (smartFadeOn() && analyzable(t) && S.analysis[t.path]?.endMs) || 0; }

/* The waveform is drawn once as a mask over the seek bar: played and not played keep their
   colors, the bar just takes the shape of the sound */
function paintWave(wave, path) {
  const sk = $('#seek'), rail = $('.rail', sk);
  const on = S.prefs.waveform && wave?.length;
  sk.classList.toggle('wave', !!on);
  if (!on) { rail.style.maskImage = rail.style.webkitMaskImage = ''; return; }
  if (Wave.path !== path) {
    const c = document.createElement('canvas'), W = wave.length, H = 64;
    c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#fff';
    for (let x = 0; x < W; x += 2) {
      const h = Math.max(3, Math.max(wave[x], wave[x + 1] || 0) / 255 * H);
      g.fillRect(x, (H - h) / 2, 1.4, h);
    }
    Wave.url = `url(${c.toDataURL()})`; Wave.path = path;
  }
  rail.style.maskImage = rail.style.webkitMaskImage = Wave.url;
}

/* The whole library, in the background (Settings → Playback) */
async function analysisScan() {
  if (S.analysisScanning) { invoke('stop_analysis_scan'); return; }
  S.analysisScanning = true; rerenderSettings();
  await invoke('start_analysis_scan', { paths: S.tracks.filter(analyzable).map(t => t.path) });
}
TAURI.event.listen('analysis-progress', async e => {
  const { done, total, finished } = e.payload;
  const st = $('#ana-status');
  if (st) st.textContent = finished ? 'Analysis finished' : `Analyzing… ${done} of ${total}`;
  if (finished) {
    S.analysisScanning = false;
    S.analysis = await invoke('load_analysis').catch(() => S.analysis);
    syncNext(); rerenderSettings();
    toast('Tempo and key analysis finished');
  }
});
function analysisSettingsRows() {
  const n = S.tracks.filter(t => S.analysis[t.path]).length;
  return setRow('Show tempo and key in Songs', 'BPM and key columns (Camelot code) in the Songs list.', sw('bpmCols', false))
    + setRow('Waveform seek bar', 'The seek bar takes the shape of the song.', sw('waveform', false))
    + setRow('Smart crossfade', 'Crossfades start where the music ends, not after the silence at the end of a song. Each song is analyzed the first time it plays.', sw('smartFade', true))
    + setRow('Analyze tempo and key', `<span id="ana-status">${n} of ${plural(S.tracks.filter(analyzable).length, 'song', 'songs')} analyzed</span> · Adds BPM and key (with its Camelot code, for mixing) to the songs, and search filters like <code>bpm:120-130</code> or <code>key:8A</code>.`,
      `<button class="btn btn-ghost btn-sm" data-action="analysis-scan">${S.analysisScanning ? 'Stop' : 'Analyze'}</button>`);
}
addActions({ 'analysis-scan': analysisScan });

/* Songs: BPM and Key columns (Settings → Playback → Show tempo and key in Songs) */
const SONG_COLS = COLS.songs;
function songCols() {
  COLS.songs = S.prefs.bpmCols ? {
    cols: '36px minmax(0,4fr) minmax(0,3fr) minmax(0,3fr) 84px 56px 48px 96px 52px',
    heads: [...SONG_COLS.heads.slice(0, 5), ['BPM', 'bpm', 'r'], ['Key', 'key'], ...SONG_COLS.heads.slice(5)],
  } : SONG_COLS;
}
function bpmCells(t) {
  const a = S.analysis[t.path];
  return `<div class="c m r">${a?.bpm ? Math.round(a.bpm) : ''}</div><div class="c m" title="${esc(a?.key || '')}">${esc(a?.camelot || '')}</div>`;
}
// Keys in Camelot order (1A 1B 2A…), so neighbors mix well
const camelotRank = t => { const c = S.analysis[t.path]?.camelot; return c ? parseInt(c, 10) * 2 + (c.endsWith('B') ? 1 : 0) : 99; };
