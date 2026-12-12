/* Evolver Web Editor — state.js
 * Editor state: the list of Evolvers (one tab each) with their edit buffer, MIDI ports,
 * program names and sequencer settings, saved to localStorage. Also the settings shared by every
 * Evolver (notes of the sequencer, chord designer, snapshot panel). Keys starting with "_" are never saved.
 */
'use strict';

const STORE_KEY = 'evolverWebEditor.v1';
let state = { active: 0, instances: [] };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const newInstance = n => ({ uid: uid(), label: 'Evolver ' + n, inId:'', inName:'', outId:'', outName:'', ch: 1,
                            data: initData(), name: '', bank: 0, prog: 0, names: [[], [], [], []], seq: newSeqUi() });
// Editor-only sequencer settings (never sent to the Evolver): note mode and die strength per track, scale,
// and the step values hidden by a Reset/Off column, so that Play brings them back.
// chords: the chord designer's chord per step ({ deg, type, key, scale, name, notes } or null), sequencer mode.
const newSeqUi = () => ({ note: [false, false, false, false], dice: [30, 30, 30, 30], mem: {}, chords: Array(16).fill(null) });
function load(){
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (s && Array.isArray(s.instances) && s.instances.length){
      s.instances.forEach(i => { if (!Array.isArray(i.data) || i.data.length !== DATA_LEN) i.data = initData(); if (!Array.isArray(i.names) || i.names.length !== 4) i.names = [[], [], [], []];
        i.seq = Object.assign(newSeqUi(), i.seq || {}); });
      state = s;
    }
  } catch (e) { /* storage unavailable */ }
  if (!state.instances.length) state.instances = [newInstance(1), newInstance(2)];
  if (state.active >= state.instances.length) state.active = 0;
  // Allowed notes (12 pitch classes, C..B) and Lock: shared by every Evolver; first run takes them from the old per-Evolver scale
  if (!Array.isArray(state.keys) || state.keys.length !== 12){
    const o = state.instances[0].seq, deg = (SCALES[o.scale] || SCALES[0])[1];
    state.keys = Array.from({ length: 12 }, (_, pc) => deg.includes(((pc - (o.root || 0)) % 12 + 12) % 12));
  }
  if (typeof state.lock !== 'boolean') state.lock = state.instances[0].seq.snap !== false;
  state.chord = Object.assign(newChordUi(), state.chord || {});     // chord designer settings, shared by every Evolver
}
// Another window of the editor changed the shared notes / Lock: follow it
window.addEventListener('storage', e => {
  if (e.key !== STORE_KEY) return;
  try {
    const s = JSON.parse(e.newValue || 'null');
    if (!s || !Array.isArray(s.keys)) return;
    if (s.keys.join() === state.keys.join() && s.lock === state.lock) return;
    state.keys = s.keys; state.lock = !!s.lock;
    seqUiUpdaters.forEach(f => f());
  } catch (err) {}
});
let saveTimer = null;
function save(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const clean = state.instances.map(i => Object.fromEntries(Object.entries(i).filter(([k]) => !k.startsWith('_'))));
      localStorage.setItem(STORE_KEY, JSON.stringify({ active: state.active, view: state.view, ui: state.ui, keys: state.keys, lock: state.lock, chord: state.chord, snapOpen: state.snapOpen, snapAll: state.snapAll, snapPos: state.snapPos, fm: state.fm, wave: state.wave, instances: clean }));
    } catch (e) {}
  }, 400);
}
const cur = () => state.instances[state.active];
