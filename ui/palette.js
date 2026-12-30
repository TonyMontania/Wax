'use strict';
/* Wax — the command palette (Ctrl+K: every page, action, song, album, artist and playlist by
   typing), the interface zoom (Ctrl + / Ctrl − / Ctrl 0, Ctrl + wheel) and accessibility touches
   (names for icon buttons, a visible keyboard focus). Loaded after app.js. */

/* ───────────── Zoom ───────────── */
const ZOOMS = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.5, 1.75, 2];
function setZoom(z, say = true) {
  z = Math.min(2, Math.max(0.67, Math.round(z * 100) / 100));
  S.prefs.zoom = z; savePrefs();
  invoke('set_zoom', { scale: z }).catch(() => {});
  if (say) toast(`Zoom ${Math.round(z * 100)} %`);
}
const zoomStep = dir => {
  const cur = S.prefs.zoom || 1;
  setZoom(dir > 0 ? ZOOMS.find(z => z > cur + 0.001) ?? 2 : [...ZOOMS].reverse().find(z => z < cur - 0.001) ?? 0.67);
};
addEventListener('keydown', e => {
  if (!e.ctrlKey || e.altKey) return;
  if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { e.preventDefault(); zoomStep(1); }
  else if (e.key === '-' || e.code === 'NumpadSubtract') { e.preventDefault(); zoomStep(-1); }
  else if (e.key === '0' || e.code === 'Numpad0') { e.preventDefault(); setZoom(1); }
  else if (e.key.toLowerCase() === 'k' || (e.shiftKey && e.key.toLowerCase() === 'p')) { e.preventDefault(); openPalette(); }
}, true);
addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoomStep(e.deltaY < 0 ? 1 : -1); } }, { passive: false });

/* ───────────── Command palette ───────────── */
function paletteCommands() {
  const goTo = (label, r, keys = '') => ({ label, kind: 'Page', keys, run: () => go(r) });
  const t = S.tracks[P.current];
  return [
    goTo('Browse', { view: 'browse' }), goTo('Radio', { view: 'radio' }), goTo('Songs', { view: 'songs' }), goTo('Albums', { view: 'albums' }),
    goTo('Artists', { view: 'artists' }), goTo('Genres', { view: 'genres' }), goTo('Your Favorites', { view: 'favorites' }, 'liked loved'),
    goTo('Recently Played', { view: 'recent' }, 'history'), goTo('Folders', { view: 'folders' }), goTo('Local Files', { view: 'local' }, 'music folders'),
    goTo('Your Stats', { view: 'stats' }, 'statistics'), goTo('Play Queue', { view: 'queue' }), goTo('Settings', { view: 'settings' }, 'preferences options'),
    goTo('Equalizer', { view: 'eq' }, 'eq autoeq'), goTo('Library check', { view: 'health' }, 'missing covers lyrics'), goTo('Duplicates', { view: 'duplicates' }),
    goTo('Reduce size', { view: 'reduce' }, 'space flac shrink'),
    goTo('Listen Together', { view: 'party' }, 'party'),
    { label: 'Play / Pause', kind: 'Player', keys: 'space', run: togglePlay },
    { label: 'Next song', kind: 'Player', run: () => next() }, { label: 'Previous song', kind: 'Player', run: prev },
    { label: S.prefs.shuffle ? 'Turn shuffle off' : 'Turn shuffle on', kind: 'Player', run: toggleShuffle },
    { label: 'Change repeat', kind: 'Player', keys: 'loop', run: cycleRepeat },
    ...(t ? [{ label: `Song radio: ${t.title}`, kind: 'Player', run: () => songRadio(P.current) },
      { label: isFav(t.path) ? 'Remove the song from Your Favorites' : 'Add the song to Your Favorites', kind: 'Player', keys: 'like heart', run: () => toggleFav([P.current]) },
      { label: 'Edit the song\'s info…', kind: 'Song', keys: 'tags metadata', run: () => editTags([P.current]) },
      { label: 'Sync the song\'s lyrics…', kind: 'Song', keys: 'lrc', run: () => lyricsEditor(P.current) },
      { label: 'Go to the playing album', kind: 'Song', run: () => go({ view: 'album', arg: albumKeyOf(t) }) },
      { label: 'Go to the playing artist', kind: 'Song', run: () => go({ view: 'artist', arg: artistOf(t) }) }] : []),
    ...SPEEDS.map(x => ({ label: `Speed ${speedLabel(x)}${x === 1 ? ' (normal)' : ''}`, kind: 'Player', keys: 'playback rate tempo', run: () => setSpeed(x) })),
    ...(t ? [{ label: 'Signal path', kind: 'Player', keys: 'quality bitrate sample rate output', run: showSignalPath }] : []),
    { label: 'Show or hide lyrics', kind: 'Player', run: () => setLyricsPanel(!lyricsOpen()) },
    { label: 'Mini player', kind: 'Window', run: () => invoke('toggle_mini', { show: true }) },
    { label: 'New playlist', kind: 'Library', run: () => newPlaylist() },
    { label: 'New smart playlist…', kind: 'Library', keys: 'rule auto', run: () => editSmartPlaylist() },
    { label: 'Add music folder…', kind: 'Library', run: addFolder },
    { label: 'Refresh library', kind: 'Library', keys: 'rescan scan', run: () => rescan() },
    { label: 'Import M3U playlist…', kind: 'Library', run: importM3U },
    { label: 'Play on a TV or speaker…', kind: 'Playback', keys: 'cast chromecast dlna upnp sonos tv', run: castDialog },
    { label: 'Sync a device…', kind: 'Library', keys: 'phone usb sd copy', run: syncDevice },
    { label: 'Import from iTunes or MusicBee…', kind: 'Library', keys: 'xml plays ratings', run: importLibrary },
    { label: 'Phone remote', kind: 'Window', keys: 'qr control mobile', run: () => (Remote.on ? remoteDialog() : (S.prefs.remote = true, savePrefs(), remoteStart(true))) },
    { label: 'Zoom in', kind: 'Window', keys: 'ctrl +', run: () => zoomStep(1) }, { label: 'Zoom out', kind: 'Window', keys: 'ctrl -', run: () => zoomStep(-1) },
    { label: 'Reset zoom', kind: 'Window', keys: 'ctrl 0 100', run: () => setZoom(1) },
  ];
}
const Pal = { items: [], sel: 0 };
function paletteResults(q) {
  const nq = norm(q).trim(), words = nq.split(/\s+/).filter(Boolean);
  const hit = s => words.every(w => s.includes(w));
  const cmds = paletteCommands().filter(c => !nq || hit(norm(`${c.label} ${c.kind} ${c.keys || ''}`)));
  if (!nq) return cmds.slice(0, 14);
  const out = [...cmds.slice(0, 8)];
  for (const pl of S.prefs.playlists) if (hit(norm(pl.name))) out.push({ label: pl.name, kind: pl.smart ? 'Smart playlist' : 'Playlist', run: () => go({ view: 'playlist', arg: pl.id }) });
  let n = 0;
  for (const a of S.artists) { if (n > 5) break; if (hit(norm(a.name))) { n++; out.push({ label: a.name, kind: 'Artist', run: () => go({ view: 'artist', arg: a.name }) }); } }
  n = 0;
  for (const a of S.albums) { if (n > 6) break; if (hit(a._s)) { n++; out.push({ label: a.title, sub: a.artist, kind: 'Album', run: () => go({ view: 'album', arg: a.key }) }); } }
  n = 0;
  for (let i = 0; i < S.tracks.length && n < 8; i++) {
    const tr = S.tracks[i];
    if (hit(tr._s)) { n++; out.push({ label: tr.title, sub: tr.artist, kind: 'Song', run: () => playList([i], 0) }); }
  }
  return out.slice(0, 40);
}
function openPalette() {
  if (modalBg.classList.contains('open')) return;
  const d = dialog(`<div class="pal"><input id="pal-q" placeholder="Type a command, a song, an album, an artist…" spellcheck="false" autocomplete="off" aria-label="Command"><div class="pal-list" id="pal-list" role="listbox"></div>
    <div class="pal-foot"><span>↑↓ to move</span><span>Enter to run</span><span>Esc to close</span></div></div>`, 'pal-dlg');
  const q = $('#pal-q', d), list = $('#pal-list', d);
  const draw = () => {
    Pal.items = paletteResults(q.value); Pal.sel = Math.min(Pal.sel, Math.max(0, Pal.items.length - 1));
    list.innerHTML = Pal.items.length ? Pal.items.map((c, k) => `<div class="pal-it${k === Pal.sel ? ' on' : ''}" role="option" aria-selected="${k === Pal.sel}" data-k="${k}"><span class="l">${esc(c.label)}${c.sub ? `<span class="s"> · ${esc(c.sub)}</span>` : ''}</span><span class="k">${esc(c.kind)}</span></div>`).join('')
      : '<div class="pal-none">Nothing found</div>';
    list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const run = k => { const c = Pal.items[k]; if (!c) return; closeDialog(); c.run(); };
  q.addEventListener('input', () => { Pal.sel = 0; draw(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); Pal.sel = Math.min(Pal.items.length - 1, Pal.sel + 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); Pal.sel = Math.max(0, Pal.sel - 1); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(Pal.sel); }
    else if (e.key === 'Escape') { e.preventDefault(); closeDialog(); }
  });
  modalBg.onclick = e => { const it = e.target.closest('[data-k]'); if (it) run(+it.dataset.k); else if (e.target === modalBg) closeDialog(); };
  Pal.sel = 0; draw(); q.focus();
}

/* ───────────── Accessibility ───────────── */
// Icon-only buttons get their tooltip as their name, for screen readers
function nameIconButtons(root = document) {
  for (const b of root.querySelectorAll('button[title]:not([aria-label]), a[title]:not([aria-label]), .ib[title]:not([aria-label])')) b.setAttribute('aria-label', b.title);
}
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) nameIconButtons(n); })
  .observe(document.body, { childList: true, subtree: true });
nameIconButtons();
// The keyboard focus shows only when moving with the keyboard
addEventListener('keydown', e => { if (e.key === 'Tab') document.body.classList.add('kbd-nav'); });
addEventListener('mousedown', () => document.body.classList.remove('kbd-nav'));
