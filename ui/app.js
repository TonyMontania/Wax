'use strict';
/* Wax — user interface and playback logic.
   The Rust backend does library scanning, tags, covers, lyrics and audio output. */

const TAURI = window.__TAURI__;
const invoke = (cmd, args) => TAURI.core.invoke(cmd, args);
const fileUrl = p => TAURI.core.convertFileSrc(p);
const appWin = TAURI.window.getCurrentWindow();

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = sec => { sec = Math.max(0, Math.floor(sec || 0)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
const fmtLong = sec => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h} hr ${m} min` : `${m} min`; };
const fmtDate = s => { if (!s) return ''; const d = new Date(s * 1000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const cmp = (a, b) => collator.compare(a || '', b || '');
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dirOf = p => p.replace(/[\\/][^\\/]*$/, '');
// Tracks of a CUE sheet have a virtual path (sheet.cue#NN): this is the real audio file
const realPath = t => t?.cue?.file || t?.path;
const shuffleArr = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ───────────── Icons ───────────── */
const F = d => `<path d="${d}" fill="currentColor"/>`;
const K = (d, w = 1.4) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const SPK = F('M1.5 5.8h2.8L8 3v10L4.3 10.2H1.5z');
const ICONS = {
  play: F('M4.5 2.6v10.8L13 8z'),
  pause: F('M4 2.5h2.7v11H4zM9.3 2.5H12v11H9.3z'),
  next: F('M11.4 2.5h1.9v11h-1.9zM2.8 2.6v10.8L10.4 8z'),
  prev: F('M2.7 2.5h1.9v11H2.7zM13.2 2.6v10.8L5.6 8z'),
  shuffle: K('M1.5 4.5h2.2c3.3 0 5 7 8.3 7h2.5M1.5 11.5h2.2c3.3 0 5-7 8.3-7h2.5M12.5 2.5l2 2-2 2M12.5 9.5l2 2-2 2'),
  repeat: K('M2 8V6.5a2 2 0 0 1 2-2h9.5M11.5 2.5l2 2-2 2M14 8v1.5a2 2 0 0 1-2 2H2.5M4.5 13.5l-2-2 2-2'),
  vol: SPK + K('M10.5 5.8a3 3 0 0 1 0 4.4M12.4 3.8a6 6 0 0 1 0 8.4'),
  vol1: SPK + K('M10.5 5.8a3 3 0 0 1 0 4.4'),
  mute: SPK + K('M10.5 6l4 4M14.5 6l-4 4'),
  speaker: SPK + K('M10.5 5.8a3 3 0 0 1 0 4.4M12.4 3.8a6 6 0 0 1 0 8.4'),
  queue: K('M1.5 3.5h13M1.5 7.5h13M1.5 11.5h7') + F('M11 9.3v5.4l4.2-2.7z'),
  search: K('M6.8 2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6zM10.4 10.4l4.1 4.1', 1.6),
  clock: K('M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8zM8 4.5V8l2.5 1.6'),
  cal: K('M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3'),
  left: K('M10 3L5 8l5 5', 1.6), right: K('M6 3l5 5-5 5', 1.6),
  up: K('M3 10.5l5-5 5 5', 1.6), down: K('M3 5.5l5 5 5-5', 1.6),
  sortUp: F('M8 4l4 6H4z'), sortDown: F('M8 12L4 6h8z'),
  plus: K('M8 2.5v11M2.5 8h11'),
  x: K('M3.5 3.5l9 9M12.5 3.5l-9 9'),
  min: K('M3 8.5h10', 1), max: K('M3.5 3.5h9v9h-9z', 1), restore: K('M3.5 5.5h7v7h-7zM5.5 5.5v-2h7v7h-2', 1),
  note: K('M6 12.2a2 2 0 1 1-2-2 2 2 0 0 1 2 2zM6 12.2V3.2l7-1.4v8.8M13 10.6a2 2 0 1 1-2-2 2 2 0 0 1 2 2z', 1.1),
  dots: F('M3 6.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM8 6.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM13 6.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z'),
  user: K('M8 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2.5 14c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5'),
  folder: K('M1.5 3.5h4.5l1.5 1.5h7v8h-13z'),
  person: K('M8 3a2.6 2.6 0 1 0 0 5.2A2.6 2.6 0 0 0 8 3zM3.5 13c.5-2.4 2.3-3.6 4.5-3.6s4 1.2 4.5 3.6', 1),
  radio: K('M2.5 6.5h11v7h-11zM4 6.5l8-4M5.5 10a1.2 1.2 0 1 0 0 .1M9 9h3M9 11h3', 1.2),
  heart: K('M8 13.8S2 10.2 2 6a3 3 0 0 1 6-.9A3 3 0 0 1 14 6c0 4.2-6 7.8-6 7.8z'),
  heartFill: F('M8 13.8S2 10.2 2 6a3 3 0 0 1 6-.9A3 3 0 0 1 14 6c0 4.2-6 7.8-6 7.8z'),
  eq: K('M3 2.5v11M8 2.5v11M13 2.5v11') + F('M1.6 8.6h2.8v2.2H1.6zM6.6 4.2h2.8v2.2H6.6zM11.6 9.8h2.8V12h-2.8z'),
  mini: K('M1.5 3.5h13v9h-13zM8.5 8.5h4.5v3H8.5z', 1.2),
  gear: K('M8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4', 1.2),
  chart: K('M2 14h12M4 12V8M7 12V4M10 12V6.5M13 12V9.5', 1.6),
  tag: K('M2 2.5h5.5l6.5 6.5-5 5-6.5-6.5zM5 5.5h.1', 1.4),
  mic: K('M8 1.5a2.2 2.2 0 0 0-2.2 2.2v3.8a2.2 2.2 0 0 0 4.4 0V3.7A2.2 2.2 0 0 0 8 1.5zM3.8 7.3a4.2 4.2 0 0 0 8.4 0M8 11.5v3M5.6 14.5h4.8'),
  refresh: K('M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3'),
  moon: K('M13 9.6A5.6 5.6 0 0 1 6.4 3a5.6 5.6 0 1 0 6.6 6.6z'),
  ban: K('M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8zM3.7 3.7l8.6 8.6'),
  full: K('M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4'),
  lyside: K('M1.5 3.5h13v9h-13zM10 3.5v9', 1.2),
  // sidebar
  browse: K('M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8z') + F('M10.9 5.1L9.2 9.2 5.1 10.9l1.7-4.1z'),
  disc: K('M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8zM8 6.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z'),
  computer: K('M1.8 2.8h12.4v8H1.8zM5.5 13.5h5M8 10.8v2.7'),
  mic2: K('M9.6 2.2a3 3 0 1 1 4.2 4.2 3 3 0 0 1-4.2-4.2zM9.8 6.3l-6.6 6.6 1 1 6.6-6.6'),
  playlist: K('M1.5 3.5h9M1.5 7h9M1.5 10.5h5') + K('M12.5 13a1.5 1.5 0 1 1-1.5-1.5h1.5V5.5l2-.7', 1.2),
  smart: K('M1.5 3.5h9M1.5 7h9M1.5 10.5h5') + K('M12.6 6l-2.1 4h3l-2.1 4', 1.3),
  star: F('M8 1.6l1.9 4 4.4.5-3.3 3 .9 4.3L8 11.2l-3.9 2.2.9-4.3-3.3-3 4.4-.5z'),
};
const ic = (n, s = 16) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 16 16" aria-hidden="true">${ICONS[n] || ''}</svg>`;
function paintIcons(root = document) { $$('[data-ic]', root).forEach(e => { e.innerHTML = ic(e.dataset.ic, +e.dataset.s || 16); }); }
function setIcon(el, name) { el.dataset.ic = name; el.innerHTML = ic(name, +el.dataset.s || 16); }

/* ───────────── State ───────────── */
const S = {
  tracks: [], albums: [], albumMap: new Map(), artists: [], artistMap: new Map(), byPath: new Map(),
  prefs: { folders: [], playlists: [], volume: 0.8, muted: false, shuffle: false, repeat: 'off', bigCover: false, plays: {}, recent: [], last: null, lyricsOnline: true, saveLrc: false, embedLyrics: false, pendingEmbeds: {},
    favorites: [], crossfade: 0, xfadeSameAlbum: false, normalize: 'off', preamp: 0, preventClip: true, autoDJ: false, autoDJMode: 'mix',
    watchFolders: true, fetchCovers: true, saveCovers: false, fetchArtistImages: true, closeToTray: false, notify: true },
  scanning: false,
};

let saveTimer = 0;
function savePrefs() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => invoke('save_state', { json: JSON.stringify(S.prefs) }).catch(console.error), 400);
}
// Saves right away (closing Wax): nothing changed in the last moments is lost
function flushPrefs() {
  clearTimeout(saveTimer);
  if (typeof sessionSnapshot === 'function') S.prefs.session = sessionSnapshot();
  return invoke('save_state', { json: JSON.stringify(S.prefs) }).catch(console.error);
}

// "Disc 1", "CD2", "Disk 3 - Bonus"…: a folder holding one disc of an album
const DISC_DIR = /^(?:disc|disk|cd)\s*[-_.]?\s*(\d{1,2})(?!\d)/i;
const discDirOf = p => +(dirOf(p).split(/[\\/]/).pop().match(DISC_DIR)?.[1] || 0);
// The album's folder: the one above a disc folder
const albumDirOf = p => discDirOf(p) ? dirOf(dirOf(p)) : dirOf(p);
const isMusicRoot = d => S.prefs.folders.some(r => r.replace(/[\\/]+$/, '').toLowerCase() === d.replace(/[\\/]+$/, '').toLowerCase());
/* An album = its title + its folder, so songs whose album-artist tag differs (credits like
   "Written by: …") stay one album. Loose files right in a music folder also use the artist. */
function albumKeyOf(t) {
  if (t._ak) return t._ak;
  const d = albumDirOf(t.path);
  return (t._ak = `${t.album}::${d}${isMusicRoot(d) ? '::' + (t.albumArtist || t.artist) : ''}`.toLowerCase());
}
// The key albums had before 1.2 (album + album artist): to carry over Recently Played
const oldAlbumKeyOf = t => `${t.album}::${t.albumArtist || albumDirOf(t.path)}`.toLowerCase();
// Disc number: from the tags, or else from a disc folder
const discOf = t => t.discNo > 0 ? t.discNo : (discDirOf(t.path) || 1);
function artistOf(t) { return t.albumArtist || t.artist; }

/* Multiple artists: the file's multi-value tags are used (ARTISTS, or several ARTIST values),
   which Rust delivers in t.artists. Names are never split on commas or slashes, because some
   artists have those characters in their name. Only when the file has a single artist value is
   it split on "feat." / "ft." / "featuring" and ";", which are never part of a name. */
const FEAT_SEP = /\s*;\s*|\s+(?:feat\.?|ft\.|featuring)\s+|\s*\((?:feat\.?|ft\.|featuring)\s+([^)]*)\)/i;
function trackArtists(t) {
  const tagged = (t.artists || []).map(x => x.trim()).filter(Boolean);
  if (tagged.length > 1) return [...new Set(tagged)];
  const one = (t.artist || '').trim();
  const parts = one.split(FEAT_SEP).filter(Boolean).map(x => x.trim()).filter(Boolean);
  return parts.length ? [...new Set(parts)] : [one];
}
/* Artists = artist folders.
   Layout: music folder > Artist > Album/EP > tracks.
   Every track belongs to the artist of its folder; tags are only used to display the
   credit and to link the names that match an artist folder.
   Guests ("feat.", collaborations) never create stand-alone artists.
   The separators include "y", "e" and "con" for Spanish/Portuguese credits. */
const COMBO_SEP = /(\s*[,&+;]\s*|\s+\/\s+|\s+(?:x|×|and|y|e|with|con|feat\.?|ft\.|featuring|vs\.?)\s+)/i;
// Finds the parts of a combined name that are known artists
function comboOf(name, known) {
  const toks = name.split(COMBO_SEP);              // [part, separator, part, ...]
  const n = (toks.length + 1) / 2;
  if (n < 2) return null;
  const segs = [];
  let i = 0, found = false;
  while (i < n) {
    let m = null;
    for (let j = n - 1; j >= i && !m; j--) {       // longest match first
      if (i === 0 && j === n - 1) continue;        // the whole name doesn't count
      const text = toks.slice(2 * i, 2 * j + 1).join('');
      const k = known.get(norm(text.trim()));
      if (k) m = { j, text, artist: k };
    }
    if (m) { segs.push({ text: m.text, artist: m.artist }); found = true; i = m.j + 1; }
    else { segs.push({ text: toks[2 * i] }); i++; }
    if (i < n) segs.push({ sep: toks[2 * i - 1] });
  }
  return found ? segs : null;
}

// Artist folder: first level inside the music folder,
// only when there is another folder (the album) below it before the file.
function folderArtistOf(t) {
  const p = t.path.toLowerCase();
  for (const root of S.prefs.folders) {
    const r = root.toLowerCase().replace(/[\\/]+$/, '');
    if (!p.startsWith(r + '\\') && !p.startsWith(r + '/')) continue;
    const rel = t.path.slice(r.length + 1).split(/[\\/]/).filter(Boolean);
    // An album folder right inside the music folder (a soundtrack, a compilation): the folder
    // names it, unless all its songs agree on one artist (see buildIndex)
    if (rel.length === 2) return { name: rel[0].trim(), dir: t.path.slice(0, r.length + 1 + rel[0].length), album: true };
    return rel.length >= 3 ? { name: rel[0].trim(), dir: t.path.slice(0, r.length + 1 + rel[0].length) } : null;
  }
  return null;
}
// Loose tracks outside an artist folder: the tags are used
const fallbackOwner = t => (t.albumArtist || t._artists[0] || t.artist || 'Unknown Artist').trim();

S.artistByNorm = new Map();                         // normalized name → artist (folder)
const comboCache = new Map();
const ownerOf = n => S.artistByNorm.get(norm((n || '').trim()));
function combo(n) {
  if (!comboCache.has(n)) comboCache.set(n, ownerOf(n) ? null : comboOf(n, S.artistByNorm));
  return comboCache.get(n);
}
// Artists (folders) that a tag name points to
function linkTargets(n) {
  const o = ownerOf(n);
  if (o) return [o];
  const segs = combo(n);
  return segs ? segs.filter(x => x.artist).map(x => x.artist) : [];
}
const resolveArtist = n => { const t = linkTargets(n); return t.length ? t : [n]; };
const artistLink = (n, text = n) => S.artistMap.has(n)
  ? `<span class="lnk" data-go="artist" data-arg="${esc(n)}">${esc(text)}</span>` : esc(text);
// The name exactly as tagged, linking only the artists that exist as a folder
function artistHtml(n) {
  const o = ownerOf(n);
  if (o) return artistLink(o, n);
  const segs = combo(n);
  return segs ? segs.map(x => x.sep !== undefined ? esc(x.sep) : x.artist ? artistLink(x.artist, x.text) : esc(x.text)).join('') : esc(n);
}
const artistLinks = names => names.map(artistHtml).join(', ');
// Album subtitle: the tagged credit, linked to the artist that owns the folder
function albumArtistHtml(a) {
  const h = artistHtml(a.artist);
  return h.includes('class="lnk"') ? h : artistLink(a.owner, a.artist);
}

function buildIndex() {
  S.byPath = new Map(S.tracks.map((t, i) => [t.path, i]));
  S.albumMap = new Map();
  S.artistMap = new Map();
  S.artistByNorm = new Map();
  S.artistDir = new Map();
  S.genreMap = new Map();
  if (typeof albumLoudCache !== 'undefined') albumLoudCache.clear();
  comboCache.clear();
  sortCache.arr = null;

  // Stars found in the files' tags (MusicBee, foobar2000, Windows…), for songs not rated in Wax
  const R = S.prefs.ratings || (S.prefs.ratings = {});
  let got = 0;
  for (const t of S.tracks) if (t.rating > 0 && !(t.path in R)) { R[t.path] = t.rating; got++; }
  if (got) savePrefs();

  // 1) Owner artist of each track: its folder (or the tags for loose files)
  const VARIOUS = /^(various artists|various|va)$/i;
  const fas = S.tracks.map(t => { delete t._ak; t._artists = trackArtists(t); return folderArtistOf(t); });
  // Album folders right inside a music folder: named after the one artist all their songs share, else the folder
  const albumDirs = new Map();
  S.tracks.forEach((t, i) => {
    const fa = fas[i]; if (!fa?.album) return;
    let g = albumDirs.get(fa.dir);
    if (!g) albumDirs.set(fa.dir, g = { aa: new Set(), ar: new Set() });
    g.aa.add((t.albumArtist || '').trim()); g.ar.add(t._artists[0] || t.artist || '');
  });
  const one = set => { const v = [...set][0]; return set.size === 1 && v && !VARIOUS.test(v) ? v : null; };
  for (const g of albumDirs.values()) g.name = one(g.aa) || one(g.ar);
  S.tracks.forEach((t, i) => {
    const fa = fas[i];
    const name = (fa?.album && albumDirs.get(fa.dir).name) || fa?.name || fallbackOwner(t);
    const k = norm(name);
    if (!S.artistByNorm.has(k)) S.artistByNorm.set(k, name);
    t._owner = S.artistByNorm.get(k);
    if (fa && !S.artistDir.has(t._owner)) S.artistDir.set(t._owner, fa.dir);
  });

  // 2) Albums, artists and genres
  S.tracks.forEach((t, i) => {
    t._names = [...new Set([t._owner, ...t._artists.flatMap(linkTargets)])];
    t._s = norm(`${t.title} ${t.artist} ${t.album} ${t.albumArtist}`);   // precomputed search text
    t._disc = discOf(t);
    const key = albumKeyOf(t);
    let a = S.albumMap.get(key);
    if (!a) S.albumMap.set(key, a = { key, title: t.album, artists: new Set(), albumArtists: new Set(), albumArtist: t.albumArtist, year: 0, tracks: [], added: 0, duration: 0, owner: t._owner });
    a.tracks.push(i); a.artists.add(t.artist); a.albumArtists.add((t.albumArtist || '').trim());
    a.year = Math.max(a.year, t.year || 0); a.added = Math.max(a.added, t.added || 0); a.duration += t.duration || 0;

    let ar = S.artistMap.get(t._owner);
    if (!ar) S.artistMap.set(t._owner, ar = { name: t._owner, tracks: [], albums: new Set() });
    ar.tracks.push(i); ar.albums.add(key);

    t._g = t.genres?.length ? t.genres : (S.prefs.lfGenres && S.prefs.lfTags?.[norm(t._owner)]) || [];
    for (const g of t._g) {
      const gk = norm(g);
      let ge = S.genreMap.get(gk);
      if (!ge) S.genreMap.set(gk, ge = { key: gk, name: g, tracks: [], albums: new Set() });
      ge.tracks.push(i); ge.albums.add(key);
    }
  });
  // Folders holding several releases (e.g. a "Singles" folder with loose tracks): a generic
  // cover.jpg there doesn't belong to any one of them
  const dirAlbums = new Map();
  for (const a of S.albumMap.values()) for (const i of a.tracks) {
    const d = dirOf(S.tracks[i].path).toLowerCase();
    if (!dirAlbums.has(d)) dirAlbums.set(d, new Set());
    dirAlbums.get(d).add(norm(a.title));   // by title: inconsistent album-artist tags don't count
  }
  for (const a of S.albumMap.values()) {
    a.shared = (dirAlbums.get(dirOf(S.tracks[a.tracks[0]].path).toLowerCase())?.size || 0) > 1;
    // Songs by several artists (guests, "feat.") without an album artist: the folder's artist, never "Various Artists"
    // An album-artist tag that differs from song to song (credits) or says "Various Artists" isn't used
    const aa = a.albumArtists.size === 1 && a.albumArtist && !VARIOUS.test(a.albumArtist.trim()) ? a.albumArtist : '';
    if (!aa) a.albumArtist = '';
    a.artist = aa || (a.artists.size === 1 ? [...a.artists][0] : a.owner);
    a._s = norm(`${a.title} ${a.artist} ${a.owner}`);
    a.tracks.sort((x, y) => { const p = S.tracks[x], q = S.tracks[y]; return (p._disc - q._disc) || (p.trackNo - q.trackNo) || cmp(p.title, q.title); });
  }
  for (const ar of S.artistMap.values()) {
    ar.albums = [...ar.albums].map(k => S.albumMap.get(k)).sort((x, y) => (y.year - x.year) || cmp(x.title, y.title));
  }
  // Recently Played saved with the old album keys (album + album artist): carried over once
  if (S.prefs.albumKeys !== 2 && S.tracks.length) {
    const map = new Map(S.tracks.map(t => [oldAlbumKeyOf(t), albumKeyOf(t)]));
    S.prefs.recent = [...new Set((S.prefs.recent || []).map(k => S.albumMap.has(k) ? k : map.get(k)).filter(Boolean))];
    S.prefs.albumKeys = 2; savePrefs();
  }
  S.albums = [...S.albumMap.values()].sort((x, y) => cmp(x.title, y.title));
  S.artists = [...S.artistMap.values()].sort((x, y) => cmp(x.name, y.name));
  S.mainArtists = S.artists;
  S.genres = [...S.genreMap.values()].filter(g => g.tracks.length >= 2).sort((a, b) => b.tracks.length - a.tracks.length);
  if (typeof refreshSmart === 'function') refreshSmart();
  if (typeof enNames === 'function') { enIndex(); enNames(); }
}

/* ───────────── Covers (lazy loading) ───────────── */
// Rust generates JPEG thumbnails (300 px for grids/lists, 640 px for headers)
// so multi-MB covers are never decoded for every card.
const coverP = new Map();
// Cached images are named after the album / artist; S.imgStamp changes when one is replaced
// by hand, so the WebView doesn't keep showing the old file.
const coverName = a => `${a.albumArtist || a.artist} - ${a.title}`;
const imgUrl = p => fileUrl(p) + (S.imgStamp ? `?v=${S.imgStamp}` : '');
function albumCover(key, big = false) {
  const ck = key + (big ? '#lg' : '#sm');
  if (!coverP.has(ck)) {
    const a = S.albumMap.get(key);
    coverP.set(ck, a
      ? invoke('get_cover', { path: realPath(S.tracks[a.tracks[0]]), size: big ? 640 : 300,
          online: S.prefs.fetchCovers !== false ? { artist: a.albumArtist || a.artist, album: a.title, saveToFolder: !!S.prefs.saveCovers } : null,
          shared: a.shared ? { album: a.title } : null, name: coverName(a) })
        .then(c => c ? { url: imgUrl(c.path), path: c.path, color: c.color } : null).catch(() => null)
      : Promise.resolve(null));
  }
  return coverP.get(ck);
}
function paintCover(el, key = el.dataset.cover) {
  el.dataset.p = '1';
  el.style.backgroundImage = ''; el.classList.remove('has-img');
  const big = el.dataset.big === '1', art = el.dataset.artist;
  if (!key && !art) return;
  // Artist photos: from the folder or online; otherwise an album cover
  const p = art ? artistImage(art, big).then(c => c || (key ? albumCover(key, big) : null)) : albumCover(key, big);
  p.then(c => {
    if (c && (el.dataset.cover ?? key) === key) { el.style.backgroundImage = `url("${c.url}")`; el.classList.add('has-img'); }
  });
}
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); paintCover(e.target); } }), { rootMargin: '300px' });
function hydrate(root) {
  $$('[data-cover]:not([data-p])', root).forEach(el => io.observe(el));
  $$('[data-grid-more]', root).forEach(s => moreIO.observe(s));
  paintIcons(root);
  paintRows(true);
}
const cvHtml = (key, cls = '', ph = 40, big = false, artist = null) => `<div class="cv ${cls}" data-cover="${esc(key || '')}"${big ? ' data-big="1"' : ''}${artist ? ` data-artist="${esc(artist)}"` : ''}><span class="ph">${ic(artist ? 'person' : 'note', ph)}</span></div>`;

/* Grids that load in batches as you scroll */
const GRID_CHUNK = 60;
const grids = new Map();
function gridHtml(id, items, render) {
  const shown = Math.min(GRID_CHUNK, items.length);
  grids.set(id, { items, render, shown });
  return `<div class="grid" data-grid="${id}">${items.slice(0, shown).map(render).join('')}</div>`
    + (items.length > shown ? `<div class="grid-more" data-grid-more="${id}"></div>` : '');
}
const moreIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) growGrid(e.target); }), { root: $('#view'), rootMargin: '700px' });
function growGrid(sentinel) {
  moreIO.unobserve(sentinel);
  const id = sentinel.dataset.gridMore, g = grids.get(id), grid = $(`[data-grid="${id}"]`, $('#view'));
  if (!g || !grid) return;
  grid.insertAdjacentHTML('beforeend', g.items.slice(g.shown, g.shown + GRID_CHUNK).map(g.render).join(''));
  g.shown = Math.min(g.items.length, g.shown + GRID_CHUNK);
  $$('[data-cover]:not([data-p])', grid).forEach(el => io.observe(el));
  markPlaying();
  if (g.shown < g.items.length) moreIO.observe(sentinel); else sentinel.remove();
}

/* ───────────── Navigation ───────────── */
const view = $('#view');
const nav = { stack: [], pos: -1 };
let route = { view: 'browse' };
const lists = new Map();      // list id → visible track indices
const filters = new Map();    // container id → (q) => html

function go(r, replace = false) {
  if (replace && nav.pos >= 0) nav.stack[nav.pos] = r;
  else { nav.stack.length = nav.pos + 1; nav.stack.push(r); nav.pos++; }
  show(r);
}
function back() { if (nav.pos > 0) show(nav.stack[--nav.pos]); }
function fwd() { if (nav.pos < nav.stack.length - 1) show(nav.stack[++nav.pos]); }

function show(r, keepScroll = false) {
  if (!keepScroll && lyricsOpen() && S.prefs.lyricsBig) setLyricsPanel(false);   // the big lyrics cover the page
  route = r;
  const top = view.scrollTop;
  lists.clear(); filters.clear(); grids.clear(); vtables.clear(); sel.list = null; sel.set.clear();
  const fn = VIEWS[r.view] || VIEWS.browse;
  view.className = '';
  $('#b-queue').classList.toggle('on', r.view === 'queue');
  view.innerHTML = fn(r.arg, r);
  view.scrollTop = keepScroll ? top : 0;
  hydrate(view);
  if (r.view !== 'search') $('#search').value = '';
  markPlaying(); markSidebar();
  $('#nav-back').disabled = nav.pos <= 0;
  $('#nav-fwd').disabled = nav.pos >= nav.stack.length - 1;
}
const rerender = () => show(route, true);

function markSidebar() {
  $$('#sidebar [data-go]').forEach(a => a.classList.toggle('active', a.dataset.go === route.view && (a.dataset.arg || '') === (route.arg || '')));
  $$('#sb-playlists [data-arg]').forEach(a => a.classList.toggle('playing-ctx', P.ctxRoute?.view === 'playlist' && P.ctxRoute.arg === a.dataset.arg));
}

/* ───────────── Track lists ───────────── */
const COLS = {
  songs: { cols: '36px minmax(0,4fr) minmax(0,3fr) minmax(0,3fr) 84px 96px 52px', heads: [['', ''], ['Title', 'title'], ['Artist', 'artist'], ['Album', 'album'], ['Rating', 'rating'], [ic('cal', 14), 'added'], [ic('clock', 14), 'duration', 'r']] },
  album: { cols: '36px minmax(0,5fr) minmax(0,3fr) 84px 52px', heads: [['#', ''], ['Title', ''], ['Artist', ''], ['Rating', ''], [ic('clock', 14), '', 'r']] },
  short: { cols: '36px minmax(0,4fr) minmax(0,3fr) minmax(0,3fr) 52px', heads: [['', ''], ['Title', ''], ['Artist', ''], ['Album', ''], [ic('clock', 14), '', 'r']] },
};
const sortState = { key: 'artist', dir: 1 };
const sortCache = { sig: '', arr: null };

function sortIdx(idxs, key, dir) {
  if (!key) return idxs;
  const T = S.tracks;
  const by = {
    title: (a, b) => cmp(T[a].title, T[b].title),
    artist: (a, b) => cmp(artistOf(T[a]), artistOf(T[b])) || cmp(T[a].album, T[b].album) || (T[a].discNo - T[b].discNo) || (T[a].trackNo - T[b].trackNo),
    album: (a, b) => cmp(T[a].album, T[b].album) || (T[a].discNo - T[b].discNo) || (T[a].trackNo - T[b].trackNo),
    added: (a, b) => (T[a].added - T[b].added) || cmp(T[a].album, T[b].album) || (T[a].trackNo - T[b].trackNo),
    duration: (a, b) => T[a].duration - T[b].duration,
    rating: (a, b) => (ratingOf(T[a].path) - ratingOf(T[b].path)) || cmp(T[a].title, T[b].title),
    bpm: (a, b) => ((S.analysis[T[a].path]?.bpm || 0) - (S.analysis[T[b].path]?.bpm || 0)) || cmp(T[a].title, T[b].title),
    key: (a, b) => (camelotRank(T[a]) - camelotRank(T[b])) || cmp(T[a].title, T[b].title),
  }[key];
  return by ? idxs.slice().sort((a, b) => by(a, b) * dir) : idxs;
}
// All tracks sorted; only recomputed when the order or the library changes
function allSorted() {
  const sig = `${sortState.key}:${sortState.dir}`;
  if (!sortCache.arr || sortCache.sig !== sig) {
    sortCache.arr = sortIdx(S.tracks.map((_, i) => i), sortState.key, sortState.dir);
    sortCache.sig = sig;
  }
  return sortCache.arr;
}
// Filters a list of songs by a search, filters included (year:1990-1999, rating:>=4… see smart.js)
function filterIdx(idxs, q) {
  if (!q.trim()) return idxs;
  const pq = parseQuery(q);
  return idxs.filter(i => matchQuery(pq, S.tracks[i]));
}

/* Virtualized lists: only the visible rows (+ a margin) exist in the DOM.
   Every row is exactly ROW px tall and absolutely positioned inside .tb */
const ROW = 40, ROW_BUFFER = 10;
const vtables = new Map();   // list id → { kind, a, b }
const goAttr = (v, arg) => `data-go="${v}" data-arg="${esc(arg)}"`;

function rowHtml(id, kind, ti, pos) {
  const t = S.tracks[ti];
  if (!t) return '';
  const num = kind === 'album' ? (t.trackNo || pos + 1) : '';
  let cells = `<div class="num"><span class="n">${num}</span><span class="pi">${ic('play', 12)}</span><span class="sp">${ic('speaker', 14)}</span></div>`;
  if (kind === 'album') {
    cells += `<div class="c c-title">${esc(t.title)}${S.fav.has(t.path) ? `<span class="fav-ic">${ic('heartFill', 11)}</span>` : ''}</div><div class="c m">${artistLinks(t._artists)}</div>${starsHtml(t.path)}`;
  } else {
    cells += `<div class="c c-title">${esc(t.title)}${S.fav.has(t.path) ? `<span class="fav-ic">${ic('heartFill', 11)}</span>` : ''}</div>`
      + `<div class="c m">${artistLinks(t._artists)}</div>`
      + `<div class="c m"><span class="lnk" ${goAttr('album', albumKeyOf(t))}>${esc(t.album)}</span></div>`;
    if (kind === 'songs') cells += starsHtml(t.path) + (S.prefs.bpmCols ? bpmCells(t) : '') + `<div class="c m">${fmtDate(t.added)}</div>`;
  }
  cells += `<div class="c m r">${fmt(t.duration)}</div>`;
  const cls = (ti === P.current ? ' playing' : '') + (sel.list === id && sel.set.has(pos) ? ' sel' : '');
  return `<div class="tr${cls}" draggable="true" data-pos="${pos}" data-t="${ti}" style="top:${pos * ROW}px">${cells}</div>`;
}

// `of`: the list a double-click plays (e.g. the whole album from a disc's table), starting at `off` + the row
function trackTable(id, idxs, kind = 'songs', sortable = false, of = null, off = 0) {
  lists.set(id, idxs);
  vtables.set(id, { kind, a: -1, b: -1 });
  const C = COLS[kind];
  const heads = C.heads.map(([label, key, cls]) => {
    if (!sortable || !key) return `<span class="${cls || ''}">${label}</span>`;
    const on = sortState.key === key;
    return `<span class="${cls || ''} ${on ? 'on' : ''}" data-sort="${key}">${label}${on ? ic(sortState.dir > 0 ? 'sortUp' : 'sortDown', 10) : ''}</span>`;
  }).join('');
  return `<div class="tl" data-list="${id}"${of ? ` data-of="${of}" data-off="${off}"` : ''} style="--cols:${C.cols}"><div class="th">${heads}</div><div class="tb" style="height:${idxs.length * ROW}px"></div></div>`;
}

function paintRows(force = false) {
  const view = $('#view');
  const vh = view.clientHeight, vtop = view.getBoundingClientRect().top;
  for (const tl of view.querySelectorAll('.tl')) {
    const id = tl.dataset.list, vt = vtables.get(id), idxs = lists.get(id);
    if (!vt || !idxs) continue;
    const tb = tl.lastElementChild;
    const off = vtop - tb.getBoundingClientRect().top;
    const a = Math.max(0, Math.floor(off / ROW) - ROW_BUFFER);
    const b = Math.max(a, Math.min(idxs.length, Math.ceil((off + vh) / ROW) + ROW_BUFFER));
    if (!force && a === vt.a && b === vt.b) continue;
    vt.a = a; vt.b = b;
    let html = '';
    for (let p = a; p < b; p++) html += rowHtml(id, vt.kind, idxs[p], p);
    tb.innerHTML = html;
  }
}
let rowsRaf = 0;
const scheduleRows = () => { if (!rowsRaf) rowsRaf = requestAnimationFrame(() => { rowsRaf = 0; paintRows(); }); };

const filterBox = (target, ph = 'Filter') => `<label class="filter">${ic('search', 13)}<input data-filter="${target}" placeholder="${ph}" spellcheck="false"></label>`;
const playBtn = (list, label = 'Play') => `<button class="btn btn-green" data-play="${list}">${label}</button>`;

/* ───────────── Cards ───────────── */
function albumCard(a, sub = 'artist') {
  const s = sub === 'year' ? (a.year || '') : albumArtistHtml(a);
  return `<div class="card" ${goAttr('album', a.key)} data-card-album="${esc(a.key)}">
    ${cvHtml(a.key).replace('</div>', `<div class="ov"><button class="pbtn" data-play-album="${esc(a.key)}">${ic('play', 22)}</button></div></div>`)}
    <div class="t">${esc(a.title)}</div><div class="s">${s}</div></div>`;
}
function artistCard(ar, label, sub) {
  const key = ar.albums[0]?.key;
  return `<div class="card round" ${goAttr('artist', ar.name)}>
    ${cvHtml(key, '', 40, false, ar.name).replace(/<\/div>$/, `<div class="ov"><button class="pbtn" data-play-artist="${esc(ar.name)}">${ic('play', 22)}</button></div></div>`)}
    <div class="t">${esc(label || ar.name)}</div><div class="s">${sub || (label ? 'Artist radio' : plural(ar.tracks.length, 'song', 'songs'))}</div></div>`;
}
const secHead = (title, more) => `<div class="sec-h"><h2>${esc(title)}</h2>${more ? `<a class="more" data-go="${more}">See all</a>` : ''}</div>`;

function emptyLibrary() {
  return `<div class="empty"><div class="big-ic">${ic('folder', 88)}</div>
    <h2>Your library is empty</h2><p>Add a folder with your music to start listening.</p>
    <button class="btn btn-green" data-action="add-folder">Add folder</button></div>`;
}
const notFound = () => `<div class="empty"><h2>Not found</h2><p>The folder may no longer be in your library.</p></div>`;

/* ───────────── Views ───────────── */
const VIEWS = {
  browse() {
    view.classList.add('gradient');
    if (!S.tracks.length) return `<div class="page-h"><h1>Browse</h1></div>${emptyLibrary()}`;
    const recentAdded = [...S.albums].sort((a, b) => b.added - a.added).slice(0, 12);
    const recentPlayed = S.prefs.recent.map(k => S.albumMap.get(k)).filter(Boolean).slice(0, 6);
    const random = shuffleArr([...S.albums]).slice(0, 6);
    return `<div class="page-h"><h1>Browse</h1>
      <div class="tabs"><span class="tab on">Overview</span><span class="tab" data-go="releases">New Releases</span><span class="tab" data-go="albums">Albums</span><span class="tab" data-go="genres">Genres</span><span class="tab" data-go="artists">Artists</span><span class="tab" data-go="radio">Radio</span></div></div>
      ${recentPlayed.length ? secHead('Recently played', 'recent') + `<div class="grid">${recentPlayed.map(a => albumCard(a)).join('')}</div>` : ''}
      ${secHead('Recently added', 'albums')}<div class="grid">${recentAdded.map(a => albumCard(a)).join('')}</div>
      ${secHead('Rediscover')}<div class="grid">${random.map(a => albumCard(a)).join('')}</div>`;
  },

  radio() {
    view.classList.add('gradient');
    const top = [...S.mainArtists].sort((a, b) => b.tracks.length - a.tracks.length);
    return `<div class="page-h"><h1>Radio</h1><div class="row"><span class="sub">Pick an artist and Wax shuffles all of their songs.</span><span class="grow"></span>
      <button class="btn btn-ghost" data-action="shuffle-all">${ic('shuffle', 14)} Shuffle all</button></div></div>
      ${top.length ? gridHtml('radio', top, ar => artistCard(ar, `${ar.name} Radio`)) : emptyLibrary()}`;
  },

  recent() {
    const albums = S.prefs.recent.map(k => S.albumMap.get(k)).filter(Boolean);
    return `<div class="page-h"><h1>Recently played</h1></div>
      ${albums.length ? `<div class="grid">${albums.map(a => albumCard(a)).join('')}</div>` : `<div class="empty"><p>You haven't played anything yet.</p></div>`}`;
  },

  songs() {
    if (!S.tracks.length) return `<div class="page-h"><h1>Songs</h1></div>${emptyLibrary()}`;
    Object.assign(sortState, sortOf('songs'));
    const all = allSorted();
    filters.set('w-songs', q => trackTable('songs', filterIdx(all, q), 'songs', true));
    return `<div class="page-h"><h1>Songs</h1><div class="row">${playBtn('songs')}
      <span class="sub">${plural(S.tracks.length, 'song', 'songs')}</span><span class="grow"></span>${sortMenu('songs')}${filterBox('w-songs')}</div></div>
      <div id="w-songs">${filters.get('w-songs')('')}</div>`;
  },

  albums() {
    if (!S.tracks.length) return `<div class="page-h"><h1>Albums</h1></div>${emptyLibrary()}`;
    const list = sortedAlbums(), key = S.prefs.albumSort || 'name';
    filters.set('w-albums', q => { q = norm(q).trim(); return gridHtml('albums', q ? list.filter(a => a._s.includes(q)) : list, a => albumCard(a)); });
    const sortPick = `<select class="sel" id="alb-sort" title="Sort albums">${ALBUM_SORTS.map(([k, l]) => `<option value="${k}" ${k === key ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="ib" data-action="alb-dir" title="Reverse the order">${ic(albumSortDir() > 0 ? 'sortUp' : 'sortDown', 12)}</button>`;
    return `<div class="page-h"><h1>Albums</h1><div class="row"><span class="sub">${plural(S.albums.length, 'album', 'albums')}</span><button class="btn btn-ghost btn-sm" data-action="alb-random">${ic('shuffle', 12)} Random album</button><span class="grow"></span>${sortPick}${filterBox('w-albums')}</div></div>
      <div id="w-albums">${filters.get('w-albums')('')}</div>`;
  },

  artists() {
    if (!S.tracks.length) return `<div class="page-h"><h1>Artists</h1></div>${emptyLibrary()}`;
    const list = sortedArtists();
    filters.set('w-artists', q => { q = norm(q).trim(); return gridHtml('artists', q ? list.filter(a => norm(a.name).includes(q)) : list, a => artistCard(a)); });
    return `<div class="page-h"><h1>Artists</h1><div class="row"><span class="sub">${plural(list.length, 'artist', 'artists')}</span>
      <span class="grow"></span>${sortMenu('artists')}${filterBox('w-artists')}</div></div>
      <div id="w-artists">${filters.get('w-artists')('')}</div>`;
  },

  local() {
    const f = S.prefs.folders;
    const counts = f.map(dir => S.tracks.filter(t => t.path.toLowerCase().startsWith(dir.toLowerCase())).length);
    return `<div class="page-h"><h1>Local Files</h1><div class="row">
      <button class="btn btn-green" data-action="add-folder">Add folder</button>
      <button class="btn btn-ghost" data-action="rescan" ${f.length ? '' : 'disabled'}>${S.scanning ? '<span class="spin"></span> Scanning…' : 'Refresh library'}</button>
      <span class="grow"></span><span class="sub">${plural(S.tracks.length, 'song', 'songs')} · ${plural(S.albums.length, 'album', 'albums')}</span></div></div>
      ${f.length ? `<div class="label" style="margin-bottom:8px">Music folders</div><div class="folder-list">${f.map((d, i) => `
        <div class="folder"><span style="color:var(--mut)">${ic('folder', 20)}</span><span class="p">${esc(d)}</span>
        <span class="m">${plural(counts[i], 'song', 'songs')}</span>
        <button class="ib" title="Show in Explorer" data-action="reveal-folder" data-arg="${esc(d)}">${ic('right', 14)}</button>
        <button class="ib" title="Remove folder" data-action="remove-folder" data-arg="${esc(d)}">${ic('x', 14)}</button></div>`).join('')}</div>`
        : `<div class="empty"><div class="big-ic">${ic('folder', 88)}</div><h2>No folders</h2><p>Add the folders where you keep your music (MP3, FLAC, OGG, OPUS, M4A, WAV).</p></div>`}`;
  },

  album(key) {
    const a = S.albumMap.get(key); if (!a) return notFound();
    const byDisc = new Map();
    for (const i of a.tracks) { const d = S.tracks[i]._disc; if (!byDisc.has(d)) byDisc.set(d, []); byDisc.get(d).push(i); }
    const discs = byDisc.size;
    lists.set('album', a.tracks);
    let off = 0;
    // Several discs: one row of column names on top, then each disc with its own header
    const tracks = discs < 2 ? trackTable('album', a.tracks, 'album') : `<div class="tl disc-cols" style="--cols:${COLS.album.cols}"><div class="th">${COLS.album.heads.map(([l, , c]) => `<span class="${c || ''}">${l}</span>`).join('')}</div></div>` + [...byDisc].map(([d, idxs]) => {
      const closed = DISCS_CLOSED.has(`${a.key}#${d}`);
      const html = `<div class="disc${closed ? ' closed' : ''}" data-disc="${d}">
        <div class="disc-h" title="${closed ? 'Show' : 'Hide'} this disc"><span class="car">${ic('down', 12)}</span>${ic('disc', 16)}<span class="t">Disc ${d}</span>
        <span class="s">${plural(idxs.length, 'song', 'songs')} · ${fmtLong(idxs.reduce((s, i) => s + (S.tracks[i].duration || 0), 0))}</span></div>
        ${trackTable(`album-d${d}`, idxs, 'album', false, 'album', off)}</div>`;
      off += idxs.length;
      return html;
    }).join('');
    return `<div class="page-bg"><div>${cvHtml(a.key)}</div></div><div class="hero">${cvHtml(a.key, 'art', 80, true)}
      <div class="info"><div class="label">Album</div><h1>${esc(a.title)}</h1>
      <div class="by">By ${albumArtistHtml(a)}</div>
      <div class="meta">${[a.year || '', plural(a.tracks.length, 'song', 'songs') + ', ' + fmtLong(a.duration), discs > 1 ? `${discs} discs` : ''].filter(Boolean).join(' • ')}</div>
      <div class="btns">${playBtn('album')}<button class="btn-circle" data-menu-album="${esc(a.key)}" title="More">${ic('dots', 16)}</button></div></div></div>
      <div id="album-about"></div>
      ${tracks}${(setTimeout(() => albumAbout(a)), '')}`;
  },

  artist(name, r = {}) {
    const ar = S.artistMap.get(name) || S.artistMap.get(ownerOf(name)) || S.artistMap.get(resolveArtist(name)[0]); if (!ar) return notFound();
    name = ar.name;
    const tab = r.tab || 'overview';
    const plays = S.prefs.plays;
    const popular = [...ar.tracks].sort((x, y) => ((plays[S.tracks[y].path] || 0) - (plays[S.tracks[x].path] || 0))).slice(0, 10);
    setTimeout(() => artistExtras(ar, tab, popular));
    lists.set('artist-all', ar.albums.flatMap(a => a.tracks.filter(i => S.tracks[i]._owner === name)));
    const genres = [...new Set(ar.tracks.flatMap(i => S.tracks[i]._g))].slice(0, 4);
    return `<div class="artist-hero"><div class="hero-bg">${cvHtml(ar.albums[0]?.key, '', 40, true, ar.name)}</div>
      <div style="position:relative">${cvHtml(ar.albums[0]?.key, 'avatar-xl', 60, true, ar.name)}<div class="label">Artist</div><h1>${esc(ar.name)}</h1>
      <div class="meta">${plural(ar.albums.length, 'album', 'albums')} • ${plural(ar.tracks.length, 'song', 'songs')}${genres.length ? ' • ' + genres.map(g => `<span class="lnk" data-go="genre" data-arg="${esc(norm(g))}">${esc(g)}</span>`).join(', ') : ''}</div>
      <div class="btns">${playBtn('artist-all')}<button class="btn btn-ghost" data-play-artist="${esc(ar.name)}">${ic('shuffle', 14)} Radio</button></div>
      ${artistTabs(tab)}</div></div>
      ${tab === 'related' ? `<div id="artist-related"><div class="ly-status"><span class="spin"></span></div></div>`
        : tab === 'about' ? `<div id="artist-about"><div class="ly-status"><span class="spin"></span></div></div>`
        : `<div id="artist-pop">${popularHtml(popular, '')}</div>
      ${secHead('Albums')}<div class="grid">${ar.albums.map(a => albumCard(a, 'year')).join('')}</div>`}`;
  },

  playlist(id) {
    const pl = S.prefs.playlists.find(p => p.id === id); if (!pl) return notFound();
    if (pl.smart) refreshSmart(id);
    const idxs = pl.tracks.map(p => S.byPath.get(p)).filter(i => i !== undefined);
    const keys = [...new Set(idxs.map(i => albumKeyOf(S.tracks[i])))].slice(0, 4);
    const art = pl.image
      ? `<div class="cv art has-img pl-img" data-action="pl-edit" data-arg="${esc(pl.id)}" style="background-image:url('${imgUrl(pl.image)}')"></div>`
      : keys.length >= 4
        ? `<div class="art mosaic" data-action="pl-edit" data-arg="${esc(pl.id)}">${keys.map(k => cvHtml(k, '', 24)).join('')}</div>`
        : cvHtml(keys[0], 'art', 80, true).replace('class="cv art"', `class="cv art" data-action="pl-edit" data-arg="${esc(pl.id)}"`);
    const dur = idxs.reduce((s, i) => s + S.tracks[i].duration, 0);
    const shown = sortedPlaylist(id, idxs);
    filters.set('w-pl', q => trackTable('playlist', filterIdx(shown, q), 'songs'));
    return `<div class="page-bg"><div>${pl.image ? `<div class="cv" style="background-image:url('${imgUrl(pl.image)}')"></div>` : cvHtml(keys[0])}</div></div><div class="hero">${art}
      <div class="info"><div class="label">${pl.smart ? 'Smart playlist' : 'Playlist'}</div><h1>${esc(pl.name)}</h1>
      ${pl.description ? `<div class="pl-desc">${esc(pl.description)}</div>` : ''}
      ${pl.smart ? `<div class="pl-rule" data-action="smart-edit" data-arg="${esc(pl.id)}" title="Edit the rule">${ic('search', 12)} ${esc(pl.smart.q)}</div>` : ''}
      <div class="by">Created by <span class="lnk" style="cursor:default">You</span></div>
      <div class="meta">${plural(idxs.length, 'song', 'songs')}${idxs.length ? ', ' + fmtLong(dur) : ''}</div>
      <div class="btns">${playBtn('playlist')}<button class="btn-circle" data-menu-playlist="${esc(pl.id)}" title="More">${ic('dots', 16)}</button>
      <span class="grow"></span></div></div></div>
      ${idxs.length ? `<div class="row" style="display:flex;justify-content:flex-end;align-items:center;gap:8px;margin:4px 0 10px">${sortMenu(`pl:${id}`)}${filterBox('w-pl')}</div><div id="w-pl">${filters.get('w-pl')('')}</div>`
        : pl.smart ? `<div class="empty"><h2>No songs match for now</h2><p>The playlist fills itself as songs match its rule.</p></div>`
        : `<div class="empty"><h2>It's a bit empty here</h2><p>Drag songs onto this playlist in the sidebar, or right-click → "Add to playlist".</p></div>`}`;
  },

  search(q) {
    if (!norm(q).trim()) return `<div class="page-h"><h1>Search</h1></div>`;
    // With filters (year:… genre:…) every song that matches is listed, and it can be kept as a smart playlist
    const pq = parseQuery(q), nq = pq.filtered ? '' : norm(q).trim();
    const all = filterIdx(S.tracks.map((_, i) => i), q), songs = pq.filtered ? all : all.slice(0, 50);
    const artists = nq ? S.artists.filter(a => norm(a.name).includes(nq)).slice(0, 6) : [];
    const albums = nq ? S.albums.filter(a => norm(a.title + ' ' + a.artist).includes(nq)).slice(0, 12) : [];
    if (!pq.filtered) setTimeout(() => lyricSearch(q));
    if (!songs.length && !artists.length && !albums.length)
      return `<div class="empty"><h2>No results found for "${esc(q)}"</h2><p>Check the spelling or try different keywords.</p>
        <details class="sp-help"><summary>Search with filters</summary>${searchHelpHtml()}</details></div><div id="lyr-hits"></div>`;
    lists.set('search', songs);
    return `<div class="page-h"><div class="label">Search results for</div><h1>"${esc(q)}"</h1>
      ${pq.filtered ? `<div class="btns">${playBtn('search')}<button class="btn btn-ghost" data-action="smart-from-search">${ic('playlist', 14)} Save as smart playlist</button><span class="sub">${plural(songs.length, 'song', 'songs')}, ${fmtLong(songs.reduce((s, i) => s + (S.tracks[i].duration || 0), 0))}</span></div>` : ''}</div><div id="lyr-hits"></div>
      ${songs.length ? secHead('Songs') + trackTable('search', songs, pq.filtered ? 'songs' : 'short') : ''}
      ${artists.length ? secHead('Artists') + `<div class="grid">${artists.map(a => artistCard(a)).join('')}</div>` : ''}
      ${albums.length ? secHead('Albums') + `<div class="grid">${albums.map(a => albumCard(a)).join('')}</div>` : ''}`;
  },

  queue() {
    const cur = P.current >= 0 ? [P.current] : [];
    const rest = P.order.slice(P.pos + 1).map(o => P.ctx[o]);
    return `<div class="page-h"><h1>Play Queue</h1></div>
      ${secHead('Now playing')}${cur.length ? trackTable('q-now', cur, 'short') : Party.sharedNow != null ? partySharedNowHtml() : '<p class="sub" style="color:var(--mut)">Nothing for now.</p>'}
      ${P.upNext.length ? `<div class="sec-h"><h2>Next in queue</h2><a class="more" data-action="clear-queue">Clear</a></div>${trackTable('q-next', P.upNext, 'short')}` : ''}
      ${Party.sharedQ.length ? partySharedQueueHtml() : ''}
      ${rest.length ? secHead('Next up') + trackTable('q-ctx', rest, 'short') : ''}`;
  },
};

/* ───────────── Player ───────────── */
const audio = new WaxAudio();
const Sleep = { at: 0, endOfTrack: false, tick: 0 };   // sleep timer (see extras.js)
const P = { ctx: [], order: [], pos: -1, upNext: [], current: -1, ctxRoute: null, autoDJ: false };
// Listen Together (party.js): hosting a session, or listening to someone else's
// shared: songs guests sent (id → { song, path }), sharedQ: their turn in the queue, sharedNow: the one playing
const Party = { host: null, guest: null, shared: new Map(), sharedQ: [], sharedNow: null };

function buildOrder(start) {
  const n = P.ctx.length;
  if (S.prefs.shuffle) {
    const rest = shuffleArr([...Array(n).keys()].filter(i => i !== start));
    P.order = start >= 0 ? [start, ...rest] : rest; P.pos = 0;
  } else { P.order = [...Array(n).keys()]; P.pos = Math.max(0, start); }
}

function playList(idxs, start = 0, ctxRoute = route) {
  if (!idxs?.length) return;
  if (Party.guest) { partyAskLeave(() => playList(idxs, start, ctxRoute), start >= 0 ? idxs[start] : -1); return; }
  P.ctx = idxs.slice(); P.ctxRoute = { ...ctxRoute }; P.autoDJ = false;
  if (start < 0) start = S.prefs.shuffle ? Math.floor(Math.random() * idxs.length) : 0;
  buildOrder(start);
  playTrack(P.ctx[P.order[P.pos]]);
  markSidebar();
}

/* Picks the next track and advances the state. Returns { i, stop }.
   stop = true: the first track is loaded but not played (end of the list). */
function takeNext(auto) {
  if (auto && S.prefs.repeat === 'one' && P.current >= 0) return { i: P.current, stop: false };
  if (P.upNext.length) return { i: P.upNext.shift(), stop: false };
  if (Party.sharedQ.length) return { i: Party.sharedQ.shift(), stop: false };   // a song a guest sent ({ shared: id })
  if (!P.order.length) return { i: -1, stop: true };
  let np = P.pos + 1;
  if (np >= P.order.length && auto && S.prefs.repeat === 'off' && (S.prefs.autoDJ || P.autoDJ)) extendAutoDJ();
  if (np >= P.order.length) {
    if (S.prefs.shuffle) buildOrder(-1);
    np = 0;
    if (S.prefs.repeat === 'off' && auto) { P.pos = 0; return { i: P.ctx[P.order[0]], stop: true }; }
  }
  P.pos = np;
  return { i: P.ctx[P.order[np]], stop: false };
}
// Same thing without changing the state (used to preload the engine)
function peekNext() {
  const snap = { pos: P.pos, order: P.order, upNext: P.upNext.slice(), sq: Party.sharedQ.slice() };
  const r = takeNext(true);
  P.pos = snap.pos; P.order = snap.order; P.upNext = snap.upNext; Party.sharedQ = snap.sq;
  return r;
}

/* Volume normalization: ReplayGain from the tags or, if missing, Wax's own analysis
   (EBU R128, −18 LUFS target like ReplayGain 2.0). */
S.loud = {};
const albumLoudCache = new Map();
function albumLufs(key) {
  if (albumLoudCache.has(key)) return albumLoudCache.get(key);
  const a = S.albumMap.get(key);
  let e = 0, d = 0, peak = 0;
  for (const i of a?.tracks || []) {
    const l = S.loud[S.tracks[i].path]; if (!l) continue;
    const dur = S.tracks[i].duration || 1;
    e += dur * Math.pow(10, l.lufs / 10); d += dur; peak = Math.max(peak, l.peak);
  }
  const r = d ? { lufs: 10 * Math.log10(e / d), peak } : null;
  albumLoudCache.set(key, r);
  return r;
}
function gainFor(t) {
  const mode = S.prefs.normalize || 'off';
  if (!t || mode === 'off') return 0;
  let g = null, peak = 0;
  const rg = t.rg;
  if (rg) {
    if (mode === 'album' && rg.album != null) { g = rg.album; peak = rg.albumPeak || 0; }
    else if (rg.track != null) { g = rg.track; peak = rg.trackPeak || 0; }
  }
  if (g == null) {
    const l = mode === 'album' ? (albumLufs(albumKeyOf(t)) || S.loud[t.path]) : S.loud[t.path];
    if (l) { g = -18 - l.lufs; peak = l.peak; }
  }
  if (g == null) return 0;
  g += S.prefs.preamp || 0;
  if (S.prefs.preventClip !== false && peak > 0) g = Math.min(g, -20 * Math.log10(peak));
  return Math.max(-24, Math.min(12, g));
}
// Crossfade: not applied between consecutive tracks of the same album (live and concept albums)
function crossfadeFor(a, b) {
  const secs = +S.prefs.crossfade || 0;
  if (!secs || a < 0 || b < 0) return 0;
  const x = S.tracks[a], y = S.tracks[b];
  if (S.prefs.xfadeSameAlbum !== true && albumKeyOf(x) === albumKeyOf(y) && (y.trackNo === x.trackNo + 1 || y.discNo !== x.discNo)) return 0;
  return Math.min(secs, (x.duration || 0) / 3) * 1000;
}
let nextTimer = 0;
function syncNext() {
  clearTimeout(nextTimer);
  nextTimer = setTimeout(() => {
    if (P.current < 0) return;
    const r = peekNext();
    const t = !r.stop && r.i >= 0 && !Sleep.endOfTrack ? S.tracks[r.i] : null;
    audio.setNext(t, { gainDb: gainFor(t), crossfadeMs: t ? crossfadeFor(P.current, r.i) : 0 });
  }, 150);
  if (Party.host) partyHostSync();
}

function playTrack(i, autoplay = true, opts = {}) {
  if (i && typeof i === 'object') { partyPlayShared(i, autoplay); return; }
  const t = S.tracks[i]; if (!t) return;
  Party.sharedNow = null;
  finishListen();
  rememberPosition();
  P.current = i;
  applySpeedFor(t);
  // Long files (audiobooks, podcasts, mixes) start where they were left
  const resume = opts.startAt || opts.engineLoaded ? 0 : resumePoint(t);
  if (resume) toast(`Picking up at ${fmt(resume)}`);
  if (!opts.engineLoaded) audio.load(t, { autoplay, startAt: opts.startAt || resume, gainDb: gainFor(t) });
  if (autoplay) {
    S.prefs.plays[t.path] = (S.prefs.plays[t.path] || 0) + 1;
    const k = albumKeyOf(t);
    S.prefs.recent = [k, ...S.prefs.recent.filter(x => x !== k)].slice(0, 24);
    startListen(i);
  }
  S.prefs.last = t.path;
  savePrefs();
  if (Object.keys(S.prefs.pendingEmbeds || {}).length) flushPendingEmbeds();
  if (Object.keys(S.prefs.pendingRatings || {}).length) flushPendingRatings();
  updateNowPlaying();
  markPlaying();
  syncNext();
  if (autoplay) announceTrack(t);
  discordSync();
}

function next(auto = false) {
  if (Party.guest) return;
  const r = takeNext(auto);
  if (r.i < 0) return;
  const sleeping = auto && Sleep.endOfTrack;
  if (sleeping) sleepDone();
  playTrack(r.i, !r.stop && !sleeping);
  refreshQueueView();
}
function prev() {
  if (Party.guest) return;
  if (audio.currentTime > 3 || P.pos <= 0) { audio.currentTime = 0; return; }
  P.pos--; playTrack(P.ctx[P.order[P.pos]]); refreshQueueView();
}
function togglePlay() {
  if (Party.guest) { partyToggleListen(); return; }
  if (P.current < 0 && Party.sharedNow == null) {
    if (S.tracks.length) playList(lists.get([...lists.keys()][0]) || S.tracks.map((_, i) => i), -1);
    return;
  }
  audio.paused ? audio.play() : audio.pause();
}
function refreshQueueView() { if (route.view === 'queue') rerender(); }

/* The session: what was playing, where it was started from, the queue and the position.
   It comes back on the next start, paused. Long lists (a whole library) aren't kept. */
const SESSION_MAX = 1500;
function sessionSnapshot() {
  if (P.current < 0 || !S.tracks[P.current] || Party.guest) return S.prefs.session || null;
  const path = i => S.tracks[i]?.path;
  const keep = P.ctx.length <= SESSION_MAX;
  return {
    path: path(P.current), time: Math.floor(audio.currentTime || 0),
    ctx: keep ? P.ctx.map(path) : null, order: keep ? P.order : null, pos: P.pos,
    upNext: P.upNext.filter(i => typeof i === 'number').map(path).filter(Boolean).slice(0, SESSION_MAX),
    route: P.ctxRoute, autoDJ: !!P.autoDJ,
  };
}
let sessionTick = 0;
audio.addEventListener('pause', () => { if (P.current >= 0) { S.prefs.session = sessionSnapshot(); savePrefs(); } });
audio.addEventListener('timeupdate', () => {
  if (Date.now() - sessionTick < 30000 || P.current < 0) return;
  sessionTick = Date.now(); S.prefs.session = sessionSnapshot(); savePrefs();
});
function restoreSession() {
  const ss = S.prefs.session;
  const at = p => S.byPath.get(p);
  const cur = ss?.path != null ? at(ss.path) : (S.prefs.last ? at(S.prefs.last) : undefined);
  if (cur === undefined) return false;
  const ctx = ss?.ctx?.map(at);
  if (ctx && ctx.every(i => i !== undefined) && ctx.includes(cur) && ss.order?.length === ctx.length) {
    P.ctx = ctx; P.order = ss.order.slice(); P.pos = Math.min(Math.max(0, ss.pos), P.order.length - 1);
    if (P.ctx[P.order[P.pos]] !== cur) P.pos = Math.max(0, P.order.indexOf(P.ctx.indexOf(cur)));
    P.ctxRoute = ss.route || null; P.autoDJ = !!ss.autoDJ;
  } else {
    // The list changed (songs moved or removed) or was too long: the song's album
    const a = S.albumMap.get(albumKeyOf(S.tracks[cur]));
    P.ctx = a.tracks.slice(); P.ctxRoute = { view: 'album', arg: a.key };
    buildOrder(P.ctx.indexOf(cur));
  }
  P.upNext = (ss?.upNext || []).map(at).filter(i => i !== undefined);
  const t = S.tracks[cur];
  const time = ss?.path === t.path && ss.time > 2 && ss.time < (t.duration || 0) - 5 ? ss.time : 0;
  playTrack(cur, false, { startAt: time });
  if (time) { tCur.textContent = fmt(time); }
  return true;
}

// The engine moved on to the preloaded track by itself: update the state without reloading audio
audio.addEventListener('advanced', e => {
  const r = takeNext(true);
  let i = r.i;
  if (S.tracks[i]?.path !== e.detail.path) i = S.byPath.get(e.detail.path) ?? i;
  playTrack(i, true, { engineLoaded: true });
  refreshQueueView();
});

function playAlbum(key, start = 0) { const a = S.albumMap.get(key); if (a) playList(a.tracks, start, { view: 'album', arg: key }); }
function playArtistRadio(name) {
  const ar = S.artistMap.get(name) || S.artistMap.get(ownerOf(name)) || S.artistMap.get(resolveArtist(name)[0]); if (!ar) return;
  const was = S.prefs.shuffle; S.prefs.shuffle = true;
  const liked = ar.tracks.filter(i => !isDisliked(i));
  playList(liked.length ? liked : ar.tracks, -1, { view: 'artist', arg: ar.name });
  S.prefs.shuffle = was; syncModeButtons();
}

/* Auto DJ: when the list ends, keeps playing similar music */
function extendAutoDJ() {
  const seed = S.tracks[P.current]; if (!seed) return false;
  const mode = S.prefs.autoDJMode || 'mix';
  const recent = new Set(P.ctx.slice(-150));
  const sg = new Set(seed._g.map(norm));
  const cand = [];
  S.tracks.forEach((t, i) => {
    if (recent.has(i) || isDisliked(i)) return;
    const sameArtist = t._owner === seed._owner;
    const genre = t._g.some(g => sg.has(norm(g)));
    const era = seed.year && t.year && Math.abs(t.year - seed.year) <= 4;
    if (mode === 'artist' && !sameArtist) return;
    if (mode === 'genre' && !genre && !sameArtist) return;
    if (mode === 'era' && !era) return;
    const score = (sameArtist ? 3 : 0) + (genre ? 2.5 : 0) + (era ? 1 : 0) + (S.prefs.favorites?.includes(t.path) ? 1 : 0) + Math.random() * 2.5;
    cand.push([score, i]);
  });
  if (!cand.length) return false;
  cand.sort((a, b) => b[0] - a[0]);
  // No more than 3 tracks by the same artist per batch
  const picked = [], perArtist = new Map();
  for (const [, i] of cand) {
    const o = S.tracks[i]._owner, n = perArtist.get(o) || 0;
    if (mode !== 'artist' && n >= 3) continue;
    perArtist.set(o, n + 1); picked.push(i);
    if (picked.length >= 25) break;
  }
  const base = P.ctx.length;
  P.ctx.push(...shuffleArr(picked));
  P.order.push(...picked.map((_, k) => base + k));
  if (!P.autoDJ) { P.autoDJ = true; toast('Auto DJ: keeps playing similar music'); }
  return true;
}

/* Listening history and Last.fm / ListenBrainz scrobbling */
const LS = { idx: -1, start: 0, played: 0, last: 0 };
function startListen(i) { LS.idx = i; LS.start = Math.floor(Date.now() / 1000); LS.played = 0; LS.last = 0; scrobbleNow(S.tracks[i]); }
function finishListen() {
  const t = S.tracks[LS.idx];
  if (t && LS.played >= 30 && (LS.played >= (t.duration || 0) * 0.5 || LS.played >= 240)) {
    invoke('append_history', { listen: { p: t.path, t: LS.start, s: Math.round(LS.played) } }).catch(() => {});
    Stats.dirty = true;
    scrobbleDone(t, LS.start);
  }
  LS.idx = -1;
}
addEventListener('beforeunload', finishListen);
function scrobbleCreds() {
  const p = S.prefs;
  return { lbToken: p.lbToken || '', lastfmKey: p.lastfmKey || '', lastfmSecret: p.lastfmSecret || '', lastfmSession: p.lastfmSession || '' };
}
const scrobbleOn = () => !!(S.prefs.lbToken || S.prefs.lastfmSession);
function scrobbleTrack(t, ts) {
  return { artist: t.artist, title: t.title, album: t.album, albumArtist: t.albumArtist || '', duration: Math.round(t.duration || 0), timestamp: ts };
}
function scrobbleNow(t) { if (t && scrobbleOn()) invoke('scrobble', { creds: scrobbleCreds(), track: scrobbleTrack(t, 0), nowPlaying: true }).catch(() => {}); }
function scrobbleDone(t, ts) { if (scrobbleOn()) invoke('scrobble', { creds: scrobbleCreds(), track: scrobbleTrack(t, ts), nowPlaying: false }).catch(() => {}); }

/* Track-change notification, Windows media controls, tray, mini player */
function announceTrack(t) {
  const key = albumKeyOf(t);
  albumCover(key).then(c => {
    invoke('media_update', { title: t.title, artist: t.artist, album: t.album, cover: c?.path || null, durationMs: Math.round((t.duration || 0) * 1000), playing: !audio.paused, posMs: 0, meta: true }).catch(() => {});
    if (S.prefs.notify !== false && (document.hidden || !document.hasFocus())) {
      invoke('osd_show', { payload: { title: shownName(t.title), artist: t.artist, album: shownName(t.album), cover: c?.url || null, accent: accent() } }).catch(() => {});
    }
    miniState();
  });
  invoke('tray_tooltip', { text: `${t.title} — ${t.artist}` }).catch(() => {});
}
function miniState() {
  const t = S.tracks[P.current];
  if (!t) return;
  albumCover(albumKeyOf(t)).then(c => TAURI.event.emit('np-state', {
    title: t.title, artist: t.artist, cover: c?.url || null, playing: !audio.paused,
    pos: audio.currentTime || 0, dur: audio.duration || t.duration || 0,
    fav: isFav(t.path), shuffle: S.prefs.shuffle, repeat: S.prefs.repeat, accent: accent(), vol: S.prefs.muted ? 0 : S.prefs.volume,
  }));
}

// Accent color (Settings → Appearance) for the mini player too
const accent = () => S.prefs.accent || '#1db954';
const npTitle = $('#np-title'), npArtist = $('#np-artist'), npCover = $('#np-cover'), sbCover = $('#sb-cover-img');
function updateNowPlaying() {
  if (P.current < 0 && (Party.guest || Party.sharedNow != null) && partyNowPlaying()) return;
  const t = S.tracks[P.current];
  document.body.classList.toggle('empty-np', !t);
  if (!t) { npTitle.textContent = npArtist.innerHTML = ''; paintSignal(); return; }
  const key = albumKeyOf(t);
  npTitle.textContent = t.title; npTitle.dataset.go = 'album'; npTitle.dataset.arg = key;
  paintSignal(); analyzeCurrent();
  npArtist.innerHTML = artistLinks(t._artists);
  npCover.dataset.cover = sbCover.dataset.cover = key;
  paintCover(npCover); paintCover(sbCover);
  syncFavButton();
  document.title = `${shownName(t.title)} · ${t.artist}`;
  if (lyricsOpen() && L.path !== t.path) refreshLyricsPanel();
  npFullSync();
}

function markPlaying() {
  $$('.tr', view).forEach(r => r.classList.toggle('playing', +r.dataset.t === P.current));
  const ck = P.current >= 0 ? albumKeyOf(S.tracks[P.current]) : null;
  $$('[data-card-album]', view).forEach(c => {
    const on = c.dataset.cardAlbum === ck && !audio.paused;
    c.classList.toggle('is-playing', on);
    const b = $('.pbtn', c); if (b) b.innerHTML = ic(on ? 'pause' : 'play', 22);
  });
}

const bPlay = $('#b-play');
function syncPlayButton() {
  const paused = audio.paused;
  setIcon(bPlay, paused ? 'play' : 'pause');
  bPlay.classList.toggle('paused', paused);
  bPlay.title = paused ? 'Play' : 'Pause';
  markPlaying();
  const t = S.tracks[P.current];
  if (t) invoke('media_update', { title: t.title, artist: t.artist, album: t.album, cover: null, durationMs: Math.round((t.duration || 0) * 1000), playing: !paused, posMs: Math.round((audio.currentTime || 0) * 1000), meta: false }).catch(() => {});
  invoke('taskbar_playing', { playing: !paused }).catch(() => {});
  miniState();
  discordSync();
  if (Party.host) partyHostSync();
}
audio.addEventListener('play', syncPlayButton);
audio.addEventListener('pause', syncPlayButton);
audio.addEventListener('ended', () => next(true));
let errorStreak = 0;
audio.addEventListener('playing', () => { errorStreak = 0; });
audio.addEventListener('error', () => {
  if (P.current < 0) { if (Party.sharedNow != null && ++errorStreak < 5) setTimeout(() => next(true), 800); return; }
  toast(`Couldn't play "${S.tracks[P.current]?.title}"`);
  if (++errorStreak < 5) setTimeout(() => next(true), 800);   // don't skip forever if everything fails
});

/* Sliders (progress and volume) */
function makeSlider(el, { onInput, onCommit }) {
  const ratio = e => { const r = $('.rail', el).getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
  const set = v => el.style.setProperty('--v', v);
  el.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    el.classList.add('drag');
    const move = ev => { const v = ratio(ev); set(v); onInput?.(v); };
    const up = ev => { el.classList.remove('drag'); removeEventListener('mousemove', move); removeEventListener('mouseup', up); onCommit?.(ratio(ev)); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
    move(e);
  });
  el.addEventListener('wheel', e => { e.preventDefault(); onWheel?.(e); }, { passive: false });
  let onWheel = null;
  return { set, dragging: () => el.classList.contains('drag'), wheel: fn => (onWheel = fn) };
}

const tCur = $('#t-cur'), tDur = $('#t-dur');
const seek = makeSlider($('#seek'), {
  onInput: v => { if (!Party.guest) tCur.textContent = fmt(v * (audio.duration || 0)); },
  onCommit: v => { if (audio.duration && !Party.guest) audio.currentTime = v * audio.duration; },
});
let lastMini = 0;
audio.addEventListener('timeupdate', () => {
  const pos = audio.currentTime || 0;
  if (!audio.paused) { const d = pos - LS.last; if (d > 0 && d < 2) LS.played += d; }
  LS.last = pos;
  if (Date.now() - lastMini > 1000) { lastMini = Date.now(); miniState(); }
  if (seek.dragging()) return;
  const d = audio.duration || S.tracks[P.current]?.duration || 0;
  seek.set(d ? pos / d : 0);
  tCur.textContent = fmt(pos);
  tDur.textContent = fmt(d);
});
audio.addEventListener('seeked', () => { LS.last = audio.currentTime || 0; if (Party.host) partyHostSync(); });
audio.addEventListener('loadedmetadata', () => { tDur.textContent = fmt(audio.duration); });

const bMute = $('#b-mute');
const vol = makeSlider($('#vol'), { onInput: v => setVolume(v), onCommit: v => setVolume(v) });
vol.wheel(e => setVolume(S.prefs.volume + (e.deltaY < 0 ? .05 : -.05)));
function setVolume(v, muted = false) {
  v = Math.min(1, Math.max(0, v));
  S.prefs.volume = v; S.prefs.muted = muted;
  audio.setVolume(muted ? 0 : v * v);      // a curve that sounds more natural
  vol.set(muted ? 0 : v);
  setIcon(bMute, muted || v === 0 ? 'mute' : v < .5 ? 'vol1' : 'vol');
  savePrefs();
  // The full screen's and the mini player's volume controls follow
  if (typeof nfVolSync === 'function') nfVolSync();
  clearTimeout(setVolume.t); setVolume.t = setTimeout(miniState, 60);
}
bMute.onclick = () => setVolume(S.prefs.volume || .5, !S.prefs.muted);

function syncModeButtons() {
  $('#b-shuffle').classList.toggle('on', S.prefs.shuffle);
  const r = $('#b-repeat');
  r.classList.toggle('on', S.prefs.repeat !== 'off');
  r.title = { off: 'Repeat', all: 'Repeat one', one: "Don't repeat" }[S.prefs.repeat];
  r.innerHTML = ic('repeat') + (S.prefs.repeat === 'one' ? '<span class="badge">1</span>' : '');
}
function toggleShuffle() {
  S.prefs.shuffle = !S.prefs.shuffle;
  if (P.ctx.length) { const cur = P.order[P.pos]; buildOrder(cur); }
  syncModeButtons(); savePrefs(); refreshQueueView(); syncNext(); miniState();
}
function cycleRepeat() {
  S.prefs.repeat = { off: 'all', all: 'one', one: 'off' }[S.prefs.repeat];
  syncModeButtons(); savePrefs(); syncNext(); miniState();
}
$('#b-shuffle').onclick = toggleShuffle;
$('#b-repeat').onclick = cycleRepeat;
bPlay.onclick = togglePlay;
$('#b-next').onclick = () => next();
$('#b-prev').onclick = prev;
$('#b-queue').onclick = () => route.view === 'queue' ? back() : go({ view: 'queue' });
$('#b-eq').onclick = () => route.view === 'eq' ? back() : go({ view: 'eq' });
$('#b-fav').onclick = () => { const t = S.tracks[P.current]; if (t) toggleFav([P.current]); };
$('#b-mini').onclick = () => invoke('toggle_mini', { show: true });

/* Media keys, the Windows media panel, tray, taskbar buttons,
   global shortcuts and the mini player all arrive as 'media-key' */
function mediaKey(k) {
  switch (k) {
    case 'toggle': togglePlay(); break;
    case 'play': if (audio.paused) togglePlay(); break;
    case 'pause': if (!audio.paused) audio.pause(); break;
    case 'next': next(); break;
    case 'prev': prev(); break;
    case 'volup': setVolume(S.prefs.volume + .05); break;
    case 'voldown': setVolume(S.prefs.volume - .05); break;
    case 'mute': setVolume(S.prefs.volume || .5, !S.prefs.muted); break;
    case 'like': if (P.current >= 0) toggleFav([P.current]); break;
    case 'shuffle': toggleShuffle(); break;
    case 'repeat': cycleRepeat(); break;
    case 'mini': invoke('toggle_mini', { show: true }); break;
    case 'restore': invoke('toggle_mini', { show: false }); break;
    case 'show': invoke('show_main_window'); break;
  }
}
TAURI.event.listen('media-key', e => mediaKey(e.payload));
TAURI.event.listen('mini-cmd', e => {
  if (e.payload?.seek != null) { const d = audio.duration || 0; if (d) audio.currentTime = e.payload.seek * d; }
  else if (e.payload?.vol != null) setVolume(e.payload.vol);
  else if (e.payload === 'ready') miniState();
  else mediaKey(e.payload);
});
TAURI.event.listen('media-seek', e => { audio.currentTime = e.payload / 1000; });

function setBigCover(on) { S.prefs.bigCover = on; document.body.classList.toggle('big-cover', on); savePrefs(); }
$('#cover-expand').onclick = e => { e.stopPropagation(); setBigCover(true); };
$('#cover-shrink').onclick = () => setBigCover(false);

/* ───────────── Row selection ───────────── */
const sel = { list: null, set: new Set(), anchor: -1 };
function selectRow(tr, e) {
  const list = tr.closest('.tl').dataset.list, pos = +tr.dataset.pos;
  if (sel.list !== list) { sel.list = list; sel.set.clear(); sel.anchor = -1; }
  if (e.shiftKey && sel.anchor >= 0) {
    sel.set.clear();
    for (let i = Math.min(sel.anchor, pos); i <= Math.max(sel.anchor, pos); i++) sel.set.add(i);
  } else if (e.ctrlKey) { sel.set.has(pos) ? sel.set.delete(pos) : sel.set.add(pos); sel.anchor = pos; }
  else { sel.set.clear(); sel.set.add(pos); sel.anchor = pos; }
  paintSel();
}
function paintSel() {
  $$('.tr.sel', view).forEach(r => r.classList.remove('sel'));
  const tl = sel.list && view.querySelector(`.tl[data-list="${sel.list}"]`);
  if (tl) $$('.tr', tl).forEach(r => r.classList.toggle('sel', sel.set.has(+r.dataset.pos)));
}
function selTracks() { const l = lists.get(sel.list) || []; return [...sel.set].sort((a, b) => a - b).map(p => l[p]).filter(x => x !== undefined); }

/* ───────────── Context menu ───────────── */
const menu = $('#menu');
let menuActs = [];
function menuHtml(items) {
  return items.map(it => {
    if (it === '-') return '<div class="msep"></div>';
    if (it.sub) return `<div class="mi">${esc(it.label)}${ic('right', 12)}<div class="mmenu sub">${menuHtml(it.sub)}</div></div>`;
    const id = menuActs.push(it.act) - 1;
    return `<div class="mi${it.disabled ? ' dis' : ''}" data-mi="${id}">${esc(it.label)}</div>`;
  }).join('');
}
function openMenu(x, y, items) {
  menuActs = [];
  menu.innerHTML = menuHtml(items);
  menu.style.display = 'block'; menu.style.left = '0'; menu.style.top = '0';
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(x, innerWidth - r.width - 4) + 'px';
  menu.style.top = Math.min(y, innerHeight - r.height - 4) + 'px';
  menu.classList.toggle('flip', x + r.width * 2 > innerWidth);
}
// A submenu near the bottom moves up until it fits
menu.addEventListener('mouseover', e => {
  const sub = e.target.closest('.mi')?.querySelector(':scope > .sub'); if (!sub) return;
  sub.style.top = '-6px';
  const over = sub.getBoundingClientRect().bottom - innerHeight + 4;
  if (over > 0) sub.style.top = `${-6 - over}px`;
});
const closeMenu = () => { menu.style.display = 'none'; };
menu.addEventListener('click', e => { const mi = e.target.closest('[data-mi]'); if (!mi) return; closeMenu(); menuActs[+mi.dataset.mi]?.(); });
addEventListener('mousedown', e => { if (!menu.contains(e.target)) closeMenu(); }, true);
addEventListener('blur', closeMenu);

function playlistSubmenu(idxs) {
  const pls = S.prefs.playlists.filter(p => !p.smart);
  return [{ label: 'New playlist…', act: () => newPlaylist(idxs) }, ...(pls.length ? ['-'] : []),
    ...pls.map(p => ({ label: p.name, act: () => addToPlaylist(p.id, idxs) }))];
}
// Right after the song that's playing, before what was already queued
function queueNext(idxs) {
  P.upNext.unshift(...idxs);
  toast(idxs.length > 1 ? `${idxs.length} songs play next` : 'Plays next'); refreshQueueView(); syncNext();
}
function trackMenu(x, y, idxs) {
  const t = S.tracks[idxs[0]], many = idxs.length > 1;
  const allFav = idxs.every(i => S.fav.has(S.tracks[i].path));
  const cur = many ? 0 : ratingOf(t.path);
  const items = [
    { label: 'Play', act: () => playList(idxs, 0) },
    { label: 'Play next', act: () => queueNext(idxs) },
    { label: 'Add to queue', act: () => { P.upNext.push(...idxs); toast(many ? `${idxs.length} songs added to the queue` : 'Added to the queue'); refreshQueueView(); syncNext(); } },
    ...(Party.guest ? [partyShareItem(idxs)] : []),
    { label: allFav ? 'Remove from Your Favorites' : 'Add to Your Favorites', act: () => toggleFav(idxs) },
    { label: idxs.every(isDisliked) ? 'Allow in radio and Auto DJ' : 'Keep out of radio and Auto DJ', act: () => toggleDislike(idxs) },
    { label: 'Add to playlist', sub: playlistSubmenu(idxs) },
    { label: 'Rate', sub: [5, 4, 3, 2, 1].map(n => ({ label: '★'.repeat(n) + '☆'.repeat(5 - n) + (n === cur ? '  ✓' : ''), act: () => setRating(idxs, n) })).concat(['-', { label: 'Clear rating', act: () => setRating(idxs, 0) }]) },
  ];
  if (route.view === 'playlist' && !S.prefs.playlists.find(p => p.id === route.arg)?.smart) items.push({ label: 'Remove from this playlist', act: () => removeFromPlaylist(route.arg, idxs) });
  if (route.view === 'queue' && sel.list === 'q-next') items.push({ label: 'Remove from queue', act: () => { const rm = new Set([...sel.set]); P.upNext = P.upNext.filter((_, i) => !rm.has(i)); rerender(); } });
  items.push('-');
  if (!many) items.push({ label: 'Go to', sub: [
    { label: 'Album', act: () => go({ view: 'album', arg: albumKeyOf(t) }) },
    ...(t._names.length > 1 ? t._names : [artistOf(t)]).map(n => ({ label: n, act: () => go({ view: 'artist', arg: n }) })),
    { label: 'Song radio', act: () => songRadio(idxs[0]) },
    { label: 'Credits', act: () => showCredits(t) }] });
  items.push(
    { label: 'Tags', sub: [
      { label: many ? `Edit info (${idxs.length})…` : 'Edit info…', act: () => editTags(idxs) },
      { label: 'Tags from file name…', act: () => tagsFromFilename(idxs) },
      { label: 'Fix capitalization…', act: () => fixCapitalization(idxs) }] },
    { label: 'Lyrics', sub: [
      { label: 'Download lyrics…', act: () => batchLyrics(idxs) },
      { label: 'Sync lyrics…', act: () => lyricsEditor(idxs[0]), disabled: many || !!t.cue }] },
    { label: 'File', sub: [
      { label: 'Show in Explorer', act: () => invoke('reveal', { path: realPath(t) }), disabled: many },
      { label: 'Copy file path', act: () => navigator.clipboard.writeText(idxs.map(i => realPath(S.tracks[i])).join('\n')).then(() => toast('Path copied')) },
      { label: 'Copy to folder…', act: () => copyToFolder(idxs, many ? 'Songs' : t.title) },
      { label: 'Rename files from tags…', act: () => renameFromTags(idxs) },
      { label: 'Organize files…', act: () => organize(idxs) }] });
  openMenu(x, y, items);
}
function albumMenu(x, y, key) {
  const a = S.albumMap.get(key); if (!a) return;
  openMenu(x, y, [
    { label: 'Play', act: () => playAlbum(key) },
    { label: 'Play next', act: () => queueNext(a.tracks) },
    { label: 'Add to queue', act: () => { P.upNext.push(...a.tracks); toast('Album added to the queue'); refreshQueueView(); syncNext(); } },
    ...(Party.guest ? [partyShareItem(a.tracks)] : []),
    '-',
    { label: 'Go to artist', act: () => go({ view: 'artist', arg: a.owner || a.artist }) },
    { label: 'Add to playlist', sub: playlistSubmenu(a.tracks) },
    { label: 'Add to Your Favorites', act: () => toggleFav(a.tracks) },
    '-',
    { label: 'Tags', sub: [
      { label: 'Edit album info…', act: () => editTags(a.tracks) },
      { label: 'Find album info online…', act: () => albumInfo(a.tracks) },
      { label: 'Fix capitalization…', act: () => fixCapitalization(a.tracks) }] },
    { label: 'Cover', sub: [
      { label: 'Change cover…', act: () => imagePicker({ kind: 'album', key }) },
      { label: 'Embed cover in the files', act: () => embedCovers([a], true) }] },
    { label: 'Download lyrics…', act: () => batchLyrics(a.tracks) },
    { label: 'Reduce size…', act: () => reduceSize(a) },
    { label: 'File', sub: [
      { label: 'Show in Explorer', act: () => invoke('reveal', { path: realPath(S.tracks[a.tracks[0]]) }) },
      { label: 'Copy to folder…', act: () => copyToFolder(a.tracks, a.title) },
      { label: 'Organize files…', act: () => organize(a.tracks) }] },
  ]);
}
function playlistMenu(x, y, id) {
  const pl = S.prefs.playlists.find(p => p.id === id); if (!pl) return;
  if (pl.smart) refreshSmart(id);
  const idxs = () => pl.tracks.map(p => S.byPath.get(p)).filter(i => i !== undefined);
  openMenu(x, y, [
    { label: 'Play', act: () => playList(idxs(), 0, { view: 'playlist', arg: id }) },
    { label: 'Play next', act: () => queueNext(idxs()) },
    { label: 'Add to queue', act: () => { P.upNext.push(...idxs()); toast('Playlist added to the queue'); refreshQueueView(); syncNext(); } },
    '-',
    { label: 'Edit details…', act: () => editPlaylistDetails(id) },
    ...(pl.smart ? [{ label: 'Edit rule…', act: () => editSmartPlaylist(id) },
      ...(pl.smart.sort === 'random' ? [{ label: 'Shuffle again', act: () => { pl.smart.seed = (Date.now() >>> 0); refreshSmart(id); savePrefs(); if (route.arg === id) rerender(); } }] : []),
      { label: 'Keep as a normal playlist', act: () => { delete pl.smart; savePrefs(); renderSidebar(); if (route.arg === id) rerender(); toast(`"${pl.name}" won't change by itself any more`); } }] : []),
    { label: 'Rename', act: () => renamePlaylist(id) },
    { label: 'Move to folder', sub: [
      ...(S.prefs.plFolders || []).map(f => ({ label: (pl.folder === f.id ? '✓ ' : '') + f.name, act: () => movePlaylist(id, f.id) })),
      ...(pl.folder ? [{ label: 'Out of the folder', act: () => movePlaylist(id, null) }] : []),
      ...((S.prefs.plFolders || []).length ? ['-'] : []),
      { label: 'New folder…', act: () => newPlaylistFolder(id) }] },
    { label: 'Export', sub: [
      { label: 'Export as M3U…', act: () => exportM3U(id) },
      { label: 'Copy to folder…', act: () => copyToFolder(idxs(), pl.name) }] },
    { label: 'Delete', act: () => deletePlaylist(id) },
  ]);
}

/* ───────────── Modals ───────────── */
const modalBg = $('#modal-bg');
function modal({ title, text, value, ok = 'Create', input = true, label = 'Name', placeholder = 'New playlist' }) {
  return new Promise(res => {
    modalBg.innerHTML = `<button class="ib close" data-m="cancel">${ic('x', 26)}</button><div class="modal"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}
      ${input ? `<div class="field"><label>${esc(label)}</label><input id="m-in" value="${esc(value || '')}" placeholder="${esc(placeholder)}" spellcheck="false"></div>` : ''}
      <div class="btns"><button class="btn btn-ghost" data-m="cancel">Cancel</button><button class="btn btn-green" data-m="ok">${esc(ok)}</button></div></div>`;
    modalBg.classList.add('open');
    const inp = $('#m-in', modalBg);
    inp?.focus(); inp?.select();
    const done = v => { modalBg.classList.remove('open'); modalBg.onclick = null; modalBg.onkeydown = null; res(v); };
    modalBg.onclick = e => { const m = e.target.closest('[data-m]')?.dataset.m; if (m === 'ok') done(input ? inp.value.trim() || null : true); else if (m === 'cancel' || e.target === modalBg) done(null); };
    modalBg.onkeydown = e => { if (e.key === 'Enter') done(input ? inp.value.trim() || null : true); if (e.key === 'Escape') done(null); };
    if (!input) $('[data-m="ok"]', modalBg).focus();
  });
}

/* ───────────── Playlists ───────────── */
function renderSidebar() {
  const folders = S.prefs.plFolders || [], ids = new Set(folders.map(f => f.id));
  const item = p => `<a class="sb-item${p.smart ? ' smart' : ''}" data-go="playlist" data-arg="${esc(p.id)}" data-pl="${esc(p.id)}" draggable="true"><span class="sbi">${ic(p.smart ? 'smart' : 'playlist', 16)}</span>${esc(p.name)}</a>`;
  $('#sb-playlists').innerHTML = folders.map(f => `<div class="sb-folder${f.open === false ? ' closed' : ''}" data-plf="${esc(f.id)}">
      <a class="sb-item sb-f" data-plf-toggle="${esc(f.id)}" draggable="true"><span class="car">${ic('down', 10)}</span>${ic('folder', 14)}<span class="nm">${esc(f.name)}</span></a>
      <div class="sb-fkids">${S.prefs.playlists.filter(p => p.folder === f.id).map(item).join('')}</div></div>`).join('')
    + S.prefs.playlists.filter(p => !ids.has(p.folder)).map(item).join('');
  markSidebar();
  sidebarTitles();
}
/* The sidebar folds to its icons (more room on small screens); each icon shows its name on hover */
function sidebarTitles() {
  const mini = document.body.classList.contains('sb-mini');
  for (const a of $$('#sidebar .sb-item, #new-playlist')) {
    if (mini) a.title = a.textContent.trim(); else a.removeAttribute('title');
  }
}
function setSidebarMini(on) {
  S.prefs.sbMini = on; savePrefs();
  document.body.classList.toggle('sb-mini', on);
  const b = $('#sb-fold');
  setIcon(b, on ? 'right' : 'left');
  b.title = on ? 'Expand the sidebar' : 'Collapse the sidebar';
  sidebarTitles();
  scheduleRows();
}
$('#sb-fold').onclick = () => setSidebarMini(!document.body.classList.contains('sb-mini'));
async function newPlaylist(idxs = []) {
  const name = await modal({ title: 'Create playlist', value: `My playlist #${S.prefs.playlists.length + 1}` });
  if (!name) return;
  const pl = { id: Date.now().toString(36), name, tracks: idxs.map(i => S.tracks[i].path), created: Date.now() };
  S.prefs.playlists.push(pl); savePrefs(); renderSidebar();
  if (idxs.length) toast(`Added to ${name}`); else go({ view: 'playlist', arg: pl.id });
}
// Songs that are already in the playlist: 'all' adds them again, 'new' leaves them out, null does nothing
function askRepeated(name, total, fresh) {
  return new Promise(res => {
    const d = dialog(`<h2>Already in the playlist</h2>
      <p class="sub">${total === 1 ? `This song is already in "${esc(name)}".` : `${total - fresh} of ${total} songs are already in "${esc(name)}".`}</p>
      <div class="btns"><button class="btn btn-ghost" data-d="all">Add anyway</button><button class="btn btn-green" data-d="${fresh ? 'new' : 'cancel'}">${fresh ? 'Add only the new ones' : 'Skip'}</button></div>`);
    const done = v => { closeDialog(); res(v); };
    modalBg.onclick = e => { const b = e.target.closest('[data-d]')?.dataset.d; if (b) done(b === 'cancel' ? null : b); else if (e.target === modalBg) done(null); };
    modalBg.onkeydown = e => { if (e.key === 'Escape') done(null); };
    $('.btn-green', d).focus();
  });
}
async function addToPlaylist(id, idxs) {
  const pl = S.prefs.playlists.find(p => p.id === id); if (!pl) return;
  if (pl.smart) { toast(`"${pl.name}" fills itself: edit its rule instead`); return; }
  const have = new Set(pl.tracks), fresh = idxs.filter(i => !have.has(S.tracks[i].path));
  if (fresh.length < idxs.length) {
    const answer = await askRepeated(pl.name, idxs.length, fresh.length);
    if (!answer) return;
    if (answer === 'new') idxs = fresh;
  }
  pl.tracks.push(...idxs.map(i => S.tracks[i].path)); savePrefs();
  toast(idxs.length > 1 ? `${idxs.length} songs added to ${pl.name}` : `Added to ${pl.name}`);
  if (route.view === 'playlist' && route.arg === id) rerender();
}
function removeFromPlaylist(id, idxs) {
  const pl = S.prefs.playlists.find(p => p.id === id); if (!pl) return;
  const rm = new Set(idxs.map(i => S.tracks[i].path));
  pl.tracks = pl.tracks.filter(p => !rm.has(p)); savePrefs(); rerender();
}
async function renamePlaylist(id) {
  const pl = S.prefs.playlists.find(p => p.id === id); if (!pl) return;
  const name = await modal({ title: 'Rename playlist', value: pl.name, ok: 'Save' });
  if (!name) return;
  pl.name = name; savePrefs(); renderSidebar(); if (route.arg === id) rerender();
}
async function deletePlaylist(id) {
  const pl = S.prefs.playlists.find(p => p.id === id); if (!pl) return;
  if (!await modal({ title: 'Delete playlist?', text: `"${pl.name}" will be deleted for good.`, ok: 'Delete', input: false })) return;
  S.prefs.playlists = S.prefs.playlists.filter(p => p.id !== id); savePrefs(); renderSidebar();
  if (route.view === 'playlist' && route.arg === id) go({ view: 'browse' }, true);
}

/* ───────────── Library ───────────── */
async function addFolder() {
  const picked = await invoke('pick_folders');
  const fresh = picked.filter(p => !S.prefs.folders.some(f => f.toLowerCase() === p.toLowerCase()));
  if (!fresh.length) return;
  S.prefs.folders.push(...fresh); savePrefs();
  await rescan();
}
async function rescan({ quiet = false, moved = null } = {}) {
  if (S.scanning) return;
  S.scanning = true; if (route.view === 'local') rerender();
  if (!quiet) toast('Scanning your music…', 60000);
  const before = S.tracks.length;
  try {
    const fix = p => (moved && moved.get(p)) || p;
    const curPath = fix(S.tracks[P.current]?.path);
    const toPaths = a => a.map(i => fix(S.tracks[i]?.path));
    const ctx = toPaths(P.ctx), up = toPaths(P.upNext);
    S.tracks = await invoke('scan_folders', { folders: S.prefs.folders });
    buildIndex(); coverP.clear();
    const back = a => a.map(p => S.byPath.get(p)).filter(i => i !== undefined);
    P.ctx = back(ctx); P.upNext = back(up);
    P.current = curPath ? (S.byPath.get(curPath) ?? -1) : -1;
    if (P.order.length !== P.ctx.length) { P.order = [...P.ctx.keys()]; P.pos = Math.max(0, P.ctx.indexOf(P.current)); }
    const diff = S.tracks.length - before;
    if (!quiet) toast(`Library updated: ${plural(S.tracks.length, 'song', 'songs')}`);
    else if (diff > 0) toast(`New music: ${plural(diff, 'song added', 'songs added')}`);
  } catch (e) { toast('Scan error: ' + e); }
  S.scanning = false;
  updateNowPlaying(); syncNext();
  if (!['settings', 'eq'].includes(route.view)) rerender();
}

/* ───────────── Toast ───────────── */
let toastT = 0;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}

/* ───────────── Global events ───────────── */
document.addEventListener('click', e => {
  const t = e.target;
  const pa = t.closest('[data-play-album]');
  if (pa) { e.stopPropagation(); const k = pa.dataset.playAlbum; if (P.current >= 0 && albumKeyOf(S.tracks[P.current]) === k) togglePlay(); else playAlbum(k); return; }
  const pr = t.closest('[data-play-artist]');
  if (pr) { e.stopPropagation(); playArtistRadio(pr.dataset.playArtist); return; }
  const pl = t.closest('[data-play]');
  if (pl) { playList(lists.get(pl.dataset.play), -1); return; }
  const ma = t.closest('[data-menu-album]');
  if (ma) { const r = ma.getBoundingClientRect(); albumMenu(r.left, r.bottom + 4, ma.dataset.menuAlbum); return; }
  const mp = t.closest('[data-menu-playlist]');
  if (mp) { const r = mp.getBoundingClientRect(); playlistMenu(r.left, r.bottom + 4, mp.dataset.menuPlaylist); return; }
  const srt = t.closest('[data-sort]');
  if (srt) { const k = srt.dataset.sort; setSort('songs', k, sortState.key === k ? -sortState.dir : (DESC_FIRST.has(k) ? -1 : 1)); return; }
  const act = t.closest('[data-action]');
  if (act) { runAction(act.dataset.action, act.dataset.arg); return; }
  const g = t.closest('[data-go]');
  if (g && g.dataset.go) {
    const r = { view: g.dataset.go, arg: g.dataset.arg };
    if (r.view !== route.view || r.arg !== route.arg) go(r);
    return;
  }
});

/* Buttons with data-action="name": the other scripts add theirs here (name → fn(arg)) */
const ACTIONS = new Map();
const addActions = list => { for (const [name, fn] of Object.entries(list)) ACTIONS.set(name, fn); };

/* Folded discs of albums ("album key#disc"), for this session */
const DISCS_CLOSED = new Set();

/* Sort menus of Songs, Your Favorites, Artists and each playlist ("pl:<id>"): a choice, and an arrow to reverse it.
   Each choice has its natural direction (A→Z, most first, newest first). */
const SORTS = {
  songs: [['artist', 'Artist'], ['title', 'Title'], ['album', 'Album'], ['added', 'Recently added'], ['rating', 'Rating'], ['duration', 'Length']],
  favorites: [['faved', 'Recently liked'], ['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['added', 'Recently added'], ['rating', 'Rating'], ['duration', 'Length']],
  artists: [['name', 'Name'], ['albums', 'Most albums'], ['songs', 'Most songs'], ['plays', 'Most played'], ['added', 'Recently added']],
  pl: [['custom', 'Playlist order'], ['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['added', 'Recently added'], ['rating', 'Rating'], ['duration', 'Length']],
};
const sortsOf = id => SORTS[id] || SORTS[id.split(':')[0]];
const DESC_FIRST = new Set(['added', 'rating', 'faved', 'albums', 'songs', 'plays']);
const sortOf = id => (S.prefs.sorts ||= {})[id] || { key: sortsOf(id)[0][0], dir: DESC_FIRST.has(sortsOf(id)[0][0]) ? -1 : 1 };
function sortMenu(id) {
  const { key, dir } = sortOf(id);
  return `<select class="sel" data-sort-menu="${id}" title="Sort">${sortsOf(id).map(([k, l]) => `<option value="${k}" ${k === key ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <button class="ib sort-dir" data-sort-dir="${id}" title="Reverse the order">${ic(dir > 0 ? 'sortUp' : 'sortDown', 12)}</button>`;
}
function setSort(id, key, dir) {
  S.prefs.sorts[id] = { key, dir };
  if (id === 'songs') { sortState.key = key; sortState.dir = dir; }
  savePrefs(); rerender();
}
view.addEventListener('change', e => {
  const id = e.target.dataset.sortMenu; if (!id) return;
  setSort(id, e.target.value, DESC_FIRST.has(e.target.value) ? -1 : 1);
});
view.addEventListener('click', e => {
  const id = e.target.closest('[data-sort-dir]')?.dataset.sortDir; if (!id) return;
  const s = sortOf(id); setSort(id, s.key, -s.dir);
});
function sortedArtists() {
  const { key, dir } = sortOf('artists'), plays = S.prefs.plays || {};
  const stat = ar => {
    if (!ar._stat) ar._stat = { plays: ar.tracks.reduce((s, i) => s + (plays[S.tracks[i].path] || 0), 0), added: ar.tracks.reduce((m, i) => Math.max(m, S.tracks[i].added || 0), 0) };
    return ar._stat;
  };
  const by = {
    name: (x, y) => cmp(x.name, y.name),
    albums: (x, y) => (x.albums.length - y.albums.length) || cmp(y.name, x.name),
    songs: (x, y) => (x.tracks.length - y.tracks.length) || cmp(y.name, x.name),
    plays: (x, y) => (stat(x).plays - stat(y).plays) || cmp(y.name, x.name),
    added: (x, y) => (stat(x).added - stat(y).added) || cmp(y.name, x.name),
  }[key] || ((x, y) => cmp(x.name, y.name));
  S.artists.forEach(a => { a._stat = null; });
  return [...S.artists].sort((x, y) => by(x, y) * dir);
}
// A playlist in its own order (reversed with the arrow), or sorted by a column
function sortedPlaylist(id, idxs) {
  const { key, dir } = sortOf(`pl:${id}`);
  return key === 'custom' ? (dir < 0 ? idxs.slice().reverse() : idxs) : sortIdx(idxs, key, dir);
}
function sortedFavorites(idxs) {
  const { key, dir } = sortOf('favorites');
  return key === 'faved' ? (dir < 0 ? idxs.slice().reverse() : idxs) : sortIdx(idxs, key, dir);
}

/* Albums page order: name, artist, year or recently added; each has its natural direction
   (A→Z, newest first) and the arrow button reverses it */
const ALBUM_SORTS = [['name', 'Name'], ['artist', 'Artist'], ['year', 'Year'], ['added', 'Recently added']];
const albumSortDir = () => (S.prefs.albumSortDir || 1) * ((S.prefs.albumSort === 'year' || S.prefs.albumSort === 'added') ? -1 : 1);
function sortedAlbums() {
  const key = S.prefs.albumSort || 'name', dir = albumSortDir();
  const by = {
    name: (x, y) => cmp(x.title, y.title),
    artist: (x, y) => cmp(x.albumArtist || x.owner, y.albumArtist || y.owner) || (x.year - y.year) * dir || cmp(x.title, y.title) * dir,
    // Albums without a year go last either way
    year: (x, y) => (!x.year - !y.year) * dir || (x.year - y.year) || cmp(x.title, y.title) * dir,
    added: (x, y) => (x.added - y.added) || cmp(x.title, y.title) * dir,
  }[key] || ((x, y) => cmp(x.title, y.title));
  return [...S.albums].sort((x, y) => by(x, y) * dir);
}
addActions({ 'alb-random': () => {
  const cur = S.tracks[P.current] && albumKeyOf(S.tracks[P.current]), pool = S.albums.filter(a => a.key !== cur);
  const a = pool[Math.floor(Math.random() * pool.length)]; if (!a) return;
  go({ view: 'album', arg: a.key }); playAlbum(a.key);
} });
addActions({ 'alb-dir': () => { S.prefs.albumSortDir = -(S.prefs.albumSortDir || 1); savePrefs(); rerender(); } });
view.addEventListener('change', e => {
  if (e.target.id === 'alb-sort') { S.prefs.albumSort = e.target.value; S.prefs.albumSortDir = 1; savePrefs(); rerender(); }
});

function runAction(a, arg) {
  if (a === 'add-folder') addFolder();
  else if (a === 'rescan') rescan();
  else if (a === 'remove-folder') {
    S.prefs.folders = S.prefs.folders.filter(f => f !== arg); savePrefs(); rescan();
  } else if (a === 'reveal-folder') invoke('reveal', { path: arg });
  else if (a === 'shuffle-all') { const was = S.prefs.shuffle; S.prefs.shuffle = true; playList(S.tracks.map((_, i) => i), -1, { view: 'songs' }); S.prefs.shuffle = was; }
  else if (a === 'clear-queue') { P.upNext = []; rerender(); }
  else if (a === 'lyrics-save' && P.current >= 0 && L.raw) saveLyrics(S.tracks[P.current], L.raw, [arg]);
  else if (a === 'lyrics-edit' && P.current >= 0) lyricsEditor(P.current);
  else if (a === 'lyrics-retry' && P.current >= 0) {
    refreshLyricsPanel(true);
  }
  else if (a === 'genre-radio') { const g = S.genreMap.get(arg); if (g) { const was = S.prefs.shuffle; S.prefs.shuffle = true; playList(g.tracks, -1, { view: 'genre', arg }); S.prefs.shuffle = was; } }
  else settingsAction(a, arg);
}

view.addEventListener('mousedown', e => {
  const tr = e.target.closest('.tr');
  if (tr && e.button === 0 && !e.target.closest('.lnk')) selectRow(tr, e);
});
// A row of a table that's part of a bigger list (a disc of an album) plays the whole list from there
function playRow(tr) {
  const tl = tr.closest('.tl'), pos = +tr.dataset.pos;
  if (tl.dataset.of) playList(lists.get(tl.dataset.of), pos + +tl.dataset.off);
  else playList(lists.get(tl.dataset.list), pos);
}
view.addEventListener('dblclick', e => {
  const tr = e.target.closest('.tr'); if (!tr || e.target.closest('.lnk')) return;
  const list = tr.closest('.tl').dataset.list, pos = +tr.dataset.pos;
  if (list === 'q-next') { P.upNext.splice(0, pos); next(); return; }
  if (list === 'q-ctx') { P.pos += pos; next(); return; }
  playRow(tr);
});
view.addEventListener('click', e => {
  const pi = e.target.closest('.tr .pi'); if (pi) { playRow(pi.closest('.tr')); return; }
  // A disc's header folds its songs away (and back)
  const dh = e.target.closest('.disc-h'); if (!dh) return;
  const disc = dh.parentElement, k = `${route.arg}#${disc.dataset.disc}`;
  const closed = disc.classList.toggle('closed');
  if (closed) DISCS_CLOSED.add(k); else DISCS_CLOSED.delete(k);
  dh.title = `${closed ? 'Show' : 'Hide'} this disc`;
  paintRows(true);
});
view.addEventListener('contextmenu', e => {
  e.preventDefault();
  const tr = e.target.closest('.tr');
  if (tr) {
    const list = tr.closest('.tl').dataset.list;
    if (sel.list !== list || !sel.set.has(+tr.dataset.pos)) selectRow(tr, {});
    trackMenu(e.clientX, e.clientY, selTracks()); return;
  }
  const card = e.target.closest('[data-card-album]');
  if (card) albumMenu(e.clientX, e.clientY, card.dataset.cardAlbum);
});
view.addEventListener('input', e => {
  const f = e.target.dataset.filter; if (!f || !filters.has(f)) return;
  sel.list = null; sel.set.clear();
  $('#' + f).innerHTML = filters.get(f)(e.target.value);
  hydrate($('#' + f)); markPlaying();
});
view.addEventListener('scroll', () => { $('#topbar').classList.toggle('scrolled', view.scrollTop > 4); scheduleRows(); }, { passive: true });
addEventListener('resize', scheduleRows);

$('#sidebar').addEventListener('contextmenu', e => {
  e.preventDefault();
  const p = e.target.closest('[data-pl]'); if (p) { playlistMenu(e.clientX, e.clientY, p.dataset.pl); return; }
  const f = e.target.closest('[data-plf-toggle]'); if (f) { folderMenu(e.clientX, e.clientY, f.dataset.plfToggle); return; }
  if (e.target.closest('#sb-pl-h, #new-playlist')) openMenu(e.clientX, e.clientY, [
    { label: 'New playlist', act: () => newPlaylist() }, { label: 'New smart playlist…', act: () => editSmartPlaylist() }, { label: 'New folder', act: () => newPlaylistFolder() }]);
});
document.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });

/* Drag songs onto a playlist in the sidebar */
let dragIdxs = [];
view.addEventListener('dragstart', e => {
  const tr = e.target.closest('.tr'); if (!tr) { e.preventDefault(); return; }
  if (sel.list !== tr.closest('.tl').dataset.list || !sel.set.has(+tr.dataset.pos)) selectRow(tr, {});
  dragIdxs = selTracks();
  const g = $('#drag-ghost');
  g.textContent = dragIdxs.length > 1 ? `${dragIdxs.length} songs` : `${S.tracks[dragIdxs[0]].title} — ${S.tracks[dragIdxs[0]].artist}`;
  e.dataTransfer.setData('text/plain', 'wax');
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setDragImage(g, -12, -8);
});
const sbPl = $('#sb-playlists');
sbPl.addEventListener('dragover', e => { const p = e.target.closest('[data-pl]'); if (!p || !dragIdxs.length) return; e.preventDefault(); $$('.drop', sbPl).forEach(x => x !== p && x.classList.remove('drop')); p.classList.add('drop'); });
sbPl.addEventListener('dragleave', e => e.target.closest('[data-pl]')?.classList.remove('drop'));
sbPl.addEventListener('drop', e => { const p = e.target.closest('[data-pl]'); if (!p) return; e.preventDefault(); p.classList.remove('drop'); addToPlaylist(p.dataset.pl, dragIdxs); dragIdxs = []; });
view.addEventListener('dragend', () => { dragIdxs = []; $$('.drop', sbPl).forEach(x => x.classList.remove('drop')); });

/* Search */
let searchT = 0;
$('#search').addEventListener('input', e => {
  clearTimeout(searchT);
  const q = e.target.value;
  searchT = setTimeout(() => {
    if (!q.trim()) { if (route.view === 'search') back(); return; }
    const inp = $('#search'), pos = inp.selectionStart;
    go({ view: 'search', arg: q }, route.view === 'search');
    inp.value = q; inp.setSelectionRange(pos, pos);
  }, 220);
});
$('#search').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); if (route.view === 'search') back(); } });

/* Keyboard */
addEventListener('keydown', e => {
  if (e.target.matches('input')) return;
  if (modalBg.classList.contains('open')) return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if (e.ctrlKey && e.key === 'ArrowRight') next();
  else if (e.ctrlKey && e.key === 'ArrowLeft') prev();
  else if (e.ctrlKey && e.key === 'ArrowUp') { e.preventDefault(); setVolume(S.prefs.volume + .1); }
  else if (e.ctrlKey && e.key === 'ArrowDown') { e.preventDefault(); setVolume(S.prefs.volume - .1); }
  else if (e.ctrlKey && (e.key === 'f' || e.key === 'l')) { e.preventDefault(); ($('[data-filter]', view) || $('#search')).focus(); }
  else if (e.ctrlKey && e.key === 'a' && sel.list) { e.preventDefault(); sel.set = new Set((lists.get(sel.list) || []).map((_, i) => i)); paintSel(); }
  else if (e.key === 'Enter' && sel.list && sel.set.size) playList(lists.get(sel.list), Math.min(...sel.set));
  else if (e.altKey && e.key === 'ArrowLeft') back();
  else if (e.altKey && e.key === 'ArrowRight') fwd();
  else if (e.key === 'BrowserBack') back();
});
addEventListener('mouseup', e => { if (e.button === 3) back(); if (e.button === 4) fwd(); });

/* Window */
$('#nav-back').onclick = back;
$('#nav-fwd').onclick = fwd;
$('#w-min').onclick = () => appWin.minimize();
$('#w-max').onclick = () => appWin.toggleMaximize();
appWin.onResized?.(async () => setIcon($('#w-max'), await appWin.isMaximized() ? 'restore' : 'max'));
$('#new-playlist').onclick = () => newPlaylist();
$('#app-menu').onclick = e => {
  const r = e.currentTarget.getBoundingClientRect();
  openMenu(r.left, r.bottom + 4, [
    { label: 'Add music folder…', act: addFolder },
    { label: 'Refresh library', act: () => rescan(), disabled: !S.prefs.folders.length },
    { label: 'New', sub: [
      { label: 'New playlist', act: () => newPlaylist() },
      { label: 'New smart playlist…', act: () => editSmartPlaylist() },
      { label: 'New playlist folder', act: () => newPlaylistFolder() }] },
    { label: 'Import', sub: [
      { label: 'Import M3U playlist…', act: importM3U },
      { label: 'Import Spotify playlists…', act: () => importSpotify() },
      { label: 'Import from iTunes or MusicBee…', act: () => importLibrary() }] },
    { label: 'Tools', sub: [
      { label: 'Library check', act: () => go({ view: 'health' }) },
      { label: 'Find duplicates', act: () => go({ view: 'duplicates' }) },
      { label: 'Sync a device…', act: () => syncDevice() },
      ...(S.prefs.lastOrganize?.moves?.length ? [{ label: `Undo last organize (${S.prefs.lastOrganize.moves.length} files)`, act: () => undoOrganize() }] : [])] },
    '-',
    { label: 'Sleep timer', sub: sleepItems() },
    '-',
    { label: 'Equalizer', act: () => go({ view: 'eq' }) },
    { label: 'Mini player', act: () => invoke('toggle_mini', { show: true }) },
    { label: 'Now playing (full screen)', act: () => npFull(true), disabled: P.current < 0 },
    { label: S.prefs.bigCover ? 'Shrink cover art' : 'Enlarge cover art', act: () => setBigCover(!S.prefs.bigCover) },
    { label: 'Settings', act: () => go({ view: 'settings' }) },
    '-',
    { label: 'Exit', act: () => flushPrefs().then(() => invoke('show_main_window')).then(() => appWin.close()) },
  ]);
};

/* ───────────── Favorites ───────────── */
S.fav = new Set();
const isFav = p => S.fav.has(p);
function syncFavButton() {
  const t = S.tracks[P.current], on = !!t && isFav(t.path);
  const b = $('#b-fav');
  setIcon(b, on ? 'heartFill' : 'heart');
  b.classList.toggle('on', on);
  b.title = on ? 'Remove from Your Favorites' : 'Add to Your Favorites';
  const no = !!t && isDisliked(P.current), d = $('#b-dislike');
  d.classList.toggle('on', no);
  d.title = no ? 'Allow in radio and Auto DJ' : 'Keep out of radio and Auto DJ';
}
/* Songs you don't like: they still play from albums and playlists, never from radio or Auto DJ */
const isDisliked = i => !!S.prefs.disliked?.[S.tracks[i]?.path];
function toggleDislike(idxs) {
  const D = S.prefs.disliked || (S.prefs.disliked = {}), all = idxs.every(isDisliked);
  for (const i of idxs) { if (all) delete D[S.tracks[i].path]; else D[S.tracks[i].path] = 1; }
  savePrefs(); syncFavButton(); syncNext();
  toast(all ? 'Back in radio and Auto DJ' : "Won't play in radio or Auto DJ");
}
$('#b-dislike').onclick = () => {
  if (!S.tracks[P.current]) return;
  toggleDislike([P.current]);
  if (isDisliked(P.current) && P.autoDJ) next();   // the radio brought it: on to the next one
};
function toggleFav(idxs) {
  const paths = idxs.map(i => S.tracks[i]?.path).filter(Boolean);
  if (!paths.length) return;
  const all = paths.every(isFav);
  for (const p of paths) all ? S.fav.delete(p) : S.fav.add(p);
  S.prefs.favorites = [...S.fav];
  lfLoveSync(paths, !all);
  savePrefs(); syncFavButton(); miniState();
  toast(all ? 'Removed from Your Favorites' : (paths.length > 1 ? `${paths.length} songs added to Your Favorites` : 'Added to Your Favorites'));
  if (route.view === 'favorites') rerender(); else paintRows(true);
}

/* ───────────── Artist photos ───────────── */
const artistP = new Map();
// Album and song titles of an artist: tells your artist apart from others with the same name online
function artistTitles(name) {
  const ar = S.artistMap.get(name); if (!ar) return [];
  const out = new Set();
  for (const i of ar.tracks) { const t = S.tracks[i]; if (t.album) out.add(t.album); if (t.title) out.add(t.title); if (out.size >= 400) break; }
  return [...out];
}
function artistImage(name, big = false) {
  const k = name + (big ? '#lg' : '#sm');
  if (!artistP.has(k)) {
    artistP.set(k, invoke('get_artist_image', { name, dir: S.artistDir.get(name) || null, size: big ? 640 : 300, online: S.prefs.fetchArtistImages !== false, titles: artistTitles(name) })
      .then(c => c ? { url: imgUrl(c.path), path: c.path, color: c.color } : null).catch(() => null));
  }
  return artistP.get(k);
}

/* ───────────── Genres ───────────── */
const GENRE_COLORS = ['#e13300', '#1e3264', '#8d67ab', '#148a08', '#e8115b', '#509bf5', '#ba5d07', '#477d95', '#af2896', '#27856a', '#dc148c', '#503750', '#7358ff', '#e91429', '#006450', '#8c1932'];
function genreColor(name) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return GENRE_COLORS[h % GENRE_COLORS.length]; }
function genreTile(g) {
  const key = [...g.albums][0];
  return `<div class="gtile" data-go="genre" data-arg="${esc(g.key)}" style="background:${genreColor(g.name)}">
    <div class="gname">${esc(g.name)}</div>${cvHtml(key, 'gcv', 30)}</div>`;
}
Object.assign(VIEWS, {
  genres() {
    view.classList.add('gradient');
    if (!S.genres.length) return `<div class="page-h"><h1>Genres</h1></div><div class="empty"><h2>No genres</h2><p>Your files don't have a genre in their tags. You can add it with "Edit info" or "Find album info online".</p></div>`;
    return `<div class="page-h"><h1>Genres &amp; Moods</h1>
      <div class="tabs"><span class="tab" data-go="browse">Overview</span><span class="tab on">Genres</span><span class="tab" data-go="albums">Albums</span><span class="tab" data-go="artists">Artists</span></div></div>
      <div class="ggrid">${S.genres.map(genreTile).join('')}</div>`;
  },
  genre(key) {
    const g = S.genreMap.get(key); if (!g) return notFound();
    const albums = [...g.albums].map(k => S.albumMap.get(k)).filter(Boolean).sort((a, b) => (b.year - a.year) || cmp(a.title, b.title));
    const idxs = sortIdx(g.tracks, 'artist', 1);
    lists.set('genre-all', idxs);
    return `<div class="hero genre-hero" style="--gc:${genreColor(g.name)}"><div class="info"><div class="label">Genre</div><h1>${esc(g.name)}</h1>
      <div class="meta">${plural(albums.length, 'album', 'albums')} • ${plural(g.tracks.length, 'song', 'songs')}</div>
      <div class="btns">${playBtn('genre-all')}<button class="btn btn-ghost" data-action="genre-radio" data-arg="${esc(key)}">${ic('shuffle', 14)} Radio</button></div></div></div>
      ${secHead('Albums')}${gridHtml('genre-albums', albums, a => albumCard(a))}
      ${secHead('Songs')}${trackTable('genre-songs', idxs, 'songs')}`;
  },

  favorites() {
    const idxs = sortedFavorites(S.prefs.favorites.map(p => S.byPath.get(p)).filter(i => i !== undefined));
    filters.set('w-fav', q => trackTable('favorites', filterIdx(idxs, q), 'songs'));
    return `<div class="page-h"><h1>Your Favorites</h1><div class="row">${idxs.length ? playBtn('favorites') : ''}
      <span class="sub">${plural(idxs.length, 'song', 'songs')}</span><span class="grow"></span>${idxs.length ? sortMenu('favorites') + filterBox('w-fav') : ''}</div></div>
      ${idxs.length ? `<div id="w-fav">${filters.get('w-fav')('')}</div>`
        : `<div class="empty"><div class="big-ic">${ic('heart', 80)}</div><h2>No favorites yet</h2><p>Tap the ♥ in the player bar or right-click → "Add to Your Favorites".</p></div>`}`;
  },
});

/* ───────────── Stats ───────────── */
const Stats = { data: null, dirty: true };
// On this day: what you played on this date in earlier years (from the whole history)
function onThisDayHtml() {
  const now = new Date(), y0 = now.getFullYear(), byYear = new Map();
  for (const l of Stats.data || []) {
    const d = new Date(l.t * 1000), i = S.byPath.get(l.p);
    if (i === undefined || d.getFullYear() >= y0 || d.getMonth() !== now.getMonth() || d.getDate() !== now.getDate()) continue;
    const m = byYear.get(d.getFullYear()) || new Map();
    m.set(i, (m.get(i) || 0) + 1); byYear.set(d.getFullYear(), m);
  }
  if (!byYear.size) return '';
  return secHead('On this day') + [...byYear].sort((a, b) => b[0] - a[0]).map(([y, m]) => {
    const ids = [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 10);
    lists.set(`otd-${y}`, ids);
    const ago = y0 - y;
    return `<div class="otd"><div class="otd-h"><b>${y}</b><span>${ago === 1 ? 'A year ago' : `${ago} years ago`} · ${plural(m.size, 'song', 'songs')}</span><button class="btn btn-ghost btn-sm" data-play="otd-${y}">Play</button></div>${trackTable(`otd-${y}`, ids, 'short')}</div>`;
  }).join('');
}
const PERIODS = [['4w', 'Last 4 weeks', 28], ['6m', 'Last 6 months', 182], ['1y', 'Last year', 365], ['all', 'All time', 0]];
VIEWS.stats = (period = '4w') => {
  setTimeout(() => renderStats(period));
  return `<div class="page-h"><div class="row"><h1>Your Stats</h1><span class="grow"></span><button class="btn btn-green" data-go="wrapped">${new Date().getFullYear()} Wrapped</button></div>
    <div class="tabs">${PERIODS.map(([k, l]) => `<span class="tab ${k === period ? 'on' : ''}" data-go="stats" data-arg="${k}">${l}</span>`).join('')}</div></div>
    <div id="stats-body"><div class="ly-status"><span class="spin"></span></div></div>`;
};
async function renderStats(period) {
  if (!Stats.data || Stats.dirty) { Stats.data = await invoke('load_history').catch(() => []); Stats.dirty = false; }
  const body = $('#stats-body'); if (!body || route.view !== 'stats') return;
  const days = PERIODS.find(p => p[0] === period)?.[2] || 0;
  const since = days ? Date.now() / 1000 - days * 86400 : 0;
  const list = Stats.data.filter(l => l.t >= since && S.byPath.has(l.p));
  if (!list.length) {
    body.innerHTML = `<div class="empty"><div class="big-ic">${ic('chart', 80)}</div><h2>No data yet</h2><p>A play counts after 30 seconds and half of the song (or 4 minutes).</p></div>`;
    return;
  }
  const byTrack = new Map(), byArtist = new Map(), byAlbum = new Map(), hours = Array(24).fill(0);
  let secs = 0;
  for (const l of list) {
    const i = S.byPath.get(l.p), t = S.tracks[i];
    secs += l.s;
    byTrack.set(i, (byTrack.get(i) || 0) + 1);
    byArtist.set(t._owner, (byArtist.get(t._owner) || 0) + 1);
    const k = albumKeyOf(t); byAlbum.set(k, (byAlbum.get(k) || 0) + 1);
    hours[new Date(l.t * 1000).getHours()]++;
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
  const topArtists = top(byArtist, 10).map(([n, c]) => ({ ar: S.artistMap.get(n), c })).filter(x => x.ar);
  const topTracks = top(byTrack, 20);
  const topAlbums = top(byAlbum, 10).map(([k, c]) => ({ a: S.albumMap.get(k), c })).filter(x => x.a);
  lists.set('stats-tracks', topTracks.map(x => x[0]));
  const maxH = Math.max(...hours, 1);
  const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
  body.innerHTML = `
    <div class="stat-row">
      <div class="stat"><div class="n">${h ? `${h} hr ${m} min` : `${m} min`}</div><div class="l">listening time</div></div>
      <div class="stat"><div class="n">${list.length}</div><div class="l">plays</div></div>
      <div class="stat"><div class="n">${byArtist.size}</div><div class="l">artists</div></div>
      <div class="stat"><div class="n">${byTrack.size}</div><div class="l">different songs</div></div>
    </div>
    ${onThisDayHtml()}
    ${secHead('Your top artists')}<div class="grid">${topArtists.map(({ ar, c }, n) => artistCard(ar, null, `${n + 1}. ${plural(c, 'play', 'plays')}`)).join('')}</div>
    ${secHead('Your top songs')}<div class="tl-plays">${trackTable('stats-tracks', topTracks.map(x => x[0]), 'short')}</div>
    ${secHead('Your top albums')}<div class="grid">${topAlbums.map(({ a }) => albumCard(a)).join('')}</div>
    ${secHead('When do you listen?')}
    <div class="hours">${hours.map((v, i) => `<div class="hb" title="${i}:00 · ${v}"><div class="bar" style="height:${Math.round(v / maxH * 100)}%"></div><span>${i % 3 === 0 ? i : ''}</span></div>`).join('')}</div>`;
  hydrate(body); markPlaying();
}

/* ───────────── New music detection ───────────── */
function watchFolders() {
  invoke('watch_folders', { folders: S.prefs.folders, enabled: S.prefs.watchFolders !== false }).catch(() => {});
}
TAURI.event.listen('library-changed', () => rescan({ quiet: true }));

/* ───────────── Window / user menu ───────────── */
$('#w-close').onclick = () => S.prefs.closeToTray ? (flushPrefs(), invoke('hide_main')) : flushPrefs().then(() => appWin.close());
// Exit from the tray: Rust waits a moment for this before quitting
TAURI.event.listen('before-quit', () => flushPrefs().then(() => invoke('quit_app')));
addEventListener('pagehide', () => { flushPrefs(); });
$('#user-menu').onclick = e => {
  const r = e.currentTarget.getBoundingClientRect();
  openMenu(r.left, r.bottom + 4, [
    { label: 'Settings', act: () => go({ view: 'settings' }) },
    { label: 'Your Stats', act: () => go({ view: 'stats' }) },
    { label: 'Equalizer', act: () => go({ view: 'eq' }) },
    '-',
    { label: 'Mini player', act: () => invoke('toggle_mini', { show: true }) },
  ]);
};

/* ───────────── Startup ───────────── */
// extras.js (loaded right after this file) adds features that startup uses
let extrasReady;
const extrasLoaded = new Promise(r => { extrasReady = r; });
(async function init() {
  await extrasLoaded;
  paintIcons();
  try { const s = await invoke('load_state'); if (s) Object.assign(S.prefs, JSON.parse(s)); } catch (e) { console.warn(e); }
  if (!S.prefs.shortcuts) S.prefs.shortcuts = { ...DEFAULT_SHORTCUTS };
  S.fav = new Set(S.prefs.favorites || []);
  if (typeof applyLang === 'function') applyLang();
  if (S.prefs.discogsToken) invoke('set_discogs_token', { token: S.prefs.discogsToken }).catch(() => {});
  await audio.init();
  invoke('app_info').then(i => { S.appInfo = i; }).catch(() => {});
  invoke('autostart_enabled').then(on => { S.autostart = on; }).catch(() => {});
  S.loud = await invoke('load_loudness').catch(() => ({}));
  S.analysis = await invoke('load_analysis').catch(() => ({}));
  songCols();
  applyEq();
  applyAudioPrefs();
  registerShortcuts();
  try { S.tracks = await invoke('load_library', { folders: S.prefs.folders }); } catch (e) { console.warn(e); }
  buildIndex();
  await migrateCacheNames();
  // Artist photos from before Wax told namesakes apart (Ghost the band ≠ Ghost the rapper)
  if (S.prefs.artistMatch !== 1) { await invoke('forget_artist_photos').catch(() => {}); S.prefs.artistMatch = 1; savePrefs(); }
  renderSidebar();
  setVolume(S.prefs.volume, S.prefs.muted);
  syncModeButtons();
  document.body.classList.toggle('big-cover', !!S.prefs.bigCover);
  if (S.prefs.sbMini) setSidebarMini(true);

  if (!restoreSession()) updateNowPlaying();
  syncPlayButton();

  go({ view: S.tracks.length ? 'browse' : 'local' });
  setLyricsWidth(S.prefs.lyricsWidth || 340);
  if (S.prefs.lyricsPanel) setLyricsPanel(true);
  flushPendingEmbeds();   // lyrics left pending from the previous session
  watchFolders();
  if (S.prefs.lfGenres) fetchArtistTags();
  discordSync();
  if (S.prefs.remote) remoteStart(false);
  if (S.prefs.phone) phoneStart();
  if (S.prefs.zoom && S.prefs.zoom !== 1) setZoom(S.prefs.zoom, false);
  // Library saved by an older version (without genres/ReplayGain): rescan
  // …or without the stars of the tags (read once)
  const first = S.tracks.find(t => !t.cue);
  if (S.prefs.folders.length && (!S.tracks.length || !('genres' in S.tracks[0]) || (first && !('rating' in first)))) rescan({ quiet: S.tracks.length > 0 });
})();
