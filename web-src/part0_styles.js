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
function stOn() { return S.mode === 'slides' && !!SST && !!SST[S.sstyle] && !!(S.tree && S.tree.root); }
function stSig() { return [S.sstyle, S.seed, S.shape, S.slides, S.items.map(it => it.kind[0]).join(''), (S.tree && S.tree.sl || []).join(',')].join('|'); }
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
function stLayout() {
  if (S.free && S.free.sig === stSig()) return S.free;
  const { H } = canvasSize(); const R = rng(S.seed * 31 + 7);
  const F = { sig: stSig(), rects: [], reg: [], lab: [], texts: [], cap: 0, mon: 0 };
  let s0 = 0, first = true;
  S.tree.k.forEach((kid, j) => {
    const span = S.tree.sl[j], X = s0 * LOGICAL, Wr = span * LOGICAL; s0 += span;
    if (S.tree.vid[j]) return;
    const L = stLeaves(kid, []).filter((v, k, a) => a.indexOf(v) === k).sort((a, b) => a - b); if (!L.length) return;
    // each slide of the group gets its own share of the photos, in pick order, so no slide is left empty
    let k = 0;
    for (let s = 0; s < span; s++) {
      const cnt = Math.floor(L.length / span) + (s < L.length % span ? 1 : 0); const part = L.slice(k, k + cnt); k += cnt;
      if (part.length) STPLACE[S.sstyle](part, X + s * LOGICAL, LOGICAL, H, R, F, first && s === 0, 1);
    }
    L.forEach(i => F.reg[i] = { X, W: Wr }); first = false;
  });
  S.free = F; return F;
}
function stApply(id) {
  S.texts = S.texts.filter(t => !t.sty); S.sel = -1; S.sstyle = id; S.free = null; stTileDom.sel = null;
  if (SST[id]) {
    S.bg = SST[id].bg; S.bstyle = 'solid'; S.items.forEach(it => it.crop = { z: 1, x: 0, y: 0 });
    if (stOn()) { const F = stLayout(); const { W, H } = canvasSize();
      F.texts.forEach(o => S.texts.push(Object.assign({}, TDEF, { style: 'plain', boxAuto: false, boxColor: '#000000', rot: 0, warp: null }, o, { x: clamp(o.x / W, 0, 1), y: clamp(o.y / H, 0, 1), sty: id }))); }
  } else S.bg = '#FFFFFF';
  drawBoard();
}
function stOff() { if (SST[S.sstyle]) { S.sstyle = 'none'; S.free = null; S.texts = S.texts.filter(t => !t.sty); } }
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
  if (!stOn()) return;
  const st = S.sstyle;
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
  if (st === 'months' && S.free) {
    x.save(); x.fillStyle = '#4A4540'; x.textAlign = 'center'; x.textBaseline = 'top';
    S.free.lab.forEach((t, i) => { const r = rects[i]; if (!t || !r) return; const fs = clamp(r.w * 0.11, 16, 46); x.font = '400 ' + (fs * e) + 'px SjElegant,Georgia,serif'; x.fillText(t, (r.x + r.w / 2 - ox) * e, (r.y + r.h + fs * 0.45) * e); });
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
  const st = stOn() && it.kind !== 'vid' ? S.sstyle : '';
  ['s-cap', 's-cow', 's-film', 's-ws', 'sfree', 'ssel'].forEach(c => t.classList.remove(c));
  let fx = t.querySelector('.sfx');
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
