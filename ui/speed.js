'use strict';
/* Wax — playback speed (keeps the pitch) and picking up long files (audiobooks, podcasts, DJ
   mixes) where you left them. Loaded after app.js. */

/* ───────────── Speed ───────────── */
const SPEEDS = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const speedLabel = x => `${String(+x.toFixed(2)).replace(/\.?0+$/, '') || '1'}×`;
const bSpeed = document.createElement('button');
bSpeed.className = 'ib b-speed'; bSpeed.id = 'b-speed'; bSpeed.title = 'Playback speed';
$('#b-sleep').before(bSpeed);
function setSpeed(x, say = true) {
  x = Math.min(2, Math.max(0.5, Math.round(x * 100) / 100));
  audio.setSpeed(x);
  // Long files keep their own speed (a podcast at 1.5×); music goes back to normal
  const t = S.tracks[P.current];
  if (t && isLong(t)) { S.prefs.longSpeed = x; } else S.prefs.speed = x;
  savePrefs(); paintSpeed();
  if (say) toast(`Speed ${speedLabel(x)}`);
}
function paintSpeed() {
  const x = audio.speed || 1;
  bSpeed.textContent = speedLabel(x);
  bSpeed.classList.toggle('on', x !== 1);
}
bSpeed.onclick = e => {
  const r = e.currentTarget.getBoundingClientRect(), cur = audio.speed || 1;
  openMenu(r.left, r.top - 8 - SPEEDS.length * 32, SPEEDS.map(x => ({ label: (x === cur ? '✓ ' : '') + speedLabel(x) + (x === 1 ? ' (normal)' : ''), act: () => setSpeed(x) })));
};
bSpeed.addEventListener('wheel', e => { e.preventDefault(); setSpeed((audio.speed || 1) + (e.deltaY < 0 ? 0.05 : -0.05)); }, { passive: false });

/* ───────────── Long files ─────────────
   Over 20 minutes: the position is kept when you leave the song, and it starts there next time. */
const LONG = 20 * 60;
const isLong = t => (t?.duration || 0) >= LONG && !t.cue;
function rememberPosition() {
  const t = S.tracks[P.current];
  if (!isLong(t) || S.prefs.resumeLong === false) return;
  const pos = audio.currentTime || 0, R = (S.prefs.resumeAt ||= {});
  if (pos > 30 && pos < t.duration - 30) R[t.path] = Math.round(pos); else delete R[t.path];
  // Only the latest 200
  const keys = Object.keys(R); if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete R[k];
}
// Where a long file starts: where it was left
function resumePoint(t) {
  if (!isLong(t) || S.prefs.resumeLong === false) return 0;
  return S.prefs.resumeAt?.[t.path] || 0;
}
// Each song plays at its speed: long files at theirs (a podcast at 1.5×), music at its own
function applySpeedFor(t) {
  const want = isLong(t) ? (S.prefs.longSpeed || 1) : (S.prefs.speed || 1);
  if ((audio.speed || 1) !== want) audio.setSpeed(want);
  paintSpeed();
}
audio.addEventListener('pause', rememberPosition);
audio.addEventListener('ended', () => { const t = S.tracks[P.current]; if (isLong(t) && S.prefs.resumeAt) { delete S.prefs.resumeAt[t.path]; savePrefs(); } });
setInterval(() => { if (!audio.paused) rememberPosition(); }, 15000);
paintSpeed();
