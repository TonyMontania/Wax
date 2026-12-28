'use strict';
/* Wax — the phone app (android/): turns on the server it talks to (src/phone.rs), shows the QR code
   that connects a phone, and sends it the library when it changes. Loaded after app.js (uses its globals). */

const Phone = { on: false, info: null, net: null, sig: null, timer: 0 };

async function phoneStart(show = false) {
  try {
    Phone.net = null;
    Phone.info = await invoke('phone_start', { key: S.prefs.phoneKey || '', away: !!S.prefs.phoneAway });
    Phone.on = true;
    if (S.prefs.phoneKey !== Phone.info.key) { S.prefs.phoneKey = Phone.info.key; savePrefs(); }
    clearInterval(Phone.timer);
    Phone.timer = setInterval(phonePush, 5000);
    Phone.sig = null; phonePush();
    if (show) phoneDialog();
  } catch (e) { toast(`The phone app couldn't start: ${e}`, 5000); S.prefs.phone = false; savePrefs(); }
  rerenderSettings();
}
function phoneStop() {
  Phone.on = false; Phone.info = null; Phone.net = null; clearInterval(Phone.timer);
  invoke('phone_stop').catch(() => {});
  rerenderSettings();
}

// The library, playlists and favorites, when they changed
function phonePush() {
  if (!S.tracks.length) return;   // still loading: the phone keeps the library it has
  const pls = S.prefs.playlists, sig = [S.tracks, pls.map(p => `${p.name}|${p.tracks.join('|')}`).join('\n'), (S.prefs.favorites || []).join('|'), S.prefs.lyricsOnline !== false, !!S.prefs.saveLrc, !!S.prefs.embedLyrics, S.prefs.lfInfo !== false, S.prefs.lastfmKey, isSpanish(), S.prefs.enNames && EN.map.size];
  if (Phone.sig && sig.every((x, i) => x === Phone.sig[i])) return;
  Phone.sig = sig;
  const at = new Map(S.albums.map((a, i) => [a.key, i])), idxs = paths => paths.map(p => S.byPath.get(p)).filter(i => i !== undefined);
  invoke('phone_library', { library: {
    songs: S.tracks.map(t => ({ path: realPath(t), title: t.title || '', shown: shownName(t.title) !== t.title ? shownName(t.title) : '', artist: t.artist || '', album: at.get(albumKeyOf(t)) ?? 0, track: t.trackNo || 0, disc: t._disc || 1,
      duration: t.duration || 0, size: t.size || 0, startMs: t.cue?.startMs || 0, endMs: t.cue?.endMs || 0 })),
    albums: S.albums.map(a => ({ title: a.title, shown: shownName(a.title) !== a.title ? shownName(a.title) : '', artist: a.artist, year: +a.year || 0, genres: albumGenres(a), added: Math.max(0, ...a.tracks.map(i => Math.round(S.tracks[i].added || 0))),
      path: realPath(S.tracks[a.tracks[0]]), cover: coverName(a), shared: a.shared ? a.title : null })),
    playlists: pls.map(p => ({ name: p.name, songs: idxs(p.tracks) })),
    favorites: idxs(S.prefs.favorites || []),
    lyricsOnline: S.prefs.lyricsOnline !== false, saveLrc: !!S.prefs.saveLrc, embedLyrics: !!S.prefs.embedLyrics,
    about: S.prefs.lfInfo !== false ? (isSpanish() ? 'es' : 'en') : '', lastfm: S.prefs.lastfmKey || '',
  } }).catch(e => console.warn('phone library', e));
}

function phoneDialog() {
  const r = Phone.info; if (!r) return;
  dialog(`<h2>Wax on your phone</h2>
    <div class="rm-box"><div class="rm-qr">${r.qr}</div>
      <div><p>With the app on your phone: open it and tap "Scan the code".</p><p>Without it: scan with the phone's camera to install it. The phone has to be on the same Wi-Fi as this computer.</p>
      <p class="rm-url"><code>${esc(r.url.replace(/#.*/, ''))}</code></p>
      <p class="sub">The code is the key to your music: show it only to your own phones. To disconnect them all, make a new code.</p></div></div>
    <div class="btns"><button class="btn btn-ghost" data-d="new">New code</button><button class="btn btn-ghost" data-d="copy">Copy the address</button><span class="grow"></span><button class="btn btn-green" data-d="ok">Done</button></div>`, 'wide');
  modalBg.onclick = async e => {
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'ok' || e.target === modalBg) closeDialog();
    else if (b === 'copy') copyText(r.url);
    else if (b === 'new') {
      if (!await confirmBox('Make a new code?', 'Phones that scanned the old one stop working until they scan the new one.', 'New code')) { phoneDialog(); return; }
      S.prefs.phoneKey = ''; await phoneStart(true);
    }
  };
}

// "Embed" on the phone
TAURI.event.listen('phone-embed', e => {
  const t = S.tracks[S.byPath.get(e.payload.path)];
  if (t) saveLyrics(t, e.payload.text, ['embed'], true);
});

// How being reachable from outside went
TAURI.event.listen('phone', e => { Phone.net = e.payload; rerenderSettings(); });
function phoneAwayText() {
  const n = Phone.net;
  if (!S.prefs.phoneAway || !Phone.on) return 'With mobile data or another Wi-Fi, while this computer is on with Wax open. Wax asks your router to let the phone in, with no accounts or other services. The key never travels, but the music isn\'t encrypted on the way.';
  if (!n) return 'Asking your router to let the phone in…';
  if (n.ok) return 'Ready: the router opened the port. If your internet address changes, open the app once at home.';
  return `<span>${esc(n.message)}</span> <span>${n.ipv6 ? 'It may still work over IPv6, if your router lets connections in.' : `You can forward port ${n.port} (TCP) to this computer in your router's settings.`}</span>`;
}

// Settings → General
function phoneSettingsRows() {
  return setRow('Wax on your phone', Phone.on && Phone.info ? `On · <span class="lnk" data-action="phone-show">Show the QR code</span>` : 'Listen to this library on an Android phone with the Wax app, or download songs to it.', sw('phone', false))
    + (S.prefs.phone ? setRow('Also away from home', phoneAwayText(), sw('phoneAway', false)) : '');
}
addActions({ 'phone-show': () => phoneDialog() });
