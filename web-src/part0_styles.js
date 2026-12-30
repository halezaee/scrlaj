/* ---------- slide styles (Hale 2026-12-28): Slides mode only ----------
   A style places the photos freely (move + resize each one), draws its own backdrop and frames,
   and adds starter texts that work like any other text. Video slides keep their normal frame. */
var SSTYLES = [['none', 'Seamless'], ['editorial', 'Editorial'], ['bigtitle', 'Big title'], ['caption', 'Caption'],
  ['months', '12 Months'], ['film', 'Film'], ['cowhide', 'Cowhide'], ['wordsearch', 'Letters']];
var SST = {
  editorial: { bg: '#F3F1EC' }, bigtitle: { bg: '#0E0E0E' }, caption: { bg: '#FFFFFF' }, months: { bg: '#F2EFE8' },
  film: { bg: '#EDEAE4' }, cowhide: { bg: '#F1E9DC', pat: 1 }, wordsearch: { bg: '#7B1E2B', pat: 1 }
};
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var CAPTIONS = ['Eat more good food', 'Read more books', 'See the sea more', 'Call home more', 'Dance more', 'Sleep early (maybe)', 'Walk more', 'Laugh more'];
function stOn() {
  if (!SST) return false; const d = SST[S.sstyle];
  if (S.mode === 'slides') return S.items.length > 0 && !!(S.tree && S.tree.root); // slides always place photos freely (2026-12-30)
  return S.mode === 'collage' && !!d && !!d.c && S.items.length > 0;
}
function stSig() { return [S.gap, S.items.map(it => it.uid + ':' + (it.slide || 0)).join(','), S.mode, S.sstyle, JSON.stringify(S.slideSt || {}), S.seed, S.shape, S.ratio, S.slides, S.items.map(it => it.kind[0]).join(''), (S.tree && S.tree.sl || []).join(',')].join('|'); }
function stLeaves(n, out) {
  if (!n) return out; if (n.i !== undefined) out.push(n.i);
  if (n.k) n.k.forEach(k => stLeaves(k, out));
  if (n.cols) n.cols.forEach(c => c.forEach(u => (Array.isArray(u) ? u : [u]).forEach(v => { if (typeof v === 'number') out.push(v); else stLeaves(v, out); })));
  return out;
}
function stFit(ar, mw, mh) { ar = clamp(ar || 1, 0.55, 1.8); let w = mw, h = w / ar; if (h > mh) { h = mh; w = h * ar; } return { w, h }; }
// a grid of n cells over a region, cells as close to aspect ta as possible
function stGrid(n, X, Y, W, H, ta) {
  let best = null;
  for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols); const a = (W / cols) / (H / rows); const s = Math.abs(Math.log(a / ta)) + (cols * rows - n) * 0.08; if (!best || s < best.s) best = { s, cols, rows }; }
  const cw = W / best.cols, ch = H / best.rows; const cells = [];
  const last = n - (best.rows - 1) * best.cols, lo = (best.cols - last) * cw / 2; // a short last row sits in the middle
  for (let k = 0; k < n; k++) { const r = Math.floor(k / best.cols), c = k % best.cols; cells.push({ x: X + c * cw + (r === best.rows - 1 ? lo : 0), y: Y + r * ch, w: cw, h: ch }); }
  return cells;
}
var STPLACE = {
  editorial(L, X, Wr, H, R, F, first) {
    const m = 34, n = L.length + (first ? 1 : 0); const cells = stGrid(n, X + m, m, Wr - 2 * m, H - 2 * m, 0.8); const ti = first ? Math.min(1, n - 1) : -1;
    let k = 0;
    cells.forEach((c, j) => {
      if (j === ti) { const sz = clamp(c.w * 0.82 / 54, 3, 7.5); F.texts.push({ text: 'MOMENTS\nI LOVED\nTHIS YEAR\n\u2736\u27362026', x: c.x + c.w / 2, y: c.y + c.h / 2, font: 'type', color: '#222222', size: sz }); return; }
      const i = L[k++]; if (i === undefined) return; const sc = 0.74 + R() * 0.24; const f = stFit(S.items[i].ar, c.w * sc, c.h * sc);
      F.rects[i] = { x: c.x + R() * (c.w - f.w), y: c.y + R() * (c.h - f.h), w: f.w, h: f.h };
    });
    if (first) F.texts.push({ text: 'VOL. 01\n\u2014 ' + new Date().getFullYear(), x: X + Wr - 130, y: 70, font: 'type', color: '#333333', size: 2.4 });
  },
  bigtitle(L, X, Wr, H, R, F, first, span) {
    const n = L.length, rows = Math.max(1, Math.ceil(n / Math.max(1, span))); let k = 0;
    for (let r = 0; r < rows; r++) {
      const cnt = Math.ceil((n - k) / (rows - r)); const w = Wr / cnt, h = H / rows;
      for (let c = 0; c < cnt; c++) { const i = L[k++]; F.rects[i] = { x: X + c * w, y: r * h, w, h }; }
    }
    if (first) F.texts.push({ text: 'Things I\nwished I\nhad done\nin ' + new Date().getFullYear(), x: X + LOGICAL / 2, y: H * 0.42, font: 'round', color: '#FFFFFF', size: 8.5 });
  },
  caption(L, X, Wr, H, R, F, first, span) {
    const n = L.length; const one = n <= span * 2;
    const cells = one ? L.map((_, j) => ({ x: X + j * Wr / n, y: 0, w: Wr / n, h: H })) : stGrid(n, X + 30, 30, Wr - 60, H - 60, 0.8);
    L.forEach((i, j) => {
      const c = cells[j]; const f = stFit(S.items[i].ar, c.w * (one ? 0.72 : 0.8), c.h * (one ? 0.6 : 0.66));
      const y = c.y + c.h * (one ? 0.42 : 0.44) - f.h / 2; const fs = clamp(c.w / 160, 2.6, 3.6);
      F.rects[i] = { x: c.x + (c.w - f.w) / 2, y, w: f.w, h: f.h };
      F.texts.push({ text: F.cap < CAPTIONS.length ? CAPTIONS[F.cap] : 'Your words here', x: c.x + c.w / 2, y: y + f.h + fs * 18, font: 'elegant', color: '#2B4C8A', size: fs }); F.cap++;
    });
  },
  months(L, X, Wr, H, R, F) {
    const cells = stGrid(L.length, X + 34, 34, Wr - 68, H - 68, 0.72);
    L.forEach((i, j) => {
      const c = cells[j]; const f = stFit(0.8, c.w * 0.84, c.h * 0.76);
      F.rects[i] = { x: c.x + (c.w - f.w) / 2, y: c.y + c.h * 0.05, w: f.w, h: f.h };
      if (F.mon < 12) F.lab[i] = MONTHS[F.mon]; F.mon++;
    });
  },
  film(L, X, Wr, H, R, F, first, span) {
    const n = L.length; const cells = n <= span * 2 ? L.map((_, j) => ({ x: X + j * Wr / n, y: 0, w: Wr / n, h: H })) : stGrid(n, X + 20, 20, Wr - 40, H - 40, 0.8);
    L.forEach((i, j) => { const c = cells[j]; const f = stFit(S.items[i].ar, c.w * 0.8, c.h * 0.8); F.rects[i] = { x: c.x + (c.w - f.w) / 2, y: c.y + (c.h - f.h) / 2, w: f.w, h: f.h }; });
  },
  cowhide(L, X, Wr, H, R, F, first, span) {
    const m = 60; const cells = stGrid(L.length, X + m, m, Wr - 2 * m, H - 2 * m, 0.9);
    L.forEach((i, j) => { const c = cells[j]; const sc = 0.66 + R() * 0.24; const f = stFit(S.items[i].ar, c.w * sc, c.h * sc); F.rects[i] = { x: c.x + R() * (c.w - f.w), y: c.y + R() * (c.h - f.h), w: f.w, h: f.h }; });
    for (let s = 0; s < span * 3; s++) F.texts.push({ text: '\u2605', x: X + 60 + R() * (Wr - 120), y: 60 + R() * (H - 120), font: 'classic', color: '#E8B931', size: 3 + R() * 3.5 });
    if (first) {
      F.texts.push({ text: 'Same time tomorrow?', x: X + LOGICAL * 0.5, y: H * 0.1, font: 'round', color: '#FFFFFF', size: 3, style: 'box', boxColor: '#3B82F6' });
      F.texts.push({ text: "Wouldn't miss it", x: X + Wr - LOGICAL * 0.32, y: H * 0.88, font: 'round', color: '#111111', size: 3, style: 'box', boxColor: '#FFFFFF' });
    }
  },
  wordsearch(L, X, Wr, H, R, F, first, span) {
    const n = L.length; const cells = n <= span * 2 ? L.map((_, j) => ({ x: X + j * Wr / n, y: 0, w: Wr / n, h: H })) : stGrid(n, X + 20, 20, Wr - 40, H - 40, 0.8);
    L.forEach((i, j) => { const c = cells[j]; const f = stFit(0.78, c.w * 0.66, c.h * 0.66); F.rects[i] = { x: c.x + (c.w - f.w) / 2, y: c.y + c.h * 0.44 - f.h / 2, w: f.w, h: f.h }; });
    if (first) { const c = cells[0]; F.texts.push({ text: String(new Date().getFullYear()).split('').join(' '), x: c.x + c.w / 2, y: H * 0.86, font: 'type', color: '#7B1E2B', size: 5.2, style: 'box', boxColor: '#FFFFFF' }); }
  }
};
function stSlideSt(gs) { if (S.mode === 'slides') return 'none'; const v = S.slideSt && S.slideSt[gs]; return v || S.sstyle || 'none'; }
function stHasOv() { return !!(S.slideSt && Object.keys(S.slideSt).length); }
// runs a placer; collage placers work from 0, so their output is moved over by X
function stPlace(st, L, X, Wr, H, R, F, first, span) {
  if (st === 'none') { stPlaceNone(L, X, Wr, H, R, F); return; }
  if (!SST[st] || !SST[st].c) { STPLACE[st](L, X, Wr, H, R, F, first, span); return; }
  const G = Object.assign({}, F, { rects: [], texts: [], deco: [] }); STPLACE[st](L, 0, Wr, H, R, G, first, span);
  G.rects.forEach((r, i) => { if (r) { r.x += X; F.rects[i] = r; } });
  G.texts.forEach(t => { t.x += X; F.texts.push(t); }); G.deco.forEach(d => { d.x += X; F.deco.push(d); });
  F.cap = G.cap; F.mon = G.mon;
}
function stPlaceNone(L, X, Wr, H, R, F) { // the classic seamless look, but just for this slide
  const g = S.gap;
  if (L.length === 1) { F.rects[L[0]] = { x: X + g, y: g, w: Wr - 2 * g, h: H - 2 * g, fx: stFx({}) }; return; }
  const t = fitTree(L, (Wr - 2 * g) / Math.max(1, H - 2 * g), R); const tmp = []; placeFit(t, X + g, g, Wr - 2 * g, H - 2 * g, g, tmp);
  L.forEach(i => { if (tmp[i]) F.rects[i] = Object.assign(tmp[i], { fx: stFx({}) }); });
}
function stLayout() {
  if (S.free && S.free.sig === stSig()) return S.free;
  const old = S.free; const { H } = canvasSize(); const R = rng(S.seed * 31 + 7);
  const F = { sig: stSig(), rects: [], reg: [], lab: [], texts: [], deco: [], sty: [], regions: [], cap: 0, mon: 0, ar: i => (S.items[i] || {}).ar || 1 };
  if (S.mode === 'collage') { const { W } = canvasSize(); const L = S.items.map((_, i) => i); stPlace(S.sstyle, L, 0, W, H, R, F, true, W / LOGICAL); L.forEach(i => { F.reg[i] = { X: 0, W }; F.sty[i] = S.sstyle; }); F.regions.push({ X: 0, W, st: S.sstyle }); S.free = F; return F; }
  let s0 = 0, first = true;
  S.tree.k.forEach((kid, j) => {
    const span = S.tree.sl[j], g0 = s0, X = s0 * LOGICAL, Wr = span * LOGICAL; s0 += span;
    if (S.tree.vid[j]) return;
    const L = stLeaves(kid, []).filter((v, k, a) => a.indexOf(v) === k).sort((a, b) => a - b); if (!L.length) return;
    const sts = []; for (let s = 0; s < span; s++) sts.push(stSlideSt(g0 + s));
    const ov = sts.some((st, s) => S.slideSt && S.slideSt[g0 + s]);
    const uni = sts.every(st => st === sts[0]) && !ov;
    L.forEach(i => F.reg[i] = { X: 0, W: S.slides * LOGICAL }); // photos may stretch over any slide (2026-12-30)
    if (uni) {
      const st = sts[0]; if (st === 'none') { stPlace('none', L, X, Wr, H, R, F, first, span); first = false; return; }
      F.regions.push({ X, W: Wr, st }); L.forEach(i => F.sty[i] = st);
      if (STPLACE[st].whole && !(SST[st] && SST[st].c)) { stPlace(st, L, X, Wr, H, R, F, first, span); first = false; return; }
      let k = 0; // each slide of the run gets its own share of the photos, in pick order
      for (let s = 0; s < span; s++) { const cnt = Math.floor(L.length / span) + (s < L.length % span ? 1 : 0); const part = L.slice(k, k + cnt); k += cnt;
        if (part.length) stPlace(st, part, X + s * LOGICAL, LOGICAL, H, R, F, first && s === 0, 1); }
      first = false; return;
    }
    let k = 0; // a style chosen for each slide
    for (let s = 0; s < span; s++) {
      const cnt = Math.floor(L.length / span) + (s < L.length % span ? 1 : 0); const part = L.slice(k, k + cnt); k += cnt; const st = sts[s];
      F.regions.push({ X: X + s * LOGICAL, W: LOGICAL, st, own: true }); part.forEach(i => F.sty[i] = st);
      if (part.length) stPlace(st, part, X + s * LOGICAL, LOGICAL, H, R, F, true, 1);
    }
  });
  // keep what the user moved or stretched on slides whose photos did not change (2026-12-30)
  const skey = k => S.items.filter(it => (it.slide || 0) === k).map(it => it.uid).join(',');
  F.its = S.items.slice(); F.seed = S.seed; F.gap = S.gap; F.shape = S.shape; F.skey = []; for (let k = 0; k < S.slides; k++) F.skey[k] = skey(k);
  if (old && old.its && old.seed === S.seed && old.gap === S.gap && old.shape === S.shape) S.items.forEach((it, i) => {
    const oi = old.its.indexOf(it), k = it.slide || 0; if (oi >= 0 && old.rects[oi] && F.rects[i] && old.skey && old.skey[k] === F.skey[k]) F.rects[i] = old.rects[oi];
  });
  S.free = F; return F;
}
function stLight(c) { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return false; const v = parseInt(m[1], 16); return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255 > 0.6; }
function stNewText(o, id) { const { W, H } = canvasSize();
  // starter text was white for a photo backdrop; on a light plain background it turns dark so it can be read
  if (!S.bgImg && /^#fff(fff)?$/i.test(o.color || '') && stLight(S.bg)) o = Object.assign({}, o, { color: '#1A1A1A', style: 'plain' });
  return Object.assign({}, TDEF, { style: 'plain', boxAuto: false, boxColor: '#000000', rot: 0, warp: null }, o, { x: clamp(o.x / W, 0, 1), y: clamp(o.y / H, 0, 1), sty: id }); }
// target: 'all', or a slide number (slides only)
function stApply(id, target) {
  const { W } = canvasSize(); const one = S.mode === 'slides' && typeof target === 'number';
  const inSlide = (t, k) => Math.floor(t.x * W / LOGICAL) === k;
  S.sel = -1; S.free = null; stTileDom.sel = null; S.items.forEach(it => it.crop = { z: 1, x: 0, y: 0 });
  if (one) {
    S.slideSt = S.slideSt || {}; S.texts = S.texts.filter(t => !(t.sty && inSlide(t, target)));
    if (id === (S.sstyle || 'none')) delete S.slideSt[target]; else S.slideSt[target] = id;
  } else { S.texts = S.texts.filter(t => !t.sty); S.sstyle = id; S.slideSt = {}; S.bg = '#FFFFFF'; } // Hale 2026-12-29: always plain white; a picture only if the user adds one
  if (SST[id]) S.bstyle = 'solid';
  if (stOn()) { const F = stLayout(); F.texts.forEach(o => { if (!one || Math.floor(o.x / LOGICAL) === target) S.texts.push(stNewText(o, id)); }); }
  drawBoard();
}
function stOff() { if (SST[S.sstyle] || stHasOv()) { S.sstyle = 'none'; S.slideSt = {}; S.free = null; S.texts = S.texts.filter(t => !t.sty); } }
function stStyleOf(it) { const i = S.items.indexOf(it); const v = S.free && S.free.sty[i]; return v && v !== 'none' ? v : ''; }
/* ----- drawing ----- */
function stRand(seed) { return rng(seed); }
function stCowPaths(W, H) { // blobs in logical units, cached per size + seed
  const key = W + 'x' + H + ':' + S.seed; if (stCowPaths.k === key) return stCowPaths.v;
  const R = rng(S.seed * 13 + 5); const out = []; const n = Math.round(W * H / 42000);
  for (let b = 0; b < n; b++) {
    const cx = R() * W, cy = R() * H, r = 40 + R() * 85, k = 9; const pts = [];
    for (let a = 0; a < k; a++) { const an = a / k * Math.PI * 2; const rr = r * (0.55 + R() * 0.6); pts.push([cx + Math.cos(an) * rr * 1.35, cy + Math.sin(an) * rr]); }
    out.push({ pts, c: R() < 0.5 ? '#3A2418' : '#5A3A26' });
  }
  stCowPaths.k = key; stCowPaths.v = out; return out;
}
function stBack(x, rects, e, ox, vw, W, H) {
  if (!stOn() || !S.free) return;
  S.free.regions.forEach(g => {
    if (g.X + g.W < ox || g.X > ox + vw) return;
    x.save(); x.beginPath(); x.rect((g.X - ox) * e, 0, g.W * e, H * e); x.clip();
    if (g.own && !S.bgImg) { x.fillStyle = S.bg; x.fillRect((g.X - ox) * e, 0, g.W * e, H * e); slBgPaint(x, e, ox, W, H); }
    stBackOne(x, g.st, e, ox, vw, W, H); x.restore();
  });
  if (S.free.lab.length) {
    x.save(); x.fillStyle = '#4A4540'; x.textAlign = 'center'; x.textBaseline = 'top';
    S.free.lab.forEach((t, i) => { const r = rects[i]; if (!t || !r) return; const fs = clamp(r.w * 0.11, 16, 46); x.font = '400 ' + (fs * e) + 'px SjElegant,Georgia,serif'; x.fillText(t, (r.x + r.w / 2 - ox) * e, (r.y + r.h + fs * 0.45) * e); });
    x.restore();
  }
}
function stBackOne(x, st, e, ox, vw, W, H) {
  if (st === 'cowhide') {
    stCowPaths(W, H).forEach(b => {
      const p = b.pts, n = p.length; x.beginPath();
      const midp = (a, c) => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; let m0 = midp(p[n - 1], p[0]);
      x.moveTo((m0[0] - ox) * e, m0[1] * e);
      for (let j = 0; j < n; j++) { const q = p[j], m1 = midp(q, p[(j + 1) % n]); x.quadraticCurveTo((q[0] - ox) * e, q[1] * e, (m1[0] - ox) * e, m1[1] * e); }
      x.fillStyle = b.c; x.fill();
    });
  }
  if (st === 'wordsearch') {
    const cs = 44, L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const R = rng(S.seed * 17 + 3);
    x.save(); x.fillStyle = 'rgba(242,217,200,.92)'; x.font = '400 ' + (26 * e) + 'px SjType,monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const cols = Math.ceil(W / cs), rows = Math.ceil(H / cs);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const ch = L[(R() * L.length) | 0]; const cx = c * cs + cs / 2; if (cx < ox - cs || cx > ox + vw + cs) continue; x.fillText(ch, (cx - ox) * e, (r * cs + cs / 2) * e); }
    x.restore();
  }
}
function stFilmPts(r, uid) { // the rough inner edge of the film frame, in the tile's own units
  const R = rng(uid * 977 + 11); const k = Math.min(r.w, r.h); const a = k * 0.022, st = Math.max(6, k / 34); const pts = [];
  const edge = (x0, y0, x1, y1, nx, ny) => { const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / st)); for (let j = 0; j < n; j++) { const t = j / n, d = R() * a; pts.push([x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d]); } };
  edge(0, 0, r.w, 0, 0, 1); edge(r.w, 0, r.w, r.h, -1, 0); edge(r.w, r.h, 0, r.h, 0, -1); edge(0, r.h, 0, 0, 1, 0);
  return pts;
}
function stFrameW(r) { return Math.min(r.w, r.h) * 0.065; }
function stUnder(x, st, X, Y, W, H, e, r) { // frame or shadow behind a photo
  x.save();
  if (st === 'caption' || st === 'months') { x.shadowColor = 'rgba(0,0,0,.22)'; x.shadowBlur = 16 * e; x.shadowOffsetY = 5 * e; x.fillStyle = '#FFFFFF'; x.fillRect(X, Y, W, H); }
  if (st === 'cowhide') { const m = Math.min(r.w, r.h) * 0.035 * e; x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 14 * e; x.shadowOffsetY = 4 * e; x.fillStyle = '#FFFFFF'; x.fillRect(X - m, Y - m, W + 2 * m, H + 2 * m); }
  if (st === 'film') { const f = stFrameW(r) * e; x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 12 * e; x.fillStyle = '#111111'; x.fillRect(X - f, Y - f, W + 2 * f, H + 2 * f); }
  x.restore();
}
function stOver(x, st, X, Y, W, H, e, r, it) {
  if (st !== 'film') return;
  const f = stFrameW(r) * e; const p = stFilmPts(r, it.uid);
  x.save(); x.beginPath(); x.rect(X - f, Y - f, W + 2 * f, H + 2 * f);
  p.forEach((q, j) => { const px = X + q[0] * e, py = Y + q[1] * e; if (j) x.lineTo(px, py); else x.moveTo(px, py); }); x.closePath();
  x.fillStyle = '#111111'; x.fill('evenodd'); x.restore();
}
function stClip(x, st, X, Y, W, H) { if (st !== 'wordsearch') return false; x.beginPath(); x.ellipse(X + W / 2, Y + H / 2, W / 2, H / 2, 0, 0, Math.PI * 2); x.clip(); return true; }
function stImage(x, st, src, dx, dy, dw, dh, X, Y, W, H) {
  if (st !== 'cowhide') { x.drawImage(src, dx, dy, dw, dh); return; }
  if ('filter' in x && stImage.f !== false) { x.filter = 'grayscale(1)'; x.drawImage(src, dx, dy, dw, dh); x.filter = 'none'; if (stImage.f === undefined) stImage.f = true; return; }
  try { // no canvas filter (older Safari): grey the pixels by hand
    const w = Math.max(1, Math.round(W)), h = Math.max(1, Math.round(H)); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.drawImage(src, dx - X, dy - Y, dw, dh); const d = g.getImageData(0, 0, w, h), a = d.data;
    for (let k = 0; k < a.length; k += 4) { const v = a[k] * 0.299 + a[k + 1] * 0.587 + a[k + 2] * 0.114; a[k] = a[k + 1] = a[k + 2] = v; }
    g.putImageData(d, 0, 0); x.drawImage(c, X, Y); c.width = c.height = 0;
  } catch (er) { x.drawImage(src, dx, dy, dw, dh); }
}
// the board (DOM) look of one styled tile
function stTileDom(t, it, r, i) {
  const st = stOn() && it.kind !== 'vid' ? stStyleOf(it) : '';
  ['s-cap', 's-cow', 's-film', 's-ws', 'sfree', 'ssel'].forEach(c => t.classList.remove(c));
  let fx = t.querySelector('.sfx');
  if (t._fx) { t._fx = false; t.style.boxShadow = ''; [it.media, it.pv].forEach(m => { if (m) { m.style.filter = ''; m.style.transform = ''; } }); }
  if (stOn() && r.fx) { if (fx) fx.remove(); t.classList.add('sfree'); if (i === stTileDom.sel) t.classList.add('ssel'); t._fx = true; stFxDom(t, it, r); return; }
  if (!st) { if (fx) fx.remove(); return; }
  t.classList.add('sfree'); if (i === stTileDom.sel) t.classList.add('ssel');
  if (st === 'caption' || st === 'months') t.classList.add('s-cap');
  if (st === 'cowhide') { t.classList.add('s-cow'); t.style.setProperty('--sm', Math.min(r.w, r.h) * 0.035 * K + 'px'); }
  if (st === 'wordsearch') { t.classList.add('s-ws'); t.style.borderRadius = '50%'; }
  if (st === 'film') {
    t.classList.add('s-film'); t.style.setProperty('--sf', stFrameW(r) * K + 'px');
    if (!fx) { fx = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fx.setAttribute('class', 'sfx'); fx.innerHTML = '<path fill="#111" fill-rule="evenodd"/>'; t.appendChild(fx); }
    const w = r.w * K, h = r.h * K; fx.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const p = stFilmPts(r, it.uid).map(q => (q[0] * K).toFixed(1) + ' ' + (q[1] * K).toFixed(1));
    fx.firstChild.setAttribute('d', `M-2 -2H${w + 2}V${h + 2}H-2Z M${p.join(' L')}Z`);
  } else if (fx) fx.remove();
}
function stIcon(id) {
  const c = mk('canvas', 'sti'); c.width = 96; c.height = 120; const x = c.getContext('2d');
  const s = SST[id]; x.fillStyle = s ? s.bg : '#FFFFFF'; x.fillRect(0, 0, 96, 120);
  const ph = (X, Y, W, H, col) => { x.fillStyle = col || '#B9A27C'; x.fillRect(X, Y, W, H); };
  if (id === 'none') { ph(0, 0, 60, 70, '#C9B48E'); ph(62, 0, 34, 70, '#8FA6B8'); ph(0, 72, 96, 48, '#A3B58C'); }
  if (id === 'editorial') { ph(8, 14, 24, 30); ph(56, 10, 30, 40, '#8FA6B8'); ph(14, 76, 26, 32, '#A3B58C'); ph(60, 70, 28, 22, '#D49A7A'); x.fillStyle = '#222'; for (let k = 0; k < 4; k++) x.fillRect(36, 54 + k * 6, 22, 3); }
  if (id === 'bigtitle') { ph(0, 0, 96, 120, '#9C7C5C'); x.fillStyle = '#fff'; x.font = '800 20px SjRound,sans-serif'; x.textAlign = 'center'; x.fillText('Big', 48, 54); x.fillText('title', 48, 76); }
  if (id === 'caption') { x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 6; ph(22, 18, 52, 64, '#B9A27C'); x.shadowBlur = 0; x.fillStyle = '#2B4C8A'; x.fillRect(28, 96, 40, 3); }
  if (id === 'months') { for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { ph(10 + k * 28, 10 + r * 36, 20, 24, ['#B9A27C', '#8FA6B8', '#A3B58C'][(r + k) % 3]); x.fillStyle = '#666'; x.fillRect(14 + k * 28, 37 + r * 36, 12, 2); } }
  if (id === 'film') { x.fillStyle = '#111'; x.fillRect(12, 16, 72, 88); ph(20, 24, 56, 72, '#C9A27C'); }
  if (id === 'cowhide') { x.fillStyle = '#4A2E1E'; [[14, 18, 16], [74, 30, 18], [30, 98, 20], [84, 104, 14]].forEach(([a, b, r]) => { x.beginPath(); x.ellipse(a, b, r * 1.3, r, 0, 0, 7); x.fill(); }); x.fillStyle = '#fff'; x.fillRect(24, 34, 48, 54); ph(28, 38, 40, 46, '#888'); x.fillStyle = '#E8B931'; x.font = '18px sans-serif'; x.fillText('\u2605', 64, 40); }
  if (id === 'wordsearch') { x.fillStyle = 'rgba(242,217,200,.85)'; x.font = '11px monospace'; for (let r = 0; r < 9; r++) for (let k = 0; k < 7; k++) x.fillText('ABCDEFGHJK'[(r * 7 + k * 3) % 10], 4 + k * 13, 13 + r * 13); x.save(); x.beginPath(); x.ellipse(48, 56, 24, 32, 0, 0, 7); x.clip(); ph(20, 20, 56, 72, '#C9A27C'); x.restore(); }
  return c;
}
/* ----- touch: drag a styled photo to move it, pull its corner dot to resize (Hale: resize on every style) ----- */
function stFreeItem(i) { return stOn() && S.free && !!S.free.rects[i] && S.items[i] && S.items[i].kind !== 'vid' && sheetName !== 'swap'; }
// free resize from any of the 8 dots (Hale 2026-12-29): corners stretch both ways, sides one way; the photo crops to fill
function stHandleDrag(i, h, dx, dy) {
  const r = S.free.rects[i]; const a = (r.fx && r.fx.rot && S.items[i].kind !== 'vid' ? r.fx.rot : 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const lx = dx * c + dy * s, ly = -dx * s + dy * c; const MIN = 60; let sx = 0, sy = 0;
  if (h.includes('e')) r.w = Math.max(MIN, r.w + lx);
  if (h.includes('w')) { const nw = Math.max(MIN, r.w - lx); sx = r.w - nw; r.w = nw; }
  if (h.includes('s')) r.h = Math.max(MIN, r.h + ly);
  if (h.includes('n')) { const nh = Math.max(MIN, r.h - ly); sy = r.h - nh; r.h = nh; }
  r.x += sx * c - sy * s; r.y += sx * s + sy * c; stKeepIn(i);
}
function stPinch(i, f, da) { // two fingers: scale about the centre and turn
  const G0 = stPinch.g; const r = S.free.rects[i]; const cx = G0.x + G0.w / 2, cy = G0.y + G0.h / 2;
  const g = S.free.reg[i]; const { H } = canvasSize(); let k = Math.max(f, 60 / Math.min(G0.w, G0.h)); if (g) k = Math.min(k, g.W / G0.w, H * 1.2 / G0.h);
  r.w = G0.w * k; r.h = G0.h * k; r.x = cx - r.w / 2; r.y = cy - r.h / 2;
  if (r.fx && S.items[i].kind !== 'vid') { let a = ((G0.rot + da) % 360 + 360) % 360; if (a > 180) a -= 360; if (Math.abs(a) < 4) a = 0; r.fx.rot = a; }
  stKeepIn(i);
}
function stCorner(cx, cy) {
  if (!stOn() || !S.free || sheetName === 'swap') return -1; const p = toLogical(cx, cy); const tol = 22 * lscale();
  for (let i = S.items.length - 1; i >= 0; i--) { if (!stFreeItem(i) || i !== stTileDom.sel) continue; const r = S.free.rects[i]; if (Math.abs(p.x - (r.x + r.w)) < tol && Math.abs(p.y - (r.y + r.h)) < tol) return i; }
  return -1;
}
function stKeepIn(i) {
  const r = S.free.rects[i], g = S.free.reg[i]; const { H } = canvasSize(); if (!g) return;
  r.w = Math.min(r.w, g.W); r.h = Math.min(r.h, H);
  r.x = clamp(r.x, g.X, g.X + g.W - r.w); r.y = clamp(r.y, -r.h * 0.4, H - r.h * 0.6); // stays on its own slides
}
function stMoveBy(i, dx, dy) { const r = S.free.rects[i]; r.x += dx; r.y += dy; stKeepIn(i); }
function stResize(i, p, ar) {
  const r = S.free.rects[i]; const g = S.free.reg[i]; const { H } = canvasSize();
  let w = Math.max(p.x - r.x, (p.y - r.y) * ar, 80); w = Math.min(w, g ? g.X + g.W - r.x : w, H * ar); r.w = w; r.h = w / ar;
}
/* ---------- Window family (slides) + collage styles (Hale 2026-12-29) ----------
   Each placed rect can carry fx: { bg (backdrop, drawn under everything), ring (frame width as a share of the short side),
   rc (frame colour), rb (extra bottom), sh (shadow), rad (corner share), rot (tilt, photos only), filt ('blur'|'gray'|'dim'|'blurdim') } */
var WINV = {
  win: { ring: 0.014 }, winblur: { ring: 0.014, sh: 1, bgf: 'blur' }, winmono: { ring: 0.014, bgf: 'gray' },
  winprint: { ring: 0.04, rb: 0.12, sh: 1, tilt: 1 }, winnight: { ring: 0.012, sh: 1, bgf: 'blurdim' }, winsoft: { ring: 0, rad: 0.06, sh: 1 }
};
var WSTYLES = [['win', 'Window'], ['winpage', 'Pages'], ['winblur', 'Blur'], ['winmono', 'Mono'], ['winprint', 'Print'], ['winnight', 'Night'], ['winsoft', 'Soft']];
var CSTYLES = [['none', 'Classic'], ['cwin', 'Window'], ['cmem', 'Memories'], ['cfilm', 'Film strip'], ['cstrips', 'Strips'],
  ['cgrid', 'Grid'], ['cpage', 'Page'], ['coffset', 'Offset'], ['cscrap', 'Scrapbook']];
Object.assign(SST, { win: { bg: '#E9EEF0' }, winpage: { bg: '#FFFFFF' }, winblur: { bg: '#E9EEF0' }, winmono: { bg: '#E9EEF0' }, winprint: { bg: '#E9EEF0' }, winnight: { bg: '#1A1F24' }, winsoft: { bg: '#E9EEF0' },
  cwin: { bg: '#E9EEF0', c: 1 }, cmem: { bg: '#E9EEF0', c: 1 }, cfilm: { bg: '#1A1A1A', c: 1 }, cstrips: { bg: '#2B3A4A', c: 1 }, cgrid: { bg: '#1E2A22', c: 1 },
  cpage: { bg: '#FFFFFF', c: 1 }, coffset: { bg: '#E9EEF0', c: 1 }, cscrap: { bg: '#222222', c: 1 } });
function stFx(o) { return Object.assign({ bg: false, ring: 0, rc: '#FFFFFF', rb: 0, sh: 0, rad: 0, rot: 0, filt: '' }, o || {}); }
function stTilt(R, a, b) { return (R() < 0.5 ? -1 : 1) * (a + R() * (b - a)); }
function stBgRect(F, i, x, y, w, h, filt) { F.rects[i] = { x, y, w, h, fx: stFx({ bg: true, filt: filt || '' }) }; }
function winPlace(v) {
  return function (L, X, Wr, H, R, F, first, span) {
    const n = L.length, b = 0; // Hale 2026-12-29: never a picked photo as the backdrop
    const bgs = L.slice(0, b), fr = L.slice(b);
    const sp = Math.max(1, Math.round(Wr / LOGICAL)); let s0 = 0; // each backdrop covers whole slides, so no edge lands mid-slide
    bgs.forEach((i, k) => { const c = Math.floor(sp / b) + (k < sp % b ? 1 : 0); stBgRect(F, i, X + s0 * Wr / sp, 0, c * Wr / sp, H, v.bgf); s0 += c; });
    // frames sit in short rows centred on the seams, so they run across from one slide to the next
    const span0 = Math.round(Wr / LOGICAL), centres = [];
    for (let s = 1; s < span0; s++) centres.push(X + s * LOGICAL); if (!centres.length) centres.push(X + Wr / 2);
    const m = fr.length, per = Math.ceil(m / centres.length), gap = 26; let k = 0;
    centres.forEach((cx, ci) => {
      const part = fr.slice(k, k + per); k += per; if (!part.length) return;
      const fw = Math.min(360, (Math.min(Wr, centres.length > 1 ? LOGICAL * 0.94 : 1500) - gap * (part.length + 1)) / part.length);
      const fs = part.map(i => stFit(F.ar(i), fw, H * 0.5)); const tot = fs.reduce((a, f) => a + f.w, 0) + gap * (part.length - 1);
      let x = clamp(cx - tot / 2, X + 12, X + Wr - tot - 12); const cy = H * (0.4 + (R() - 0.5) * 0.12);
      part.forEach((i, j) => { const f = fs[j];
        F.rects[i] = { x, y: cy - f.h / 2 + (R() - 0.5) * H * 0.04, w: f.w, h: f.h, fx: stFx({ ring: v.ring, rb: v.rb || 0, sh: v.sh, rad: v.rad || 0, rot: v.tilt ? stTilt(R, 1.5, 4.5) : 0 }) }; x += f.w + gap; });
    });
    if (first) F.texts.push({ text: 'somewhere \u203A everywhere', x: X + LOGICAL / 2, y: H * 0.07, font: 'round', color: '#FFFFFF', size: 2.4 });
  };
}
function winPage(L, X, Wr, H, R, F, first, span) { // window slides with plain white page slides in between
  const types = []; for (let s = 0; s < span; s++) types.push(span > 1 && s % 2 === 1 ? 'p' : 'w');
  const al = types.map(() => []); let k = 0;
  types.forEach((t, s) => { if (k < L.length) al[s].push(L[k++]); });
  types.forEach((t, s) => { if (t === 'p' && k < L.length) al[s].push(L[k++]); });
  for (let s = 0; k < L.length; s = (s + 1) % span) if (types[s] === 'w' || types.every(t => t === 'p')) al[s].push(L[k++]);
  al.forEach((part, s) => {
    const x0 = X + s * LOGICAL; if (!part.length) return;
    if (types[s] === 'p') {
      const m = 70, gap = 40, hh = (H * 0.86 - m - gap * (part.length - 1)) / part.length;
      part.forEach((i, j) => { F.rects[i] = { x: x0 + m, y: m + j * (hh + gap), w: LOGICAL - 2 * m, h: hh, fx: stFx() }; });
      F.texts.push({ text: F.cap < CAPTIONS.length ? CAPTIONS[F.cap] : 'Your words here', x: x0 + LOGICAL / 2, y: H * 0.93, font: 'elegant', color: '#222222', size: 2.6 }); F.cap++;
    } else winPlace(WINV.win)(part, x0, LOGICAL, H, R, F, first && s === 0, 1);
  });
}
winPage.whole = true;
Object.keys(WINV).forEach(k => { STPLACE[k] = winPlace(WINV[k]); STPLACE[k].whole = true; });
STPLACE.winpage = winPage;
/* collage styles: the whole canvas is one region */
function cScatter(L, W, H, R, F, o) {
  const m = Math.min(W, H) * 0.06; const cells = stGrid(L.length, m, m + (o.top || 0), W - 2 * m, H - 2 * m - (o.top || 0), 0.85);
  L.forEach((i, j) => { const c = cells[j]; const sc = o.sc0 + R() * o.sc1; const f = stFit(F.ar(i), c.w * sc, c.h * sc);
    F.rects[i] = { x: c.x + R() * (c.w - f.w), y: c.y + R() * (c.h - f.h), w: f.w, h: f.h, fx: stFx(o.fx(R)) }; });
}
Object.assign(STPLACE, {
  cwin(L, X, W, H, R, F) {
    cScatter(L, W, H, R, F, { sc0: 0.62, sc1: 0.22, fx: () => ({ ring: 0.025, sh: 1 }) });
    F.texts.push({ text: 'one fine day', x: W * 0.3, y: H * 0.5, font: 'script', color: '#FFFFFF', size: Math.min(W, H) / 1000 * 6 });
  },
  cmem(L, X, W, H, R, F) {
    cScatter(L, W, H, R, F, { sc0: 0.7, sc1: 0.22, fx: R => ({ ring: 0.035, rb: 0.1, sh: 1, rot: stTilt(R, 2, 6) }) });
    F.texts.push({ text: 'Summer', x: W * 0.5, y: H * 0.06, font: 'hand', color: '#FFFFFF', size: Math.min(W, H) / 1000 * 6 });
  },
  cfilm(L, X, W, H, R, F) {
    const fr = L; if (!fr.length) return;
    const cols = Math.ceil(fr.length / 4), rows = Math.ceil(fr.length / cols); const sw = Math.min(W * 0.44, W * 0.84 / cols);
    const k = Math.min(sw, H) * 0.05, top = H * 0.06, hh = (H * 0.88 - (rows - 1) * 2 * k) / rows;
    fr.forEach((i, j) => { const c = Math.floor(j / rows), r = j % rows; const x0 = (W - cols * sw - (cols - 1) * W * 0.05) / 2 + c * (sw + W * 0.05);
      F.rects[i] = { x: x0, y: top + r * (hh + 2 * k), w: sw, h: hh, fx: stFx({ ring: k / Math.min(sw, hh), rc: '#111111' }) }; });
    F.texts.push({ text: 'Summer', x: W * 0.5, y: H * 0.82, font: 'script', color: '#F2C14E', size: Math.min(W, H) / 1000 * 9 });
  },
  cstrips(L, X, W, H, R, F) {
    const rows = L.length > 6 ? 2 : 1, per = Math.ceil(L.length / rows), g = W * 0.022, top = H * 0.14;
    const sw = (W - (per + 1) * g) / per, sh = (H - top - g * (rows + 1)) / rows;
    L.forEach((i, j) => { const r = Math.floor(j / per), c = j % per; F.rects[i] = { x: g + c * (sw + g), y: top + g + r * (sh + g), w: sw, h: sh, fx: stFx({ rad: 0.14 }) }; });
    F.texts.push({ text: 'Life is a collection of memories', x: W / 2, y: top * 0.55, font: 'round', color: '#FFFFFF', size: Math.min(4, W / 1000 * 3.4) });
  },
  cgrid(L, X, W, H, R, F) {
    const fr = L; if (!fr.length) return;
    const cols = fr.length < 3 ? 1 : 2, rows = Math.ceil(fr.length / cols), mx = W * 0.14, my = H * 0.07, g = Math.min(W, H) * 0.035;
    const cw = (W - 2 * mx - (cols - 1) * g) / cols, ch = (H * 0.86 - my - (rows - 1) * g) / rows;
    const lastN = fr.length - (rows - 1) * cols;
    fr.forEach((i, j) => { const r = Math.floor(j / cols), c = j % cols; const off = r === rows - 1 ? (cols - lastN) * (cw + g) / 2 : 0; F.rects[i] = { x: mx + off + c * (cw + g), y: my + r * (ch + g), w: cw, h: ch, fx: stFx({ sh: 1 }) }; });
    F.texts.push({ text: 'See you on the next trip', x: W / 2, y: H * 0.95, font: 'type', color: '#F2C14E', size: Math.min(W, H) / 1000 * 2.6 });
  },
  cpage(L, X, W, H, R, F) {
    const n = L.length, cols = n > 3 ? 2 : 1, rows = Math.ceil(n / cols), m = Math.min(W, H) * 0.06, g = m * 0.6, side = W * 0.1;
    const cw = (W - 2 * m - side - (cols - 1) * g) / cols, ch = (H - 2 * m - (rows - 1) * g) / rows;
    L.forEach((i, j) => { const r = Math.floor(j / cols), c = j % cols; F.rects[i] = { x: m + c * (cw + g), y: m + r * (ch + g), w: cw, h: ch, fx: stFx() }; });
    F.texts.push({ text: 'SOMEWHERE NEW', x: W - side / 2 - m * 0.4, y: H * 0.2, font: 'poster', color: '#111111', size: Math.min(W, H) / 1000 * 3, rot: 90 });
  },
  coffset(L, X, W, H, R, F) {
    const fr = L, n = fr.length; if (!n) return;
    const s = Math.min(W, H) * (n <= 2 ? 0.52 : n <= 4 ? 0.42 : 0.34);
    fr.forEach((i, j) => { const t = n === 1 ? 0.5 : j / (n - 1); const f = stFit(F.ar(i), s, s * 1.2);
      F.rects[i] = { x: W * 0.08 + t * (W * 0.84 - f.w), y: H * 0.1 + t * (H * 0.8 - f.h), w: f.w, h: f.h, fx: stFx({ sh: 1 }) }; });
  },
  cscrap(L, X, W, H, R, F) {
    cScatter(L, W, H, R, F, { sc0: 0.84, sc1: 0.14, top: 0, fx: R => ({ ring: 0.03, sh: 1, rot: stTilt(R, 1, 5) }) });
    ['SUMMER', 'AUTUMN', 'WINTER', 'SPRING'].slice(0, Math.min(4, L.length)).forEach((w, j) => { const r = F.rects[L[j]];
      F.texts.push({ text: w, x: r.x + r.w * 0.3, y: r.y + 4, font: 'hand', color: '#FFFFFF', size: Math.min(W, H) / 1000 * 3.4, style: 'box', boxColor: '#E8742A' }); });
  }
});
['cwin', 'cmem', 'cfilm', 'cstrips', 'cgrid', 'cpage', 'coffset', 'cscrap'].forEach(k => STPLACE[k].whole = true);
/* drawing an fx rect */
function stFxRing(x, it, r, e, X, Y, W, H) { // rotation is set by the caller
  const fx = r.fx, k = Math.min(r.w, r.h), m = fx.ring * k * e, b = fx.rb * k * e; if (!(m > 0 || fx.sh) || fx.bg) return;
  x.save(); if (fx.sh) { x.shadowColor = 'rgba(0,0,0,.32)'; x.shadowBlur = Math.max(6, k * 0.04) * e; x.shadowOffsetY = k * 0.012 * e; }
  x.fillStyle = m > 0 ? fx.rc : '#000'; pathRound(x, X - m, Y - m, W + 2 * m, H + 2 * m + b, fx.rad * k * e + (fx.rad ? m : 0)); x.fill(); x.restore();
}
function stFxImage(x, filt, src, dx, dy, dw, dh, X, Y, W, H) {
  if (!filt) { x.drawImage(src, dx, dy, dw, dh); return; }
  if (filt === 'gray') { stImage(x, 'cowhide', src, dx, dy, dw, dh, X, Y, W, H); return; }
  if (filt === 'dim') { x.drawImage(src, dx, dy, dw, dh); x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(X, Y, W, H); return; }
  // blur: draw small, then stretch back up (works in every browser)
  const s = Math.max(16, Math.round(W / 28)) / W; const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(W * s)); c.height = Math.max(4, Math.round(H * s));
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, (dx - X) * s, (dy - Y) * s, dw * s, dh * s);
  const c2 = document.createElement('canvas'); c2.width = c.width * 3; c2.height = c.height * 3; const g2 = c2.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, 0, 0, c2.width, c2.height);
  x.save(); x.imageSmoothingQuality = 'high'; x.drawImage(c2, X, Y, W, H); x.restore();
  if (filt === 'blurdim') { x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(X, Y, W, H); }
  c.width = c.height = c2.width = c2.height = 0;
}
function stFxDom(t, it, r) {
  const fx = r.fx, k = Math.min(r.w, r.h), m = fx.ring * k * K, b = fx.rb * k * K; const sh = [];
  if (!fx.bg) { if (m > 0) { sh.push(`0 0 0 ${m}px ${fx.rc}`); if (b) sh.push(`0 ${b}px 0 ${m}px ${fx.rc}`); }
    if (fx.sh) sh.push(`0 ${k * 0.012 * K}px ${Math.max(6, k * 0.04) * K}px ${m}px rgba(0,0,0,.32)`); }
  t.style.boxShadow = sh.join(','); t.style.zIndex = fx.bg ? 1 : 3; t.style.borderRadius = fx.rad ? fx.rad * k * K + 'px' : t.style.borderRadius;
  if (fx.rot && it.kind !== 'vid') t.style.rotate = fx.rot + 'deg';
  const f = it.kind === 'vid' ? '' : { gray: 'grayscale(1)', dim: 'brightness(.58)', blur: 'blur(' + Math.max(3, r.w * K / 40) + 'px)', blurdim: 'blur(' + Math.max(3, r.w * K / 40) + 'px) brightness(.7)' }[fx.filt] || '';
  [it.media, it.pv].forEach(md => { if (md) { md.style.filter = f; md.style.transform = /blur/.test(fx.filt) && f ? 'scale(1.08)' : ''; } });
}
function stFxIcon(id) { // a small picture of the style, drawn by its own placer
  const c = mk('canvas', 'sti'); const W = 96, H = 120; c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = (SST[id] || {}).bg || '#fff'; x.fillRect(0, 0, W, H);
  const n = id === 'cstrips' ? 4 : id === 'winpage' ? 3 : 5; const L = []; for (let i = 0; i < n; i++) L.push(i);
  const F = { rects: [], reg: [], lab: [], texts: [], cap: 0, mon: 0, ar: i => [1.3, 0.8, 1, 0.75, 1.2][i % 5] };
  const sc = W / LOGICAL; const PAL = ['#9DB4C0', '#C9A27C', '#A3B58C', '#D49A7A', '#8FA6B8'];
  try { STPLACE[id](L, 0, SST[id].c ? LOGICAL : LOGICAL, SST[id].c ? LOGICAL * 1.25 : LOGICAL * 1.25, rng(3), F, true, 1); } catch (er) { return c; }
  F.rects.forEach((r, i) => { if (!r) return; const X = r.x * sc, Y = r.y * sc, w = r.w * sc, h = r.h * sc; const fx = r.fx || stFx();
    x.save(); if (fx.rot) { x.translate(X + w / 2, Y + h / 2); x.rotate(fx.rot * Math.PI / 180); x.translate(-X - w / 2, -Y - h / 2); }
    const k = Math.min(w, h), m = Math.max(fx.ring ? 1 : 0, fx.ring * k); if (m || fx.sh) { x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = fx.sh ? 3 : 0; x.fillStyle = fx.rc; x.fillRect(X - m, Y - m, w + 2 * m, h + 2 * m + fx.rb * k); x.shadowBlur = 0; }
    x.fillStyle = fx.bg ? (fx.filt === 'gray' ? '#9a9a9a' : /dim/.test(fx.filt) ? '#4C5E52' : '#7FA0B3') : PAL[i % 5]; pathRound(x, X, Y, w, h, fx.rad * k); x.fill(); x.restore(); });
  return c;
}

/* ---------- a picture as the background (Hale 2026-12-29): collage + slides, covers the whole canvas ---------- */
function setBgImg(v) { /* old picture kept for undo */ S.bgImg = v; invalidateSample(); drawBoard(); }
/* blurred background picture (Hale 2026-12-30): S.bgBlur 0..30, the same blur for every background picture.
   Made once per picture + amount at up to 1600 px; canvas filter where it works, else a soft down-and-up scale. */
const BLUR_CACHE = new Map();
function bgSrc(img) {
  const amt = +S.bgBlur || 0; if (!amt || !img || !img.naturalWidth) return img;
  const key = amt; let m = BLUR_CACHE.get(img); if (m && m.amt === key) return m.c;
  const w0 = img.naturalWidth, h0 = img.naturalHeight, s = Math.min(1, 1600 / Math.max(w0, h0));
  const w = Math.max(2, Math.round(w0 * s)), h = Math.max(2, Math.round(h0 * s)); const px = amt / 1000 * Math.max(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  let ok = false;
  try { if ('filter' in x) { const pad = px * 2; x.filter = 'blur(' + px.toFixed(1) + 'px)'; x.drawImage(img, -pad, -pad, w + 2 * pad, h + 2 * pad); x.filter = 'none'; ok = true; } } catch (er) { ok = false; }
  if (!ok) { // fallback: shrink hard, then scale back up with smoothing (twice, for a softer look)
    const k = Math.max(2, Math.round(px)); const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(w / k)); t.height = Math.max(1, Math.round(h / k));
    const tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(img, 0, 0, t.width, t.height);
    x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, w, h); tx.drawImage(c, 0, 0, t.width, t.height); x.drawImage(t, 0, 0, w, h);
  }
  BLUR_CACHE.set(img, { amt: key, c }); return c;
}
function bgBlurUrl(b) { // preview of the collage background picture as CSS
  if (!b || !(+S.bgBlur)) return b && b.url;
  if (b._bu && b._ba === S.bgBlur) return b._bu;
  const c = bgSrc(b.img); try { b._bu = c.toDataURL('image/jpeg', 0.85); b._ba = S.bgBlur; } catch (er) { return b.url; } return b._bu;
}
function drawBgImg(x, e, ox, W, H) {
  const b = S.bgImg; if (!b || !b.img || !b.img.naturalWidth) return;
  const ar = b.img.naturalWidth / b.img.naturalHeight; let w = W, h = W / ar; if (h < H) { h = H; w = H * ar; }
  try { x.drawImage(bgSrc(b.img), ((W - w) / 2 - ox) * e, (H - h) / 2 * e, w * e, h * e); } catch (er) { hlog('bg picture ' + er); }
}
document.addEventListener('DOMContentLoaded', () => {});
/* ---------- each slide has its own background (Hale 2026-12-30): S.slideBg[k] = { c, img, url } ---------- */
function slBgOn() { return S.mode === 'slides' && S.slideBg && Object.keys(S.slideBg).some(k => +k < S.slides); }
function slBgOf(k) { return (S.slideBg && S.slideBg[k]) || {}; }
function slBgSet(k, v) { S.slideBg = S.slideBg || {}; if (v) S.slideBg[k] = v; else delete S.slideBg[k]; invalidateSample(); drawBoard(); }
function slBgPaint(x, e, ox, W, H) {
  if (!slBgOn()) return; const sw = W / S.slides;
  for (let k = 0; k < S.slides; k++) {
    const b = slBgOf(k), X = k * sw; if (X + sw < ox) continue;
    x.save(); x.beginPath(); x.rect((X - ox) * e, 0, sw * e, H * e); x.clip();
    x.fillStyle = b.c || S.bg; x.fillRect((X - ox) * e, 0, sw * e, H * e);
    if (b.img && b.img.naturalWidth) { const ar = b.img.naturalWidth / b.img.naturalHeight; let w = sw, h = sw / ar; if (h < H) { h = H; w = H * ar; }
      try { x.drawImage(bgSrc(b.img), (X + (sw - w) / 2 - ox) * e, (H - h) / 2 * e, w * e, h * e); } catch (er) { hlog('slide bg ' + er); } }
    x.restore();
  }
}
(function () {
  const inp = document.getElementById('bgPick'); if (!inp) return;
  inp.addEventListener('change', async e => {
    const f = (e.target.files || [])[0]; e.target.value = ''; if (!f) return;
    if (f.type && !f.type.startsWith('image')) { note('Pick a photo for the background'); return; }
    try {
      wait(true, 'Adding your background…', 0);
      const src = URL.createObjectURL(f); const im = await loadImage(src); const w = im.naturalWidth, h = im.naturalHeight;
      const s = Math.min(1, 4000 / Math.max(w, h)); let url = src;
      if (s < 0.98) { const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); c.width = c.height = 1; if (blob) { url = URL.createObjectURL(blob); URL.revokeObjectURL(src); } }
      const img = await loadImage(url); if (!S.gap && !stOn()) S.gap = 24;
      if (S.mode === 'slides') { const k = clamp(S.bgTarget || 0, 0, S.slides - 1); slBgSet(k, Object.assign({}, slBgOf(k), { img, url })); } else setBgImg({ img, url }); buzz();
      if (typeof buildSheet === 'function' && (sheetName === 'bg' || sheetName === 'styles')) buildSheet();
    } catch (er) { hlog('bg pick ' + er); note("Couldn't open that picture"); }
    finally { wait(false); }
  });
})();

/* ---------- paper card + binder clips (Hale 2026-12-29 refs: recap board, journal) ---------- */
var CLIP_BODY = 'M7 15 L33 15 L37 34 L3 34 Z', CLIP_LOOP = 'M11 16 C9 3 31 3 29 16';
function stClipDraw(x, cx, cy, s, rot) { // s = clip width in px; (cx, cy) = where it bites the paper
  x.save(); x.translate(cx, cy); if (rot) x.rotate(rot * Math.PI / 180); const k = s / 40; x.scale(k, k); x.translate(-20, -26);
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 3 / k * k; x.shadowOffsetY = 1.5;
  x.fillStyle = '#1C1C1C'; x.fill(new Path2D(CLIP_BODY)); x.shadowColor = 'transparent';
  x.strokeStyle = '#CFCFCF'; x.lineWidth = 3; x.lineCap = 'round'; x.stroke(new Path2D(CLIP_LOOP)); x.restore();
}
function stDecoMid(x, e, ox) {
  if (!S.free || !S.free.deco.length) return;
  S.free.deco.forEach(d => {
    if (d.type === 'card') {
      const X = (d.x - ox) * e, Y = d.y * e, W = d.w * e, H = d.h * e; x.save();
      if (d.rot) { x.translate(X + W / 2, Y + H / 2); x.rotate(d.rot * Math.PI / 180); x.translate(-X - W / 2, -Y - H / 2); }
      x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 18 * e; x.shadowOffsetY = 6 * e; x.fillStyle = d.color; x.fillRect(X, Y, W, H); x.shadowColor = 'transparent';
      if (d.grid) { x.strokeStyle = 'rgba(70,90,140,.22)'; x.lineWidth = Math.max(1, 1.6 * e); const st = d.grid * e; x.beginPath();
        for (let gx = X + st; gx < X + W; gx += st) { x.moveTo(gx, Y); x.lineTo(gx, Y + H); } for (let gy = Y + st; gy < Y + H; gy += st) { x.moveTo(X, gy); x.lineTo(X + W, gy); } x.stroke(); }
      x.restore();
    }
    if (d.type === 'clip') stClipDraw(x, (d.x - ox) * e, d.y * e, d.s * e, d.rot || 0);
  });
}
// board (DOM) layers: the card sits between backdrop and photos, clips ride on top of the photos
function stLayers(rects) {
  let mid = $('#stMid'), over = $('#stOver');
  if (!mid) { mid = mk('div'); mid.id = 'stMid'; board.insertBefore(mid, $('#guides')); over = mk('div'); over.id = 'stOver'; board.insertBefore(over, $('#guides')); }
  mid.innerHTML = ''; over.innerHTML = '';
  if (!stOn() || !S.free) return;
  const clipSvg = s => `<svg viewBox="0 0 40 34" width="${s}" height="${s * 34 / 40}"><path d="${CLIP_BODY}" fill="#1C1C1C"/><path d="${CLIP_LOOP}" fill="none" stroke="#CFCFCF" stroke-width="3" stroke-linecap="round"/></svg>`;
  const clipEl = (cx, cy, s, rot, parent) => { const c = mk('i', 'sclip', clipSvg(s)); c.style.left = cx - s / 2 + 'px'; c.style.top = cy - s * 26 / 40 + 'px'; if (rot) c.style.rotate = rot + 'deg'; c.style.transformOrigin = '50% 76%'; parent.appendChild(c); };
  S.free.deco.forEach(d => {
    if (d.type === 'card') { const c = mk('i', 'scard'); c.style.cssText = `left:${d.x * K}px;top:${d.y * K}px;width:${d.w * K}px;height:${d.h * K}px;background-color:${d.color};${d.rot ? 'rotate:' + d.rot + 'deg;' : ''}${d.grid ? `background-image:linear-gradient(rgba(70,90,140,.22) 1px,transparent 1px),linear-gradient(90deg,rgba(70,90,140,.22) 1px,transparent 1px);background-size:${d.grid * K}px ${d.grid * K}px;` : ''}`; mid.appendChild(c); }
    if (d.type === 'clip') clipEl(d.x * K, d.y * K, d.s * K, d.rot, mid);
  });
  const si = stTileDom.sel, sr = si != null && rects[si];
  if (sr && stFreeItem(si)) { const box = mk('i', 'shbox'); const rot = sr.fx && sr.fx.rot && S.items[si].kind !== 'vid' ? sr.fx.rot : 0;
    box.style.cssText = `left:${sr.x * K}px;top:${sr.y * K}px;width:${sr.w * K}px;height:${sr.h * K}px;${rot ? 'rotate:' + rot + 'deg;' : ''}`;
    [['nw', 0, 0], ['n', 50, 0], ['ne', 100, 0], ['e', 100, 50], ['se', 100, 100], ['s', 50, 100], ['sw', 0, 100], ['w', 0, 50]].forEach(([h, x, y]) => { const d = mk('b', 'shdot' + (h.length === 1 ? ' side' : '')); d.dataset.h = h; d.dataset.hi = si; d.style.left = x + '%'; d.style.top = y + '%'; box.appendChild(d); });
    over.appendChild(box); }
  S.items.forEach((it, i) => { const r = rects[i]; if (!r || !r.fx || !r.fx.clip) return;
    const box = mk('i', 'sclipbox'); box.style.cssText = `left:${r.x * K}px;top:${r.y * K}px;width:${r.w * K}px;height:${r.h * K}px;${r.fx.rot && it.kind !== 'vid' ? 'rotate:' + r.fx.rot + 'deg;' : ''}`;
    const k = Math.min(r.w, r.h); clipEl(r.w * K / 2, -r.fx.ring * k * K, Math.max(18, k * 0.2) * K, 0, box); over.appendChild(box); });
}
Object.assign(SST, { crecap: { bg: '#3A3A3A', c: 1 }, cgrec: { bg: '#3E6FA8', c: 1 }, cjour: { bg: '#FAFAF7', c: 1 } });
CSTYLES.push(['crecap', 'Recap'], ['cgrec', 'Grid recap'], ['cjour', 'Journal']);
var MONTH_UP = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
Object.assign(STPLACE, {
  crecap(L, X, W, H, R, F) {
    const k = Math.min(W, H); 
    const cw = W * 0.66, ch = H * 0.52, cx = (W - cw) / 2, cy = H * 0.22;
    F.deco.push({ type: 'card', x: cx, y: cy, w: cw, h: ch, color: '#F1ECE3', grid: k * 0.07, rot: -1 }, { type: 'clip', x: W / 2, y: cy + 4, s: k * 0.16 });
    F.texts.push({ text: MONTH_UP[new Date().getMonth()], x: W / 2, y: cy + ch * 0.17, font: 'poster', color: '#4A2414', size: k / 1000 * 10 },
      { text: 'RECAP', x: W / 2, y: cy + ch * 0.32, font: 'poster', color: '#4A2414', size: k / 1000 * 4.2 });
    const fr = L; const cells = stGrid(Math.max(1, fr.length), cx - W * 0.04, cy + ch * 0.4, cw + W * 0.08, ch * 0.75, 0.9);
    fr.forEach((i, j) => { const c = cells[j]; const f = stFit(F.ar(i), c.w * 0.86, c.h * 0.86);
      F.rects[i] = { x: c.x + R() * (c.w - f.w), y: c.y + R() * (c.h - f.h), w: f.w, h: f.h, fx: stFx({ ring: 0.045, rb: 0.16, sh: 1, rot: stTilt(R, 2, 8) }) }; });
  },
  cgrec(L, X, W, H, R, F) {
    const k = Math.min(W, H); 
    const fr = L, n = fr.length; if (!n) return;
    const cols = n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : 5, rows = Math.ceil(n / cols), g = k * 0.008, gw = W * 0.72, cw = (gw - (cols - 1) * g) / cols, chh = cw * 1.12, top = H * 0.3, x0 = (W - gw) / 2;
    fr.forEach((i, j) => { const r = Math.floor(j / cols), c = j % cols; F.rects[i] = { x: x0 + c * (cw + g), y: top + r * (chh + g), w: cw, h: chh, fx: stFx({}) }; });
    const d = new Date();
    F.texts.push({ text: 'Today Recap', x: x0 + gw * 0.22, y: top - k * 0.05, font: 'script', color: '#FFFFFF', size: k / 1000 * 4.6, rot: 352 },
      { text: String(d.getDate()) + '\n' + MONTH_UP[d.getMonth()].slice(0, 3), x: x0 + gw - k * 0.06, y: top - k * 0.08, font: 'round', color: '#FFFFFF', size: k / 1000 * 3.2, style: 'border' },
      { text: 'Little moments  \u00B7  Shot on my phone  \u00B7  Me time', x: W / 2, y: H * 0.14, font: 'round', color: '#FFFFFF', size: k / 1000 * 2 },
      { text: 'Coffee here  \u00B7  Lunch there  \u00B7  Sunset after', x: W / 2, y: top + rows * (chh + g) + k * 0.03, font: 'round', color: '#FFFFFF', size: k / 1000 * 2 });
  },
  cjour(L, X, W, H, R, F) {
    const k = Math.min(W, H); const m = k * 0.07; const cells = stGrid(L.length, m, m * 1.3, W - 2 * m, H - 2.3 * m, 1);
    const notes = ['best day ever', 'w/ the gang', 'hot tea is necessary', 'how cool', 'safety first', 'need sunglasses', 'a day in my life', 'see you again'];
    L.forEach((i, j) => { const c = cells[j]; const f = stFit(F.ar(i), c.w * 0.8, c.h * 0.72);
      const r = { x: c.x + (c.w - f.w) * (0.2 + R() * 0.6), y: c.y + c.h * 0.08, w: f.w, h: f.h, fx: stFx({ ring: 0.04, rb: 0.16, sh: 1, rot: stTilt(R, 0.5, 3), clip: true }) }; F.rects[i] = r;
      F.texts.push({ text: notes[j % notes.length], x: r.x + r.w / 2, y: r.y + r.h + Math.min(r.w, r.h) * 0.09, font: 'hand', color: '#1A1A1A', size: clamp(c.w / 1000 * 4.2, 1.8, 3.4) }); });
    ['\u2606', '\u263A', '\u2665', '\u2729'].forEach((d, j) => F.texts.push({ text: d, x: W * (0.08 + 0.84 * R()), y: H * (0.04 + 0.92 * R()), font: 'hand', color: '#1A1A1A', size: k / 1000 * (4 + R() * 3) }));
  }
});
['crecap', 'cgrec', 'cjour'].forEach(k => STPLACE[k].whole = true);

/* ---------- slides edit: one slide at a time (Hale 2026-12-29) ---------- */
function pagerOn() { return onEdit && S.mode === 'slides' && S.pager !== false; }
(function () {
  const go = d => { S.page = clamp((S.page || 0) + d, 0, S.slides - 1); buzz(); fitBoard(); if (sheetName === 'styles') buildSheet(); };
  const p = document.getElementById('pgPrev'); if (!p) return;
  p.onclick = () => go(-1); document.getElementById('pgNext').onclick = () => go(1);
  document.getElementById('pgAll').onclick = () => { S.pager = S.pager === false; buzz(); drawBoard(); if (sheetName === 'styles') buildSheet(); };
  // swipe left/right on the space around the slide to turn pages
  let sx = null; const st = document.getElementById('stage');
  st.addEventListener('pointerdown', e => { sx = !board.contains(e.target) && pagerOn() ? { x: e.clientX, y: e.clientY } : null; });
  st.addEventListener('pointerup', e => { if (!sx) return; const dx = e.clientX - sx.x, dy = e.clientY - sx.y; sx = null; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1); });
})();
/* ---------- snap (Hale 2026-12-29): while moving or stretching a photo, its edges and centre pull onto
   slide edges, slide centres, the middle line and the other photos' edges, with amber guide lines ---------- */
function stSnapLines(i) {
  const { W, H } = canvasSize(); const xs = [], ys = [0, H / 2, H]; const n = Math.max(1, Math.round(W / LOGICAL));
  for (let k = 0; k <= n; k++) { xs.push(k * LOGICAL); if (k < n) xs.push((k + 0.5) * LOGICAL); }
  if (Math.abs(n * LOGICAL - W) > 1) xs.push(W, W / 2);
  S.free.rects.forEach((r, j) => {
    if (!r || j === i || !stFreeItem(j) || (r.fx && r.fx.bg)) return;
    if (r.fx && r.fx.rot) { xs.push(r.x + r.w / 2); ys.push(r.y + r.h / 2); return; }
    xs.push(r.x, r.x + r.w / 2, r.x + r.w); ys.push(r.y, r.y + r.h / 2, r.y + r.h);
  });
  return { xs, ys };
}
function stNear(vals, lines, tol) {
  let b = null; vals.forEach(v => lines.forEach(l => { const d = l - v; if (Math.abs(d) < tol && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, l }; })); return b;
}
function stSnap(i, mode, h) {
  const r = S.free.rects[i]; const L = stSnapLines(i); const tol = 9 * lscale(); const g = { x: null, y: null };
  const rot = r.fx && r.fx.rot && S.items[i].kind !== 'vid';
  if (mode === 'move') {
    const bx = stNear(rot ? [r.x + r.w / 2] : [r.x, r.x + r.w / 2, r.x + r.w], L.xs, tol); if (bx) { r.x += bx.d; g.x = bx.l; }
    const by = stNear(rot ? [r.y + r.h / 2] : [r.y, r.y + r.h / 2, r.y + r.h], L.ys, tol); if (by) { r.y += by.d; g.y = by.l; }
  } else if (!rot) {
    if (h.includes('e')) { const b = stNear([r.x + r.w], L.xs, tol); if (b && r.w + b.d >= 60) { r.w += b.d; g.x = b.l; } }
    if (h.includes('w')) { const b = stNear([r.x], L.xs, tol); if (b && r.w - b.d >= 60) { r.x += b.d; r.w -= b.d; g.x = b.l; } }
    if (h.includes('s')) { const b = stNear([r.y + r.h], L.ys, tol); if (b && r.h + b.d >= 60) { r.h += b.d; g.y = b.l; } }
    if (h.includes('n')) { const b = stNear([r.y], L.ys, tol); if (b && r.h - b.d >= 60) { r.y += b.d; r.h -= b.d; g.y = b.l; } }
  }
  stGuides(g); return g;
}
function stGuides(g) {
  let el = $('#snapG'); if (!el) { el = mk('div'); el.id = 'snapG'; board.appendChild(el); }
  el.innerHTML = ''; const key = g ? (g.x == null ? '' : Math.round(g.x)) + '|' + (g.y == null ? '' : Math.round(g.y)) : '|';
  if (g && g.x != null) { const a = mk('i', 'sgv'); a.style.left = (g.x * K - 0.75) + 'px'; el.appendChild(a); }
  if (g && g.y != null) { const a = mk('i', 'sgh'); a.style.top = (g.y * K - 0.75) + 'px'; el.appendChild(a); }
  if (key !== '|' && key !== stGuides.k) buzz(); stGuides.k = key;
}
// drag helpers keep the unsnapped position, so a photo slides off a guide once the finger moves past it
function stDragMove(G, dx, dy) {
  const r = S.free.rects[G.i]; if (!G.raw) G.raw = { x: r.x, y: r.y };
  G.raw.x += dx; G.raw.y += dy; r.x = G.raw.x; r.y = G.raw.y; stKeepIn(G.i); stSnap(G.i, 'move');
}
function stDragHandle(G, dx, dy) {
  const r = S.free.rects[G.i]; if (!G.raw) G.raw = { x: r.x, y: r.y, w: r.w, h: r.h };
  Object.assign(r, G.raw); stHandleDrag(G.i, G.h, dx, dy); G.raw = { x: r.x, y: r.y, w: r.w, h: r.h }; stSnap(G.i, 'size', G.h);
}
