'use strict';
/* Wax — syncing a phone, an SD card or a USB stick: pick playlists (and/or favorites, or the
   whole library); each sync copies only what's new or changed (converted to MP3 if asked),
   writes the playlists as .m3u8 and removes what Wax put there before and isn't selected
   anymore. Files that Wax didn't put there are never touched. Loaded after app.js. */

function syncSelection(cfg) {
  const lists = [];
  if (cfg.all) lists.push({ name: 'Library', idxs: S.tracks.map((_, i) => i), m3u: false });
  if (cfg.favorites) lists.push({ name: 'Your Favorites', idxs: S.tracks.map((t, i) => S.fav.has(t.path) ? i : -1).filter(i => i >= 0), m3u: true });
  for (const pl of S.prefs.playlists) {
    if (!cfg.playlists.includes(pl.id)) continue;
    if (pl.smart) refreshSmart(pl.id);
    lists.push({ name: pl.name, idxs: pl.tracks.map(p => S.byPath.get(p)).filter(i => i !== undefined), m3u: true });
  }
  return lists;
}

async function syncDevice() {
  if (busy()) return;
  const cfg = { dest: '', all: false, favorites: true, playlists: [], mp3: '', onlyLossless: true, prune: true, ...(S.prefs.sync || {}) };
  const row = (id, label, n, on) => `<label class="sy-row"><input type="checkbox" data-sy="${esc(id)}" ${on ? 'checked' : ''}><span>${label}</span><b>${n}</b></label>`;
  const d = dialog(`<h2>Sync a device</h2>
    <p class="sub">A phone that shows up as a drive, an SD card or a USB stick. Each time, only what's new or changed is copied, and what Wax put there before and you unselected is removed. Other files are never touched.</p>
    <div class="form one"><label><span>Folder on the device</span><div class="pick"><input id="sy-dest" value="${esc(cfg.dest)}" placeholder="E:\\Music" spellcheck="false"><button class="btn btn-ghost btn-sm" data-d="pick">Choose…</button></div></label></div>
    <div class="sy-list">
      ${row('all', '<b>The whole library</b>', S.tracks.length, cfg.all)}
      ${row('fav', 'Your Favorites', S.fav.size, cfg.favorites)}
      ${S.prefs.playlists.map(p => row(p.id, `${ic(p.smart ? 'smart' : 'playlist', 14)} ${esc(p.name)}`, p.tracks.length, cfg.playlists.includes(p.id))).join('')}
    </div>
    <div class="pat-pick"><span>Format</span><select class="sel" id="sy-fmt">${[['', 'Keep the original files'], ['320', 'Convert to MP3 · 320 kbps'], ['256', 'Convert to MP3 · 256 kbps'], ['192', 'Convert to MP3 · 192 kbps'], ['128', 'Convert to MP3 · 128 kbps']].map(([v, l]) => `<option value="${v}" ${v === cfg.mp3 ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="chk inline"><input type="checkbox" id="sy-lossless" ${cfg.onlyLossless ? 'checked' : ''}> Only lossless files</label></div>
    <label class="chk"><input type="checkbox" id="sy-prune" ${cfg.prune ? 'checked' : ''}> Remove songs that aren't selected anymore</label>
    <p class="sy-sum" id="sy-sum"></p>
    <div class="btns"><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="go">Sync</button></div>`, 'wide');
  const read = () => {
    const on = id => $(`[data-sy="${CSS.escape(id)}"]`, d)?.checked;
    return { dest: $('#sy-dest', d).value.trim().replace(/[\\/]+$/, ''), all: on('all'), favorites: on('fav'), playlists: S.prefs.playlists.filter(p => on(p.id)).map(p => p.id),
      mp3: $('#sy-fmt', d).value, onlyLossless: $('#sy-lossless', d).checked, prune: $('#sy-prune', d).checked };
  };
  const sum = () => {
    const songs = [...new Set(syncSelection(read()).flatMap(l => l.idxs))].filter(i => !S.tracks[i].cue);
    $('#sy-sum', d).textContent = `${plural(songs.length, 'song', 'songs')} · ${fmtSize(songs.reduce((s, i) => s + (S.tracks[i].size || 0), 0))} (before converting)`;
  };
  d.addEventListener('change', sum); sum();
  modalBg.onclick = async e => {
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'cancel' || e.target === modalBg) { closeDialog(); return; }
    if (b === 'pick') { const p = await invoke('pick_dir', { title: 'Sync to' }); if (p) { $('#sy-dest', d).value = p; } return; }
    if (b !== 'go') return;
    const c = read();
    if (!c.dest) { toast('Choose the folder on the device'); return; }
    S.prefs.sync = c; savePrefs(); closeDialog();
    await runSync(c);
  };
}
const fmtSize = b => b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`;

async function runSync(c) {
  const lists = syncSelection(c), mp3 = +c.mp3 || 0;
  const convert = t => mp3 && !/\.mp3$/i.test(t.path) && (!c.onlyLossless || LOSSLESS.test(t.path));
  const ext = t => convert(t) ? '.mp3' : (t.path.match(/\.[^.\\/]+$/)?.[0] || '');
  // Every song once, as Artist\Album\file; the playlists point at them
  const relOf = new Map(), items = [];
  for (const i of new Set(lists.flatMap(l => l.idxs))) {
    const t = S.tracks[i]; if (!t || t.cue) continue;
    const rel = `${safeName(t._owner || t.artist)}${SEP}${safeName(t.album)}${SEP}${t.path.split(/[\\/]/).pop().replace(/\.[^.]+$/, '')}${ext(t)}`;
    relOf.set(i, rel);
    items.push({ from: t.path, to: `${c.dest}${SEP}${rel}`, mp3: convert(t) ? mp3 : null });
  }
  const m3us = lists.filter(l => l.m3u).map(l => [`${safeName(l.name)}.m3u8`,
    '#EXTM3U\n' + l.idxs.filter(i => relOf.has(i)).map(i => `#EXTINF:${Math.round(S.tracks[i].duration || 0)},${S.tracks[i].artist} - ${S.tracks[i].title}\n${relOf.get(i)}`).join('\n') + '\n']);
  const task = startTask(`Syncing ${c.dest}`); task.kind = 'copy';
  const r = await invoke('copy_files', { items, m3u: null }).catch(e => ({ copied: 0, skipped: 0, errors: [String(e)] }));
  const f = await invoke('sync_finish', { root: c.dest, keep: [...relOf.values()], playlists: m3us, prune: c.prune }).catch(e => ({ removed: 0, errors: [String(e)] }));
  const errors = [...r.errors, ...f.errors];
  S.prefs.sync.last = Date.now(); savePrefs();
  task.finish(`Synced: ${plural(r.copied, 'song copied', 'songs copied')}${r.skipped ? ` · ${r.skipped} already there` : ''}${f.removed ? ` · ${f.removed} removed` : ''}${errors.length ? ` · ${errors.length} errors (${errors[0]})` : ''}`, 9000);
}
addActions({ 'sync-device': () => syncDevice() });
