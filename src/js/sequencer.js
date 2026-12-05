/* Evolver Web Editor — sequencer.js
 * Sequencer view: the 4 x 16 step grid, the per-step Play / Off / Reset radios,
 * note mode (steps shown as notes for pitch destinations), the shared notes keyboard with Lock, and the dice.
 * Ends with the transport messages (start/stop, reset).
 */
'use strict';

const OSC_FREQ_OF_DEST = { 1: 0, 2: 4, 3: 8, 4: 12, 5: 0 };   // Osc1..4 Freq, Osc All (named from Osc 1)
const DEST_MIDI_NOTE = 70;
// How a track's step values map to pitch, or null when its destination is not a pitch.
// Oscillator: 24 steps = 1 octave, added to the oscillator's Freq. MIDI Note Out: note = value + 1 + master transpose.
function trackPitch(inst, r){
  const d = inst.data[56 + r];
  if (d in OSC_FREQ_OF_DEST) return { base: inst.data[OSC_FREQ_OF_DEST[d]], k: 0.5, name: p => FMT.note(p) };
  if (d === DEST_MIDI_NOTE) return { base: 1 + (inst._main ? inst._main[3] - 36 : 0), k: 1, name: p => NOTE[(p % 12 + 12) % 12] + (Math.floor(p / 12) - 1) };
  return null;
}
const noteTrack = (inst, r) => inst.seq.note[r] ? trackPitch(inst, r) : null;
function stepLabel(inst, r, v){
  if (v === 101) return 'RST';
  if (v === 102) return 'OFF';
  const tp = noteTrack(inst, r); if (!tp) return '' + v;
  const p = tp.base + v * tp.k;
  return tp.name(Math.floor(p)) + (p % 1 ? '+' : '');    // '+' = a quarter tone above
}
// Notes picked on the mini keyboard (shared by every Evolver). Lock only applies when at least one note is picked.
const keyOn = pitch => !(pitch % 1) && state.keys[(pitch % 12 + 12) % 12];
const locked = () => state.lock && state.keys.some(Boolean);
// Nearest value (0–100) whose pitch is one of the picked notes
function snapToScale(inst, tp, pitch){
  let best = 0, bd = Infinity;
  for (let v = 0; v <= 100; v++){
    const p = tp.base + v * tp.k;
    if (!keyOn(p)) continue;
    const dd = Math.abs(p - pitch);
    if (dd < bd){ bd = dd; best = v; }
  }
  return best;
}
// Pitch → step value for a note-mode track: on the scale when Snap is on, otherwise the nearest value
const pitchToValue = (inst, tp, pitch) => locked() ? snapToScale(inst, tp, pitch) : Math.round((pitch - tp.base) / tp.k);
// Step state: Play, Off (rest, Seq 1 only) or Reset (RST, end of this track)
const stepMode = v => v === 101 ? 'reset' : v === 102 ? 'off' : 'play';
function setStepMode(inst, idx, mode){
  const v = inst.data[128 + idx], mem = inst.seq.mem;
  const want = mode === 'reset' ? 101 : mode === 'off' && idx < 16 ? 102 : v <= 100 ? v : (mem[idx] ?? 0);
  if (v <= 100 && want > 100) mem[idx] = v;          // keep the value so that Play brings it back
  if (want <= 100) delete mem[idx];
  setStep(inst, idx, want);
  save();
}
// Die: moves each played step by a random amount. Strength 100 % = fully random (± 1 octave in note mode).
function rollDice(inst, r){
  const s = inst.seq.dice[r] / 100, tp = noteTrack(inst, r), pt = trackPitch(inst, r);
  for (let c = 0; c < 16; c++){
    const idx = r * 16 + c, v = inst.data[128 + idx];
    if (v > 100) continue;
    const u = Math.random() * 2 - 1;
    const nv = tp ? pitchToValue(inst, tp, tp.base + v * tp.k + u * 12 * s)
             : s >= 1 ? Math.round(Math.random() * 100) : v + Math.round(u * s * 100);
    const cl = Math.max(0, Math.min(100, nv));
    setStep(inst, idx, pt && locked() ? snapToScale(inst, pt, pt.base + cl * pt.k) : cl);
  }
}

// The 4 x 16 grid. Drag to draw values; the radio above each step sets the whole column to Play / Off / Reset.
function SEQ(){
  const box = h('div', { class: 'seq' });
  // note bar: mini keyboard (the notes the pitch tracks may use, shared by every Evolver), Lock, and scale presets that fill it
  const updNotes = () => seqUiUpdaters.forEach(f => f());
  const setKeys = k => { state.keys = k; save(); updNotes(); };
  const kb = h('div', { class: 'mkb', title: 'Click the notes the pitch tracks may use (shared by every Evolver)' });
  const keyEls = [];
  [0, 2, 4, 5, 7, 9, 11].forEach((pc, i) => keyEls[pc] = h('button', { class: 'wk', style: `left:${i * 1.25}rem` }));
  [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]].forEach(([pc, x]) => keyEls[pc] = h('button', { class: 'bk', style: `left:${x * 1.25 - 0.4}rem` }));
  keyEls.forEach((el, pc) => {
    el.title = NOTE[pc];
    el.onclick = () => setKeys(state.keys.map((on, i) => i === pc ? !on : on));
    kb.append(el);
  });
  let presetRoot = 0;
  const rootSel = h('select', { title: 'Root of the scale preset', onchange: e => {
    presetRoot = +e.target.value; if (+scaleSel.value >= 0) fillScale(); } }, NOTE.map((n, i) => h('option', { value: i }, n)));
  const scaleSel = h('select', { title: 'Scale preset: picks its notes on the keyboard', onchange: () => { if (+scaleSel.value >= 0) fillScale(); } },
    h('option', { value: -1 }, 'Custom'), SCALES.map(([n], i) => h('option', { value: i }, n)));
  const fillScale = () => { const deg = SCALES[+scaleSel.value][1];
    setKeys(Array.from({ length: 12 }, (_, pc) => deg.includes(((pc - presetRoot) % 12 + 12) % 12))); };
  const lockBtn = h('button', { class: 'lockbtn', onclick: () => { state.lock = !state.lock; save(); updNotes(); } });
  seqUiUpdaters.push(() => {
    keyEls.forEach((el, pc) => el.classList.toggle('on', !!state.keys[pc]));
    // show the preset that matches the picked notes (current root first), or Custom
    const same = (deg, root) => state.keys.every((on, pc) => on === deg.includes(((pc - root) % 12 + 12) % 12));
    let si = -1;
    for (const root of [presetRoot, ...Array.from({ length: 12 }, (_, i) => i)]){
      si = SCALES.findIndex(([, deg]) => same(deg, root));
      if (si >= 0){ presetRoot = root; break; }
    }
    rootSel.value = presetRoot; scaleSel.value = si;
    const on = state.lock;
    lockBtn.classList.toggle('on', on); lockBtn.textContent = on ? '🔒' : '🔓';
    lockBtn.title = on ? 'Lock on: the pitch tracks only land on the picked notes (drawing, wheel, die)' : 'Lock off: the pitch tracks take any value';
    kb.classList.toggle('unlocked', !on);
  });
  box.append(h('div', { class: 'seqtools' }, h('span', { class: 'kl' }, 'Notes'), kb, lockBtn, rootSel, scaleSel));

  // step numbers
  box.append(h('div', { class: 'seqrow' }, h('div', { class: 'seqside' }),
    h('div', { class: 'stepgrid' }, Array.from({ length: 16 }, (_, c) => h('div', { class: 'snum' }, c + 1)))));

  const opts = [['play', '▶', 'Play: this step is played'],
                ['off', '∅', 'Off: rest on this step (Seq 1 only, all tracks follow it)'],
                ['reset', '↺', 'Reset: this track restarts here (RST)']];
  const relabel = [];
  for (let r = 0; r < 4; r++){
    const cells = h('div', { class: 'cells' });
    const cellUpd = [], radUpd = [];
    // Play / (Off) / Reset radio above each step of this track; Off only exists on Seq 1
    const radios = h('div', { class: 'stepgrid' }, Array.from({ length: 16 }, (_, c) => {
      const mine = opts.filter(([m]) => r === 0 || m !== 'off');
      const btns = mine.map(([m, t, tip]) => h('button', { class: 'm-' + m, title: `Seq ${r + 1} step ${c + 1} — ${tip}`,
        onclick: () => setStepMode(cur(), r * 16 + c, m) }, t));
      radUpd[c] = v => { const st = stepMode(v); btns.forEach((b, i) => b.classList.toggle('on', mine[i][0] === st)); };
      return h('div', { class: 'radio3' }, btns);
    }));
    // steps after the first RST of a row are not played: show them dimmed
    const dimRow = () => {
      const d = cur().data; let ended = false;
      [...cells.children].forEach((el, c) => { el.classList.toggle('after', ended); if (d[128 + r * 16 + c] === 101) ended = true; });
    };
    for (let c = 0; c < 16; c++){
      const idx = r * 16 + c;
      const fill = h('div', { class: 'fill' }), lab = h('span');
      const cell = h('div', { class: 'cell', title: `Seq ${r + 1} step ${c + 1}\nDrag to draw, wheel to adjust` + (r === 0 ? ', Shift+click: Off' : '') + ', Ctrl+click: Reset' }, fill, lab);
      cells.append(cell);
      cellUpd[c] = () => {
        const v = cur().data[128 + idx];
        cell.classList.toggle('rst', v === 101); cell.classList.toggle('off', v === 102);
        cell.classList.toggle('rest', r > 0 && cur().data[128 + c] === 102);   // Seq 1 rests on this step
        fill.style.height = v <= 100 ? v + '%' : '0';
        lab.textContent = stepLabel(cur(), r, v);
      };
      stepUpdaters[idx] = () => {
        cellUpd[c]();
        dimRow(); radUpd[c](cur().data[128 + idx]);
        if (r === 0) for (let k = 1; k < 4; k++) relabel[k]?.(c);
      };
    }
    relabel[r] = c => c == null ? cellUpd.forEach(f => f()) : cellUpd[c]();
    let painting = false;
    const paint = e => {
      const rc = cells.getBoundingClientRect();
      const c = Math.floor((e.clientX - rc.left) / rc.width * 16); if (c < 0 || c > 15) return;
      const idx = r * 16 + c;
      if (cur().data[128 + idx] > 100) return;          // Off / Reset steps are changed with the radio
      let v = Math.max(0, Math.min(100, Math.round((1 - (e.clientY - rc.top) / rc.height) * 100)));
      const tp = trackPitch(cur(), r);
      if (tp && locked()) v = snapToScale(cur(), tp, tp.base + v * tp.k);
      setStep(cur(), idx, v);
    };
    const colAt = e => { const rc = cells.getBoundingClientRect(), c = Math.floor((e.clientX - rc.left) / rc.width * 16); return c < 0 || c > 15 ? -1 : c; };
    cells.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      // Shift+click: toggle Off (Seq 1 only) · Ctrl+click: toggle Reset
      if (e.shiftKey || e.ctrlKey || e.metaKey){
        const c = colAt(e); if (c < 0) return;
        const mode = e.ctrlKey || e.metaKey ? 'reset' : 'off';
        if (mode === 'off' && r > 0) return;
        const idx = r * 16 + c;
        setStepMode(cur(), idx, stepMode(cur().data[128 + idx]) === mode ? 'play' : mode);
        return;
      }
      painting = true; cells.setPointerCapture(e.pointerId); paint(e);
    });
    cells.addEventListener('pointermove', e => { if (painting) paint(e); });
    cells.addEventListener('pointerup', () => painting = false);
    cells.addEventListener('pointercancel', () => painting = false);
    cells.addEventListener('contextmenu', e => { if (e.ctrlKey) e.preventDefault(); });   // macOS Ctrl+click
    // wheel over a step: ±1 (Shift ±10); on a pitch track ±1 semitone (Shift ±1 octave), on the scale when Snap is on
    let wacc = 0;
    cells.addEventListener('wheel', e => {
      e.preventDefault();
      wacc += e.deltaY;
      if (Math.abs(wacc) < 50) return;
      const dir = wacc < 0 ? 1 : -1; wacc = 0;
      const c = colAt(e); if (c < 0) return;
      const inst = cur(), idx = r * 16 + c, v = inst.data[128 + idx];
      if (v > 100) return;
      const tp = trackPitch(inst, r);
      let nv;
      if (tp && locked()){
        const ok = x => keyOn(tp.base + x * tp.k);
        if (e.shiftKey) nv = v + dir * 12 / tp.k;
        else { nv = v + dir; while (nv >= 0 && nv <= 100 && !ok(nv)) nv += dir; }
        if (nv < 0 || nv > 100) return;
        if (!ok(nv)) nv = snapToScale(inst, tp, tp.base + nv * tp.k);
      } else if (tp && inst.seq.note[r]) nv = v + dir * (e.shiftKey ? 12 : 1) / tp.k;
      else nv = v + dir * (e.shiftKey ? 10 : 1);
      setStep(inst, idx, Math.max(0, Math.min(100, Math.round(nv))));
    }, { passive: false });

    // track controls: note mode, die + strength
    const noteBtn = h('button', { class: 'notebtn', onclick: () => {
      const inst = cur(); if (!trackPitch(inst, r)) return;
      inst.seq.note[r] = !inst.seq.note[r]; save(); updTrack();
    } }, '♪');
    const str = h('input', { type: 'range', min: 0, max: 100, step: 5, class: 'dstr',
      oninput: e => { cur().seq.dice[r] = +e.target.value; save(); updTrack(); } });
    const pct = h('span', { class: 'dpct' });
    // lowest note of the track (value 0) = the oscillator's Freq; the wheel moves it
    const low = h('div', { class: 'dpct lowlab' });
    low.addEventListener('wheel', e => {
      const d = cur().data[56 + r]; if (!(d in OSC_FREQ_OF_DEST)) return;
      e.preventDefault(); const id = OSC_FREQ_OF_DEST[d];
      setParam(cur(), id, cur().data[id] + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 12 : 1));
    }, { passive: false });
    const dieBtn = h('button', { class: 'diebtn', onclick: () => rollDice(cur(), r) }, '🎲');
    const updTrack = () => {
      const inst = cur(), tp = trackPitch(inst, r), on = inst.seq.note[r] && !!tp;
      noteBtn.classList.toggle('on', on); noteBtn.disabled = !tp;
      noteBtn.title = tp ? `Note mode ${on ? 'on' : 'off'}: show the steps as note names` :
        'Note mode needs an Osc Freq or MIDI Note Out destination';
      str.value = inst.seq.dice[r]; pct.textContent = inst.seq.dice[r] + '%';
      const d = inst.data[56 + r];
      low.textContent = tp ? '↓' + tp.name(tp.base) : '';
      low.title = !tp ? '' : d in OSC_FREQ_OF_DEST
        ? `Lowest note of Seq ${r + 1} (step value 0) = ${P[OSC_FREQ_OF_DEST[d]].name} (${tp.name(tp.base)}). The sequence plays upwards from it.\nWheel to move it by a semitone, Shift+wheel by an octave.`
        : `Lowest note of Seq ${r + 1} (step value 0) = MIDI note 1 + master transpose (${tp.name(tp.base)}).`;
      const tipD = `Randomise Seq ${r + 1} — strength ${inst.seq.dice[r]} %` + (on ? ' (100 % = ± 1 octave)' : ' (100 % = fully random)');
      dieBtn.title = tipD; str.title = tipD;
      relabel[r]();
    };
    seqUiUpdaters.push(updTrack);
    reg(56 + r, updTrack);
    [0, 4, 8, 12].forEach(id => reg(id, updTrack));     // the oscillator Freq moves the note names
    const side = h('div', { class: 'seqside' }, h('div', { class: 'slab' }, 'Seq ' + (r + 1)), S(56 + r, 'Destination'),
      h('div', { class: 'trkctl' }, h('div', { class: 'dcol' }, noteBtn, low), h('div', { class: 'dice' }, dieBtn, h('div', { class: 'dcol' }, str, pct))));
    box.append(h('div', { class: 'seqrow' }, side, h('div', { class: 'trkgrid' }, radios, cells)));
  }
  box.append(h('div', { class: 'hint' }, 'Drag across the steps to draw, or use the mouse wheel on a step (Shift = ×10, or an octave on a note track). Shift+click a step toggles Off (Seq 1), Ctrl+click toggles Reset. Above each step: ▶ Play · ∅ Off (rest, Seq 1 only) · ↺ Reset (this track restarts there). ♪ shows a pitch track as notes. Notes: click the keys of the mini keyboard to pick the notes the pitch tracks may use (shared by every Evolver, the scale menus fill it); with 🔒 on, every pitch track (Osc Freq, MIDI Note Out) only lands on those notes when drawing, using the wheel or rolling the die. ↓ = lowest note of the track (the oscillator Freq; wheel to move it); 🎲 randomises the track, the slider sets how far. Steps after a Reset are greyed out (not played).'));
  return box;
}


/* ------------------------- transport ------------------------- */
function startStop(inst){ if (needOut(inst)) send(inst, [...HDR, T.START_STOP, 0xF7]); }
function seqReset(inst){ if (needOut(inst)) send(inst, [...HDR, T.RESET, 0xF7]); }
