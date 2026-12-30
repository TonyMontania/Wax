'use strict';
/* Wax — the Equalizer (10 bands, presets, AutoEQ, crossfeed) and Settings pages.
   Loaded after app.js (uses its globals). */

/* ───────────── Equalizer ───────────── */
const EQ_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
const EQ_PRESETS = {
  'Flat': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass boost': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  'Treble boost': [0, 0, 0, 0, 0, 1, 2, 4, 5, 6],
  'Rock': [5, 3, -1, -2, -1, 1, 3, 4, 5, 5],
  'Metal': [4, 3, 0, -2, -1, 1, 3, 4, 4, 3],
  'Pop': [-1, 1, 3, 4, 3, 0, -1, -1, 0, 1],
  'Electronic': [5, 4, 1, 0, -2, 1, 0, 1, 4, 5],
  'Hip hop': [5, 4, 1, 2, -1, -1, 1, 0, 2, 3],
  'Acoustic': [3, 2, 1, 1, 2, 2, 3, 3, 2, 1],
  'Vocals': [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
  'Jazz': [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
  'Classical': [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
  'Low volume (loudness)': [6, 4, 0, 0, -2, 0, -1, -3, 4, 2],
};
const eqState = () => S.prefs.eq || (S.prefs.eq = { enabled: false, preset: 'Flat', preamp: 0, bands: [...EQ_PRESETS['Flat']] });
let eqTimer = 0;
function applyEq() {
  clearTimeout(eqTimer);
  eqTimer = setTimeout(() => {
    const e = eqState(), ae = S.prefs.autoeq?.on ? S.prefs.autoeq : null;
    audio.setEq({ enabled: e.enabled, preamp: e.preamp, bands: e.bands, filters: ae ? ae.filters : [], filterPreamp: ae ? ae.preamp : 0 });
    savePrefs();
  }, 40);
  $('#b-eq').classList.toggle('on', eqState().enabled || !!S.prefs.autoeq?.on);
}
VIEWS.eq = () => {
  const e = eqState();
  return `<div class="page-h"><h1>Equalizer</h1><div class="row">
      <label class="switch"><input type="checkbox" id="eq-on" ${e.enabled ? 'checked' : ''}><span></span></label><span>${e.enabled ? 'On' : 'Off'}</span>
      <span class="grow"></span>
      <select class="sel" id="eq-preset">${[...Object.keys(EQ_PRESETS), ...(EQ_PRESETS[e.preset] ? [] : ['Custom'])].map(p => `<option ${p === e.preset ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <button class="btn btn-ghost" id="eq-reset">Reset</button></div></div>
    ${audio.rust ? '' : `<p class="sub warn">The audio engine isn't available: the equalizer won't be applied.</p>`}
    <div class="eq ${e.enabled ? '' : 'off'}">
      <div class="eqb pre"><span class="val" id="eq-pre-v">${fmtDb(e.preamp)}</span><input type="range" min="-12" max="12" step="0.5" value="${e.preamp}" id="eq-pre" orient="vertical"><span class="lab">Pre</span></div>
      <div class="eq-sep"></div>
      ${e.bands.map((g, i) => `<div class="eqb"><span class="val">${fmtDb(g)}</span><input type="range" min="-12" max="12" step="0.5" value="${g}" data-band="${i}"><span class="lab">${EQ_LABELS[i]}</span></div>`).join('')}
    </div>
    <p class="sub">Changes apply instantly. "Pre" lowers or raises everything before equalizing (useful to avoid clipping when boosting bands).</p>`;
};
const fmtDb = v => `${v > 0 ? '+' : ''}${(+v).toFixed(1).replace('.0', '')} dB`;
view.addEventListener('input', e => {
  if (route.view !== 'eq') return;
  const st = eqState();
  if (e.target.dataset.band != null) {
    st.bands[+e.target.dataset.band] = +e.target.value;
    e.target.parentElement.querySelector('.val').textContent = fmtDb(+e.target.value);
    const match = Object.entries(EQ_PRESETS).find(([, b]) => b.every((x, i) => x === st.bands[i]));
    st.preset = match ? match[0] : 'Custom';
    const sel = $('#eq-preset');
    if (![...sel.options].some(o => o.value === st.preset)) sel.insertAdjacentHTML('beforeend', '<option>Custom</option>');
    sel.value = st.preset;
    applyEq();
  } else if (e.target.id === 'eq-pre') {
    st.preamp = +e.target.value; $('#eq-pre-v').textContent = fmtDb(st.preamp); applyEq();
  }
});
view.addEventListener('change', e => {
  if (route.view !== 'eq') return;
  const st = eqState();
  if (e.target.id === 'eq-on') { st.enabled = e.target.checked; applyEq(); rerender(); }
  else if (e.target.id === 'eq-preset' && EQ_PRESETS[e.target.value]) { st.preset = e.target.value; st.bands = [...EQ_PRESETS[st.preset]]; if (!st.enabled) st.enabled = true; applyEq(); rerender(); }
});
view.addEventListener('click', e => {
  if (e.target.id === 'eq-reset') { const st = eqState(); st.bands = [...EQ_PRESETS['Flat']]; st.preamp = 0; st.preset = 'Flat'; applyEq(); rerender(); }
});

/* ───────────── Settings ───────────── */
const SHORTCUT_ACTIONS = [
  ['toggle', 'Play / pause'], ['next', 'Next'], ['prev', 'Previous'], ['volup', 'Volume up'],
  ['voldown', 'Volume down'], ['like', 'Favorite (♥)'], ['show', 'Show Wax'], ['mini', 'Mini player'],
];
const DEFAULT_SHORTCUTS = { toggle: 'Ctrl+Alt+KeyP', next: 'Ctrl+Alt+ArrowRight', prev: 'Ctrl+Alt+ArrowLeft', volup: 'Ctrl+Alt+ArrowUp', voldown: 'Ctrl+Alt+ArrowDown', like: 'Ctrl+Alt+KeyL', show: 'Ctrl+Alt+KeyW', mini: 'Ctrl+Alt+KeyM' };
const accelLabel = a => (a || '').replace(/Key([A-Z])/g, '$1').replace(/Digit(\d)/g, '$1').replace('ArrowRight', '→').replace('ArrowLeft', '←').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace(/\+/g, ' + ');
async function registerShortcuts() {
  const failed = await invoke('set_shortcuts', { map: S.prefs.shortcuts || {} }).catch(() => []);
  if (failed.length) toast(`Couldn't use ${failed.map(accelLabel).join(', ')} (another app is using it)`, 4000);
}

const setRow = (title, desc, control) => `<div class="set-row"><div class="set-t"><div class="t">${title}</div>${desc ? `<div class="d">${desc}</div>` : ''}</div><div class="set-c">${control}</div></div>`;
const sw = (key, def = false) => `<label class="switch"><input type="checkbox" data-pref="${key}" ${(S.prefs[key] ?? def) ? 'checked' : ''}><span></span></label>`;
const selectPref = (key, opts, def) => `<select class="sel" data-pref="${key}">${opts.map(([v, l]) => `<option value="${v}" ${(S.prefs[key] ?? def) == v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

/* One category at a time (the route's arg, so Back returns to it); searching looks in all of them */
const SET_TABS = [['general', 'General'], ['library', 'Library'], ['playback', 'Playback'], ['sound', 'Sound'],
  ['lyrics', 'Lyrics and images'], ['shortcuts', 'Shortcuts'], ['accounts', 'Accounts'], ['about', 'About']];
let setQuery = '', setRoute = null;
// Each title with its settings, so a wide window can put them in columns without splitting them
function groupSettings() {
  for (const h of $$('.settings h3', view)) {
    const g = document.createElement('div'); g.className = 'set-group'; h.before(g);
    let n = h; do { const next = n.nextElementSibling; g.append(n); n = next; } while (n && n.tagName !== 'H3');
  }
}
function paintSettings() {
  const page = $('.settings', view); if (!page) return;
  const q = norm(setQuery).trim(), tab = SET_TABS.some(([id]) => id === route.arg) ? route.arg : 'general';
  page.classList.toggle('searching', !!q);
  for (const sec of $$('[data-set]', page)) {
    let hits = 0;
    for (const r of $$('.set-row', sec)) {
      const hit = !q || norm($('.set-t', r).textContent).includes(q);
      r.hidden = !hit; if (hit) hits++;
    }
    sec.hidden = q ? !hits : sec.dataset.set !== tab;
  }
  $('.set-none', page).hidden = !q || $$('[data-set]', page).some(x => !x.hidden);
  $$('[data-set-tab]', view).forEach(a => a.classList.toggle('on', !q && a.dataset.setTab === tab));
}
view.addEventListener('click', e => {
  const a = e.target.closest('[data-set-tab]'); if (!a) return;
  setQuery = ''; $('#set-q').value = ''; route.arg = a.dataset.setTab;
  paintSettings(); view.scrollTop = 0;
});
view.addEventListener('input', e => { if (e.target.id === 'set-q') { setQuery = e.target.value; paintSettings(); } });

VIEWS.settings = (_tab, r = {}) => {
  if (r !== setRoute) { setRoute = r; setQuery = ''; }   // a redraw keeps the search, a new visit doesn't
  queueMicrotask(() => { const i = $('#set-q'); if (i) { i.value = setQuery; groupSettings(); paintSettings(); } });
  const p = S.prefs, analyzed = S.tracks.filter(t => S.loud[t.path]).length, withRg = S.tracks.filter(t => t.rg).length;
  const sc = p.shortcuts || {};
  return `<div class="page-h"><h1>Settings</h1></div>
  <div class="set-page">
  <nav class="set-nav"><label class="filter"><span>${ic('search', 14)}</span><input id="set-q" placeholder="Search settings" spellcheck="false"></label>${SET_TABS.map(([id, l]) => `<a data-set-tab="${id}">${l}</a>`).join('')}</nav>
  <div class="settings">
    <section data-set="general">
    <h2>General</h2>
    <h3>Appearance</h3>
    ${setRow('Language', 'English or Spanish. Song, album and artist names stay as they are.', langPick())}
    ${setRow('English names for Japanese, Chinese and Korean music', 'Shows songs and albums with their official English name, if they have one (Apple Music, Deezer). Also on your phone. Files, tags and lyrics keep the original.', sw('enNames', false))}
    ${setRow('Accent color', 'Buttons, progress bars and highlights.', accentSwatches())}
    <h3>Window</h3>
    ${setRow('Closing minimizes to the tray', 'Wax keeps playing next to the clock. To quit: right-click the icon → Exit.', sw('closeToTray', false))}
    ${setRow('Start with Windows', 'Opens Wax when you sign in. If you move the Wax folder, open it once from the new place and it updates itself.', `<label class="switch"><input type="checkbox" data-autostart ${S.autostart ? 'checked' : ''}><span></span></label>`)}
    ${setRow('Start minimized', 'When Windows opens it: minimized, or only in the tray if "Closing minimizes to the tray" is on.', sw('startMinimized', false))}
    ${setRow('Shortcuts', 'A Start menu shortcut makes Wax show up in the Windows search, and from there you can pin it to Start or the taskbar. Keep the Wax folder in a fixed place (not a USB stick) so pins keep working.', `<button class="btn btn-ghost btn-sm" data-action="shortcut" data-arg="start">Add to Start menu</button> <button class="btn btn-ghost btn-sm" data-action="shortcut" data-arg="desktop">Desktop shortcut</button> <span class="lnk" data-action="pin-guide">Pinning to the taskbar</span>`)}
    ${setRow('Notify on song change', "Only when Wax isn't in the foreground.", sw('notify', true))}
    ${setRow('Mini player', 'A small always-on-top window with the cover and controls.', `<button class="btn btn-ghost btn-sm" data-action="mini">Open</button>`)}
    ${phoneSettingsRows()}
    ${remoteSettingsRow()}
    </section>

    <section data-set="library">
    <h2>Library</h2>
    ${setRow('Music folders', `${plural(p.folders.length, 'folder', 'folders')} · ${plural(S.tracks.length, 'song', 'songs')}`, `<button class="btn btn-ghost btn-sm" data-go="local">Manage</button>`)}
    ${setRow('Save ratings in the files', 'Your stars also go into the songs\' tags (MP3, FLAC, OGG), so MusicBee, foobar2000, Windows and your phone show them. Stars already in your files are read either way.', sw('writeRatings', false))}
    ${setRow('Detect new music automatically', 'Adds whatever you copy, move or delete in your folders to the library, without refreshing by hand.', sw('watchFolders', true))}
    ${setRow('Organize files', `Pattern used to rename and move: <code>${esc(p.organizePattern || DEFAULT_PATTERN)}</code>`, `<select class="sel" data-pattern-pick>${patternOptions(p.organizePattern || DEFAULT_PATTERN)}</select> <button class="btn btn-ghost btn-sm" data-action="organize-pattern">Edit patterns…</button> <button class="btn btn-ghost btn-sm" data-action="organize-all">Organize library…</button>`)}
    ${setRow('M3U playlists', 'Import playlists from other players. To export: right-click a playlist.', `<button class="btn btn-ghost btn-sm" data-action="import-m3u">Import M3U…</button>`)}
    ${setRow('Library check', 'Albums without a cover, songs without lyrics, year, track number or genre, and fixes for all of them.', `<button class="btn btn-ghost btn-sm" data-go="health">Open</button>`)}
    ${setRow('Duplicates', 'The same song in two formats or several copies.', `<button class="btn btn-ghost btn-sm" data-go="duplicates">Find duplicates</button>`)}
    ${setRow('Reduce size', 'Turns albums above CD quality into 16-bit / 44.1 kHz FLAC, about half the size.', `<button class="btn btn-ghost btn-sm" data-go="reduce">Open</button>`)}
    ${backupRows()}
    ${setRow('Sync a device', S.prefs.sync?.last ? `Last synced to <code>${esc(S.prefs.sync.dest)}</code> on ${new Date(S.prefs.sync.last).toLocaleDateString()}` : 'Keep a phone, an SD card or a USB stick up to date with your playlists: only what changed is copied each time.', `<button class="btn btn-ghost btn-sm" data-action="sync-device">Sync…</button>`)}
    ${setRow('iTunes and MusicBee', 'Brings your play counts, stars, loved songs and playlists. Pick the library XML: iTunes keeps "iTunes Music Library.xml" in its folder; MusicBee writes one with Preferences → Library → "export the library as iTunes XML".', `<button class="btn btn-ghost btn-sm" data-action="import-library">Import…</button>`)}
    ${setRow('Spotify playlists', `Export them with <span class="lnk" data-action="open-link" data-arg="https://exportify.app">exportify.app</span> (one CSV per playlist) and Wax rebuilds them with your files.`, `<button class="btn btn-ghost btn-sm" data-action="spotify-import">Import CSV…</button>`)}
    </section>

    <section data-set="playback">
    <h2>Playback</h2>
    ${setRow('Crossfade between songs', `<span id="xf-v">${p.crossfade ? `${p.crossfade} s` : 'No crossfade (songs play back to back with no gaps)'}</span>`, `<input type="range" class="range" min="0" max="12" step="1" value="${p.crossfade || 0}" data-pref="crossfade">`)}
    ${setRow('Also crossfade consecutive tracks of the same album', 'When off, live and concept albums play with no gaps and no fades.', sw('xfadeSameAlbum', false))}
    ${analysisSettingsRows()}
    ${setRow('Show the quality under the song', 'FLAC 24/96, MP3 320… Click it to see the signal path, from the file to the device.', sw('qualityBadge', true))}
    ${setRow('Pick up long files where you left them', 'Audiobooks, podcasts and mixes over 20 minutes start where you stopped. They also keep their own playback speed (the 1× button in the player bar).', sw('resumeLong', true))}
    ${setRow('Auto DJ', 'When the list or album ends, keeps playing similar music from your library.', sw('autoDJ', false))}
    ${setRow('Auto DJ style', '', selectPref('autoDJMode', [['mix', 'Mix (artist, genre and era)'], ['artist', 'Same artist'], ['genre', 'Same genre'], ['era', 'Same era']], 'mix'))}
    </section>

    <section data-set="sound">
    <h2>Sound</h2>
    ${setRow('Device', `<span id="out-status">${esc(outStatus())}</span>`, `<select class="sel" id="out-device"><option value="">Windows default</option>${(S.devices || []).map(d => `<option ${d === S.prefs.outDevice ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>`)}
    ${setRow('Exclusive mode (WASAPI)', 'Wax takes the device for itself: the sound skips the Windows mixer (no system sounds, no Windows volume or effects). Other apps go silent while Wax is open.', `<label class="switch"><input type="checkbox" id="out-exclusive" ${S.prefs.exclusive ? 'checked' : ''}><span></span></label>`)}
    ${setRow('Equalizer', eqState().enabled ? `On · ${esc(eqState().preset)}` : 'Off', `<button class="btn btn-ghost btn-sm" data-go="eq">Open</button>`)}
    ${setRow('Normalize volume', 'Make every song play at a similar volume (ReplayGain).', selectPref('normalize', [['off', 'Off'], ['track', 'Per track'], ['album', "Per album (keeps the album's dynamics)"]], 'off'))}
    ${setRow('Preamp', `<span id="pre-v">${fmtDb(p.preamp || 0)}</span>`, `<input type="range" class="range" min="-6" max="6" step="0.5" value="${p.preamp || 0}" data-pref="preamp">`)}
    ${setRow('Prevent clipping', "Never raises the volume beyond the song's peak.", sw('preventClip', true))}
    ${setRow('Analyze library volume', `<span id="loud-status">${withRg} with ReplayGain tags · ${analyzed} analyzed by Wax</span>`, `<button class="btn btn-ghost btn-sm" data-action="loudness-scan">${S.loudScanning ? 'Stop' : 'Analyze'}</button>`)}
    ${setRow('Save the analysis in the files', 'Writes ReplayGain tags to the analyzed songs that have none, so other players use them too.', `<button class="btn btn-ghost btn-sm" data-action="rg-write">Write tags…</button>`)}
    </section>

    <section data-set="lyrics">
    <h2>Lyrics and images</h2>
    <h3>Lyrics</h3>
    ${setRow('Search lyrics online (LRCLIB)', "When there's no .lrc next to the song and no lyrics in the tags.", sw('lyricsOnline', true))}
    ${setRow('Save .lrc automatically', 'When lyrics are found on LRCLIB, saves them next to the song (like LRCGET).', sw('saveLrc', false))}
    ${setRow('Embed lyrics in the file automatically', '', sw('embedLyrics', false))}
    ${setRow('Download lyrics for the whole library', 'For every song without lyrics, like LRCGET.', `<button class="btn btn-ghost btn-sm" data-action="lyrics-all">Download…</button>`)}
    <h3>Images</h3>
    ${setRow('Find missing album covers online', 'For albums without a cover (from Deezer or Apple Music).', sw('fetchCovers', true))}
    ${setRow('Save downloaded covers as cover.jpg', "In each album's folder.", sw('saveCovers', false))}
    ${setRow('Artist photos', "Uses artist.jpg / folder.jpg from the artist's folder; if there isn't one, looks it up online.", sw('fetchArtistImages', true))}
    ${setRow('Search for images again', 'In case you added images or something changed.', `<button class="btn btn-ghost btn-sm" data-action="clear-images">Search again</button>`)}
    ${setRow('Clean the image cache', "Deletes saved covers and photos of albums and artists that aren't in your library anymore, and images you replaced. Your music folders aren't touched. It also runs by itself once a week.", `<button class="btn btn-ghost btn-sm" data-action="clean-images">Clean</button>`)}
    ${setRow('Embed covers in the files', "For albums whose cover is only an image in the folder (or online). It's in the library check.", `<button class="btn btn-ghost btn-sm" data-go="health">Open</button>`)}
    </section>

    <section data-set="shortcuts">
    <h2>Shortcuts</h2>
    <p class="sub">They work even when Wax is minimized. Click a shortcut and press the new combination (Delete to clear it).</p>
    ${SHORTCUT_ACTIONS.map(([a, l]) => setRow(l, '', `<input class="kbd" readonly data-shortcut="${a}" value="${esc(accelLabel(sc[a] || ''))}" placeholder="No shortcut">`)).join('')}
    ${setRow('', '', `<button class="btn btn-ghost btn-sm" data-action="shortcuts-default">Reset shortcuts</button>`)}
    </section>

    <section data-set="accounts">
    <h2>Accounts</h2>
    <h3>Scrobbling</h3>
    ${setRow('ListenBrainz', p.lbUser ? `Connected as <b>${esc(p.lbUser)}</b>` : 'Paste your token (listenbrainz.org → Settings → User token).',
      p.lbUser ? `<button class="btn btn-ghost btn-sm" data-action="lb-off">Disconnect</button>`
        : `<input class="txt" id="lb-token" placeholder="User token" spellcheck="false"> <button class="btn btn-ghost btn-sm" data-action="lb-on">Connect</button>`)}
    ${setRow('Last.fm', p.lastfmUser ? `Connected as <b>${esc(p.lastfmUser)}</b>`
      : `You need your own (free) API key: <span class="lnk" data-action="open-link" data-arg="https://www.last.fm/api/account/create">last.fm/api/account/create</span> · <span class="lnk" data-action="lf-guide">How do I fill it in?</span>`,
      p.lastfmUser ? `<button class="btn btn-ghost btn-sm" data-action="lf-off">Disconnect</button>`
        : `<input class="txt" id="lf-key" data-pref-text="lastfmKey" placeholder="API key" value="${esc(p.lastfmKey || '')}" spellcheck="false"> <input class="txt" id="lf-secret" placeholder="Shared secret" value="${esc(p.lastfmSecret || '')}" spellcheck="false"> <button class="btn btn-ghost btn-sm" data-action="lf-on">${S.lfToken ? 'I authorized it' : 'Connect'}</button>`)}
    <p class="sub">A play is scrobbled after 30 seconds and half of the song (or 4 minutes). When offline, plays are queued and sent later.</p>
    <h3>Last.fm</h3>
    ${p.lastfmKey ? '' : `<p class="sub">These need your Last.fm API key (above). Popular songs, related artists, bios and tags only need the key; loved tracks and history also need you to connect.</p>`}
    ${setRow('Artist and album info', 'Popular songs, related artists, biographies and album descriptions.', sw('lfInfo', true))}
    ${setRow('Sync ♥ with your Loved tracks', 'Marking a song as a favorite also loves it on Last.fm.', sw('lfLoves', true))}
    ${setRow('Use Last.fm tags as genres', 'For songs without a genre in their tags (files are not changed).', sw('lfGenres', false) + (p.lfGenres ? ` <button class="btn btn-ghost btn-sm" data-action="lf-tags">Update</button>` : ''))}
    ${setRow('Import your loved tracks', 'Adds the songs you loved on Last.fm to Your Favorites.', `<button class="btn btn-ghost btn-sm" data-action="lf-loved" ${p.lastfmUser ? '' : 'disabled'}>Import</button>`)}
    ${setRow('Import your listening history', p.lfHistory ? `Imported: ${plural(p.lfHistory, 'play', 'plays')}. Running it again only adds older plays.` : 'Your scrobbles before using Wax, for Your Stats and the play counts.', `<button class="btn btn-ghost btn-sm" data-action="lf-history" ${p.lastfmUser ? '' : 'disabled'}>Import</button>`)}
    <h3>Online info</h3>
    <p class="sub">Album info, covers, credits and new releases come from MusicBrainz, Deezer and Apple Music at once, so when one of them is down the others answer.</p>
    ${setRow('Discogs (optional)', `Adds Discogs to album info, credits and artist photos. Needs a personal token (free): <span class="lnk" data-action="open-link" data-arg="https://www.discogs.com/settings/developers">discogs.com/settings/developers</span> → Generate new token.`, `<input class="txt" data-pref-text="discogsToken" value="${esc(p.discogsToken || '')}" placeholder="Personal token" spellcheck="false">`)}
    <h3>Discord</h3>
    ${setRow('Show what you listen to on Discord', `Needs the ID of a Discord application of your own (free): <span class="lnk" data-action="open-link" data-arg="https://discord.com/developers/applications">discord.com/developers</span> · <span class="lnk" data-action="discord-guide">How do I get it?</span>`, sw('discord', false))}
    ${setRow('Application ID', '', `<input class="txt" data-pref-text="discordId" value="${esc(p.discordId || '')}" placeholder="123456789012345678" spellcheck="false">`)}
    </section>

    <section data-set="about">
    <h2>About</h2>
    ${setRow(`Wax ${esc(S.appInfo?.version || '')}`, `${esc(installLabel())} · <span id="upd-status">${esc(updateStatus())}</span>`, updateButton())}
    ${setRow('Check for updates automatically', 'When Wax starts. Updates install in the same place Wax is.', sw('autoUpdate', true))}
    ${setRow('Program folder', `<code>${esc(S.appInfo?.appDir || '')}</code>`, `<button class="btn btn-ghost btn-sm" data-action="open-app">Open</button>`)}
    ${setRow('Data folder', `Library, playlists, settings and image cache: <code>${esc(S.appInfo?.dataDir || 'data')}</code>`, `<button class="btn btn-ghost btn-sm" data-action="open-data">Open</button>`)}
    </section>
    <p class="sub set-none">No setting matches.</p>
  </div>  </div>`;
};

function applyPref(key) {
  switch (key) {
    case 'crossfade': case 'xfadeSameAlbum': case 'preventClip': case 'autoDJ': case 'autoDJMode':
      syncNext(); break;
    case 'normalize': case 'preamp': albumLoudCache.clear(); syncNext(); break;
    case 'watchFolders': watchFolders(); break;
    case 'writeRatings': if (S.prefs.writeRatings) writeRatingsToFiles(Object.entries(S.prefs.ratings || {}).filter(([p, n]) => n > 0 && S.byPath.has(p)).map(([path, stars]) => ({ path, stars })), true); break;
    case 'fetchCovers': case 'saveCovers': coverP.clear(); break;
    case 'fetchArtistImages': artistP.clear(); break;
    case 'lfGenres': if (S.prefs.lfGenres) fetchArtistTags(); buildIndex(); rerender(); break;
    case 'lfInfo': rerender(); break;
    case 'discord': discordSync(); break;
    case 'qualityBadge': paintSignal(); break;
    case 'waveform': analyzeCurrent(); break;
    case 'bpmCols': songCols(); break;
    case 'smartFade': syncNext(); break;
    case 'phone': if (S.prefs.phone) phoneStart(true); else phoneStop(); break;
    case 'enNames': enNames(); break;
    case 'phoneAway': phoneStart(); break;
    case 'remote': if (S.prefs.remote) remoteStart(true).then(rerenderSettings); else { remoteStop(); rerenderSettings(); } break;
  }
}
view.addEventListener('change', e => {
  if ('patternPick' in e.target.dataset) { S.prefs.organizePattern = e.target.value; savePrefs(); rerender(); return; }
  if ('autostart' in e.target.dataset) {
    const want = e.target.checked;
    invoke('set_autostart', { enabled: want }).then(on => { S.autostart = on; toast(on ? 'Wax will start with Windows' : "Wax won't start with Windows"); })
      .catch(err => { e.target.checked = !want; toast("Couldn't change it: " + err, 4000); });
    return;
  }
  const tk = e.target.dataset.prefText;
  if (tk) { S.prefs[tk] = e.target.value.trim(); savePrefs(); if (tk === 'discordId') discordSync(); if (tk === 'discogsToken') invoke('set_discogs_token', { token: S.prefs.discogsToken }).catch(() => {}); if (tk === 'lastfmKey') rerender(); return; }
  const k = e.target.dataset.pref; if (!k) return;
  const v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;
  S.prefs[k] = v; savePrefs(); applyPref(k);
});
view.addEventListener('input', e => {
  const k = e.target.dataset.pref; if (!k || e.target.type !== 'range') return;
  if (k === 'crossfade') $('#xf-v').textContent = +e.target.value ? `${e.target.value} s` : 'No crossfade (songs play back to back with no gaps)';
  if (k === 'preamp') $('#pre-v').textContent = fmtDb(+e.target.value);
});
view.addEventListener('keydown', e => {
  const a = e.target.dataset?.shortcut; if (!a) return;
  e.preventDefault(); e.stopPropagation();
  const sc = S.prefs.shortcuts || (S.prefs.shortcuts = {});
  if (e.key === 'Delete' || e.key === 'Backspace') { sc[a] = ''; }
  else {
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
    if (!mods.length && !/^(F\d+|Media|Audio)/.test(e.code)) { toast('Use at least one Ctrl, Alt or Shift key'); return; }
    sc[a] = [...mods, e.code].join('+');
  }
  e.target.value = accelLabel(sc[a]);
  savePrefs(); registerShortcuts();
}, true);

async function settingsAction(a, arg) {
  const p = S.prefs;
  switch (a) {
    case 'loudness-scan':
      if (S.loudScanning) { invoke('stop_loudness_scan'); return; }
      S.loudScanning = true; rerender();
      await invoke('start_loudness_scan', { paths: S.tracks.filter(t => !t.rg && !t.cue).map(t => t.path) });
      return;
    case 'clear-images': await invoke('clear_image_misses'); coverP.clear(); artistP.clear(); toast('Images will be looked up again'); return;
    case 'mini': invoke('toggle_mini', { show: true }); return;
    case 'open-data': invoke('open_data_dir'); return;
    case 'open-app': invoke('open_app_dir'); return;
    case 'open-link': invoke('open_link', { url: arg }); return;
    case 'shortcuts-default': p.shortcuts = { ...DEFAULT_SHORTCUTS }; savePrefs(); registerShortcuts(); rerender(); return;
    case 'lb-on': {
      const token = $('#lb-token')?.value.trim(); if (!token) return;
      try { p.lbUser = await invoke('listenbrainz_check', { token }); p.lbToken = token; savePrefs(); toast(`ListenBrainz connected: ${p.lbUser}`); rerender(); }
      catch (e) { toast(String(e), 4000); }
      return;
    }
    case 'lb-off': p.lbToken = ''; p.lbUser = ''; savePrefs(); rerender(); return;
    case 'lf-on': {
      const key = $('#lf-key')?.value.trim(), secret = $('#lf-secret')?.value.trim();
      if (!key || !secret) { toast('Fill in the API key and the shared secret'); return; }
      p.lastfmKey = key; p.lastfmSecret = secret; savePrefs();
      try {
        if (!S.lfToken) {
          S.lfToken = (await invoke('lastfm_auth_start', { key, secret })).token;
          toast('Authorize Wax in your browser, then click "I authorized it"', 6000); rerender();
        } else {
          const s = await invoke('lastfm_auth_finish', { key, secret, token: S.lfToken });
          p.lastfmSession = s.session; p.lastfmUser = s.name; S.lfToken = null; savePrefs(); toast(`Last.fm connected: ${s.name}`); rerender();
        }
      } catch (e) { toast(String(e), 5000); }
      return;
    }
    case 'lf-off': p.lastfmSession = ''; p.lastfmUser = ''; S.lfToken = null; savePrefs(); rerender(); return;
    case 'import-m3u': importM3U(); return;
    case 'organize-all': organize(S.tracks.map((_, i) => i)); return;
    case 'organize-pattern': patternEditor(p.organizePattern || DEFAULT_PATTERN, () => rerender()); return;
    default: ACTIONS.has(a) ? ACTIONS.get(a)(arg) : extraAction(a, arg);
  }
}
TAURI.event.listen('loudness-progress', async e => {
  const { done, total, finished } = e.payload;
  const st = $('#loud-status');
  if (st) st.textContent = finished ? 'Analysis finished' : `Analyzing… ${done} of ${total}`;
  if (finished) {
    S.loudScanning = false;
    S.loud = await invoke('load_loudness').catch(() => S.loud);
    albumLoudCache.clear(); syncNext();
    if (route.view === 'settings') rerender();
    toast('Volume analysis finished');
  }
});
