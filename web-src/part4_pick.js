/* ---------- start screen + mode ---------- */
const MODE_TEXTS = {}; // text sticker keeps its own texts, apart from collage/slides
function setMode(m) {
  const wasSticker = S.mode === 'sticker', toSticker = m === 'sticker';
  if (wasSticker !== toSticker) { MODE_TEXTS[wasSticker ? 's' : 'p'] = S.texts; S.texts = MODE_TEXTS[toSticker ? 's' : 'p'] || []; S.sel = -1; if (!S.texts.length) TDEF.color = toSticker ? '#000000' : '#FFFFFF'; }
  if (m !== S.mode) stOff();
  S.mode = m; document.body.classList.toggle('m-collage', m === 'collage'); document.body.classList.toggle('m-slides', m === 'slides'); document.body.classList.toggle('m-sticker', toSticker);
  if (toSticker) { S.view = { z: 1, x: 0, y: 0 }; return; }
  $('#modeBtn').textContent = (m === 'slides' ? 'Slides' : 'Collage') + ' ▾';
  if (m === 'slides') { S.slides = 3; S.shape = '4:5'; } else { S.ratio = '1:1'; }
  S.view = { z: 1, x: 0, y: 0 };
  buildTree(); drawBoard(); refreshPickBar();
}
function showIntro(on) { $('#intro').classList.toggle('gone', !on); }
function freshStart() { // Hale 2026-12-30: moving between collage and slides starts from scratch
  S.items.forEach(dropItem); S.items = []; S.texts = []; S.sel = -1; itemSel = -1; S.slideBg = {}; S.bgTarget = null; S.free = null; S.sstyle = 'none'; S.slideSt = {}; S.page = 0;
  if (typeof setBgImg === 'function' && S.bgImg) setBgImg(null);
  try { refreshCells(); refreshPickBar(); } catch (e) {}
}
$('#introCollage').onclick = () => { if (S.mode === 'slides') freshStart(); setMode('collage'); showIntro(false); startLibrary(); };
// Share the landing page with a short intro (Hale, 2026-12-08). Android needs APK 8.6+ (HOST.share); iPhone/web use the share sheet.
const SHARE_TXT = 'SCRLAJ: turn your photos and videos into one collage, or seamless swipeable slides. Free for Android and iPhone.\nhttps://halezaee.github.io/scrlaj/home/';
(() => {
  const b = $('#shareApp'); const native = HOST && typeof HOST.share === 'function';
  if (!native && !navigator.share) return;
  b.classList.remove('hide');
  b.onclick = async () => { if (native) { HOST.share(SHARE_TXT); return; } try { await navigator.share({ text: SHARE_TXT }); } catch (e) { } };
})();
$('#introSticker').onclick = () => { setMode('sticker'); showIntro(false); goEdit(); if (!S.texts.length) openSheet('text'); };
$('#introSlides').onclick = () => { // slides start blank: no picking first, a + on each slide (2026-12-30)
  const fresh = S.mode !== 'slides'; if (fresh) { freshStart(); setMode('slides'); }
  showIntro(false); goEdit();
};
$('#modeBtn').onclick = () => showIntro(true);
(() => { const p = $('#placeholder');
  // empty preview (Hale 2026-12-05, option A both modes): collage = ghost layout + "Tap photos below" card (no + so it never looks like a button); slides = ghost carousel
  const g = [[3,2],[3,1],[2,1],[1,1],[2,2],[2,1],[2,2],[2,1],[2,1],[2,1],[2,1]];
  p.innerHTML = `<div class="ph-c"><div class="ph-ghost">${g.map(([c, r]) => `<i style="grid-column:span ${c};grid-row:span ${r}"></i>`).join('')}</div><div class="ph-card">Tap photos below</div></div>`
    + `<div class="ph-s"><div class="ph-car"><b></b><b></b><b></b><i style="left:12%;top:13%;width:42%;height:52%"></i><i class="dk" style="left:58%;top:41%;width:34%;height:48%"></i><i style="left:11%;top:72%;width:23%;height:20%"></i></div><div class="ph-dots"><u class="on"></u><u></u><u></u></div><div class="ph-t">Seamless slides</div><div class="ph-sub">Photos flow across the lines</div></div>`;
})();

/* ---------- library: Android gallery or file chooser ---------- */
let LIB = [], ALBUMS = [], curAlbum = null, shown = [], shownN = 0, libStarted = false;
function startLibrary() {
  if (libStarted && (LIB.length || !HOST)) return;
  libStarted = true;
  if (!HOST) { askBox(true, 'Choose photos and videos from your phone to begin.', false); $('#albumOpen').classList.add('hide'); return; }
  let ok = false; try { ok = HOST.hasAccess(); } catch (e) {}
  if (!ok) { askBox(true, 'SCRLAJ needs access to your photos and videos to show your gallery here.', true); try { HOST.askAccess(); } catch (e) {} return; }
  loadLibrary();
}
function askBox(on, text, allow) { $('#askBox').classList.toggle('hide', !on); if (text) $('#askText').textContent = text; $('#askAllow').classList.toggle('hide', !allow); }
window.sjAccess = ok => { if (ok) loadLibrary(); else { askBox(true, 'Photo access was not allowed. You can allow it, or choose files instead.', true); note('Photo access was not allowed'); } };
$('#askAllow').onclick = () => { try { HOST.askAccess(); } catch (e) {} };
$('#askFiles').onclick = () => $('#filePick').click();
function loadLibrary() {
  askBox(false);
  let data = { items: [], albums: [] };
  try { data = JSON.parse(HOST.media()); } catch (e) { hlog('media() parse failed ' + e); }
  LIB = (data.items || []).map(a => ({ id: a[0], vid: a[1] === 1, w: a[2] || 1, h: a[3] || 1, b: a[4], dur: a[5] || 0, uri: a[6] }));
  ALBUMS = data.albums || [];
  if (!LIB.length) askBox(true, 'No photos or videos found on this phone yet.', false);
  showAlbum(null);
}
function showAlbum(b) {
  curAlbum = b; shown = b == null ? LIB : LIB.filter(p => String(p.b) === String(b)); shownN = 0;
  $('#cells').textContent = ''; $('#library').scrollTop = 0;
  const a = ALBUMS.find(x => String(x[0]) === String(b)); $('#albumTitle').textContent = b == null ? 'Gallery' : (a ? a[1] : 'Album');
  moreCells();
}
function libKey(p) { return (p.vid ? 'v' : 'i') + p.id; }
function moreCells() {
  const frag = document.createDocumentFragment(); const end = Math.min(shown.length, shownN + 160);
  for (let n = shownN; n < end; n++) {
    const p = shown[n]; const c = mk('div', 'cell'); c.dataset.n = n; c.dataset.k = libKey(p);
    const im = mk('img'); im.loading = 'lazy'; im.decoding = 'async'; im.onload = () => im.classList.add('in'); im.src = 'sj/t/' + (p.vid ? 'v/' : 'i/') + p.id; c.appendChild(im);
    c.appendChild(mk('div', 'num'));
    if (p.vid) { const l = mk('div', 'len'); l.textContent = '▶ ' + fmtLen(p.dur); c.appendChild(l); }
    frag.appendChild(c);
  }
  shownN = end; $('#cells').appendChild(frag); refreshCells();
}
new IntersectionObserver(es => { if (es[0].isIntersecting && shownN < shown.length) moreCells(); }, { root: $('#library'), rootMargin: '900px' }).observe($('#more'));
function refreshCells() {
  const order = new Map(); S.items.forEach((it, i) => { if (it.key) order.set(it.key, i + 1); });
  $$('#cells .cell').forEach(c => { const n = order.get(c.dataset.k); c.classList.toggle('on', !!n); c.querySelector('.num').textContent = n || ''; });
}
function libItem(p) {
  if (p.vid) return makeItem({ kind: 'vid', key: libKey(p), nid: p.id, uri: p.uri, view: 'sj/v/' + p.id, ar: p.w / p.h, dur: p.dur, poster: 'sj/p/' + p.id });
  return makeItem({ kind: 'img', key: libKey(p), nid: p.id, ar: p.w / p.h, view: 'sj/f/' + p.id + '/' + previewPx() });
}
function previewPx() { const n = S.items.length; return n > 80 ? 640 : n > 30 ? 960 : 1400; }
function selectLib(p, on) {
  const k = libKey(p); const idx = S.items.findIndex(it => it.key === k);
  if (on && idx < 0) { if (S.items.length >= MAX_ITEMS) { note('You can use up to ' + MAX_ITEMS); return false; } S.items.push(libItem(p)); return true; }
  if (!on && idx >= 0) { softDrop(S.items[idx]); S.items.splice(idx, 1); return true; }
  return false;
}
function afterSelect() { buildTree(); drawBoard(); refreshCells(); refreshPickBar(); bumpCount(); }
function bumpCount() { const c = $('#count'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); setTimeout(() => c.classList.remove('bump'), 160); }
$('#cells').addEventListener('click', e => {
  if (dragSel.justEnded) return;
  const c = e.target.closest('.cell'); if (!c) return; const p = shown[+c.dataset.n]; if (!p) return;
  const on = !c.classList.contains('on'); if (selectLib(p, on)) { buzz(); afterSelect(); }
});
// hold a cell, then slide across to select (or unselect) a run
const dragSel = { on: false, timer: 0, start: -1, mode: true, last: -1, justEnded: false, base: null };
const cellsEl = $('#cells');
cellsEl.addEventListener('touchstart', e => {
  const c = e.target.closest('.cell'); if (!c || e.touches.length > 1) return;
  const t = e.touches[0]; dragSel.sx = t.clientX; dragSel.sy = t.clientY;
  clearTimeout(dragSel.timer);
  dragSel.timer = setTimeout(() => {
    dragSel.on = true; dragSel.start = +c.dataset.n; dragSel.last = dragSel.start; dragSel.mode = !c.classList.contains('on');
    dragSel.base = new Set(S.items.map(it => it.key)); cellsEl.classList.add('dragging'); buzz();
    applyRun(dragSel.start);
  }, 320);
}, { passive: true });
cellsEl.addEventListener('touchmove', e => {
  const t = e.touches[0];
  if (!dragSel.on) { if (Math.hypot(t.clientX - dragSel.sx, t.clientY - dragSel.sy) > 8) clearTimeout(dragSel.timer); return; }
  e.preventDefault();
  const under = document.elementFromPoint(t.clientX, t.clientY); const c = under && under.closest && under.closest('.cell');
  if (c && +c.dataset.n !== dragSel.last) { dragSel.last = +c.dataset.n; applyRun(dragSel.last); }
  const lib = $('#library').getBoundingClientRect();
  dragSel.auto = t.clientY > lib.bottom - 60 ? 12 : t.clientY < lib.top + 60 ? -12 : 0; dragSel.ty = t; autoScroll();
}, { passive: false });
function autoScroll() {
  if (!dragSel.on || !dragSel.auto || autoScroll.run) return; autoScroll.run = true;
  const step = () => { if (!dragSel.on || !dragSel.auto) { autoScroll.run = false; return; } $('#library').scrollTop += dragSel.auto;
    const t = dragSel.ty; const under = document.elementFromPoint(t.clientX, t.clientY); const c = under && under.closest && under.closest('.cell');
    if (c && +c.dataset.n !== dragSel.last) { dragSel.last = +c.dataset.n; applyRun(dragSel.last); } requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function endDrag() { clearTimeout(dragSel.timer); if (dragSel.on) { dragSel.on = false; dragSel.auto = 0; cellsEl.classList.remove('dragging'); dragSel.justEnded = true; setTimeout(() => dragSel.justEnded = false, 350); afterSelect(); } }
cellsEl.addEventListener('touchend', endDrag); cellsEl.addEventListener('touchcancel', endDrag);
cellsEl.addEventListener('contextmenu', e => e.preventDefault());
function applyRun(to) {
  const a = Math.min(dragSel.start, to), b = Math.max(dragSel.start, to);
  for (let n = 0; n < shown.length && n < shownN; n++) {
    const p = shown[n]; const inRun = n >= a && n <= b; const k = libKey(p);
    const want = inRun ? dragSel.mode : dragSel.base.has(k);
    const has = S.items.some(it => it.key === k);
    if (want !== has) selectLib(p, want);
  }
  refreshCells(); refreshPickBar();
}
// albums
$('#albumOpen').onclick = () => {
  const L = $('#albumList'); L.innerHTML = '';
  const rows = [[null, 'Gallery', LIB.length]].concat(ALBUMS);
  rows.forEach(a => {
    const row = mk('div', 'arow' + (String(a[0]) === String(curAlbum) || (a[0] == null && curAlbum == null) ? ' cur' : ''));
    const b = mk('button', 'a'); b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = a[1]; b.lastChild.textContent = a[2];
    b.onclick = () => { closeAlbums(); showAlbum(a[0]); };
    const add = mk('button', 'addall', '+ Add all');
    add.onclick = () => {
      const list = (a[0] == null ? LIB : LIB.filter(p => String(p.b) === String(a[0]))).slice().reverse(); // oldest first = story order
      let n = 0; for (const p of list) { if (S.items.length >= MAX_ITEMS) break; if (selectLib(p, true)) n++; }
      add.classList.add('done'); add.textContent = n ? '✓ ' + n + ' added' : '✓ Added';
      afterSelect(); if (S.items.length >= MAX_ITEMS) note('Added up to ' + MAX_ITEMS + ' (the most SCRLAJ uses at once)');
    };
    row.appendChild(b); row.appendChild(add); L.appendChild(row);
  });
  const more = mk('div', 'arow'); const mb = mk('button', 'a', '<b>Allow more photos…</b><span></span>');
  mb.onclick = () => { closeAlbums(); try { HOST.askAccess(); } catch (e) {} }; more.appendChild(mb); L.appendChild(more);
  $('#albumSheet').classList.add('open');
};
function closeAlbums() { $('#albumSheet').classList.remove('open'); }
$('#albumSheet').addEventListener('click', e => { if (e.target.id === 'albumSheet') closeAlbums(); });

/* ---------- web / iPhone: file chooser ---------- */
$('#filePick').addEventListener('change', async e => {
  const files = Array.from(e.target.files || []); e.target.value = '';
  if (!files.length) return;
  let picked = null; try { if (HOST && HOST.pickedUris) picked = JSON.parse(HOST.pickedUris()); } catch (er) {}
  wait(true, 'Getting your photos ready…', 0);
  for (let n = 0; n < files.length; n++) {
    if (S.items.length >= MAX_ITEMS) { note('You can use up to ' + MAX_ITEMS); break; }
    try { const it = await fileItem(files[n], picked && picked.length === files.length ? picked[n] : null);
      if (it && S.mode === 'slides' && !slPlace(it)) { dropItem(it); note('All 10 slides are full'); }
      else if (it) S.items.push(it); }
    catch (er) { hlog('file failed ' + files[n].name + ' ' + er); }
    wait(true, null, (n + 1) / files.length);
    if (n % 6 === 5) { buildTree(); drawBoard(); }
  }
  wait(false); afterSelect(); askBox(false); showAddMore();
});
function showAddMore() { if (HOST && LIB.length) return; askBox(S.items.length === 0, null, false); $('#askFiles').textContent = 'Choose photos & videos'; if (S.items.length) { $('#askBox').classList.remove('hide'); $('#askText').textContent = S.items.length + ' chosen. Add more any time.'; $('#askFiles').textContent = 'Add more'; } }
async function fileItem(f, nativeUri) {
  const url = URL.createObjectURL(f);
  if ((f.type || '').startsWith('video') || /\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name)) {
    const meta = await videoMeta(url);
    return makeItem({ kind: 'vid', view: url, file: f, ar: meta.ar, arKnown: true, dur: meta.dur, poster: meta.poster, uri: nativeUri || null, ownUrls: [url] });
  }
  const im = await loadImage(url); const w = im.naturalWidth, h = im.naturalHeight;
  const max = previewPx(); const s = Math.min(1, max / Math.max(w, h));
  let view = url, own = [url];
  if (s < 0.95) {
    const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); c.width = c.height = 1;
    if (blob) { view = URL.createObjectURL(blob); own.push(view); }
  }
  im.src = '';
  return makeItem({ kind: 'img', view, full: url, file: f, ar: w / h, ownUrls: own });
}
function videoMeta(url) {
  return new Promise(res => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; let done = false;
    const fin = (poster) => { if (done) return; done = true; const ar = v.videoWidth ? v.videoWidth / v.videoHeight : 1; const dur = isFinite(v.duration) ? v.duration * 1000 : 0; v.removeAttribute('src'); try { v.load(); } catch (e) {} res({ ar, dur, poster }); };
    setTimeout(() => fin(''), 6000);
    v.onloadeddata = () => { try { v.currentTime = Math.min(0.2, (v.duration || 1) / 3); } catch (e) { fin(''); } };
    v.onseeked = () => { try { const c = document.createElement('canvas'); const s = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.max(2, Math.round(v.videoWidth * s)); c.height = Math.max(2, Math.round(v.videoHeight * s)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); fin(c.toDataURL('image/jpeg', 0.85)); } catch (e) { fin(''); } };
    v.onerror = () => fin('');
    v.src = url;
  });
}

/* ---------- pick bar ---------- */
function refreshPickBar() {
  const n = S.items.length, v = S.items.filter(it => it.kind === 'vid').length;
  $('#count').textContent = n ? (n - v ? (n - v) + ' photo' + (n - v > 1 ? 's' : '') : '') + (v && n - v ? ' · ' : '') + (v ? v + ' video' + (v > 1 ? 's' : '') : '') : '';
  $('#count').classList.toggle('hide', !n); $('#pickBar').classList.toggle('empty', !n);
  if (n && S.mode === 'slides') $('#count').textContent += ' · ' + S.slides + ' slides';
  $('#goEdit').disabled = !n; $('#clearAll').classList.toggle('hide', !n); $('#shuffle1').classList.toggle('hide', n < 2);
  const mb = $('#muteAll'); mb.classList.toggle('hide', !v);
  const anyOn = S.items.some(it => it.kind === 'vid' && it.sound); mb.innerHTML = soundIcon(anyOn, true); mb.classList.toggle('off', !anyOn);
}
$('#clearAll').onclick = () => { S.items.forEach(dropItem); S.items = []; S.texts = []; S.sel = -1; afterSelect(); showAddMore(); };
$('#muteAll').onclick = () => { const anyOn = S.items.some(it => it.kind === 'vid' && it.sound); S.items.forEach(it => { if (it.kind === 'vid') { it.sound = !anyOn; syncSound(it); } }); note(anyOn ? 'All videos muted' : 'Sound on for all videos'); };
function randomize() {
  if (S.items.length < 2) return;
  S.seed = (S.seed * 7 + 13 + Math.floor(Math.random() * 1000)) % 100000 + 1;
  if (S.mode === 'collage') { for (let i = S.items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = S.items[i]; S.items[i] = S.items[j]; S.items[j] = t; } }
  S.items.forEach(it => it.crop = { z: 1, x: 0, y: 0 });
  buildTree(); drawBoard.anim = true; drawBoard(); drawBoard.anim = false; refreshCells(); buzz();
}
$('#shuffle1').onclick = randomize;
