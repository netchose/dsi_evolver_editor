/* Evolver Web Editor — chords.js
 * Chord designer popup, in two modes:
 *  - 'osc' (button "♫ Chord…" on the Oscillators panel): tunes Osc 1–4 to one chord.
 *  - 'seq' (button "♫ Chords…" in the Sequencer view): one chord per step. Each sequencer track plays one voice:
 *    Seq n drives Osc n Freq, the oscillator holds the voice's lowest note and each step adds the interval above it.
 * Every click applies at once (and is sent when Live is on); Cancel puts back what was there when the popup opened.
 */
'use strict';

// The grid works like ChordGun: the scale degrees run across, the chord types run down. A chord whose notes are all
// in the scale is lit, and the scale's own triad and seventh on each degree stand out.
// At most 4 notes (one per oscillator), so the 9th chords leave out the 5th. [name, suffix, semitones above the root]
const CHORDS = [
  ['Major', '', [0, 4, 7]], ['Minor', 'm', [0, 3, 7]], ['Power', '5', [0, 7]], ['Sus 2', 'sus2', [0, 2, 7]], ['Sus 4', 'sus4', [0, 5, 7]],
  ['Diminished', 'dim', [0, 3, 6]], ['Augmented', 'aug', [0, 4, 8]], ['Major 6', '6', [0, 4, 7, 9]], ['Minor 6', 'm6', [0, 3, 7, 9]],
  ['Dominant 7', '7', [0, 4, 7, 10]], ['Major 7', 'maj7', [0, 4, 7, 11]], ['Minor 7', 'm7', [0, 3, 7, 10]],
  ['Half-dim 7', 'm7♭5', [0, 3, 6, 10]], ['Dim 7', 'dim7', [0, 3, 6, 9]], ['Minor maj 7', 'mMaj7', [0, 3, 7, 11]],
  ['7 sus 4', '7sus4', [0, 5, 7, 10]], ['Add 9', 'add9', [0, 4, 7, 14]], ['Minor add 9', 'madd9', [0, 3, 7, 14]],
  ['Dominant 9', '9', [0, 4, 10, 14]], ['Major 9', 'maj9', [0, 4, 11, 14]], ['Minor 9', 'm9', [0, 3, 10, 14]]];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const INVERSIONS = ['Root position', '1st inversion', '2nd inversion', '3rd inversion'];
const SPARE = [['bass', 'Bass note one octave below'], ['up', 'Chord notes one octave above'], ['off', 'Silent (level 0)']];
// Popup settings, shared by every Evolver (adv = move to the next step after each chord, sequencer mode)
const newChordUi = () => ({ key: 0, scale: 1, oct: 2, inv: 0, spare: 'bass', bal: true, adv: true });
const pc12 = n => (n % 12 + 12) % 12;
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const SEQ_SPAN = 50;                             // semitones a track can add to its oscillator: step 100 × ½ semitone

let cInst = null;                                // instance being edited, null when the popup is closed
let cMode = 'osc';                               // 'osc' or 'seq'
let cSel = null;                                 // chord picked in the grid: [degree, type]
let cStep = 0;                                   // sequencer mode: the step that the next chord goes to
let cSnap = null;                                // what the popup may change, as it was when it opened (for Cancel)
const cUpd = [];                                 // controls to refresh when the settings change

/* ------------------------- chord maths ------------------------- */
// The chord on a scale degree: root pitch class (may pass 11 for the higher degrees) and its pitch-class set
function chordAt(c, deg, type){
  const root = c.key + SCALES[c.scale][1][deg];
  return { root, pcs: CHORDS[type][2].map(i => pc12(root + i)) };
}
// The scale's own chord on a degree, stacking thirds (7-note scales only): [triad, seventh] as pitch-class sets
function stacked(c, deg){
  const sc = SCALES[c.scale][1]; if (sc.length !== 7) return [];
  const at = k => pc12(c.key + sc[(deg + k) % 7]);
  return [[at(0), at(2), at(4)], [at(0), at(2), at(4), at(6)]];
}
// Name with the bass note after a slash when the voicing is inverted, e.g. "C/E"
const chordName = (c, deg, type) => { const { root } = chordAt(c, deg, type);
  const n = NOTE[pc12(root)] + CHORDS[type][1], v = chordNotes(c, deg, type).filter(x => x != null);
  return c.inv && pc12(v[0]) !== pc12(root) ? n + '/' + NOTE[pc12(v[0])] : n; };
// Osc 1–4 Freq values (0–120, C0–C10) for a chord, lowest first; null = oscillator left silent
function chordNotes(c, deg, type){
  const { root } = chordAt(c, deg, type), iv = CHORDS[type][2];
  const base = c.oct * 12 + root;
  let n = iv.map(i => base + i).sort((a, b) => a - b);
  for (let k = 0; k < c.inv % iv.length; k++){ n[0] += 12; n.sort((a, b) => a - b); }
  const tones = n.slice();
  for (let i = 0; n.length < 4; i++){
    if (c.spare === 'off'){ n.push(null); continue; }
    let x;
    if (c.spare === 'bass' && i === 0) x = n[0] - 12;               // the bass note of the voicing, one octave below
    else { x = tones[(c.spare === 'bass' ? i - 1 : i) % tones.length]; while (x <= Math.max(...n.filter(v => v != null))) x += 12; }
    n.push(x); n = n.filter(v => v != null).sort((a, b) => a - b);
  }
  // keep the whole chord inside C0–C10
  const real = n.filter(v => v != null);
  let shift = 0; while (Math.min(...real) + shift < 0) shift += 12; while (Math.max(...real) + shift > 120) shift -= 12;
  return n.map(v => v == null ? null : v + shift);
}
// The chord the oscillators play now (levels above 0), if the current scale has it
function findChord(inst, c){
  const on = [0, 1, 2, 3].filter(o => inst.data[o * 4 + 3] > 0);
  const pcs = [...new Set(on.map(o => pc12(inst.data[o * 4])))];
  for (let t = 0; t < CHORDS.length; t++)
    for (let d = 0; d < SCALES[c.scale][1].length; d++) if (sameSet(chordAt(c, d, t).pcs, pcs)) return [d, t];
  return null;
}

/* ------------------------- applying ------------------------- */
// Oscillator levels. Without Balance they are left as they are (a level of 0 may be on purpose, with the
// level driven by an LFO, the sequencer or a mod slot); only a spare voice set to Silent is turned off.
// With Balance, every chord voice gets the loudest level already set and the others are silenced.
function setLevels(inst, voices){
  const level = Math.max(...[0, 1, 2, 3].map(o => cSnap.data[o * 4 + 3])) || 80;
  voices.forEach((on, o) => {
    if (!on) setParam(inst, o * 4 + 3, 0);
    else if (state.chord.bal) setParam(inst, o * 4 + 3, level);
  });
  setParam(inst, 65, $('#cSync').checked ? 0 : cSnap.data[65]);
}
// 'osc' mode: the picked chord on the 4 oscillators
function applyChord(inst){
  if (!cSel) return;
  const notes = chordNotes(state.chord, ...cSel);
  notes.forEach((v, o) => { if (v != null) setParam(inst, o * 4, v); });
  setLevels(inst, notes.map(v => v != null));
}
// 'seq' mode: the chord of each step, as stored in inst.seq.chords, written to the 4 tracks.
// A step without a chord holds the one before it (the last one of the sequence before the first chord).
// Steps set to Off or Reset keep their state. Returns the number of steps that were out of range.
function writeSeqChords(inst){
  const ch = inst.seq.chords;
  let held = [...ch].reverse().find(Boolean);
  if (!held) return 0;
  const steps = ch.map(x => {
    if (x) held = x;
    const n = held.notes.slice();
    for (let o = 1; o < 4; o++) if (n[o] == null) n[o] = n[o - 1];   // no silent voice per step: double the voice below
    return n;
  });
  let out = 0;
  for (let o = 0; o < 4; o++){
    const base = Math.min(...steps.map(n => n[o]));
    setParam(inst, 56 + o, o + 1);                   // Seq n Dest = Osc n Freq
    setParam(inst, o * 4, base);                     // the oscillator holds the lowest note of its voice
    steps.forEach((n, s) => {
      const idx = o * 16 + s;
      if (inst.data[128 + idx] > 100) return;        // Off / Reset step
      const v = (n[o] - base) * 2;
      if (v > 100) out++;
      setStep(inst, idx, Math.min(100, v));
    });
    inst.seq.note[o] = true;                         // show the tracks as notes
  }
  setLevels(inst, [true, true, true, true]);
  save(); seqUiUpdaters.forEach(f => f());
  return out;
}
// Sequencer mode: put the picked chord on the current step
function setStepChord(inst, advance){
  const c = state.chord;
  inst.seq.chords[cStep] = { deg: cSel[0], type: cSel[1], key: c.key, scale: c.scale,
                             name: chordName(c, ...cSel), notes: chordNotes(c, ...cSel) };
  const out = writeSeqChords(inst);
  $('#cWarn').textContent = out ? `${out} step value(s) out of range: a voice spans more than ${SEQ_SPAN} semitones. Use a closer voicing or octave.` : '';
  if (advance && c.adv) cStep = (cStep + 1) % 16;
}
// The chord stored on the current step, as a grid selection (only when it was picked in the scale shown)
function stepSel(inst){
  const x = inst.seq.chords[cStep], c = state.chord;
  return x && x.key === c.key && x.scale === c.scale ? [x.deg, x.type] : null;
}
// Click in the grid
function pickChord(d, t){
  cSel = [d, t];
  if (cMode === 'osc') applyChord(cInst);
  else { setStepChord(cInst, true); cSel = stepSel(cInst); }
  renderChord();
}

/* ------------------------- popup ------------------------- */
function buildChord(){
  const c = () => state.chord;
  // an option change re-applies the picked chord (sequencer mode: the chord of the current step)
  const set = (k, v) => { state.chord[k] = v; save();
    if (cSel){ if (cMode === 'osc') applyChord(cInst); else if (cInst.seq.chords[cStep]) setStepChord(cInst, false); }
    renderChord(); };
  const keySel = h('select', { title: 'Key (root of the scale)', onchange: e => { cSel = null; set('key', +e.target.value); } }, NOTE.map((n, i) => h('option', { value: i }, n)));
  const scSel = h('select', { title: 'Scale: sets the degrees across the grid', onchange: e => { cSel = null; set('scale', +e.target.value); } },
    SCALES.map(([n], i) => h('option', { value: i }, n)));
  const octSel = h('select', { title: 'Octave of the chord root on the first degree', onchange: e => set('oct', +e.target.value) },
    range(0, 8).map(o => h('option', { value: o }, 'C' + o)));
  const invSel = h('select', { title: 'Inversion: the lowest notes move up one octave', onchange: e => set('inv', +e.target.value) },
    INVERSIONS.map((n, i) => h('option', { value: i }, n)));
  const spSel = h('select', { title: 'What the oscillators left over by a 2- or 3-note chord play (sequencer: Silent doubles the voice below)', onchange: e => set('spare', e.target.value) },
    SPARE.map(([v, n]) => h('option', { value: v }, n)));
  const bal = h('input', { type: 'checkbox', onchange: e => set('bal', e.target.checked) });
  const sync = h('input', { type: 'checkbox', id: 'cSync', onchange: () => {
    if (cMode === 'osc') applyChord(cInst); else writeSeqChords(cInst); } });
  const adv = h('input', { type: 'checkbox', onchange: e => { state.chord.adv = e.target.checked; save(); } });
  cUpd.push(() => { keySel.value = c().key; scSel.value = c().scale; octSel.value = c().oct; invSel.value = c().inv;
    spSel.value = c().spare; bal.checked = c().bal; adv.checked = c().adv; });
  $('#cTools').append(h('label', {}, 'Key', keySel), h('label', {}, 'Scale', scSel));
  $('#cOpts').append(h('label', {}, 'Octave', octSel), h('label', {}, 'Voicing', invSel), h('label', {}, 'Spare oscillators', spSel),
    h('label', { title: 'Give every chord oscillator the same level (the loudest one already set), and silence the others' }, bal, 'Balance levels'),
    h('label', { id: 'cSyncL', title: 'Osc 2 is synced to Osc 1: the chord cannot be heard while Sync is on' }, sync, 'Turn Osc Sync off'));

  // sequencer mode: one button per step, then the step tools
  const steps = $('#cSteps');
  const stepBtns = range(0, 15).map(s => h('button', { class: 'cstep', onclick: () => { cStep = s; cSel = stepSel(cInst); renderChord(); } }));
  const clear = all => { const ch = cInst.seq.chords;
    if (all) ch.fill(null); else ch[cStep] = null;
    writeSeqChords(cInst); cSel = stepSel(cInst); renderChord(); };
  steps.append(h('div', { class: 'cstepbar' }, stepBtns),
    h('div', { class: 'ctools' },
      h('label', { title: 'After a chord is put on a step, the next step is selected (← → also move)' }, adv, 'Next step after each chord'),
      h('button', { title: 'Remove the chord of the selected step: it holds the chord before it', onclick: () => clear(false) }, 'Clear step'),
      h('button', { title: 'Remove every step chord (the tracks keep their last values)', onclick: () => clear(true) }, 'Clear all'),
      h('span', { class: 'cwarn', id: 'cWarn' })));
  // ← → choose the step (not while a select has the focus)
  document.addEventListener('keydown', e => {
    if (!cInst || cMode !== 'seq' || e.target.tagName === 'SELECT' || !/^Arrow(Left|Right)$/.test(e.key)) return;
    cStep = (cStep + (e.key === 'ArrowLeft' ? 15 : 1)) % 16; cSel = stepSel(cInst); renderChord(); e.preventDefault();
  });
  cUpd.push(() => {
    if (cMode !== 'seq') return;
    const ch = cInst.seq.chords; let held = [...ch].reverse().find(Boolean);
    stepBtns.forEach((b, s) => {
      if (ch[s]) held = ch[s];
      b.className = 'cstep' + (s === cStep ? ' sel' : '') + (ch[s] ? ' set' : '') + (cInst.data[128 + s] > 100 ? ' rest' : '');
      b.textContent = '';
      b.append(h('span', { class: 'n' }, s + 1), h('span', {}, ch[s] ? ch[s].name : held ? held.name : '·'));
      b.title = `Step ${s + 1}: ` + (ch[s] ? ch[s].name + ' — ' + ch[s].notes.filter(v => v != null).map(FMT.note).join(' ')
                                          : held ? `holds ${held.name}` : 'no chord');
    });
  });
}
function renderChord(){
  const c = state.chord, inst = cInst, sc = SCALES[c.scale][1], seq = cMode === 'seq';
  cUpd.forEach(f => f());
  $('#cTitle').textContent = `${seq ? 'Chord sequencer' : 'Chord designer'} — ${inst.label}`;
  $('#cSteps').hidden = !seq;
  // grid: header with the degrees, then one row per chord type
  const g = $('#cGrid'); g.textContent = '';
  g.style.gridTemplateColumns = `auto repeat(${sc.length}, minmax(4.5rem, 1fr))`;
  const inScale = pcs => pcs.every(p => sc.some(d => pc12(c.key + d) === p));
  g.append(h('div'));
  sc.forEach((d, i) => {
    const [tri] = stacked(c, i);
    let num = ROMAN[i];
    if (tri){ const q = CHORDS.findIndex(([, , iv]) => iv.length === 3 && sameSet(iv.map(x => pc12(tri[0] + x)), tri));
      num = q === 1 ? num.toLowerCase() : q === 5 ? num.toLowerCase() + '°' : q === 6 ? num + '+' : num; }
    g.append(h('div', { class: 'ch' }, h('b', {}, num), NOTE[pc12(c.key + d)]));
  });
  CHORDS.forEach(([name], t) => {
    g.append(h('div', { class: 'rl' }, name));
    sc.forEach((_, d) => {
      const { pcs } = chordAt(c, d, t), own = stacked(c, d).some(s => sameSet(s, pcs));
      const sel = cSel && cSel[0] === d && cSel[1] === t;
      const notes = chordNotes(c, d, t).filter(v => v != null).map(FMT.note).join(' ');
      g.append(h('button', { class: (own ? 'dia' : inScale(pcs) ? 'in' : '') + (sel ? ' sel' : ''), title: `${chordName(c, d, t)}  —  ${notes}`,
        onclick: () => pickChord(d, t),
        // double-click closes in oscillator mode only: in sequencer mode its two clicks already fill two steps
        ondblclick: () => { if (!seq) closeChord(true); } }, chordName(c, d, t)));
    });
  });
  // preview: oscillator mode = each oscillator before / with the chord; sequencer mode = the voices of the selected step
  const pv = $('#cPrev'); pv.textContent = '';
  pv.append(h('span'), ...[1, 2, 3, 4].map(n => h('span', { class: 'kl' }, seq ? `Seq ${n} → Osc ${n}` : 'Osc ' + n)));
  if (seq){
    const x = inst.seq.chords[cStep];
    pv.append(h('span', { class: 'kl' }, `Step ${cStep + 1}`),
      ...[0, 1, 2, 3].map(o => h('span', { class: x && x.notes[o] != null ? 'on' : 'mute' }, x && x.notes[o] != null ? FMT.note(x.notes[o]) : '—')));
    $('#cName').textContent = x ? x.name : '—';
  } else {
    const notes = cSel ? chordNotes(c, ...cSel) : [null, null, null, null];
    const now = o => cSnap.data[o * 4 + 3] ? FMT.note(cSnap.data[o * 4]) : '—';
    const nxt = o => !cSel ? '' : notes[o] == null ? '—' : FMT.note(notes[o]);
    pv.append(h('span', { class: 'kl' }, 'Before'), ...[0, 1, 2, 3].map(o => h('span', { class: cSnap.data[o * 4 + 3] ? '' : 'mute' }, now(o))));
    pv.append(h('span', { class: 'kl' }, 'Chord'), ...[0, 1, 2, 3].map(o => h('span', { class: notes[o] == null ? 'mute' : nxt(o) !== now(o) ? 'chg' : 'on' }, nxt(o))));
    $('#cName').textContent = cSel ? chordName(c, ...cSel) : '—';
  }
  $('#cSyncL').hidden = !cSnap.data[65];
  $('#cHint').textContent = seq
    ? 'Pick a step above, then click a chord: it goes on that step and the next step is selected. A step without a chord holds the one before it. '
      + 'The 4 tracks become the 4 voices (Seq n drives Osc n Freq): each oscillator is set to the lowest note of its voice, and the steps add the '
      + `intervals above it (up to ${SEQ_SPAN} semitones). Off and Reset steps are kept. Lit chords use only notes of the scale; the scale's own triads and sevenths are in amber.`
    : 'Click a chord: the oscillators take it at once (Cancel puts them back as they were). Lit chords use only notes of the scale; the '
      + 'scale\'s own triads and sevenths are in amber. The lowest note goes to Osc 1, the highest to Osc 4. Fine tune, shape and glide are not changed.';
}
// Everything the popup can change, so that Cancel can put it back: Osc Freq/Level, Sync, track destinations,
// the 64 steps, and the editor-only step chords and note-mode flags
const CHORD_IDS = [...range(0, 15), 65, ...range(56, 59)];
function openChord(mode){
  cInst = cur(); cMode = mode;
  cSnap = { data: cInst.data.slice(), chords: cInst.seq.chords.slice(), note: cInst.seq.note.slice() };
  $('#cSync').checked = !!cInst.data[65];
  $('#cWarn').textContent = '';
  if (mode === 'seq'){ cStep = 0; cSel = stepSel(cInst); }
  else cSel = findChord(cInst, state.chord);
  $('#cmodal').hidden = false;
  renderChord();
}
function restoreChord(){
  const inst = cInst, d = cSnap.data;
  CHORD_IDS.forEach(id => setParam(inst, id, d[id]));
  if (cMode === 'seq'){
    for (let i = 0; i < 64; i++) setStep(inst, i, d[128 + i]);
    inst.seq.chords = cSnap.chords; inst.seq.note = cSnap.note;
    save(); seqUiUpdaters.forEach(f => f());
  }
}
function closeChord(keep){
  if (!cInst) return;
  if (!keep) restoreChord();
  else if (cMode === 'osc' && cSel) log(`${cInst.label}: oscillators tuned to ${chordName(state.chord, ...cSel)}${live() ? '' : ' (editor only — Live is off, use Send)'}.`);
  else if (cMode === 'seq' && cInst.seq.chords.some(Boolean))
    log(`${cInst.label}: sequencer chords ${cInst.seq.chords.map(x => x ? x.name : '·').join(' ')}${live() ? '' : ' (editor only — Live is off, use Send)'}.`);
  $('#cmodal').hidden = true; cInst = null;
}
