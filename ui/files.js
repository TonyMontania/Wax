'use strict';
/* Wax — writing tags (album info from MusicBrainz, Deezer, iTunes, Discogs), organizing files with patterns (and undo),
   M3U playlists. Loaded after app.js (uses its globals); the tag editor itself is in tagger.js. */

/* ───────────── Writing tags (+ album info) ───────────── */
function dialog(html, cls = '') {
  modalBg.innerHTML = `<div class="dlg ${cls}">${html}</div>`;
  modalBg.classList.add('open');
  return $('.dlg', modalBg);
}
const closeDialog = () => { modalBg.classList.remove('open'); modalBg.onclick = null; modalBg.onkeydown = null; };

// The tag editor (editTags) is in tagger.js

// Writes tags; if they touch the playing track, it is reloaded at the same position
async function writeTags(ups) {
  const cur = S.tracks[P.current];
  const touchesCur = cur && ups.some(u => u.path === cur.path);
  const pos = audio.currentTime, wasPlaying = !audio.paused;
  if (touchesCur && audio.mode === 'rust') invoke('audio_stop');
  toast('Saving tags…', 30000);
  try {
    const r = await invoke('write_tags', { updates: ups });
    for (const t of r.tracks) { const i = S.byPath.get(t.path); if (i !== undefined) S.tracks[i] = t; }
    buildIndex(); coverP.clear();
    toast(r.errors.length ? `Saved with ${r.errors.length} errors: ${r.errors[0]}` : plural(r.tracks.length, 'song updated', 'songs updated'), r.errors.length ? 5000 : 2600);
  } catch (e) { toast("Couldn't save: " + e, 5000); }
  if (touchesCur) audio.load(S.tracks[S.byPath.get(cur.path)] || cur, { autoplay: wasPlaying, startAt: pos, gainDb: gainFor(cur) });
  updateNowPlaying(); rerender(); syncNext();
}

// Album info from MusicBrainz, Deezer, iTunes and Discogs (src/albuminfo.rs): all are asked at
// once, so the tags can be filled in when one of them is down
const INFO_SOURCES = { musicbrainz: 'MusicBrainz', discogs: 'Discogs', deezer: 'Deezer', itunes: 'Apple Music' };
async function albumInfo(idxs) {
  const ts = idxs.map(i => S.tracks[i]);
  const a = S.albumMap.get(albumKeyOf(ts[0]));
  const albumTracks = a.tracks.map(i => S.tracks[i]);
  const closeBtn = `<div class="btns"><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Close</button></div>`;
  let d = dialog(`<h2>Album info</h2><p class="sub">Searching for "${esc(a.title)}" by ${esc(a.artist)} on ${Object.values(INFO_SOURCES).filter(n => n !== 'Discogs' || S.prefs.discogsToken).join(', ')}…</p><div class="ly-status"><span class="spin"></span></div>`, 'wide');
  modalBg.onclick = e => { if (e.target === modalBg || e.target.closest('[data-d="cancel"]')) closeDialog(); };
  const discogs = S.prefs.discogsToken || null;
  const r = await invoke('album_search', { artist: a.albumArtist || a.artist, album: a.title, discogs }).catch(e => ({ releases: [], failed: [['all', String(e)]] }));
  if (!modalBg.classList.contains('open')) return;
  const failedNote = r.failed.length ? `<p class="sub info-failed">${r.failed.map(([s, why]) => `${esc(INFO_SOURCES[s] || s)}: ${esc(why)}`).join(' · ')}</p>` : '';
  if (!r.releases.length) { d.innerHTML = `<h2>Album info</h2><p class="sub">"${esc(a.title)}" wasn't found.</p>${failedNote}${closeBtn}`; return; }
  const n = albumTracks.length, order = Object.keys(INFO_SOURCES);
  // The ones with as many songs as yours first; then by source
  const rels = r.releases.map((x, k) => ({ ...x, k })).sort((x, y) => (x.tracks && y.tracks ? Math.abs(x.tracks - n) - Math.abs(y.tracks - n) : (x.tracks ? -1 : 0) + (y.tracks ? 1 : 0)) || order.indexOf(x.source) - order.indexOf(y.source) || x.k - y.k);
  d.innerHTML = `<h2>Choose the release</h2><p class="sub">Your album has ${plural(n, 'song', 'songs')}.</p>${failedNote}
    <div class="mb-list">${rels.map(x => `<div class="mb-rel" data-rel="${x.k}">${x.thumb ? `<img class="mb-th" src="${esc(x.thumb)}" alt="">` : '<span class="mb-th"></span>'}<div class="grow"><div><b>${esc(x.title)}</b> — ${esc(x.artist)}</div>
      <div class="m"><span class="src src-${x.source}">${INFO_SOURCES[x.source]}</span> ${[x.date, x.country, x.format, x.tracks ? plural(x.tracks, 'track', 'tracks') : ''].filter(Boolean).map(esc).join(' · ')}${x.tracks === n ? ' <span class="ok">✓ matches</span>' : ''}</div></div></div>`).join('')}</div>
    <div class="btns"><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button></div>`;
  modalBg.onclick = async e => {
    if (e.target === modalBg || e.target.closest('[data-d="cancel"]')) { closeDialog(); return; }
    const k = e.target.closest('[data-rel]')?.dataset.rel; if (k == null) return;
    const rel = r.releases[+k];
    d.innerHTML = `<h2>${esc(INFO_SOURCES[rel.source])}</h2><div class="ly-status"><span class="spin"></span></div>`;
    let info;
    try { info = await invoke('album_release', { source: rel.source, id: rel.id, discogs }); } catch (err) { d.innerHTML = `<h2>${esc(INFO_SOURCES[rel.source])}</h2><p class="sub">${esc(String(err))}</p>${closeBtn}`; return; }
    // Match by disc + track number; when numbers are missing, by order
    const hasNums = albumTracks.every(t => t.trackNo > 0);
    const pairs = albumTracks.map((t, k2) => [t, hasNums ? info.tracks.find(m => m.number === t.trackNo && m.disc === (t.discNo || 1)) || info.tracks.find(m => m.number === t.trackNo) : info.tracks[k2]]);
    const multiDisc = new Set(info.tracks.map(t => t.disc)).size > 1;
    d.innerHTML = `<h2>${esc(info.title)}</h2><p class="sub"><span class="src src-${info.source}">${INFO_SOURCES[info.source]}</span> ${esc(info.artist)}${info.year ? ' · ' + info.year : ''}${info.label ? ' · ' + esc(info.label) : ''}${info.genres.length ? ' · ' + esc(info.genres.join(', ')) : ''}</p>
      <div class="mb-map">${pairs.map(([t, m]) => `<div class="mb-row ${m ? '' : 'miss'}"><span class="o">${esc(t.title)}</span><span class="arr">→</span><span class="nw">${m ? `${m.number}. ${esc(m.title)}${m.artist !== info.artist ? ` <i>— ${esc(m.artist)}</i>` : ''}` : 'no match'}</span></div>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="mb-genres" ${info.genres.length ? 'checked' : 'disabled'}> Apply genres (${esc(info.genres.join(', ') || 'none')})</label>
      <div class="btns"><button class="btn btn-ghost" data-d="back">Other releases</button><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="apply">Apply to ${plural(pairs.filter(p => p[1]).length, 'song', 'songs')}</button></div>`;
    modalBg.onclick = ev => {
      if (ev.target === modalBg || ev.target.closest('[data-d="cancel"]')) { closeDialog(); return; }
      if (ev.target.closest('[data-d="back"]')) { albumInfo(idxs); return; }
      if (!ev.target.closest('[data-d="apply"]')) return;
      const genres = $('#mb-genres')?.checked ? info.genres : null;
      closeDialog();
      writeTags(pairs.filter(p => p[1]).map(([t, m]) => ({
        path: t.path, title: m.title, artist: m.artist, artists: m.artists.length > 1 ? m.artists : null,
        album: info.title, albumArtist: info.artist, trackNo: m.number, discNo: multiDisc ? m.disc : (t.discNo || null), year: info.year || null,
        genres,
      })));
    };
  };
}

/* ───────────── File organizer ───────────── */
// {folder} = the file's current folders below the artist folder (e.g. "Singles\Song"), so the
// default only renames files and never changes how the user arranged their folders.
const DEFAULT_PATTERN = '{artist}\\{folder}\\{track} - {title}';
const PATTERN_VARS = ['artist', 'folder', 'album', 'track', 'disc', 'title', 'year'];
const BUILTIN_PATTERNS = [
  { name: 'Rename only (keep folders)', pattern: DEFAULT_PATTERN, builtin: true },
  { name: 'Artist \\ Album', pattern: '{artist}\\{album}\\{track} - {title}', builtin: true },
  { name: 'Artist \\ Year - Album', pattern: '{artist}\\{year} - {album}\\{track} - {title}', builtin: true },
];
const patternPresets = () => [...BUILTIN_PATTERNS, ...(S.prefs.patternPresets || [])];
const patternOptions = cur => {
  const list = patternPresets();
  return (list.some(x => x.pattern === cur) ? '' : `<option value="${esc(cur)}" selected>Custom: ${esc(cur)}</option>`)
    + list.map(x => `<option value="${esc(x.pattern)}" ${x.pattern === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
};
const SEP = navigator.userAgent.includes('Windows') ? '\\' : '/';   // between folders, on this system
const safeName = s => String(s ?? '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').trim() || '_';
function rootOf(path) {
  const lp = path.toLowerCase();
  return S.prefs.folders.map(f => f.replace(/[\\/]+$/, '')).filter(f => lp.startsWith(f.toLowerCase() + '\\') || lp.startsWith(f.toLowerCase() + '/')).sort((a, b) => b.length - a.length)[0];
}
function targetPath(t, pattern) {
  const root = rootOf(t.path); if (!root) return null;
  const ext = t.path.match(/\.[^.\\/]+$/)?.[0] || '';
  const a = S.albumMap.get(albumKeyOf(t));
  const multi = a && new Set(a.tracks.map(i => S.tracks[i].discNo || 1)).size > 1;
  const fa0 = folderArtistOf(t), fa = fa0 && !fa0.album ? fa0 : null;   // organizing only follows real artist folders
  const dirs = fa ? t.path.slice(fa.dir.length + 1).split(/[\\/]/).slice(0, -1) : [];
  const vals = {
    artist: fa?.name || t._owner || t.albumArtist || t.artist, album: t.album, title: t.title,
    folder: dirs.length ? dirs.join('\u0001') : t.album,  // \u0001 = folder break, split below
    track: t.trackNo ? (multi ? `${t.discNo || 1}-` : '') + String(t.trackNo).padStart(2, '0') : '', disc: t.discNo || 1, year: t.year || '',
  };
  const rel = pattern.split(/[\\/]/).flatMap(seg => seg.replace(/\{([^}]+)\}/g, (_, k) => vals[k.toLowerCase()] ?? '').split('\u0001'))
    .map(seg => safeName(seg.replace(/^\s*-\s*/, ''))).join(SEP);
  return `${root}${SEP}${rel}${ext}`;
}
function organize(idxs, pattern = S.prefs.organizePattern || DEFAULT_PATTERN) {
  const moves = [], seen = new Map(), clashes = [];
  for (const i of idxs) {
    const t = S.tracks[i], to = !t.cue && targetPath(t, pattern);
    if (!to || to.toLowerCase() === t.path.toLowerCase()) continue;
    const k = to.toLowerCase();
    if (seen.has(k)) { clashes.push(t.path); continue; }
    seen.set(k, t.path);
    moves.push({ from: t.path, to });
  }
  const short = p => { const r = rootOf(p); return r ? p.slice(r.length + 1) : p; };
  const d = dialog(`<h2>Organize files</h2>
    <div class="pat-pick"><select class="sel" id="org-pat">${patternOptions(pattern)}</select><code>${esc(pattern)}</code></div>
    <p class="sub">${moves.length ? plural(moves.length, 'file will be moved', 'files will be moved') : 'Everything already matches this pattern'}${clashes.length ? ` · ${clashes.length} skipped (same destination)` : ''}. The .lrc files and the covers of folders left empty are moved too.</p>
    ${moves.length ? `<div class="mb-map">${moves.slice(0, 300).map(m => `<div class="mb-row"><span class="o">${esc(short(m.from))}</span><span class="arr">→</span><span class="nw">${esc(short(m.to))}</span></div>`).join('')}${moves.length > 300 ? `<div class="sub">… and ${moves.length - 300} more</div>` : ''}</div>` : ''}
    <div class="btns"><button class="btn btn-ghost" data-d="edit">Edit patterns…</button><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="go" ${moves.length ? '' : 'disabled'}>Move files</button></div>`, 'wide');
  $('#org-pat', d).onchange = e => organize(idxs, e.target.value);
  modalBg.onclick = async e => {
    if (e.target === modalBg || e.target.closest('[data-d="cancel"]')) { closeDialog(); return; }
    if (e.target.closest('[data-d="edit"]')) { patternEditor(pattern, pat => organize(idxs, pat)); return; }
    if (!e.target.closest('[data-d="go"]') || !moves.length) return;
    if (pattern !== S.prefs.organizePattern) { S.prefs.organizePattern = pattern; savePrefs(); }
    closeDialog();
    const r = await runMoves(moves);
    if (!r) return;
    // Kept so it can be undone (app menu)
    if (r.moved.length) { S.prefs.lastOrganize = { when: Date.now(), moves: r.moved.map(([from, to]) => ({ from, to })) }; savePrefs(); }
    toast(r.errors.length ? `${r.moved.length} moved, ${r.errors.length} failed: ${r.errors[0]}` : plural(r.moved.length, 'file organized', 'files organized') + ' · it can be undone from the ··· menu', 5000);
  };
}

// Moves files and updates everything that points at them (playlists, favorites, history…)
async function runMoves(moves) {
    const cur = S.tracks[P.current], pos = audio.currentTime, wasPlaying = !audio.paused;
    toast('Moving files…', 60000);
    let r;
    try { r = await invoke('organize_files', { moves, roots: S.prefs.folders }); } catch (err) { toast('Error: ' + err, 5000); return null; }
    const map = new Map(r.moved);
    const fix = p => map.get(p) || p;
    const pr = S.prefs;
    for (const pl of pr.playlists) pl.tracks = pl.tracks.map(fix);
    pr.favorites = (pr.favorites || []).map(fix); S.fav = new Set(pr.favorites);
    pr.ratings = Object.fromEntries(Object.entries(pr.ratings || {}).map(([k, v]) => [fix(k), v]));
    pr.disliked = Object.fromEntries(Object.entries(pr.disliked || {}).map(([k, v]) => [fix(k), v]));
    pr.plays = Object.fromEntries(Object.entries(pr.plays).map(([k, v]) => [fix(k), v]));
    pr.pendingEmbeds = Object.fromEntries(Object.entries(pr.pendingEmbeds || {}).map(([k, v]) => [fix(k), v]));
    if (pr.last) pr.last = fix(pr.last);
    S.loud = Object.fromEntries(Object.entries(S.loud).map(([k, v]) => [fix(k), v]));
    Stats.dirty = true;
    savePrefs();
    await rescan({ quiet: true, moved: map });
    if (cur && map.has(cur.path)) {
      const ni = S.byPath.get(map.get(cur.path));
      if (ni !== undefined) { P.current = ni; audio.load(S.tracks[ni], { autoplay: wasPlaying, startAt: pos, gainDb: gainFor(S.tracks[ni]) }); }
    }
    return r;
}

// Pattern editor: edit the pattern, preview it on a real song and keep named presets.
// `done(pattern)` runs after "Use pattern" (it also becomes the default pattern).
function patternEditor(start, done) {
  let pat = start;
  const sample = S.tracks[P.current] || S.tracks.find(t => folderArtistOf(t) && !folderArtistOf(t).album) || S.tracks[0];
  const preview = () => {
    if (!sample) return '';
    const to = targetPath(sample, pat), r = rootOf(sample.path);
    return to && r ? to.slice(r.length + 1) : '';
  };
  const draw = () => {
    const d = dialog(`<h2>Organize pattern</h2>
      <p class="sub">{folder} keeps the folders each file is in now (e.g. Singles); {album} rebuilds them from the tags. Use \\ to separate folders.</p>
      <div class="form one"><label><span>Pattern</span><input id="pat-in" value="${esc(pat)}" spellcheck="false"></label></div>
      <div class="pat-vars">${PATTERN_VARS.map(v => `<button class="chip" data-v="${v}">{${v}}</button>`).join('')}</div>
      ${sample ? `<p class="sub pat-ex">Example: <span id="pat-ex">${esc(preview())}</span></p>` : ''}
      <h3 class="pat-h">Presets</h3>
      <div class="mb-list pat-list">${patternPresets().map((x, i) => `<div class="pat-row ${x.pattern === pat ? 'on' : ''}" data-p="${i}"><div class="grow"><div>${esc(x.name)}</div><code>${esc(x.pattern)}</code></div>${x.builtin ? '' : `<button class="ib" data-del="${i}" title="Delete preset">${ic('x', 16)}</button>`}</div>`).join('')}</div>
      <div class="btns"><input class="txt" id="pat-name" placeholder="Preset name" spellcheck="false"><button class="btn btn-ghost" data-d="save-preset">Save as preset</button><span class="grow"></span>
        <button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="ok">Use pattern</button></div>`, 'wide');
    const inp = $('#pat-in', d);
    inp.oninput = () => { pat = inp.value; const ex = $('#pat-ex', d); if (ex) ex.textContent = preview(); };
    modalBg.onkeydown = e => { if (e.key === 'Escape') closeDialog(); };
    modalBg.onclick = e => {
      const v = e.target.closest('[data-v]')?.dataset.v;
      if (v) {   // insert the variable at the cursor
        const a = inp.selectionStart ?? pat.length, b = inp.selectionEnd ?? a;
        pat = pat.slice(0, a) + `{${v}}` + pat.slice(b); draw();
        const n = $('#pat-in', modalBg); n.focus(); n.setSelectionRange(a + v.length + 2, a + v.length + 2);
        return;
      }
      const del = e.target.closest('[data-del]')?.dataset.del;
      if (del !== undefined) {
        const own = S.prefs.patternPresets || [];
        own.splice(+del - BUILTIN_PATTERNS.length, 1); S.prefs.patternPresets = own; savePrefs(); draw(); return;
      }
      const row = e.target.closest('[data-p]');
      if (row) { pat = patternPresets()[+row.dataset.p].pattern; draw(); return; }
      const b = e.target.closest('[data-d]')?.dataset.d;
      if (b === 'cancel' || e.target === modalBg) { closeDialog(); return; }
      if (b === 'save-preset') {
        const name = $('#pat-name', d).value.trim();
        if (!name) { toast('Give the preset a name'); $('#pat-name', d).focus(); return; }
        if (!/\{title\}/i.test(pat)) { toast('The pattern needs {title} so files keep distinct names'); return; }
        const own = (S.prefs.patternPresets || []).filter(x => x.name.toLowerCase() !== name.toLowerCase());
        own.push({ name, pattern: pat.trim() }); S.prefs.patternPresets = own; savePrefs();
        toast(`Preset "${name}" saved`); draw(); return;
      }
      if (b === 'ok') {
        if (!/\{title\}/i.test(pat)) { toast('The pattern needs {title} so files keep distinct names'); return; }
        S.prefs.organizePattern = pat.trim(); savePrefs(); closeDialog();
        done?.(S.prefs.organizePattern);
      }
    };
  };
  draw();
}

/* ───────────── M3U playlists ───────────── */
async function exportM3U(id) {
  const pl = S.prefs.playlists.find(p => p.id === id); if (!pl) return;
  const entries = pl.tracks.map(p => S.tracks[S.byPath.get(p)]).filter(t => t && !t.cue).map(t => ({ path: t.path, title: t.title, artist: t.artist, duration: t.duration || 0 }));
  try { const out = await invoke('export_m3u', { name: pl.name, entries }); if (out) toast(`Playlist exported: ${out}`, 4000); }
  catch (e) { toast("Couldn't export: " + e, 4000); }
}
async function importM3U() {
  let r;
  try { r = await invoke('import_m3u'); } catch (e) { toast("Couldn't read the playlist: " + e, 4000); return; }
  if (!r) return;
  const lower = new Map(S.tracks.map(t => [t.path.toLowerCase(), t.path]));
  const found = r.paths.map(p => lower.get(p.toLowerCase())).filter(Boolean);
  if (!found.length) { toast('None of the songs in that playlist are in your library', 4000); return; }
  const pl = { id: Date.now().toString(36), name: r.name, tracks: found, created: Date.now() };
  S.prefs.playlists.push(pl); savePrefs(); renderSidebar();
  go({ view: 'playlist', arg: pl.id });
  const miss = r.paths.length - found.length;
  toast(miss ? `Imported ${found.length} songs (${miss} aren't in your library)` : `Playlist imported: ${found.length} songs`, 4000);
}

/* ───────────── Reduce size: high-resolution FLAC → CD quality (src/shrink.rs) ───────────── */
const flacsOf = a => a.tracks.map(i => S.tracks[i]).filter(t => !t.cue && /\.flac$/i.test(t.path)).map(t => t.path);
const qualitiesOf = list => [...new Set(list.map(x => `${x.bits}-bit / ${x.rate / 1000} kHz`))].join(', ');
async function reduceSize(a) {
  if (busy()) return;
  toast('Looking at the files…');
  const list = await invoke('shrink_info', { paths: flacsOf(a) }).catch(() => []);
  if (!list.length) { toast("There's nothing to reduce: only FLAC songs above CD quality can be made smaller without a difference you'd hear", 6000); return; }
  const sum = k => list.reduce((n, x) => n + x[k], 0), size = sum('size'), after = sum('after');
  dialog(`<h2>Reduce size</h2><p class="one">${esc(a.title)}</p>
    <div class="shr"><span>Now</span><i><b style="width:100%"></b></i><span>${fmtSize(size)}</span><span class="sub">${qualitiesOf(list)}</span>
      <span>After</span><i><b style="width:${Math.round(after / size * 100)}%"></b></i><span>≈ ${fmtSize(after)}</span><span class="sub">16-bit / 44.1 kHz</span></div>
    <p><span>${plural(list.length, 'song', 'songs')}</span> · <b>${`About ${fmtSize(size - after)} less`}</b></p>
    <p class="sub">They stay FLAC, in CD quality, with the same name, tags, cover and lyrics. Each new file is checked before replacing the old one.</p>
    <p class="sub">The originals go to the Recycle Bin: the space is freed when you empty it, and after that there's no way back.</p>
    <div class="btns"><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="go">Reduce</button></div>`);
  modalBg.onclick = e => {
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'cancel' || e.target === modalBg) closeDialog();
    else if (b === 'go') { closeDialog(); runReduce(list.map(x => x.path)); }
  };
}
async function runReduce(paths) {
  if (busy()) return;
  const task = startTask('Reducing size'), left = [...paths], errors = [];
  let done = 0, saved = 0;
  task.update(0, paths.length);
  const work = async () => {
    while (left.length && !task.cancelled) {   // cancelling lets the songs already started finish
      const p = left.shift();
      try { saved += await invoke('shrink_song', { path: p }); }
      catch (e) { errors.push(`${p.split(/[\\/]/).pop()}: ${e}`); }
      task.update(++done, paths.length);
    }
  };
  await Promise.all([work(), work()]);
  await rescan({ quiet: true });
  if (route.view === 'reduce') rerender();
  const msg = `${plural(done - errors.length, 'song reduced', 'songs reduced')} · ${fmtSize(saved)} less`;
  if (errors.length) console.warn('reduce size', errors);
  const all = errors.length ? `${msg} · ${plural(errors.length, 'song stayed as it was', 'songs stayed as they were')} (${errors[0]})` : msg;
  if (Task.cur === task) task.finish(all, 9000); else toast(all, 9000);
}

// The whole library: every album that can take less, the biggest savings first
const Reduce = { seen: new Map(), picked: new Set(), run: 0 };   // seen: album → { sig, list }
const reduceSig = a => a.tracks.reduce((n, i) => n + (S.tracks[i].size || 0), 0);
function reduceRows() {
  return S.albums.map(a => {
    const got = Reduce.seen.get(a.key); if (!got || got.sig !== reduceSig(a) || !got.list.length) return null;
    const sum = k => got.list.reduce((n, x) => n + x[k], 0);
    return { a, list: got.list, size: sum('size'), after: sum('after'), saves: sum('size') - sum('after') };
  }).filter(Boolean).sort((x, y) => y.saves - x.saves);
}
VIEWS.reduce = () => {
  setTimeout(reduceScan);
  return `<div class="page-h"><h1>Reduce size</h1></div>
    <p class="sub">Albums above CD quality, turned into 16-bit / 44.1 kHz FLAC. They keep their names, tags, covers and lyrics.</p>
    <div class="row red-top"><span id="red-sum"></span><span class="grow"></span><span class="sub" id="red-prog"></span>
      <button class="btn btn-ghost btn-sm" data-action="reduce-all">Select all</button><button class="btn btn-green btn-sm" data-action="reduce-go" id="red-go">Reduce…</button></div>
    <div id="red-list"></div>`;
};
function paintReduce(scanning) {
  const box = $('#red-list'); if (!box) return;
  const rows = reduceRows();
  Reduce.picked = new Set(rows.filter(r => Reduce.picked.has(r.a.key)).map(r => r.a.key));
  box.innerHTML = rows.map(r => `<label class="red-r"><input type="checkbox" data-red="${esc(r.a.key)}" ${Reduce.picked.has(r.a.key) ? 'checked' : ''}>
      <span class="red-n"><b>${esc(r.a.title)}</b><span class="sub">${esc(r.a.artist)}</span></span><span class="sub red-c">${plural(r.list.length, 'song', 'songs')}</span>
      <span class="sub">${qualitiesOf(r.list)}</span><span>${fmtSize(r.size)} → ≈ ${fmtSize(r.after)}</span><b class="red-s">−${fmtSize(r.saves)}</b></label>`).join('')
    || (scanning ? '' : `<div class="empty"><div class="big-ic">${ic('note', 80)}</div><h2>Nothing to reduce</h2><p>No FLAC in your library is above CD quality.</p></div>`);
  paintReduceSum(rows);
}
function paintReduceSum(rows = reduceRows()) {
  const on = rows.filter(r => Reduce.picked.has(r.a.key)), list = on.length ? on : rows, saves = list.reduce((n, r) => n + r.saves, 0);
  $('#red-sum').innerHTML = rows.length ? `<span>${on.length ? plural(on.length, 'album selected', 'albums selected') : plural(rows.length, 'album', 'albums')}</span> · <b>${`About ${fmtSize(saves)} less`}</b>` : '';
  $('#red-go').disabled = !on.length;
}
async function reduceScan() {
  const run = ++Reduce.run, here = () => run === Reduce.run && route.view === 'reduce' && $('#red-list');
  const left = S.albums.filter(a => Reduce.seen.get(a.key)?.sig !== reduceSig(a)), total = left.length;
  let done = 0, painted = 0;
  paintReduce(total > 0);
  const work = async () => {
    while (left.length && here()) {
      const a = left.shift(), sig = reduceSig(a), paths = flacsOf(a);
      const list = paths.length ? await invoke('shrink_info', { paths }).catch(() => []) : [];
      Reduce.seen.set(a.key, { sig, list });
      if (!here()) return;
      $('#red-prog').textContent = ++done < total ? `Looking at the files… ${done} of ${total}` : '';
      if (list.length && performance.now() - painted > 700) { painted = performance.now(); paintReduce(true); }
    }
  };
  await Promise.all([work(), work(), work()]);
  if (here()) paintReduce(false);
}
view.addEventListener('change', e => {
  const k = e.target.dataset?.red; if (!k) return;
  if (e.target.checked) Reduce.picked.add(k); else Reduce.picked.delete(k);
  paintReduceSum();
});
addActions({
  'reduce-all': () => {
    const rows = reduceRows();
    Reduce.picked = Reduce.picked.size === rows.length ? new Set() : new Set(rows.map(r => r.a.key));
    paintReduce(true);
  },
  'reduce-go': async () => {
    if (busy()) return;
    const on = reduceRows().filter(r => Reduce.picked.has(r.a.key)); if (!on.length) return;
    const size = on.reduce((n, r) => n + r.size, 0), saves = on.reduce((n, r) => n + r.saves, 0);
    if (!await confirmBox(`Reduce ${plural(on.length, 'album', 'albums')}?`, `About ${fmtSize(saves)} less. The originals (${fmtSize(size)}) go to the Recycle Bin, and the space is freed when you empty it. If they don't fit there, Windows deletes the oldest files in it for good: with many albums, do a few at a time.`, 'Reduce')) return;
    Reduce.picked.clear();
    runReduce(on.flatMap(r => r.list.map(x => x.path)));
  },
});

/* ───────────── Backup (src/backup.rs) ───────────── */
const today = () => new Date().toLocaleDateString('sv');   // 2026-12-30
const Backup = { dir: '' };
function backupRows() {
  const p = S.prefs;
  if (!Backup.dir) invoke('backup_folder', { dir: p.backupDir || null }).then(d => { Backup.dir = d; const el = $('#bk-dir'); if (el) el.textContent = d; }).catch(() => {});
  return setRow('Backup', 'Playlists, favorites, stars, plays, settings and images, in one file. Keep it private: it includes your Last.fm connection. Your music isn\'t in it.', `<button class="btn btn-ghost btn-sm" data-action="backup-save">Save a backup…</button> <button class="btn btn-ghost btn-sm" data-action="backup-restore">Restore…</button>`)
    + setRow('Weekly automatic backup', `<span>${p.backupAt ? `Last one: ${new Date(p.backupAt).toLocaleDateString()}` : 'None yet'}</span> · <code id="bk-dir">${esc(Backup.dir)}</code>`, `<button class="btn btn-ghost btn-sm" data-action="backup-dir">Change folder…</button> ${sw('autoBackup', true)}`);
}
async function autoBackup() {
  if (S.prefs.autoBackup === false || !S.tracks.length || Date.now() - (S.prefs.backupAt || 0) < 7 * 864e5) return;
  await flushPrefs();
  try { await invoke('backup_auto', { dir: S.prefs.backupDir || null, day: today() }); S.prefs.backupAt = Date.now(); savePrefs(); rerenderSettings(); }
  catch (e) { toast(`The automatic backup failed: ${e}`, 8000); }
}
setTimeout(autoBackup, 15000); setInterval(autoBackup, 36e5);
addActions({
  'backup-save': async () => {
    await flushPrefs();
    try { const to = await invoke('backup_save', { day: today() }); if (to) toast(`Backup saved: ${to}`, 6000); }
    catch (e) { toast(`The backup couldn't be saved: ${e}`, 8000); }
  },
  'backup-dir': async () => {
    const dir = await invoke('pick_dir', { title: 'Folder for automatic backups' }).catch(() => null); if (!dir) return;
    S.prefs.backupDir = dir; S.prefs.backupAt = 0; Backup.dir = ''; savePrefs(); autoBackup(); rerenderSettings();
  },
  'backup-restore': async () => {
    if (!await confirmBox('Restore a backup?', 'Your playlists, favorites, stars, plays and settings become the ones in the backup, and Wax restarts. What you have now is saved first, in the automatic backups folder.', 'Choose the backup…')) return;
    await flushPrefs();
    try { if (await invoke('backup_restore', { dir: S.prefs.backupDir || null, day: today() })) await invoke('restart_app'); }
    catch (e) { toast(`The backup couldn't be restored: ${e}`, 8000); }
  },
});
