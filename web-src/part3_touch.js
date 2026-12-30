/* ---------- touch on the board: pan/zoom inside tiles, swap, dividers, text, stage zoom ---------- */
const P = new Map(); // pointerId -> {x,y}
let G = null;         // current gesture
function toLogical(cx, cy) { const r = board.getBoundingClientRect(); const { W, H } = canvasSize(); return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H }; }
function lscale() { const r = board.getBoundingClientRect(); const { W } = canvasSize(); return W / r.width; } // logical units per screen px
function itemAt(cx, cy) {
  const p = toLogical(cx, cy); const rects = drawBoard.last || [];
  if (stOn()) { for (let i = S.items.length - 1; i >= 0; i--) { const r = rects[i]; if (r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return i; } return -1; }
  for (let i = 0; i < S.items.length; i++) { const r = rects[i]; if (r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return i; }
  return -1;
}
function dividerAt(cx, cy) {
  const p = toLogical(cx, cy); const tol = 14 * lscale(); const { divs } = layoutRects(); let best = null, bd = 1e9;
  divs.forEach(d => {
    const inSpan = d.horiz ? (p.y >= d.y && p.y <= d.y + d.h) : (p.x >= d.x && p.x <= d.x + d.w);
    const dist = Math.abs((d.horiz ? p.x : p.y) - d.pos);
    if (inSpan && dist < tol && dist < bd) { bd = dist; best = d; }
  });
  return best;
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
function showDivLine(d) {
  const L = $('#divLine'); if (!d) { L.style.display = 'none'; return; }
  L.style.display = 'block';
  if (d.horiz) { L.style.left = (d.pos * K - 3) + 'px'; L.style.top = d.y * K + 'px'; L.style.width = '6px'; L.style.height = d.h * K + 'px'; }
  else { L.style.top = (d.pos * K - 3) + 'px'; L.style.left = d.x * K + 'px'; L.style.height = '6px'; L.style.width = d.w * K + 'px'; }
}
function endSwapLook() { }

function stageDown(e) {
  if (!onEdit || busyNow) return;
  if (e.target.closest('.snd') || e.target.closest('#unzoom')) return;
  P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch (er) {}
  const pts = Array.from(P.values());
  if (pts.length === 2) { startTwo(pts, e); return; }
  if (pts.length > 2) return;
  const tx = e.target.closest('.tx');
  if (e.target.dataset && e.target.dataset.grab != null) {
    const i = +e.target.dataset.grab; S.sel = i; const t = S.texts[i]; const { W, H } = canvasSize();
    const c = { x: t.x * W, y: t.y * H }; const p = toLogical(e.clientX, e.clientY);
    G = { type: 'tsize', i, c, d0: Math.max(1, dist(c, p)), s0: t.size, a0: Math.atan2(p.y - c.y, p.x - c.x), r0: t.rot || 0 }; return;
  }
  if (e.target.dataset && e.target.dataset.h && stFreeItem(+e.target.dataset.hi)) { G = { type: 'fres', i: +e.target.dataset.hi, h: e.target.dataset.h, last: toLogical(e.clientX, e.clientY) }; buzz(); return; }
  if (tx) {
    const i = +tx.dataset.ti; const was = S.sel === i; S.sel = i; if (itemSel >= 0) { itemSel = -1; drawBoard(); } drawTexts();
    G = { type: 'tmove', i, last: toLogical(e.clientX, e.clientY), start: { x: e.clientX, y: e.clientY }, moved: false, was }; return;
  }
  if (!board.contains(e.target)) { G = S.view.z > 1.01 ? { type: 'vpan', last: { x: e.clientX, y: e.clientY } } : { type: 'none' }; if (S.sel >= 0) { S.sel = -1; drawTexts(); syncTextSheet(); } return; }
  const d = dividerAt(e.clientX, e.clientY);
  if (d) { G = { type: 'div', d, last: toLogical(e.clientX, e.clientY) }; showDivLine(d); buzz(); return; }
  const sc = stCorner(e.clientX, e.clientY);
  if (sc >= 0) { const r = S.free.rects[sc]; G = { type: 'presize', i: sc, ar: r.w / r.h }; buzz(); return; }
  const i = itemAt(e.clientX, e.clientY);
  if (i < 0 && (stTileDom.sel != null || itemSel >= 0)) { stTileDom.sel = null; itemSel = -1; drawBoard(); if (sheetName === 'move') buildSheet(); }
  if (i < 0) { G = S.view.z > 1.01 ? { type: 'vpan', last: { x: e.clientX, y: e.clientY } } : { type: 'none' }; return; }
  G = { type: 'tile', i, start: { x: e.clientX, y: e.clientY }, last: toLogical(e.clientX, e.clientY), moved: false };
  if (stFreeItem(i) && stTileDom.sel !== i) { stTileDom.sel = i; drawBoard(); }
}
function startTwo(pts, e) {
  if (G && G.timer) clearTimeout(G.timer);
  endSwapLook(); showDivLine(null);
  const a = pts[0], b = pts[1];
  if (G && (G.type === 'tmove' || G.type === 'tsize')) { const t = S.texts[G.i]; G = { type: 'tpinch', i: G.i, d0: Math.max(10, dist(a, b)), s0: t.size, a0: Math.atan2(b.y - a.y, b.x - a.x), r0: t.rot || 0 }; return; }
  const ia = itemAt(a.x, a.y), ib = itemAt(b.x, b.y);
  const fs = G && (G.type === 'tile' || G.type === 'fres') && stFreeItem(G.i) ? G.i : (stTileDom.sel != null && (ia === stTileDom.sel || ib === stTileDom.sel) && stFreeItem(stTileDom.sel) ? stTileDom.sel : -1);
  if (fs >= 0) { const r = S.free.rects[fs]; stPinch.g = { x: r.x, y: r.y, w: r.w, h: r.h, rot: r.fx ? r.fx.rot || 0 : 0 }; stTileDom.sel = fs;
    G = { type: 'fpinch', i: fs, d0: Math.max(10, dist(a, b)), a0: Math.atan2(b.y - a.y, b.x - a.x) }; return; }
  if (ia >= 0 && ia === ib) { const it = S.items[ia]; G = { type: 'zoom', i: ia, d0: Math.max(10, dist(a, b)), z0: it.crop.z, m: mid(a, b) }; return; }
  const r = board.getBoundingClientRect(); const v = S.view; const m = mid(a, b);
  const C0 = { x: r.left + r.width / 2 - v.x, y: r.top + r.height / 2 - v.y };
  G = { type: 'vzoom', d0: Math.max(10, dist(a, b)), z0: v.z, q: { x: (m.x - C0.x - v.x) / v.z, y: (m.y - C0.y - v.y) / v.z }, C0 };
}
function stageMove(e) {
  if (!P.has(e.pointerId) || !G) return;
  P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const pts = Array.from(P.values());
  if (G.type === 'zoom' && pts.length >= 2) {
    const it = S.items[G.i]; it.crop.z = clamp(G.z0 * dist(pts[0], pts[1]) / G.d0, 1, 6); drawBoard(); return;
  }
  if (G.type === 'fpinch' && pts.length >= 2) { const a = pts[0], b = pts[1]; stPinch(G.i, dist(a, b) / G.d0, (Math.atan2(b.y - a.y, b.x - a.x) - G.a0) * 180 / Math.PI); drawBoard(); return; }
  if (G.type === 'tpinch' && pts.length >= 2) { const t = S.texts[G.i]; t.size = t.stk ? stkClamp(t, G.s0 * dist(pts[0], pts[1]) / G.d0) : clamp(G.s0 * dist(pts[0], pts[1]) / G.d0, 2, 45); if (t.stk) { let r = G.r0 + (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) - G.a0) * 180 / Math.PI; r = ((r % 360) + 360) % 360; for (const q of [0, 90, 180, 270, 360]) if (Math.abs(r - q) <= 3) r = q % 360; t.rot = Math.round(r); } liveTexts(true); return; }
  if (G.type === 'vzoom' && pts.length >= 2) {
    const v = S.view; const m = mid(pts[0], pts[1]); v.z = clamp(G.z0 * dist(pts[0], pts[1]) / G.d0, 1, 8);
    if (v.z <= 1.01) { v.z = 1; v.x = 0; v.y = 0; } else { v.x = m.x - G.C0.x - v.z * G.q.x; v.y = m.y - G.C0.y - v.z * G.q.y; }
    applyView(); return;
  }
  if (pts.length !== 1) return;
  if (G.type === 'vpan') { const v = S.view; v.x += e.clientX - G.last.x; v.y += e.clientY - G.last.y; G.last = { x: e.clientX, y: e.clientY }; applyView(); return; }
  const p = toLogical(e.clientX, e.clientY);
  if (G.type === 'div') {
    const d = G.d; const delta = (d.horiz ? p.x - G.last.x : p.y - G.last.y) / d.avail; G.last = p;
    const f = d.node.f; const a = f[d.j] + delta, b = f[d.j + 1] - delta;
    if (a > 0.06 && b > 0.06) { f[d.j] = a; f[d.j + 1] = b; drawBoard(); const nd = layoutRects().divs.find(x => x.node === d.node && x.j === d.j); if (nd) { G.d = nd; showDivLine(nd); } }
    return;
  }
  if (G.type === 'tmove') {
    const t = S.texts[G.i]; const { W, H } = canvasSize();
    t.x = clamp(t.x + (p.x - G.last.x) / W, 0, 1); t.y = clamp(t.y + (p.y - G.last.y) / H, 0, 1); G.last = p;
    if (Math.hypot(e.clientX - G.start.x, e.clientY - G.start.y) > 6) G.moved = true; liveTexts(false); return;
  }
  if (G.type === 'tsize') { const t = S.texts[G.i]; if (t.stk) { t.size = stkClamp(t, G.s0 * dist(G.c, p) / G.d0); let r = G.r0 + (Math.atan2(p.y - G.c.y, p.x - G.c.x) - G.a0) * 180 / Math.PI; r = ((r % 360) + 360) % 360; for (const q of [0, 90, 180, 270, 360]) if (Math.abs(r - q) <= 3) r = q % 360; t.rot = Math.round(r); } else t.size = clamp(G.s0 * dist(G.c, p) / G.d0, 2, 45); liveTexts(true); return; }
  if (G.type === 'presize') { stResize(G.i, p, G.ar); drawBoard(); return; }
  if (G.type === 'fres') { stDragHandle(G, p.x - G.last.x, p.y - G.last.y); G.last = p; drawBoard(); return; }
  if (G.type === 'tile') {
    if (!G.moved && Math.hypot(e.clientX - G.start.x, e.clientY - G.start.y) > 7) { G.moved = true; clearTimeout(G.timer); }
    if (!G.moved) return;
    if (stFreeItem(G.i)) { stDragMove(G, p.x - G.last.x, p.y - G.last.y); G.last = p; drawBoard(); return; }
    const it = S.items[G.i]; const r = (drawBoard.last || [])[G.i]; if (!r) return;
    const c = coverRect(r, it.ar, it.crop); const dx = p.x - G.last.x, dy = p.y - G.last.y; G.last = p;
    if (c.ox > 0.5) it.crop.x = clamp(it.crop.x - 2 * dx / c.ox, -1, 1);
    if (c.oy > 0.5) it.crop.y = clamp(it.crop.y - 2 * dy / c.oy, -1, 1);
    drawBoard(); return;
  }
  if (G.type === 'swap') {
    const j = itemAt(e.clientX, e.clientY); const ok = j >= 0 && j !== G.i && canSwap(G.i, j);
    board.querySelectorAll('.target').forEach(t => t.classList.remove('target'));
    G.target = ok ? j : -1; if (ok) S.items[j].tile.classList.add('target');
  }
}
function canSwap(i, j) { return i !== j; }
function stageUp(e) {
  if (!P.has(e.pointerId)) return;
  P.delete(e.pointerId);
  if (!G) return;
  if (G.timer) clearTimeout(G.timer);
  if (P.size > 0) { if (G.type === 'zoom' || G.type === 'vzoom' || G.type === 'tpinch' || G.type === 'fpinch') G = { type: 'none' }; return; }
  const g = G; G = null; showDivLine(null); if (g.type === 'fres' || g.type === 'tile') stGuides(null);
  if (g.type === 'swap') {
    endSwapLook();
    if (g.target >= 0) { swapItems(g.i, g.target); buzz(); }
    else if (S.mode === 'slides' && itemAt(e.clientX, e.clientY) >= 0 && itemAt(e.clientX, e.clientY) !== g.i) note(S.items[g.i].kind === 'vid' ? 'Videos swap only with videos' : 'Photos swap only with photos');
  }
  if (g.type === 'tmove' || g.type === 'tsize' || g.type === 'tpinch') {
    const t = S.texts[g.i]; if (t) refreshAuto(t);
    if (g.type === 'tmove' && !g.moved && (S.texts[g.i] && S.texts[g.i].stk ? sheetName !== 'stickers' : g.was && sheetName !== 'move')) openSheet(S.texts[g.i] && S.texts[g.i].stk ? 'stickers' : 'text');
    else syncTextSheet();
  }
  if ((g.type === 'tsize' || g.type === 'tpinch') && S.texts[g.i] && S.texts[g.i].stk && sheetName === 'stickers') buildSheet();
  if (g.type === 'tile' && !g.moved && sheetName === 'swap') swapTap(g.i);
  else if (g.type === 'tile' && !g.moved) { // tap a photo: select it for Delete / Move (Hale 2026-12-31)
    const had = S.sel >= 0; S.sel = -1; if (had) drawTexts(); itemSel = -2; setItemSel(g.i); syncTextSheet(); }
  if (g.type === 'div' || g.type === 'tile' || g.type === 'zoom' || g.type === 'presize' || g.type === 'fres' || g.type === 'fpinch') invalidateSample();
}
// Swap tool (Hale 2026-12-04): tap one tile, then tap the target. The frames stay exactly as they are;
// only the media inside them change places (no re-layout). Hold-and-drag swap removed.
let swapPick = -1;
function swapLook() {
  board.classList.toggle('swapping', sheetName === 'swap');
  S.items.forEach((it, i) => it.tile.classList.toggle('lift', sheetName === 'swap' && i === swapPick));
}
function swapEnd() { swapPick = -1; board.classList.remove('swapping'); board.querySelectorAll('.lift,.target').forEach(t => t.classList.remove('lift', 'target')); }
function swapTap(i) {
  if (swapPick < 0 || swapPick === i) { swapPick = swapPick === i ? -1 : i; if (swapPick >= 0) buzz(); swapLook(); syncSwapSheet(); return; }
  if (!canSwap(swapPick, i)) { note(S.items[swapPick].kind === 'vid' ? 'Videos swap only with videos' : 'Photos swap only with photos'); return; }
  swapItems(swapPick, i); buzz(); swapPick = -1; swapLook(); syncSwapSheet();
}
function swapItems(i, j) { itemSel = -1;
  const a = S.items[i]; S.items[i] = S.items[j]; S.items[j] = a;
  // slides: a photo<->video swap re-plans the slides (a video always fills one slide); otherwise frames stay
  if (S.mode === 'slides' && a.kind !== S.items[i].kind) buildTree();
  a.crop = { z: 1, x: 0, y: 0 }; S.items[i].crop = { z: 1, x: 0, y: 0 };
  drawBoard.anim = true; drawBoard(); drawBoard.anim = false; refreshCells(); invalidateSample();
}
const stage = $('#stage');
stage.addEventListener('pointerdown', stageDown);
stage.addEventListener('pointermove', stageMove);
stage.addEventListener('pointerup', stageUp);
stage.addEventListener('pointercancel', stageUp);
$('#unzoom').addEventListener('click', () => { S.view = { z: 1, x: 0, y: 0 }; applyView(); });
