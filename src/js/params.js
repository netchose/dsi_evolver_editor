/* Evolver Web Editor — params.js
 * What the Evolver's parameters are: value lists, display formats, the table of the
 * 128 program parameters, the Main (global) parameters, the basic "Init" patch and the scale presets.
 * Data only (plus small pure helpers): nothing here talks to MIDI or the page.
 */
'use strict';

const DEST = ['None','Osc1 Freq','Osc2 Freq','Osc3 Freq','Osc4 Freq','Osc All Freq','Osc1 Level','Osc2 Level','Osc3 Level','Osc4 Level','Osc All Level',
 'Noise Level','Ext In Level','Osc1 PW','Osc2 PW','Osc All PW','FM 4>3','FM 3>4','RM 4>3','RM 3>4','Filter Freq','Filter Split','Resonance','HP Freq',
 'VCA Amount','Pan','FB Freq','FB Amount','Dly Time 1','Dly Time 2','Dly Time 3','Dly Time All','Dly Amt 1','Dly Amt 2','Dly Amt 3','Dly Amt All',
 'Dly FB 1','Dly FB 2','LFO1 Freq','LFO2 Freq','LFO3 Freq','LFO4 Freq','LFO All Freq','LFO1 Amt','LFO2 Amt','LFO3 Amt','LFO4 Amt','LFO All Amt',
 'Env1 Amt','Env2 Amt','Env3 Amt','Env All Amt','Env1 Attack','Env2 Attack','Env3 Attack','Env All Attack','Env1 Decay','Env2 Decay','Env3 Decay',
 'Env All Decay','Env1 Release','Env2 Release','Env3 Release','Env All Release','Filter L Freq','Filter R Freq','Filter L Res','Filter R Res','Distortion'];
const SEQ_DEST = DEST.concat(['Clock Mult','MIDI Note Out','MIDI Vel Out','MIDI ModW Out','MIDI Press Out','MIDI Breath Out','MIDI Foot Out']);
const SRC = ['None','Seq 1','Seq 2','Seq 3','Seq 4','LFO 1','LFO 2','LFO 3','LFO 4','Filter Env','Amp Env','Env 3','Ext Peak','Ext Env Follow',
 'Pitch Bend','Mod Wheel','Pressure','Breath','Foot','Velocity','Note Number','Expression','Noise','Osc 3','Osc 4'];
// Categories for the searchable picker: [group name, list indexes]. Indexes past the list length are skipped.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const DEST_GROUPS = [['', [0]], ['Oscillators', [...range(1, 10), ...range(13, 19)]], ['Noise / Ext In', [11, 12]],
 ['Filter', [20, 21, 22, 64, 65, 66, 67, 23]], ['Amp / Pan', [24, 25]], ['Feedback / Distortion', [26, 27, 68]],
 ['Delay', range(28, 37)], ['LFO', range(38, 47)], ['Envelopes', range(48, 63)], ['Clock / MIDI out', range(69, 75)]];
const SRC_GROUPS = [['', [0]], ['Sequencer', range(1, 4)], ['LFO', range(5, 8)], ['Envelopes', range(9, 11)],
 ['External input', [12, 13]], ['MIDI / Controllers', range(14, 21)], ['Audio', range(22, 24)]];
const LFO_SHAPE = ['Triangle','Rev Saw','Saw','Pulse','Random'];
const TRIG = ['SEQ/MIDI','SEQUENCER','MIDI','MIDI RST','MIDI GATE','MIDI G/R','EXT IN','EXT IN RST','EXT IN GATE','EXT IN G/R',
 'MIDI SEQ 1','MIDI SEQ 1R','EXT IN SQ 1','MIDI SQ SP'];
const TRIG_DESC = [
 'Envelopes triggered by the running sequencer or by MIDI notes',
 'Envelopes triggered by the sequencer only (MIDI notes ignored for triggering)',
 'Envelopes triggered by MIDI notes only; the sequencer runs but does not trigger',
 'MIDI notes trigger the envelopes and reset the sequencer to step 1',
 'MIDI gate: the sequencer runs only while a MIDI note is held',
 'MIDI gate + reset: the sequencer runs while a note is held and restarts on each new note',
 'The external audio input triggers the envelopes',
 'The external audio input triggers the envelopes and resets the sequencer',
 'External input gate: the sequencer runs while the input signal is present',
 'External input gate + reset',
 'A MIDI note plays the sequence once',
 'A MIDI note plays the sequence once, restarting on each new note',
 'The external input plays the sequence once',
 'A key press plays the sequence once'];
const KEY_MODE = ['Low Note','Low Note Retrig','High Note','High Note Retrig','Last Note','Last Note Retrig'];
const IN_MODE = ['Stereo','Left','Right','Split'];
const PAN = ['Stereo 1','Stereo 2','Stereo 3','Mono','Reverse 1','Reverse 2','Reverse 3'];
const CLK_DIV = ['1/2','1/4','1/8','1/8 half swing','1/8 full swing','1/8 triplet','1/16','1/16 half swing','1/16 full swing','1/16 triplet','1/32','1/32 triplet','1/64 triplet'];
const SHAPE_MOD = ['Off','Seq 1','Seq 2','Seq 3','Seq 4'];
const LFO_SYNC = ['s32','s16','s8','s4','s2','s1','st2','st4','st8','st16'];
const DLY_SYNC = ['s32','s16','s8','s4','s2','s1','st2','st4','st8','st16','s6','s3','s15','s05','st3','st6'];
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

/* ------------------------- formatters ------------------------- */
const sgn = n => (n > 0 ? '+' : '') + n;
const FMT = {
  raw:   v => '' + v,
  note:  v => NOTE[v % 12] + Math.floor(v / 12),
  fine:  v => sgn(v - 50),
  bip:   v => sgn(v - 99),
  shape: v => v === 0 ? 'Saw' : v === 1 ? 'Tri' : v === 2 ? 'Saw/Tri' : 'P' + String(v - 3).padStart(2, '0'),
  wave:  v => (v < 96 ? 'R-' : 'U-') + String(v + 1).padStart(2, '0'),
  glide: v => v <= 100 ? '' + v : v < 200 ? 'F' + (v - 100) : 'OFF',
  lfoF:  v => v <= 150 ? '' + v : LFO_SYNC[v - 151],
  lfoA:  v => v <= 100 ? '' + v : 'K' + (v - 100),
  dly:   v => v <= 150 ? '' + v : DLY_SYNC[v - 151],
  io:    v => v < 100 ? v + ' OUT' : (v - 100) + ' IN',
  xpose: v => v === 0 ? 'OFF' : sgn(v - 37),
  bpm:   v => v + '',
  pb:    v => '±' + v,
};
const CENTER = { fine:50, bip:99, xpose:37 };

/* ------------------------- parameter table (0–127) ------------------------- */
const P = [];
function def(id, name, max, fmt = 'raw', min = 0){
  const p = { id, name, min, max };
  if (Array.isArray(fmt)) p.list = fmt; else p.fmt = fmt;
  if (p.fmt && CENTER[p.fmt] !== undefined) p.center = CENTER[p.fmt];
  P[id] = p;
}
for (let o = 0; o < 4; o++){
  const b = o * 4, n = o + 1;
  def(b, `Osc ${n} Freq`, 120, 'note');
  def(b + 1, `Osc ${n} Fine`, 100, 'fine');
  def(b + 2, `Osc ${n} Shape`, o < 2 ? 102 : 127, o < 2 ? 'shape' : 'wave');
  def(b + 3, `Osc ${n} Level`, 100);
}
def(16,'LPF Frequency',164); def(17,'LPF Env Amount',198,'bip'); def(18,'LPF Attack',110); def(19,'LPF Decay',110);
def(20,'LPF Sustain',100); def(21,'LPF Release',110); def(22,'Resonance',100); def(23,'LPF Key Amount',100);
def(24,'VCA Level',100); def(25,'VCA Env Amount',100); def(26,'VCA Attack',110); def(27,'VCA Decay',110);
def(28,'VCA Sustain',100); def(29,'VCA Release',110); def(30,'Output Pan',6,PAN); def(31,'Program Volume',100);
def(32,'Feedback Freq',48,'note'); def(33,'Feedback Level',100); def(34,'Grunge',1,['Off','On']);
def(35,'Delay 1 Time',166,'dly'); def(36,'Delay 1 Amount',100); def(37,'Delay FB to Delay',100); def(38,'Delay FB to Filter',100);
def(39,'Output Hack',14);
[[40,1],[44,2],[104,3],[108,4]].forEach(([b,n]) => {
  def(b,`LFO ${n} Freq`,160,'lfoF'); def(b+1,`LFO ${n} Shape`,4,LFO_SHAPE); def(b+2,`LFO ${n} Amount`,200,'lfoA'); def(b+3,`LFO ${n} Dest`,68,DEST);
});
def(48,'Env 3 Amount',198,'bip'); def(49,'Env 3 Dest',68,DEST); def(50,'Env 3 Attack',110); def(51,'Env 3 Decay',110);
def(52,'Env 3 Sustain',100); def(53,'Env 3 Release',110); def(54,'Trigger Select',13,TRIG); P[54].desc = TRIG_DESC; def(55,'Key Off / Transpose',73,'xpose');
for (let s = 0; s < 4; s++) def(56 + s, `Seq ${s+1} Dest`, 75, SEQ_DEST);
def(60,'Noise Level',100); def(61,'Ext In Volume',100); def(62,'Ext In Mode',3,IN_MODE); def(63,'Input Hack',14);
def(64,'Osc 1 Glide',200,'glide'); def(65,'Osc Sync',1,['Off','On']); def(66,'Program Tempo',250,'bpm',30); def(67,'Clock Divide',12,CLK_DIV);
def(68,'Osc 2 Glide',200,'glide'); def(69,'Osc Slop',5); def(70,'Pitch Bend Range',12,'pb'); def(71,'Key Mode',5,KEY_MODE);
def(72,'Osc 3 Glide',200,'glide'); def(73,'FM Osc 4>3',100); def(74,'Shape Mod Osc 3',4,SHAPE_MOD); def(75,'Ring Mod 4>3',100);
def(76,'Osc 4 Glide',200,'glide'); def(77,'FM Osc 3>4',100); def(78,'Shape Mod Osc 4',4,SHAPE_MOD); def(79,'Ring Mod 3>4',100);
def(80,'Filter Poles',1,['2-Pole','4-Pole']); def(81,'LPF Velocity',100); def(82,'LPF Audio Mod',100); def(83,'LPF L/R Split',100);
def(84,'Highpass',199,'io');
[[85,1],[90,2],[93,3],[96,4]].forEach(([b,n]) => { def(b,`Mod ${n} Source`,24,SRC); def(b+1,`Mod ${n} Amount`,198,'bip'); def(b+2,`Mod ${n} Dest`,68,DEST); });
def(88,'Envelope Shape',1,['Exp','Lin']); def(89,'VCA Velocity',100);
def(99,'Delay 2 Time',166,'dly'); def(100,'Delay 2 Amount',100); def(101,'Delay 3 Time',166,'dly'); def(102,'Delay 3 Amount',100);
def(103,'Distortion',199,'io'); def(112,'Env 3 Delay',100); def(113,'Env 3 Velocity',100);
def(114,'Ext Peak Amount',198,'bip'); def(115,'Ext Peak Dest',68,DEST); def(116,'Env Follow Amount',198,'bip'); def(117,'Env Follow Dest',68,DEST);
[[118,'Velocity'],[120,'Mod Wheel'],[122,'Pressure'],[124,'Breath'],[126,'Foot']].forEach(([b,n]) => { def(b,`${n} Amount`,198,'bip'); def(b+1,`${n} Dest`,68,DEST); });

const fmtVal = (p, v) => p.list ? (p.list[v] ?? '?' + v) : FMT[p.fmt](v);

/* ------------------------- Main (global) parameters 0–14 ------------------------- */
// 0/1 (program/bank) are handled by the program bar. `opts` = [value, label] when the values have gaps.
const MAIN = [
  { id: 2,  row: 1, name: 'Master Volume', max: 100 },
  { id: 3,  row: 1, name: 'Transpose', max: 72, center: 36, fmt: v => sgn(v - 36) },
  { id: 4,  row: 1, name: 'BPM', min: 30, max: 250 },
  { id: 5,  row: 1, name: 'Clock Divide', list: CLK_DIV },
  { id: 6,  row: 1, name: 'Use Prog Tempo', list: ['Off', 'On'] },
  { id: 7,  row: 1, name: 'MIDI Clock', opts: [[0,'Off — internal, not sent'],[1,'Out — internal, sent'],[2,'In — MIDI clock received'],[3,'In/Out — received and retransmitted'],[6,'In, ignore Start/Stop']] },
  { id: 8,  row: 2, name: 'Lock Sequence', list: ['Off', 'On'] },
  { id: 9,  row: 2, name: 'Poly Chain', list: ['Off — normal', 'All — echo all MIDI', 'Notes — echo notes only'] },
  { id: 10, row: 2, name: 'Input Gain', list: ['0 dB','+3 dB','+6 dB','+9 dB','+12 dB','+15 dB','+18 dB','+21 dB','+24 dB'] },
  { id: 11, row: 2, name: 'Fine Tune', max: 100, center: 50, fmt: v => sgn(v - 50) + ' ct' },
  { id: 12, row: 2, name: 'MIDI Receive', list: ['Off — nothing received', 'All', 'Program changes only', 'Parameters only'] },
  { id: 14, row: 2, name: 'MIDI Channel', opts: [[0, 'All (omni)'], ...Array.from({ length: 16 }, (_, i) => [i + 1, '' + (i + 1)])] },
];

// Basic patch: one saw oscillator, filter wide open, plain VCA envelope, everything else off.
function initData(){
  const d = new Array(DATA_LEN).fill(0);
  P.forEach(p => { d[p.id] = p.center ?? p.min; });     // fine = 0, bipolar amounts = 0, lists = first entry
  Object.assign(d, {
    0: 0, 2: 0, 3: 100,                   // Osc 1: C0, saw, full level (follows the keyboard)
    4: 0, 8: 0, 12: 0,                    // Osc 2–4 silent (level 0)
    16: 164, 22: 0, 80: 1,                // LPF fully open, no resonance, 4-pole
    18: 0, 19: 0, 20: 0, 21: 0,           // filter envelope unused (amount 0)
    24: 0, 25: 100, 26: 0, 27: 0, 28: 100, 29: 10,   // VCA: gate-like A0 D0 S100 R10
    30: 3,                                // Output pan MONO (osc 1 is on the left side in stereo modes)
    31: 100,                              // program volume
    40: 60, 44: 60, 104: 60, 108: 60,     // LFO speeds (amount 0 = no effect)
    66: 120, 67: 6,                       // 120 BPM, 1/16
    70: 2, 71: 4,                         // bend ±2, last-note priority
    54: 0, 55: 37,                        // trigger SEQ/MIDI, no transpose
  });
  return d;
}


/* ------------------------- scales ------------------------- */
// Scale presets: [name, semitones above the root]. Used by the sequencer notes bar and the chord designer.
const SCALES = [['Chromatic', [0,1,2,3,4,5,6,7,8,9,10,11]], ['Major', [0,2,4,5,7,9,11]], ['Minor', [0,2,3,5,7,8,10]],
 ['Harmonic minor', [0,2,3,5,7,8,11]], ['Melodic minor', [0,2,3,5,7,9,11]], ['Dorian', [0,2,3,5,7,9,10]],
 ['Phrygian', [0,1,3,5,7,8,10]], ['Lydian', [0,2,4,6,7,9,11]], ['Mixolydian', [0,2,4,5,7,9,10]], ['Locrian', [0,1,3,5,6,8,10]],
 ['Major pentatonic', [0,2,4,7,9]], ['Minor pentatonic', [0,3,5,7,10]], ['Blues', [0,3,5,6,7,10]], ['Whole tone', [0,2,4,6,8,10]]];
