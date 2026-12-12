/* Evolver Web Editor — main.js
 * Wiring and start-up: connects the bar buttons and fields to their actions,
 * then builds the views and starts Web MIDI. Loaded last: every other file only declares things.
 */
'use strict';

function wire(){
  for (let c = 1; c <= 16; c++) $('#chSel').append(h('option', { value: c }, c));
  BANKS.forEach((b, i) => $('#bankSel').append(h('option', { value: i }, b)));
  for (let p = 0; p < 128; p++) $('#progSel').append(h('option', { value: p }, String(p + 1).padStart(3, '0')));

  document.querySelectorAll('#views button').forEach(b => b.onclick = () => setView(b.dataset.v));
  $('#uiSize').value = state.ui || 1.5;
  $('#uiSize').addEventListener('change', e => { state.ui = +e.target.value; applyUi(); save(); });
  $('#instLabel').addEventListener('input', e => { cur().label = e.target.value || 'Evolver'; renderTabs(); save(); });
  const portPick = (sel, map, idKey, nameKey) => sel.addEventListener('change', e => {
    const inst = cur(), v = e.target.value;
    if (v === '__missing') return;
    const p = v && map().get(v);
    inst[idKey] = p ? p.id : ''; inst[nameKey] = p ? p.name : '';
    inst.ident = null; save(); renderIdent(); renderTabs(); checkConflicts();
    if (outFor(inst) && inFor(inst)) identify(inst);
  });
  portPick($('#inSel'), () => midi.inputs, 'inId', 'inName');
  portPick($('#outSel'), () => midi.outputs, 'outId', 'outName');
  $('#chSel').addEventListener('change', e => { cur().ch = +e.target.value; save(); });
  $('#btnIdent').onclick = () => { if (needOut(cur())) identify(cur()); };
  $('#btnGlobal').onclick = openGlobal;
  $('#gClose').onclick = closeGlobal;
  $('#gReload').onclick = () => { gInst._main = null; renderGlobal(); requestMain(gInst); };
  $('#gmodal').addEventListener('pointerdown', e => { if (e.target.id === 'gmodal') closeGlobal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && gInst) closeGlobal(); if (e.key === 'Escape' && cInst) closeChord(true); });
  $('#cCancel').onclick = () => closeChord(false);
  $('#cOk').onclick = () => closeChord(true);
  $('#cmodal').addEventListener('pointerdown', e => { if (e.target.id === 'cmodal') closeChord(true); });
  $('#cPlay').addEventListener('pointerdown', () => { if (cInst) send(cInst, [0x90 | (cInst.ch - 1), 48, 100]); });
  const cOff = () => { if (cInst) send(cInst, [0x80 | (cInst.ch - 1), 48, 0]); };
  $('#cPlay').addEventListener('pointerup', cOff);
  $('#cPlay').addEventListener('pointerleave', e => { if (e.buttons) cOff(); });
  $('#btnRemove').onclick = async () => {
    if (state.instances.length < 2){ log('Keep at least one Evolver.'); return; }
    const ns = snapsOf(cur()).length;
    if (!await confirmBox(`Remove "${cur().label}" from the editor? (Nothing is changed on the synth.)` +
      (ns ? ` Its ${ns} snapshot${ns > 1 ? 's are' : ' is'} deleted too: export ${ns > 1 ? 'them' : 'it'} first to keep ${ns > 1 ? 'them' : 'it'}.` : ''))) return;
    snaps = snaps.filter(s => s.iu !== cur().uid); saveSnaps();
    state.instances.splice(state.active, 1); activate(Math.max(0, state.active - 1));
  };

  $('#progName').addEventListener('input', e => { cur().name = e.target.value; renderTabs(); save(); });
  $('#btnGet').onclick = () => getProgram(cur(), +$('#bankSel').value, +$('#progSel').value);
  // step through the 512 programs, wrapping across banks (A128 + 1 = B001, A001 − 1 = D128)
  const stepProg = d => { const inst = cur(), n = (inst.bank * 128 + inst.prog + d + 512) % 512; getProgram(inst, n >> 7, n & 127); };
  $('#btnPrev').onclick = () => stepProg(-1);
  $('#btnNext').onclick = () => stepProg(1);
  $('#btnReceive').onclick = () => requestEdit(cur());
  $('#btnSend').onclick = () => sendEdit(cur());
  $('#btnWrite').onclick = () => { if (needOut(cur())) openWrite(cur()); };
  const noteOn = () => { const i = cur(); send(i, [0x90 | (i.ch - 1), 48, 100]); };
  const noteOff = () => { const i = cur(); send(i, [0x80 | (i.ch - 1), 48, 0]); };
  $('#btnRun').onclick = () => startStop(cur());
  $('#btnNote').addEventListener('pointerdown', noteOn);
  $('#btnNote').addEventListener('pointerup', noteOff);
  $('#btnNote').addEventListener('pointerleave', e => { if (e.buttons) noteOff(); });

  $('#btnSnap').onclick = () => toggleSnaps();
  $('#btnInit').onclick = async () => {
    const inst = cur();
    if (!await confirmBox(`Replace the editor content of ${inst.label} with a basic patch (1 saw oscillator, filter open, plain VCA)? Nothing is stored on the synth until you Write.`)) return;
    inst.name = 'Init';
    loadData(inst, initData(), 'basic patch loaded');
    renderProgBar(); renderTabs();
    if (live() && outFor(inst)) send(inst, editDump(inst));
  };
  $('#btnLoad').onclick = () => $('#file').click();
  $('#file').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    f.arrayBuffer().then(loadSyx); e.target.value = '';
  });
  $('#btnSave').onclick = saveSyx;
  $('#copySel').addEventListener('change', e => {
    if (e.target.value === '') return;
    const src = cur(), dst = state.instances[+e.target.value];
    dst.data = src.data.slice(); dst.name = src.name;
    const sent = live() && outFor(dst) && send(dst, editDump(dst));
    log(`Copied to ${dst.label}${sent ? ' and sent to its edit buffer' : ' (editor only)'}.`);
    e.target.value = ''; save(); renderTabs();
  });
}

load();
applyUi();
buildEditor();
buildLibrary();
buildGlobal();
buildChord();
buildFm();
buildWave();
buildSnaps();
wire();
setView(state.view || 'prog');
renderTabs(); renderInstBar(); renderProgBar(); refreshAll();
initMIDI();
