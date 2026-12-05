/* Evolver Web Editor — widgets.js
 * UI widgets: the h() element helper, knobs (K), selects (S), the searchable
 * mod picker (PICK), two-state buttons (B), envelope graphs (ENV) and the small layout helpers (row, panel…).
 * Each widget registers an updater with reg(), so it follows the parameter whatever changes it.
 */
'use strict';

const $ = s => document.querySelector(s);
function h(tag, attrs = {}, ...kids){
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)){
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const SVGNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}){ const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }

const A0 = -135, A1 = 135;
function pt(r, deg){ const a = deg * Math.PI / 180; return [20 + r * Math.sin(a), 20 - r * Math.cos(a)]; }
function arc(r, d0, d1){
  if (Math.abs(d1 - d0) < 0.01) return '';
  const [x0, y0] = pt(r, d0), [x1, y1] = pt(r, d1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${Math.abs(d1 - d0) > 180 ? 1 : 0} ${d1 > d0 ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
function parseInput(p, str){
  str = str.trim();
  if (p.fmt === 'xpose' && /^off$/i.test(str)) return 0;
  if (p.fmt === 'note'){ const m = str.match(/^([A-Ga-g])(#?)(-?\d+)$/); if (m) return NOTE.indexOf(m[1].toUpperCase() + m[2]) + 12 * +m[3]; }
  const n = parseFloat(str); if (isNaN(n)) return null;
  return p.center !== undefined && p.fmt !== 'raw' ? n + p.center : n;
}

// Knob: drag vertically (Shift = fine), wheel, double-click to type a value
function K(id, label){
  const p = P[id];
  const span = p.max - p.min;
  const svg = s('svg', { viewBox: '0 0 40 40' });
  svg.append(s('path', { d: arc(15, A0, A1), fill: 'none', stroke: '#2f3640', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  const val = s('path', { class: 'val', fill: 'none', stroke: 'var(--acc)', 'stroke-width': 4, 'stroke-linecap': 'round' });
  const cap = s('circle', { cx: 20, cy: 20, r: 10, fill: '#2a3038', stroke: '#3a424d' });
  const needle = s('line', { x1: 20, y1: 20, stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round' });
  svg.append(val, cap, needle);
  const kv = h('div', { class: 'kv' });
  const wrap = h('div', { class: 'knob' }, svg, kv, h('div', { class: 'kl' }, label || p.name));
  const tip = v => `${p.name}  •  param ${id}  •  raw ${v} (${p.min}–${p.max})\nDrag (Shift = fine), wheel 1 per notch (Shift = 10), double-click to type`;
  const draw = (v, remote) => {
    const t = (v - p.min) / span, deg = A0 + t * (A1 - A0);
    const c = p.center !== undefined ? A0 + (p.center - p.min) / span * (A1 - A0) : A0;
    val.setAttribute('d', arc(15, Math.min(c, deg), Math.max(c, deg)));
    const [x, y] = pt(9, deg); needle.setAttribute('x2', x); needle.setAttribute('y2', y);
    if (!kv.querySelector('input')) kv.textContent = fmtVal(p, v);
    wrap.title = tip(v);
    if (remote){ wrap.classList.add('flash'); clearTimeout(wrap._f); wrap._f = setTimeout(() => wrap.classList.remove('flash'), 150); }
  };
  reg(id, draw);

  let drag = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    svg.setPointerCapture(e.pointerId);
    drag = { y: e.clientY, v: cur().data[id] };
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const dy = drag.y - e.clientY; drag.y = e.clientY;
    drag.v += dy * Math.max(span / 180, 0.08) * (e.shiftKey ? 0.15 : 1);
    drag.v = Math.max(p.min, Math.min(p.max, drag.v));
    setParam(cur(), id, drag.v);
  });
  const end = () => { drag = null; };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  // one step per wheel notch (Shift = 10); small touchpad deltas add up to a notch first
  let wacc = 0;
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    wacc += e.deltaY;
    if (Math.abs(wacc) < 50) return;
    const step = (e.shiftKey ? 10 : 1) * (wacc < 0 ? 1 : -1);
    wacc = 0;
    setParam(cur(), id, cur().data[id] + step);
  }, { passive: false });
  const edit = () => {
    const inp = h('input', { type: 'text', value: fmtVal(p, cur().data[id]).replace(/ (OUT|IN)$/, '') });
    kv.textContent = ''; kv.append(inp); inp.select();
    const done = ok => {
      if (ok){ const n = parseInput(p, inp.value); if (n != null) setParam(cur(), id, n); }
      kv.textContent = fmtVal(p, cur().data[id]);
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true));
  };
  svg.addEventListener('dblclick', edit); kv.addEventListener('dblclick', edit);
  return wrap;
}
// Select for list parameters (mod sources/destinations get the searchable picker)
function S(id, label){
  const p = P[id];
  const groups = p.list === SRC ? SRC_GROUPS : p.list === DEST || p.list === SEQ_DEST ? DEST_GROUPS : null;
  if (groups) return PICK(id, label, groups);
  const sel = h('select', { title: `${p.name}  •  param ${id}`, onchange: e => setParam(cur(), id, +e.target.value) },
    p.list.map((t, i) => h('option', { value: i, title: p.desc ? p.desc[i] : null }, t)));
  reg(id, v => { sel.value = v; if (p.desc) sel.title = `${p.name}: ${p.desc[v] || ''}`; });
  return h('div', { class: 'sel' }, sel, h('div', { class: 'kl' }, label || p.name));
}
// Searchable, grouped picker: type to filter, arrows + Enter to choose, Esc to close
function PICK(id, label, groups){
  const p = P[id];
  const btn = h('button', { class: 'pick', onclick: () => openPicker(btn, id, groups) });
  btn.addEventListener('wheel', e => { e.preventDefault(); setParam(cur(), id, cur().data[id] + (e.deltaY < 0 ? -1 : 1)); }, { passive: false });
  reg(id, v => { btn.textContent = p.list[v] ?? '?' + v; btn.title = `${p.name}  •  param ${id}\nClick to search, wheel to step`; });
  return h('div', { class: 'sel' }, btn, h('div', { class: 'kl' }, label || p.name));
}
let picker = null;
function closePicker(){ if (picker){ picker.el.remove(); document.removeEventListener('pointerdown', picker.out, true); picker.btn.focus(); picker = null; } }
function openPicker(btn, id, groups){
  if (picker && picker.btn === btn){ closePicker(); return; }
  closePicker();
  const p = P[id], curV = cur().data[id];
  const inp = h('input', { type: 'text', placeholder: 'Search…', spellcheck: 'false' });
  const list = h('div', { class: 'plist' });
  const el = h('div', { class: 'pickpop' }, inp, list);
  const items = [];                         // { v, row, hay, head }
  groups.forEach(([g, idx]) => {
    idx = idx.filter(i => i < p.list.length); if (!idx.length) return;
    const head = g ? h('div', { class: 'pg' }, g) : null;
    if (head) list.append(head);
    idx.forEach(v => {
      const row = h('div', { class: 'pi' + (v === curV ? ' cur' : ''), onclick: () => choose(v) }, p.list[v]);
      const hay = (g + ' ' + p.list[v]).toLowerCase();
      items.push({ v, row, head, hay: hay + ' ' + hay.replace(/ /g, '') });
      list.append(row);
    });
  });
  let act = 0;
  const visible = () => items.filter(it => !it.row.hidden);
  const mark = i => {
    const vis = visible(); if (!vis.length) return;
    act = (i + vis.length) % vis.length;
    items.forEach(it => it.row.classList.remove('act'));
    vis[act].row.classList.add('act'); vis[act].row.scrollIntoView({ block: 'nearest' });
  };
  const filter = () => {
    const words = inp.value.toLowerCase().split(/\s+/).filter(Boolean);
    items.forEach(it => { it.row.hidden = !words.every(w => it.hay.includes(w)); });
    list.querySelectorAll('.pg').forEach(hd => { hd.hidden = !items.some(it => it.head === hd && !it.row.hidden); });
    mark(words.length ? 0 : Math.max(0, items.findIndex(it => it.v === curV)));
  };
  const choose = v => { setParam(cur(), id, v); closePicker(); };
  inp.addEventListener('input', filter);
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown'){ e.preventDefault(); mark(act + 1); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); mark(act - 1); }
    else if (e.key === 'Enter'){ const it = visible()[act]; if (it) choose(it.v); }
    else if (e.key === 'Escape') closePicker();
  });
  document.body.append(el);
  const r = btn.getBoundingClientRect(), below = innerHeight - r.bottom;
  el.style.left = Math.max(4, Math.min(r.left, innerWidth - el.offsetWidth - 4)) + 'px';
  if (below < el.offsetHeight && r.top > below){ el.style.bottom = (innerHeight - r.top + 2) + 'px'; } else el.style.top = (r.bottom + 2) + 'px';
  const out = e => { if (!el.contains(e.target) && e.target !== btn) closePicker(); };
  document.addEventListener('pointerdown', out, true);
  picker = { el, btn, out };
  filter(); inp.focus();
}
// Two-state button
function B(id, label){
  const p = P[id];
  const btn = h('button', { title: `${p.name}  •  param ${id}`, onclick: () => setParam(cur(), id, cur().data[id] ? 0 : 1) });
  reg(id, v => { btn.textContent = p.list[v]; btn.classList.toggle('on', !!v); });
  return h('div', { class: 'tog' }, btn, h('div', { class: 'kl' }, label || p.name));
}
// Envelope graph (attack, decay, sustain, release [, delay])
function ENV(ids, delayId, cls){
  const svg = s('svg', { class: 'env' + (cls ? ' ' + cls : ''), viewBox: '0 0 150 52', preserveAspectRatio: 'none' });
  const poly = s('polygon', { fill: 'rgba(242,163,58,.22)', stroke: 'var(--acc)', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' });
  svg.append(poly);
  const draw = () => {
    const d = cur().data, [a, dc, su, r] = ids.map(i => d[i]);
    const top = 5, bot = 47, x0 = 4;
    const dl = delayId != null ? d[delayId] / 100 * 18 : 0;
    const xa = x0 + dl, xb = xa + a / 110 * 32, xc = xb + dc / 110 * 32, sy = bot - (bot - top) * su / 100, xd = xc + 18, xe = xd + r / 110 * 32;
    poly.setAttribute('points', [[x0,bot],[xa,bot],[xb,top],[xc,sy],[xd,sy],[xe,bot]].map(q => q.map(n => n.toFixed(1)).join(',')).join(' '));
  };
  [...ids, delayId].filter(i => i != null).forEach(i => reg(i, draw));
  return svg;
}
const row = (...k) => h('div', { class: 'row' }, ...k);
const grow = (...k) => h('div', { class: 'row fill' }, ...k);   // takes the panel's spare height
const grp = (title, ...k) => h('div', { class: 'grp' }, h('div', { class: 'gt' }, title), ...k);
const prow = (...k) => h('div', { class: 'prow' }, ...k);
const stack = (...k) => h('div', { class: 'stack' }, ...k);
const mini = el => { el.classList.add('mini'); return el; };
const withBtn = (pnl, btn) => { pnl.querySelector('h3').append(btn); return pnl; };   // a button on the right of a panel title
const vcol = (...k) => h('div', { class: 'vcol' }, ...k);
const panel = (title, ...k) => h('section', { class: 'panel' }, h('h3', {}, title), ...k);
