/* ---------- undo (Hale 2026-12-30): every mode ----------
   Watches the editing state; each finished change (finger up, slider let go, tool tap)
   becomes one step. Items keep their identity (their tiles and media), only their
   plain fields are copied. History resets when the mode changes. */
const UNDO_SKIP = new Set(['view', 'sel', 'pq', 'vq', 'page', 'stTarget', 'bgTarget', 'addTo', 'items']);
const UNDO_MAX = 40;
let undoStack = [], undoCur = null, undoSig = '', undoMode = '', undoLock = false, unDown = 0;
function unClone(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(unClone);
  if (Object.getPrototypeOf(v) !== Object.prototype) return v; // DOM, images, files: shared
  const o = {}; for (const k in v) o[k] = unClone(v[k]); return o;
}
function unItem(it) { const o = {}; for (const k in it) { const v = it[k]; if (v === null || typeof v !== 'object' || Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) o[k] = unClone(v); } return o; }
function unSnap() {
  const s = { items: S.items.map(it => [it, unItem(it)]), keys: {} };
  for (const k in S) if (!UNDO_SKIP.has(k)) s.keys[k] = unClone(S[k]);
  return s;
}
function unSigOf(s) {
  return JSON.stringify([s.items.map(p => p[1]), s.keys], (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype) ? '#' : v);
}
function unBtn() { const b = $('#undoBtn'); if (b) b.disabled = !undoStack.length; }
function unReset() { undoStack = []; undoCur = unSnap(); undoSig = unSigOf(undoCur); undoMode = S.mode; unBtn(); }
function unTick() {
  if (undoLock || !onEdit || busyNow || P.size || unDown) return;
  if (S.mode !== undoMode || !undoCur) { unReset(); return; }
  const s = unSnap(); const g = unSigOf(s);
  if (g === undoSig) return;
  undoStack.push(undoCur); if (undoStack.length > UNDO_MAX) undoStack.shift();
  undoCur = s; undoSig = g; unBtn();
}
function unRestore(s) {
  for (const k in S) if (!UNDO_SKIP.has(k) && !(k in s.keys)) delete S[k];
  for (const k in s.keys) S[k] = unClone(s.keys[k]);
  S.items = s.items.map(([it, f]) => { for (const k in f) it[k] = unClone(f[k]); return it; });
  S.sel = -1; itemSel = -1;
}
function undo() {
  if (!undoStack.length || busyNow) return;
  undoLock = true;
  const s = undoStack.pop(); unRestore(s); undoCur = s; undoSig = unSigOf(unSnap());
  try { drawBoard(); drawTexts(); if (sheetName) buildSheet(); } catch (e) { hlog('undo ' + e); }
  undoLock = false; unBtn(); buzz && buzz(); note('Undone', 900);
}
(function () {
  const b = $('#undoBtn'); if (b) b.onclick = undo;
  setInterval(unTick, 350);
  document.addEventListener('pointerdown', () => { unDown++; }, true);
  const up = () => { unDown = 0; }; document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
  // a fresh project (start screen, new mode) starts a fresh history
  const intro = () => { undoCur = null; undoStack = []; unBtn(); };
  ['#introCollage', '#introSlides', '#introSticker'].forEach(q => { const e = $(q); if (e) e.addEventListener('click', intro, true); });
})();
