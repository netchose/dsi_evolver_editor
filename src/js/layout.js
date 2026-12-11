/* Evolver Web Editor — layout.js
 * Program view layout: the panels of the editor, built once from the widgets.
 * Also builds the Sequencer view shell (tempo, transport and the SEQ() grid).
 */
'use strict';

function buildEditor(){
  const ed = $('#editor');
  const osc = n => {
    const b = (n - 1) * 4, g = [64, 68, 72, 76][n - 1];
    return row(h('div', { class: 'tag' }, n), K(b, 'Frequency'), K(b + 1, 'Fine'), K(b + 2, n < 3 ? 'Shape/PW' : 'Wave'), K(b + 3, 'Level'), K(g, 'Glide'));
  };
  // two lines of panels: sound path, then modulation and controllers; panels on a line share its height
  ed.append(
    prow(
      withBtn(panel('Oscillators', row(vcol(osc(1), osc(2), osc(3), osc(4)), vcol(B(65, 'Sync'), K(69, 'Osc Slop'), K(60, 'Noise Level')))),
        h('button', { class: 'hbtn', title: 'Chord designer: tune the 4 oscillators to a chord picked from a scale', onclick: () => openChord('osc') }, '♫ Chord…')),
      withBtn(panel('Osc 3 & 4 Mods',
        row(K(73, 'FM 4>3'), K(75, 'RM 4>3'), S(74, 'Shape Mod 3')),
        row(K(77, 'FM 3>4'), K(79, 'RM 3>4'), S(78, 'Shape Mod 4'))),
        h('button', { class: 'hbtn', id: 'btnFm', title: 'FM designer: tune Osc 3 and Osc 4 together on a pad (the panel stays open while you edit)', onclick: () => toggleFm() }, '≈ FM…')),
      panel('Low Pass Filter',
        row(K(16, 'Frequency'), K(22, 'Resonance'), K(17, 'Env Amount'), K(81, 'Velocity')),
        row(K(23, 'Key Amount'), K(82, 'Audio Mod'), K(83, 'L/R Split'), B(80, 'Poles')),
        grow(ENV([18, 19, 20, 21])),
        row(K(18, 'Attack'), K(19, 'Decay'), K(20, 'Sustain'), K(21, 'Release'))),
      panel('Amp',
        row(K(24, 'VCA Level'), K(25, 'Env Amount'), K(89, 'Velocity'), S(30, 'Output Pan')),
        grow(ENV([26, 27, 28, 29], null, 'short'), B(88, 'Env Curve')),
        row(K(26, 'Attack'), K(27, 'Decay'), K(28, 'Sustain'), K(29, 'Release'))),
      panel('HP · Feedback · Dist',
        row(K(84, 'Highpass'), K(103, 'Distortion')),
        row(K(32, 'FB Freq'), K(33, 'FB Level')),
        row(B(34, 'Grunge'))),
      stack(
        panel('Delay',
          row(K(35, '1 Time'), K(99, '2 Time'), K(101, '3 Time'), K(37, 'Feedback 1')),
          row(K(36, '1 Amount'), K(100, '2 Amount'), K(102, '3 Amount'), K(38, 'Feedback 2'))),
        panel('Output', row(K(31, 'Prg Volume'), K(39, 'Out Hack'))))),
    prow(
      panel('External Input',
        row(K(61, 'Input Vol'), S(62, 'Mode'), K(63, 'Input Hack')),
        row(K(114, 'Peak Amt'), S(115, 'Peak Dest')),
        row(K(116, 'EnvFol Amt'), S(117, 'EnvFol Dest'))),
      panel('Envelope 3',
        row(S(49, 'Destination'), K(48, 'Amount'), K(113, 'Velocity'), K(112, 'Delay')),
        grow(ENV([50, 51, 52, 53], 112, 'mid')),
        row(K(50, 'Attack'), K(51, 'Decay'), K(52, 'Sustain'), K(53, 'Release'))),
      panel('LFOs', grow(...[[40, 1], [44, 2], [104, 3], [108, 4]].map(([b, n]) =>
          grp('LFO ' + n, row(K(b, 'Frequency'), K(b + 2, 'Amount')), S(b + 1, 'Shape'), S(b + 3, 'Destination'))))),
      panel('Modulators', ...[[85, 1], [90, 2], [93, 3], [96, 4]].map(([b, n]) =>
        row(h('div', { class: 'tag' }, n), S(b, 'Source'), K(b + 1, 'Amount'), S(b + 2, 'Destination')))),
      // compact columns at the end of the line: smaller scale, controllers 2 × 3, tempo/keys stacked
      mini(panel('Controls', h('div', { class: 'cgrid' }, h('div', { class: 'ccell' }, K(70, 'Bend Range')),
        ...[[120, 'Mod Wheel'], [122, 'Pressure'], [124, 'Breath'], [118, 'Velocity'], [126, 'Foot']].map(([b, n]) =>
          h('div', { class: 'ccell' }, K(b, n), S(b + 1, 'Destination')))))),
      mini(panel('Tempo · Keys',
        vcol(K(66, 'Tempo'), S(67, 'Clock Divide'), S(54, 'Trigger'), S(71, 'Key Mode'), K(55, 'Key Off/Xpose')))))
  );
  $('#seqview').append(panel('Sequencer 4 × 16',
      row(K(66, 'Tempo'), S(67, 'Clock Divide'), S(54, 'Trigger'), S(71, 'Key Mode'), K(55, 'Key Off/Xpose')),
      row(h('button', { class: 'big', onclick: () => startStop(cur()) }, '▶■ Start / Stop'), h('button', { class: 'big', onclick: () => seqReset(cur()) }, '⟲ Reset'),
        h('button', { class: 'big', title: 'Chord sequencer: pick a chord for each step; the 4 tracks play its 4 voices', onclick: () => openChord('seq') }, '♫ Chords…')),
      SEQ()));
}
