/* Evolver Web Editor — midi.js
 * Web MIDI: port lookup, sending (with a throttled queue for live edits), the requests
 * the editor makes (identify, edit buffer, program, names, write) and the handling of what the Evolver sends back.
 */
'use strict';

let midi = null;
function resolvePort(map, id, name){
  if (!midi) return null;
  if (id && map.has(id)) return map.get(id);
  if (name) for (const p of map.values()) if (p.name === name) return p;
  return null;
}
const outFor = inst => midi && resolvePort(midi.outputs, inst.outId, inst.outName);
const inFor  = inst => midi && resolvePort(midi.inputs, inst.inId, inst.inName);

async function initMIDI(){
  const st = $('#midiStatus');
  if (!navigator.requestMIDIAccess){ st.textContent = 'Web MIDI not available — open this file in Chrome or Edge.'; st.className = 'err'; return; }
  try { midi = await navigator.requestMIDIAccess({ sysex: true }); }
  catch (e){
    st.textContent = location.protocol === 'file:'
      ? 'SysEx is blocked for local files — open the page via http://localhost (run start-editor.bat).'
      : 'MIDI/SysEx access refused — allow it in the site settings (padlock icon) and reload.';
    st.className = 'err'; return;
  }
  midi.onstatechange = () => { bindInputs(); renderInstBar(); renderTabs(); checkConflicts(); };
  bindInputs(); renderInstBar(); renderTabs(); checkConflicts();
  st.textContent = `MIDI: ${midi.inputs.size} in / ${midi.outputs.size} out`; st.className = '';
  state.instances.forEach(i => { if (outFor(i)) identify(i); });
}
function bindInputs(){ for (const inp of midi.inputs.values()) inp.onmidimessage = e => onMessage(inp, e.data); }

function send(inst, bytes){
  const o = outFor(inst);
  if (!o) return false;
  try { o.send(bytes); } catch (e) { log(`${inst.label}: send failed (${e.message})`); return false; }
  if (inst === cur()) blink('#ledOut');
  return true;
}
function needOut(inst){
  if (outFor(inst)) return true;
  log(`${inst.label}: choose a MIDI Out port first.`);
  return false;
}
function blink(sel){ const l = $(sel); l.classList.add('on'); clearTimeout(l._t); l._t = setTimeout(() => l.classList.remove('on'), 60); }

// throttled live parameter sending, per instance
function queueSend(inst, type, idx, v){
  (inst._q ||= new Map()).set(type * 256 + idx, [type, idx, v]);
  if (inst._t) return;
  inst._t = setTimeout(() => {
    inst._t = null;
    for (const [t, i, val] of inst._q.values()) send(inst, [...HDR, t, i, ...nib(val), 0xF7]);
    inst._q.clear();
  }, 12);
}

/* ------------------------- requests ------------------------- */
function identify(inst){ inst.ident = null; if (inst === cur()) renderIdent(); send(inst, [0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7]); }
function requestEdit(inst){
  if (!needOut(inst)) return;
  inst._wantName = true;
  send(inst, [...HDR, T.REQ_EDIT, 0xF7]);
  send(inst, [...HDR, T.REQ_MAIN, 0xF7]);       // -> current bank/program -> name
}
function getProgram(inst, bank, prog){
  if (!needOut(inst)) return;
  const ch = inst.ch - 1;
  send(inst, [0xB0 | ch, 32, bank]);
  send(inst, [0xC0 | ch, prog]);
  inst.bank = bank; inst.prog = prog; inst.name = '';
  renderProgBar();
  setTimeout(() => {
    send(inst, [...HDR, T.REQ_EDIT, 0xF7]);
    send(inst, [...HDR, T.REQ_NAME, bank, prog, 0xF7]);
  }, 150);
}
function sendEdit(inst){ if (needOut(inst) && send(inst, editDump(inst))) log(`${inst.label}: edit buffer sent.`); }
function writeProgram(inst, bank, prog){
  if (!needOut(inst)) return;
  send(inst, [...HDR, T.PROG_DUMP, bank, prog, ...pack(inst.data), 0xF7]);
  setTimeout(() => send(inst, [...HDR, T.NAME_DUMP, bank, prog, ...nameBytes(inst.name), 0xF7]), 80);
  inst.bank = bank; inst.prog = prog; inst.names[bank][prog] = inst.name; renderProgBar(); save();
  if (inst === cur()) { libSetName(bank, prog, inst.name); libMark(); }
  log(`${inst.label}: written to ${locName(bank, prog)}.`);
}

/* ------------------------- incoming ------------------------- */
function onMessage(inp, d){
  const targets = state.instances.filter(i => inFor(i) === inp);
  if (!targets.length) return;
  if (targets.includes(cur())) blink('#ledIn');
  for (const inst of targets) handle(inst, d);
}
function handle(inst, d){
  if (d[0] !== 0xF0) return;
  if (d[1] === 0x7E && d[3] === 0x06 && d[4] === 0x02){           // identity reply
    if (d[5] === 0x01 && d[6] === 0x20){
      inst.ident = Array.from(d.slice(7, d.length - 1));
      if (inst === cur()) renderIdent();
      renderTabs();
      log(`${inst.label}: Evolver answered on this port pair.`);
    }
    return;
  }
  if (d[1] !== 0x01 || d[2] !== 0x20) return;
  const body = d.slice(5, d.length - 1);
  switch (d[4]){
    case T.PARAM:     setParam(inst, body[0], body[1] | (body[2] << 4), false); break;
    case T.SEQ_PARAM: setStep(inst, body[0], body[1] | (body[2] << 4), false); break;
    case T.MAIN_PARAM: if (inst._main && body[0] < 15){ inst._main[body[0]] = body[1] | (body[2] << 4); if (inst === gInst) renderGlobal(); } break;
    case T.WAVE_DUMP: waveReceived(inst, body); break;
    case T.EDIT_DUMP: loadData(inst, unpack(body), 'edit buffer received'); break;
    case T.PROG_DUMP: inst.bank = body[0]; inst.prog = body[1]; loadData(inst, unpack(body.slice(2)), `program ${locName(body[0], body[1])} received`); break;
    case T.MAIN_DUMP: {
      const v = i => body[2 * i] | (body[2 * i + 1] << 4);
      inst.prog = v(0); inst.bank = v(1);
      inst._main = Array.from({ length: 15 }, (_, i) => v(i));
      if (inst === gInst) renderGlobal();
      if (inst._wantName){ inst._wantName = false; send(inst, [...HDR, T.REQ_NAME, inst.bank, inst.prog, 0xF7]); }
      if (inst === cur()) renderProgBar();
      save(); break;
    }
    case T.NAME_DUMP: {
      const [b, pr] = body, nm = String.fromCharCode(...body.slice(2, 18)).replace(/\0/g, '').trimEnd();
      if (b > 3 || pr > 127) break;
      inst.names[b][pr] = nm;
      if (inst === cur()) libSetName(b, pr, nm);
      if (b === inst.bank && pr === inst.prog){
        inst.name = nm;
        if (inst === cur()) renderProgBar();
        renderTabs();
      }
      nameQueueAdvance(inst, b, pr);
      save(); break;
    }
  }
}
function loadData(inst, arr, what){
  if (arr.length < DATA_LEN){ log(`${inst.label}: short dump (${arr.length} bytes) ignored.`); return; }
  inst.data = arr.slice(0, DATA_LEN);
  if (inst === cur()) refreshAll();
  save();
  if (what) log(`${inst.label}: ${what}.`);
}
