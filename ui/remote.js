'use strict';
/* Wax — phone remote: Settings → Phone remote starts a page on the local network (src/remote.rs)
   that controls Wax from a phone. Wax sends it what's playing; the page sends back commands.
   Loaded after app.js (uses its globals). */

const Remote = { on: false, info: null, sig: '', results: new Map(), timer: 0 };

async function remoteStart(show = true) {
  try {
    Remote.info = await invoke('remote_start', { key: S.prefs.remoteKey || '' });
    Remote.on = true;
    if (S.prefs.remoteKey !== Remote.info.key) { S.prefs.remoteKey = Remote.info.key; savePrefs(); }
    clearInterval(Remote.timer);
    Remote.timer = setInterval(remotePush, 1000);
    Remote.sig = ''; remotePush();
    if (show) remoteDialog();
  } catch (e) { toast(`The phone remote couldn't start: ${e}`, 5000); S.prefs.remote = false; savePrefs(); rerenderSettings(); }
}
function remoteStop() {
  Remote.on = false; clearInterval(Remote.timer);
  invoke('remote_stop').catch(() => {});
}
const rerenderSettings = () => { if (route.view === 'settings') rerender(); };

function remoteDialog() {
  const r = Remote.info; if (!r) return;
  dialog(`<h2>Phone remote</h2>
    <div class="rm-box"><div class="rm-qr">${r.qr}</div>
      <div><p>Scan the code with your phone's camera. The phone has to be on the same Wi-Fi as this computer.</p>
      <p class="rm-url"><code>${esc(r.url.replace(/#.*/, ''))}</code></p>
      <p class="sub">Add the page to your home screen to open it like an app. The code is the key: whoever has it can control Wax. To stop phones that have it, make a new code.</p></div></div>
    <div class="btns"><button class="btn btn-ghost" data-d="new">New code</button><span class="grow"></span><button class="btn btn-green" data-d="ok">Done</button></div>`, 'wide');
  modalBg.onclick = async e => {
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'ok' || e.target === modalBg) closeDialog();
    else if (b === 'new') {
      if (!await confirmBox('Make a new code?', 'Phones that scanned the old one stop working until they scan the new one.', 'New code')) { remoteDialog(); return; }
      remoteStop(); S.prefs.remoteKey = ''; await remoteStart(true);
    }
  };
}

// What the phone shows: sent when something changes (the position only when it jumps)
function remotePush() {
  if (!Remote.on) return;
  const t = S.tracks[P.current];
  const queue = [...P.upNext, ...P.order.slice(P.pos + 1).map(o => P.ctx[o])].slice(0, 40);
  const st = t ? {
    title: t.title, artist: t.artist, album: t.album, playing: !audio.paused, dur: audio.duration || t.duration || 0,
    fav: isFav(t.path), rating: ratingOf(t.path),
  } : { playing: false };
  Object.assign(st, { shuffle: S.prefs.shuffle, repeat: S.prefs.repeat, vol: S.prefs.muted ? 0 : S.prefs.volume,
    queue: queue.map(i => ({ title: S.tracks[i]?.title || '', artist: S.tracks[i]?.artist || '' })), search: Remote.lastSearch || null });
  const pos = t ? audio.currentTime || 0 : 0;
  // Where the song should be by now, if nothing jumped
  const expected = Remote.at ? Remote.pos + (st.playing && Remote.playing ? (Date.now() - Remote.at) / 1000 : 0) : -99;
  const sig = JSON.stringify([t?.path, st, queue]);
  if (sig === Remote.sig && Math.abs(pos - expected) < 2) return;
  Remote.sig = sig; Remote.pos = pos; Remote.at = Date.now(); Remote.playing = st.playing;
  const key = t ? albumKeyOf(t) : null;
  (key ? albumCover(key, true) : Promise.resolve(null)).then(c => {
    invoke('remote_update', { state: { ...st, pos, at: Date.now(), coverV: c?.path ? `${key}#${S.imgStamp || 0}` : null }, cover: c?.path || null }).catch(() => {});
  });
}

TAURI.event.listen('remote-cmd', ({ payload: c }) => {
  if (!Remote.on || !c) return;
  const t = S.tracks[P.current];
  switch (c.cmd) {
    case 'toggle': togglePlay(); break;
    case 'next': next(); break;
    case 'prev': prev(); break;
    case 'seek': if (t && isFinite(c.value)) audio.currentTime = Math.max(0, +c.value); break;
    case 'volume': if (isFinite(c.value)) setVolume(+c.value); break;
    case 'shuffle': toggleShuffle(); break;
    case 'repeat': cycleRepeat(); break;
    case 'fav': if (t) toggleFav([P.current]); break;
    case 'rate': if (t && c.value >= 0 && c.value <= 5) setRating([P.current], Math.round(c.value)); break;
    case 'jump': {
      // A song further down the queue: what's before it is skipped
      const k = Math.floor(+c.value); if (!(k >= 0)) break;
      if (k < P.upNext.length) { const [i] = P.upNext.splice(k, 1); P.upNext.splice(0, k); playTrack(i); }
      else { const ahead = k - P.upNext.length; P.upNext = []; P.pos = Math.min(P.order.length - 1, P.pos + ahead + 1); playTrack(P.ctx[P.order[P.pos]]); }
      refreshQueueView();
      break;
    }
    case 'search': {
      const q = String(c.q || '').slice(0, 200);
      const items = filterIdx(S.tracks.map((_, i) => i), q).slice(0, 60);
      Remote.results.set(c.id, items);
      if (Remote.results.size > 5) Remote.results.delete(Remote.results.keys().next().value);
      Remote.lastSearch = { id: c.id, items: items.map(i => ({ title: S.tracks[i].title, artist: S.tracks[i].artist, album: S.tracks[i].album })) };
      break;
    }
    case 'playResult': case 'enqueue': {
      const items = Remote.results.get(c.id), i = items?.[c.value]; if (i === undefined) break;
      if (c.cmd === 'enqueue') { P.upNext.push(i); refreshQueueView(); syncNext(); }
      else playList(items, c.value, { view: 'search', arg: '' });
      break;
    }
  }
  setTimeout(remotePush, 50);
});

// Settings → Phone remote
function remoteSettingsRow() {
  return setRow('Phone remote', Remote.on && Remote.info ? `On · <span class="lnk" data-action="remote-show">Show the QR code</span>` : 'Control Wax from your phone\'s browser (same Wi-Fi): play, pause, skip, volume, stars, the queue and search.', sw('remote', false));
}
addActions({ 'remote-show': () => remoteDialog() });
