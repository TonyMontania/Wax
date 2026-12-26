'use strict';
/* Wax — playing on a TV or speaker (Chromecast and DLNA / UPnP: smart TVs, AV receivers,
   Sonos and many wireless speakers). The button left of the speed one opens the list; while
   connected, the player controls drive the device (engine.js, cast mode). Loaded after speed.js. */

ICONS.cast = K('M1.5 5V3.5h13v10H9M1.5 8a6 6 0 0 1 6 6M1.5 11a3 3 0 0 1 3 3M1.5 14h.01', 1.3);
const Cast = { devices: [], searching: false };
const bCast = document.createElement('button');
bCast.className = 'ib'; bCast.id = 'b-cast'; bCast.title = 'Play on a TV or speaker';
bCast.innerHTML = ic('cast', 16);
$('#b-speed').before(bCast);
bCast.addEventListener('click', () => castDialog());

async function castCoverOf(t) {
  const c = await albumCover(albumKeyOf(t), true).catch(() => null);
  return c?.path || null;
}

function paintCast() {
  const d = audio.castDev;
  bCast.classList.toggle('on', !!d);
  bCast.title = d ? `Playing on ${d.name}` : 'Play on a TV or speaker';
  document.body.classList.toggle('casting', !!d);
  const lbl = $('#cast-lbl');
  if (d && !lbl) $('#np-artist')?.insertAdjacentHTML('afterend', `<div id="cast-lbl">${ic('cast', 12)} <span></span></div>`);
  if (d) $('#cast-lbl span').textContent = `Playing on ${d.name}`; else lbl?.remove();
}

function castList() {
  const cur = audio.castDev?.id;
  const row = (id, name, sub, on) => `<button class="cast-dev${on ? ' on' : ''}" data-cast="${esc(id)}">${ic(id === 'local' ? 'computer' : 'cast', 20)}<span><b>${esc(name)}</b>${sub ? `<br><span class="sub">${esc(sub)}</span>` : ''}</span>${on ? '<i class="cast-dot"></i>' : ''}</button>`;
  return row('local', 'This computer', S.outInfo?.device || '', !cur) +
    Cast.devices.map(d => row(d.id, d.name, [d.kind === 'chromecast' ? 'Chromecast' : 'DLNA', d.model].filter(Boolean).join(' · '), d.id === cur)).join('') +
    (Cast.searching ? '<p class="sub cast-wait">Looking on your network…</p>' : Cast.devices.length ? '' : '<p class="sub cast-wait">No TVs or speakers found. They have to be on, and on the same network as this computer.</p>');
}

async function castSearch() {
  Cast.searching = true;
  const box = () => $('.cast-list');
  if (box()) box().innerHTML = castList();
  const found = await invoke('cast_discover').catch(() => []);
  // The one in use stays on the list even if it didn't answer this time
  if (audio.castDev && !found.some(d => d.id === audio.castDev.id)) found.unshift(audio.castDev);
  Cast.devices = found; Cast.searching = false;
  if (box()) box().innerHTML = castList();
}

function castDialog() {
  dialog(`<h2>Play on</h2><div class="cast-list">${castList()}</div>
    <div class="btns"><button class="btn btn-ghost" data-d="again">Search again</button><span class="grow"></span><button class="btn btn-green" data-d="ok">Done</button></div>`);
  modalBg.onclick = async e => {
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'ok' || e.target === modalBg) { closeDialog(); return; }
    if (b === 'again') { castSearch(); return; }
    const id = e.target.closest('[data-cast]')?.dataset.cast;
    if (!id) return;
    closeDialog();
    if (id === 'local') castStop();
    else if (id !== audio.castDev?.id) castStart(Cast.devices.find(d => d.id === id));
  };
  if (!Cast.searching) castSearch();
}

/** Moves what's playing to the device, from the same second */
async function castStart(dev) {
  if (!dev) return;
  if (Party.sharedNow != null) { toast("Leave Listen Together first: its songs play here"); return; }
  toast(`Connecting to ${dev.name}…`, 3000);
  try { await invoke('cast_connect', { device: dev }); } catch (e) { toast(String(e), 6000); return; }
  const t = S.tracks[P.current], pos = audio.currentTime, playing = !audio.paused;
  audio.castDev = dev;
  S.prefs.castLast = dev.id; savePrefs();
  paintCast();
  if (t) audio.load(t, { autoplay: playing, startAt: pos, gainDb: gainFor(t) });
  toast(`Playing on ${dev.name}`, 3000);
}

/** Back to this computer, at the same second (paused if the device went away) */
function castStop(message) {
  if (!audio.castDev) return;
  const t = S.tracks[P.current], pos = audio.currentTime, playing = !audio.paused && !message;
  invoke('cast_disconnect').catch(() => {});
  audio.castDev = null;
  audio.mode = 'none';
  paintCast();
  if (t) audio.load(t, { autoplay: playing, startAt: pos, gainDb: gainFor(t) });
  setVolume(S.prefs.volume, S.prefs.muted);
  syncNext();
  toast(message || 'Playing on this computer', message ? 6000 : 2500);
}

audio.addEventListener('castclosed', e => castStop(e.detail ? `${e.detail}. Back on this computer.` : 'The connection to the speaker ended'));
audio.addEventListener('casterror', e => { if (e.detail) console.warn('cast', e.detail); });
addActions({ 'cast': () => castDialog() });
