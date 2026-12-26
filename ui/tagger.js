'use strict';
/* Wax — the tag editor (every field, a table of the files, the cover: like Mp3tag),
   renaming files from their tags, and the lyrics sync editor (like LRCGET). */

/* ───────────── Tag editor ───────────── */
const TX_LABELS = {
  title: 'Title', artist: 'Artist', album: 'Album', albumArtist: 'Album artist', trackNo: 'Track', trackTotal: 'of',
  discNo: 'Disc', discTotal: 'of', year: 'Year or date', genre: 'Genre', composer: 'Composer', comment: 'Comment',
  subtitle: 'Subtitle', grouping: 'Grouping', lyricist: 'Lyricist', conductor: 'Conductor', remixer: 'Remixer', arranger: 'Arranger',
  producer: 'Producer', label: 'Label', publisher: 'Publisher', copyright: 'Copyright', isrc: 'ISRC', barcode: 'Barcode',
  catalog: 'Catalog number', bpm: 'BPM', key: 'Key', mood: 'Mood', language: 'Language', originalDate: 'Original date',
  releaseDate: 'Release date', encodedBy: 'Encoded by', compilation: 'Compilation (1 = yes)',
  titleSort: 'Sort title', artistSort: 'Sort artist', albumSort: 'Sort album', albumArtistSort: 'Sort album artist',
};
const TX_MAIN = ['title', 'artist', 'album', 'albumArtist', 'trackNo', 'trackTotal', 'discNo', 'discTotal', 'year', 'genre', 'composer', 'comment'];
const TX_MORE = Object.keys(TX_LABELS).filter(k => !TX_MAIN.includes(k));
const TX_LIST = { artist: 1, genre: 1, composer: 1, lyricist: 1, conductor: 1, remixer: 1, arranger: 1, producer: 1 };
// Columns of the files table (editable per file)
const TX_COLS = [['trackNo', '#', 46], ['title', 'Title', 0], ['artist', 'Artist', 0], ['album', 'Album', 0], ['discNo', 'Disc', 46], ['year', 'Year', 70], ['genre', 'Genre', 0]];
let TX = null;

const txCommon = f => { const v = TX.vals.map(x => x[f] ?? ''); return v.every(x => x === v[0]) ? v[0] : null; };
const txExtraCommon = k => { const v = TX.ex.map(x => x[k] ?? null); return v.every(x => x === v[0]) ? v[0] : undefined; };
const txDirty = () => TX.vals.some((v, i) => Object.keys(TX_LABELS).some(f => (v[f] ?? '') !== (TX.orig[i][f] ?? '')))
  || TX.ex.some((v, i) => Object.keys({ ...v, ...TX.exOrig[i] }).some(k => (v[k] ?? null) !== (TX.exOrig[i][k] ?? null))) || TX.cover != null;

async function editTags(idxs) {
  const ts = idxs.map(i => S.tracks[i]).filter(t => t && !t.cue);
  if (!ts.length) { toast("Songs inside a CUE sheet can't be edited from Wax"); return; }
  ts.sort((a, b) => cmp(albumKeyOf(a), albumKeyOf(b)) || (a._disc - b._disc) || (a.trackNo - b.trackNo) || cmp(a.path, b.path));
  const d = dialog(`<h2>Edit info</h2><p class="sub">Reading ${plural(ts.length, 'file', 'files')}…</p><div class="ly-status"><span class="spin"></span></div>`, 'tagx');
  modalBg.onclick = e => { if (e.target === modalBg) closeDialog(); };
  let rs;
  try { rs = await invoke('read_tags', { paths: ts.map(t => t.path) }); }
  catch (e) { d.innerHTML = `<h2>Edit info</h2><p class="sub">${esc(String(e))}</p><div class="btns"><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Close</button></div>`; modalBg.onclick = () => closeDialog(); return; }
  if (!d.isConnected) return;
  const orig = rs.map(r => ({ ...r.fields }));
  const exOrig = rs.map(r => { const o = {}; for (const x of r.extra) o[x.key] = o[x.key] != null ? `${o[x.key]}; ${x.value}` : x.value; return o; });
  TX = { ts, rs, orig, vals: orig.map(o => ({ ...o })), exOrig, ex: exOrig.map(o => ({ ...o })), cover: null, coverPreview: null, more: false, tab: 'fields' };
  txDraw();
}

function txInfo() {
  const rs = TX.rs;
  const size = rs.reduce((s, r) => s + (r.info.size || 0), 0);
  const mb = b => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(1) + ' MB';
  if (rs.length === 1) {
    const i = rs[0].info;
    return [i.format, i.sampleRate && `${(i.sampleRate / 1000).toFixed(1).replace('.0', '')} kHz`, i.bitDepth && `${i.bitDepth} bit`,
      i.bitrate && `${i.bitrate} kbps`, i.channels && (i.channels === 1 ? 'mono' : i.channels === 2 ? 'stereo' : `${i.channels} channels`),
      fmt(i.duration), mb(size), i.tag && `${i.tag} tag`].filter(Boolean).map(esc).join(' · ');
  }
  const kinds = {}; for (const r of rs) kinds[r.info.format] = (kinds[r.info.format] || 0) + 1;
  return `${plural(rs.length, 'file', 'files')} · ${Object.entries(kinds).map(([k, n]) => `${n} ${esc(k)}`).join(', ')} · ${mb(size)}`;
}

function txCoverHtml() {
  if (TX.cover === 'remove') return `<div class="tx-cv none">${ic('note', 40)}<span>The covers will be removed</span></div>`;
  if (TX.cover) return `<div class="tx-cv" style="background-image:url(&quot;${esc(fileUrl(TX.cover))}&quot;)"></div><div class="tx-cvi">New cover</div>`;
  const covers = TX.rs.map(r => r.cover?.path || '');
  const same = covers.every(c => c === covers[0]);
  if (same && covers[0]) {
    const c = TX.rs[0].cover;
    return `<div class="tx-cv" style="background-image:url(&quot;${esc(fileUrl(c.path))}&quot;)"></div><div class="tx-cvi">${c.width ? `${c.width}×${c.height} · ` : ''}${Math.round(c.bytes / 1024)} KB${c.mime ? ' · ' + esc(c.mime.replace('image/', '').toUpperCase()) : ''}</div>`;
  }
  return `<div class="tx-cv none">${ic('note', 40)}<span>${same ? 'No embedded cover' : 'Different covers'}</span></div>`;
}

function txField(f) {
  const v = txCommon(f), mixed = v === null, long = f === 'comment';
  const attrs = `data-f="${f}" spellcheck="false" placeholder="${mixed ? '(different values: kept)' : ''}"`;
  return `<label class="tx-f tx-${f}${long ? ' wide' : ''}"><span>${TX_LABELS[f]}${TX_LIST[f] ? ' <i>(separate with ;)</i>' : ''}</span>
    <div class="tx-in">${long ? `<textarea rows="2" ${attrs}>${esc(v ?? '')}</textarea>` : `<input ${attrs} value="${esc(v ?? '')}">`}
    ${mixed ? `<button class="ib" data-clear="${f}" title="Empty this field in every file">${ic('x', 12)}</button>` : ''}</div></label>`;
}

function txFieldsHtml() {
  const keys = [...new Set(TX.ex.flatMap(o => Object.keys(o)))].filter(k => TX.ex.some(o => o[k] != null)).sort();
  return `<div class="tx-form">${TX_MAIN.map(txField).join('')}</div>
    <button class="tx-more" data-d="more">${ic(TX.more ? 'up' : 'down', 12)} ${TX.more ? 'Fewer fields' : 'More fields'} <span class="sub">(credits, label, ISRC, BPM, sorting…)</span></button>
    ${TX.more ? `<div class="tx-form">${TX_MORE.map(txField).join('')}</div>` : ''}
    <h3 class="tx-h">Other fields in the files</h3>
    <div class="tx-extra">${keys.map(k => { const v = txExtraCommon(k); return `<div class="tx-xr"><code title="${esc(k)}">${esc(k)}</code>
      <input data-x="${esc(k)}" value="${esc(v ?? '')}" placeholder="${v === undefined ? '(different values: kept)' : ''}" spellcheck="false">
      <button class="ib" data-xdel="${esc(k)}" title="Remove this field">${ic('x', 12)}</button></div>`; }).join('') || '<p class="sub">None.</p>'}
      <div class="tx-xr add"><input id="tx-nk" placeholder="New field (e.g. MOOD)" spellcheck="false"><input id="tx-nv" placeholder="Value" spellcheck="false"><button class="btn btn-ghost btn-sm" data-d="addx">Add</button></div>
    </div>`;
}

function txFilesHtml() {
  const name = p => p.split(/[\\/]/).pop();
  return `<div class="tx-files"><table><thead><tr><th>File</th>${TX_COLS.map(([, l, w]) => `<th${w ? ` style="width:${w}px"` : ''}>${l}</th>`).join('')}</tr></thead><tbody>
    ${TX.ts.map((t, r) => `<tr><td class="fn" title="${esc(t.path)}">${esc(name(t.path))}</td>${TX_COLS.map(([f]) => `<td><input data-r="${r}" data-cf="${f}" value="${esc(TX.vals[r][f] ?? '')}" spellcheck="false"></td>`).join('')}</tr>`).join('')}
  </tbody></table></div>`;
}

function txDraw() {
  if (!TX) return;
  // (a confirmation box replaces the dialog: it's drawn again)
  const d = (modalBg.classList.contains('open') && $('.dlg.tagx', modalBg)) || dialog('', 'tagx');
  const one = TX.ts.length === 1;
  const sameAlbum = new Set(TX.ts.map(albumKeyOf)).size === 1;
  const scroll = $('.tx-main', d)?.scrollTop || 0;
  d.innerHTML = `<div class="tx-top"><div class="grow"><h2>${one ? 'Edit info' : `Edit ${TX.ts.length} songs`}</h2>
      <p class="sub path">${one ? esc(TX.ts[0].path) : sameAlbum ? esc(TX.ts[0].album || '') : 'Fields left as "different values" keep each file\'s own value'}</p></div>
      <div class="tx-tabs"><button class="${TX.tab === 'fields' ? 'on' : ''}" data-tab="fields">Fields</button><button class="${TX.tab === 'files' ? 'on' : ''}" data-tab="files">Files (${TX.ts.length})</button></div></div>
    <div class="tx-body">
      <aside class="tx-side">${txCoverHtml()}
        <div class="tx-cvb"><button class="btn btn-ghost btn-sm" data-d="cv-pick">Choose image…</button>${TX.rs.some(r => r.pictures) && TX.cover !== 'remove' ? '<button class="btn btn-ghost btn-sm" data-d="cv-rm">Remove</button>' : ''}${TX.cover != null ? '<button class="btn btn-ghost btn-sm" data-d="cv-undo">Undo</button>' : ''}</div>
        <div class="tx-info">${txInfo()}</div>
        ${TX.rs.some(r => r.error) ? `<div class="tx-err">${esc(TX.rs.find(r => r.error).error)}</div>` : ''}
      </aside>
      <section class="tx-main">${TX.tab === 'files' ? txFilesHtml() : txFieldsHtml()}</section>
    </div>
    <div class="btns"><button class="btn btn-ghost" data-d="actions">Actions ${ic('down', 12)}</button><span class="grow"></span>
      <button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="save">Save</button></div>`;
  $('.tx-main', d).scrollTop = scroll;
  d.oninput = txInput;
  modalBg.onclick = txClick;
  modalBg.onkeydown = e => {
    if (e.key === 'Escape') { e.stopPropagation(); txClose(); }
    if (e.key === 'Enter' && e.ctrlKey) txSave();
    if (e.key === 'Enter' && e.target.id === 'tx-nv') $('[data-d="addx"]', d).click();
  };
}

// Typing updates the values right away; the other view is redrawn when shown
function txInput(e) {
  const el = e.target;
  if (el.dataset.f) {
    const f = el.dataset.f;
    for (const v of TX.vals) v[f] = el.value;
    const x = el.closest('.tx-in')?.querySelector('[data-clear]'); if (x) x.remove();
    el.placeholder = '';
  } else if (el.dataset.cf) {
    TX.vals[+el.dataset.r][el.dataset.cf] = el.value;
  } else if (el.dataset.x != null) {
    for (const o of TX.ex) o[el.dataset.x] = el.value;
    el.placeholder = '';
  }
}

async function txClose() {
  if (TX && txDirty() && !await confirmBox('Discard the changes?', "The tags you edited won't be saved.", 'Discard')) { if (TX) txDraw(); return; }
  TX = null; closeDialog();
}

async function txClick(e) {
  if (e.target === modalBg) { txClose(); return; }
  const tab = e.target.closest('[data-tab]')?.dataset.tab;
  if (tab) { TX.tab = tab; txDraw(); return; }
  const clear = e.target.closest('[data-clear]')?.dataset.clear;
  if (clear) { for (const v of TX.vals) v[clear] = ''; txDraw(); return; }
  const xdel = e.target.closest('[data-xdel]')?.dataset.xdel;
  if (xdel) { for (const o of TX.ex) o[xdel] = null; txDraw(); return; }
  const b = e.target.closest('[data-d]')?.dataset.d;
  if (!b) return;
  if (b === 'cancel') txClose();
  else if (b === 'save') txSave();
  else if (b === 'more') { TX.more = !TX.more; txDraw(); }
  else if (b === 'addx') {
    const k = $('#tx-nk').value.trim().toUpperCase().replace(/\s+/g, '_'), v = $('#tx-nv').value.trim();
    if (!k || !v) { toast('Write the name of the field and its value'); return; }
    for (const o of TX.ex) o[k] = v;
    txDraw();
  }
  else if (b === 'cv-pick') { const f = await invoke('pick_image'); if (f) { TX.cover = f; txDraw(); } }
  else if (b === 'cv-rm') { TX.cover = 'remove'; txDraw(); }
  else if (b === 'cv-undo') { TX.cover = null; txDraw(); }
  else if (b === 'actions') {
    const r = e.target.closest('[data-d]').getBoundingClientRect();
    const idxs = TX.ts.map(t => S.byPath.get(t.path));
    const leave = async fn => { if (txDirty() && !await confirmBox('Leave the editor?', "The tags you edited here won't be saved.", 'Leave')) { txDraw(); return; } TX = null; closeDialog(); fn(); };
    openMenu(r.left, r.top - 8, [
      { label: 'Number the tracks (in this order)', act: txNumber },
      { label: 'Replace text…', act: txReplace },
      { label: 'Fix capitalization', sub: [['title', 'Title Case'], ['sentence', 'Sentence case'], ['every', 'Every Word']].map(([m, l]) => ({ label: l, act: () => txCase(m) })) },
      { label: 'Copy the artist to the album artist', act: () => { TX.vals.forEach(v => { v.albumArtist = (v.artist || '').split(';')[0].trim(); }); txDraw(); } },
      '-',
      { label: 'Tags from the file names…', act: () => leave(() => tagsFromFilename(idxs)) },
      { label: 'Rename the files from the tags…', act: () => leave(() => renameFromTags(idxs)) },
      { label: 'Fill in from MusicBrainz…', act: () => leave(() => musicBrainz(idxs)), disabled: new Set(TX.ts.map(albumKeyOf)).size !== 1 },
    ]);
    const m = $('#menu'); if (m) m.style.top = Math.max(4, r.top - m.getBoundingClientRect().height - 6) + 'px';
  }
}

// Track numbers 1…N in the order of the list, per disc
function txNumber() {
  const per = new Map();
  TX.vals.forEach((v, i) => { const disc = parseInt(v.discNo) || discOf(TX.ts[i]) || 1; per.set(disc, [...(per.get(disc) || []), i]); });
  for (const list of per.values()) list.forEach((i, k) => { TX.vals[i].trackNo = String(k + 1); TX.vals[i].trackTotal = String(list.length); });
  txDraw(); toast('Tracks numbered: save to write them');
}
function txCase(mode) {
  for (const v of TX.vals) for (const f of ['title', 'album']) if (v[f]) v[f] = fixCase(v[f], mode);
  txDraw(); toast('Titles and album fixed: save to write them');
}
function txReplace() {
  const fields = Object.keys(TX_LABELS);
  const box = document.createElement('div');
  box.className = 'tx-rep';
  box.innerHTML = `<h3>Replace text</h3>
    <div class="tx-rep-row"><select class="sel" id="rp-f"><option value="*">Every field</option>${fields.map(f => `<option value="${f}">${TX_LABELS[f].replace(' (1 = yes)', '')}</option>`).join('')}</select></div>
    <div class="tx-rep-row"><input class="txt" id="rp-a" placeholder="Find" spellcheck="false"><input class="txt" id="rp-b" placeholder="Replace with" spellcheck="false"></div>
    <div class="tx-rep-row"><label class="chk inline"><input type="checkbox" id="rp-re"> Regular expression</label><label class="chk inline"><input type="checkbox" id="rp-cs"> Match case</label>
      <span class="grow"></span><span class="sub" id="rp-n"></span><button class="btn btn-ghost btn-sm" data-rp="close">Close</button><button class="btn btn-green btn-sm" data-rp="go">Replace</button></div>`;
  $('.tx-main').prepend(box);
  $('#rp-a').focus();
  const make = () => {
    const a = $('#rp-a').value; if (!a) return null;
    const flags = 'g' + ($('#rp-cs').checked ? '' : 'i');
    try { return new RegExp($('#rp-re').checked ? a : a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags); } catch { return null; }
  };
  const targets = () => { const f = $('#rp-f').value; return f === '*' ? fields : [f]; };
  const count = () => { const re = make(); if (!re) { $('#rp-n').textContent = ''; return; } let n = 0; for (const v of TX.vals) for (const f of targets()) n += (String(v[f] ?? '').match(re) || []).length; $('#rp-n').textContent = plural(n, 'match', 'matches'); };
  box.oninput = e => { e.stopPropagation(); count(); };
  box.onchange = count;
  box.onclick = e => {
    e.stopPropagation();
    const w = e.target.closest('[data-rp]')?.dataset.rp;
    if (w === 'close') box.remove();
    if (w !== 'go') return;
    const re = make(); if (!re) { toast('Write what to find (or check the regular expression)'); return; }
    for (const v of TX.vals) for (const f of targets()) if (v[f]) v[f] = v[f].replace(re, $('#rp-b').value);
    txDraw();
  };
}

async function txSave() {
  if (!TX) return;
  const { ts, vals, orig, ex, exOrig, cover } = TX;
  const list = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean);
  const ups = [];
  ts.forEach((t, i) => {
    const u = { path: t.path }, edits = { fields: {}, extra: [] };
    let any = false;
    for (const f of Object.keys(TX_LABELS)) {
      const v = (vals[i][f] ?? '').trim();
      if (v === (orig[i][f] ?? '').trim()) continue;
      any = true;
      if (f === 'title' || f === 'album' || f === 'albumArtist') u[f] = v;
      else if (f === 'artist') { const a = list(v); u.artist = a.join(', '); if (a.length > 1) u.artists = a; }
      else if (f === 'trackNo' || f === 'discNo') u[f] = parseInt(v) || 0;
      else if (f === 'genre') u.genres = list(v);
      else edits.fields[f] = v;
    }
    for (const k of new Set([...Object.keys(ex[i]), ...Object.keys(exOrig[i])])) {
      const v = ex[i][k] ?? null, o = exOrig[i][k] ?? null;
      if (v === o || (v ?? '').trim() === (o ?? '').trim()) continue;
      edits.extra.push({ key: k, value: v && v.trim() ? v.trim() : null }); any = true;
    }
    if (cover != null) { edits.cover = cover; any = true; }
    if (Object.keys(edits.fields).length || edits.extra.length || edits.cover) u.edits = edits;
    if (any) ups.push(u);
  });
  const albums = [...new Set(ts.map(albumKeyOf))].map(k => S.albumMap.get(k)).filter(Boolean);
  TX = null; closeDialog();
  if (!ups.length) return;
  await writeTags(ups);
  // A new or removed embedded cover: Wax's copy of the album's cover is made again
  if (cover != null) {
    for (const a of albums) await invoke('reset_image', { kind: 'album', name: coverName(a) }).catch(() => {});
    S.imgStamp = Date.now(); coverP.clear(); rerender();
  }
  // Formats that can't keep a custom field drop it: say so
  const withExtra = ups.filter(u => u.edits?.extra?.some(x => x.value));
  if (withExtra.length) {
    const back = await invoke('read_tags', { paths: withExtra.map(u => u.path) }).catch(() => []);
    const lost = new Set();
    back.forEach((r, k) => { for (const x of withExtra[k].edits.extra) if (x.value && !r.extra.some(y => y.key.toLowerCase() === x.key.toLowerCase())) lost.add(x.key); });
    if (lost.size) toast(`This file type couldn't keep: ${[...lost].join(', ')}`, 6000);
  }
}

/* ───────────── Renaming files from their tags ───────────── */
const RENAME_PATTERNS = ['{track} - {title}', '{track}. {title}', '{track} {title}', '{artist} - {title}', '{track} - {artist} - {title}', '{disc}-{track} - {title}'];
function renameFromTags(idxs) {
  const ts = idxs.map(i => S.tracks[i]).filter(t => t && !t.cue);
  if (!ts.length) return;
  let pattern = S.prefs.renamePattern || RENAME_PATTERNS[0];
  const target = t => {
    const vals = { track: t.trackNo ? String(t.trackNo).padStart(2, '0') : '', title: t.title, artist: t.artist, album: t.album, year: t.year || '', disc: t.discNo || 1, albumartist: t.albumArtist || t.artist };
    const name = safeName(pattern.replace(/\{([^}]+)\}/g, (_, k) => vals[k.toLowerCase()] ?? '').replace(/[\\/]/g, '-').replace(/^\s*[-.]\s*/, '').trim());
    if (!name) return null;
    return dirOf(t.path) + t.path.slice(dirOf(t.path).length, dirOf(t.path).length + 1) + name + (t.path.match(/\.[^.\\/]+$/)?.[0] || '');
  };
  const plan = () => {
    const moves = [], seen = new Set(); let clash = 0;
    for (const t of ts) {
      const to = target(t);
      if (!to || to === t.path) continue;
      if (seen.has(to.toLowerCase()) || (to.toLowerCase() !== t.path.toLowerCase() && S.byPath.has(to))) { clash++; continue; }
      seen.add(to.toLowerCase()); moves.push({ from: t.path, to });
    }
    return { moves, clash };
  };
  const draw = () => {
    const { moves, clash } = plan();
    const nm = p => p.split(/[\\/]/).pop();
    return `<h2>Rename the files from the tags</h2>
      <p class="sub">${plural(ts.length, 'song', 'songs')}; they stay in their folder. Variables: {track} {title} {artist} {album} {albumartist} {disc} {year}</p>
      <div class="pat-pick"><select class="sel" id="rn-preset">${RENAME_PATTERNS.map(p => `<option ${p === pattern ? 'selected' : ''}>${esc(p)}</option>`).join('')}${RENAME_PATTERNS.includes(pattern) ? '' : `<option selected>${esc(pattern)}</option>`}</select>
        <input class="txt grow" id="rn-pat" value="${esc(pattern)}" spellcheck="false"></div>
      <div class="mb-map fn-map">${moves.slice(0, 300).map(m => `<div class="mb-row"><span class="o">${esc(nm(m.from))}</span><span class="arr">→</span><span class="nw">${esc(nm(m.to))}</span></div>`).join('') || '<p class="sub" style="padding:10px">Every file already has that name.</p>'}</div>
      <div class="btns"><span class="sub">${clash ? `${clash} skipped (same name)` : ''}</span><span class="grow"></span><button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="go" ${moves.length ? '' : 'disabled'}>Rename ${plural(moves.length, 'file', 'files')}</button></div>`;
  };
  const d = dialog(draw(), 'wide');
  const redraw = () => { const pos = $('#rn-pat', d)?.selectionStart, f = document.activeElement?.id; d.innerHTML = draw(); if (f === 'rn-pat') { const i = $('#rn-pat', d); i.focus(); i.setSelectionRange(pos, pos); } };
  d.oninput = e => { if (e.target.id === 'rn-pat') { pattern = e.target.value; redraw(); } };
  d.onchange = e => { if (e.target.id === 'rn-preset') { pattern = e.target.value; redraw(); } };
  modalBg.onkeydown = e => { if (e.key === 'Escape') closeDialog(); };
  modalBg.onclick = async e => {
    const b = e.target.closest('[data-d]')?.dataset.d;
    if (b === 'cancel' || e.target === modalBg) { closeDialog(); return; }
    if (b !== 'go') return;
    const { moves } = plan(); if (!moves.length) return;
    S.prefs.renamePattern = pattern; savePrefs();
    closeDialog();
    const r = await runMoves(moves);
    if (!r) return;
    if (r.moved.length) { S.prefs.lastOrganize = { when: Date.now(), moves: r.moved.map(([from, to]) => ({ from, to })) }; savePrefs(); }
    toast(r.errors.length ? `${r.moved.length} renamed, ${r.errors.length} failed: ${r.errors[0]}` : plural(r.moved.length, 'file renamed', 'files renamed') + ' · it can be undone from the ··· menu', 5000);
  };
}

/* ───────────── Lyrics sync editor (like LRCGET) ─────────────
   Each line gets the time it starts: play the song and press Enter (or "Sync line") as each
   line begins. Times can be nudged, lines edited, added or removed; then save the .lrc. */
const LSE = { t: null, lines: [], cur: 0, raf: 0, meta: {} };
const lrcTime = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${String(m).padStart(2, '0')}:${r.toFixed(2).padStart(5, '0')}`; };

async function lyricsEditor(i) {
  const t = S.tracks[i]; if (!t) return;
  if (t.cue) { toast("Songs inside a CUE sheet can't have their own .lrc"); return; }
  if (t._party != null) { toast("This song is the host's: its lyrics can't be edited here"); return; }
  let raw = L.path === t.path ? L.raw : '';
  if (!raw) {
    const r = await invoke('get_lyrics', { path: t.path, title: t.title, artist: t.artist, album: t.album, duration: t.duration || 0, online: S.prefs.lyricsOnline !== false, force: false }).catch(() => null);
    raw = r?.synced || r?.plain || '';
  }
  LSE.t = t; LSE.cur = 0; LSE.meta = {};
  LSE.lines = [];
  for (const line of raw.split(/\r?\n/)) {
    const meta = line.match(/^\s*\[(ti|ar|al|by|length|offset|re|ve|au|#):?\s*([^\]]*)\]\s*$/i);
    if (meta) { LSE.meta[meta[1].toLowerCase()] = meta[2]; continue; }
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    const text = line.replace(/\[\d+:\d+(?:[.:]\d+)?\]/g, '').trim();
    if (tags.length) for (const m of tags) LSE.lines.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), text });
    else LSE.lines.push({ t: null, text: line.trim() });
  }
  const off = +LSE.meta.offset || 0;
  if (off) for (const l of LSE.lines) if (l.t != null) l.t = Math.max(0, l.t - off / 1000);
  delete LSE.meta.offset;
  LSE.lines.sort((a, b) => (a.t == null || b.t == null) ? 0 : a.t - b.t);
  // Blank lines at the ends are dropped; in the middle they're kept (an instrumental break)
  while (LSE.lines.length && !LSE.lines[0].text && LSE.lines[0].t == null) LSE.lines.shift();
  while (LSE.lines.length && !LSE.lines.at(-1).text && LSE.lines.at(-1).t == null) LSE.lines.pop();
  LSE.mode = LSE.lines.length ? 'sync' : 'text';
  lsDraw();
}

const lsIsCurrent = () => S.tracks[P.current]?.path === LSE.t?.path;
function lsDraw() {
  const t = LSE.t;
  const d = dialog(`<div class="tx-top"><div class="grow"><h2>Sync lyrics</h2><p class="sub">${esc(t.title)} — ${esc(t.artist)}</p></div>
      <div class="tx-tabs"><button class="${LSE.mode === 'sync' ? 'on' : ''}" data-m="sync">Sync</button><button class="${LSE.mode === 'text' ? 'on' : ''}" data-m="text">Edit text</button></div></div>
    ${LSE.mode === 'text' ? `<p class="sub">Paste or write the lyrics, one line per line. Times already in [mm:ss.xx] form are kept.</p>
      <textarea class="ls-text" spellcheck="false">${esc(lsToText(true))}</textarea>` : `
    <div class="ls-player">
      <button class="ib play" data-ls="play" title="Play / pause (Space)">${ic(lsIsCurrent() && !audio.paused ? 'pause' : 'play', 18)}</button>
      <span class="ls-time" id="ls-time">0:00</span>
      <input type="range" class="ls-seek" id="ls-seek" min="0" max="${Math.round((t.duration || 1) * 10)}" value="0">
      <span class="ls-time">${fmt(t.duration)}</span>
      <button class="btn btn-ghost btn-sm" data-ls="back" title="Back 3 s (←)">−3 s</button>
    </div>
    <div class="ls-tools">
      <button class="btn btn-green btn-sm" data-ls="stamp" title="Enter">Sync line ⏎</button>
      <button class="btn btn-ghost btn-sm" data-ls="minus" title="Alt + ←">−0.1 s</button>
      <button class="btn btn-ghost btn-sm" data-ls="plus" title="Alt + →">+0.1 s</button>
      <button class="btn btn-ghost btn-sm" data-ls="jump" title="Play from the selected line (J)">Play line</button>
      <button class="btn btn-ghost btn-sm" data-ls="unstamp" title="Delete">Clear time</button>
      <span class="grow"></span>
      <button class="btn btn-ghost btn-sm" data-ls="all-minus" title="Move every time 0.1 s earlier">All −0.1 s</button>
      <button class="btn btn-ghost btn-sm" data-ls="all-plus" title="Move every time 0.1 s later">All +0.1 s</button>
    </div>
    <div class="ls-lines" id="ls-lines">${LSE.lines.map((l, i) => lsRow(l, i)).join('')}</div>
    <p class="sub ls-help">Play the song and press <b>Enter</b> as each line starts. <b>↑ ↓</b> choose a line · <b>Alt + ← →</b> nudge it · <b>Space</b> play / pause · double-click a line's text to edit it.</p>`}
    <div class="btns"><label class="chk inline"><input type="checkbox" id="ls-embed" ${S.prefs.lsEmbed ? 'checked' : ''}> Also embed in the file</label><span class="grow"></span>
      <button class="btn btn-ghost" data-d="cancel">Cancel</button><button class="btn btn-green" data-d="save">Save .lrc</button></div>`, 'tagx lsx');
  if (LSE.mode === 'text') $('.ls-text', d).focus();
  else { lsMark(); lsLoop(); }
  modalBg.onclick = lsClick;
  modalBg.onkeydown = lsKey;
  d.oninput = e => { if (e.target.dataset.lt != null) LSE.lines[+e.target.dataset.lt].text = e.target.value; if (e.target.id === 'ls-seek') lsSeek(e.target.value / 10); };
}
const lsRow = (l, i) => `<div class="ls-row${i === LSE.cur ? ' cur' : ''}" data-i="${i}"><button class="ls-ts${l.t == null ? ' none' : ''}" data-ts="${i}" title="Play from here">${l.t == null ? '--:--.--' : lrcTime(l.t)}</button>
  <input class="ls-tx" data-lt="${i}" value="${esc(l.text)}" placeholder="♪ (instrumental)" spellcheck="false" readonly>
  <button class="ib" data-add="${i}" title="Insert a line below">${ic('plus', 12)}</button><button class="ib" data-del="${i}" title="Remove the line">${ic('x', 12)}</button></div>`;

function lsToText(withTimes) {
  return LSE.lines.map(l => (withTimes && l.t != null ? `[${lrcTime(l.t)}]` : '') + l.text).join('\n');
}
function lsFromText(text) {
  LSE.lines = text.split(/\r?\n/).map(line => {
    const m = line.match(/^\s*\[(\d+):(\d+(?:[.:]\d+)?)\]/);
    return { t: m ? +m[1] * 60 + parseFloat(m[2].replace(':', '.')) : null, text: line.replace(/\[\d+:\d+(?:[.:]\d+)?\]/g, '').trim() };
  });
  while (LSE.lines.length && !LSE.lines.at(-1).text && LSE.lines.at(-1).t == null) LSE.lines.pop();
  LSE.cur = Math.min(LSE.cur, Math.max(0, LSE.lines.length - 1));
}

// The song in the editor plays in Wax's player (it's loaded the first time Play is pressed)
function lsPlay() {
  if (!lsIsCurrent()) { const i = S.byPath.get(LSE.t.path); if (i === undefined) return; playTrack(i, true); }
  else togglePlay();
  setTimeout(lsSyncBtn, 80);
}
function lsSeek(s) {
  if (!lsIsCurrent()) { const i = S.byPath.get(LSE.t.path); if (i === undefined) return; playTrack(i, true, { startAt: Math.max(0, s) }); setTimeout(lsSyncBtn, 80); return; }
  audio.currentTime = Math.max(0, s);
}
const lsNow = () => lsIsCurrent() ? audio.currentTime : 0;
const lsSyncBtn = () => { const b = $('[data-ls="play"]'); if (b) b.innerHTML = ic(lsIsCurrent() && !audio.paused ? 'pause' : 'play', 18); };

function lsMark() {
  const box = $('#ls-lines'); if (!box) return;
  const now = lsNow();
  let playing = -1;
  if (lsIsCurrent()) LSE.lines.forEach((l, i) => { if (l.t != null && l.t <= now + 0.05 && (playing < 0 || l.t >= LSE.lines[playing].t)) playing = i; });
  $$('.ls-row', box).forEach((r, i) => { r.classList.toggle('cur', i === LSE.cur); r.classList.toggle('now', i === playing); });
}
function lsScroll() {
  const box = $('#ls-lines'), row = box && $(`.ls-row[data-i="${LSE.cur}"]`, box);
  if (row) box.scrollTo({ top: row.offsetTop - box.clientHeight * 0.4, behavior: 'smooth' });
}
function lsLoop() {
  cancelAnimationFrame(LSE.raf);
  const tick = () => {
    if (!LSE.t || !$('#ls-lines')) { LSE.raf = 0; return; }
    const now = lsNow();
    const tm = $('#ls-time'); if (tm) tm.textContent = lrcTime(now).replace(/^0/, '');
    const sk = $('#ls-seek'); if (sk && document.activeElement !== sk) sk.value = Math.round(now * 10);
    lsMark();
    LSE.raf = requestAnimationFrame(tick);
  };
  LSE.raf = requestAnimationFrame(tick);
}
function lsUpdateRow(i) {
  const row = $(`.ls-row[data-i="${i}"]`); if (!row) return;
  row.outerHTML = lsRow(LSE.lines[i], i);
}
function lsStamp() {
  if (!LSE.lines.length) return;
  if (!lsIsCurrent() || audio.paused) { toast('Play the song first, then press Enter as each line starts'); return; }
  LSE.lines[LSE.cur].t = Math.max(0, lsNow() - 0.15);   // reaction time
  lsUpdateRow(LSE.cur);
  if (LSE.cur < LSE.lines.length - 1) LSE.cur++;
  lsMark(); lsScroll();
}
function lsNudge(i, d) {
  const l = LSE.lines[i]; if (!l || l.t == null) return;
  l.t = Math.max(0, Math.round((l.t + d) * 100) / 100);
  lsUpdateRow(i); lsMark();
}

function lsKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); lsClose(); return; }
  if (LSE.mode !== 'sync') return;
  const typing = e.target.classList?.contains('ls-tx') && !e.target.readOnly;
  if (typing) { if (e.key === 'Enter') { e.target.readOnly = true; e.target.blur(); e.preventDefault(); } return; }
  if (e.target.id === 'ls-seek' && e.key.startsWith('Arrow')) return;
  const k = e.key;
  if (k === 'Enter') { e.preventDefault(); lsStamp(); }
  else if (k === ' ') { e.preventDefault(); lsPlay(); }
  else if (k === 'ArrowUp') { e.preventDefault(); LSE.cur = Math.max(0, LSE.cur - 1); lsMark(); lsScroll(); }
  else if (k === 'ArrowDown') { e.preventDefault(); LSE.cur = Math.min(LSE.lines.length - 1, LSE.cur + 1); lsMark(); lsScroll(); }
  else if (k === 'ArrowLeft' && e.altKey) { e.preventDefault(); lsNudge(LSE.cur, -0.1); }
  else if (k === 'ArrowRight' && e.altKey) { e.preventDefault(); lsNudge(LSE.cur, 0.1); }
  else if (k === 'ArrowLeft') { e.preventDefault(); lsSeek(lsNow() - 3); }
  else if (k === 'ArrowRight') { e.preventDefault(); lsSeek(lsNow() + 3); }
  else if (k === 'Delete') { e.preventDefault(); LSE.lines[LSE.cur].t = null; lsUpdateRow(LSE.cur); lsMark(); }
  else if (k.toLowerCase() === 'j') { const l = LSE.lines[LSE.cur]; if (l?.t != null) lsSeek(l.t - 0.5); }
  e.stopPropagation();
}

async function lsClick(e) {
  if (e.target === modalBg) { lsClose(); return; }
  const m = e.target.closest('[data-m]')?.dataset.m;
  if (m && m !== LSE.mode) { if (LSE.mode === 'text') lsFromText($('.ls-text').value); LSE.mode = m; lsDraw(); return; }
  const ts = e.target.closest('[data-ts]')?.dataset.ts;
  if (ts != null) { LSE.cur = +ts; lsMark(); const l = LSE.lines[+ts]; if (l.t != null) lsSeek(l.t); return; }
  const add = e.target.closest('[data-add]')?.dataset.add;
  if (add != null) { LSE.lines.splice(+add + 1, 0, { t: null, text: '' }); LSE.cur = +add + 1; lsDraw(); const inp = $(`[data-lt="${LSE.cur}"]`); inp.readOnly = false; inp.focus(); return; }
  const del = e.target.closest('[data-del]')?.dataset.del;
  if (del != null) { LSE.lines.splice(+del, 1); LSE.cur = Math.min(LSE.cur, Math.max(0, LSE.lines.length - 1)); lsDraw(); return; }
  const row = e.target.closest('.ls-row');
  if (row && e.target.classList.contains('ls-tx')) {
    LSE.cur = +row.dataset.i; lsMark();
    if (e.detail === 2) { e.target.readOnly = false; e.target.focus(); }
    return;
  }
  const a = e.target.closest('[data-ls]')?.dataset.ls;
  if (a === 'play') lsPlay();
  else if (a === 'back') lsSeek(lsNow() - 3);
  else if (a === 'stamp') lsStamp();
  else if (a === 'minus') lsNudge(LSE.cur, -0.1);
  else if (a === 'plus') lsNudge(LSE.cur, 0.1);
  else if (a === 'jump') { const l = LSE.lines[LSE.cur]; if (l?.t != null) lsSeek(l.t - 0.5); else toast('That line has no time yet'); }
  else if (a === 'unstamp') { if (LSE.lines[LSE.cur]) { LSE.lines[LSE.cur].t = null; lsUpdateRow(LSE.cur); lsMark(); } }
  else if (a === 'all-minus' || a === 'all-plus') { const d = a === 'all-plus' ? 0.1 : -0.1; LSE.lines.forEach((l, i) => { if (l.t != null) l.t = Math.max(0, Math.round((l.t + d) * 100) / 100); }); lsDraw(); }
  const b = e.target.closest('[data-d]')?.dataset.d;
  if (b === 'cancel') lsClose();
  else if (b === 'save') lsSave();
}

function lsClose() { cancelAnimationFrame(LSE.raf); LSE.raf = 0; LSE.t = null; closeDialog(); }

async function lsSave() {
  if (LSE.mode === 'text') lsFromText($('.ls-text').value);
  const t = LSE.t;
  const embed = $('#ls-embed')?.checked;
  const timed = LSE.lines.filter(l => l.t != null);
  const untimed = LSE.lines.filter(l => l.t == null && l.text);
  let text;
  if (!timed.length) text = LSE.lines.map(l => l.text).join('\n');   // not synced yet: saved as plain lyrics
  else {
    if (untimed.length && !await confirmBox('Some lines have no time', `${plural(untimed.length, 'line has', 'lines have')} no time and will be left out of the .lrc.`, 'Save anyway')) { LSE.mode = 'sync'; lsDraw(); return; }
    const head = [['ti', t.title], ['ar', t.artist], ['al', t.album], ['length', fmt(t.duration)]].filter(([, v]) => v).map(([k, v]) => `[${k}: ${v}]`);
    if (LSE.meta.by) head.push(`[by: ${LSE.meta.by}]`);
    text = [...head, ...timed.sort((a, b) => a.t - b.t).map(l => `[${lrcTime(l.t)}]${l.text}`)].join('\n') + '\n';
  }
  S.prefs.lsEmbed = !!embed; savePrefs();
  lsClose();
  await saveLyrics(t, text, embed ? ['lrc', 'embed'] : ['lrc']);
  if (L.path === t.path && lyricsOpen()) loadLyrics(t);
}
