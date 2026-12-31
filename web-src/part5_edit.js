/* ---------- screens ---------- */
function goEdit() {
  if (!S.items.length && S.mode === 'collage') return;
  onEdit = true; $('#pick').classList.add('behind'); $('#edit').classList.remove('away');
  $('#swipeBtn').classList.toggle('hide', S.mode !== 'slides');
  $('#editTitle').textContent = S.mode === 'slides' ? 'Slides' : S.mode === 'sticker' ? 'Sticker' : 'Collage';
  S.view = { z: 1, x: 0, y: 0 }; S.page = 0; drawBoard(); setTimeout(drawBoard, 320);
  const seen = +(localStorage.getItem('sjTips') || 0); localStorage.setItem('sjTips', seen + 1);
  const tip = $('#tip'); tip.classList.toggle('gone', seen >= 3); tip.style.opacity = '';
  clearTimeout(goEdit.tt); goEdit.tt = setTimeout(() => { tip.style.opacity = 0; setTimeout(() => { tip.classList.add('gone'); drawBoard(); }, 450); }, 6000);
}
function tipOn() { const t = $('#tip'); return !!t && !t.classList.contains('gone'); }
// text sticker: delete the selected text only (Hale 2026-12-08; same spot as the collage's start-over button)
// Delete (Hale 2026-12-31): left of Shuffle in every mode; removes the selected text, sticker, photo or video
$('#stkDel').onclick = () => {
  if (S.sel >= 0 && S.texts[S.sel]) { const k = S.texts[S.sel].stk ? 'Sticker' : 'Text'; S.texts.splice(S.sel, 1); S.sel = -1; note(k + ' deleted'); buzz(); drawTexts(); if (sheetName) buildSheet(); return; }
  if (S.items[itemSel]) { const v = S.items[itemSel].kind === 'vid'; delItem(itemSel); note(v ? 'Video removed' : 'Photo removed'); if (sheetName) buildSheet(); return; }
  note(S.mode === 'sticker' ? (S.texts.length ? 'Tap a text or sticker first' : 'Nothing to delete yet') : 'Tap a photo, text or sticker first');
};
function goPick() {
  if (S.mode === 'sticker' || S.mode === 'slides') showIntro(true); // sticker and slides have no picking page: back goes to the start screen
  closeSheet(); onEdit = false; S.sel = -1; itemSel = -1; $('#pick').classList.remove('behind'); $('#edit').classList.add('away');
  if (S.mode === 'sticker' || S.mode === 'slides') { drawBoard(); return; }
  drawBoard(); setTimeout(drawBoard, 320);
}
$('#goEdit').onclick = goEdit;
$('#goBack').onclick = goPick;
$('#swipeBtn').onclick = () => openCarousel();

/* ---------- bottom sheets ---------- */
let sheetName = '';
$$('.tool').forEach(b => b.addEventListener('click', () => {
  const t = b.dataset.t;
  if (t === 'shuffle') { randomize(); note(S.mode === 'slides' ? 'New layouts — slide order stays' : 'Shuffled'); return; }
  openSheet(t);
}));
$('#sheetDone').onclick = () => { const go = sheetName === 'quality'; closeSheet(); if (go) save(); };
$('#sheetCancel').onclick = () => closeSheet();
// Save asks for quality first; Proceed starts the save (Hale, 2026-12-07)
function askSave() { if (busyNow) return; if (S.mode === 'sticker') { saveSticker(); return; } if (!S.items.length) { if (S.mode === 'slides') note('Add photos to a slide first'); return; } openSheet('quality'); }
function openSheet(name) {
  if (sheetName === 'swap' && name !== 'swap') swapEnd();
  sheetName = name; const dock = $('#dock'); dock.classList.add('open'); dock.classList.toggle('tall', name === 'text' || name === 'stickers');
  const titles = { slides: 'Slides', layout: 'Layout', ratio: 'Ratio', borders: 'Borders', bg: 'Background', text: 'Text', move: 'Move', styles: 'Styles', warp: 'Warp', layers: 'Layers', sound: 'Sound', quality: 'Save quality', swap: 'Swap and layers', stickers: 'Stickers' };
  $('#sheetTitle').textContent = (name === 'styles' && S.mode === 'slides') ? 'Background' : (titles[name] || '');
  const q = name === 'quality'; $('#sheetDone').textContent = q ? 'Proceed' : 'Done'; $('#sheetCancel').style.display = q ? 'block' : 'none';
  buildSheet(); drawBoard(); setTimeout(drawBoard, 270);
}
function closeSheet() {
  if (!sheetName) return; if (sheetName === 'swap') swapEnd(); sheetName = ''; builtSheet = null; $('#dock').classList.remove('open', 'tall'); $('#dock').style.flexBasis = ''; drawBoard(); setTimeout(drawBoard, 270);
}
let builtSheet = null;
function buildSheet() {
  const B = $('#sheetBody'); const same = builtSheet === sheetName && B.childNodes.length;
  // rebuilding the same tool (picked a style/font/colour): keep where the user was scrolled
  const top = same ? B.scrollTop : 0;
  const rows = same ? [...B.children].map(e => e.scrollLeft) : [];
  B.innerHTML = ''; builtSheet = sheetName;
  const f = SHEETS[sheetName]; if (f) f(B);
  fitDock();
  B.scrollTop = top; [...B.children].forEach((e, i) => { if (rows[i]) e.scrollLeft = rows[i]; });
  if (same) requestAnimationFrame(() => { B.scrollTop = top; });
}
// portrait: open the tool panel exactly as tall as its content (capped) so nothing is cut off
function fitDock() {
  const dock = $('#dock');
  if (!sheetName || sheetName === 'text' || isLand()) { dock.style.flexBasis = ''; return; }
  const B = $('#sheetBody'); const pb = parseFloat(getComputedStyle(dock).paddingBottom) || 0;
  // measure the content itself, not B.scrollHeight: once the panel is sized, scrollHeight is at least the panel's
  // own height, so every rebuild (each swap tap) grew the panel a little and the preview shrank (Hale, iPhone)
  const br = B.getBoundingClientRect(); let bot = 0;
  [...B.children].forEach(k => { const r = k.getBoundingClientRect(); if (r.height) bot = Math.max(bot, r.bottom + (parseFloat(getComputedStyle(k).marginBottom) || 0)); });
  const content = bot ? bot - br.top + B.scrollTop + (parseFloat(getComputedStyle(B).paddingBottom) || 0) : 0;
  const want = $('#sheetTop').offsetHeight + content + pb + 2;
  const h = Math.round(Math.min(window.innerHeight * 0.55, Math.max(150, want)));
  if (Math.abs((parseFloat(dock.style.flexBasis) || 0) - h) > 2) { dock.style.flexBasis = h + 'px'; if (onEdit) requestAnimationFrame(drawBoard); }
}
window.addEventListener('resize', () => { if (sheetName) fitDock(); });
function optBtn(label, sub, on, fn, extra) {
  const b = mk('button', 'opt' + (on ? ' on' : '')); if (extra) b.appendChild(extra);
  const l = mk('b'); l.textContent = label; b.appendChild(l); if (sub) { const s = mk('small'); s.textContent = sub; b.appendChild(s); }
  b.onclick = () => { fn(); buzz(); buildSheet(); }; return b;
}
function styleIcon(k) {
  const s = mk('div', 'bsi'); const sq = (x, y) => {
    const a = `x="${x}" y="${y}" width="13" height="13" rx="2"`;
    if (k === 'outline') return `<rect ${a} fill="currentColor"/><rect x="${x - 2.5}" y="${y - 2.5}" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
    if (k === 'stitch') return `<rect ${a} fill="currentColor"/><rect x="${x - 2.5}" y="${y - 2.5}" width="18" height="18" rx="3" fill="none" stroke="#CDB088" stroke-width="1.4" stroke-dasharray="2.6 2"/>`;
    if (k === 'shadow') return `<rect x="${x + 1}" y="${y + 2}" width="13" height="13" rx="2" fill="currentColor" opacity=".25"/><rect ${a} fill="currentColor"/>`;
    return `<rect ${a} fill="currentColor"/>`;
  };
  if (k === 'polaroid') { s.innerHTML = '<svg viewBox="0 0 40 40" width="34" height="34"><g transform="rotate(-8 13 16)"><rect x="4" y="5" width="17" height="21" rx="1" fill="#fff" stroke="currentColor" stroke-width="1.2"/><rect x="6.5" y="7.5" width="12" height="12" fill="currentColor" opacity=".55"/></g><g transform="rotate(7 26 22)"><rect x="18" y="12" width="17" height="21" rx="1" fill="#fff" stroke="currentColor" stroke-width="1.2"/><rect x="20.5" y="14.5" width="12" height="12" fill="currentColor"/></g></svg>'; return s; }
  s.innerHTML = `<svg viewBox="0 0 40 40" width="34" height="34">${sq(4, 4)}${sq(23, 4)}${sq(4, 23)}${sq(23, 23)}</svg>`; return s;
}
function lbl(t) { const d = mk('div', 'lbl'); d.textContent = t; return d; }
function slider(name, min, max, val, fn) {
  const l = mk('label', 'slider'); const s = mk('span'); s.textContent = name; const i = mk('input'); i.type = 'range'; i.min = min; i.max = max; i.value = val;
  i.oninput = () => fn(+i.value); l.appendChild(s); l.appendChild(i); return l;
}
function shapeBox(w, h) { const s = mk('div', 'shape'); const k = 30 / Math.max(w, h); s.style.width = w * k + 'px'; s.style.height = h * k + 'px'; return s; }
const LAYOUT_ICONS = {
  random: '<svg viewBox="0 0 52 52" fill="currentColor"><rect x="4" y="4" width="20" height="44" rx="3"/><rect x="27" y="4" width="21" height="18" rx="3"/><rect x="27" y="25" width="9" height="23" rx="3"/><rect x="39" y="25" width="9" height="23" rx="3"/></svg>',
  even: '<svg viewBox="0 0 52 52" fill="currentColor"><rect x="4" y="4" width="20" height="20" rx="3"/><rect x="28" y="4" width="20" height="20" rx="3"/><rect x="4" y="28" width="20" height="20" rx="3"/><rect x="28" y="28" width="20" height="20" rx="3"/></svg>',
  straight: '<svg viewBox="0 0 52 52" fill="currentColor"><rect x="4" y="4" width="26" height="20" rx="3"/><rect x="33" y="4" width="15" height="20" rx="3"/><rect x="4" y="28" width="13" height="20" rx="3"/><rect x="20" y="28" width="28" height="20" rx="3"/></svg>'
};
function rotSlider(val, fn) { const l = slider('Rotate', 0, 360, Math.round(val), v => { for (const q of [0, 90, 180, 270, 360]) if (Math.abs(v - q) <= 3) v = q; fn(v % 360); }); return l; }
function bgBlurRow(B) { // blur for background pictures (Hale 2026-12-30)
  const has = S.bgImg || (S.mode === 'slides' && S.slideBg && Object.values(S.slideBg).some(v => v && v.img)); if (!has) return;
  let raf = 0; B.appendChild(slider('Blur', 0, 30, +S.bgBlur || 0, v => { S.bgBlur = v; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { invalidateSample(); drawBoard(); }); }));
}
const SHEETS = {
  slides(B) {
    const need = S.mode === 'slides' ? Math.max(2, ...S.items.map(it => (it.slide || 0) + 1)) : 2;
    B.appendChild(lbl('Number of slides'));
    const r = mk('div', 'hrow');
    for (let n = 2; n <= 10; n++) { const b = optBtn(String(n), null, S.slides === n, () => { if (n < need) { note('Slide ' + need + ' has photos. Remove them first'); } S.slides = Math.max(n, need); buildTree(); drawBoard(); refreshPickBar(); }); if (n < need) b.style.opacity = .45; r.appendChild(b); }
    B.appendChild(r);
    B.appendChild(lbl('Slide shape'));
    const r2 = mk('div', 'hrow');
    SHAPES.forEach(s => r2.appendChild(optBtn(s[0], s[3], S.shape === s[0], () => { S.shape = s[0]; S.view = { z: 1, x: 0, y: 0 }; buildTree(); drawBoard(); }, shapeBox(s[1], s[2]))));
    B.appendChild(r2);
    const p = mk('div', 'qline'); const pb = mk('button', 'pill', 'Swipe preview'); pb.onclick = () => openCarousel(); p.appendChild(pb); B.appendChild(p);
    const n2 = mk('div', 'hint2'); n2.textContent = S.mode === 'slides' ? 'Tap + on a slide to add its photos. Drag a photo over the line to spread it across two slides. A video fills its slide.' : 'Each video gets a whole slide. Photos stay in the order you picked them and flow across the other slides.'; B.appendChild(n2);
  },
  layout(B) { // Layout + Ratio in one tool (Hale 2026-12-30)
    B.appendChild(lbl('Layout'));
    const r = mk('div', 'hrow'); r.style.justifyContent = 'center';
    LAYOUTS.forEach(l => { const ic = mk('span', null, LAYOUT_ICONS[l[0]]); r.appendChild(optBtn(l[1], l[2], S.layout === l[0], () => { S.layout = l[0]; buildTree(); drawBoard(); }, ic)); });
    B.appendChild(r);
    B.appendChild(lbl('Ratio'));
    const r2 = mk('div', 'hrow');
    RATIOS.forEach(x => r2.appendChild(optBtn(x[0], x[3], S.ratio === x[0], () => { S.ratio = x[0]; buildTree(); drawBoard(); }, shapeBox(x[1], x[2]))));
    B.appendChild(r2);
    const n = mk('div', 'hint2'); n.textContent = S.mode === 'slides' ? 'Shuffle gives new layouts and never changes the order.' : 'Shuffle mixes the photos into a new layout.'; B.appendChild(n);
  },
  ratio(B) {
    const r = mk('div', 'hrow');
    RATIOS.forEach(x => r.appendChild(optBtn(x[0], x[3], S.ratio === x[0], () => { S.ratio = x[0]; buildTree(); drawBoard(); }, shapeBox(x[1], x[2]))));
    B.appendChild(r);
  },
  borders(B) {
    const r = mk('div', 'hrow b5');
    BSTYLES.forEach(([k, n]) => r.appendChild(optBtn(n, '', (S.bstyle || 'solid') === k, () => { S.bstyle = k; if (k !== 'solid' && S.gap < 12) S.gap = 20; if (k === 'polaroid' && S.gap < 30) S.gap = 30; drawBoard(); }, styleIcon(k))));
    B.appendChild(r);
    B.appendChild(slider('Spacing', 0, 60, S.gap, v => { S.gap = v; drawBoard(); }));
    B.appendChild(slider('Corners', 0, 80, S.radius, v => { S.radius = v; drawBoard(); }));
  },
  bg(B) {
    if (S.mode === 'slides') { // Hale 2026-12-30: in Slides the background is always per slide
      let k = S.bgTarget == null ? (S.page || 0) : S.bgTarget; if (k >= S.slides) k = 0; S.bgTarget = k;
      const row = mk('div', 'stgt');
      for (let i = 0; i < S.slides; i++) { const b = mk('button', 'pill soft' + (i === k ? ' on' : '')); b.textContent = 'Slide ' + (i + 1); b.disabled = isVideoSlide(i);
        b.onclick = () => { S.bgTarget = i; if (pagerOn()) { S.page = i; fitBoard(); } buzz(); buildSheet(); }; row.appendChild(b); }
      B.appendChild(row);
      const cur = slBgOf(k), r = mk('div', 'dots');
      BGS.forEach(c => { const d = mk('button', 'dot' + ((cur.c || S.bg) === c && !cur.img ? ' on' : '')); d.style.background = c; d.onclick = () => { slBgSet(k, { c }); buildSheet(); }; r.appendChild(d); });
      B.appendChild(r);
      const q = mk('div', 'qline'); const a = mk('button', 'pill soft' + (cur.img ? ' on' : ''), cur.img ? 'Change picture' : 'Use a picture');
      a.onclick = () => $('#bgPick').click(); q.appendChild(a);
      if (cur.img) { const x = mk('button', 'pill soft', 'Remove picture'); x.onclick = () => { slBgSet(k, cur.c ? { c: cur.c } : null); buzz(); buildSheet(); }; q.appendChild(x); }
      B.appendChild(q); bgBlurRow(B);
      const n = mk('div', 'hint2'); n.textContent = isVideoSlide(k) ? 'A video fills this slide.' : 'Pick a slide, then its colour or picture.'; B.appendChild(n);
      return;
    }
    const r = mk('div', 'dots');
    BGS.forEach(c => { const d = mk('button', 'dot' + (S.bg === c && !S.bgImg ? ' on' : '')); d.style.background = c; d.onclick = () => { S.bg = c; setBgImg(null); buildSheet(); }; r.appendChild(d); });
    B.appendChild(r);
    // your own picture as the background (Hale 2026-12-29), collage and slides
    const q = mk('div', 'qline'); const a = mk('button', 'pill soft' + (S.bgImg ? ' on' : ''), S.bgImg ? 'Change picture' : 'Use a picture');
    a.onclick = () => $('#bgPick').click(); q.appendChild(a);
    if (S.bgImg) { const x = mk('button', 'pill soft', 'Remove picture'); x.onclick = () => { setBgImg(null); buzz(); buildSheet(); }; q.appendChild(x); }
    B.appendChild(q); bgBlurRow(B);
    if (!S.gap) { const n = mk('div', 'hint2'); n.textContent = 'Add some spacing in Borders to see the background between photos.'; B.appendChild(n); }
  },
  swap(B) {
    const n = mk('div', 'hint2');
    n.textContent = swapPick < 0 ? 'Tap the photo or video you want to move.' : 'Now tap where it should go. Tap it again to cancel.';
    B.appendChild(n);
    const m = mk('div', 'hint2'); m.textContent = S.mode === 'slides' ? 'Frames stay the same. Swapping a photo with a video rearranges the slides, since a video fills a whole slide.' : 'Frames stay the same; only what\'s inside them switches.'; B.appendChild(m);
    layersBody(B, true);
    swapLook();
  },
  sound(B) {
    const r = mk('div', 'sounds');
    S.items.forEach(it => {
      if (it.kind !== 'vid') return; const b = mk('button', it.sound ? 'on' : ''); const pv = it.pv && it.pv.src; if (pv) b.style.backgroundImage = `url("${pv}")`;
      b.innerHTML = `<span>${it.sound ? '🔊' : '🔇'}</span>`; b.onclick = () => { it.sound = !it.sound; syncSound(it); buildSheet(); }; r.appendChild(b);
    });
    B.appendChild(r);
    const n = mk('div', 'hint2'); n.textContent = 'Videos with sound on are mixed into the saved video.'; B.appendChild(n);
  },
  quality(B) { // Hale 2026-12-30: short labels, equal buttons, no details
    const slides = S.mode === 'slides';
    const q1 = mk('div', 'qline qgrid'); q1.appendChild(Object.assign(mk('span'), { textContent: 'Photo' }));
    PHOTO_Q.forEach(q => { const b = mk('button', 'pill soft qb' + (S.pq === q.v ? ' on' : '')); b.textContent = q.name + ' · ' + q.sub; b.onclick = () => { S.pq = q.v; buildSheet(); }; q1.appendChild(b); });
    B.appendChild(q1);
    const q2 = mk('div', 'qline qgrid'); q2.appendChild(Object.assign(mk('span'), { textContent: 'Video' }));
    VIDEO_Q.forEach(q => { const b = mk('button', 'pill soft qb' + (S.vq === q.v ? ' on' : '')); b.textContent = q.name; b.onclick = () => { S.vq = q.v; buildSheet(); }; q2.appendChild(b); });
    B.appendChild(q2);
  },
  text(B) { buildTextSheet(B); },
  stickers(B) { // Hale 2026-12-30
    const t = curSticker();
    if (t) {
      const q = mk('div', 'qline');
      const cp = mk('button', 'pill soft', 'Duplicate'); cp.onclick = () => { const c = JSON.parse(JSON.stringify(t)); c.x = clamp(c.x + 0.03, 0, 1); c.y = clamp(c.y + 0.03, 0, 1); S.texts.push(c); S.sel = S.texts.length - 1; buzz(); drawTexts(); buildSheet(); };
      const del = mk('button', 'pill danger', 'Delete'); del.onclick = () => { S.texts.splice(S.sel, 1); S.sel = -1; buzz(); drawTexts(); buildSheet(); };
      q.appendChild(cp); q.appendChild(del); B.appendChild(q);
    }
    B.appendChild(lbl(t ? 'Add another' : 'Tap to add'));
    const tabs = mk('div', 'stkcats');
    STKCATS.forEach(c => { const b = mk('button', 'stkcat' + (c === stkCat ? ' on' : ''), c); b.onclick = () => { stkCat = c; buildSheet(); }; tabs.appendChild(b); });
    B.appendChild(tabs);
    const g = mk('div', 'stkgrid');
    STK.filter(s => (s.cat || 'Basics') === stkCat).forEach(s => { const b = mk('button', 'stkopt'); const im = mk('img'); im.src = s.src; im.alt = s.name; im.draggable = false; b.appendChild(im); const l = mk('span'); l.textContent = s.name; b.appendChild(l); b.onclick = () => addSticker(s.id); g.appendChild(b); });
    B.appendChild(g);
    const n = mk('div', 'hint2'); n.textContent = 'Drag a sticker to move it. Pinch to resize and turn it. Newer stickers sit on top.'; B.appendChild(n);
  },
  styles(B) { // slide styles (Hale 2026-12-28); Background lives here too (Hale 2026-12-30)
    if (S.mode === 'slides') { SHEETS.bg(B); return; } // no styles in Slides: just the background
    B.appendChild(lbl('Background')); SHEETS.bg(B); B.appendChild(lbl('Styles'));
    // slides: a style for every slide, or just for one (Hale 2026-12-29)
    let tgt = 'all';
    if (S.mode === 'slides') {
      if (S.stTarget !== 'all' && typeof S.stTarget === 'number' && (S.stTarget >= S.slides || isVideoSlide(S.stTarget))) S.stTarget = 'all';
      tgt = S.stTarget == null ? 'all' : S.stTarget;
      const row = mk('div', 'stgt'); const chip = (label, v, dis) => { const b = mk('button', 'pill soft' + (tgt === v ? ' on' : '')); b.textContent = label; b.disabled = !!dis;
        b.onclick = () => { S.stTarget = v; if (typeof v === 'number' && pagerOn()) { S.page = v; fitBoard(); } buzz(); buildSheet(); }; row.appendChild(b); };
      chip('All slides', 'all');
      for (let k = 0; k < S.slides; k++) chip('Slide ' + (k + 1), k, isVideoSlide(k));
      B.appendChild(row);
    }
    const cur = tgt === 'all' ? (stOn() || SST[S.sstyle] ? S.sstyle : 'none') : stSlideSt(tgt);
    const group = (title, list, icon) => {
      if (title) { const h = mk('div', 'shd'); h.textContent = title; B.appendChild(h); }
      const g = mk('div', 'sgrid');
      list.forEach(([k, n]) => { const b = mk('button', 'sopt' + (cur === k ? ' on' : '')); b.appendChild(k === 'none' ? stIcon('none') : icon(k)); const l = mk('span'); l.textContent = n; b.appendChild(l);
        b.onclick = () => { if (cur === k) return; stApply(k, tgt); buzz(); buildSheet(); }; g.appendChild(b); });
      B.appendChild(g);
    };
    if (S.mode === 'collage') group('', CSTYLES, stFxIcon);
    else { // Hale 2026-12-30: look-alike styles hidden in Slides
      const hide = { winblur: 1, winmono: 1, winprint: 1, winnight: 1, winsoft: 1, cwin: 1, cmem: 1, coffset: 1, cscrap: 1, caption: 1, cowhide: 1 };
      const keep = c => !hide[c[0]] || c[0] === cur;
      group('Layouts', SSTYLES.filter(keep), stIcon); group('Window', WSTYLES.filter(keep), stFxIcon); group('Collage looks', CSTYLES.filter(c => c[0] !== 'none' && keep(c)), stFxIcon); }
    const n = mk('div', 'hint2'); n.textContent = stOn() ? 'Tap a photo, then drag it to move. Pull any dot to stretch it. Pinch with two fingers to resize and turn it.' : 'Pick a style. Its words are normal texts you can change.'; B.appendChild(n);
  },
  move(B) { // Hale 2026-12-09 texts; 2026-12-31 every element: texts, stickers, photos, videos
    if (S.sel < 0 && !S.items[itemSel] && S.texts.length) { S.sel = S.texts.length - 1; drawTexts(); }
    const snap = v => Math.abs(v - 500) <= 8 ? 500 : v;
    const t = S.sel >= 0 ? S.texts[S.sel] : null;
    if (t) {
      const cur = () => S.sel >= 0 ? S.texts[S.sel] : null;
      const sl = (name, k) => { const l = slider(name, 0, 1000, Math.round(t[k] * 1000), v => { const x = cur(); if (!x) return; x[k] = snap(v) / 1000; liveTexts(false); }); l.querySelector('input').addEventListener('change', e => { e.target.value = snap(+e.target.value); const x = cur(); if (x && !x.stk) refreshAuto(x); drawTexts(); }); return l; };
      B.appendChild(lbl(t.stk ? 'Sticker' : 'Text'));
      B.appendChild(sl('Horizontal', 'x')); B.appendChild(sl('Vertical', 'y'));
      // size + rotate live in Move now (Hale 2026-12-31)
      if (t.stk) B.appendChild(slider('Size', 64, 2400, stkPx(t), v => { const x = cur(); if (!x) return; x.size = stkFromPx(x, v); liveTexts(false); }));
      else B.appendChild(slider('Size', 2, 45, Math.round(t.size), v => { const x = cur(); if (!x) return; x.size = v; TDEF.size = v; liveTexts(false); }));
      B.appendChild(rotSlider(((t.rot || 0) % 360 + 360) % 360, v => { const x = cur(); if (!x) return; x.rot = v; liveTexts(false); }));
      const d = mk('div', 'qline'); const c = mk('button', 'pill soft', 'Centre it'); c.onclick = () => { const x = cur(); if (!x) return; x.x = 0.5; x.y = 0.5; if (!x.stk) refreshAuto(x); buzz(); drawTexts(); buildSheet(); }; d.appendChild(c); B.appendChild(d);
    } else if (S.items[itemSel]) {
      const i = itemSel, it = S.items[i]; const free = stFreeItem(i) && S.free && S.free.rects[i];
      B.appendChild(lbl(it.kind === 'vid' ? 'Video' : 'Photo'));
      if (free) { // free styles: move the photo itself
        const { W, H } = canvasSize(); const r = S.free.rects[i];
        const mx = Math.max(1, W - r.w), my = Math.max(1, H - r.h);
        B.appendChild(slider('Horizontal', 0, 1000, Math.round(clamp(r.x / mx, 0, 1) * 1000), v => { const q = S.free && S.free.rects[i]; if (!q) return; q.x = snap(v) / 1000 * mx; drawBoard(); }));
        B.appendChild(slider('Vertical', 0, 1000, Math.round(clamp(r.y / my, 0, 1) * 1000), v => { const q = S.free && S.free.rects[i]; if (!q) return; q.y = snap(v) / 1000 * my; drawBoard(); }));
        const W0 = Math.round(r.w); B.appendChild(slider('Size', 60, Math.round(Math.max(W, H) * 1.4), W0, v => { const q = S.free && S.free.rects[i]; if (!q) return; const cx = q.x + q.w / 2, cy = q.y + q.h / 2, k = v / q.w; q.w = v; q.h *= k; q.x = cx - q.w / 2; q.y = cy - q.h / 2; drawBoard(); }));
        if (it.kind !== 'vid') B.appendChild(rotSlider((((r.fx && r.fx.rot) || 0) % 360 + 360) % 360, v => { const q = S.free && S.free.rects[i]; if (!q) return; q.fx = q.fx || {}; q.fx.rot = v; drawBoard(); }));
        const d = mk('div', 'qline'); const c = mk('button', 'pill soft', 'Centre it'); c.onclick = () => { const q = S.free && S.free.rects[i]; if (!q) return; q.x = mx / 2; q.y = my / 2; buzz(); drawBoard(); buildSheet(); }; d.appendChild(c); B.appendChild(d);
      } else { // frames are fixed: move the picture inside its frame
        const cs = (name, k) => slider(name, 0, 1000, Math.round((it.crop[k] + 1) * 500), v => { const x = S.items[i]; if (!x) return; x.crop[k] = snap(v) / 500 - 1; drawBoard(); invalidateSample(); });
        B.appendChild(cs('Horizontal', 'x')); B.appendChild(cs('Vertical', 'y'));
        B.appendChild(slider('Zoom', 100, 600, Math.round(it.crop.z * 100), v => { const x = S.items[i]; if (!x) return; x.crop.z = v / 100; drawBoard(); invalidateSample(); }));
        const d = mk('div', 'qline'); const c = mk('button', 'pill soft', 'Centre it'); c.onclick = () => { const x = S.items[i]; if (!x) return; x.crop.x = 0; x.crop.y = 0; buzz(); drawBoard(); buildSheet(); }; d.appendChild(c); B.appendChild(d);
        const n0 = mk('div', 'hint2'); n0.textContent = 'In this layout the frames stay put, so the picture moves and zooms inside its frame. Pick a style for photos you can resize and turn.'; B.appendChild(n0);
      }
    } else { const n = mk('div', 'hint2'); n.textContent = S.mode === 'sticker' ? 'Add a text or sticker first, then tap it to move it.' : 'Tap a photo, text or sticker to move it.'; B.appendChild(n); return; }
    const n = mk('div', 'hint2'); n.textContent = 'Tap another photo, text or sticker on the board to move that one.'; B.appendChild(n);
  },
  warp(B) {
    if (S.sel < 0 && S.texts.length) { S.sel = S.texts.length - 1; drawTexts(); }
    const t = curText();
    if (!t) { const n = mk('div', 'hint2'); n.textContent = 'Add a text first, then tap it to warp it.'; B.appendChild(n); return; }
    const w = t.warp || (t.warp = { s: 'none', b: 50, h: 0, v: 0 });
    const g = mk('div', 'warps');
    WARPS.forEach(([k, name]) => {
      const b = mk('button', w.s === k ? 'on' : ''); const c = mk('canvas'); c.width = 88; c.height = 52; warpIcon(c, k); b.appendChild(c);
      const l = mk('span'); l.textContent = name; b.appendChild(l);
      b.onclick = () => { w.s = k; if (k !== 'none' && !w.b && !w.h && !w.v) w.b = 50; buzz(); drawTexts(); buildSheet(); }; g.appendChild(b);
    });
    B.appendChild(g);
    if (w.s !== 'none') {
      const snap = v => Math.abs(v) <= 3 ? 0 : v;
      B.appendChild(pctSlider('Bend', w.b, v => { w.b = snap(v); liveTexts(true); }));
      B.appendChild(pctSlider('Horizontal distortion', w.h, v => { w.h = snap(v); liveTexts(true); }));
      B.appendChild(pctSlider('Vertical distortion', w.v, v => { w.v = snap(v); liveTexts(true); }));
    }
  },
  layers(B) { layersBody(B, false); }
};
/* Layers (Hale 2026-12-31): one list for photos, videos, texts and stickers; any of them can go
   above or below any other. Top of the list = in front. */
function layersBody(B, inSwap) {
  if (inSwap) { const h = mk('div', 'lyhd'); h.textContent = 'Layers'; B.appendChild(h); }
  const { rects } = layoutRects(); const seq = layerSeq(rects);
  if (!seq.length) { const n = mk('div', 'hint2'); n.textContent = 'Add a text first. Each text is its own layer.'; B.appendChild(n); return; }
  const L = mk('div', 'layers'); const N = seq.length;
  const move = (k, d) => e => {
    e.stopPropagation(); const st = S.texts[S.sel];
    seq.forEach((q, n) => { (q.it || q.t).z = n; }); const a = seq[k], b = seq[k + d]; (a.it || a.t).z = k + d; (b.it || b.t).z = k;
    S.zSet = true; S.texts.sort((x, y) => x.z - y.z); S.sel = st ? S.texts.indexOf(st) : -1;
    buzz(); drawBoard(); invalidateSample(); buildSheet();
  };
  for (let k = N - 1; k >= 0; k--) {
    const q = seq[k];
    if (q.t) {
      const t = q.t, i = S.texts.indexOf(t); const r = mk('div', 'ly' + (i === S.sel ? ' on' : ''));
      const b = mk('b'); if (t.stk) { b.textContent = (stkOf(t) || {}).name || 'Sticker'; } else { b.textContent = t.text.replace(/\s+/g, ' ').trim() || ' '; b.style.fontFamily = fontOf(t.font).fam; b.style.fontWeight = fontOf(t.font).w; } r.appendChild(b);
      // duplicate: an exact copy at the same spot, placed right on top of this layer (Hale 2026-12-08)
      const cp = mk('button', 'dup', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>'); cp.setAttribute('aria-label', 'Duplicate');
      cp.onclick = e => { e.stopPropagation(); const c = JSON.parse(JSON.stringify(t)); c.z = tzOf(t) + 0.5; S.texts.splice(i + 1, 0, c); S.sel = i + 1; buzz(); note('Duplicated'); drawBoard(); buildSheet(); };
      r.appendChild(cp); r.onclick = () => { S.sel = i; drawTexts(); buildSheet(); };
      lyArrows(r, k, N, move); L.appendChild(r);
    } else {
      const it = q.it, i = q.i; const r = mk('div', 'ly lyph' + (i === itemSel ? ' on' : ''));
      const th = mk('i', 'lyth'); const src = (it.pv && it.pv.src) || (it.media && it.media.src) || ''; if (src) th.style.backgroundImage = `url("${src}")`; r.appendChild(th);
      const b = mk('b'); b.textContent = (it.kind === 'vid' ? 'Video ' : 'Photo ') + (i + 1) + (S.mode === 'slides' ? ' · slide ' + ((it.slide || 0) + 1) : ''); r.appendChild(b);
      lyArrows(r, k, N, move); L.appendChild(r);
    }
  }
  B.appendChild(L);
  const h = mk('div', 'hint2'); h.textContent = 'The top of the list sits in front. Use the arrows to move a photo, video, text or sticker forward or back.'; B.appendChild(h);
}
function lyArrows(r, k, N, move) {
  const up = mk('button', null, '▲'); up.disabled = k === N - 1; up.setAttribute('aria-label', 'Bring forward');
  const dn = mk('button', null, '▼'); dn.disabled = k === 0; dn.setAttribute('aria-label', 'Send backward');
  up.onclick = move(k, 1); dn.onclick = move(k, -1); r.appendChild(up); r.appendChild(dn);
}
function pctSlider(name, val, fn) {
  const l = slider(name, -100, 100, val || 0, v => { o.textContent = v + '%'; fn(v); }); const o = mk('em', 'pct'); o.textContent = (val || 0) + '%'; l.appendChild(o); l.classList.add('wl');
  l.querySelector('input').addEventListener('change', e => { if (Math.abs(+e.target.value) <= 3) { e.target.value = 0; o.textContent = '0%'; } }); return l;
}
function warpIcon(c, k) { // small picture of the warp: a box with three lines, bent
  const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); const hw = 26, hh = 13, b = k === 'none' ? 0 : 0.6;
  const pt = (u, v) => { const p = k === 'none' ? [u * hw, v * hh] : warpPoint(k, b, 0, 0, u, v, hw, hh); return [p[0] + c.width / 2, p[1] + c.height / 2]; };
  const line = (fu, n) => { x.beginPath(); for (let i = 0; i <= n; i++) { const p = fu(i / n); i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } };
  x.lineJoin = 'round'; x.strokeStyle = '#0E0E0E'; x.lineWidth = 2.2;
  x.beginPath(); const N = 24; const ring = [];
  for (let i = 0; i <= N; i++) ring.push(pt(i / N * 2 - 1, -1)); for (let i = 0; i <= N; i++) ring.push(pt(1, i / N * 2 - 1));
  for (let i = N; i >= 0; i--) ring.push(pt(i / N * 2 - 1, 1)); for (let i = N; i >= 0; i--) ring.push(pt(-1, i / N * 2 - 1));
  ring.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fillStyle = '#CDB088'; x.fill(); x.stroke();
  x.lineWidth = 1.4; [-0.4, 0.1, 0.55].forEach(v => { line(f => pt(-0.7 + 1.4 * f, v), 16); x.stroke(); });
}

/* ---------- text tools ---------- */
const TDEF = { font: 'classic', color: '#FFFFFF', style: 'plain', size: 8, boxAuto: true, boxColor: '#000000' };
function curText() { const t = S.sel >= 0 ? S.texts[S.sel] : null; return t && !t.stk ? t : null; }
function slideInView() {
  if (S.mode !== 'slides') return -1;
  if (pagerOn()) return clamp(S.page || 0, 0, S.slides - 1);
  if (S.view.z <= 1.01) return 0;
  const r = $('#stage').getBoundingClientRect(); const p = toLogical(r.left + r.width / 2, r.top + r.height / 2);
  return clamp(Math.floor(p.x / LOGICAL), 0, S.slides - 1);
}
function addText(str) {
  const { W } = canvasSize(); const s = slideInView();
  const x = s >= 0 ? (s + 0.5) * LOGICAL / W : 0.5; let y = 0.5;
  // texts added one after another step down a little so they don't sit exactly on top of each other
  for (let k = 0; k < 8 && S.texts.some(o => Math.abs(o.x - x) < 0.02 && Math.abs(o.y - y) < 0.02); k++) y = 0.5 + (k % 2 ? -1 : 1) * 0.1 * Math.ceil((k + 1) / 2);
  const t = Object.assign({}, TDEF, { text: str, x, y });
  S.texts.push(t); S.sel = S.texts.length - 1; refreshAuto(t); drawTexts(); return t;
}
function setT(k, v) { const t = curText(); TDEF[k] = v; if (t) { t[k] = v; if (k !== 'boxColor') refreshAuto(t); drawTexts(); } }
function syncSwapSheet() { if (sheetName === 'swap') buildSheet(); }
function syncTextSheet() { if (sheetName === 'text' || sheetName === 'move' || sheetName === 'stickers') buildSheet(); }
function buildTextSheet(B) {
  const t = curText(); const src = t || TDEF;
  const row = mk('div', 'tedit'); const ta = mk('textarea'); ta.placeholder = 'Type your text (Enter for a new line)'; ta.value = t ? t.text : '';
  const add = mk('button', 'pill', t ? '+ New' : 'Add');
  ta.oninput = () => { const c = curText(); if (c) { c.text = ta.value || ' '; refreshAuto(c); liveTexts(true); refreshFontPreviews(); } };
  add.onclick = () => {
    if (curText()) { S.sel = -1; drawTexts(); buildSheet(); setTimeout(() => $('#sheetBody textarea').focus(), 50); return; }
    const v = ta.value.trim(); if (!v) { ta.focus(); note('Type something first'); return; }
    // Hale 2026-12-08: after Add the field is empty and ready for the next text (no need to tap + New).
    // The sheet is not rebuilt, so the keyboard stays open on iPhone.
    addText(ta.value.replace(/\s+$/, '')); S.sel = -1; drawTexts(); buzz(); note('Text added');
    ta.value = ''; ta.focus();
  };
  row.appendChild(ta); row.appendChild(add); B.appendChild(row);
  const st = mk('div', 'styles');
  STYLES.forEach(s => { const b = mk('button', 'pill soft' + (src.style === s[0] ? ' on' : ''), s[1]); b.onclick = () => { setT('style', s[0]); buildSheet(); }; st.appendChild(b); });
  B.appendChild(st);
  B.appendChild(lbl('Font'));
  const fr = mk('div', 'fonts');
  FONTS.forEach(f => {
    const b = mk('button', 'fnt' + (src.font === f.id ? ' on' : '')); const pb = mk('b'); pb.style.fontFamily = f.fam; pb.style.fontWeight = f.w; pb.dataset.prev = '1';
    pb.textContent = 'Scrlaj 123'; const sm = mk('small'); sm.textContent = f.name; b.appendChild(pb); b.appendChild(sm);
    b.onclick = () => { setT('font', f.id); buildSheet(); }; fr.appendChild(b);
  });
  B.appendChild(fr); requestAnimationFrame(fitFontPreviews); if (document.fonts) document.fonts.ready.then(fitFontPreviews); setTimeout(fitFontPreviews, 300); setTimeout(fitFontPreviews, 1200);
  B.appendChild(lbl('Text colour'));
  const bgUrl = behindUrl(t);
  const g1 = mk('div', 'swatches');
  PALETTE.forEach(c => {
    const look = Object.assign({}, src, { color: c }); if (look.boxAuto !== false) look.autoColor = autoPick(look, t);
    g1.appendChild(swatch(look, bgUrl, src.color.toUpperCase() === c, () => { setT('color', c); buildSheet(); }));
  });
  B.appendChild(g1);
  if (src.style !== 'plain') {
    B.appendChild(lbl(src.style === 'box' ? 'Box colour' : 'Border colour'));
    const g2 = mk('div', 'swatches');
    const autoLook = Object.assign({}, src, { boxAuto: true, autoColor: autoPick(src, t) });
    const a = swatch(autoLook, bgUrl, src.boxAuto !== false, () => { setT('boxAuto', true); buildSheet(); }); a.classList.add('auto'); g2.appendChild(a);
    PALETTE.forEach(c => {
      const look = Object.assign({}, src, { boxAuto: false, boxColor: c });
      g2.appendChild(swatch(look, bgUrl, src.boxAuto === false && src.boxColor.toUpperCase() === c, () => { const x = curText(); TDEF.boxAuto = false; TDEF.boxColor = c; if (x) { x.boxAuto = false; x.boxColor = c; drawTexts(); } buildSheet(); }));
    });
    B.appendChild(g2);
  }
  if (t) { const d = mk('div', 'qline'); const del = mk('button', 'pill danger', 'Delete this text'); del.onclick = () => { S.texts.splice(S.sel, 1); S.sel = -1; drawTexts(); buildSheet(); }; d.appendChild(del); B.appendChild(d); }
  else { const n = mk('div', 'hint2'); n.textContent = 'Tip: drag text anywhere (even across slides). Pull the corner dot or pinch to resize. Tap a text twice to edit it.'; B.appendChild(n); }
  if (!t && !S.texts.length) { const x = $('#sheetBody textarea'); if (x && sheetName === 'text') try { x.focus({ preventScroll: true }); } catch (e) { x.focus(); } }
}
function previewWord() { const t = curText(); const s = t ? t.text.split('\n')[0].trim() : ''; return s ? (s.length > 12 ? s.slice(0, 11) + '…' : s) : 'Aa'; }
function refreshFontPreviews() { }
/* font buttons always preview "Scrlaj 123", shrunk until it fits inside its button */
const fitFontMemo = new Map(); // preview size per font + room, so reopening the sheet skips the measuring loop
function fitFontPreviews() {
  $$('#sheetBody .fnt b').forEach(b => {
    const box = b.parentNode; const room = box.clientWidth - 24 - 8; if (room <= 0) return;
    const key = b.style.fontFamily + b.style.fontWeight + '|' + room + '|' + (document.fonts ? document.fonts.status : '');
    const hit = fitFontMemo.get(key); if (hit) { if (b.style.fontSize !== hit + 'px') b.style.fontSize = hit + 'px'; return; }
    const cs = getComputedStyle(box); const r = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 8;
    let px = 18; b.style.fontSize = px + 'px';
    while (px > 9 && b.getBoundingClientRect().width > r) { px -= 0.5; b.style.fontSize = px + 'px'; }
    fitFontMemo.set(key, px);
  });
}
function swatch(look, bgUrl, on, fn) {
  const b = mk('button', 'sw' + (on ? ' on' : '')); if (bgUrl) b.style.backgroundImage = `url("${bgUrl}")`; else b.style.background = S.bg;
  const s = mk('span'); s.textContent = 'Aa'; styleTextEl(s, look, 17); s.style.fontSize = '17px';
  b.appendChild(s); b.onclick = fn; return b;
}

/* ---------- colour maths + AUTO box/border colour ---------- */
function rgbOf(hex) { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function lum(c) { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function sat(c) { const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; }
function autoPick(t, real) {
  const bg = behindColor(real || t); const tc = rgbOf(t.color); let best = PALETTE[1], bs = -1e9;
  PALETTE.forEach(hex => {
    const c = rgbOf(hex); let s;
    if (t.style === 'border') { s = 2 * Math.min(contrast(c, tc), 8) / 8 + 0.6 * Math.min(contrast(c, bg), 6) / 6 - 0.4 * sat(c); } // outline: stand apart from the letters first
    else { const ct = contrast(c, tc); s = 2 * Math.min(ct, 7) / 7 + (ct < 4.5 ? -2 : 0) + 0.5 * Math.min(contrast(c, bg), 4) / 4 - 0.35 * sat(c); }
    if (s > bs) { bs = s; best = hex; }
  });
  return best;
}
function refreshAuto(t) { if (t && !t.stk && t.boxAuto !== false && t.style !== 'plain') t.autoColor = autoPick(t, t); }
// low resolution picture of the board (no text) used for colour sampling and swatch backgrounds
let sampleC = null;
function invalidateSample() { sampleC = null; }
function sampleCanvas() {
  if (sampleC) return sampleC;
  const { W, H } = canvasSize(); const e = 360 / Math.max(W / Math.max(1, S.mode === 'slides' ? S.slides : 1), H);
  const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(W * e)); c.height = Math.max(4, Math.round(H * e));
  const x = c.getContext('2d');
  try { drawScene(x, { e, ox: 0, W, H, noText: true, src: it => previewSource(it) }); } catch (er) { hlog('sample draw ' + er); }
  sampleC = { c, e, ok: true }; return sampleC;
}
function previewSource(it) {
  if (it.kind === 'img') return it.media.complete && it.media.naturalWidth ? it.media : null;
  if (!HOST && it.media.readyState >= 2) return it.media;
  return it.pv && it.pv.complete && it.pv.naturalWidth ? it.pv : null;
}
function textRectLogical(t) {
  const { W, H } = canvasSize(); const c = document.createElement('canvas').getContext('2d'); const m = measureText(c, t, t.size * 10);
  return { x: t.x * W - m.w / 2, y: t.y * H - m.h / 2, w: m.w, h: m.h };
}
function behindColor(t) {
  try {
    if (!t || t.x == null) return rgbOf(S.bg);
    const s = sampleCanvas(); const r = textRectLogical(t);
    const x0 = clamp(Math.floor(r.x * s.e), 0, s.c.width - 1), y0 = clamp(Math.floor(r.y * s.e), 0, s.c.height - 1);
    const w = clamp(Math.ceil(r.w * s.e), 1, s.c.width - x0), h = clamp(Math.ceil(r.h * s.e), 1, s.c.height - y0);
    const d = s.c.getContext('2d').getImageData(x0, y0, w, h).data; let R = 0, Gg = 0, Bb = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { R += d[i]; Gg += d[i + 1]; Bb += d[i + 2]; n++; }
    return n ? [R / n, Gg / n, Bb / n] : rgbOf(S.bg);
  } catch (e) { return [128, 128, 128]; }
}
function behindUrl(t) {
  try {
    const s = sampleCanvas(); const { W, H } = canvasSize(); const cx = (t ? t.x : (slideInView() >= 0 ? (slideInView() + 0.5) * LOGICAL / W : 0.5)) * W, cy = (t ? t.y : 0.5) * H;
    const w = 260, h = 208; const c = document.createElement('canvas'); c.width = 90; c.height = 72;
    c.getContext('2d').drawImage(s.c, (cx - w / 2) * s.e, (cy - h / 2) * s.e, w * s.e, h * s.e, 0, 0, 90, 72);
    return c.toDataURL('image/jpeg', 0.8);
  } catch (e) { return ''; }
}

$('#shuffleBtn').onclick = () => { randomize(); note(S.mode === 'slides' ? 'New layouts — slide order stays' : 'Shuffled'); };
