'use strict';
/* Wax — search with filters (year:1990-1999 genre:metal rating:>=4 …) and smart playlists,
   which are a saved search: their songs follow the library. Loaded after app.js. */

/* ───────────── Search filters ─────────────
   A search is words plus filters: `field:value`, `field:>N` / `>=` / `<` / `<=`, `field:A-B`,
   `field:a,b` (any of), quotes for spaces (`artist:"pink floyd"`) and `-` to leave out. */
// The audio file itself (a CUE sheet's song points at one)
const audioPath = t => t.cue?.file || t.path;
const QF = {
  // text: the value is looked for inside
  title: { text: t => t.title }, artist: { text: t => `${t.artist} ${(t.artists || []).join(' ')}` },
  album: { text: t => t.album }, albumartist: { text: t => t.albumArtist || t.artist },
  genre: { text: t => t._g.join(' | ') }, folder: { text: t => dirOf(t.path) },
  format: { text: t => extOf(audioPath(t)) }, path: { text: t => t.path },
  // numbers
  year: { num: t => t.year }, rating: { num: t => S.prefs.ratings?.[t.path] || 0 },
  plays: { num: t => S.prefs.plays?.[t.path] || 0 }, length: { num: t => t.duration, time: true },
  track: { num: t => t.trackNo }, disc: { num: t => t.discNo },
  added: { num: t => t.added ? (Date.now() / 1000 - t.added) / 86400 : Infinity, days: true },
  bpm: { num: t => analysisOf(t)?.bpm || 0 }, key: { exact: t => [analysisOf(t)?.key, analysisOf(t)?.camelot] },
  // is:favorite, is:lossless…
  is: { flag: { favorite: t => S.fav.has(t.path), fav: t => S.fav.has(t.path), disliked: t => !!S.prefs.disliked?.[t.path], lossless: t => LOSSLESS.test(audioPath(t)),
    unrated: t => !(S.prefs.ratings?.[t.path] > 0), unplayed: t => !(S.prefs.plays?.[t.path] > 0), rated: t => S.prefs.ratings?.[t.path] > 0,
    played: t => S.prefs.plays?.[t.path] > 0, cue: t => !!t.cue } },
};
const QF_ALIAS = { a: 'artist', ar: 'artist', al: 'album', aa: 'albumartist', 'album-artist': 'albumartist', g: 'genre', y: 'year', r: 'rating', stars: 'rating',
  t: 'title', song: 'title', dur: 'length', duration: 'length', time: 'length', ext: 'format', type: 'format', n: 'track', tempo: 'bpm', p: 'plays', dir: 'folder' };
// 4:30 → 270 s; 2w → 14 days
function qNumber(s, f) {
  s = s.trim().toLowerCase();
  if (f.time && s.includes(':')) return s.split(':').reduce((a, x) => a * 60 + (+x || 0), 0);
  const m = /^(-?\d+(?:[.,]\d+)?)([dwmy])?$/.exec(s); if (!m) return NaN;
  const n = +m[1].replace(',', '.');
  return f.days && m[2] ? n * { d: 1, w: 7, m: 30.4, y: 365.25 }[m[2]] : n;
}
function qCondition(field, value) {
  const f = QF[QF_ALIAS[field] || field]; if (!f) return null;
  if (f.flag) { const fn = f.flag[norm(value)]; return fn || (() => false); }
  // key:Am or key:8A (exactly that key)
  if (f.exact) {
    const vs = value.split(',').map(v => v.trim().toLowerCase()).filter(Boolean);
    return t => f.exact(t).some(k => k && vs.includes(k.toLowerCase()));
  }
  if (f.text) {
    const vs = value.split(',').map(v => norm(v).trim()).filter(Boolean);
    return t => { const h = norm(f.text(t) || ''); return vs.some(v => h.includes(v)); };
  }
  const op = /^(>=|<=|>|<|=)?(.*)$/.exec(value), rest = op[2];
  const range = /^([^-]+)-(.+)$/.exec(rest);
  if (!op[1] && range) {
    const a = qNumber(range[1], f), b = qNumber(range[2], f);
    return t => { const n = f.num(t); return n >= a && n <= b; };
  }
  const anyOf = rest.split(',').map(v => qNumber(v, f)).filter(n => !isNaN(n)); if (!anyOf.length) return () => false;
  const n0 = anyOf[0];
  switch (op[1]) {
    case '>': return t => f.num(t) > n0;
    case '>=': return t => f.num(t) >= n0;
    case '<': return t => f.num(t) < n0;
    case '<=': return t => f.num(t) <= n0;
    // year:1999 is that year; added:7d is the last 7 days; length:4:00 is about 4 minutes
    default: return f.days ? (t => f.num(t) <= n0) : f.time ? (t => Math.abs(f.num(t) - n0) < 30) : (t => anyOf.includes(Math.round(f.num(t))));
  }
}
/* The search, ready to test songs with: { words, conds, filtered } */
function parseQuery(q) {
  const words = [], conds = [];
  const re = /(-?)(?:([a-z-]+):)?(?:"([^"]*)"?|(\S+))/gi;
  let m;
  while ((m = re.exec(q))) {
    const [, neg, field, quoted, bare] = m, value = quoted ?? bare ?? '';
    const c = field ? qCondition(field.toLowerCase(), value) : null;
    if (c) conds.push(neg ? (t => !c(t)) : c);
    else if (field && !value) continue;
    else {
      const w = norm(field ? `${field}:${value}` : value).trim(); if (!w) continue;
      if (neg) conds.push(t => !t._s.includes(w)); else words.push(w);
    }
  }
  return { words, conds, filtered: conds.length > 0 };
}
function matchQuery(pq, t) {
  return pq.words.every(w => t._s.includes(w)) && pq.conds.every(c => c(t));
}
// The words of a search without its filters (for artists and albums)
const queryWords = q => parseQuery(q).words.join(' ');

/* ───────────── Smart playlists ─────────────
   A playlist with `smart: { q, sort, limit }`: its songs are worked out again whenever the
   library, ratings or plays change (kept in pl.tracks, so everything else just works). */
const SMART_SORTS = [
  ['', 'Library order'], ['random', 'Random'], ['plays', 'Most played'], ['added', 'Recently added'], ['rating', 'Highest rated'],
  ['year', 'Newest first'], ['year-asc', 'Oldest first'], ['artist', 'Artist'], ['title', 'Title'],
];
const SMART_PRESETS = [
  ['Most played', 'plays:>0', 'plays', 50], ['Recently added', 'added:<30d', 'added', 0], ['Top rated', 'rating:>=4', 'rating', 0],
  ['Never played', 'is:unplayed', 'random', 100], ['Lossless', 'is:lossless', '', 0], ['Long songs', 'length:>8:00', '', 0],
];
let smartSeed = 1;
function smartTracks(sm) {
  const pq = parseQuery(sm.q || '');
  let out = S.tracks.map((_, i) => i).filter(i => matchQuery(pq, S.tracks[i]));
  const T = i => S.tracks[i], R = S.prefs.ratings || {}, PL = S.prefs.plays || {};
  const by = {
    random: null,
    plays: (x, y) => (PL[T(y).path] || 0) - (PL[T(x).path] || 0),
    added: (x, y) => (T(y).added || 0) - (T(x).added || 0),
    rating: (x, y) => (R[T(y).path] || 0) - (R[T(x).path] || 0) || (PL[T(y).path] || 0) - (PL[T(x).path] || 0),
    year: (x, y) => (T(y).year || 0) - (T(x).year || 0),
    'year-asc': (x, y) => (T(x).year || 9999) - (T(y).year || 9999),
    artist: (x, y) => cmp(T(x).artist, T(y).artist) || cmp(T(x).album, T(y).album) || (T(x).discNo - T(y).discNo) || (T(x).trackNo - T(y).trackNo),
    title: (x, y) => cmp(T(x).title, T(y).title),
  }[sm.sort || ''];
  if (sm.sort === 'random') {
    // The same order until the playlist is refreshed by hand (a stable "random")
    let s = (sm.seed || smartSeed) >>> 0;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  } else if (by) out.sort(by);
  if (sm.limit > 0) out = out.slice(0, sm.limit);
  return out;
}
function refreshSmart(id) {
  for (const pl of S.prefs.playlists) {
    if (!pl.smart || (id && pl.id !== id)) continue;
    pl.tracks = smartTracks(pl.smart).map(i => S.tracks[i].path);
  }
}
async function editSmartPlaylist(id, q0) {
  const pl = id ? S.prefs.playlists.find(p => p.id === id) : null;
  const sm = { q: q0 ?? pl?.smart.q ?? '', sort: pl?.smart.sort ?? '', limit: pl?.smart.limit ?? 0 };
  const d = dialog(`<h2>${pl ? 'Edit smart playlist' : 'New smart playlist'}</h2>
    <div class="form one">
      <label><span>Name</span><input id="sp-name" value="${esc(pl?.name || 'Smart playlist')}"></label>
      <label><span>Songs that match</span><input id="sp-q" spellcheck="false" placeholder="genre:metal year:1990-1999 rating:>=4" value="${esc(sm.q)}"></label>
      ${pl ? '' : `<div class="sp-presets">${SMART_PRESETS.map((p, i) => `<button class="chip" data-sp-preset="${i}">${esc(p[0])}</button>`).join('')}</div>`}
      <div class="sp-row"><label><span>Order</span><select class="sel" id="sp-sort">${SMART_SORTS.map(([v, l]) => `<option value="${v}"${v === sm.sort ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label><span>At most (songs)</span><input id="sp-limit" type="number" min="0" step="10" value="${sm.limit || ''}" placeholder="All"></label></div>
    </div>
    <div class="sp-count" id="sp-count"></div>
    <details class="sp-help"><summary>What can I write?</summary>${searchHelpHtml()}</details>
    <div class="btns"><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="save">${pl ? 'Save' : 'Create'}</button></div>`, 'wide');
  const read = () => ({ q: $('#sp-q', d).value.trim(), sort: $('#sp-sort', d).value, limit: Math.max(0, parseInt($('#sp-limit', d).value, 10) || 0) });
  const count = () => {
    const r = read(), n = r.q ? smartTracks(r).length : 0;
    $('#sp-count', d).textContent = r.q ? plural(n, 'song', 'songs') + ' right now' : 'Write what the songs have in common';
  };
  for (const e of ['#sp-q', '#sp-sort', '#sp-limit']) $(e, d).addEventListener('input', count);
  count();
  $('#sp-q', d).focus();
  const save = () => {
    const r = read(), name = $('#sp-name', d).value.trim() || 'Smart playlist';
    if (!r.q) { $('#sp-q', d).focus(); return; }
    let p = pl;
    if (!p) { p = { id: Date.now().toString(36), name, tracks: [], created: Date.now() }; S.prefs.playlists.push(p); }
    p.name = name; p.smart = { ...r, seed: p.smart?.seed || (Date.now() >>> 0) };
    refreshSmart(p.id); savePrefs(); closeDialog(); renderSidebar();
    if (route.view === 'playlist' && route.arg === p.id) rerender(); else go({ view: 'playlist', arg: p.id });
  };
  modalBg.onclick = e => {
    const pr = e.target.closest('[data-sp-preset]');
    if (pr) {
      const [name, q, sort, limit] = SMART_PRESETS[+pr.dataset.spPreset];
      $('#sp-name', d).value = name; $('#sp-q', d).value = q; $('#sp-sort', d).value = sort; $('#sp-limit', d).value = limit || ''; count();
      return;
    }
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'cancel' || e.target === modalBg) closeDialog();
    else if (b === 'save') save();
  };
  $('#sp-q', d).addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
}
// Songs from the analysis (tempo and key), once Wax has analyzed them
const analysisOf = t => S.analysis?.[t.path];
function searchHelpHtml() {
  const row = (a, b) => `<tr><td><code>${a}</code></td><td>${b}</td></tr>`;
  return `<table class="q-help">
    ${row('artist:metallica', 'also <code>album: title: genre: albumartist: folder: format:</code>')}
    ${row('year:1990-1999', 'from … to; also <code>year:&gt;2010</code>')}
    ${row('rating:&gt;=4', 'stars; <code>plays:&gt;10</code> times played')}
    ${row('added:&lt;30d', 'added in the last 30 days (<code>d w m y</code>)')}
    ${row('length:&gt;6:00', 'longer than 6 minutes')}
    ${row('bpm:120-130', 'tempo and <code>key:Am</code>, once analyzed')}
    ${row('is:favorite', '<code>is:lossless is:unrated is:unplayed is:played is:disliked</code>')}
    ${row('genre:rock,metal', 'any of them')}
    ${row('-genre:live', 'leaves those out')}
    ${row('artist:"iron maiden"', 'quotes for spaces')}</table>`;
}

addActions({
  'smart-edit': id => editSmartPlaylist(id),
  'smart-from-search': () => editSmartPlaylist(null, route.arg || ''),
});
