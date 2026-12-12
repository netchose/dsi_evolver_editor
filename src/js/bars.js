/* Evolver Web Editor — bars.js
 * Top bars and tabs: the log line, Evolver tabs, the MIDI / channel bar, the program bar,
 * port conflict warning, view switching and the UI size.
 */
'use strict';

const BANKS = ['A', 'B', 'C', 'D'];
const locName = (b, p) => BANKS[b] + String(p + 1).padStart(3, '0');
function log(msg){ $('#log').innerHTML = `<b>${new Date().toLocaleTimeString()}</b>  ${msg.replace(/</g, '&lt;')}`; }

function renderTabs(){
  const t = $('#tabs'); t.textContent = '';
  state.instances.forEach((inst, i) => {
    t.append(h('button', { class: i === state.active ? 'on' : '', title: inst.name || '', onclick: () => activate(i) },
      h('span', { class: 'dot' + (inst.ident ? ' ok' : '') }), inst.label));
  });
  t.append(h('button', { title: 'Add an Evolver', onclick: () => { state.instances.push(newInstance(state.instances.length + 1)); activate(state.instances.length - 1); } }, '+'));
}
function activate(i){
  state.active = i; save();
  renderTabs(); renderInstBar(); renderProgBar(); refreshAll(); checkConflicts(); refreshLibrary(); renderSnaps(true);
}
function fillPorts(sel, map, id, name){
  sel.textContent = '';
  sel.append(h('option', { value: '' }, '— none —'));
  const found = resolvePort(map, id, name);
  if (midi) for (const p of map.values()) sel.append(h('option', { value: p.id }, p.name + (p.state === 'disconnected' ? ' (off)' : '')));
  if (!found && name) sel.append(h('option', { value: '__missing' }, name + ' (missing)'));
  sel.value = found ? found.id : name ? '__missing' : '';
}
function renderInstBar(){
  const inst = cur();
  $('#instLabel').value = inst.label;
  fillPorts($('#inSel'), midi ? midi.inputs : new Map(), inst.inId, inst.inName);
  fillPorts($('#outSel'), midi ? midi.outputs : new Map(), inst.outId, inst.outName);
  $('#chSel').value = inst.ch;
  renderIdent();
  const cs = $('#copySel'); cs.textContent = '';
  cs.append(h('option', { value: '' }, 'Copy to…'));
  state.instances.forEach((o, i) => { if (i !== state.active) cs.append(h('option', { value: i }, o.label)); });
}
function renderIdent(){
  const inst = cur(), b = $('#ident');
  if (inst.ident){ b.textContent = 'Evolver ✓'; b.className = 'badge ok'; b.title = 'Identity reply bytes: ' + inst.ident.map(x => x.toString(16).padStart(2, '0')).join(' '); }
  else { b.textContent = outFor(inst) ? 'no answer yet' : 'not connected'; b.className = 'badge'; b.title = ''; }
}
function renderProgBar(){
  const inst = cur();
  $('#progLoc').textContent = locName(inst.bank, inst.prog);
  if (document.activeElement !== $('#progName')) $('#progName').value = inst.name;
  $('#bankSel').value = inst.bank; $('#progSel').value = inst.prog;
  snapChanged();                      // the snapshots panel follows the program location
}
function checkConflicts(){
  const w = $('#warn'), msgs = [];
  if (midi){
    const byOut = new Map(), byIn = new Map();
    state.instances.forEach(i => {
      const o = outFor(i), n = inFor(i);
      if (o) byOut.set(o.id, [...(byOut.get(o.id) || []), i.label]);
      if (n) byIn.set(n.id, [...(byIn.get(n.id) || []), i.label]);
    });
    byOut.forEach((l, id) => { if (l.length > 1) msgs.push(`${l.join(' & ')} share the MIDI Out "${midi.outputs.get(id).name}": SysEx has no device ID, so both Evolvers would receive every dump.`); });
    byIn.forEach((l, id) => { if (l.length > 1) msgs.push(`${l.join(' & ')} share the MIDI In "${midi.inputs.get(id).name}": replies can't be told apart.`); });
  }
  w.textContent = msgs.join('  ');
  w.classList.toggle('show', msgs.length > 0);
}
function setView(v){
  state.view = v; save();
  $('#editor').hidden = v !== 'prog'; $('#seqview').hidden = v !== 'seq'; $('#libview').hidden = v !== 'lib'; $('#waveview').hidden = v !== 'wave';
  if (v === 'wave') renderWave(); else waveToggle(false);
  if (v === 'lib') refreshLibrary();
  document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
}
function applyUi(){ document.documentElement.style.setProperty('--ui', state.ui || 1.5); }
