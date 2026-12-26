'use strict';
/* Wax — the visualizer: the spectrum of what's playing, under the full-screen "Now playing"
   (its button next to the lyrics one). The audio engine keeps its latest output while it's
   open and Wax draws 64 bars from it, in the color of the cover. Loaded after more.js. */

const Viz = { on: false, raf: 0, busy: false, bars: new Float32Array(64), peaks: new Float32Array(64) };
function vizToggle() {
  const want = !!(NF.el?.classList.contains('open') && S.prefs.nfViz && audio.rust && audio.mode === 'rust');
  NF.el?.classList.toggle('viz', want);
  if (want === Viz.on) return;
  Viz.on = want;
  invoke('audio_scope', { on: want }).catch(() => {});
  cancelAnimationFrame(Viz.raf);
  if (want) vizFrame(); else { Viz.bars.fill(0); Viz.peaks.fill(0); }
}
function vizFrame() {
  if (!Viz.on) return;
  Viz.raf = requestAnimationFrame(vizFrame);
  const cv = $('.nf-viz', NF.el); if (!cv) return;
  if (!Viz.busy) {
    Viz.busy = true;
    invoke('audio_spectrum', { bands: Viz.bars.length }).then(b => {
      // Up fast, down slowly, like a meter
      b.forEach((v, i) => { const x = v / 255; Viz.bars[i] = x > Viz.bars[i] ? x : Viz.bars[i] * 0.86 + x * 0.14; Viz.peaks[i] = Math.max(Viz.peaks[i] - 0.008, Viz.bars[i]); });
    }).catch(() => {}).finally(() => { Viz.busy = false; });
  }
  const W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const n = Viz.bars.length, gap = 3, bw = (W - gap * (n - 1)) / n;
  const color = getComputedStyle(NF.el).getPropertyValue('--nfc').trim() || '#1db954';
  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,.08)'); grad.addColorStop(1, color);
  for (let i = 0; i < n; i++) {
    const h = Math.max(2, Viz.bars[i] * H), x = i * (bw + gap);
    g.globalAlpha = 0.85; g.fillStyle = grad; g.fillRect(x, H - h, bw, h);
    g.globalAlpha = 0.9; g.fillStyle = '#fff'; g.fillRect(x, H - Viz.peaks[i] * H - 2, bw, 2);
  }
}
audio.addEventListener('play', () => vizToggle());
