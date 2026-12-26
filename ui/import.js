'use strict';
/* Wax — importing from iTunes and MusicBee (their library XML, src/itunes.rs): play counts,
   stars, loved songs and playlists, matched to Wax's files by path, or by artist and title when
   the music moved. Loaded after radio.js (uses its song index). */

async function importLibrary() {
  let r;
  try { r = await invoke('import_itunes'); } catch (e) { toast(`Couldn't read the library: ${e}`, 5000); return; }
  if (!r) return;
  const byPath = new Map(S.tracks.map((t, i) => [t.path.replace(/\//g, '\\').toLowerCase(), i]));
  const idx = songIndex();
  // Each imported song → a song of the library (or undefined)
  const match = r.tracks.map(t => byPath.get(t.path.replace(/\//g, '\\').toLowerCase()) ?? idx.get(songKey(t.artist, t.title)));
  const found = match.filter(i => i !== undefined).length;
  const plays = r.tracks.filter((t, k) => match[k] !== undefined && t.plays > 0).length;
  const stars = r.tracks.filter((t, k) => match[k] !== undefined && t.stars > 0).length;
  const loved = r.tracks.filter((t, k) => match[k] !== undefined && t.loved).length;
  const pls = r.playlists.map(p => ({ name: p.name, items: p.items.map(k => match[k]).filter(i => i !== undefined) })).filter(p => p.items.length);
  if (!found) { toast(`None of the ${plural(r.tracks.length, 'song', 'songs')} in that file are in your library`, 5000); return; }
  const box = (id, n, label, on = true) => `<label class="imp-row"><input type="checkbox" id="${id}" ${n && on ? 'checked' : ''} ${n ? '' : 'disabled'}><span>${label}</span><b>${n}</b></label>`;
  dialog(`<h2>Import from ${esc(r.source === 'iTunes' ? 'iTunes' : 'iTunes / MusicBee')}</h2>
    <p class="sub">${plural(found, 'song', 'songs')} of ${r.tracks.length} found in your library (by file, or by artist and title).</p>
    <div class="imp">
      ${box('imp-plays', plays, 'Play counts <span class="sub">(the higher count wins)</span>')}
      ${box('imp-stars', stars, 'Star ratings <span class="sub">(songs you haven\'t rated in Wax)</span>')}
      ${box('imp-loved', loved, 'Loved songs → Your Favorites')}
      ${box('imp-pls', pls.length, `Playlists <span class="sub">${esc(pls.slice(0, 4).map(p => p.name).join(', '))}${pls.length > 4 ? '…' : ''}</span>`)}
    </div>
    <div class="btns"><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="ok">Import</button></div>`, 'wide');
  modalBg.onclick = e => {
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'cancel' || e.target === modalBg) { closeDialog(); return; }
    if (b !== 'ok') return;
    const on = id => $(`#${id}`)?.checked;
    const pr = S.prefs, R = (pr.ratings ||= {}), done = [];
    const rated = [];
    r.tracks.forEach((t, k) => {
      const i = match[k]; if (i === undefined) return;
      const p = S.tracks[i].path;
      if (on('imp-plays') && t.plays > (pr.plays[p] || 0)) pr.plays[p] = t.plays;
      if (on('imp-stars') && t.stars > 0 && !(R[p] > 0)) { R[p] = t.stars; rated.push({ path: p, stars: t.stars }); }
      if (on('imp-loved') && t.loved) S.fav.add(p);
    });
    if (on('imp-plays')) done.push('play counts');
    if (on('imp-stars')) { done.push(plural(rated.length, 'rating', 'ratings')); if (pr.writeRatings && rated.length) writeRatingsToFiles(rated); }
    if (on('imp-loved')) { pr.favorites = [...S.fav]; done.push('favorites'); }
    if (on('imp-pls')) {
      for (const p of pls) pr.playlists.push({ id: Date.now().toString(36) + pr.playlists.length, name: p.name, tracks: [...new Set(p.items.map(i => S.tracks[i].path))], created: Date.now(), description: 'Imported' });
      done.push(plural(pls.length, 'playlist', 'playlists'));
      renderSidebar();
    }
    savePrefs(); closeDialog(); Stats.dirty = true; rerender();
    toast(done.length ? `Imported: ${done.join(', ')}` : 'Nothing imported', 4000);
  };
}
addActions({ 'import-library': () => importLibrary() });
