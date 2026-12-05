/* Evolver Web Editor — library.js
 * Library view: names of the 4 x 128 programs, read from the Evolver one request at a time,
 * cached per Evolver. Click a name to select it, double-click to load it.
 */
'use strict';

const libRows = [[], [], [], []];
let libFilter = '';
function buildLibrary(){
  const v = $('#libview');
  const prog = h('span', { id: 'libProgress', class: 'hint' });
  const filter = h('input', { type: 'text', placeholder: 'filter names…', id: 'libFilter',
    oninput: e => { libFilter = e.target.value.toLowerCase(); applyLibFilter(); } });
  v.append(h('div', { class: 'libbar' },
    h('button', { onclick: () => readNames(cur(), [0, 1, 2, 3]) }, 'Read all names'),
    ['A', 'B', 'C', 'D'].map((b, i) => h('button', { onclick: () => readNames(cur(), [i]) }, 'Bank ' + b)),
    h('button', { class: 'warn', onclick: () => stopNames(cur()) }, 'Stop'),
    prog, h('span', { style: 'flex:1' }), filter,
    h('span', { class: 'hint' }, 'Click = select · double-click = load into the editor')));
  const grid = h('div', { class: 'libgrid' });
  for (let b = 0; b < 4; b++){
    const list = h('div', { class: 'liblist' });
    for (let p = 0; p < 128; p++){
      const nm = h('span', { class: 'nm' });
      const row = h('div', { class: 'librow', onclick: () => { cur().bank = b; cur().prog = p; renderProgBar(); libMark(); save(); },
        ondblclick: () => { getProgram(cur(), b, p); libMark(); } }, h('span', { class: 'loc' }, locName(b, p)), nm);
      row._nm = nm; libRows[b][p] = row; list.append(row);
    }
    grid.append(h('div', { class: 'libcol' }, h('div', { class: 'libhead' }, 'Bank ' + BANKS[b]), list));
  }
  v.append(grid);
}
function libSetName(b, p, nm){
  const r = libRows[b][p]; if (!r) return;
  r._nm.textContent = nm || ''; r.classList.toggle('unknown', nm == null);
  if (libFilter) r.hidden = !(nm || '').toLowerCase().includes(libFilter) && !locName(b, p).toLowerCase().includes(libFilter);
}
function libMark(){
  const inst = cur();
  libRows.forEach((col, b) => col.forEach((r, p) => r.classList.toggle('cur', b === inst.bank && p === inst.prog)));
}
function applyLibFilter(){ const inst = cur(); for (let b = 0; b < 4; b++) for (let p = 0; p < 128; p++) libSetName(b, p, inst.names[b][p]); }
function refreshLibrary(){
  if (!libRows[0].length) return;
  applyLibFilter(); libMark(); libProgress(cur());
}
function libProgress(inst){
  if (inst !== cur() || !$('#libProgress')) return;
  const q = inst._nq;
  $('#libProgress').textContent = q ? `reading ${q.done}/${q.total}…` :
    `${inst.names.reduce((n, b) => n + b.filter(x => x != null).length, 0)}/512 names known`;
}
// one request at a time, next one on reply (or after a timeout)
function readNames(inst, banks){
  if (!needOut(inst)) return;
  const list = []; banks.forEach(b => { for (let p = 0; p < 128; p++) list.push([b, p]); });
  inst._nq = { list, done: 0, total: list.length, cur: null, timer: null, misses: 0 };
  nameQueueNext(inst);
}
function nameQueueNext(inst){
  const q = inst._nq; if (!q) return;
  clearTimeout(q.timer);
  if (!q.list.length){
    inst._nq = null; libProgress(inst);
    log(`${inst.label}: names read${q.misses ? ` (${q.misses} without answer)` : ''}.`);
    return;
  }
  q.cur = q.list.shift();
  send(inst, [...HDR, T.REQ_NAME, q.cur[0], q.cur[1], 0xF7]);
  q.timer = setTimeout(() => { q.misses++; q.done++; nameQueueNext(inst); }, 400);
  libProgress(inst);
}
function nameQueueAdvance(inst, b, p){
  const q = inst._nq;
  if (!q || !q.cur || q.cur[0] !== b || q.cur[1] !== p) return;
  q.done++; clearTimeout(q.timer);
  setTimeout(() => nameQueueNext(inst), 5);
}
function stopNames(inst){ if (inst._nq){ clearTimeout(inst._nq.timer); inst._nq = null; libProgress(inst); log(`${inst.label}: reading stopped.`); } }
