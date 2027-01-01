/* ---------- drawing to a canvas (preview, sampling, export) ---------- */
function pathRound(x, X, Y, W, H, r) {
  r = Math.max(0, Math.min(r, W / 2, H / 2)); x.beginPath();
  x.moveTo(X + r, Y); x.lineTo(X + W - r, Y); x.arcTo(X + W, Y, X + W, Y + r, r); x.lineTo(X + W, Y + H - r); x.arcTo(X + W, Y + H, X + W - r, Y + H, r);
  x.lineTo(X + r, Y + H); x.arcTo(X, Y + H, X, Y + H - r, r); x.lineTo(X, Y + r); x.arcTo(X, Y, X + r, Y, r); x.closePath();
}
/* border styles: drawn in the spacing only (under the tiles), so every export path picks them up */
const BSTYLES = [['solid', 'Solid'], ['outline', 'Outline'], ['shadow', 'Shadow'], ['stitch', 'Stitched'], ['polaroid', 'Polaroid']];
/* polaroid (Hale 2026-12-09): white frame with a deep bottom; photos tilt and sit on top of videos, videos stay straight */
function polOn() { return S.bstyle === 'polaroid' && !stOn(); }
function polOf(it, r) {
  const m = r.pm || 4, b = r.pb || 12; let ang = 0;
  if (it.kind !== 'vid') { const R = rng(it.uid * 7919 + S.seed * 104729 + 17); R(); ang = (R() < 0.5 ? -1 : 1) * (1.2 + R() * 3.3); }
  return { m, b, ang };
}
/* One layer order for photos, videos, texts and stickers (Hale 2026-12-31, Swap and layers).
   it.z / t.z are set when the user reorders; until then videos sit lowest, then photos, then texts and
   stickers in the order they were added. Backdrop frames (fx.bg) always stay at the very bottom. */
function zOf(it) { if (it.z != null) return it.z; const i = S.items.indexOf(it); return it.kind === 'vid' ? -1000 + i : (S.zSet ? 500 : 0) + i; }
function tzOf(t) { return t.z != null ? t.z : 1000 + S.texts.indexOf(t); }
function isBgR(r) { return !!(r && r.fx && r.fx.bg); }
// entries above the backdrop, bottom first: { it, r, i } or { t }
function layerSeq(rects) {
  const a = S.items.map((it, i) => ({ it, r: rects[i], i, z: zOf(it), k: i })).filter(o => !isBgR(o.r));
  const b = S.texts.map((t, j) => ({ t, z: tzOf(t), k: 10000 + j }));
  return a.concat(b).sort((x, y) => (x.z - y.z) || (x.k - y.k));
}
// the lowest moving video: in video saves everything under it goes in the base picture, the rest on top
function vidFloor(seq) { let f = Infinity; seq.forEach((o, n) => { if (o.it && o.it.kind === 'vid' && n < f) f = n; }); return f; }
function polOrder(list) {
  const bg = p => isBgR(p[1]); const rest = list.filter(p => !bg(p)).map((p, k) => [p, k]).sort((x, y) => (zOf(x[0][0]) - zOf(y[0][0])) || (x[1] - y[1])).map(x => x[0]);
  return list.filter(bg).concat(rest);
}
// board: tiles and texts share one stacking order
function applyZ() {
  const { rects } = layoutRects(); layerSeq(rects).forEach((o, n) => { const el = o.it ? o.it.tile : [...board.querySelectorAll('.tx')].find(e => e._t === o.t); if (el) el.style.zIndex = 10 + n; });
}
function layerOn() { return polOn() || (stOn() && S.items.some(it => it.kind === 'vid')); } // photos ride on the top layer over videos
function onTop(it, r) { return it.kind !== 'vid' && !(r && r.fx && r.fx.bg); }
function borderInk() { const bg = rgbOf(S.bg); return contrast(bg, [14, 14, 14]) >= contrast(bg, [255, 255, 255]) ? '#0E0E0E' : '#FFFFFF'; }
function drawBorders(x, rects, e, ox, vw) {
  const st = S.bstyle || 'solid', g = S.gap; if (st === 'solid' || st === 'polaroid' || !g) return;
  const ink = borderInk(), bg = rgbOf(S.bg);
  const stitch = contrast(bg, rgbOf('#CDB088')) >= 1.5 ? '#CDB088' : ink;
  rects.forEach(r => {
    if (!r || r.x + r.w < ox - g || r.x > ox + vw + g) return;
    const rad = Math.min(S.radius, r.w / 2, r.h / 2); const X = (r.x - ox) * e, Y = r.y * e, W = r.w * e, H = r.h * e;
    x.save();
    if (st === 'shadow') {
      x.shadowColor = ink === '#FFFFFF' ? 'rgba(0,0,0,.75)' : 'rgba(0,0,0,.45)';
      x.shadowBlur = Math.min(g * 0.7, 28) * e; x.shadowOffsetY = Math.min(g * 0.22, 9) * e;
      x.fillStyle = '#000'; pathRound(x, X, Y, W, H, rad * e); x.fill();
    } else {
      const out = st === 'outline'; const o = g * (out ? 0.2 : 0.28);
      const lw = out ? clamp(g * 0.12, 2, 5) : clamp(g * 0.08, 1.5, 3.5);
      x.lineWidth = lw * e; x.strokeStyle = out ? ink : stitch;
      if (!out) { x.setLineDash([lw * 3.2 * e, lw * 2.4 * e]); x.lineCap = 'butt'; }
      pathRound(x, X - o * e, Y - o * e, W + 2 * o * e, H + 2 * o * e, (rad > 0 ? rad + o : Math.min(2, o)) * e); x.stroke();
    }
    x.restore();
  });
}
function measureText(x, t, fs) {
  const f = fontOf(t.font); x.font = `${f.w} ${fs}px ${f.fam}`;
  const lines = String(t.text).split('\n'); const widths = lines.map(l => x.measureText(l).width);
  const m = x.measureText('Hg'); const asc = m.fontBoundingBoxAscent != null ? m.fontBoundingBoxAscent : fs * 0.8; const desc = m.fontBoundingBoxDescent != null ? m.fontBoundingBoxDescent : fs * 0.22;
  const lh = 1.2 * fs, px = 0.35 * fs, py = 0.2 * fs, bw = 0;
  return { lines, widths, asc, desc, lh, px, py, bw, w: Math.max(...widths, 0) + 2 * px + 2 * bw, h: lines.length * lh + 2 * py + 2 * bw };
}
// flat text centred on (cx, cy): box, outline and fill, no rotation
function drawTextAt(x, t, fs, cx, cy) {
  const m = measureText(x, t, fs); const L = cx - m.w / 2, T = cy - m.h / 2; const box = boxColorOf(t);
  if (t.style === 'box') { x.fillStyle = box; pathRound(x, L, T, m.w, m.h, 0.25 * fs); x.fill(); }
  x.font = `${fontOf(t.font).w} ${fs}px ${fontOf(t.font).fam}`;
  x.fillStyle = t.color; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const ol = t.style === 'border';
  if (ol) { x.strokeStyle = box; x.lineWidth = OUTLINE * 2 * fs; x.lineJoin = 'round'; x.miterLimit = 2; }
  m.lines.forEach((ln, i) => { const top = T + m.bw + m.py + i * m.lh; const y = top + (m.lh - (m.asc + m.desc)) / 2 + m.asc; if (ol) x.strokeText(ln, cx, y); x.fillText(ln, cx, y); });
  return m;
}
function drawText(x, t, e, ox, W, H) {
  if (t.stk) { stkDraw(x, t, e, ox, W, H); return; }
  const fs = t.size * 10 * e; const cx = (t.x * W - ox) * e, cy = t.y * H * e;
  x.save(); if (t.rot) { x.translate(cx, cy); x.rotate(t.rot * Math.PI / 180); x.translate(-cx, -cy); }
  if (hasWarp(t)) { const wp = warpText(t, fs); x.drawImage(wp.c, cx - wp.c.width / 2, cy - wp.c.height / 2); }
  else drawTextAt(x, t, fs, cx, cy);
  x.restore();
}

/* ---------- warp (Hale 2026-12-08): 15 styles, each with Bend and Horizontal / Vertical distortion (-100..100) ---------- */
const WARPS = [['none', 'None'], ['arc', 'Arc'], ['arcLower', 'Arc Lower'], ['arcUpper', 'Arc Upper'], ['arch', 'Arch'], ['bulge', 'Bulge'],
  ['shellLower', 'Shell Lower'], ['shellUpper', 'Shell Upper'], ['flag', 'Flag'], ['wave', 'Wave'], ['fish', 'Fish'], ['rise', 'Rise'],
  ['fisheye', 'Fisheye'], ['inflate', 'Inflate'], ['squeeze', 'Squeeze'], ['twist', 'Twist']];
function hasWarp(t) { const w = t && t.warp; return !!(w && w.s && w.s !== 'none' && (w.b || w.h || w.v)); }
// (u, v) in [-1, 1] (v = -1 is the top) -> point, in units where the flat text is hw wide each side and hh tall each side
function warpPoint(s, b, H, V, u, v, hw, hh) {
  let X = u * hw, Y = v * hh; const q = 1 - u * u;
  switch (s) {
    case 'arc': if (Math.abs(b) > 0.001) { const th = Math.abs(b) * Math.PI, sg = Math.sign(b), R = 2 * hw / th, ph = u * th / 2, r = R - sg * v * hh; X = r * Math.sin(ph); Y = sg * (R - r * Math.cos(ph)); } break;
    case 'arcLower': Y += b * hh * q * (v + 1) / 2; break;
    case 'arcUpper': Y -= b * hh * q * (1 - v) / 2; break;
    case 'arch': Y -= b * hh * q; X *= 1 - 0.15 * Math.abs(b) * (b > 0 ? (v + 1) / 2 : (1 - v) / 2); break;
    case 'bulge': Y *= 1 + b * q * 0.8; break;
    case 'shellLower': Y += b * hh * q * (v + 1) / 2; X *= 1 - 0.3 * b * (1 - v) / 2; break;
    case 'shellUpper': Y -= b * hh * q * (1 - v) / 2; X *= 1 - 0.3 * b * (v + 1) / 2; break;
    case 'flag': Y += b * hh * 0.7 * Math.sin(Math.PI * u); break;
    case 'wave': Y += b * hh * 0.6 * Math.sin(Math.PI * u) * (1 + 0.35 * v); X += b * hw * 0.06 * Math.sin(Math.PI * v); break;
    case 'fish': Y *= 1 + b * 0.9 * q * (1 - 0.55 * u); break;
    case 'rise': Y -= b * hh * 1.2 * Math.sin(Math.PI * u / 2) * (1 + 0.25 * v * Math.sign(u)); break;
    case 'fisheye': { const d = Math.min(1, Math.hypot(u, v) / Math.SQRT2); const k = 1 + b * 0.7 * (1 - d * d); X *= k; Y *= k; } break;
    case 'inflate': X *= 1 + b * 0.35 * (1 - v * v); Y *= 1 + b * 0.8 * q; break;
    case 'squeeze': X *= 1 - b * 0.45 * (1 - v * v); Y *= 1 + b * 0.35 * q; break;
    case 'twist': { const d = Math.min(1, Math.hypot(u, v) / Math.SQRT2); const a = b * Math.PI * 0.6 * (1 - d); const xr = u * hw, yr = v * hh; X = xr * Math.cos(a) - yr * Math.sin(a); Y = xr * Math.sin(a) + yr * Math.cos(a); } break;
  }
  // distortion: perspective taper (horizontal = one side taller, vertical = top or bottom wider)
  if (H) { const k = 1 + H * 0.75 * clamp(X / hw, -1.6, 1.6); Y *= Math.max(0.1, k); X *= 1 - Math.abs(H) * 0.12; }
  if (V) { const k = 1 + V * 0.75 * clamp(Y / hh, -1.6, 1.6); X *= Math.max(0.1, k); Y *= 1 - Math.abs(V) * 0.12; }
  return [X, Y];
}
// textured triangle: maps source triangle (s0,s1,s2) of img onto destination (d0,d1,d2)
function triDraw(x, img, s0, s1, s2, d0, d1, d2) {
  const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3; const grow = p => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * 0.7, p[1] + dy / l * 0.7]; };
  const D0 = grow(d0), D1 = grow(d1), D2 = grow(d2);
  const den = s0[0] * (s1[1] - s2[1]) + s1[0] * (s2[1] - s0[1]) + s2[0] * (s0[1] - s1[1]); if (Math.abs(den) < 1e-9) return;
  const a = (d0[0] * (s1[1] - s2[1]) + d1[0] * (s2[1] - s0[1]) + d2[0] * (s0[1] - s1[1])) / den;
  const c = (d0[0] * (s2[0] - s1[0]) + d1[0] * (s0[0] - s2[0]) + d2[0] * (s1[0] - s0[0])) / den;
  const ex = (d0[0] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[0] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[0] * (s0[0] * s1[1] - s1[0] * s0[1])) / den;
  const bb = (d0[1] * (s1[1] - s2[1]) + d1[1] * (s2[1] - s0[1]) + d2[1] * (s0[1] - s1[1])) / den;
  const dd = (d0[1] * (s2[0] - s1[0]) + d1[1] * (s0[0] - s2[0]) + d2[1] * (s1[0] - s0[0])) / den;
  const fy = (d0[1] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[1] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[1] * (s0[0] * s1[1] - s1[0] * s0[1])) / den;
  x.save(); x.beginPath(); x.moveTo(D0[0], D0[1]); x.lineTo(D1[0], D1[1]); x.lineTo(D2[0], D2[1]); x.closePath(); x.clip();
  x.transform(a, bb, c, dd, ex, fy); x.drawImage(img, 0, 0); x.restore();
}
// one mesh cell: clip to the (slightly grown) quad, map with the affine of its top-left, top-right and bottom-left corners
function quadDraw(x, img, s0, s1, s3, d0, d1, d2, d3) {
  const cx = (d0[0] + d1[0] + d2[0] + d3[0]) / 4, cy = (d0[1] + d1[1] + d2[1] + d3[1]) / 4;
  const g = p => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * 0.9, p[1] + dy / l * 0.9]; };
  const Q = [d0, d1, d2, d3].map(g);
  const sw = s1[0] - s0[0], sh = s3[1] - s0[1]; if (!sw || !sh) return;
  const a = (d1[0] - d0[0]) / sw, bb = (d1[1] - d0[1]) / sw, c = (d3[0] - d0[0]) / sh, dd = (d3[1] - d0[1]) / sh;
  x.save(); x.beginPath(); x.moveTo(Q[0][0], Q[0][1]); for (let k = 1; k < 4; k++) x.lineTo(Q[k][0], Q[k][1]); x.closePath(); x.clip();
  x.transform(a, bb, c, dd, d0[0] - a * s0[0] - c * s0[1], d0[1] - bb * s0[0] - dd * s0[1]);
  // copy only this cell's slice (plus a 2 px margin), not the whole picture: much faster on iPhone
  const mx = 2, ax = Math.max(0, Math.floor(s0[0] - mx)), ay = Math.max(0, Math.floor(s0[1] - mx)), bx = Math.min(img.width, Math.ceil(s1[0] + mx)), by = Math.min(img.height, Math.ceil(s3[1] + mx));
  if (bx > ax && by > ay) x.drawImage(img, ax, ay, bx - ax, by - ay, ax, ay, bx - ax, by - ay); x.restore();
}
// returns {c} : a canvas holding the warped text, centred on its own middle
const warpCache = new Map();
function warpText(t, fs, draft) {
  const w = t.warp; const key = [draft ? 'D' : 'F', t.text, t.font, t.color, t.style, boxColorOf(t), Math.round(fs * 4), w.s, w.b, w.h, w.v].join('|');
  if (warpCache.has(key)) return warpCache.get(key);
  const mc = document.createElement('canvas').getContext('2d'); const m = measureText(mc, t, fs);
  const pad = Math.ceil(fs * 0.1); const fw = Math.max(2, Math.ceil(m.w + pad * 2)), fh = Math.max(2, Math.ceil(m.h + pad * 2));
  const flat = document.createElement('canvas'); flat.width = fw; flat.height = fh; drawTextAt(flat.getContext('2d'), t, fs, fw / 2, fh / 2);
  const NX = draft ? 20 : 48, NY = draft ? 6 : 12, hw = fw / 2, hh = fh / 2, b = (w.b || 0) / 100, H = (w.h || 0) / 100, V = (w.v || 0) / 100;
  const P = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let j = 0; j <= NY; j++) { const row = []; for (let i = 0; i <= NX; i++) { const p = warpPoint(w.s, b, H, V, i / NX * 2 - 1, j / NY * 2 - 1, hw, hh); row.push(p); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } P.push(row); }
  const cw = Math.max(2, Math.ceil(x1 - x0 + 4)), ch = Math.max(2, Math.ceil(y1 - y0 + 4)); const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d'); const ox = -x0 + 2 + (cw - (x1 - x0 + 4)) / 2, oy = -y0 + 2 + (ch - (y1 - y0 + 4)) / 2;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const sx0 = i / NX * fw, sx1 = (i + 1) / NX * fw, sy0 = j / NY * fh, sy1 = (j + 1) / NY * fh;
    const d = (a, bq) => [P[bq][a][0] + ox, P[bq][a][1] + oy];
    quadDraw(x, flat, [sx0, sy0], [sx1, sy0], [sx0, sy1], d(i, j), d(i + 1, j), d(i + 1, j + 1), d(i, j + 1));
  }
  const out = { c }; if (warpCache.size > 40) warpCache.clear(); warpCache.set(key, out); return out;
}
function drawTile(x, it, src, r, e, ox, bare) {
  const c = coverRect(r, it.ar, it.crop); const rad = Math.min(S.radius, r.w / 2, r.h / 2) * e;
  const X = (r.x - ox) * e, Y = r.y * e, W = r.w * e, H = r.h * e;
  x.save();
  if (polOn() && !bare) { // frame (and tilt for photos) drawn with the tile
    const p = polOf(it, r); const m = p.m * e, b = p.b * e;
    if (p.ang) { const cx = X + W / 2, cy = Y + (H + b - m) / 2; x.translate(cx, cy); x.rotate(p.ang * Math.PI / 180); x.translate(-cx, -cy); }
    x.save(); x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 1.6 * m; x.shadowOffsetY = 0.35 * m;
    x.fillStyle = '#FFFFFF'; pathRound(x, X - m, Y - m, W + 2 * m, H + m + b, Math.min(rad, 3 * e)); x.fill(); x.restore();
  }
  const fx = stOn() && r.fx ? r.fx : null;
  if (fx) {
    if (fx.rot && it.kind !== 'vid' && !bare) { const cx = X + W / 2, cy = Y + H / 2; x.translate(cx, cy); x.rotate(fx.rot * Math.PI / 180); x.translate(-cx, -cy); }
    if (!bare) stFxRing(x, it, r, e, X, Y, W, H);
    if (src) { pathRound(x, X, Y, W, H, fx.rad ? fx.rad * Math.min(W, H) : rad); x.clip();
      try { stFxImage(x, it.kind === 'vid' ? '' : fx.filt, src, (c.x - ox) * e, c.y * e, c.w * e, c.h * e, X, Y, W, H); } catch (er) { hlog('drawImage ' + er); } }
    x.restore();
    if (fx.clip && !bare) { const k = Math.min(r.w, r.h); x.save(); if (fx.rot && it.kind !== 'vid') { const cx = X + W / 2, cy = Y + H / 2; x.translate(cx, cy); x.rotate(fx.rot * Math.PI / 180); x.translate(-cx, -cy); }
      stClipDraw(x, X + W / 2, Y - fx.ring * k * e, Math.max(18, k * 0.2) * e, 0); x.restore(); }
    return;
  }
  const sty = stOn() && !bare && it.kind !== 'vid' ? stStyleOf(it) : '';
  if (sty) stUnder(x, sty, X, Y, W, H, e, r);
  if (src) { if (!stClip(x, sty, X, Y, W, H)) { pathRound(x, X, Y, W, H, rad); x.clip(); }
    try { stImage(x, sty, src, (c.x - ox) * e, c.y * e, c.w * e, c.h * e, X, Y, W, H); } catch (er) { hlog('drawImage ' + er); } }
  x.restore();
  if (sty) stOver(x, sty, X, Y, W, H, e, r, it);
}
// sync draw with whatever is on screen (preview, sampling)
function drawScene(x, o) {
  const { rects, W, H } = layoutRects(); const e = o.e, ox = o.ox || 0; const vw = x.canvas.width / e;
  x.fillStyle = S.bg; x.fillRect(0, 0, x.canvas.width, x.canvas.height); drawBgImg(x, e, ox, W, H); slBgPaint(x, e, ox, W, H); drawBorders(x, rects, e, ox, vw); stBack(x, rects, e, ox, vw, W, H);
  S.items.forEach((it, i) => { const r = rects[i]; if (!isBgR(r) || r.x + r.w < ox || r.x > ox + vw) return; const s = o.src(it); if (s) drawTile(x, it, s, r, e, ox); });
  stDecoMid(x, e, ox);
  layerSeq(rects).forEach(q => { if (q.t) { if (!o.noText) drawText(x, q.t, e, ox, W, H); return; } const r = q.r; if (!r || r.x + r.w < ox || r.x > ox + vw) return; const s = o.src(q.it); if (s) drawTile(x, q.it, s, r, e, ox); });
}
// async, full quality: loads each picture at the size it needs, one at a time
async function renderOut(x, o) {
  const { rects, W, H } = layoutRects(); const e = o.e, ox = o.ox || 0; const vw = x.canvas.width / e;
  // o.split (video saves): photos go on the top layer with the texts, so polaroid photos sit over the videos
  const pol = layerOn(), m0 = (pol || stOn()) ? Math.max(...rects.filter(Boolean).map(r => Math.min(r.w, r.h) * 0.3), 0) : 0;
  const inView = r => r && r.x + r.w > ox - m0 && r.x < ox + vw + m0;
  // split (video saves): base = everything under the lowest video (videos as their frames), top = the rest
  const seq = layerSeq(rects), fl = o.split ? vidFloor(seq) : Infinity;
  const draw = async (it, r) => {
    if (o.skip && o.skip(it)) { drawTile(x, it, null, r, e, ox); return; } const c = coverRect(r, it.ar, it.crop); const need = Math.max(c.w, c.h) * e;
    let src = null; try { src = await hiSource(it, need); } catch (er) { hlog('source failed ' + er); src = previewSource(it); }
    if (src) drawTile(x, it, src, r, e, ox);
    if (src && src.tagName === 'IMG' && src !== it.media && src !== it.pv) src.src = '';
  };
  if (!o.onlyText) {
    x.fillStyle = S.bg; x.fillRect(0, 0, x.canvas.width, x.canvas.height); drawBgImg(x, e, ox, W, H); slBgPaint(x, e, ox, W, H); drawBorders(x, rects, e, ox, vw); stBack(x, rects, e, ox, vw, W, H);
    for (let i = 0; i < S.items.length; i++) { const r = rects[i]; if (isBgR(r) && inView(r)) await draw(S.items[i], r); }
    stDecoMid(x, e, ox);
    const list = seq.filter((q, n) => q.t ? (o.split ? n < fl : !o.noText) : inView(q.r) && (n <= fl || q.it.kind === 'vid'));
    for (let n = 0; n < list.length; n++) { const q = list[n]; if (q.t) drawText(x, q.t, e, ox, W, H); else await draw(q.it, q.r); if (o.prog) o.prog((n + 1) / list.length); }
  } else {
    for (let n = 0; n < seq.length; n++) { const q = seq[n]; if (o.split && n <= fl) continue; if (q.t) { drawText(x, q.t, e, ox, W, H); continue; } if (q.it.kind === 'vid' || !inView(q.r)) continue; let src = null; try { src = await hiSource(q.it, Math.max(q.r.w, q.r.h) * e * 1.5); } catch (er) { src = previewSource(q.it); } if (src) drawTile(x, q.it, src, q.r, e, ox); }
  }
}
function polTopNeeded() { const { rects } = layoutRects(); const seq = layerSeq(rects), fl = vidFloor(seq); return seq.some((q, n) => n > fl && !(q.it && q.it.kind === 'vid')); }
async function hiSource(it, need) {
  if (it.kind === 'img') {
    if (HOST && it.nid != null) return loadImage('sj/f/' + it.nid + '/' + Math.min(6000, Math.max(256, Math.ceil(need))));
    if (it.full) return loadImage(it.full);
    return it.media;
  }
  if (!HOST && it.media.readyState >= 2) return it.media;
  if (HOST && it.nid != null) { try { return await loadImage('sj/p/' + it.nid + '/' + Math.min(2160, Math.ceil(need))); } catch (e) {} }
  return previewSource(it);
}
let fontsOk = null;
function fontsReady() {
  if (!fontsOk) fontsOk = Promise.race([Promise.all(FONTS.map(f => document.fonts ? document.fonts.load(`${f.w} 40px ${f.fam}`, 'Aa') : 0)).catch(() => 0), sleep(4000)]);
  return fontsOk;
}
fontsReady().then(() => { if (S.texts.length) drawTexts(); });

/* ---------- saving ---------- */
function canvasBlob(c, type, q) { return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('picture too big for this phone')), type, q)); }
function blobB64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const s = String(r.result); res(s.slice(s.indexOf(',') + 1)); }; r.onerror = () => rej(r.error); r.readAsDataURL(blob); }); }
function chunks(s, n) { const out = []; n = n - n % 4; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out; }
async function saveBlob(blob, name, mime) {
  if (HOST) {
    const b64 = await blobB64(blob); const tok = HOST.saveBegin(name, mime); if (tok < 0) throw new Error('could not open the Gallery');
    let ok = true; for (const c of chunks(b64, 1 << 20)) { if (!HOST.saveChunk(tok, c)) { ok = false; break; } }
    if (!HOST.saveEnd(tok, ok) || !ok) throw new Error('could not write to the Gallery');
    return true;
  }
  WEBQ.push(new File([blob], name, { type: mime })); return true;
}
function limitArea(W, H) { const cap = IOS ? 16.7e6 : 40e6; if (W * H <= cap) return [W, H]; const s = Math.sqrt(cap / (W * H)); return [Math.floor(W * s), Math.floor(H * s)]; }
async function savePhoto(region, outW, name, msg) {
  const e0 = outW / region.w; let W = Math.round(region.w * e0), H = Math.round(region.h * e0); [W, H] = limitArea(W, H);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  await renderOut(x, { e: W / region.w, ox: region.ox, prog: f => wait(true, msg, f * 0.9) });
  const blob = await canvasBlob(c, 'image/jpeg', 0.93); c.width = c.height = 1;
  await saveBlob(blob, name + '.jpg', 'image/jpeg');
}
function videoLevelFit(W, H, level40) {
  W -= W % 2; H -= H % 2;
  if (!level40) return [W, H];
  let s = 1; while (Math.ceil(W * s / 16) * Math.ceil(H * s / 16) > 8160 && s > 0.2) s -= 0.01; // H.264 level 4.0 frame size
  let w = Math.floor(W * s), h = Math.floor(H * s); return [w - w % 2, h - h % 2];
}
let renderWait = null;
window.sjRenderProgress = f => { if (renderWait) wait(true, renderWait.msg, 0.1 + 0.9 * f); };
window.sjRenderDone = (ok, msg) => { if (renderWait) { const r = renderWait; renderWait = null; r.res({ ok, msg }); } };
async function nativeVideo(region, W, H, name, msg) {
  const { rects } = layoutRects(); const vq = VIDEO_Q.find(q => q.v === S.vq) || VIDEO_Q[0];
  const inRegion = (r) => r && r.x + r.w > region.ox && r.x < region.ox + region.w;
  const vids = S.items.map((it, i) => [it, rects[i]]).filter(([it, r]) => it.kind === 'vid' && it.uri && inRegion(r));
  const skipSet = new Set(vids.map(v => v[0]));
  const e = W / region.w;
  wait(true, msg, 0.02);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  await renderOut(x, { e, ox: region.ox, noText: true, split: true, skip: it => skipSet.has(it) });
  const base = await blobB64(await canvasBlob(c, 'image/jpeg', 0.95));
  chunks(base, 1 << 20).forEach((p, i) => { if (!HOST.renderPut('base', p, i === 0)) throw new Error('could not prepare the video'); });
  let over = false;
  if (S.texts.length || polTopNeeded()) {
    x.clearRect(0, 0, W, H); await renderOut(x, { e, ox: region.ox, onlyText: true, split: true });
    const ob = await blobB64(await canvasBlob(c, 'image/png'));
    chunks(ob, 1 << 20).forEach((p, i) => HOST.renderPut('over', p, i === 0)); over = true;
  }
  c.width = c.height = 1;
  const tiles = vids.map(([it, r]) => {
    const cv = coverRect(r, it.ar, it.crop); const nx = v => (v - region.ox) / region.w;
    return { uri: it.uri, sound: !!it.sound, clip: [nx(r.x), r.y / region.h, r.w / region.w, r.h / region.h], draw: [nx(cv.x), cv.y / region.h, cv.w / region.w, cv.h / region.h], rad: Math.min(S.radius, r.w / 2, r.h / 2) / region.w };
  });
  const spec = { w: W, h: H, fps: 30, bitrate: vq.rate, level40: S.vq === 1080, maxMs: 60000, over, tiles, name: name + '.mp4' };
  // let go of every editor player first, so the phone's video decoders are free for the save (8.9)
  S.items.forEach(it => { if (it.kind === 'vid' && it.media.getAttribute('src')) { try { it.media.pause(); it.media.removeAttribute('src'); it.media.load(); } catch (er) {} it.tile.classList.remove('playing'); } });
  const done = new Promise(res => { renderWait = { res, msg }; });
  if (!HOST.renderVideo(JSON.stringify(spec))) { renderWait = null; throw new Error('a video is already saving'); }
  if (HOST.canNotify) $('#waitHint').textContent = "You can leave SCRLAJ. We'll let you know when it's saved";
  const r = await done; if (!r.ok) throw new Error(r.msg || 'video failed');
}
function slideVideo(k) { // the video item that owns slide k, or null
  if (!S.tree || !S.tree.root) return null; let s0 = 0;
  for (let j = 0; j < S.tree.k.length; j++) { if (k >= s0 && k < s0 + S.tree.sl[j]) { const it = S.tree.vid[j] ? S.items[S.tree.k[j].i] : null; return it && it.kind === 'vid' ? it : null; } s0 += S.tree.sl[j]; }
  return null;
}
function isVideoSlide(k) { return !!slideVideo(k); }
async function save() {
  if (busyNow || !S.items.length) return;
  S.sel = -1; drawTexts(); if (IOS) document.body.classList.add('saving'); wait(true, 'Getting ready…', 0); soundWhy = '';
  try {
    await fontsReady();
    const { W, H } = canvasSize(); const tag = 'SCRLAJ_' + stamp();
    if (S.mode === 'slides') {
      const n = S.slides; const pq = PHOTO_Q.find(q => q.v === S.pq) || PHOTO_Q[1]; let stills = 0;
      for (let j = 0; j < n; j++) {
        const k = n - 1 - j; // last slide first, so the Gallery (newest on top) shows slide 1 first
        await untilVisible();
        const name = tag + '_' + String(k + 1).padStart(2, '0') + 'of' + String(n).padStart(2, '0');
        const msg = 'Saving slide ' + (j + 1) + ' of ' + n + '…'; const region = { ox: k * LOGICAL, w: LOGICAL, h: H };
        if (isVideoSlide(k) && HOST && HOST.renderVideo && slideVideo(k).uri) {
          const sw = S.vq; const [vw, vh] = videoLevelFit(sw, Math.round(sw * H / LOGICAL), false);
          await nativeVideo(region, vw, vh, name, msg);
        } else if (isVideoSlide(k) && wcSupported()) {
          const sw = S.vq; const [vw, vh] = videoLevelFit(sw, Math.round(sw * H / LOGICAL), true);
          try { try { await wcVideo(region, vw, vh, name, msg); } catch (er) { if (!(er && /^no-(aac|sound)/.test(er.message))) throw er; soundWhy = er.message; await wcVideo(region, vw, vh, name, msg, true); } } catch (er) { hlog('web slide video failed ' + (er && er.message)); stills++; await savePhoto(region, pq.slide, name, msg); }
        } else { if (isVideoSlide(k)) stills++; await savePhoto(region, pq.slide, name, msg); }
        if (HOST && j < n - 1) await sleep(1100); // Gallery keeps them in order
      }
      done(n + ' slides', stills);
    } else {
      const hasVid = S.items.some(it => it.kind === 'vid');
      if (hasVid && HOST && HOST.renderVideo && S.items.some(it => it.kind === 'vid' && it.uri)) {
        const vq = VIDEO_Q.find(q => q.v === S.vq) || VIDEO_Q[0]; const long = vq.long;
        const [vw, vh] = videoLevelFit(W >= H ? long : Math.round(long * W / H), W >= H ? Math.round(long * H / W) : long, S.vq === 1080);
        await nativeVideo({ ox: 0, w: W, h: H }, vw, vh, tag, 'Making your video…');
        done('Video', 0);
      } else if (hasVid && wcSupported() && await (async () => {
        const vq = VIDEO_Q.find(q => q.v === S.vq) || VIDEO_Q[0]; const long = vq.long;
        const [vw, vh] = videoLevelFit(W >= H ? long : Math.round(long * W / H), W >= H ? Math.round(long * H / W) : long, true);
        try { try { await wcVideo({ ox: 0, w: W, h: H }, vw, vh, tag, 'Making your video…'); } catch (e1) { if (!(e1 && /^no-(aac|sound)/.test(e1.message))) throw e1; soundWhy = e1.message; await wcVideo({ ox: 0, w: W, h: H }, vw, vh, tag, 'Making your video…', true); } return true; } catch (er) { hlog('web video failed, falling back ' + (er && er.message)); soundWhy = 'fast save failed (' + (er && er.message) + '), used live recording'; return false; }
      })()) {
        done('Video', 0);
      } else if (hasVid && !HOST && window.MediaRecorder && HTMLCanvasElement.prototype.captureStream) {
        await webVideo(tag); done('Video', 0);
      } else {
        const long = S.pq; const outW = W >= H ? long : Math.round(long * W / H);
        await savePhoto({ ox: 0, w: W, h: H }, outW, tag, 'Saving your collage…');
        done('Collage', hasVid ? 1 : 0);
      }
    }
  } catch (e) { hlog('save failed ' + (e && e.stack || e)); wait(false); note('Could not save: ' + (e && e.message || e), 4000); }
  finally { document.body.classList.remove('saving'); $('#waitHint').textContent = "Keep SCRLAJ open until it's saved"; wait(false); scheduleVideos(); }
}
let soundWhy = '';
function done(what, stills) {
  wait(false); buzz();
  if (soundWhy && !HOST) hlog('sound note ' + soundWhy); // Hale: no pop-up
  if (HOST) note(what + ' saved to Gallery › SCRLAJ ✓' + (stills ? ' (' + stills + ' video slide' + (stills > 1 ? 's' : '') + ' as stills)' : ''), 3200);
  else { offerWebSave(); if (stills) setTimeout(() => note('Video slides are saved as still pictures here', 3000), 2600); }
}
$('#saveBtn').onclick = askSave;

/* ---------- text sticker: one see-through PNG, cropped to the texts ---------- */
function stickerBounds(e) { // in output pixels for scale e (logical -> px)
  const { W, H } = canvasSize(); const mc = document.createElement('canvas').getContext('2d'); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  S.texts.forEach(t => {
    if (!t.stk && !String(t.text).trim()) return;
    const fs = t.size * 10 * e; let w, h;
    if (t.stk) { const z = stkSize(t); w = z.w * e * 1.06; h = z.h * e * 1.06; } else if (hasWarp(t)) { const wp = warpText(t, fs); w = wp.c.width; h = wp.c.height; } else { const m = measureText(mc, t, fs); w = m.w + fs * 0.2; h = m.h + fs * 0.2; }
    const a = (t.rot || 0) * Math.PI / 180, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a)); const bw = w * ca + h * sa, bh = w * sa + h * ca;
    const cx = t.x * W * e, cy = t.y * H * e; x0 = Math.min(x0, cx - bw / 2); x1 = Math.max(x1, cx + bw / 2); y0 = Math.min(y0, cy - bh / 2); y1 = Math.max(y1, cy + bh / 2);
  });
  return x1 > x0 ? { x: Math.floor(x0) - 8, y: Math.floor(y0) - 8, w: Math.ceil(x1 - x0) + 16, h: Math.ceil(y1 - y0) + 16 } : null;
}
async function saveSticker() {
  if (busyNow) return;
  if (!S.texts.some(t => t.stk || String(t.text).trim())) { note('Add some text or a sticker first'); openSheet('text'); return; }
  S.sel = -1; drawTexts(); closeSheet(); wait(true, 'Saving your sticker…', null);
  try {
    await fontsReady();
    const { W, H } = canvasSize(); let e = 2; let b = stickerBounds(e); // 2 px per unit: a full-width sticker is about 2000 px
    const cap = 3000; if (Math.max(b.w, b.h) > cap) { e *= cap / Math.max(b.w, b.h); b = stickerBounds(e); }
    const c = document.createElement('canvas'); c.width = b.w; c.height = b.h; const x = c.getContext('2d');
    x.translate(-b.x, -b.y); S.texts.forEach(t => { if (t.stk || String(t.text).trim()) drawText(x, t, e, 0, W, H); });
    const blob = await canvasBlob(c, 'image/png'); c.width = c.height = 1;
    await saveBlob(blob, 'SCRLAJ_sticker_' + stamp() + '.png', 'image/png');
    wait(false); done('Sticker', 0);
  } catch (er) { hlog('sticker save failed ' + (er && er.stack || er)); wait(false); note('Could not save: ' + (er && er.message || er), 4000); }
}

/* ---------- web / iPhone: collect files, then one Save to Photos share sheet ---------- */
const WEBQ = [];
function offerWebSave() {
  if (!WEBQ.length) return; const bar = $('#saveBar'); bar.classList.remove('hide');
  $('#saveText').textContent = WEBQ.length + (WEBQ.length > 1 ? ' files' : ' file') + ' ready';
}
$('#saveX').onclick = () => { WEBQ.length = 0; $('#saveBar').classList.add('hide'); };
$('#saveGo').onclick = async () => {
  const files = WEBQ.slice(); if (!files.length) return;
  let canShare = false; try { canShare = !!(navigator.canShare && navigator.canShare({ files })); } catch (e) {}
  if (canShare) { try { await navigator.share({ files }); WEBQ.length = 0; $('#saveBar').classList.add('hide'); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); await sleep(450); }
  WEBQ.length = 0; $('#saveBar').classList.add('hide'); note('Downloaded');
};
function pickMime() {
  const list = ['video/mp4;codecs="avc1.640028,mp4a.40.2"', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4;codecs="avc1.42E01F,mp4a.40.2"', 'video/mp4', 'video/webm;codecs="vp9,opus"', 'video/webm'];
  for (const m of list) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} } return '';
}
let actx = null;
async function webVideo(tag) {
  const { W: LW, H: LH } = canvasSize(); const long = S.vq > 1080 ? 1920 : 1280;
  let [W, H] = LW >= LH ? [long, Math.round(long * LH / LW)] : [Math.round(long * LW / LH), long]; W -= W % 2; H -= H % 2;
  const e = W / LW; const { rects } = layoutRects();
  const vids = S.items.filter(it => it.kind === 'vid');
  wait(true, 'Preparing video…', 0);
  // photos drawn once into a background; videos drawn every frame on top
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  await renderOut(bg.getContext('2d'), { e, ox: 0, noText: true, split: true, skip: it => it.kind === 'vid' });
  let top = null; if (polTopNeeded()) { top = document.createElement('canvas'); top.width = W; top.height = H; await renderOut(top.getContext('2d'), { e, ox: 0, onlyText: true, split: true }); }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  vids.forEach(it => { const v = it.media; if (!v.getAttribute('src')) v.src = (it.cached || it.view || it.uri); v.loop = false; });
  let dur = 0; vids.forEach(it => { const d = it.media.duration; if (isFinite(d)) dur = Math.max(dur, d); }); dur = clamp(dur || 3, 1, 60);
  const frame = () => { x.drawImage(bg, 0, 0); S.items.forEach((it, i) => { if (it.kind === 'vid' && rects[i] && it.media.readyState >= 2) drawTile(x, it, it.media, rects[i], e, 0, true); }); if (top) x.drawImage(top, 0, 0); };
  const stream = c.captureStream(30);
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)(); await actx.resume(); const dest = actx.createMediaStreamDestination();
    vids.forEach(it => { if (!it.asrc) { it.asrc = actx.createMediaElementSource(it.media); it.asrc.connect(actx.destination); } if (it.sound && !muteFor(it)) { it.media.muted = false; it.asrc.connect(dest); } else it.media.muted = true; });
    const at = dest.stream.getAudioTracks()[0]; if (at && vids.some(it => it.sound)) stream.addTrack(at); webVideo.dest = dest;
  } catch (er) { hlog('audio capture ' + er); }
  const mime = pickMime(); const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 12000000 } : undefined);
  const parts = []; rec.ondataavailable = ev => { if (ev.data && ev.data.size) parts.push(ev.data); };
  const stopped = new Promise(r => rec.onstop = r);
  for (const it of vids) { try { it.media.currentTime = 0; } catch (er) {} }
  await Promise.all(vids.map(it => it.media.play().catch(() => {})));
  frame(); rec.start(500); let t0 = performance.now();
  const onVis = () => { // live recording: pause in the background, carry on when opened again
    if (document.hidden) { if (rec.state === 'recording') { rec.pause(); onVis.at = performance.now(); vids.forEach(it => it.media.pause()); $('#waitHint').textContent = 'Paused. Open SCRLAJ to carry on'; } }
    else if (rec.state === 'paused') { t0 += performance.now() - onVis.at; Promise.all(vids.map(it => it.media.play().catch(() => {}))).then(() => { rec.resume(); $('#waitHint').textContent = "Keep SCRLAJ open until it's saved"; note('Carrying on with your save', 1800); }); }
  };
  if (IOS) document.addEventListener('visibilitychange', onVis);
  await new Promise(res => { const step = () => { if (rec.state !== 'recording') { requestAnimationFrame(step); return; } frame(); const f = (performance.now() - t0) / 1000 / dur; wait(true, 'Recording video…', f); if (f >= 1) return res(); vids.forEach(it => { if (it.media.ended) { it.media.currentTime = 0; it.media.play().catch(() => {}); } }); requestAnimationFrame(step); }; requestAnimationFrame(step); });
  document.removeEventListener('visibilitychange', onVis);
  rec.stop(); await stopped; vids.forEach(it => { it.media.loop = true; try { if (webVideo.dest) it.asrc.disconnect(webVideo.dest); } catch (er) {} });
  const type = (mime || 'video/webm').split(';')[0]; const blob = new Blob(parts, { type });
  await saveBlob(blob, tag + (type.includes('mp4') ? '.mp4' : '.webm'), type);
}

/* ---------- web / iPhone: frame-by-frame video export (WebCodecs) ----------
   Every frame is decoded and composed exactly (no live recording), so it is faster than real time,
   nothing drops, and the result is a proper H.264 MP4 with AAC sound. MediaRecorder stays as fallback. */
function wcLibs() {
  if (window.MP4Box && window.Mp4Muxer) return;
  ['libMp4box', 'libMuxer'].forEach(id => { const src = document.getElementById(id); if (!src) throw new Error('lib missing'); const s = document.createElement('script'); s.textContent = src.textContent; document.head.appendChild(s); });
  if (!window.MP4Box || !window.Mp4Muxer) throw new Error('lib load failed');
}
function wcSupported() { return !HOST && !!(window.VideoEncoder && window.VideoDecoder && window.VideoFrame && window.EncodedVideoChunk); }
async function wcBytes(it) { if (it.file && it.file.arrayBuffer) return await it.file.arrayBuffer(); const r = await fetch(videoSrc(it)); return await r.arrayBuffer(); }
function wcDemux(buf) {
  return new Promise((res, rej) => {
    const f = MP4Box.createFile(); let tr = null; const samples = [];
    f.onError = e => rej(new Error('demux ' + e));
    f.onReady = i => { tr = i.videoTracks && i.videoTracks[0]; if (!tr) return rej(new Error('no video track')); f.setExtractionOptions(tr.id, null, { nbSamples: 1e9 }); f.start(); };
    f.onSamples = (id, u, s) => { for (const x of s) samples.push(x); };
    buf.fileStart = 0; try { f.appendBuffer(buf); f.flush(); } catch (e) { return rej(e); }
    setTimeout(() => {
      if (!tr) return rej(new Error('not mp4'));
      const trak = f.getTrackById(tr.id); let desc;
      for (const e of trak.mdia.minf.stbl.stsd.entries) { const box = e.avcC || e.hvcC || e.vpcC || e.av1C; if (box) { const ds = new DataStream(undefined, 0, DataStream.BIG_ENDIAN); box.write(ds); desc = new Uint8Array(ds.buffer, 8); break; } }
      const m = tr.matrix || [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824];
      let rot = Math.round(Math.atan2(m[1], m[0]) * 180 / Math.PI); rot = ((rot % 360) + 360) % 360; rot = Math.round(rot / 90) * 90 % 360;
      res({ codec: tr.codec, w: tr.video ? tr.video.width : tr.track_width, h: tr.video ? tr.video.height : tr.track_height, desc, samples, ts: tr.timescale, rot });
    }, 0);
  });
}
// Lazy reading (Hale 2026-12-05, 12 clips on iPhone): read only the moov box up front, and each frame's bytes
// from the file when it is decoded, so a dozen long clips no longer sit in memory at once.
async function wcBoxes(file) {
  const out = []; let p = 0; const N = file.size;
  while (p + 8 <= N && out.length < 200) {
    const h = new DataView(await file.slice(p, Math.min(N, p + 16)).arrayBuffer());
    let sz = h.getUint32(0); const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
    if (sz === 1 && h.byteLength >= 16) sz = h.getUint32(8) * 4294967296 + h.getUint32(12); else if (sz === 0) sz = N - p;
    if (sz < 8) break; out.push({ type, start: p, size: sz }); p += sz;
  }
  return out;
}
async function wcDemuxLazy(file) {
  const boxes = await wcBoxes(file); const moov = boxes.find(b => b.type === 'moov'), ftyp = boxes.find(b => b.type === 'ftyp');
  if (!moov || moov.size > 150e6) throw new Error('no moov');
  const parts = []; for (const b of [ftyp, moov]) if (b) parts.push(new Uint8Array(await file.slice(b.start, b.start + b.size).arrayBuffer()));
  const all = new Uint8Array(parts.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of parts) { all.set(a, o); o += a.length; }
  const buf = all.buffer; buf.fileStart = 0;
  const f = MP4Box.createFile(); let info = null, err = null;
  f.onError = e => err = e; f.onReady = i => info = i;
  f.appendBuffer(buf); f.flush();
  if (err) throw new Error('demux ' + err);
  const tr = info && info.videoTracks && info.videoTracks[0]; if (!tr) throw new Error('no video track');
  const trak = f.getTrackById(tr.id); let desc;
  for (const e of trak.mdia.minf.stbl.stsd.entries) { const box = e.avcC || e.hvcC || e.vpcC || e.av1C; if (box) { const ds = new DataStream(undefined, 0, DataStream.BIG_ENDIAN); box.write(ds); desc = new Uint8Array(ds.buffer, 8); break; } }
  const samples = (f.getTrackSamplesInfo(tr.id) || []).map(x => ({ offset: x.offset, size: x.size, cts: x.cts, duration: x.duration, is_sync: x.is_sync, data: null }));
  if (!samples.length) throw new Error('no samples');
  const m = tr.matrix || [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824];
  let rot = Math.round(Math.atan2(m[1], m[0]) * 180 / Math.PI); rot = ((rot % 360) + 360) % 360; rot = Math.round(rot / 90) * 90 % 360;
  return { codec: tr.codec, w: tr.video ? tr.video.width : tr.track_width, h: tr.video ? tr.video.height : tr.track_height, desc, samples, ts: tr.timescale, rot, file };
}
// fills .data for samples from i on: one read for a run of nearby samples (they sit close together in the file)
async function wcFill(d, i) {
  const s = d.samples; if (!d.file || s[i].data) return;
  let j = i, lo = s[i].offset, hi = s[i].offset + s[i].size;
  while (j + 1 < s.length && j - i < 24 && !s[j + 1].data) { const n = s[j + 1]; const a = Math.min(lo, n.offset), b = Math.max(hi, n.offset + n.size); if (b - a > 6e6) break; lo = a; hi = b; j++; }
  const ab = await d.file.slice(lo, hi).arrayBuffer();
  for (let k = i; k <= j; k++) s[k].data = new Uint8Array(ab, s[k].offset - lo, s[k].size);
}
class WcClip {
  constructor(d) {
    this.d = d; this.q = []; this.cur = null; this.idx = 0; this.done = false; this.err = null; this.wake = null; this.lastUs = -1;
    const s = d.samples; this.t0 = Math.min(...s.slice(0, 30).map(x => x.cts));
    let end = 0; for (const x of s) end = Math.max(end, x.cts + x.duration); this.dur = Math.max(0.05, (end - this.t0) / d.ts);
    this.cfg = { codec: d.codec.startsWith('vp08') ? 'vp8' : d.codec, codedWidth: d.w, codedHeight: d.h }; if (d.desc) this.cfg.description = d.desc;
  }
  async open() { const sup = await VideoDecoder.isConfigSupported(this.cfg); if (!sup.supported) throw new Error('cannot decode ' + this.cfg.codec); this.mk(); }
  mk() {
    const kick = () => { if (this.wake) { const w = this.wake; this.wake = null; w(); } };
    this.dec = new VideoDecoder({ output: f => { this.q.push(f); this.q.sort((a, b) => a.timestamp - b.timestamp); kick(); }, error: e => { this.err = e; kick(); } });
    this.dec.configure(this.cfg);
  }
  drop() { this.q.forEach(f => f.close()); this.q = []; if (this.cur) { this.cur.close(); this.cur = null; } }
  restart() { try { this.dec.close(); } catch (e) {} this.drop(); this.idx = 0; this.done = false; this.mk(); }
  async pump() {
    if (this.err) throw this.err;
    const s = this.d.samples;
    if (this.idx < s.length) {
      let n = 0;
      while (this.idx < s.length && this.dec.decodeQueueSize < 3 && n < 4) { if (this.d.file && !s[this.idx].data) await wcFill(this.d, this.idx); const x = s[this.idx++]; n++;
        const lazy = !!this.d.file; queueMicrotask(() => { if (lazy) x.data = null; });
        this.dec.decode(new EncodedVideoChunk({ type: x.is_sync ? 'key' : 'delta', timestamp: Math.round((x.cts - this.t0) * 1e6 / this.d.ts), duration: Math.round(x.duration * 1e6 / this.d.ts), data: x.data })); }
      await new Promise(r => { this.wake = r; setTimeout(() => { if (this.wake === r) { this.wake = null; r(); } }, n ? 40 : 8); });
    } else { await this.dec.flush(); this.done = true; }
  }
  async frame(t) {
    const us = t * 1e6; if (us < this.lastUs - 1000) this.restart(); this.lastUs = us;
    for (let guard = 0; guard < 4000; guard++) {
      while (this.q.length && this.q[0].timestamp <= us + 500) { if (this.cur) this.cur.close(); this.cur = this.q.shift(); }
      if (this.q.length) return this.cur || this.q[0];
      if (this.done) return this.cur;
      await this.pump();
    }
    return this.cur;
  }
  close() { try { this.dec.close(); } catch (e) {} this.drop(); this.d.samples = null; }
}
// WebKit (every browser on iPhone/iPad) decodes clips already turned upright, 180-degree ones included.
const WC_WK = IOS || (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|OPR|Android/.test(navigator.userAgent));
let wcUpSeen = false;
function wcRot(fr, rot, codedAr) {
  if (!fr) return rot;
  let left = rot; if (typeof fr.rotation === 'number') left = ((rot - fr.rotation) % 360 + 360) % 360;
  if (left % 180 !== 0 && codedAr) { const fa = fr.displayWidth / fr.displayHeight; if (Math.abs(fa - 1) > 0.05 && Math.abs(codedAr - 1) > 0.05 && (fa > 1) !== (codedAr > 1)) { left = 0; wcUpSeen = true; } }
  if (left === 180 && !(typeof fr.rotation === 'number' && fr.rotation) && (wcUpSeen || WC_WK)) left = 0;
  return left;
}
function wcDrawClip(x, it, fr, cl, r, e, ox) { // like drawTile, but a decoded frame that may still need turning
  const rad = Math.min(S.radius, r.w / 2, r.h / 2) * e;
  x.save(); pathRound(x, (r.x - ox) * e, r.y * e, r.w * e, r.h * e, rad); x.clip();
  if (fr) {
    const rot = wcRot(fr, cl.rot, cl.d.w / cl.d.h), side = rot % 180 !== 0;
    const c = coverRect(r, it.ar, it.crop); const bx = (c.x - ox) * e, by = c.y * e, bw = c.w * e, bh = c.h * e;
    x.translate(bx + bw / 2, by + bh / 2); x.rotate(rot * Math.PI / 180);
    const dw = side ? bh : bw, dh = side ? bw : bh;
    try { x.drawImage(fr, -dw / 2, -dh / 2, dw, dh); } catch (er) { hlog('frame draw ' + er); }
  }
  x.restore();
}
async function wcEncoder(W, H, br) {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42E028', 'avc1.640032', 'avc1.42001f']) { // High@4.0 first: phone-safe
    const cfg = { codec, width: W, height: H, bitrate: br, framerate: 30, avc: { format: 'avc' }, latencyMode: 'quality' };
    try { const s = await VideoEncoder.isConfigSupported(cfg); if (s.supported) return cfg; } catch (e) {}
  }
  return null;
}
// iPhone camera clips are .MOV; Safari's decodeAudioData often refuses the whole file. Then take the
// audio track out with MP4Box and decode it with WebCodecs AudioDecoder instead.
function wcDemuxAudio(buf) {
  return new Promise((res, rej) => {
    const f = MP4Box.createFile(); let tr = null; const samples = [];
    f.onError = e => rej(new Error('demux ' + e));
    f.onReady = i => { tr = (i.audioTracks && i.audioTracks[0]) || (i.tracks || []).find(t => /^(mp4a|aac|alac|lpcm|sowt|twos|ac-3|ec-3|Opus)/i.test(t.codec || '')); if (!tr) return rej(new Error('no sound track (' + (i.tracks || []).map(t => t.codec).join(',') + ')')); f.setExtractionOptions(tr.id, null, { nbSamples: 1e9 }); f.start(); };
    f.onSamples = (id, u, s) => { for (const x of s) samples.push(x); };
    buf.fileStart = 0; try { f.appendBuffer(buf); f.flush(); } catch (e) { return rej(e); }
    setTimeout(() => {
      if (!tr) return rej(new Error('no sound track'));
      let desc;
      try { const en = f.getTrackById(tr.id).mdia.minf.stbl.stsd.entries[0]; const esd = en.esds && en.esds.esd;
        const dc = esd && (esd.findDescriptor ? esd.findDescriptor(4) : esd.descs[0]); const si = dc && (dc.findDescriptor ? dc.findDescriptor(5) : dc.descs[0]);
        if (si && si.data) desc = new Uint8Array(si.data); } catch (e) {}
      res({ codec: tr.codec, sr: tr.audio ? tr.audio.sample_rate : 48000, ch: tr.audio ? tr.audio.channel_count : 2, desc, samples, ts: tr.timescale });
    }, 0);
  });
}
// iPhone .MOV keeps the AAC esds inside a QuickTime 'wave' box, which MP4Box skips: codec comes back as
// bare "mp4a" with no description. Find the esds ourselves; if none, build an AAC-LC config from rate/channels.
function wcFindAsc(buf) {
  const b = new Uint8Array(buf);
  const rd = j => { let len = 0, k = 0; while (k < 4 && j < b.length) { const v = b[j++]; len = (len << 7) | (v & 127); k++; if (!(v & 128)) break; } return [len, j]; };
  for (let i = 4; i < b.length - 12; i++) {
    if (b[i] !== 0x65 || b[i + 1] !== 0x73 || b[i + 2] !== 0x64 || b[i + 3] !== 0x73 || b[i + 8] !== 3) continue; // 'esds' v0 then ES_Descriptor
    try {
      let [, j] = rd(i + 9); const fl = b[j + 2]; j += 3; if (fl & 0x80) j += 2; if (fl & 0x40) j += 1 + b[j]; if (fl & 0x20) j += 2;
      if (b[j] !== 4) continue; [, j] = rd(j + 1); const ot = b[j]; j += 13; if (ot !== 0x40 && ot !== 0x66 && ot !== 0x67 && ot !== 0x68) continue;
      if (b[j] !== 5) continue; let n; [n, j] = rd(j + 1); if (n < 2 || n > 16) continue;
      const asc = b.slice(j, j + n), aot = asc[0] >> 3; if (aot < 1 || aot > 42) continue; return asc;
    } catch (e) {}
  }
  return null;
}
function wcMakeAsc(sr, ch) {
  const R = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  let fi = R.indexOf(sr); if (fi < 0) fi = 4; ch = Math.max(1, Math.min(2, ch || 2));
  return new Uint8Array([(2 << 3) | (fi >> 1), ((fi & 1) << 7) | (ch << 3)]);
}
async function wcDecodeAudio(buf, off) {
  if (!window.AudioDecoder) throw new Error('no AudioDecoder');
  const d = await wcDemuxAudio(buf.slice(0));
  if (/^mp4a/.test(d.codec || '') || /^(aac|mp4a)$/i.test(d.codec || '')) {
    if (!d.desc || d.desc.length < 2 || d.desc.length > 16) d.desc = wcFindAsc(buf) || wcMakeAsc(d.sr, d.ch);
    const aot = d.desc[0] >> 3; if (!/^mp4a\.40\.\d+$/.test(d.codec)) d.codec = 'mp4a.40.' + (aot === 5 || aot === 29 ? 2 : aot || 2);
    hlog('sound ' + d.codec + ' asc ' + Array.from(d.desc).map(x => x.toString(16)).join(' '));
  }
  const cfg = { codec: d.codec, sampleRate: d.sr, numberOfChannels: d.ch }; if (d.desc) cfg.description = d.desc;
  const sup = await AudioDecoder.isConfigSupported(cfg).catch(() => ({ supported: false })); if (!sup.supported) throw new Error('cannot decode sound ' + d.codec);
  const parts = []; let err = null, sr = d.sr, nch = d.ch;
  const dec = new AudioDecoder({ output: a => { try { sr = a.sampleRate; nch = a.numberOfChannels; const ch = [];
      for (let c = 0; c < a.numberOfChannels; c++) { const p = new Float32Array(a.numberOfFrames); a.copyTo(p, { planeIndex: c, format: 'f32-planar' }); ch.push(p); }
      parts.push(ch); } catch (e) { err = e; } a.close(); }, error: e => err = e });
  dec.configure(cfg);
  for (const x of d.samples) { dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(x.cts * 1e6 / d.ts), duration: Math.round(x.duration * 1e6 / d.ts), data: x.data })); if (dec.decodeQueueSize > 50) await sleep(1); if (err) break; }
  await dec.flush(); dec.close(); if (err) throw err;
  const len = parts.reduce((n, p) => n + p[0].length, 0); if (!len) throw new Error('no sound decoded');
  const ab = off.createBuffer(Math.min(2, nch), len, sr);
  for (let c = 0; c < ab.numberOfChannels; c++) { const out = ab.getChannelData(c); let o = 0; for (const p of parts) { out.set(p[c] || p[0], o); o += p[0].length; } }
  return ab;
}
async function wcAudio(items, dur) {
  const want = items.filter(it => it.sound); if (!want.length) return null;
  if (!window.AudioEncoder || !window.AudioData) throw new Error('no-aac');
  const acfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000, aac: { format: 'aac' } };
  const sup = await AudioEncoder.isConfigSupported(acfg).catch(() => ({ supported: false })); if (!sup.supported) throw new Error('no-aac');
  const N = Math.ceil(48000 * dur), off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, N, 48000);
  actx = actx || new (window.AudioContext || window.webkitAudioContext)();
  let any = false;
  wcAudio.why = '';
  for (const it of want) {
    const bytes = await wcBytes(it); let ab = null;
    try { ab = await new Promise((ok, no) => { const pr = actx.decodeAudioData(bytes.slice(0), ok, no); if (pr && pr.catch) pr.catch(no); }); }
    catch (e) { hlog('decodeAudioData ' + (e && e.message)); try { ab = await wcDecodeAudio(bytes, off); } catch (e2) { hlog('AudioDecoder ' + (e2 && e2.message)); wcAudio.why = (e2 && e2.message) || 'sound unreadable'; } }
    if (!ab) continue;
    const s = off.createBufferSource(); s.buffer = ab; s.loop = true; s.loopEnd = ab.duration; s.connect(off.destination); s.start(0); any = true;
  }
  if (!any) throw new Error('no-sound: ' + (wcAudio.why || 'could not read'));
  const mix = await off.startRendering();
  const L = mix.getChannelData(0), R = mix.getChannelData(1); let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  if (pk > 0.98) { const g = 0.98 / pk; for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; } } // several clips together never clip
  return { mix, acfg };
}
function wcAsc(d) { // Safari hands back a whole esds; the muxer wants only the AudioSpecificConfig
  const DEF = new Uint8Array([0x11, 0x90]);
  try {
    if (!d) return DEF; const b = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    if (b.length >= 2 && b.length <= 5 && b[0] !== 3 && b[0] !== 0) return b;
    for (let i = 0; i < b.length - 2; i++) { if (b[i] === 5) { let j = i + 1, len = 0, k = 0; while (k < 4 && j < b.length) { const v = b[j++]; len = (len << 7) | (v & 127); k++; if (!(v & 128)) break; }
      if (len >= 2 && len <= 5 && j + len <= b.length) { const a = b.slice(j, j + len); if ((a[0] >> 3) === 2) return a; } } }
  } catch (e) {}
  return DEF;
}
function wcAacChunk(ch) {
  const a = new Uint8Array(ch.byteLength); ch.copyTo(a);
  if (a.length > 7 && a[0] === 0xFF && (a[1] & 0xF0) === 0xF0) { const h = (a[1] & 1) ? 7 : 9; return new EncodedAudioChunk({ type: 'key', timestamp: ch.timestamp, duration: ch.duration, data: a.slice(h) }); }
  return ch;
}
// region = the part of the canvas to save (whole collage, or one slide). Throws on anything it can't do, caller falls back.
// Saving pauses while SCRLAJ is in the background and carries on when it is opened again (Hale).
function untilVisible() {
  if (!IOS || !document.hidden) return Promise.resolve(false); // iPhone only (Hale)
  $('#waitHint').textContent = 'Paused. Open SCRLAJ to carry on';
  return new Promise(res => { const on = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', on); $('#waitHint').textContent = "Keep SCRLAJ open until it's saved"; note('Carrying on with your save', 1800); res(true); }; document.addEventListener('visibilitychange', on); });
}
async function wcVideo(region, W, H, name, msg, mute) {
  wcLibs();
  const vq = VIDEO_Q.find(q => q.v === S.vq) || VIDEO_Q[0]; const fps = 30;
  const { rects } = layoutRects(); const e = W / region.w, ox = region.ox;
  const inRegion = r => r && r.x + r.w > ox && r.x < ox + region.w;
  const vids = S.items.map((it, i) => [it, rects[i]]).filter(([it, r]) => it.kind === 'vid' && inRegion(r)).sort((a, b) => b[1].w * b[1].h - a[1].w * a[1].h);
  const BYTES = (IOS ? 450 : 1200) * 1024 * 1024, MAXMOVE = IOS ? 12 : 24;
  const clips = new Map(); let bytes = 0;
  wait(true, msg, 0.02);
  try {
    for (const [it] of vids) {
      if (clips.size >= MAXMOVE || bytes > BYTES) break;
      let d = null;
      if (it.file && it.file.slice) { try { d = await wcDemuxLazy(it.file); } catch (er) { hlog('lazy demux ' + (er && er.message) + ', reading whole clip'); } }
      if (!d) { const buf = await wcBytes(it); bytes += buf.byteLength; d = await wcDemux(buf); } const c = new WcClip(d); await c.open(); c.rot = d.rot; clips.set(it, c);
    }
    if (!clips.size) throw new Error('no clip could be read');
    let dur = 0; clips.forEach(c => dur = Math.max(dur, c.dur)); dur = clamp(dur, 1, 60);
    const frames = Math.round(dur * fps);
    const ecfg = await wcEncoder(W, H, vq.rate); if (!ecfg) throw new Error('no encoder');
    const audio = mute ? null : await wcAudio([...clips.keys()], dur); // throws no-aac when sound is wanted but can't be made
    // photos (and videos it couldn't open, as their cover) drawn once; texts drawn once on a clear layer
    const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
    await renderOut(bg.getContext('2d'), { e, ox, noText: true, split: true, skip: it => clips.has(it), prog: f => wait(true, msg, 0.02 + 0.06 * f) });
    let over = null;
    if (S.texts.length || polTopNeeded()) { over = document.createElement('canvas'); over.width = W; over.height = H; await renderOut(over.getContext('2d'), { e, ox, onlyText: true, split: true }); }
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: fps }, audio: audio ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 } : undefined, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    let encErr = null, enc = null;
    const mkEnc = () => { encErr = null; enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: er => encErr = er }); enc.configure(ecfg); };
    mkEnc(); hlog('web render ' + W + 'x' + H + ' ' + ecfg.codec + ' ' + frames + ' frames, ' + clips.size + ' clips');
    const list = vids.filter(([it]) => clips.has(it));
    try {
      let forceKey = false, tries = 0, lastF = -1;
      const recover = () => { // the phone may have taken the encoder/decoders away while in the background
        if (encErr || !enc || enc.state === 'closed') { try { enc.close(); } catch (er) {} mkEnc(); forceKey = true; }
        clips.forEach(cl => { if (cl.err || !cl.dec || cl.dec.state === 'closed') { cl.err = null; cl.restart(); } });
      };
      for (let f = 0; f < frames; f++) {
        if (IOS && document.hidden) { try { await enc.flush(); } catch (er) {} await untilVisible(); recover(); }
        try {
          if (encErr) throw encErr;
          const t = f / fps;
          x.drawImage(bg, 0, 0);
          for (const [it, r] of list) { const cl = clips.get(it); const fr = await cl.frame(t % cl.dur); wcDrawClip(x, it, fr, cl, r, e, ox); }
          if (over) x.drawImage(over, 0, 0);
          const vf = new VideoFrame(c, { timestamp: Math.round(f * 1e6 / fps), duration: Math.round(1e6 / fps) });
          enc.encode(vf, { keyFrame: forceKey || f % (fps * 2) === 0 }); vf.close(); forceKey = false;
          while (enc.encodeQueueSize > 3) await sleep(4);
        } catch (er) { // retry this frame once after a trip to the background, else give up
          if (lastF !== f) { lastF = f; tries = 0; }
          if (++tries > 2) throw er;
          hlog('frame ' + f + ' failed, recovering: ' + (er && er.message)); await untilVisible(); recover(); f--; continue;
        }
        if (f % 3 === 0) wait(true, msg.replace('…', '') + ' ' + Math.round(f / frames * 100) + '%', 0.1 + 0.85 * f / frames);
      }
      await untilVisible(); await enc.flush(); if (encErr) throw encErr;
      if (audio) {
        await untilVisible();
        wait(true, 'Adding sound…', 0.96);
        let aerr = null;
        const aenc = new AudioEncoder({ output: (ch, meta) => muxer.addAudioChunk(wcAacChunk(ch), { decoderConfig: { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, description: wcAsc(meta && meta.decoderConfig && meta.decoderConfig.description) } }), error: er => aerr = er });
        aenc.configure(audio.acfg);
        const L = audio.mix.getChannelData(0), R = audio.mix.getChannelData(1), N = L.length, CH = 4800;
        for (let o = 0; o < N; o += CH) { const n = Math.min(CH, N - o); const pl = new Float32Array(n * 2); pl.set(L.subarray(o, o + n), 0); pl.set(R.subarray(o, o + n), n);
          const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(o * 1e6 / 48000), data: pl }); aenc.encode(ad); ad.close();
          if (aerr) throw aerr; while (aenc.encodeQueueSize > 8) await sleep(2); }
        await aenc.flush(); aenc.close();
      }
      muxer.finalize();
    } finally { try { enc.close(); } catch (er) {} c.width = c.height = bg.width = bg.height = 1; if (over) over.width = over.height = 1; }
    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    hlog('web render done ' + (blob.size / 1e6).toFixed(1) + ' MB');
    await saveBlob(blob, name + '.mp4', 'video/mp4');
  } finally { clips.forEach(cl => cl.close()); }
}

/* ---------- swipe preview ---------- */
function openCarousel() {
  if (S.mode !== 'slides' || !S.items.length) return;
  const T = $('#cTrack'), D = $('#cDots'); T.innerHTML = ''; D.innerHTML = '';
  const { H } = canvasSize(); const sw = 720, e = sw / LOGICAL;
  for (let k = 0; k < S.slides; k++) {
    const c = document.createElement('canvas'); c.width = sw; c.height = Math.round(H * e);
    try { drawScene(c.getContext('2d'), { e, ox: k * LOGICAL, src: it => previewSource(it) }); } catch (er) { hlog('carousel ' + er); }
    const fig = mk('figure', isVideoSlide(k) ? 'v' : ''); const im = mk('img'); try { im.src = c.toDataURL('image/jpeg', 0.86); } catch (er) {} fig.appendChild(im); T.appendChild(fig);
    D.appendChild(mk('i', k === 0 ? 'on' : ''));
  }
  $('#cTitle').textContent = '1 / ' + S.slides; $('#carousel').classList.add('show'); T.scrollLeft = 0;
}
$('#cTrack').addEventListener('scroll', () => { const T = $('#cTrack'); const k = Math.round(T.scrollLeft / Math.max(1, T.clientWidth)); $$('#cDots i').forEach((d, i) => d.classList.toggle('on', i === k)); $('#cTitle').textContent = (k + 1) + ' / ' + S.slides; });
$('#cClose').onclick = () => $('#carousel').classList.remove('show');

/* ---------- Android back button ---------- */
window.sjBack = () => {
  if (busyNow) return true;
  if ($('#carousel').classList.contains('show')) { $('#carousel').classList.remove('show'); return true; }
  if ($('#albumSheet').classList.contains('open')) { closeAlbums(); return true; }
  if (!$('#saveBar').classList.contains('hide')) { $('#saveBar').classList.add('hide'); return true; }
  if (sheetName) { closeSheet(); return true; }
  if (S.view.z > 1.01) { S.view = { z: 1, x: 0, y: 0 }; applyView(); return true; }
  if (onEdit) { goPick(); return true; }
  if ($('#intro').classList.contains('gone')) { showIntro(true); return true; }
  return false;
};

/* ---------- boot ---------- */
setMode('collage'); showIntro(true); refreshPickBar();
window.SCRLAJ_APP = { S, buildTree, drawBoard, drawTexts, liveTexts, layoutRects, save, addText, renderOut: (...a) => renderOut(...a), stApply: (...a) => stApply(...a), openSheet, goEdit, isVideoSlide, slidePlan, version: '7.0' };
