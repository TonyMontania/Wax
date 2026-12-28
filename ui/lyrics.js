'use strict';
/* Wax — the lyrics panel: synced lyrics that follow the song (.lrc files, embedded lyrics or
   LRCLIB), saving them as .lrc or into the file. Loaded after app.js (uses its globals). */

/* ───────────── Lyrics (LRCGET / LRCLIB) ───────────── */
const lyBody = $('#ly-body');
const lyricsOpen = () => document.body.classList.contains('ly-open');
const L = { path: null, lines: [], els: [], synced: false, idx: -1, userScroll: 0, raf: 0 };

function parseLrc(text) {
  let offset = 0;
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const off = raw.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/i);
    if (off) { offset = +off[1] / 1000; continue; }
    const tags = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    if (!tags.length) continue;
    const line = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of tags) out.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')) - offset, text: line });
  }
  return out.sort((a, b) => a.t - b.t);
}

async function loadLyrics(t, force = false) {
  L.path = t.path; L.lines = []; L.els = []; L.synced = false; L.idx = -1;
  const online = S.prefs.lyricsOnline !== false;
  let r;
  // In someone's session: the host's lyrics first (their .lrc, tags or saved ones)
  if (t._party != null && !force) r = await invoke('party_lyrics', { id: t._party }).catch(() => null);
  if (!r?.found) {
    try {
      r = await invoke('get_lyrics', { path: t.path, title: t.title, artist: t.artist, album: t.album, duration: t.duration || 0, online, force });
    } catch (e) { r = { error: String(e) }; }
  }

  const raw = r.synced || r.plain || '';
  // Automatic saving: only when the lyrics were just downloaded from LRCLIB (never for a host's song)
  if (r.fresh && raw && !t.cue && t._party == null) {
    const kinds = [S.prefs.saveLrc && 'lrc', S.prefs.embedLyrics && 'embed'].filter(Boolean);
    if (kinds.length) saveLyrics(t, raw, kinds, true);
  }

  const body = lyBody;
  if (!lyricsOpen() || L.path !== t.path) return;
  L.raw = raw;

  // Footer pinned to the panel: lyrics source + save .lrc / embed / search again
  const hasLrc = r.source === 'Local .lrc file', inTags = r.source === 'File tags';
  $('#ly-foot').innerHTML = t._party != null ? (raw ? `<div class="ly-src">Lyrics from ${esc(r.source)}</div>` : '') : raw ? `
    <div class="ly-src">Lyrics from ${esc(r.source)}</div>
    <div class="ly-actions">
      <button class="btn btn-ghost" data-action="lyrics-save" data-arg="lrc" ${hasLrc ? 'disabled' : ''}>${hasLrc ? '✓ Has .lrc' : 'Save .lrc'}</button>
      <button class="btn btn-ghost" data-action="lyrics-save" data-arg="embed" ${inTags ? 'disabled' : ''}>${inTags ? '✓ Embedded' : 'Embed'}</button>
      <button class="ib" data-action="lyrics-edit" title="Sync or edit the lyrics">${ic('clock', 16)}</button>
      <button class="ib" data-action="lyrics-retry" title="Search LRCLIB again">${ic('refresh', 16)}</button>
    </div>` : t.cue ? '' : `<div class="ly-actions"><button class="btn btn-ghost" data-action="lyrics-edit">Write and sync lyrics…</button></div>`;
  const status = (h, p, retry) => `<div class="ly-status"><h2>${h}</h2><p>${p}</p>${retry ? `<button class="btn btn-ghost" data-action="lyrics-retry">Search again</button>` : ''}</div>`;

  if (r.synced) { L.lines = parseLrc(r.synced); L.synced = L.lines.length > 0; }
  if (L.synced) {
    body.innerHTML = L.lines.map((l, i) => `<p class="ly-line" data-ly="${i}">${esc(l.text) || '♪'}</p>`).join('');
    L.els = $$('.ly-line', body);
    syncLyrics(true);
    lyricsLoop();
  } else if (r.plain) {
    body.innerHTML = `<div class="ly-note">These lyrics aren't synced.</div><div class="ly-plain">${r.plain.split(/\r?\n/).map(x => `<p class="ly-line">${esc(x) || '&nbsp;'}</p>`).join('')}</div>`;
  } else if (r.instrumental) {
    body.innerHTML = status('Instrumental', 'This song has no lyrics. Enjoy the music.');
  } else if (r.error) {
    body.innerHTML = status("Couldn't reach LRCLIB", 'Check your internet connection and try again.', true);
  } else if (!online) {
    body.innerHTML = status('No local lyrics', 'There is no .lrc file next to the song and online search is turned off (Settings).');
  } else {
    body.innerHTML = status('No lyrics found', "LRCLIB doesn't have the lyrics for this song yet.", true);
  }
}

/* Save lyrics as .lrc and/or embed them in the tags.
   Embedding rewrites the tags and can shift the audio data, so for the track loaded
   in the player it is deferred until the track changes. */
async function saveLyrics(t, text, kinds, auto = false) {
  if (t.cue) { toast("Songs inside a CUE sheet can't have their own .lrc or embedded lyrics"); return; }
  const lrc = kinds.includes('lrc');
  let embed = kinds.includes('embed');
  const deferred = embed && S.tracks[P.current]?.path === t.path;
  if (deferred) { S.prefs.pendingEmbeds[t.path] = text; savePrefs(); embed = false; }
  try {
    if (lrc || embed) await invoke('save_lyrics', { path: t.path, text, lrc, embed });
    const done = [lrc && '.lrc file saved', embed && 'lyrics embedded'].filter(Boolean).join(' and ');
    if (deferred) toast(`${done ? done[0].toUpperCase() + done.slice(1) + '. ' : ''}The lyrics will be embedded when the track changes`);
    else if (done) toast(auto ? `Lyrics for "${t.title}": ${done}` : done[0].toUpperCase() + done.slice(1));
  } catch (e) { toast(`Couldn't save the lyrics: ${e}`, 4000); }
}
async function flushPendingEmbeds() {
  const cur = S.tracks[P.current]?.path;
  for (const [path, text] of Object.entries(S.prefs.pendingEmbeds || {})) {
    if (path === cur) continue;
    delete S.prefs.pendingEmbeds[path];
    if (!S.byPath.has(path)) continue;
    try { await invoke('save_lyrics', { path, text, lrc: false, embed: true }); }
    catch (e) { console.warn('embed lyrics', path, e); }
  }
  savePrefs();
}

function syncLyrics(jump = false) {
  if (!L.synced || !lyricsOpen()) return;
  const ct = audio.currentTime + 0.2;
  let lo = 0, hi = L.lines.length - 1, idx = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (L.lines[m].t <= ct) { idx = m; lo = m + 1; } else hi = m - 1; }
  if (idx === L.idx && !jump) return;
  const prevIdx = L.idx; L.idx = idx;
  if (jump) L.els.forEach((el, i) => { el.classList.toggle('on', i === idx); el.classList.toggle('past', i < idx); });
  else {
    const [a, b] = [Math.min(prevIdx, idx), Math.max(prevIdx, idx)];
    for (let i = Math.max(0, a); i <= b; i++) { const el = L.els[i]; if (el) { el.classList.toggle('on', i === idx); el.classList.toggle('past', i < idx); } }
  }
  const el = L.els[Math.max(0, idx)];
  if (el && Date.now() - L.userScroll > 3000) {
    lyBody.scrollTo({ top: el.offsetTop - lyBody.clientHeight * 0.4, behavior: jump ? 'auto' : 'smooth' });
  }
}
function lyricsLoop() {
  cancelAnimationFrame(L.raf);
  const tick = () => { if (!lyricsOpen() || audio.paused) { L.raf = 0; return; } syncLyrics(); L.raf = requestAnimationFrame(tick); };
  L.raf = requestAnimationFrame(tick);
}
audio.addEventListener('play', lyricsLoop);
audio.addEventListener('seeked', () => syncLyrics(true));
lyBody.addEventListener('wheel', () => { L.userScroll = Date.now(); }, { passive: true });
lyBody.addEventListener('click', e => {
  const line = e.target.closest('[data-ly]'); if (!line || !L.synced || Party.guest) return;   // a guest can't move the host's song
  audio.currentTime = Math.max(0, L.lines[+line.dataset.ly].t);
  L.userScroll = 0;
  if (audio.paused) audio.play();
});
/* Lyrics panel: a column on the right, or the whole main area over the blurred cover */
function setLyricsPanel(open) {
  S.prefs.lyricsPanel = open; savePrefs();
  document.body.classList.toggle('ly-open', open);
  $('#b-lyrics').classList.toggle('on', open);
  paintLyricsSize();
  if (open) refreshLyricsPanel(); else { cancelAnimationFrame(L.raf); L.path = null; }
  scheduleRows();
}
function paintLyricsSize() {
  const big = !!S.prefs.lyricsBig, b = $('#ly-size');
  document.body.classList.toggle('ly-big', big && lyricsOpen());
  setIcon(b, big ? 'lyside' : 'full');
  b.title = big ? 'Show the lyrics on the side' : 'Show the lyrics large';
}
$('#ly-size').onclick = () => {
  S.prefs.lyricsBig = !S.prefs.lyricsBig; savePrefs();
  paintLyricsSize(); scheduleRows();
  L.userScroll = 0; syncLyrics(true);
};
function lyricsBackdrop(t) {
  const bg = $('#ly-bg'), key = t && t._party == null ? albumKeyOf(t) : null;
  if (!key) { bg.style.backgroundImage = ''; return; }
  albumCover(key, true).then(c => { if (S.tracks[P.current] === t) bg.style.backgroundImage = c ? `url("${c.url}")` : ''; });
}
function refreshLyricsPanel(force = false) {
  const t = S.tracks[P.current] || partyLyricsTrack();
  $('#ly-track').textContent = t ? `${t.title} · ${t.artist}` : '';
  lyricsBackdrop(t);
  lyBody.scrollTop = 0; L.userScroll = 0;
  if (!t) { L.path = null; lyBody.innerHTML = '<div class="ly-status"><p>Play a song to see its lyrics.</p></div>'; return; }
  lyBody.innerHTML = '<div class="ly-status"><span class="spin"></span></div>';
  $('#ly-foot').innerHTML = '';
  loadLyrics(t, force);
}
$('#b-lyrics').onclick = () => setLyricsPanel(!lyricsOpen());
$('#ly-close').onclick = () => setLyricsPanel(false);

// Width adjustable by dragging the panel's left edge
function setLyricsWidth(w) {
  w = Math.round(Math.min(640, Math.max(260, w)));
  S.prefs.lyricsWidth = w;
  document.body.style.setProperty('--lyw', w + 'px');
}
$('#ly-resize').addEventListener('mousedown', e => {
  e.preventDefault();
  const right = $('#content').getBoundingClientRect().right;
  document.body.classList.add('resizing');
  const move = ev => setLyricsWidth(right - ev.clientX);
  const up = () => { document.body.classList.remove('resizing'); removeEventListener('mousemove', move); removeEventListener('mouseup', up); savePrefs(); scheduleRows(); };
  addEventListener('mousemove', move); addEventListener('mouseup', up);
});
