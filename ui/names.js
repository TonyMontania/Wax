'use strict';
/* Wax — English names: shows Japanese, Chinese and Korean songs and albums with their official English
   name, if they have one (Settings → General). Only what's on screen changes: tags, files, lyrics and
   scrobbles keep the original. Loaded after app.js (uses its globals). */

const EN = { map: new Map(), run: 0, obs: null };
const ASIAN = /[\u3040-\u30ff\u31f0-\u31ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
// Where the original matters: editing tags, lyrics, what's typed
const EN_SKIP = '#modal-bg, .lyr, .nf-lyrics, input, textarea, [contenteditable]';
const shownName = s => (S.prefs.enNames && EN.map.get(s)) || s;

function enNode(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement, v = ASIAN.test(n.data) && EN.map.get(n.data.trim());
    if (v && p && !p.closest(EN_SKIP)) { n.__orig = n.data; n.data = v; }
  } else if (n.nodeType === 1 && ASIAN.test(n.textContent)) {
    const w = document.createTreeWalker(n, 4 /* text */); let x;
    while ((x = w.nextNode())) enNode(x);
  }
}
function enObserve() {
  if (EN.obs) return;
  EN.obs = new MutationObserver(list => { for (const m of list) if (m.type === 'characterData') enNode(m.target); else m.addedNodes.forEach(enNode); });
  EN.obs.observe(document.body, { childList: true, subtree: true, characterData: true });
}
// Searching finds both names
function enIndex() {
  if (!S.prefs.enNames) return;
  for (const t of S.tracks) for (const s of [t.title, t.album]) { const v = EN.map.get(s); if (v && !t._s.includes(norm(v))) t._s += ` ${norm(v)}`; }
  for (const a of S.albums) { const v = EN.map.get(a.title); if (v && !a._s.includes(norm(v))) a._s += ` ${norm(v)}`; }
}

async function enNames() {
  const run = ++EN.run;
  if (!S.prefs.enNames) {
    if (!EN.obs) return;
    EN.obs.disconnect(); EN.obs = null;
    const w = document.createTreeWalker(document.body, 4); let x;
    while ((x = w.nextNode())) if (x.__orig) { x.data = x.__orig; x.__orig = null; }
    return;
  }
  enObserve();
  for (const a of S.albums) {
    const ts = a.tracks.map(i => S.tracks[i]);
    if (![a.title, ...ts.map(t => t.title)].some(s => ASIAN.test(s))) continue;
    // Answers are kept on disk, so after the first time this takes nothing
    const r = await invoke('english_names', { artist: a.albumArtist || a.owner || a.artist, album: a.title, songs: ts.map(t => ({ title: t.title, duration: t.duration || 0 })) }).catch(() => null);
    if (run !== EN.run) return;
    if (!r) continue;
    let n = 0;
    for (const [k, v] of [...Object.entries(r.songs), ...(r.album ? [[a.title, r.album]] : [])]) if (!EN.map.has(k)) { EN.map.set(k, v); n++; }
    if (n) { enIndex(); enNode(document.body); }
  }
}
