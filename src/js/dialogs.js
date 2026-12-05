/* Evolver Web Editor — dialogs.js
 * Dialogs: Write (choose where to store the program), the confirm box,
 * and the Global popup for the Evolver's Main parameters.
 */
'use strict';

// Write dialog: choose the destination (default = the program loaded) and the name; shows what will be replaced
function openWrite(inst){
  const wb = $('#wBank'), wp = $('#wProg'), info = $('#wInfo'), nm = $('#wName');
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const fillProgs = b => {
    wp.textContent = '';
    for (let p = 0; p < 128; p++){
      const n = inst.names[b][p];
      wp.append(h('option', { value: p }, String(p + 1).padStart(3, '0') + (n != null ? '  ' + (n.trim() || '(empty name)') : '')));
    }
  };
  const upd = () => {
    const b = +wb.value, p = +wp.value, there = inst.names[b][p], same = b === inst.bank && p === inst.prog;
    info.innerHTML = same
      ? `<span class="bad">This is the program you started from (${locName(b, p)}): its original will be replaced.</span>`
      : `The original at ${locName(inst.bank, inst.prog)} stays unchanged. ` +
        (there != null ? `<span class="bad">${locName(b, p)} currently holds <b>${esc(there.trim() || '(empty name)')}</b>, which will be replaced.</span>`
                       : `${locName(b, p)}: name unknown (read the names in the Library view to see what is stored there). It will be replaced.`);
    $('#wOk').textContent = 'Write to ' + locName(b, p);
  };
  wb.textContent = ''; BANKS.forEach((n, i) => wb.append(h('option', { value: i }, n)));
  wb.value = inst.bank; fillProgs(inst.bank); wp.value = inst.prog;
  nm.value = inst.name;
  wb.onchange = () => { const keep = wp.value; fillProgs(+wb.value); wp.value = keep; upd(); };
  wp.onchange = upd;
  upd();
  const m = $('#wmodal'); m.hidden = false; wp.focus();
  const close = ok => {
    m.hidden = true; m.onkeydown = null;
    if (!ok) return;
    if (nm.value !== inst.name){ inst.name = nm.value; renderTabs(); }
    writeProgram(inst, +wb.value, +wp.value);
  };
  $('#wOk').onclick = () => close(true); $('#wCancel').onclick = () => close(false);
  m.onkeydown = e => { if (e.key === 'Escape') close(false); if (e.key === 'Enter' && e.target.tagName !== 'SELECT') close(true); };
}
function confirmBox(text){
  return new Promise(res => {
    $('#modalText').textContent = text; $('#modal').hidden = false;
    const close = v => { $('#modal').hidden = true; $('#modalYes').onclick = $('#modalNo').onclick = null; res(v); };
    $('#modalYes').onclick = () => close(true); $('#modalNo').onclick = () => close(false);
  });
}

/* ------------------------- Global (Main) parameters popup ------------------------- */
let gInst = null;               // instance shown in the popup, null when closed
const gCtl = new Map();         // main param id -> update fn
function buildGlobal(){
  const body = $('#gBody');
  [1, 2].forEach(row => {
    const grid = h('div', { class: 'ggrid' });
    MAIN.filter(m => m.row === row).forEach(m => {
      const lab = h('span', { class: 'kl', title: `Main param ${m.id}` }, m.name);
      if (m.list || m.opts){
        const opts = m.opts || m.list.map((t, i) => [i, t]);
        const sel = h('select', { title: `${m.name}  •  main param ${m.id}`, onchange: e => setMain(gInst, m.id, +e.target.value) },
          opts.map(([v, t]) => h('option', { value: v }, t)));
        gCtl.set(m.id, v => { sel.value = v; });
        grid.append(h('div', { class: 'grow' }, lab, sel));
      } else {
        // bipolar params (center set) fill from the middle, like a pan control; double-click recenters
        const min = m.min || 0, fmt = m.fmt || (v => '' + v), c = m.center ?? min;
        const pc = v => (v - min) / (m.max - min) * 100 + '%';
        const kv = h('span', { class: 'kv' });
        const show = v => { kv.textContent = fmt(v); rng.style.setProperty('--a', pc(Math.min(c, v))); rng.style.setProperty('--b', pc(Math.max(c, v))); };
        const rng = h('input', { type: 'range', min, max: m.max, step: 1, class: m.center != null ? 'bip' : null,
          title: `${m.name}  •  main param ${m.id}` + (m.center != null ? '\nDouble-click to recenter' : ''),
          oninput: e => { show(+e.target.value); setMain(gInst, m.id, +e.target.value); },
          ondblclick: () => { if (m.center != null){ rng.value = c; show(c); setMain(gInst, m.id, c); } } });
        gCtl.set(m.id, v => { rng.value = v; show(v); });
        grid.append(h('div', { class: 'grow' }, lab, rng, kv));
      }
    });
    body.append(h('h3', {}, `Main row ${row}`), grid);
  });
}
function renderGlobal(){
  const inst = gInst, m = inst._main;
  $('#gTitle').textContent = `Global parameters — ${inst.label}`;
  $('#gmodal').classList.toggle('wait', !m);
  $('#gStatus').textContent = m ? 'Changes are sent to the Evolver at once and kept when it is switched off.'
                                : outFor(inst) ? 'Waiting for the Evolver…' : 'No MIDI Out selected for this Evolver.';
  if (m) gCtl.forEach((f, id) => f(m[id]));
}
function requestMain(inst){ if (needOut(inst)) send(inst, [...HDR, T.REQ_MAIN, 0xF7]); }
function openGlobal(){
  gInst = cur(); gInst._main = null;
  $('#gmodal').hidden = false;
  renderGlobal(); requestMain(gInst);
}
function closeGlobal(){ $('#gmodal').hidden = true; gInst = null; }
function setMain(inst, id, v){
  if (!inst || !inst._main) return;
  inst._main[id] = v;
  queueSend(inst, T.MAIN_PARAM, id, v);
  if (id === 14 && v > 0 && inst.ch !== v){      // keep the editor on the synth's new channel
    inst.ch = v; save();
    if (inst === cur()) $('#chSel').value = v;
    log(`${inst.label}: MIDI channel set to ${v} (editor follows).`);
  }
  if (id === 12 && v !== 1) log(`${inst.label}: MIDI Receive is no longer "All" — the editor may stop reaching this Evolver.`);
}
