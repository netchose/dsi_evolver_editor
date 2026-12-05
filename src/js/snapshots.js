/* Evolver Web Editor — snapshots.js
 * Snapshots: versions of a program kept in the browser, to compare and go back while you program a sound.
 * Button "◫ Snapshots" in the program bar opens a floating panel that stays open (no backdrop), so you can
 * keep turning knobs. "+ Snapshot" stores the editor content; a click on a row recalls it (and sends it to the
 * Evolver when Live is on). Each row shows how many parameters differ from the editor right now.
 * Each Evolver (tab) has its own snapshots. Stored in localStorage under its own key (not in the editor state);
 * Export / Import move them as JSON.
 */
'use strict';

const SNAP_KEY = 'evolverWebEditor.snaps.v1';
// One snapshot: { id, t (ms), label, name, bank, prog, iu (uid of its Evolver), ev (Evolver label), data: 192 values (0–255: some parameters go past 127), seq: sequencer settings }
let snaps = [];
let snapKey = '';                    // what the list shows now: a full redraw only when it changes
let snapRaf = 0;

function loadSnaps(){
  try { const a = JSON.parse(localStorage.getItem(SNAP_KEY) || '[]'); snaps = Array.isArray(a) ? a.filter(validSnap) : []; }
  catch (e) { snaps = []; }
  // snapshots stored before they belonged to an Evolver: give them to the Evolver with that label, else the first one
  snaps.forEach(s => { if (!s.iu) s.iu = (state.instances.find(i => i.label === s.ev) || state.instances[0]).uid; });
}
// the snapshots of an Evolver
const snapsOf = inst => snaps.filter(s => s.iu === inst.uid);
function saveSnaps(){
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(snaps)); return true; }
  catch (e) { log('Snapshots: the browser storage is full, the last change was not saved. Export and delete some snapshots.'); return false; }
}
const validSnap = s => s && typeof s === 'object' && Array.isArray(s.data) && s.data.length === DATA_LEN &&
  s.data.every(v => Number.isInteger(v) && v >= 0 && v <= 255) && Number.isInteger(s.bank) && Number.isInteger(s.prog);
const sameData = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const clone = o => JSON.parse(JSON.stringify(o || {}));
// another window of the editor changed the snapshots: follow it
window.addEventListener('storage', e => { if (e.key === SNAP_KEY){ loadSnaps(); snapKey = ''; renderSnaps(); } });

// differences between a snapshot and the editor: parameter names, then the number of sequencer steps
function snapDiff(s, data){
  const names = [];
  let steps = 0;
  for (let i = 0; i < DATA_LEN; i++) if (s.data[i] !== data[i]){ if (i < 128) names.push(P[i] ? P[i].name : '#' + i); else steps++; }
  return { n: names.length + steps, names, steps };
}

// snapshots the list shows: those of the current program location, or all of them
function shownSnaps(){
  const inst = cur();
  const mine = snapsOf(inst);
  const all = state.snapAll ? mine : mine.filter(s => s.bank === inst.bank && s.prog === inst.prog);
  return all.slice().sort((a, b) => b.t - a.t);
}

function takeSnap(){
  const inst = cur();
  const n = snapsOf(inst).filter(s => s.bank === inst.bank && s.prog === inst.prog).length + 1;
  const s = { id: uid(), t: Date.now(), label: 'Snap ' + n, name: inst.name, bank: inst.bank, prog: inst.prog,
              iu: inst.uid, ev: inst.label, data: inst.data.slice(), seq: clone(inst.seq) };
  snaps.push(s);
  if (!saveSnaps()){ snaps.pop(); return; }
  inst._snapWork = null;           // the edit is safe in a snapshot now
  log(`Snapshot "${s.label}" of ${locName(s.bank, s.prog)} ${s.name || ''} stored in the browser.`);
  renderSnaps(true);
}

// Recall: the editor takes the snapshot. An edit that is in no snapshot is kept first as "Last edit",
// so you can always get back to what you were doing.
function recallSnap(s){
  const inst = cur();
  const kept = snapsOf(inst).some(x => sameData(x.data, inst.data)) || (inst._snapWork && sameData(inst._snapWork.data, inst.data));
  if (!kept) inst._snapWork = { data: inst.data.slice(), name: inst.name, seq: clone(inst.seq) };
  applySnap(inst, s);
  log(`${inst.label}: snapshot "${s.label || 'last edit'}" recalled${live() && outFor(inst) ? ' and sent to the edit buffer' : ''}.`);
}
function applySnap(inst, s){
  inst.data = s.data.slice();
  inst.name = s.name || '';
  inst.seq = Object.assign(newSeqUi(), clone(s.seq));
  refreshAll(); renderProgBar(); renderTabs(); save();
  if (live() && outFor(inst)) send(inst, editDump(inst));
  renderSnaps(true);
}
async function deleteSnap(s){
  if (!await confirmBox(`Delete the snapshot "${s.label}" (${locName(s.bank, s.prog)} ${s.name || ''})? It cannot be undone, unless you exported it.`)) return;
  snaps = snaps.filter(x => x !== s);
  saveSnaps(); renderSnaps(true);
}

// JSON file: { app, kind, version, snapshots: [...] }. Export writes the snapshots the list shows.
function exportSnaps(){
  const list = shownSnaps();
  if (!list.length){ log('Snapshots: nothing to export.'); return; }
  const json = JSON.stringify({ app: 'Evolver Web Editor', kind: 'snapshots', version: 1, snapshots: list }, null, 1);
  const inst = cur(), day = new Date().toISOString().slice(0, 10);
  const a = h('a', { href: URL.createObjectURL(new Blob([json], { type: 'application/json' })),
                     download: `evolver-snapshots-${inst.label.replace(/[^w-]+/g, '_')}-${state.snapAll ? 'all' : locName(inst.bank, inst.prog)}-${day}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  log(`Snapshots: ${list.length} exported.`);
}
// Import: the snapshots of the file go to the current Evolver.
function importSnaps(text){
  const inst = cur();
  let list;
  try { const o = JSON.parse(text); list = Array.isArray(o) ? o : o.snapshots; } catch (e) { list = null; }
  if (!Array.isArray(list)){ log('Snapshots: this file is not a snapshot export.'); return; }
  const ok = list.filter(validSnap), have = new Set(snapsOf(inst).map(s => s.id));
  let added = 0;
  ok.forEach(s => {
    if (s.id && have.has(s.id)) return;
    snaps.push({ id: s.id && !snaps.some(x => x.id === s.id) ? s.id : uid(), t: +s.t || Date.now(), label: String(s.label || 'Imported').slice(0, 40), name: String(s.name || '').slice(0, 16),
                 bank: s.bank & 3, prog: s.prog & 127, iu: inst.uid, ev: inst.label, data: s.data.slice(), seq: s.seq && typeof s.seq === 'object' ? s.seq : {} });
    added++;
  });
  saveSnaps(); renderSnaps(true);
  log(`Snapshots: ${added} imported into ${inst.label}${ok.length - added ? `, ${ok.length - added} already here` : ''}${list.length - ok.length ? `, ${list.length - ok.length} invalid` : ''}.`);
}

/* ------------------------- panel ------------------------- */
function buildSnaps(){
  loadSnaps();
  const p = $('#snappanel');
  $('#sClose').onclick = () => toggleSnaps(false);
  $('#sTake').onclick = takeSnap;
  $('#sExport').onclick = exportSnaps;
  $('#sImport').onclick = () => $('#sFile').click();
  $('#sFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) f.text().then(importSnaps); e.target.value = ''; });
  $('#sScope').value = state.snapAll ? 'all' : 'prog';
  $('#sScope').addEventListener('change', e => { state.snapAll = e.target.value === 'all'; save(); renderSnaps(true); });
  // drag the panel by its title bar; the position is kept
  $('#sHead').addEventListener('pointerdown', e => {
    if (e.target.closest('button, select')) return;
    const r = p.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = ev => placeSnaps(ev.clientX - dx, ev.clientY - dy);
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); save(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
    e.preventDefault();
  });
  addEventListener('resize', () => { if (!p.hidden && state.snapPos) placeSnaps(state.snapPos.x, state.snapPos.y); });
  if (state.snapOpen) toggleSnaps(true);
}
function placeSnaps(x, y){
  const p = $('#snappanel'), r = p.getBoundingClientRect();
  x = Math.max(0, Math.min(innerWidth - r.width, x)); y = Math.max(0, Math.min(innerHeight - 40, y));
  p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.right = 'auto';
  state.snapPos = { x, y };
}
function toggleSnaps(open = $('#snappanel').hidden){
  const p = $('#snappanel');
  p.hidden = !open; state.snapOpen = open; save();
  $('#btnSnap').classList.toggle('on', open);
  if (open){ if (state.snapPos) placeSnaps(state.snapPos.x, state.snapPos.y); renderSnaps(true); }
}

// The editor changed (a knob, a dump, another Evolver…): redraw on the next frame
function snapChanged(){
  if ($('#snappanel').hidden || snapRaf) return;
  snapRaf = requestAnimationFrame(() => { snapRaf = 0; renderSnaps(); });
}
const fmtTime = t => {
  const d = new Date(t), now = new Date();
  const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : d.toLocaleDateString([], { day: '2-digit', month: '2-digit' }) + ' ' + hm;
};
function diffBadge(s, data){
  const d = snapDiff(s, data);
  const tip = d.n ? 'Differs from the editor: ' + d.names.slice(0, 12).join(', ') + (d.names.length > 12 ? ` and ${d.names.length - 12} more` : '') +
                    (d.steps ? `${d.names.length ? ', ' : ''}${d.steps} sequencer step${d.steps > 1 ? 's' : ''}` : '') : 'Same as the editor';
  return { cls: d.n ? 'sdiff' : 'sdiff same', text: d.n ? `${d.n} ≠` : '= editor', tip, same: !d.n };
}
// full: rebuild the rows; otherwise only the difference badges, unless what the list shows has changed
function renderSnaps(full = false){
  if ($('#snappanel').hidden) return;
  const inst = cur(), list = shownSnaps();
  const key = [inst.uid, inst.bank, inst.prog, state.snapAll, snapsOf(inst).length, !!inst._snapWork].join();
  $('#sWhere').textContent = `${inst.label} · ` + (state.snapAll ? `${snapsOf(inst).length} snapshots` : `${locName(inst.bank, inst.prog)} ${inst.name || ''}`);
  $('#sScope').options[0].textContent = 'This program (' + locName(inst.bank, inst.prog) + ')';
  if (!full && key === snapKey){
    document.querySelectorAll('#sList .srow').forEach(r => {
      const s = r._snap, b = diffBadge(s, inst.data), el = r.querySelector('.sdiff');
      el.className = b.cls; el.textContent = b.text; el.title = b.tip; r.classList.toggle('on', b.same);
    });
    return;
  }
  snapKey = key;
  const box = $('#sList'); box.textContent = '';
  const row = (s, kids, onclick) => {
    const b = diffBadge(s, inst.data);
    const r = h('div', { class: 'srow' + (b.same ? ' on' : ''), onclick }, ...kids, h('span', { class: b.cls, title: b.tip }, b.text));
    r._snap = s;
    return r;
  };
  if (inst._snapWork) box.append(row(inst._snapWork, [
    h('span', { class: 'snum' }, '↩'), h('span', { class: 'slab work', title: 'What you were editing before the last recall: it was in no snapshot' }, 'Last edit (not stored)')],
    () => applySnap(inst, inst._snapWork)));
  list.forEach((s, i) => {
    const lab = h('input', { type: 'text', class: 'slab', value: s.label, maxlength: 40, spellcheck: 'false', title: 'Snapshot name: click to rename',
      onclick: e => e.stopPropagation(),
      onchange: e => { s.label = e.target.value.trim() || s.label; e.target.value = s.label; saveSnaps(); } });
    const where = state.snapAll || s.bank !== inst.bank || s.prog !== inst.prog
      ? h('span', { class: 'sloc', }, locName(s.bank, s.prog) + ' ' + (s.name || '')) : null;
    box.append(row(s, [
      h('span', { class: 'snum' }, list.length - i), lab, where,
      h('span', { class: 'stime', title: new Date(s.t).toLocaleString() }, fmtTime(s.t)),
      h('button', { class: 'sdel', title: 'Delete this snapshot', onclick: e => { e.stopPropagation(); deleteSnap(s); } }, '×')],
      () => recallSnap(s)));
  });
  if (!list.length && !inst._snapWork) box.append(h('div', { class: 'hint sempty' },
    state.snapAll ? `No snapshot of ${inst.label} yet.` : 'No snapshot of this program yet. Press "+ Snapshot" to keep the current version, then keep editing.'));
}
