/* Evolver Web Editor — model.js
 * Editing model: one place to change a parameter or a sequencer step.
 * setParam / setStep clamp the value, store it, redraw the controls that registered for it,
 * and send it to the Evolver when Live is on. refreshAll redraws everything after a program load.
 */
'use strict';

const updaters = new Map();           // param id -> [fn]
const stepUpdaters = [];              // 0..63 -> fn
const reg = (id, fn) => { if (!updaters.has(id)) updaters.set(id, []); updaters.get(id).push(fn); };
const live = () => $('#live').checked;

function setParam(inst, id, v, fromUI = true){
  const p = P[id]; if (!p) return;
  v = Math.max(p.min, Math.min(p.max, Math.round(v)));
  if (inst.data[id] === v && fromUI) return;
  inst.data[id] = v;
  if (inst === cur()) (updaters.get(id) || []).forEach(f => f(v, !fromUI));
  if (fromUI && live()) queueSend(inst, T.PARAM, id, v);
  save(); if (inst === cur()) snapChanged();
}
function setStep(inst, step, v, fromUI = true){
  if (step < 0 || step > 63) return;
  const max = step < 16 ? 102 : 101;
  v = Math.max(0, Math.min(max, Math.round(v)));
  if (inst.data[128 + step] === v && fromUI) return;
  inst.data[128 + step] = v;
  if (inst === cur() && stepUpdaters[step]) stepUpdaters[step](v);
  if (fromUI && live()) queueSend(inst, T.SEQ_PARAM, step, v);
  save(); if (inst === cur()) snapChanged();
}
function refreshAll(){
  const d = cur().data;
  updaters.forEach((fns, id) => fns.forEach(f => f(d[id])));
  stepUpdaters.forEach((f, i) => f(d[128 + i]));
  seqUiUpdaters.forEach(f => f());
  snapChanged();                      // snapshots panel: differences, or the list of another program
}
const seqUiUpdaters = [];             // sequencer controls tied to the instance rather than to a parameter
