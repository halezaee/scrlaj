'use strict';
/* SCRLAJ by Hale Irwin. One file app: web, iPhone (Add to Home Screen) and the Android WebView host.
   Android host bridge: window.SCRLAJ (see NOTES.md). */
const HOST = (typeof window.SCRLAJ === 'object' && window.SCRLAJ) ? window.SCRLAJ : null;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
function mk(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function hlog(m) { try { if (HOST && HOST.log) HOST.log(String(m)); } catch (e) {} }
function buzz() { try { if (HOST && HOST.tap) HOST.tap(); } catch (e) {} }

const LOGICAL = 1000;              // short side of the canvas (or one slide's width) in logical units
const MAX_ITEMS = 300;
const RATIOS = [['9:16', 9, 16, 'Story · Reels\nTikTok'], ['4:5', 4, 5, 'Instagram\nportrait'], ['3:4', 3, 4, 'Phone\nphoto'], ['1:1', 1, 1, 'Square\npost'],
  ['16:9', 16, 9, 'YouTube\nwide'], ['4:3', 4, 3, 'Photo\nlandscape'], ['2:3', 2, 3, '4R print\nportrait'], ['3:2', 3, 2, '4R print\nlandscape']];
const SHAPES = [['4:5', 4, 5, 'Portrait'], ['1:1', 1, 1, 'Square'], ['3:4', 3, 4, 'Tall grid']];
const LAYOUTS = [['random', 'Random', 'mixed sizes'], ['even', 'Even', 'same size'], ['straight', 'Straight', 'neat rows']];
const BGS = ['#FFFFFF', '#000000', '#F3EEE1', '#E6E6E6', '#2F4A3A', '#C5D4BC', '#1D2B3A', '#F2C14E', '#E76F51', '#F4A6B7', '#8AB6D6', '#8B5E3C'];
const PALETTE = ['#FFFFFF', '#000000', '#F3EEE1', '#2B2B2B', // deeper, richer colours (Hale 2026-12-30)
  '#C1121F', '#8B0000', '#6A0F2B', '#D0006F', '#9D0191', '#4B0082', '#1D3FBF', '#0B1F4D', '#0047AB', '#006D6F', '#00704A', '#1B4332',
  '#556B2F', '#5E8C00', '#D4A000', '#FFB020', '#CC5500', '#A0410D', '#4E2A10', '#7A4E2D'];
const FONTS = [
  { id: 'classic', name: 'Classic', fam: 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif', w: 800 },
  { id: 'elegant', name: 'Elegant', fam: 'SjElegant,Georgia,serif', w: 400 },
  { id: 'script', name: 'Script', fam: 'SjScript,cursive', w: 400 },
  { id: 'poster', name: 'Poster', fam: 'SjPoster,Impact,sans-serif', w: 400 },
  { id: 'hand', name: 'Handwritten', fam: 'SjHand,cursive', w: 400 },
  { id: 'type', name: 'Typewriter', fam: 'SjType,monospace', w: 400 },
  { id: 'round', name: 'Rounded', fam: 'SjRound,system-ui,sans-serif', w: 400 },
  { id: 'marker', name: 'Marker', fam: 'SjMarker,cursive', w: 400 },
  { id: 'retro', name: 'Retro', fam: 'SjRetro,Georgia,serif', w: 400 },
  // added 2026-12-29 (all SIL OFL): Bungee, Knewave, Gloria Hallelujah, Reenie Beanie, Unbounded, Doto, Bowlby One, Mrs Saint Delafield, Sacramento
  { id: 'block', name: 'Block', fam: 'SjBlock,Impact,sans-serif', w: 400 },
  { id: 'brush', name: 'Brush', fam: 'SjBrush,cursive', w: 400 },
  { id: 'doodle', name: 'Doodle', fam: 'SjDoodle,cursive', w: 400 },
  { id: 'scribble', name: 'Scribble', fam: 'SjScribble,cursive', w: 400 },
  { id: 'wide', name: 'Wide', fam: 'SjWide,sans-serif', w: 400 },
  { id: 'dots', name: 'Dotted', fam: 'SjDots,monospace', w: 400 },
  { id: 'punch', name: 'Punch', fam: 'SjPunch,Impact,sans-serif', w: 400 },
  { id: 'sign', name: 'Signature', fam: 'SjSign,cursive', w: 400 },
  { id: 'auto', name: 'Autograph', fam: 'SjAuto,cursive', w: 400 }];
const STYLES = [['plain', 'Just text'], ['box', 'Text box'], ['border', 'Text border']];
const PHOTO_Q = [{ v: 2000, name: '2K', sub: 'Fast', slide: 1080 }, { v: 4000, name: '4K', sub: 'Sharp', slide: 1440 }, { v: 6000, name: '6K', sub: 'Print', slide: 2160 }];
const VIDEO_Q = [{ v: 1080, name: '1080p', sub: 'Phone-safe', long: 1920, rate: 12000000 }]; // Hale: phone-safe only (H.264 High@4.0)
const ICON = {
  on: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 010 7"/></svg>',
  off: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6"/></svg>',
  play: '<svg width="10" height="10" viewBox="0 0 10 10"><path d="M3.3 2.2l4.4 2.8-4.4 2.8z" fill="#fff"/></svg>'
};
function soundIcon(on, dark) { const s = on ? ICON.on : ICON.off; return dark ? s.replace('#fff', 'currentColor') : s; }

const S = {
  mode: 'collage', items: [], layout: 'random', seed: 1, ratio: '1:1', gap: 0, radius: 0, bstyle: 'solid', sstyle: 'none', free: null, bg: '#FFFFFF', bgBlur: 0,
  slides: 3, shape: '4:5', tree: null, texts: [], sel: -1, pq: 4000, vq: 1080, view: { z: 1, x: 0, y: 0 }
};
let uidSeq = 1, onEdit = false, busyNow = false;
const board = $('#board');

/* ---------- small ui helpers ---------- */
function note(m, ms) { const t = $('#note'); t.textContent = m; t.classList.add('show'); clearTimeout(note.h); note.h = setTimeout(() => t.classList.remove('show'), ms || 2400); }
function wait(on, msg, frac) {
  const was = busyNow; $('#wait').classList.toggle('show', !!on); busyNow = !!on;
  if (was && !on && typeof scheduleVideos === 'function') setTimeout(() => { if (!busyNow) scheduleVideos(); }, 200);
  if (msg != null) $('#waitText').textContent = msg;
  $('#waitBar').style.display = frac == null ? 'none' : 'block';
  if (frac != null) $('#waitBar i').style.width = Math.round(clamp(frac, 0, 1) * 100) + '%';
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { const d = im.decode ? im.decode() : Promise.resolve(); d.then(() => res(im), () => res(im)); };
    im.onerror = () => rej(new Error('image failed: ' + String(src).slice(0, 60)));
    im.src = src;
  });
}
function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function fmtLen(ms) { const s = Math.round((ms || 0) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/* ---------- canvas geometry ---------- */
function ratioOf(name, list) { const r = list.find(x => x[0] === name) || list[0]; return r[1] / r[2]; }
function canvasSize() {
  if (S.mode === 'sticker') return { W: LOGICAL, H: LOGICAL, SW: 0 };
  if (S.mode === 'slides') { const a = ratioOf(S.shape, SHAPES); return { W: LOGICAL * S.slides, H: LOGICAL / a, SW: LOGICAL }; }
  const a = ratioOf(S.ratio, RATIOS);
  return a >= 1 ? { W: LOGICAL * a, H: LOGICAL, SW: 0 } : { W: LOGICAL, H: LOGICAL / a, SW: 0 };
}
// where the media sits inside its tile: cover-fit, then zoom z and pan x/y in [-1,1]
function coverRect(r, ar, crop) {
  const s = Math.max(r.w / ar, r.h) * crop.z; const w = ar * s, h = s;
  const ox = w - r.w, oy = h - r.h;
  return { x: r.x - ox * (0.5 + crop.x / 2), y: r.y - oy * (0.5 + crop.y / 2), w, h, ox, oy };
}

/* ---------- layout engine: n-ary trees of rows (h) and stacks (v) ---------- */
function leafOf(i) { return { i }; }
function randomTree(list, a, R) {
  if (list.length === 1) return leafOf(list[0]);
  const n = list.length;
  const dir = a > 1.25 ? 'h' : a < 0.8 ? 'v' : (R() < 0.5 ? 'h' : 'v');
  let m = Math.round(n / 2 + (R() - 0.5) * n * 0.5); m = clamp(m, 1, n - 1);
  let f = n === 2 ? 0.5 + (R() - 0.5) * 0.3 : m / n + (R() - 0.5) * 0.18; f = clamp(f, 0.22, 0.78);
  const A = list.slice(0, m), B = list.slice(m);
  const aa = dir === 'h' ? a * f : a / f, ab = dir === 'h' ? a * (1 - f) : a / (1 - f);
  return { d: dir, k: [randomTree(A, aa, R), randomTree(B, ab, R)], f: [f, 1 - f] };
}
function pickNear(cands, R) { // cands sorted by err; choose among near-best for variety
  const best = cands[0].err; const ok = cands.filter(c => c.err <= best + 0.22); return ok[Math.floor(R() * ok.length) % ok.length];
}
function evenTree(list, a, R) {
  const n = list.length; const cands = [];
  for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c); if ((r - 1) * c >= n) continue; cands.push({ c, r, err: Math.abs(Math.log(a * r / c)) }); }
  cands.sort((x, y) => x.err - y.err);
  const ch = pickNear(cands, R); const rows = []; let p = 0;
  const base = Math.floor(n / ch.r), extra = n % ch.r; const extraFirst = R() < 0.5;
  for (let i = 0; i < ch.r; i++) {
    const cnt = base + ((extraFirst ? i < extra : i >= ch.r - extra) ? 1 : 0);
    const part = list.slice(p, p + cnt); p += cnt;
    rows.push(part.length === 1 ? leafOf(part[0]) : { d: 'h', k: part.map(leafOf), f: part.map(() => 1 / part.length) });
  }
  return rows.length === 1 ? rows[0] : { d: 'v', k: rows, f: rows.map(() => 1 / rows.length) };
}
function straightTree(list, a, R) {
  const n = list.length, ars = list.map(i => clamp(S.items[i].ar || 1, 0.2, 5)); const total = ars.reduce((x, y) => x + y, 0);
  const cands = [];
  for (let r = 1; r <= n; r++) {
    const target = total / r; const rows = Array.from({ length: r }, () => []); let acc = 0;
    ars.forEach((ar, j) => { const row = clamp(Math.floor((acc + ar / 2) / target), 0, r - 1); rows[row].push(j); acc += ar; });
    if (rows.some(x => !x.length)) continue;
    const hs = rows.map(x => 1 / x.reduce((s, j) => s + ars[j], 0)); const H = hs.reduce((s, h) => s + h, 0);
    cands.push({ rows, hs, H, err: Math.abs(Math.log(H * a)) });
  }
  cands.sort((x, y) => x.err - y.err);
  const ch = pickNear(cands, R);
  const rowNodes = ch.rows.map(row => {
    if (row.length === 1) return leafOf(list[row[0]]);
    const sum = row.reduce((s, j) => s + ars[j], 0); return { d: 'h', k: row.map(j => leafOf(list[j])), f: row.map(j => ars[j] / sum) };
  });
  return rowNodes.length === 1 ? rowNodes[0] : { d: 'v', k: rowNodes, f: ch.hs.map(h => h / ch.H) };
}
function groupTree(list, a, R) {
  if (!list.length) return null;
  if (S.layout === 'even') return evenTree(list, a, R);
  if (S.layout === 'straight') return straightTree(list, a, R);
  return randomTree(list, a, R);
}
// slides (Hale 2026-12-04): photos keep their own aspect ratio (never cropped) and flow freely across
// slide borders. Photos (in pick order) go into columns; a column is a stack of units, a unit is one photo
// or two side by side. Random tries; keep a near-best one whose total width matches the region.
function fitTree(list, a, R) {
  const arOf = i => clamp(S.items[i].ar || 1, 0.2, 5);
  const n = list.length; let cands = [];
  for (let t = 0; t < 400; t++) {
    const per = 1 + R() * Math.min(4, Math.max(1, n / Math.max(1, a * 1.1)));
    const pairP = R() < 0.5 ? 0 : 0.15 + R() * 0.25;
    const cols = []; let p = 0;
    while (p < n) {
      let m = Math.max(1, Math.round(per + (R() - 0.5) * 2)); const col = [];
      while (m-- > 0 && p < n) {
        if (p + 1 < n && R() < pairP && arOf(list[p]) + arOf(list[p + 1]) < 3) { col.push([list[p], list[p + 1]]); p += 2; }
        else { col.push([list[p]]); p += 1; }
      }
      cols.push(col);
    }
    let W = 0, thin = 0;
    cols.forEach(col => {
      const inv = col.reduce((sum, u) => sum + 1 / u.reduce((q, i) => q + arOf(i), 0), 0); const w = 1 / inv; W += w;
      col.forEach(u => { const uh = w / u.reduce((q, i) => q + arOf(i), 0); u.forEach(i => { const tw = uh * arOf(i); if (Math.min(tw, uh) < 0.14) thin += 0.14 - Math.min(tw, uh); }); });
    });
    cands.push({ cols, err: Math.abs(Math.log(W / a)) + thin * 3 });
  }
  cands.sort((x, y) => x.err - y.err);
  const best = cands[0].err; const ok = cands.filter(c => c.err <= best + 0.025);
  return { fit: true, cols: ok[Math.floor(R() * ok.length) % ok.length].cols };
}
function placeFit(node, x, y, w, h, g, rects) {
  const arOf = i => clamp(S.items[i].ar || 1, 0.2, 5);
  // column width at stack height H: H = sum(unit heights) + g*(m-1); unit height = (wc - g*(k-1)) / sumAr
  const lin = node.cols.map(col => {
    let d = 0, c = g * (col.length - 1);
    col.forEach(u => { const A = u.reduce((q, i) => q + arOf(i), 0); d += 1 / A; c -= g * (u.length - 1) / A; });
    return { d, c }; // H = wc*d + c  =>  wc = (H - c)/d
  });
  const nc = lin.length; const Hfit = (w - g * (nc - 1) + lin.reduce((q, l) => q + l.c / l.d, 0)) / lin.reduce((q, l) => q + 1 / l.d, 0);
  const H = Math.max(1, Math.min(h, Hfit)); const widths = lin.map(l => Math.max(1, (H - l.c) / l.d));
  const used = widths.reduce((q, v) => q + v, 0) + g * (nc - 1); const slack = Math.max(0, w - used);
  const sp = nc > 1 ? slack / (nc + 1) : slack / 2; let cx = x + sp; const y0 = y + (h - H) / 2;
  node.cols.forEach((col, j) => {
    const wc = widths[j]; let cy = y0;
    col.forEach(u => {
      const A = u.reduce((q, i) => q + arOf(i), 0); const uh = (wc - g * (u.length - 1)) / A; let ux = cx;
      u.forEach(i => { const tw = uh * arOf(i); rects[i] = { x: ux, y: cy, w: Math.max(1, tw), h: Math.max(1, uh) }; ux += tw + g; });
      cy += uh + g;
    });
    cx += wc + g + (nc > 1 ? sp : 0);
  });
}
// slides: groups in strict pick order, each video one whole slide
function slUsed(k) { return S.items.filter(it => (it.slide || 0) === k); }
function slHasVid(k) { return slUsed(k).some(it => it.kind === 'vid'); }
function slPlace(it) { // where a newly added item goes; false = no room
  let k = clamp(S.addTo || 0, 0, S.slides - 1);
  if (it.kind === 'vid') {
    if (slUsed(k).length) { k = -1; for (let j = 0; j < S.slides; j++) if (!slUsed(j).length) { k = j; break; } }
    if (k < 0) { if (S.slides >= 10) return false; S.slides++; k = S.slides - 1; }
  } else if (slHasVid(k)) { k = -1; for (let j = 0; j < S.slides; j++) if (!slHasVid(j)) { k = j; break; } if (k < 0) { if (S.slides >= 10) return false; S.slides++; k = S.slides - 1; } }
  it.slide = k; return true;
}
function slidePlan() {
  const groups = [];
  S.items.forEach((it, i) => {
    if (it.kind === 'vid') groups.push({ v: true, list: [i] });
    else { const g = groups[groups.length - 1]; if (g && !g.v) g.list.push(i); else groups.push({ v: false, list: [i] }); }
  });
  let dropped = 0;
  while (groups.length > 10) {
    const ph = groups.map((g, j) => g.v ? -1 : j).filter(j => j >= 0);
    if (ph.length >= 2) { const last = ph[ph.length - 1], prev = ph[ph.length - 2]; groups[prev].list.push(...groups[last].list); groups.splice(last, 1); }
    else { groups.pop(); dropped++; }
  }
  const photoGroups = groups.filter(g => !g.v);
  let slides = clamp(Math.max(S.slides, groups.length), 2, 10);
  if (!photoGroups.length) slides = clamp(Math.max(groups.length, 2), 2, 10);
  groups.forEach(g => g.span = 1);
  let extra = slides - groups.length;
  while (extra > 0 && photoGroups.length) {
    let best = null, bs = -Infinity;
    photoGroups.forEach(g => { const s = g.list.length / g.span - (g.span >= g.list.length ? 100 : 0); if (s > bs) { bs = s; best = g; } });
    best.span++; extra--;
  }
  return { groups, slides, dropped };
}
function buildTree() {
  const R = rng(S.seed); const { W, H } = canvasSize();
  if (S.mode === 'slides') { // Hale 2026-12-30: slides start blank; each photo or video belongs to the slide it was added on (it.slide)
    S.slides = clamp(Math.max(S.slides || 3, ...S.items.map(it => (it.slide || 0) + 1)), 2, 10);
    const a = ratioOf(S.shape, SHAPES), groups = [];
    for (let k = 0; k < S.slides; k++) {
      const on = S.items.map((it, i) => (it.slide || 0) === k ? i : -1).filter(i => i >= 0);
      const v = on.find(i => S.items[i].kind === 'vid');
      groups.push(v !== undefined ? { v: true, list: [v] } : { v: false, list: on });
    }
    S.tree = { root: true, sl: groups.map(() => 1), k: groups.map(g => g.v ? leafOf(g.list[0]) : g.list.length ? fitTree(g.list, a, R) : null), vid: groups.map(g => g.v) };
    return;
  }
  if (!S.items.length) { S.tree = null; return; }
  S.tree = groupTree(S.items.map((_, i) => i), W / H, R);
}
// rects for every item (logical units) and the draggable dividers
function layoutRects() {
  const { W, H } = canvasSize(); const g = S.gap; const rects = []; const divs = [];
  function place(node, x, y, w, h) {
    if (!node) return;
    if (node.i !== undefined) { rects[node.i] = { x, y, w: Math.max(1, w), h: Math.max(1, h) }; return; }
    if (node.fit) { placeFit(node, x, y, w, h, g, rects); return; }
    if (node.root) {
      let s0 = 0;
      node.k.forEach((kid, j) => {
        const x0 = s0 * LOGICAL, x1 = (s0 + node.sl[j]) * LOGICAL;
        const L = x0 + (x0 <= 0 ? g : g / 2), Rr = x1 - (x1 >= W - 0.5 ? g : g / 2);
        place(kid, L, g, Rr - L, H - 2 * g); s0 += node.sl[j];
      });
      return;
    }
    const n = node.k.length, horiz = node.d === 'h'; const avail = Math.max(1, (horiz ? w : h) - g * (n - 1)); let p = horiz ? x : y;
    node.k.forEach((kid, j) => {
      const sz = avail * node.f[j];
      if (horiz) place(kid, p, y, sz, h); else place(kid, x, p, w, sz);
      p += sz;
      if (j < n - 1) { divs.push({ node, j, horiz, pos: p + g / 2, x, y, w, h, avail }); p += g; }
    });
  }
  if (S.tree) { if (S.tree.root) place(S.tree, 0, 0, W, H); else place(S.tree, g, g, W - 2 * g, H - 2 * g); }
  if (stOn()) { const F = stLayout(); F.rects.forEach((r, i) => { if (r) rects[i] = r; }); divs.length = 0; }
  if (polOn()) rects.forEach((r, i) => { // the cell is the whole polaroid card; the picture sits inside its frame
    if (!r) return; const k = Math.min(r.w, r.h); const m = Math.max(3, k * 0.045), b = Math.max(13, k * 0.2);
    rects[i] = { x: r.x + m, y: r.y + m, w: Math.max(1, r.w - 2 * m), h: Math.max(1, r.h - m - b), pm: m, pb: b };
  });
  return { rects, divs, W, H };
}
function slideOfItem(i) { // slides mode: index of the region holding item i
  if (!S.tree || !S.tree.root) return -1;
  const has = (n) => n && (n.i === i || (n.k && n.k.some(has)) || (n.cols && n.cols.some(c => c.some(u => u.includes(i)))));
  return S.tree.k.findIndex(has);
}

/* over-the-air updates: the app downloads the newest page from GitHub and uses it from the next launch */
(function () {
  const m = document.querySelector('meta[name=sj-build]'); const t = $('#buildTag');
  if (m && t) { const d = new Date(+m.content * 1000); t.textContent = 'Updated ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
})();
window.onWebUpdate = function () {
  const idle = !$('#intro').classList.contains('gone');
  if (idle) location.reload(); else note('Update downloaded. It applies next time you open SCRLAJ', 3200);
};
