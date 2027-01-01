/* ---------- items ---------- */
// it: {uid, kind:'img'|'vid', ar, crop, sound, key, nid, uri, view, full, poster, file, dur, tile, media, still}
function makeItem(d) {
  const it = Object.assign({ uid: uidSeq++, ar: 1, crop: { z: 1, x: 0, y: 0 }, sound: true, dur: 0 }, d);
  const tile = mk('div', 'tile'); tile.dataset.uid = it.uid; it.tile = tile;
  if (it.kind === 'img') {
    const im = mk('img'); im.decoding = 'async'; im.draggable = false; it.media = im;
    im.onload = () => { const a = im.naturalWidth / im.naturalHeight; if (a && Math.abs(a - it.ar) > 0.01) { it.ar = a; drawBoard(); } };
    im.onerror = () => hlog('img load failed ' + it.view);
    im.src = it.view; tile.appendChild(im);
  } else {
    const v = mk('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.preload = 'auto';
    it.media = v;
    const pv = mk('img'); pv.className = 'pv'; pv.draggable = false; it.pv = pv; if (it.poster) pv.src = it.poster;
    pv.onload = () => { const a = pv.naturalWidth / pv.naturalHeight; if (a && !it.arKnown && Math.abs(a - it.ar) > 0.01) { it.ar = a; drawBoard(); } };
    tile.appendChild(pv); tile.appendChild(v);
    v.addEventListener('loadedmetadata', () => { if (v.videoWidth) { it.ar = v.videoWidth / v.videoHeight; it.arKnown = true; } if (isFinite(v.duration)) it.dur = v.duration * 1000; drawBoard(); });
    v.addEventListener('playing', () => tile.classList.add('playing'));
    v.addEventListener('error', () => videoFailed(it));
    const mark = mk('div', 'vmark', ICON.play); tile.appendChild(mark);
    const b = mk('button', 'snd'); b.innerHTML = ICON.on; it.sndBtn = b;
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('click', e => { e.stopPropagation(); it.sound = !it.sound; syncSound(it); buzz(); note(it.sound ? 'Sound on for this video' : 'This video is muted'); });
    tile.appendChild(b);
  }
  return it;
}
// iPhone plays only ONE unmuted video at a time and pauses the rest, so there only the first video
// with sound on is heard in the preview; the others play muted so every video keeps moving.
function soundLead() { return IOS ? S.items.find(it => it.kind === 'vid' && it.sound && !it.dead) : null; }
function muteFor(it, lead) { return !it.sound || (IOS && it !== (lead === undefined ? soundLead() : lead)); }
function syncSound(it) {
  if (it.kind !== 'vid') return;
  it.sndBtn.innerHTML = it.sound ? ICON.on : ICON.off; it.sndBtn.classList.toggle('off', !it.sound);
  const lead = soundLead();
  (IOS ? S.items.filter(x => x.kind === 'vid') : [it]).forEach(x => { const v = x.media; v.muted = muteFor(x, lead);
    if (v.getAttribute('src') && !document.hidden && (v.paused || !v.muted)) v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); });
  refreshPickBar();
}
// undo needs removed items intact: hide and pause only (URLs are freed on a fresh start)
/* the tapped photo or video (Hale 2026-12-31): Delete and Move work on it, in every mode */
let itemSel = -1;
function setItemSel(i) { if (itemSel === i) return; itemSel = i; if (i >= 0 && S.sel >= 0) { S.sel = -1; drawTexts(); } drawBoard(); }
function delItem(i) {
  const it = S.items[i]; if (!it) return; softDrop(it); S.items.splice(i, 1); itemSel = -1; stTileDom.sel = null;
  buzz(); buildTree(); drawBoard(); invalidateSample(); try { refreshPickBar(); refreshCells(); } catch (e) {}
}
function softDrop(it) { try { if (it.kind === 'vid') it.media.pause(); } catch (e) {} if (it.tile && it.tile.parentNode) it.tile.remove(); }
function dropItem(it) {
  try { if (it.kind === 'vid') { it.media.pause(); it.media.removeAttribute('src'); it.media.load(); } } catch (e) {}
  if (it.tile && it.tile.parentNode) it.tile.remove();
  if (it.ownUrls) it.ownUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
}

/* ---------- live videos: only a few decode at once ---------- */
const PROXY = !!(HOST && HOST.proxyVideo);
// Android 8.9+: with more than 4 videos the editor plays small preview copies, so up to 12 move at once.
// A full-size video costs 3 of the 12; saving always uses the originals.
const LIVE_MAX = PROXY ? 12 : HOST ? 4 : 6;
const PROXY_FROM = 5;
function videoSrc(it) { return it.proxy || it.cached || it.view || it.uri; }
function videoFailed(it) {
  const v = it.media; if (!v.getAttribute('src')) return;
  hlog('video error ' + (v.error ? v.error.code : '?') + ' ' + videoSrc(it));
  if (it.proxy && v.getAttribute('src') === it.proxy) { it.proxy = null; it.proxyBad = true; v.src = videoSrc(it); v.play().catch(() => {}); return; }
  if (HOST && it.nid != null && !it.cached && !it.askedCache && HOST.cacheVideo) { it.askedCache = true; try { HOST.cacheVideo(String(it.nid)); } catch (e) {} return; }
  it.dead = true; it.tile.classList.remove('playing');
}
window.sjCached = (id, url) => {
  S.items.forEach(it => { if (it.kind === 'vid' && String(it.nid) === String(id)) { if (url) { it.cached = url; if (!it.proxy) { it.media.src = url; it.media.play().catch(() => {}); } } else if (!it.proxy) it.dead = true; } });
};
window.sjProxy = (id, url) => {
  S.items.forEach(it => {
    if (it.kind !== 'vid' || String(it.nid) !== String(id)) return;
    it.proxyAsked = false;
    if (!url) { it.proxyBad = true; return; }
    it.proxy = url;
    const v = it.media;
    if (v.getAttribute('src')) { const t = v.currentTime || 0; v.src = url; v.addEventListener('loadedmetadata', () => { try { v.currentTime = t % (v.duration || 1e9); } catch (e) {} }, { once: true }); if (!document.hidden && !busyNow) v.play().catch(() => {}); }
  });
  if (!busyNow) scheduleVideos();
};
function askProxies(vids) {
  if (!PROXY || vids.length < PROXY_FROM) return;
  vids.forEach(it => { if (it.nid != null && !it.proxy && !it.proxyAsked && !it.proxyBad && !it.dead) { it.proxyAsked = true; try { HOST.proxyVideo(String(it.nid)); } catch (e) { it.proxyBad = true; } } });
}
function scheduleVideos() {
  let n = 0; const lead = soundLead();
  const vids = S.items.filter(it => it.kind === 'vid');
  askProxies(vids);
  const many = PROXY && vids.length >= PROXY_FROM;
  vids.forEach(it => {
    const v = it.media;
    const cost = !PROXY ? 1 : many && !it.proxy ? 4 : (many ? 1 : 3);
    const want = n + cost <= LIVE_MAX && !it.dead && it.tile.isConnected; if (want) n += cost;
    if (want) {
      const src = many ? videoSrc(it) : (it.cached || it.view || it.uri);
      if (v.getAttribute('src') !== src) { const t = v.getAttribute('src') ? (v.currentTime || 0) : 0; v.src = src; if (t) v.addEventListener('loadedmetadata', () => { try { v.currentTime = t % (v.duration || 1e9); } catch (e) {} }, { once: true }); }
      v.muted = muteFor(it, lead);
      if (v.paused && !document.hidden) v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    } else if (v.getAttribute('src')) { v.pause(); v.removeAttribute('src'); try { v.load(); } catch (e) {} it.tile.classList.remove('playing'); }
  });
}
// Watchdog (8.9): a video the phone stops (decoder taken away, stalled stream) is restarted where it was.
setInterval(() => {
  if (busyNow || document.hidden || !S.items) return;
  S.items.forEach(it => {
    if (it.kind !== 'vid' || it.dead || !it.tile || !it.tile.isConnected) return;
    const v = it.media; if (!v.getAttribute('src')) { it.wd = null; return; }
    if (v.paused) { v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }
    const t = v.currentTime || 0;
    if (it.wd && Math.abs(t - it.wd.t) < 0.01) {
      if (++it.wd.n >= 2) {
        it.wd = null; it.kicks = (it.kicks || 0) + 1; hlog('video stuck, restart ' + it.nid + ' #' + it.kicks);
        const src = v.getAttribute('src'); const at = isFinite(v.duration) && v.duration > 0 ? t % v.duration : t;
        try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
        v.src = src;
        v.addEventListener('loadedmetadata', () => { try { v.currentTime = at; } catch (e) {} }, { once: true });
        v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      }
    } else it.wd = { t, n: 0 };
  });
}, 1000);
function pauseAll() { S.items.forEach(it => { if (it.kind === 'vid') try { it.media.pause(); } catch (e) {} }); }
window.sjPause = () => pauseAll();
window.sjResume = () => { if (!busyNow) scheduleVideos(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAll(); else if (!busyNow) scheduleVideos(); });

/* ---------- board drawing ---------- */
let K = 1; // display px per logical unit
function isLand() { return window.matchMedia('(orientation:landscape) and (min-aspect-ratio:5/4)').matches; }
function boardHost() { return onEdit ? $('#stage') : $('#preview'); }
function fitBoard() {
  const host = boardHost(); const moved = board.parentNode !== host; if (moved) host.appendChild(board);
  fitBoard.from = null;
  if (!moved && board.offsetWidth && fitBoard.lastTo && !(S.view && S.view.z > 1.001)) {
    // where the preview is on screen right now, even if the page around it already moved
    const cur = board.getBoundingClientRect(); board.style.transition = 'none'; board.style.transform = '';
    const lay = board.getBoundingClientRect(), L = fitBoard.lastTo;
    fitBoard.from = { left: L.left + (cur.left - lay.left), top: L.top + (cur.top - lay.top), width: cur.width };
  }
  const empty = !S.items.length; board.style.display = empty && !onEdit ? 'none' : ''; $('#placeholder').style.display = empty ? '' : 'none';
  const { W, H } = canvasSize(); const pad = onEdit ? 12 : 16;
  const fitPrev = !onEdit && !isLand();
  const pg = pagerOn(); document.body.classList.toggle('pg', onEdit && S.mode === 'slides');
  if (pg) S.page = clamp(S.page || 0, 0, S.slides - 1);
  const pgh = onEdit && S.mode === 'slides' ? 46 : 0, top = 0, bot = pgh ? pgh + (tipOn() ? 38 : 0) : 0; // pager sits under the slide (Hale 2026-12-29)
  if (onEdit) { host.style.paddingTop = ''; host.style.paddingBottom = bot ? bot + 'px' : ''; }
  const hw = Math.max(40, host.clientWidth - pad), hh = pgh ? Math.max(40, host.clientHeight - pad - bot) : fitPrev ? Math.max(40, window.innerHeight * 0.4 - pad) : Math.max(40, host.clientHeight - pad - (onEdit && tipOn() ? 26 : 0));
  const fitK = pg ? Math.min(hw / LOGICAL, hh / H) : Math.min(hw / W, hh / H);
  // while the keyboard is up, keep the preview the size it had before it opened
  // while the keyboard is up the preview settles once to fit above the text panel, then holds that size
  // while typing (it may only shrink, so it is never covered)
  if (onEdit && kbOpen()) {
    if (!fitBoard.kbK || fitBoard.kbW !== W || fitBoard.kbH !== H) { fitBoard.kbK = fitK; fitBoard.kbW = W; fitBoard.kbH = H; }
    K = fitBoard.kbK = Math.min(fitBoard.kbK, fitK);
  } else { fitBoard.kbK = 0; K = fitK; }
  board.style.width = Math.round(W * K) + 'px'; board.style.height = Math.round(H * K) + 'px';
  board.style.left = pg ? Math.round((W / 2 - (S.page + 0.5) * LOGICAL) * K) + 'px' : '';
  if (onEdit && S.mode === 'slides') { $('#pgNum').textContent = pg ? (S.page + 1) + ' / ' + S.slides : S.slides + ' slides'; $('#pgPrev').disabled = !pg || S.page <= 0; $('#pgNext').disabled = !pg || S.page >= S.slides - 1; $('#pgAll').textContent = pg ? 'See all' : 'One by one'; }
  // portrait pick page: the preview box hugs the collage instead of a fixed 40% block
  const pv = $('#preview'); pv.style.height = fitPrev && !empty ? Math.round(H * K + pad) + 'px' : '';
  applyView();
}
function applyView() {
  const v = S.view; if (!onEdit) { board.style.transform = ''; return; }
  board.style.transform = v.z > 1.001 ? `translate(${v.x}px,${v.y}px) scale(${v.z})` : '';
  $('#unzoom').classList.toggle('show', v.z > 1.01);
}
function drawDeco(rects, W) { // border style layer under the tiles
  const c = $('#deco'); const on = slBgOn() || S.items.length && (stOn() || (S.gap && !['solid', 'polaroid'].includes(S.bstyle || 'solid')));
  c.style.display = on ? 'block' : 'none'; if (!on) return;
  const { H } = canvasSize(); const d = Math.min(window.devicePixelRatio || 1, 2);
  let e = K * d; const cw = W * e, ch = H * e; const lim = 16000 / Math.max(cw, ch); if (lim < 1) e *= lim;
  c.width = Math.round(W * e); c.height = Math.round(H * e); c.style.width = W * K + 'px'; c.style.height = H * K + 'px';
  const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
  try { slBgPaint(x, e, 0, W, H); drawBorders(x, rects, e, 0, W); stBack(x, rects, e, 0, W, W, H); } catch (er) { hlog('deco ' + er); }
}
function drawBoard() {
  fitBoard();
  const { rects, W } = layoutRects(); drawBoard.last = rects;
  board.style.background = S.bg; if (S.bgImg) { board.style.backgroundImage = 'url("' + bgBlurUrl(S.bgImg) + '")'; board.style.backgroundSize = 'cover'; board.style.backgroundPosition = 'center'; } board.classList.toggle('empty', !S.items.length); board.classList.toggle('pol', polOn());
  const keep = new Set();
  const prev = drawBoard.anim ? new Map(S.items.filter(it => it.tile.parentNode === board).map(it => [it.tile, [it.tile.offsetLeft, it.tile.offsetTop, it.tile.offsetWidth, it.tile.offsetHeight]])) : null;
  S.items.forEach((it, i) => {
    const r = rects[i]; const t = it.tile; if (!r) { if (t.parentNode) t.remove(); return; }
    keep.add(t); if (t.parentNode !== board) board.insertBefore(t, $('#guides')); t.classList.toggle('isel', onEdit && i === itemSel && S.sel < 0);
    t.style.left = r.x * K + 'px'; t.style.top = r.y * K + 'px'; t.style.width = r.w * K + 'px'; t.style.height = r.h * K + 'px';
    t.style.borderRadius = Math.min(S.radius, r.w / 2, r.h / 2) * K + 'px';
    t.classList.toggle('tiny', r.w * K < 70 || r.h * K < 70);
    if (polOn()) { const p = polOf(it, r); t.style.setProperty('--pm', p.m * K + 'px'); t.style.setProperty('--pb', (p.b - p.m) * K + 'px'); t.style.rotate = p.ang ? p.ang + 'deg' : ''; t.style.zIndex = it.kind === 'vid' ? 1 : 2; }
    else { t.style.rotate = ''; t.style.zIndex = ''; }
    stTileDom(t, it, r, i);
    const c = coverRect(r, it.ar, it.crop);
    const set = m => { if (!m) return; m.style.left = (c.x - r.x) * K + 'px'; m.style.top = (c.y - r.y) * K + 'px'; m.style.width = c.w * K + 'px'; m.style.height = c.h * K + 'px'; };
    set(it.media); set(it.pv);
  });
  Array.from(board.querySelectorAll('.tile')).forEach(t => { if (!keep.has(t)) t.remove(); });
  if (stOn()) { const ts = polOrder(S.items.map((it, i) => [it, rects[i]])).map(p => p[0]).filter(it => it.tile.parentNode === board).map(it => it.tile); const now = Array.from(board.querySelectorAll('.tile')).filter(t => ts.includes(t)); if (now.some((t, k) => t !== ts[k])) ts.forEach(t => board.insertBefore(t, $('#guides'))); } // later photos sit on top
  drawDeco(rects, W); stLayers(rects); slAddDom(rects);
  const tip = $('#tip'); if (tip) tip.innerHTML = stOn() ? 'Tap a photo, then drag to move it<br>Pull any dot to stretch · pinch to resize and turn' : 'Use Swap to switch two photos · drag a line to resize<br>Drag to move inside a tile · pinch to zoom';
  // slide guides
  const g = $('#guides'); g.innerHTML = '';
  if (S.mode === 'slides') {
    for (let s = 0; s < S.slides; s++) {
      if (s > 0) { const i = mk('i'); i.style.left = (s * LOGICAL * K - 1) + 'px'; g.appendChild(i); }
      const b = mk('b'); b.textContent = s + 1; b.style.left = ((s + 0.5) * LOGICAL * K) + 'px'; g.appendChild(b);
    }
  }
  if (prev) flipTiles(prev);
  drawTexts();
  if (!(S.view && S.view.z > 1.001)) flipBoard(fitBoard.from); else fitBoard.lastTo = null; fitBoard.from = null;
  scheduleVideos();
  document.body.classList.toggle('novid', !S.items.some(it => it.kind === 'vid'));
  invalidateSample();
}
/* smooth size changes: when the preview changes size or place, animate from where it was (FLIP) */
function flipBoard(from) {
  const to = board.getBoundingClientRect(); fitBoard.lastTo = { left: to.left, top: to.top, width: to.width };
  if (!from || !to.width || !from.width) return;
  const s = from.width / to.width, dx = from.left - to.left, dy = from.top - to.top;
  if (Math.abs(1 - s) < 0.01 && Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) return;
  if (Math.abs(dx) > window.innerWidth * 0.4 || Math.abs(dy) > window.innerHeight * 0.45 || s > 3 || s < 0.33) return; // page is sliding, not a resize
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  board.style.transition = 'none'; board.style.transformOrigin = '0 0';
  board.style.transform = `translate(${dx}px,${dy}px) scale(${s})`;
  void board.offsetWidth;
  board.style.transition = 'transform .3s cubic-bezier(.22,.8,.24,1)'; board.style.transform = '';
  clearTimeout(flipBoard.t); flipBoard.t = setTimeout(() => { board.style.transition = ''; board.style.transformOrigin = ''; applyView(); }, 330);
}
/* shuffle: each photo glides to its new place */
function flipTiles(prev) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const moved = [];
  prev.forEach((o, t) => {
    if (!t.parentNode || !o[2] || !t.offsetWidth) return;
    const sx = o[2] / t.offsetWidth, sy = o[3] / t.offsetHeight, dx = o[0] - t.offsetLeft, dy = o[1] - t.offsetTop;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(1 - sx) < .01 && Math.abs(1 - sy) < .01) return;
    t.style.transition = 'none'; t.style.transformOrigin = '0 0'; t.style.transform = `translate(${dx}px,${dy}px) scale(${sx},${sy})`; moved.push(t);
  });
  if (!moved.length) return;
  void board.offsetWidth;
  moved.forEach((t, i) => { t.style.transition = `transform .36s cubic-bezier(.22,.8,.24,1) ${Math.min(i * 12, 120)}ms`; t.style.transform = ''; });
  clearTimeout(flipTiles.t); flipTiles.t = setTimeout(() => moved.forEach(t => { t.style.transition = ''; t.style.transformOrigin = ''; }), 520);
}
/* keyboard detection: the app window shrinks when the on-screen keyboard opens */
let tallestH = window.innerHeight, lastW = window.innerWidth;
function kbOpen() {
  const a = document.activeElement; const typing = a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /text|search|number/.test(a.type)));
  return !!typing && window.innerHeight < tallestH * 0.85;
}
window.addEventListener('resize', () => {
  if (window.innerWidth !== lastW) { lastW = window.innerWidth; tallestH = window.innerHeight; fitBoard.kbK = 0; }
  tallestH = Math.max(tallestH, window.innerHeight);
  document.body.classList.toggle('kb', kbOpen());
  if (S.items.length || onEdit) drawBoard(); else fitBoard();
});
// iOS scrolls the whole page when the keyboard opens and doesn't always scroll it back
function unScroll() { if (window.scrollY || window.scrollX || document.documentElement.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } }
const typingNow = () => { const a = document.activeElement; return !!a && /^(TEXTAREA|INPUT)$/.test(a.tagName); };
window.addEventListener('scroll', () => { if (!typingNow()) unScroll(); }, { passive: true });
if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(() => { if (!typingNow()) unScroll(); }, 60));
document.addEventListener('focusout', () => setTimeout(() => { unScroll(); if (!kbOpen() && document.body.classList.contains('kb')) { document.body.classList.remove('kb'); if (onEdit) drawBoard(); } }, 120));

/* ---------- text layer (DOM) ---------- */
function fontOf(id) { return FONTS.find(f => f.id === id) || FONTS[0]; }
function textCss(t) { const f = fontOf(t.font); return { family: f.fam, weight: f.w }; }
const OUTLINE = 0.06; // outline width each side, in em
function boxColorOf(t) { return t.boxAuto !== false ? (t.autoColor || '#000000') : t.boxColor; }
function styleTextEl(e, t, px) {
  const f = textCss(t); e.style.fontFamily = f.family; e.style.fontWeight = f.weight; e.style.fontSynthesis = 'none';
  e.style.fontSize = px + 'px'; e.style.color = t.color;
  e.style.background = t.style === 'box' ? boxColorOf(t) : 'transparent';
  e.style.borderWidth = '0';
  // "Text border" = outline around the letters themselves (stroke painted under the fill)
  const ol = t.style === 'border';
  e.style.webkitTextStroke = ol ? (OUTLINE * 2) + 'em ' + boxColorOf(t) : '0px transparent';
  e.style.paintOrder = ol ? 'stroke fill' : 'normal'; e.style.strokeLinejoin = 'round';
}
// Text layer. Elements are reused: a move only sets left/top, and the look
// (font, colour, warp) is rebuilt only when it changed. Fast enough for iPhone.
let txDraft = false, txRaf = 0, txIdle = 0;
function txLookKey(t, d) { if (t.stk) return ['stk', t.stk, t.size, K].join('|'); const w = t.warp || {}; return [t.text, t.font, t.color, t.style, boxColorOf(t), t.size, K, d, w.s, w.b, w.h, w.v, txDraft && hasWarp(t) ? 'draft' : ''].join('|'); }
function drawTexts() {
  const kd = $('#stkDel'); if (kd) kd.classList.toggle('nosel', !(S.sel >= 0 && S.texts[S.sel]) && !S.items[itemSel]);
  const { W, H } = canvasSize(); const d = Math.min(window.devicePixelRatio || 1, 3);
  const old = board.querySelectorAll('.tx'); const pool = new Map(); old.forEach(e => { if (e._t) pool.set(e._t, e); else e.remove(); });
  const list = [];
  S.texts.forEach((t, i) => {
    let e = pool.get(t); pool.delete(t);
    if (!e) { e = mk('div', 'tx'); e._t = t; }
    e.dataset.ti = i; e.classList.toggle('sel', i === S.sel && onEdit);
    const key = txLookKey(t, d);
    if (e._key !== key) {
      e._key = key; e.textContent = ''; e.removeAttribute('style');
      if (t.stk) { e.classList.remove('warped'); stkEl(e, t); }
      else if (hasWarp(t)) { // warped text is drawn by the same code the export uses
        const wp = warpText(t, t.size * 10 * K * (txDraft ? 1 : d), txDraft); let c = wp.c;
        if (c.parentNode) { const c2 = c.cloneNode(); c2.getContext('2d').drawImage(c, 0, 0); c = c2; }
        const sc = txDraft ? 1 : d; c.className = 'wcv'; c.style.width = c.width / sc + 'px'; c.style.height = c.height / sc + 'px'; e.classList.add('warped'); e.appendChild(c);
      } else { e.classList.remove('warped'); e.textContent = t.text; styleTextEl(e, t, t.size * 10 * K); }
      const g = mk('div', 'grab'); g.dataset.grab = i; e.appendChild(g);
    } else { const g = e.querySelector('.grab'); if (g) g.dataset.grab = i; }
    e.style.left = t.x * W * K + 'px'; e.style.top = t.y * H * K + 'px'; e.style.transform = t.rot ? 'translate(-50%,-50%) rotate(' + t.rot + 'deg)' : '';
    list.push(e);
  });
  pool.forEach(e => e.remove());
  // keep DOM order = layer order; only re-append when it is wrong
  const now = [...board.querySelectorAll('.tx')]; if (now.length !== list.length || now.some((e, k) => e !== list[k])) list.forEach(e => board.appendChild(e));
  try { applyZ(); } catch (e) {}
}
// live changes (drag, pinch, sliders, typing): at most one redraw per frame,
// warped text in a quick draft while the finger moves, sharp again 180 ms after it stops
function liveTexts(look) {
  if (!txRaf) txRaf = requestAnimationFrame(() => { txRaf = 0; drawTexts(); });
  if (!look) return;
  txDraft = true; clearTimeout(txIdle);
  txIdle = setTimeout(() => { txDraft = false; drawTexts(); }, 180);
}
