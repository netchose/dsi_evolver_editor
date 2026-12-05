/* Evolver Web Editor — files.js
 * .syx files: load a single program (program or edit-buffer dump, plus its name) and save one.
 */
'use strict';

function splitSysex(bytes){
  const msgs = []; let start = -1;
  bytes.forEach((b, i) => { if (b === 0xF0) start = i; else if (b === 0xF7 && start >= 0){ msgs.push(bytes.slice(start, i + 1)); start = -1; } });
  return msgs;
}
function loadSyx(buf){
  const inst = cur();
  const msgs = splitSysex(Array.from(new Uint8Array(buf))).filter(m => m[1] === 1 && m[2] === 0x20 && (m[4] === T.EDIT_DUMP || m[4] === T.PROG_DUMP));
  if (!msgs.length){ log('No Evolver program found in this file.'); return; }
  const m = msgs[0];
  const body = m.slice(m[4] === T.PROG_DUMP ? 7 : 5, m.length - 1);
  const names = splitSysex(Array.from(new Uint8Array(buf))).filter(x => x[1] === 1 && x[2] === 0x20 && x[4] === T.NAME_DUMP);
  if (names.length) inst.name = String.fromCharCode(...names[0].slice(7, 23)).trimEnd();
  loadData(inst, unpack(body), `loaded from file${msgs.length > 1 ? ` (first of ${msgs.length} programs — bank files come with the librarian)` : ''}`);
  renderProgBar();
  if (live() && outFor(inst)) send(inst, editDump(inst));
}
function saveSyx(){
  const inst = cur();
  const bytes = [...editDump(inst), ...[...HDR, T.NAME_DUMP, inst.bank, inst.prog, ...nameBytes(inst.name), 0xF7]];
  const a = h('a', { href: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' })),
                     download: (inst.name || 'evolver-program').trim().replace(/[^\w\- ]+/g, '_') + '.syx' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
