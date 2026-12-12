/* Evolver Web Editor — fm.js
 * FM designer: tune Osc 3 and Osc 4 together, for the FM (and ring mod) they make with each other.
 * Button "≈ FM…" on the Osc 3 & 4 Mods panel opens a floating panel with no backdrop, like the snapshots:
 * the editor stays usable, and every knob there follows what the panel does (and the other way round).
 * The pad: Osc 3 pitch across, Osc 4 pitch up. Pitch = Freq (semitones) + Fine (cents). The diagonals are
 * the frequency ratios Osc 4 / Osc 3 (1:1, 2:1, 3:2…): on one of them the FM spectrum is harmonic.
 */
'use strict';

const FM_IDS = [8, 9, 12, 13];                      // Osc 3 Freq / Fine, Osc 4 Freq / Fine
// Ratios Osc 4 / Osc 3 drawn on the pad: c = interval in cents; main = whole-number ratio (either way)
const FM_RATIOS = [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [3, 2], [5, 2], [7, 2], [4, 3], [5, 3], [5, 4], [7, 4]]
  .flatMap(([a, b]) => a === b ? [[a, b]] : [[a, b], [b, a]])
  .map(([n, d]) => ({ n, d, label: n + ':' + d, c: 1200 * Math.log2(n / d), main: n === 1 || d === 1 }));
const FM_SPANS = [[120, 'C0–C10'], [48, '4 octaves'], [24, '2 octaves'], [12, '1 octave']];
const FM_W = 300;                                   // pad size in SVG units

let fmView = { x0: 0, y0: 0 };                      // lower left corner of the pad, in semitones
let fmDrag = null, fmRaf = 0;

// pitch of an oscillator (o = 0..3) in cents above C0, and back to Freq + Fine
const fmPitch = (d, o) => d[o * 4] * 100 + d[o * 4 + 1] - 50;
function fmSetPitch(inst, o, c){
  c = Math.round(c);
  const f = Math.max(0, Math.min(120, Math.round(c / 100)));
  setParam(inst, o * 4, f);
  setParam(inst, o * 4 + 1, Math.max(0, Math.min(100, c - f * 100 + 50)));
}
// the ratio nearest to an interval (cents), within 50 cents
function fmNearest(iv){
  let best = null;
  FM_RATIOS.forEach(r => { const dv = iv - r.c; if (Math.abs(dv) <= 50 && (!best || Math.abs(dv) < Math.abs(best.dv))) best = { r, dv }; });
  return best;
}
const fmCents = c => (c >= 0 ? '+' : '−') + Math.abs(Math.round(c)) + ' c';
const fmNote = c => { const f = Math.max(0, Math.min(120, Math.round(c / 100))); const r = Math.round(c - f * 100);
  return FMT.note(f) + (r ? ' ' + fmCents(r) : ''); };

/* ------------------------- panel ------------------------- */
function buildFm(){
  state.fm = Object.assign({ span: 48, snap: true, pos: null }, state.fm || {});
  const p = $('#fmpanel');
  const pad = s('svg', { class: 'fmpad', viewBox: `0 0 ${FM_W} ${FM_W}`, tabindex: 0 });
  pad.append(s('g', { class: 'fmgrid' }), s('g', { class: 'fmratios' }), s('g', { class: 'fmdot' }));
  const zoom = h('select', { title: 'Range shown on the pad (it follows the point)', onchange: e => { state.fm.span = +e.target.value; save(); fmFollow(true); renderFm(); } },
    FM_SPANS.map(([v, n]) => h('option', { value: v }, n)));
  zoom.value = state.fm.span;
  const snap = h('input', { type: 'checkbox', onchange: e => { state.fm.snap = e.target.checked; save(); } });
  snap.checked = state.fm.snap;
  const play = h('button', { title: 'Hold to play C3' }, '♪ Hold to play');
  const off = () => { const i = cur(); send(i, [0x80 | (i.ch - 1), 48, 0]); };
  play.addEventListener('pointerdown', () => { const i = cur(); send(i, [0x90 | (i.ch - 1), 48, 100]); });
  play.addEventListener('pointerup', off);
  play.addEventListener('pointerleave', e => { if (e.buttons) off(); });
  const revert = h('button', { title: 'Put Osc 3 and Osc 4 Freq / Fine back as they were when the panel was opened', onclick: () => {
    const inst = cur(); if (inst._fmRev) FM_IDS.forEach((id, i) => setParam(inst, id, inst._fmRev[i])); } }, '⟲ Revert');
  // knobs: one column per oscillator; FM 4>3 = Osc 4 modulates Osc 3, so it sits with Osc 3
  // a die under each Wave knob: a random waveform (any of the 128, never the current one)
  const die = id => h('button', { class: 'diebtn fmdie', title: `Random waveform for ${P[id].name.replace(' Shape', '')} (any of the 128: factory R-01–R-96 and user U-97–U-128)`,
    onclick: () => { const inst = cur(); setParam(inst, id, (inst.data[id] + 1 + Math.floor(Math.random() * 127)) % 128); } }, '🎲');
  const col = (n, ids) => h('div', { class: 'fmcol' }, h('div', { class: 'fmct' }, 'Osc ' + n),
    ...ids.map(([id, l]) => P[id].fmt === 'wave' ? h('div', { class: 'fmwave' }, K(id, l), die(id)) : K(id, l)));
  p.append(
    h('div', { class: 'shead', id: 'fmHead', title: 'Drag to move' }, h('b', {}, 'FM designer'), h('span', { id: 'fmWhere' }), h('span', { style: 'flex:1' }),
      h('button', { id: 'fmClose', title: 'Close', onclick: () => toggleFm(false) }, '×')),
    h('div', { class: 'fmbody' },
      h('div', { class: 'fmleft' }, pad, h('div', { id: 'fmRead' })),
      h('div', { class: 'fmknobs mini' },
        col(3, [[9, 'Fine'], [10, 'Wave'], [11, 'Level'], [73, 'FM 4>3'], [75, 'RM 4>3']]),
        col(4, [[13, 'Fine'], [14, 'Wave'], [15, 'Level'], [77, 'FM 3>4'], [79, 'RM 3>4']]))),
    h('div', { class: 'stools' }, h('label', {}, 'Zoom', zoom),
      h('label', { title: 'While you drag, the point sticks to the ratio lines (Osc 4 Fine is set to the exact ratio)' }, snap, 'Snap to ratios'),
      h('span', { style: 'flex:1' }), revert, play),
    h('div', { class: 'hint' }, 'Click or drag: Osc 3 across, Osc 4 up, by semitones. Shift + drag = fine (cents). Alt + drag = move both, same ratio. ' +
      'Arrows: ← → Osc 3, ↑ ↓ Osc 4 (Shift = 1 cent). Lines: frequency ratio Osc 4 : Osc 3.'));

  // pad: drag
  const at = e => {
    const r = pad.getBoundingClientRect(), span = state.fm.span;
    return { x: (fmView.x0 + (e.clientX - r.left) / r.width * span) * 100, y: (fmView.y0 + (r.bottom - e.clientY) / r.height * span) * 100,
             cpp: span * 100 / r.width };                // cents per screen pixel
  };
  const move = e => {
    const inst = cur(), q = at(e);
    let x, y;
    if (e.shiftKey){                                     // fine: relative, 1/10 of the normal speed
      fmDrag.x += (e.clientX - fmDrag.px) * q.cpp * 0.1; fmDrag.y -= (e.clientY - fmDrag.py) * q.cpp * 0.1;
      x = fmDrag.x; y = fmDrag.y;
    } else {
      x = Math.round((q.x - fmDrag.fx) / 100) * 100 + fmDrag.fx;      // semitones, Fine kept
      if (e.altKey) y = x + fmDrag.iv;                   // the same interval: the pair moves along its ratio line
      else {
        y = Math.round((q.y - fmDrag.fy) / 100) * 100 + fmDrag.fy;
        if (state.fm.snap){
          const n = fmNearest(q.y - x);
          if (n && Math.abs(n.dv) <= Math.max(30, 4 * q.cpp)) y = x + n.r.c;
        }
      }
      fmDrag.x = x; fmDrag.y = y;
    }
    fmDrag.px = e.clientX; fmDrag.py = e.clientY;
    fmSetPitch(inst, 2, x); fmSetPitch(inst, 3, y);
  };
  pad.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    pad.setPointerCapture(e.pointerId); pad.focus(); e.preventDefault();
    const d = cur().data, x = fmPitch(d, 2), y = fmPitch(d, 3);
    fmDrag = { px: e.clientX, py: e.clientY, x, y, iv: y - x, fx: d[9] - 50, fy: d[13] - 50 };
    if (!e.shiftKey) move(e);
  });
  pad.addEventListener('pointermove', e => { if (fmDrag) move(e); });
  const end = () => { fmDrag = null; fmFollow(); renderFm(); };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  // pad: keys
  pad.addEventListener('keydown', e => {
    const k = { ArrowLeft: [2, -1], ArrowRight: [2, 1], ArrowDown: [3, -1], ArrowUp: [3, 1] }[e.key];
    if (!k) return;
    e.preventDefault();
    const inst = cur();
    fmSetPitch(inst, k[0], fmPitch(inst.data, k[0]) + k[1] * (e.shiftKey ? 1 : 100));
  });

  // drag the panel by its title bar; the position is kept
  $('#fmHead').addEventListener('pointerdown', e => {
    if (e.target.closest('button, select')) return;
    const r = p.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = ev => placeFm(ev.clientX - dx, ev.clientY - dy);
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); save(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
    e.preventDefault();
  });
  addEventListener('resize', () => { if (!p.hidden && state.fm.pos) placeFm(state.fm.pos.x, state.fm.pos.y); });
  // redraw when Osc 3 / 4 change, whatever changes them (pad, knobs, MIDI, a program load, another tab)
  FM_IDS.forEach(id => reg(id, fmChanged));
}
function placeFm(x, y){
  const p = $('#fmpanel'), r = p.getBoundingClientRect();
  x = Math.max(0, Math.min(innerWidth - r.width, x)); y = Math.max(0, Math.min(innerHeight - 40, y));
  p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.right = 'auto';
  state.fm.pos = { x, y };
}
function toggleFm(open = $('#fmpanel').hidden){
  const p = $('#fmpanel');
  p.hidden = !open;
  $('#btnFm').classList.toggle('on', open);
  // Revert goes back to the values of the moment the panel opens
  state.instances.forEach(i => { i._fmRev = null; });
  if (open){ if (state.fm.pos) placeFm(state.fm.pos.x, state.fm.pos.y); fmFollow(true); renderFm(); $('#fmpanel .fmpad').focus(); }
}
function fmChanged(){
  if ($('#fmpanel').hidden || fmRaf) return;
  fmRaf = requestAnimationFrame(() => { fmRaf = 0; if (!fmDrag) fmFollow(); renderFm(); });
}
// keep the point in view: recentre the pad on it when it leaves (always when force)
function fmFollow(force){
  const d = cur().data, span = state.fm.span, x = fmPitch(d, 2) / 100, y = fmPitch(d, 3) / 100;
  const fit = (v, o) => !force && v >= o + span * 0.04 && v <= o + span * 0.96 ? o : Math.max(0, Math.min(120 - span, Math.round(v - span / 2)));
  fmView = { x0: fit(x, fmView.x0), y0: fit(y, fmView.y0) };
}

function renderFm(){
  const p = $('#fmpanel');
  if (p.hidden) return;
  const inst = cur(), d = inst.data, span = state.fm.span, W = FM_W;
  if (!inst._fmRev) inst._fmRev = FM_IDS.map(id => d[id]);
  $('#fmWhere').textContent = inst.label;
  const { x0, y0 } = fmView;
  const X = v => (v - x0) / span * W, Y = v => W - (v - y0) / span * W;
  const [grid, rat, dot] = p.querySelectorAll('.fmpad > g');
  grid.textContent = ''; rat.textContent = ''; dot.textContent = '';
  const txt = (attrs, str) => { const t = s('text', attrs); t.textContent = str; return t; };
  // grid: octaves (labelled), semitones when zoomed in
  for (let k = Math.ceil(x0); k <= x0 + span; k++){
    const oct = k % 12 === 0;
    if (!oct && span > 24) continue;
    grid.append(s('line', { x1: X(k), x2: X(k), y1: 0, y2: W, class: oct ? 'oct' : 'semi' }));
    if (oct) grid.append(txt({ x: X(k) + 2, y: W - 3, class: 'ax' }, 'C' + k / 12));
  }
  for (let k = Math.ceil(y0); k <= y0 + span; k++){
    const oct = k % 12 === 0;
    if (!oct && span > 24) continue;
    grid.append(s('line', { y1: Y(k), y2: Y(k), x1: 0, x2: W, class: oct ? 'oct' : 'semi' }));
    if (oct) grid.append(txt({ x: 2, y: Y(k) - 2, class: 'ax' }, 'C' + k / 12));
  }
  // ratio lines Osc 4 = Osc 3 + interval; the one the oscillators are on (or near) is lit
  const x = fmPitch(d, 2), y = fmPitch(d, 3), near = fmNearest(y - x);
  const labels = [];
  FM_RATIOS.forEach(r => {
    const k = r.c / 100, on = !!near && near.r === r;
    rat.append(s('line', { x1: X(x0), y1: Y(x0 + k), x2: X(x0 + span), y2: Y(x0 + span + k), class: 'ratio' + (r.main ? ' main' : '') + (on ? ' on' : '') }));
    // label where the line leaves the pad: top edge, else right edge
    const xt = y0 + span - k, yr = x0 + span + k;
    if (xt >= x0 && xt <= x0 + span) labels.push({ r, on, top: true, at: X(xt) });
    else if (yr >= y0 && yr <= y0 + span) labels.push({ r, on, top: false, at: Y(yr) });
  });
  // the lit line first, then whole-number ratios, then the simplest; a label that would overlap another is left out
  const placed = [];
  labels.sort((a, b) => b.on - a.on || b.r.main - a.r.main || (a.r.n + a.r.d) - (b.r.n + b.r.d)).forEach(l => {
    const box = l.top ? { x: l.at + 2, y: 2, w: l.r.label.length * 5.6, h: 10 } : { x: W - 2 - l.r.label.length * 5.6, y: l.at - 5, w: l.r.label.length * 5.6, h: 10 };
    box.x = Math.min(box.x, W - 2 - box.w); box.y = Math.max(2, Math.min(box.y, W - 12));
    if (placed.some(p => box.x < p.x + p.w + 3 && p.x < box.x + box.w + 3 && box.y < p.y + p.h && p.y < box.y + box.h)) return;
    placed.push(box);
    rat.append(txt({ x: box.x, y: box.y + 8, class: 'rl' + (l.on ? ' on' : '') }, l.r.label));
  });
  // the point and its crosshair
  const px = X(x / 100), py = Y(y / 100);
  dot.append(s('line', { x1: px, x2: px, y1: 0, y2: W, class: 'cross' }), s('line', { y1: py, y2: py, x1: 0, x2: W, class: 'cross' }),
    s('circle', { cx: px, cy: py, r: 5, class: 'pt' + (near && Math.abs(near.dv) < 1 ? ' exact' : '') }));
  // read-out
  const iv = y - x, ratio = Math.pow(2, iv / 1200);
  const st = Math.round(iv / 100), rc = Math.round(iv - st * 100);
  $('#fmRead').innerHTML = '';
  $('#fmRead').append(
    h('span', {}, h('i', {}, 'Osc 3 '), fmNote(x)), h('span', {}, h('i', {}, 'Osc 4 '), fmNote(y)),
    h('span', { title: 'Osc 4 minus Osc 3' }, h('i', {}, 'Interval '), (st >= 0 ? '+' : '−') + Math.abs(st) + ' st' + (rc ? ' ' + fmCents(rc) : '')),
    h('span', { title: 'Frequency of Osc 4 / frequency of Osc 3' }, h('i', {}, 'Ratio '), '×' + ratio.toFixed(3),
      near ? h('b', { class: Math.abs(near.dv) < 1 ? 'ok' : '' }, ` ≈ ${near.r.label}` + (Math.abs(near.dv) >= 1 ? ` (${fmCents(near.dv)})` : '')) : null));
}
