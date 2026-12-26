'use strict';
/* Wax — the signal path: a quality badge under the playing song (FLAC 24/96, MP3 320…) that
   opens every step the sound goes through, from the file to the device. Loaded after app.js. */

const Sig = { props: new Map(), rate: 0 };
const npQ = document.createElement('button');
npQ.className = 'np-q'; npQ.id = 'np-q'; npQ.title = 'Signal path';
$('#np-artist').after(npQ);

const kHz = r => `${(r / 1000).toFixed(1).replace('.0', '')}`;
async function propsOf(t) {
  const p = realPath(t);
  if (!Sig.props.has(p)) Sig.props.set(p, invoke('audio_props', { path: p }).catch(() => null));
  return Sig.props.get(p);
}
const LOSSY = /^(Mpeg|Aac|Vorbis|Opus|Mpc|Mp4)$/;
function badge(info, t) {
  if (!info) return '';
  const ext = extOf(realPath(t));
  const lossless = LOSSLESS.test(realPath(t)) || (info.format === 'Mp4' && info.bitDepth > 0);
  const fmtName = { Mpeg: 'MP3', Mp4: lossless ? 'ALAC' : 'AAC', Flac: 'FLAC', Opus: 'OPUS', Vorbis: 'OGG', Wav: 'WAV', Aiff: 'AIFF', Ape: 'APE', WavPack: 'WV', Mpc: 'MPC' }[info.format] || ext;
  if (lossless || !LOSSY.test(info.format)) return `${fmtName} ${info.bitDepth ? `${info.bitDepth}/` : ''}${kHz(info.sampleRate)}`;
  return `${fmtName} ${info.bitrate ? info.bitrate : ''}`.trim();
}
async function paintSignal() {
  const t = S.tracks[P.current];
  if (!t || S.prefs.qualityBadge === false) { npQ.hidden = true; return; }
  const info = await propsOf(t);
  if (S.tracks[P.current] !== t) return;
  npQ.textContent = badge(info, t);
  npQ.hidden = !npQ.textContent;
  // Lossless and high resolution stand out a little
  npQ.classList.toggle('hq', !!info && (info.bitDepth > 16 || info.sampleRate > 48000));
}

async function showSignalPath() {
  const t = S.tracks[P.current]; if (!t) return;
  const info = await propsOf(t);
  if (audio.rust) Sig.rate = await invoke('audio_rate').catch(() => 0);
  const rust = audio.mode === 'rust', o = S.outInfo, steps = [];
  const step = (title, text, state = '') => steps.push(`<div class="sg-step ${state}"><div class="sg-dot"></div><div><b>${title}</b><span>${text}</span></div></div>`);
  step('File', info ? `${esc(badge(info, t))} · ${info.channels === 1 ? 'mono' : info.channels === 2 ? 'stereo' : `${info.channels} channels`}${info.bitrate ? ` · ${info.bitrate} kbps` : ''} · ${esc(realPath(t).split(/[\\/]/).pop())}` : esc(realPath(t)));
  step('Decoder', rust ? 'Wax\'s audio engine (Symphonia)' : 'The WebView\'s player (this format doesn\'t go through Wax\'s engine: no equalizer or crossfade)', rust ? '' : 'warn');
  if (rust) {
    const out = Sig.rate || o?.rate || 0;
    if (info?.sampleRate && out && info.sampleRate !== out) step('Sample rate', `${kHz(info.sampleRate)} → ${kHz(out)} kHz (high-quality conversion)`, 'change');
    else if (out) step('Sample rate', `${kHz(out)} kHz, as in the file (no conversion)`, 'ok');
    const g = gainFor(t);
    step('Volume leveling', S.prefs.normalize === 'off' ? 'Off' : g ? `${g > 0 ? '+' : ''}${g.toFixed(1)} dB (${S.prefs.normalize === 'album' ? 'per album' : 'per track'}${t.rg ? ', ReplayGain' : ', Wax\'s analysis'})` : 'On, no data for this song yet', g ? 'change' : '');
    const eq = eqState();
    step('Equalizer', eq.enabled ? `${esc(eq.preset)}${eq.preamp ? ` · preamp ${eq.preamp > 0 ? '+' : ''}${eq.preamp} dB` : ''}` : 'Off', eq.enabled ? 'change' : '');
    if (+S.prefs.crossfeed) step('Crossfeed', `Level ${S.prefs.crossfeed} (headphones)`, 'change');
    if ((audio.speed || 1) !== 1) step('Speed', `${speedLabel(audio.speed)}, same pitch`, 'change');
    if (S.prefs.crossfade) step('Crossfade', `${S.prefs.crossfade} s between songs${S.prefs.xfadeSameAlbum ? '' : ' (not within an album)'}`);
    step('Volume', `${Math.round((S.prefs.muted ? 0 : S.prefs.volume) * 100)} %${S.prefs.preventClip !== false ? ' · peaks kept from clipping' : ''}`);
    step('Output', o ? esc(outStatus()) : `The device Windows uses for sound · ${kHz(Sig.rate || 0)} kHz · shared (the Windows mixer)`, o?.exclusive ? 'ok' : '');
  } else step('Output', 'Windows\' default device');
  const pure = rust && info?.sampleRate === Sig.rate && S.prefs.normalize === 'off' && !eqState().enabled && !+S.prefs.crossfeed && (audio.speed || 1) === 1 && o?.exclusive;
  dialog(`<h2>Signal path</h2><p class="sub">${esc(t.title)} · ${esc(t.artist)}</p>
    <div class="sg">${steps.join('')}</div>
    <p class="sg-sum">${pure ? '● Only the volume touches the sound: no conversion, leveling or effects, straight to the device.' : 'Green: kept as it is · Blue: Wax changes the sound here'}</p>
    <div class="btns"><span class="grow"></span><button class="btn btn-green" data-d="ok">Close</button></div>`, 'wide');
  modalBg.onclick = e => { if (e.target === modalBg || e.target.closest('[data-d]')) closeDialog(); };
}
npQ.onclick = showSignalPath;
