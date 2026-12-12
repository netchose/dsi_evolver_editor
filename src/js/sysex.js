/* Evolver Web Editor — sysex.js
 * SysEx protocol of the Evolver (desktop mono).
 * Every message is F0 01 20 01 <type> … F7: DSI (01), Evolver (20), file version (01), then the message type.
 * Holds the message types, the DSI packing (7 data bytes in 8 MIDI bytes) and the builders for dumps.
 * Pure helpers: no DOM and no editor state.
 */
'use strict';

const HDR = [0xF0, 0x01, 0x20, 0x01];
const T = { PARAM:0x01, PROG_DUMP:0x02, EDIT_DUMP:0x03, REQ_PROG:0x05, REQ_EDIT:0x06, SEQ_PARAM:0x08, MAIN_PARAM:0x09,
            REQ_MAIN:0x0E, MAIN_DUMP:0x0F, REQ_NAME:0x10, NAME_DUMP:0x11, RESET:0x04, START_STOP:0x12,
            WAVE_DUMP:0x0A, REQ_WAVE:0x0B };
const DATA_LEN = 192;           // 128 program params + 64 sequencer steps
const PACKED_LEN = 220;

// DSI packing: 7 bytes -> 8 (leading byte holds the 7 MS bits, bit0 = first byte)
function pack(data){
  const out = [];
  for (let i = 0; i < data.length; i += 7){
    const chunk = data.slice(i, i + 7);
    let ms = 0;
    chunk.forEach((b, j) => { if (b & 0x80) ms |= 1 << j; });
    out.push(ms, ...chunk.map(b => b & 0x7F));
  }
  return out;
}
function unpack(bytes){
  const out = [];
  for (let i = 0; i < bytes.length; i += 8){
    const ms = bytes[i];
    for (let j = 1; j < 8 && i + j < bytes.length; j++)
      out.push(bytes[i + j] | (((ms >> (j - 1)) & 1) << 7));
  }
  return out;
}
const nib = v => [v & 0x0F, (v >> 4) & 0x0F];


// Edit-buffer dump of an instance (192 data bytes packed to 220)
const editDump = inst => [...HDR, T.EDIT_DUMP, ...pack(inst.data), 0xF7];
// Program name as 16 ASCII bytes, padded with spaces
const nameBytes = s => Array.from((s || '').padEnd(16, ' ').slice(0, 16)).map(c => c.charCodeAt(0) & 0x7F);
