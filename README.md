# Evolver Web Editor

A browser-based sound editor and librarian for the **Dave Smith Instruments Evolver (desktop mono)**, written in plain HTML/CSS/JavaScript and using the Web MIDI API.

It runs from one self-contained file (`evolver-editor.html`) with no dependencies and no server-side code. The sources are split into readable files under `src/` (see [Development](#development)).

Unlike the classic editors, it can **control several Evolvers at the same time**, with one tab per unit.

> Use at your own risk — see [Disclaimer](#disclaimer). Not affiliated with or endorsed by Sequential / Dave Smith Instruments. "Evolver" is used only to name the hardware this tool talks to.
![img.png](img/img.png)
![img2.png](img/img2.png)
![img3.png](img/img3.png)
![img4.png](img/img4.png)
![img5.png](img/img5.png)
![img6.png](img/img6.png)
![img7.png](img/img7.png)
---

## Features

### Multi-Evolver
- One tab per Evolver, each with its own MIDI In, MIDI Out and MIDI channel. Add or remove tabs with **+** and **Remove**.
- Each tab keeps its own edit buffer, current program, name and library cache.
- **Identify** sends a MIDI Universal Device Inquiry. A green badge confirms that an Evolver answered on that port pair.
- **Copy to…** copies the current program to another Evolver's tab and sends it to that unit's edit buffer.
- A warning appears if two tabs share a MIDI port. Evolver SysEx has **no device ID**, so each unit needs its own MIDI In/Out pair.

### Global parameters (button *Global…*)
- Opens a popup with the Evolver's Main (global) parameters for the current tab, read from the synth when it opens (**Reload** asks again):
  - Row 1: Master Volume, Transpose, BPM, Clock Divide, Use Program Tempo, MIDI Clock
  - Row 2: Lock Sequence, Poly Chain, Input Gain, Fine Tune, MIDI Receive, MIDI Channel
- Transpose and Fine Tune are bipolar: their slider fills from the centre, like a pan control. Double-click recentres it.
- MIDI Transmit is left out on purpose: setting it to Off would stop the Evolver answering the editor.
- Each change is sent at once (SysEx *Main Parameter*, type `09`). The Evolver keeps these settings when switched off.
- Changing the MIDI Channel to 1–16 also moves the tab's channel, so the editor keeps reaching the synth.
- Setting MIDI Receive to anything other than **All** can cut the editor off; a warning is shown in the log.

### Program editor (view *Program*)
- All 128 program parameters, on two lines of panels. Panels on the same line share its height.
  - Sound path: Oscillators 1–4 (with sync, slop and noise level), Osc 3 & 4 mods, Low-pass filter, Amp (with the Exp/Lin envelope curve), HP / Feedback / Distortion, Delay and Output.
  - Modulation: External input, Envelope 3, LFO 1–4, Modulators 1–4, then two compact columns: Controls (pitch bend range, then the mod wheel, pressure, breath, velocity and foot amounts, each with its destination) and Tempo / Keys.
  - The envelope graphs and the LFO boxes grow to fill the height of their panel.
  - At 150 % UI size, the layout fits a 2560 × 1440 window. On a narrower window the panels wrap.
- Knobs:
  - Drag vertically. Hold **Shift** for fine steps.
  - Use the mouse wheel: one step per notch. Hold **Shift** for steps of 10.
  - **Double-click** a knob to type a value. Display units are accepted: `-24`, `+12`, `C2`, `OFF`.
- List parameters use drop-downs, and two-state parameters use toggle buttons. Hover any control to see the parameter number and raw value.
- Mod sources and destinations (LFOs, Env 3, mod slots, controllers, sequencer rows) open a searchable picker, grouped by category (Oscillators, Filter, Delay, LFO, Envelopes…). Type to filter (`delay 2`, `osc1`, `env att`), use the arrow keys and Enter to choose, Esc to close. The mouse wheel steps through the list.
- Envelope graphs for the filter envelope, the amp envelope and Envelope 3 (including its delay).
- **Chord designer** (button *♫ Chord…* on the Oscillators panel): tunes Osc 1–4 to a chord, in the spirit of the ChordGun extension for REAPER.
  - Pick a key and a scale. The grid shows the scale degrees across (I ii iii IV V vi vii°) and 21 chord types down: triads, power, sus, 6ths, 7ths, add9 and 9ths.
  - Chords that use only notes of the scale are lit. The scale's own triad and seventh on each degree are shown in amber.
  - Options: the octave, the voicing (root position or an inversion), and what the leftover oscillators play when a chord has 2 or 3 notes: the bass note one octave below, chord notes one octave above, or silence.
  - **Balance levels** gives the chord oscillators the same level. When it is off, the oscillator levels are not changed (useful when an LFO or the sequencer drives them); only a spare oscillator set to *Silent* is turned down to 0. **Turn Osc Sync off** appears when Sync is on, because a synced Osc 2 cannot play its own note.
  - A click on a chord tunes the oscillators at once (sent to the Evolver when Live is on). Changing the octave, voicing or other options re-tunes them too. **OK**, Esc or a click outside keeps the chord; **Cancel** puts the oscillators back as they were. Hold **♪** to hear it.
  - The lowest note goes to Osc 1. Fine tune, shape and glide are not changed.
- **≈ FM…** (on the *Osc 3 & 4 Mods* panel): the FM designer, to tune Osc 3 and Osc 4 together. It is a floating panel like the snapshots: the editor stays usable while it is open, and its knobs and those of the main view follow each other.
  - A pad: Osc 3 pitch across, Osc 4 pitch up (Freq + Fine). Click or drag to move both by semitones; **Shift + drag** moves them by cents; **Alt + drag** moves the pair while keeping its interval. Arrow keys: ← → Osc 3, ↑ ↓ Osc 4 (Shift = 1 cent).
  - The diagonals are the frequency ratios Osc 4 : Osc 3 (1:1, 2:1, 3:1… 3:2, 5:4, 7:4… and the other way round). On one of them the FM spectrum is harmonic. With **Snap to ratios**, the point sticks to the lines while you drag, and Osc 4 Fine takes the exact ratio (3:1 = 19 semitones + 2 cents).
  - The read-out gives both notes, the interval and the ratio, with the nearest simple ratio and how far it is in cents. **Zoom** shows C0–C10 or 4, 2 or 1 octaves around the point.
  - Beside the pad: Fine, Wave, Level, FM and Ring Mod of each oscillator. The **🎲** next to each Wave knob picks a random waveform (any of the 128, never the current one). **⟲ Revert** puts Osc 3 and Osc 4 Freq / Fine back as they were when the panel opened. Hold **♪** to hear it.
- **Live mode**: each change is sent at once as a SysEx *Program Parameter* message. Sending is throttled to about 12 ms per parameter.
- **Incoming edits**: if the Evolver transmits parameter changes (as SysEx), the editor follows the front-panel knobs.

### Sequencer (view *Sequencer*)
- A 4 × 16 grid, with a destination for each row.
- Drag across the steps to draw values from 0 to 100. Drawing is always on.
- Mouse wheel over a step: ±1 (Shift ±10). On a ♪ note track it moves by a semitone (Shift: an octave); with 🔒 Lock on, a pitch track jumps to the next picked note.
- **Shift+click** a step toggles Off (Seq 1 only), **Ctrl+click** toggles Reset.
- A **radio above each step of each track**:
  - **▶ Play**: the step is played. Switching back to Play restores the value hidden by Off or Reset.
  - **∅ Off** (Seq 1 only): a rest. Every track follows Seq 1's rests.
  - **↺ Reset**: RST, the track restarts there. Later steps of that track are greyed out because they are not played.
- **♪ Note mode** per track, available when the destination is an oscillator Freq or *MIDI Note Out*: steps show as note names (C3, D#3…). For an oscillator, 24 steps = 1 octave, counted from that oscillator's Freq, so odd values are quarter tones (shown with a +). The **↓ note** under ♪ is the lowest note of the track (step value 0): the sequence plays upwards from the oscillator Freq. Use the mouse wheel on it to move that Freq (Shift = one octave). For MIDI Note Out, note = value + 1 + master transpose.
- **Notes**: a mini keyboard (C to B) where you click exactly the notes the pitch tracks may use, and a **🔒 Lock** button. With Lock on, every pitch track (Osc Freq or MIDI Note Out destination, with or without ♪) only lands on the picked notes, when drawing, with the wheel and with the die. The **root + scale** menus (major, minor, modes, pentatonics, blues, whole tone) are presets that fill the keyboard; they show *Custom* when the picked notes match no scale. The notes and Lock are shared by every Evolver and by every open window of the editor.
- **🎲 Die** per track, with a strength slider: each played step moves by a random amount. At 100 % the values are fully random; in note mode the range is ± 1 octave. With Lock on, the results of a pitch track stay on the picked notes.
- Tempo, Clock Divide, Trigger mode, Key Mode and Key Off/Transpose.
- **Start/Stop** and **Reset** buttons, which act like the front-panel buttons. **▶■ Seq** is also available from every view.
- **♫ Chords…**: a chord progression, one chord per step, with the same grid as the chord designer.
  - Pick a step in the row of 16 above the grid, then click a chord: it goes on that step, and the next step is selected (← → also move).
  - A step without a chord holds the one before it, so placing C, Am, F, G on steps 1, 5, 9 and 13 fills the bar.
  - The 4 tracks become the 4 voices: Seq n drives Osc n Freq, each oscillator is set to the lowest note of its voice, and each step adds the interval above it. A voice can move up to 50 semitones (step 100 = 50 semitones). A warning shows when a voicing goes beyond.
  - The tracks switch to note mode. Off and Reset steps are kept. **Cancel** puts back the tracks, their destinations and the oscillators.

### Library (view *Library*)
- Four columns, banks A–D × 128 programs.
- **Read all names** reads all 512 names, or use **Bank A–D** to read one bank. Requests go one at a time, each waiting for the reply (400 ms timeout), with a progress counter and a **Stop** button.
- Names are cached for each Evolver and kept between sessions.
- Click selects a program. Double-click does a program change and loads that program into the editor.
- A filter box searches by name or location.

### Waveform designer (view *Waveform*)
Edits the digital waveshapes played by Osc 3 and Osc 4. A waveshape is one cycle of 128 samples. Waves 1–96 (**R-01…R-96**) are in ROM and read only; waves 97–128 (**U-97…U-128**) are user waves and can be written. The Evolver ships with U-97…U-128 equal to R-01…R-32. The wave being edited is shared by every Evolver; Receive and Send use the Evolver of the current tab.

- **Slot**, **Receive** (asks the Evolver for that waveshape) and **Send to slot…** (user slots only, with a confirm box). There is no edit buffer for waves: a wave sent to a slot replaces the one there at once, and every program that uses the slot sounds different.
- **Load .syx / Save .syx**: single waveshape dumps. **Start from…**: sine, saw, square, triangle or silence.
- **Use on Osc 3** sets Osc 3 Shape of the current program to the slot. Hold **♪ Evolver** to play C3 on the synth.
- **Pencil**: drag on the waveform to draw (samples skipped by a fast move are joined by a line); **Shift + drag** draws a straight line from where you pressed. Point at the wave to read a sample.
- **Harmonics 1–64**: drag the bars up or down to set their level, or across to set several. Each harmonic keeps its phase; the bottom turns it off. Scale in dB (60 dB) or linear. A warning shows while the result goes past full scale.
- **Tools**: Normalize, Remove DC, Invert, Reverse, ◀ ▶ (rotate by 1 sample, Shift: 8), Mirror (symmetric wave), Odd only (odd harmonics only, hollow sound), 🎲 Random.
- **Shape** sliders, live and non-destructive: **Drive** (soft saturation), **Fold** (wavefolding), **Smooth** (removes the high harmonics), **Bits** (16 down to 1). **Wave B**: **→ B** keeps the wave shown as B, **⇄** swaps A and B, and **Mix A→B** morphs between them, by samples or by harmonic levels. The result is what is drawn, heard, saved and sent; the source shows dotted behind it. Pencil, harmonic bars and tools first make the result the new source and put the sliders back to neutral (as **Apply** does). **Reset** or a double-click on a slider puts it back to neutral.
- **Undo / Redo** (Ctrl+Z / Ctrl+Y), 100 levels, covering every edit and the sliders.
- **Preview**: **▶ Play** (or Space) plays the wave in the browser at the chosen note and volume, and follows every edit while it plays. It is band-limited (built from the harmonics); the Evolver is not, so high notes sound brighter on the synth.
- **Info**: peak, min / max, DC offset, RMS, and whether the wave is 12 bit (like the ROM waves) or 16 bit.
- The waveform and the harmonics can be resized with the grip under each. A double-click on a grip lines the bottom up with the side panel. The sizes are kept.

### Program management
- **Get**: Bank Select (CC 32) and Program Change, then requests the edit buffer and the name.
- **− / +** on either side of the program name: go to the previous or next program, the same way as **Get**. It wraps across banks (A128 → B001, A001 → D128).
- **Receive**: requests the edit buffer, the current bank/program and its name.
- **Send**: sends the editor content to the Evolver's edit buffer. Nothing is stored.
- **Write…**: opens a dialog to choose the destination bank and program (by default the program you started from) and the name. It shows the name of the program that will be replaced, when it is known (read the names in *Library* first), so you can keep the original and save your edit somewhere else. The editor then points at the new location.
- **Init**: starts from a basic patch:
  - Osc 1 saw at full level; Osc 2–4 off
  - Low-pass filter wide open, no resonance
  - VCA envelope A0 D0 S100 R10
  - Output pan set to mono
  - Modulations, effects and sequencer off
- **Load .syx / Save .syx**: single program files (edit-buffer dump plus name dump). When loading, both program dumps and edit-buffer dumps are accepted.
- **♪ Test**: hold to play C3 on the selected channel.
- **◫ Snapshots**: keeps versions of a program in the browser so you can compare them while you program a sound. The panel floats over the editor without blocking it (drag it by its title bar), so you can keep turning knobs with it open.
  - **+ Snapshot** stores the editor content: the 128 parameters, the 64 sequencer steps, the name and the sequencer settings (note mode, chords).
  - **Click a row** to recall the snapshot. It is sent to the Evolver at once when *Live* is on. If what you were editing is in no snapshot, it is kept as **Last edit (not stored)** at the top of the list, so one click brings it back.
  - Each row has a badge: **= editor** when it matches the editor, otherwise the number of parameters that differ (hover it for their names).
  - Each Evolver (tab) has its own snapshots. The list shows those of the current program location (bank and program), or *All programs* of this Evolver. Click a name to rename it; **×** deletes it. Removing an Evolver from the editor deletes its snapshots too (the confirm box says how many).
  - Snapshots live in the browser's `localStorage`, not on the Evolver, and only in the browser where you took them. **Export** saves the snapshots shown in the list as a `.json` file; **Import** adds the ones of such a file to the current Evolver (snapshots already present are skipped).

### Interface
- **UI size** selector, from 100 % to 200 % (150 % by default). Works well on 4K screens.
- The view, UI size, ports, channels, current programs and name caches are saved in `localStorage`.

---

## Release notes

### 2026-12-12
**New**
- **Waveform designer** (view *Waveform*): receive, display, send and save the Evolver's waveshapes (user waves U-97…U-128 can be written). Pencil, draggable harmonic bars, tools (normalize, mirror, odd harmonics…), live Shape sliders (drive, fold, smooth, bits, morph to a wave B), undo / redo, and a preview played in the browser.

### 2026-12-11
**New**
- **FM designer** (*≈ FM…* on the Osc 3 & 4 Mods panel): a pad to tune Osc 3 and Osc 4 together, with the frequency ratio lines, a snap to exact ratios and the FM / ring mod knobs at hand. It floats over the editor without blocking it.

**Changed**
- Chord designer: with *Balance levels* off, the oscillator levels are no longer changed (a level at 0 driven by an LFO or the sequencer stays at 0).

### 2026-12-05
**New**
- **Chord designer** on the Oscillators panel: pick a chord from a key and scale (ChordGun-style grid), and the 4 oscillators take it at once. Voicing, octave and spare-oscillator options.
- **Chord sequencer** (*♫ Chords…* in the Sequencer view): one chord per step, played by the 4 tracks on the 4 oscillators.
- **Snapshots** (*◫ Snapshots* in the program bar): versions of a program kept in the browser, recalled with one click to compare, with a count of the differing parameters. Export and import as JSON.

**Changed**
- The sources are split into `src/` (one CSS file, 15 scripts), and `build.js` makes the single-file `evolver-editor.html` from them. The file name lost its stray double dot (`evolver-editor..html`).

### 2026-11-27
**Changed**
- **Sequencer** redesigned: a Play / Off / Reset radio above each step of each track (Off on Seq 1 only) replaces the Draw / RST / OFF / Clear tools (and the right-click shortcut). Drawing is always on.

**New**
- **Write to another location**: the *Write…* dialog lets you pick the destination bank/program and rename the copy, so the original preset is kept.
- **Note mode** per sequencer track, with note names for oscillator and MIDI Note Out destinations.
- **Note keyboard** with a *Lock* button: pick exactly the notes the pitch tracks may use (scale presets fill it), shared by every Evolver.
- **Die** per track to randomise it, with a strength setting.

### 2026-11-26
**New**
- **Global parameters** popup (button *Global…*): master volume, transpose, BPM, clock divide, MIDI clock, poly chain, input gain, fine tune, MIDI receive and channel. MIDI Transmit is left out on purpose: setting it to Off would cut the editor off.
- **Searchable picker** for mod sources and destinations, grouped by category, with keyboard filtering.
- **− / +** buttons on either side of the program name to step through the 512 programs.

**Changed**
- **Program view** redesigned: two lines of equal-height panels. The envelope graphs and the LFO boxes fill their panel. Noise level moved to Oscillators, and bend range to Controls.
- View order is now **Library · Program · Sequencer**.
- **Mouse wheel**: one step per notch on every knob (it was 2 on wide-range knobs). Hold **Shift** for steps of 10.
- Transpose and Fine Tune in the Global popup use bipolar sliders that fill from the centre, like a pan control.

**Fixed**
- **UI size** had no effect: the page stayed at the same size whatever the setting.

### 2026-11-25
- First release: multi-Evolver program editor, sequencer and library.

---

## Requirements

- **Chrome or Edge** (desktop). Firefox and Safari are not supported.
- A MIDI interface for each Evolver, connected both ways: Evolver MIDI Out → computer, and computer → Evolver MIDI In.
- On the Evolver, the global MIDI settings must allow SysEx to be received and, if you want the editor to follow the front panel, transmitted.

## Getting started

1. Download `evolver-editor.html`.
2. Open it in Chrome or Edge. When prompted, allow the page to **control and reprogram your MIDI devices** (this is the SysEx permission).
3. In each tab, choose the **MIDI In**, **MIDI Out** and **Channel** for one Evolver, then click **Identify**.
4. Click **Receive** to load the current sound, and start turning knobs.

If Chrome refuses SysEx for a local file, serve the folder over `http://localhost` instead. SysEx is only granted to secure origins: `https://` or `http://localhost`. Two ways:
- On Windows, double-click `start-editor.bat`, which needs Python.
- Or run this, then open `http://localhost:8765/evolver-editor.html`:

```
python -m http.server 8765
```

The page can also be hosted on GitHub Pages, which serves it over `https`.

---

## Technical specification

### Web MIDI
- `navigator.requestMIDIAccess({ sysex: true })`.
- Incoming messages go to every tab whose MIDI In resolves to the receiving port.
- Ports are matched by ID first, then by name, so the settings survive reconnects.

### SysEx header
All Evolver messages start with `F0 01 20 01 <type>` and end with `F7`. In that header:
- `01` is the DSI manufacturer ID.
- `20` is the Evolver ID.
- `01` is the file version.

| Type | Message | Body (after type) | Used for |
|---|---|---|---|
| `01` | Program parameter | `pp` `vL` `vH` (value as LS nibble, MS nibble) | live edits, both directions |
| `02` | Program dump | `bank` `prog` + 220 packed bytes | Write; read when received |
| `03` | Edit buffer dump | 220 packed bytes | Send / Receive / .syx |
| `04` | Reset button | — | sequencer reset |
| `05` | Request program dump | `bank` `prog` | (reserved for the librarian) |
| `06` | Request edit buffer | — | Receive, Get |
| `08` | Sequence step parameter | `step` (0–63) `vL` `vH` | live sequencer edits |
| `09` | Main parameter | `pp` (0–14) `vL` `vH` | Global popup |
| `0A` | Waveshape dump | `wave` (0–127) + 293 packed bytes | Waveform view: Send to slot (96–127 only), received, .syx |
| `0B` | Request waveshape dump | `wave` (0–127) | Waveform view: Receive |
| `0E` | Request main parameters | — | find the current bank/program |
| `0F` | Main parameter dump | 16 × (LS, MS) nibbles | bank = param 1, program = param 0; Global popup |
| `10` | Request program name | `bank` `prog` | library, Get, Receive |
| `11` | Program name dump | `bank` `prog` + 16 ASCII bytes | names; also sent on Write |
| `12` | Start/Stop button | — | sequencer start/stop |

Universal Device Inquiry: request `F0 7E 7F 06 01 F7`. The reply is recognised when it carries manufacturer `01` and family `20`.

Program change: `Bn 20 <bank 0–3>` (CC 32), then `Cn <prog 0–127>`.

### Packed data format
Each 7 data bytes are sent as 8 MIDI bytes. The first byte of each packet holds the MS bits of the next 7 bytes (bit 0 = first byte), and those 7 bytes follow with their MS bit cleared. So 192 data bytes become **220** packed bytes (27 full packets + 1 packet of 3 bytes).

### Program data layout (192 bytes)
- Bytes **0–127**: program parameters 0–127, in the order of the Evolver manual (MIDI implementation, Program Parameter Data).
- Bytes **128–191**: sequencer, 4 sequences × 16 steps. Byte = 128 + seq × 16 + step, where seq and step are 0-based.
  - Step values: `0–100` · `101` = **RST** (end of sequence) · `102` = **OFF** (rest, Seq 1 only).
- The program name is **not** part of the dump. It is exchanged with message types `10`/`11`.

### Waveshape data
- 128 signed 16-bit words, each sent LS byte then MS byte: 256 data bytes, packed to **293** bytes (36 full packets + 1 packet of 4 bytes).
- Waveshape number 0–127 = waves 1–128. The Evolver stores only 96–127 (user waves 97–128) and ignores the others.
- The ROM waves are 12 bit two's complement (as in the Prophet-VS); user waves can use the full 16 bits.

### Not implemented (yet)
- Full bank dumps (program data for whole banks) and bank `.syx` files.

### Known uncertainties
These values come from the Evolver manual but are ambiguous there. They have only been partly checked against hardware:
- The names of the synced delay times above 150 (`s32 … st6`).
- LFO amount above 100 is shown as key-sync (`K1…K100`).
- External input mode has 4 entries (Stereo / Left / Right / Split), although the manual's range says 0–2.

---

## Development

The code lives in `src/`. `evolver-editor.html` at the root is **generated** from it: do not edit it by hand.

```
src/
  index.html        page skeleton: bars, views, popups; loads the CSS and the scripts in order
  css/editor.css    all the styles
  js/
    sysex.js        SysEx protocol: header, message types, DSI 7-to-8 packing, dump builders
    params.js       parameter tables, value lists, display formats, Main parameters, Init patch, scales
    state.js        the Evolvers (one per tab) and the shared settings, saved to localStorage
    midi.js         Web MIDI: ports, sending (throttled live edits), requests, incoming messages
    model.js        setParam / setStep: the single path for every change (store, redraw, send)
    widgets.js      h() helper, knobs, selects, searchable mod picker, toggles, envelope graphs
    sequencer.js    sequencer view: step grid, Play/Off/Reset, note mode, notes keyboard, dice
    library.js      library view: names of the 4 x 128 programs
    layout.js       the panels of the Program view
    bars.js         tabs, MIDI bar, program bar, log, view switching
    dialogs.js      Write, confirm box, Global popup
    chords.js       chord designer popup
    fm.js           FM designer panel: Osc 3 / Osc 4 pitch pad with ratio lines
    wave.js         waveform view: waveshape SysEx, pencil, harmonics, tools, Shape chain, undo, Web Audio preview
    snapshots.js    snapshots panel: program versions in localStorage, export / import JSON
    files.js        load / save .syx
    main.js         wiring of the bar buttons, then start-up (loaded last)
build.js            inlines src/ into evolver-editor.html
```

- **Work on `src/index.html`**: open it directly in Chrome. There is no build step to see a change, just reload the page.
- The scripts are **classic scripts, not ES modules**, because Chrome refuses modules on `file://`. They share one global scope and are loaded in the order of `src/index.html`. Each file only declares constants and functions, and `main.js` starts the editor, so a file may use anything declared in another one.
- **Build the release** with Node.js (16 or later, no `npm install` needed):

```
node build.js           # writes evolver-editor.html
node build.js --watch   # rebuilds on every change in src/
```

Commit `evolver-editor.html` together with the `src/` change, so that the download stays a single working file.

## Contributing / new features

This project was designed and written with **Claude** (Anthropic). If you want a new feature, the quickest route is:

1. **Fork** this repository.
2. Open the project with Claude (Claude Code in your fork, or claude.ai with the relevant `src/` files) and describe the feature you want, for example "add bank backup to .syx".
3. Run `node build.js`, then test it with your Evolver. Pull requests are welcome if you think others will benefit.

Issues with clear hardware reports (OS version, what you clicked, what the Evolver displayed) are very welcome too.

## Disclaimer

**Use this editor at your own risk.** The author accepts no liability for any damage or loss that results from using it, in particular:

- **Data loss.** *Write…* and incoming dumps overwrite programs on the synth, and *Send to slot…* overwrites a user waveshape. You cannot undo this from the editor.
- **Unexpected behaviour** of your Evolver or of other MIDI equipment.
- **Hardware damage of any kind.**

Back up your banks with another tool before you write programs. The software is provided "as is", without warranty of any kind, as stated in the MIT license.

## License

[MIT](LICENSE)