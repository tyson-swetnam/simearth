// The music of the planets, written down; ages.js has the music of peoples. Notes are pitch/beats; see score.js for how
// parts are spelled. `key` is how far the home note lies from D, so that landmarks can join in the same key.
// `level` listens to the planet, so a theme changes with the world it belongs to.
// All of it grows from one tune, D A B F# E: see audio/AUDIO.md.

import { AGES } from './ages.js';
import { n, ramp } from './sense.js';

const EARTH_TUNE = `D4/1 A4/1 B4/1 F#4/1 | E4/3 D4/1 | G#4/1 A4/3 | ./1 F#4/1 E4/1 C#4/1 |
  D4/1 A4/1 D5/1 B4/1 | C#5/2 A4/1 F#4/1 | E4/2 G#4/1 B4/1 | A4/4`;
const EARTH_CHORDS = `D3+A3+D4+F#4/4 | D3+G#3+B3+E4/4 | D3+A3+C#4+F#4/4 | C#3+A3+C#4+E4/4 |
  B2+F#3+B3+D4/4 | F#3+A3+C#4+E4/4 | E3+G#3+B3+E4/4 | A2+E3+A3+C#4/4`;

const DARK_TUNE = `F4/1 C5/1 D5/1 | A4/2 G4/1 | F4/1 A4/1 C5/1 | Bb4/3 | G4/1 D5/1 C5/1 | Bb4/1 A4/1 G4/1 | A4/2 G4/1 | F4/3`;
const DARK_CHORDS = `F2+A3+C4/3 | A2+F3+C4/3 | F2+A3+C4/3 | Bb2+F3+D4/3 | G2+Bb3+D4/3 | C3+G3+Bb3/3 | C3+E3+Bb3/3 | F2+A3+C4/3`;
const PALE_TUNE = `F5/1 Bb4/1 A4/1 | D5/2 Eb5/1 | F5/1 D5/1 Bb4/1 | C5/3 | E5/1 A4/1 Bb4/1 | C5/1 D5/1 E5/1 | D5/2 E5/1 | F5/3`;
const PALE_CHORDS = `Bb2+F3+D4/3 | F2+A3+Eb4/3 | Bb2+F3+D4/3 | F2+A3+C4/3 | C3+G3+Bb3/3 | C3+E3+Bb3/3 | C3+G3+Bb3/3 | F2+A3+C4/3`;

export const THEMES = {
  ...AGES,

  'first-light': {
    bpm: 54, bar: 4, gain: 0.72, hall: [6, 0.6],
    parts: {
      ground: { voice: 'sub', wet: 0.1 },
      iron: { voice: 'iron', gain: 0.8, wet: 0.7 },
      dust: { voice: 'dust', gain: 0.8, wet: 0.6 },
      horn: { voice: 'horn', gain: 0.75, wet: 0.9, pan: -0.25 },
      strings: { voice: 'warm', gain: 0.8, wet: 0.6 },
      glass: { voice: 'glass', gain: 0.4, wet: 0.8, pan: 0.3 },
      // The planet is still molten: rock moves under the music.
      rock: { voice: 'rumble', gain: 0.8, wet: 0.3, level: (s) => ramp(s.magma, 0.02, 0.5) },
    },
    order: (s, lap) => (lap ? ['wait', 'call', 'rise', 'call', 'fall'] : ['wait', 'call', 'rise', 'fall']),
    sections: {
      wait: { bars: 6, parts: {
        ground: { line: 'D2/12 | A1+D2/12' }, dust: { line: 'A5/24' },
        iron: { line: './4 D3/8 | ./2 A3/8 ./2', v: 0.8 }, rock: { line: 'D2/7 ./3 D2/9' } } },
      call: { bars: 8, parts: {
        ground: { line: 'D2/16 | D2+A2/16' }, dust: { line: 'D6/16 | A5/16' },
        horn: { line: 'D3/4 | A3/4 | ./8 | D3/4 | A3/6 ./6', v: 0.8 }, iron: { line: './8 D4/7 ./1 | ./8 A3/7', v: 0.7 },
        glass: { line: './10 A5/2 D6/4 | ./10 D6/2 A5/4', v: 0.7 }, rock: { line: './6 D2/8 ./8 D2/7' } } },
      rise: { bars: 8, chords: 'D3+A3+D4/8 | D3+A3+E4/8 | B2+F#3+D4/8 | A2+E3+B3/8', parts: {
        ground: { root: true, oct: -1, v: 0.8 }, strings: { chords: true, v: 0.75 }, dust: { line: 'A5/32', v: 0.7 },
        horn: { line: 'D4/4 | A4/4 | B4/2 A4/2 | D4/4 | ./16', v: 0.65 }, iron: { line: './16 D4/8 | A3/7', v: 0.6 },
        glass: { line: './14 D6/1 A6/1 | ./16', v: 0.6 }, rock: { line: './12 D2/8' } } },
      fall: { bars: 6, parts: {
        ground: { line: 'D2/24' }, strings: { line: 'D3+A3+D4/12 | A3+D4/8', v: 0.6 }, horn: { line: 'B3/2 A3/2 D3/6 ./14', v: 0.7 },
        iron: { line: './8 D3/8', v: 0.7 }, dust: { line: 'A5/20', v: 0.6 }, rock: { line: './8 D2/9' } } },
    },
  },

  earth: {
    bpm: 72, bar: 4, gain: 0.64, hall: [4, 0.55],
    parts: {
      strings: { voice: 'strings', gain: 0.6, wet: 0.45 },
      bass: { voice: 'cello', gain: 0.5, wet: 0.3 },
      harp: { voice: 'harp', gain: 0.55, wet: 0.45, pan: 0.3, level: (s) => 0.35 + 0.65 * ramp(s.flora, 0.02, 0.4) },
      flute: { voice: 'flute', gain: 0.7, wet: 0.6, pan: -0.2 },
      cello: { voice: 'cello', gain: 0.75, wet: 0.45, pan: 0.15 },
      drum: { voice: 'deepdrum', gain: 0.4, wet: 0.35 },
      choir: { voice: 'choir', gain: 0.3, wet: 0.7, level: (s) => 0.3 + 0.7 * ramp(s.fauna, 0, 0.15) },
    },
    order: (s, lap) => (lap % 2 ? ['open', 'tune', 'turn', 'both', 'close'] : ['open', 'tune', 'both', 'turn', 'tune', 'close']),
    sections: {
      open: { bars: 4, chords: 'D3+A3+D4+F#4/4 | D3+G#3+B3+E4/4 | D3+A3+D4+F#4/4 | D3+G#3+B3+E4/4', parts: {
        strings: { chords: true, v: 0.6 }, harp: { arp: [0, 1, 2, 3, 4, 3, 2, 1], oct: 1, v: 0.6 }, bass: { root: true, oct: -1, v: 0.5 } } },
      tune: { bars: 8, chords: EARTH_CHORDS, parts: {
        strings: { chords: true, v: 0.7 }, bass: { root: true, oct: -1, v: 0.6 }, harp: { arp: [0, 1, 2, 3, 4, 3, 2, 1], oct: 1, v: 0.65 },
        flute: { line: EARTH_TUNE, oct: 1, v: 0.8 }, drum: { key: 'D2', beat: 'X.......', v: 0.5 } } },
      both: { bars: 8, chords: EARTH_CHORDS, parts: {
        strings: { chords: true, v: 0.85 }, choir: { chords: true, v: 0.7 }, bass: { root: true, oct: -1, v: 0.75 },
        harp: { arp: [0, 2, 1, 3, 2, 4, 3, 5], oct: 1, v: 0.7 }, flute: { line: EARTH_TUNE, oct: 1, v: 0.9 },
        cello: { line: `./4 | ./1 B3/1 E4/1 B3/1 | ./2 D4/1 A3/1 | A3/2 C#4/2 | D4/2 F#4/2 | ./2 C#4/1 A3/1 | B3/2 E4/2 | ./1 A3/1 B3/1 C#4/1`, v: 0.8 },
        drum: { key: 'D2', beat: 'X.....o.', v: 0.65 } } },
      turn: { bars: 8, chords: 'B2+F#3+B3+D4/4 | F#2+C#3+A3+C#4/4 | G#2+E3+B3+E4/4 | A2+E3+A3+C#4/4 | B2+F#3+B3+D4/4 | D3+A3+D4+F#4/4 | E3+G#3+B3+E4/4 | F#2+C#3+A3+C#4/4', parts: {
        strings: { chords: true, v: 0.6 }, bass: { root: true, oct: -1, v: 0.5 }, harp: { arp: [0, null, 2, null, 3, null, 1, null], oct: 1, v: 0.6 },
        cello: { line: 'B3/2 D4/1 F#4/1 | C#4/3 A3/1 | B3/2 E4/2 | E4/1 C#4/3 | D4/2 F#4/1 B4/1 | A4/3 F#4/1 | G#4/2 F#4/1 E4/1 | F#4/4', v: 0.95 },
        flute: { line: './16 | ./8 | ./2 B5/1 E5/1 | C#5/4', v: 0.5 } } },
      close: { bars: 4, chords: 'D3+A3+D4+F#4/4 | D3+G#3+B3+E4/4 | D3+A3+C#4+F#4/8', parts: {
        strings: { chords: true, v: 0.55 }, harp: { arp: [0, 1, 2, 3, 4, 5, null, null], oct: 1, v: 0.5 }, bass: { root: true, oct: -1, v: 0.4 },
        flute: { line: 'D5/1 A5/1 B5/1 F#5/1 | E5/6', v: 0.6 } } },
    },
  },

  mars: {
    key: 2, bpm: 60, bar: 4, gain: 0.86, hall: [6, 0.5],
    parts: {
      glass: { voice: 'glass', gain: 0.5, wet: 0.9, pan: 0.25 },
      air: { voice: 'shimmer', gain: 0.9, wet: 0.8 },
      cello: { voice: 'muted', gain: 0.55, wet: 0.55, pan: -0.1 },
      low: { voice: 'sub', gain: 0.7, wet: 0.1 },
      pulse: { voice: 'metal', gain: 0.22, wet: 0.35, pan: -0.4 },
      // Warmth arrives with open water and thicker air.
      strings: { voice: 'warm', gain: 0.52, wet: 0.6, level: (s) => 0.38 + 0.62 * thaw(s) },
      harp: { voice: 'harp', gain: 0.45, wet: 0.5, pan: 0.35, level: (s) => ramp(s.flora, 0, 0.08) },
    },
    order: (s, lap) => (thaw(s) > 0.5 ? ['thawed', 'climb', 'thawed', 'still'] : lap % 2 ? ['alone', 'still', 'climb'] : ['still', 'alone', 'climb', 'alone']),
    sections: {
      still: { bars: 6, parts: {
        low: { line: 'E2/16 | E2/8', v: 0.7 }, air: { line: 'B5/12 | E5+B5/12', v: 0.8 },
        glass: { line: './4 B5/3 E6/5 | ./4 C6/2 B5/2 | ./2 E5/2', v: 0.7 }, pulse: { line: 'E4/2 ./6', loop: true, v: 0.7 } } },
      alone: { bars: 8, chords: 'E3+B3/4 | C3+G3+E4/4 | F3+C4/4 | E3+B3/4 | C3+G3/4 | D3+A3/4 | F2+C3+A3/4 | E2+B2+E3/4', parts: {
        low: { line: 'E2/4 C2/4 F2/4 E2/4 C2/4 D2/4 F2/4 E2/4', v: 0.7 }, strings: { chords: true, v: 0.7 }, air: { line: 'B5/16 | A5/8 B5/8', v: 0.5 },
        cello: { line: 'E3/2 B3/2 | C4/2 G3/2 | F3/4 | E3/4 | G3/2 E3/2 | F3/1 E3/1 D3/2 | C3/2 B2/2 | E3/4', v: 0.95 },
        pulse: { line: 'E4/2 ./6', loop: true, v: 0.55 }, glass: { line: './12 E5/2 B5/2 | ./12 B5/1 E6/3', v: 0.55 } } },
      climb: { bars: 8, chords: 'A2+E3+C4/4 | F2+C3+A3/4 | C3+G3+E4/4 | G2+D3+B3/4 | A2+E3+C4/4 | F2+C3+A3/4 | D3+A3+F4/4 | E3+B3+E4/4', parts: {
        low: { root: true, oct: -1, v: 0.55 }, strings: { chords: true, v: 0.9 }, harp: { arp: [0, 1, 2, 3], rate: 1, oct: 1, v: 0.7 },
        cello: { line: 'A3/2 C4/2 | A3/3 G3/1 | E3/2 G3/2 | D3/4 | E3/1 A3/1 C4/1 E4/1 | F4/2 C4/2 | A3/2 F3/2 | E3/4', v: 1 },
        glass: { line: './14 G5/1 B5/1 | ./8 | ./4 | E6/4', v: 0.6 } } },
      thawed: { bars: 8, chords: 'E3+B3+G4/4 | A2+E3+C#4/4 | D3+A3+F#4/4 | E3+B3+G4/4 | E3+B3+G4/4 | G2+D3+B3/4 | A2+E3+C#4/4 | B2+F#3+D4/4', parts: {
        low: { root: true, oct: -1, v: 0.5 }, strings: { chords: true, v: 1 }, harp: { arp: [0, 1, 2, 3, 4, 3, 2, 1], oct: 1, v: 0.7 },
        cello: { line: 'E4/2 B4/2 | C#5/2 A4/2 | F#4/2 A4/2 | E4/4 | G4/2 B4/2 | E5/3 D5/1 | C#5/2 A4/2 | B4/4', v: 0.9 },
        glass: { line: './8 | ./6 F#5/1 A5/1 | B5/4 | ./12', v: 0.6 } } },
    },
  },

  venus: {
    key: -1, bpm: 46, bar: 6, gain: 0.76, hall: [6, 0.8],
    parts: {
      pedal: { voice: 'sub', gain: 0.8, wet: 0.1 },
      brass: { voice: 'lowbrass', gain: 0.7, wet: 0.6 },
      gong: { voice: 'gong', gain: 0.4, wet: 0.6, pan: 0.2 },
      heat: { voice: 'shimmer', gain: 0.7, wet: 0.7, level: (s) => ramp(s.temp ?? 460, 60, 350) },
      thunder: { voice: 'rumble', gain: 1, wet: 0.5, pan: -0.3 },
      bell: { voice: 'glass', gain: 0.3, wet: 0.8, pan: 0.3 },
      strings: { voice: 'warm', gain: 0.65, wet: 0.6 },
      horn: { voice: 'horn', gain: 0.9, wet: 0.7 },
    },
    // It will not play the tune until the ground is cool enough to stand water.
    order: (s, lap) => (n(s.temp, 460) < 100 ? ['cool', 'press', 'cool'] : lap % 2 ? ['press', 'toll', 'press', 'glow'] : ['glow', 'press', 'toll', 'press']),
    sections: {
      glow: { bars: 4, parts: {
        pedal: { line: 'C#2/24' }, heat: { line: 'F5+G5/12 | A5+G5/12', v: 0.9 }, thunder: { line: './3 C#2/7 ./8 C#2/5' }, gong: { line: 'C#2/1 ./17 G2/1', v: 0.5 } } },
      press: { bars: 4, parts: {
        pedal: { line: 'C#2/12 | C#2/12' }, brass: { line: 'C#3+G3/5 ./1 | C#3+D#3+A3/5 ./1 | F3+G3+B3/5 ./1 | C#3+D#3+G3/6', v: 0.75 },
        gong: { line: './6 C#2/1 ./11 A1/1', v: 0.6 }, heat: { line: 'G5+B5/24', v: 0.7 }, thunder: { line: './14 C#2/8', v: 0.8 } } },
      toll: { bars: 4, parts: {
        pedal: { line: 'C#2/24', v: 0.8 }, bell: { line: 'G4/2 F4/1 D#4/3 | ./6 | A4/2 G4/1 C#4/3 | ./6', v: 0.9 },
        brass: { line: './6 | C#3+G3/5 ./7 | D#3+A3/5', v: 0.5 }, thunder: { line: './8 C#2/6', v: 0.7 }, heat: { line: 'F5+A5/24', v: 0.6 } } },
      cool: { bars: 6, chords: 'C#3+G#3+F4/6 | F#2+C#3+A#3/6 | D#3+A#3+F#4/6 | G#2+D#3+C4/6 | A#2+F3+C#4/6 | F#2+C#3+A#3/3 G#2+D#3+C4/3', parts: {
        pedal: { root: true, oct: -1, v: 0.6 }, strings: { chords: true, v: 0.85 }, gong: { line: 'C#2/1', v: 0.4 },
        horn: { line: 'C#4/1 G#4/1 A#4/1 F4/3 | D#4/2 C#4/4 | F#4/1 G#4/1 A#4/2 F#4/2 | G#4/6 | C#4/1 G#4/1 A#4/1 C#5/3 | A#4/3 G#4/3', v: 0.75 },
        bell: { line: './6 | ./4 F#5/1 A#5/1 | ./6 | ./2 C5/1 D#5/1 G#5/2', v: 0.7 }, thunder: { line: './20 C#2/8', v: 0.35 } } },
    },
  },

  sirocco: {
    key: -5, bpm: 84, bar: 3.5, gain: 1.2, hall: [3, 0.6],
    parts: {
      drone: { voice: 'reed', gain: 0.3, wet: 0.3 },
      low: { voice: 'sub', gain: 0.55, wet: 0.05 },
      psaltery: { voice: 'psaltery', gain: 0.8, wet: 0.5, pan: 0.2 },
      log: { voice: 'log', gain: 0.75, wet: 0.25, pan: -0.25, level: (s) => 1 - 0.8 * ramp(s.rain, 500, 1100) },
      deep: { voice: 'deepdrum', gain: 0.36, wet: 0.2, level: (s) => 1 - 0.7 * ramp(s.rain, 500, 1100) },
      sand: { voice: 'sand', gain: 0.5, wet: 0.3, pan: 0.4 },
      strings: { voice: 'warm', gain: 0.8, wet: 0.5, level: (s) => 0.35 + 0.65 * ramp(s.rain, 250, 900) },
      reed: { voice: 'bone', gain: 0.55, wet: 0.6, pan: -0.15 },
    },
    order: (s, lap) => (lap % 2 ? ['walk', 'tune', 'answer', 'tune', 'far'] : ['far', 'walk', 'tune', 'high', 'answer', 'tune']),
    sections: {
      far: { bars: 6, parts: {
        low: { line: 'A2/10.5 | A2/10.5', v: 0.7 }, drone: { line: 'A2+E3/10 ./.5 | A2+E3/10', v: 0.7 }, sand: { key: 'A7', beat: '..o....', v: 0.7 },
        reed: { line: './3.5 | A4/1.5 E5/1 F5/1 | C#5/1.5 B4/2 | ./3.5 | F5/1.5 E5/1 C#5/1 | A4/3.5', v: 0.8 } } },
      walk: { bars: 4, parts: {
        low: { line: 'A2/14', v: 0.6 }, drone: { line: 'A2+E3/13.5', v: 0.6 }, sand: { key: 'A7', beat: 'o.xo.o.', v: 0.8 },
        log: { key: 'A3', high: 7, beat: 'X..x.x.X.ox.xo', v: 0.8 }, deep: { key: 'A1', beat: 'X......', v: 0.8 } } },
      tune: { bars: 8, chords: 'A2+E3+C#4/3.5 | A2+E3+B3/3.5 | A2+E3+C#4/3.5 | F2+C#3+A3/3.5 | A2+E3+C#4/3.5 | D3+A3+F4/3.5 | G2+D3+B3/3.5 | A2+E3+A3/3.5', parts: {
        low: { root: true, v: 0.6 }, drone: { line: 'A2+E3/27', v: 0.5 }, strings: { chords: true, v: 0.55 }, sand: { key: 'A7', beat: 'o.xo.o.', v: 0.8 },
        log: { key: 'A3', high: 7, beat: 'X..x.x.X.ox.xo', v: 0.75 }, deep: { key: 'A1', beat: 'X..x...', v: 0.75 },
        psaltery: { line: 'A3/1.5 E4/1 F4/1 | C#4/1.5 B3/2 | A3/1.5 E4/1 G4/1 | F4/1.5 E4/2 | A4/1.5 G4/.5 F4/.5 E4/1 | F4/1.5 D4/1 C#4/1 | D4/1.5 C#4/1 B3/1 | A3/3.5', v: 1 } } },
      high: { bars: 8, chords: 'A2+E3+C#4/3.5 | D3+A3+F4/3.5 | A2+E3+C#4/3.5 | G2+D3+B3/3.5 | F2+C#3+A3/3.5 | G2+D3+B3/3.5 | D3+A3+F4/3.5 | E3+G#3+B3/3.5', parts: {
        low: { root: true, v: 0.6 }, strings: { chords: true, v: 0.6 }, sand: { key: 'A7', beat: 'o.xo.o.', v: 0.8 },
        log: { key: 'A3', high: 7, beat: 'X..x.x.X.xx.xx', v: 0.8 }, deep: { key: 'A1', beat: 'X..x.o.', v: 0.8 },
        psaltery: { arp: [0, 1, 2, 3, 2, 1, 2], oct: 0, v: 0.55 },
        reed: { line: 'E5/1.5 C#5/1 E5/1 | F5/2.5 D5/1 | E5/1.5 A4/2 | B4/1.5 D5/1 G5/1 | F5/1.5 E5/1 C#5/1 | D5/1.5 B4/2 | A4/1.5 D5/1 F5/1 | E5/3.5', v: 0.9 } } },
      answer: { bars: 8, chords: 'D3+A3+F4/3.5 | A2+E3+C#4/3.5 | G2+D3+B3/3.5 | A2+E3+C#4/3.5 | D3+A3+F4/3.5 | F3+A3+C#4/3.5 | G2+D3+B3/3.5 | A2+E3+C#4/3.5', parts: {
        low: { root: true, v: 0.5 }, strings: { chords: true, v: 0.9 }, sand: { key: 'A7', beat: 'o......', v: 0.7 }, deep: { key: 'A1', beat: 'X......', v: 0.4 },
        psaltery: { line: 'D4/1.5 F4/1 A4/1 | E4/3.5 | D4/1.5 B3/1 D4/1 | C#4/3.5 | A4/1.5 F4/1 D4/1 | C#4/1.5 F4/2 | D4/1.5 B3/1 G3/1 | A3/3.5', v: 0.8 } } },
    },
  },

  rime: {
    key: -3, bpm: 50, bar: 6, gain: 0.98, hall: [6, 0.35],
    parts: {
      glass: { voice: 'glass', gain: 1.1, wet: 0.9, pan: 0.2 },
      hum: { voice: 'hum', gain: 0.55, wet: 0.7 },
      celesta: { voice: 'celesta', gain: 0.4, wet: 0.8, pan: -0.35 },
      // The moon drags at the ice.
      groan: { voice: 'groan', gain: 0.8, wet: 0.5, level: (s) => 0.25 + 0.75 * ramp(s.tide ?? 2, 0.5, 4) },
      low: { voice: 'sub', gain: 0.6, wet: 0.1 },
      strings: { voice: 'strings', gain: 0.5, wet: 0.6 },
      ice: { voice: 'dust', gain: 0.9, wet: 0.7, level: (s) => ramp(s.ice ?? 1, 0.05, 0.6) },
    },
    order: (s, lap) => (n(s.ice, 1) < 0.5 ? ['frozen', 'break', 'below', 'break'] : lap % 2 ? ['below', 'frozen', 'below'] : ['frozen', 'below', 'frozen']),
    sections: {
      frozen: { bars: 5, chords: 'B2+F#3+D4/6 | G2+D3+B3/6 | G2+D3+B3/6 | D3+A3+F#4/6 | B2+F#3+C#4/6', parts: {
        hum: { chords: true, v: 0.6 }, ice: { line: 'B5/30' }, low: { line: './24 B1/6', v: 0.5 }, groan: { line: './2 B1/6 ./9 G1/7', v: 0.8 },
        glass: { line: 'B4/2 F#5/2 G5/2 | D5/3 C#5/3 | B4/2 F#5/2 B5/2 | A5/3 F#5/3 | B4/6', v: 0.85 },
        celesta: { line: './6 | ./4 F#6/1 D6/1 | ./6 | ./4 E6/1 C#6/1 | ./3 F#6/1 B6/2', v: 0.7 } } },
      below: { bars: 4, chords: 'B2+F#3+D4/6 | G2+D3+B3/6 | E3+B3+G4/6 | F#2+C#3+A3/6', parts: {
        low: { root: true, oct: -1, v: 0.6 }, hum: { chords: true, v: 0.85 }, groan: { line: './1 B1/7 ./6 E1/7', v: 1 }, ice: { line: 'F#5/24', v: 0.8 },
        strings: { line: 'F#4/3 E4/3 | D4/6 | E4/3 F#4/3 | C#4/6', v: 0.6 }, celesta: { line: './5 B5/1 | ./2 D6/1 F#6/3 | ./6 | ./3 A5/1 C#6/1 E6/1', v: 0.6 } } },
      break: { bars: 6, chords: 'B2+F#3+B3+F#4/6 | D3+A3+D4+A4/6 | E3+B3+E4+B4/6 | G2+D3+G3+D4/6 | A2+E3+A3+E4/6 | F#2+C#3+F#3+C#4/6', parts: {
        low: { root: true, oct: -1, v: 0.7 }, strings: { chords: true, v: 0.95 }, hum: { chords: true, v: 0.6 }, groan: { line: 'B1/5 ./13 E1/6', v: 0.7 },
        glass: { line: 'B4/1 F#5/1 G5/1 D5/3 | C#5/2 A5/4 | B4/1 E5/1 G5/1 B5/3 | A5/2 G5/4 | E5/1 A5/1 C#6/1 B5/3 | A5/2 F#5/4', v: 0.95 },
        celesta: { arp: [0, 2, 1, 3, 2, 4], rate: 1, oct: 2, v: 0.55 } } },
    },
  },

  petalworld: {
    key: 3, bpm: 96, bar: 3, gain: 0.91, hall: [2.4, 0.5],
    parts: {
      // Whichever flower covers more ground leads the dance.
      dark: { voice: 'reed', gain: 0.85, wet: 0.35, pan: -0.25, level: (s) => 0.35 + 0.65 * ramp(share(s), 0.05, 0.45) },
      pale: { voice: 'celesta', gain: 0.7, wet: 0.5, pan: 0.3, skew: (s) => 0.45 * ramp(s.star, 1.15, 1.45), level: (s) => 0.35 + 0.65 * ramp(1 - share(s), 0.05, 0.45) },
      bass: { voice: 'pizz', gain: 1.2, wet: 0.2 },
      chuck: { voice: 'pizz', gain: 0.75, wet: 0.25, pan: 0.1 },
      box: { voice: 'musicbox', gain: 0.22, wet: 0.5, pan: 0.45 },
      strings: { voice: 'warm', gain: 0.5, wet: 0.5 },
    },
    order: (s, lap) => (lap % 2 ? ['dark', 'pale', 'shade', 'pale', 'dark', 'rest'] : ['rest', 'dark', 'pale', 'shade', 'dark', 'pale']),
    sections: {
      rest: { bars: 4, chords: 'F2+A3+C4/3 | C3+G3+Bb3/3 | F2+A3+C4/3 | C3+E3+Bb3/3', parts: {
        bass: { arp: [0, null, null], rate: 1, v: 0.8 }, chuck: { arp: [null, 1, 2], rate: 1, v: 0.7 }, box: { arp: [1, 2, 4, 5, 4, 2], oct: 1, v: 0.6 } } },
      dark: { bars: 8, chords: DARK_CHORDS, parts: {
        bass: { arp: [0, null, null], rate: 1, v: 0.85 }, chuck: { arp: [null, 1, 2], rate: 1, v: 0.75 }, dark: { line: DARK_TUNE, oct: -1, v: 0.95 },
        pale: { line: './3 | ./1 C6/1 A5/1 | ./3 | ./1 D6/.5 Bb5/.5 F5/1 | ./3 | ./2 E5/.5 G5/.5 | ./3 | ./1 A5/.5 C6/.5 F6/1', v: 0.55 }, strings: { chords: true, v: 0.4 } } },
      pale: { bars: 8, chords: PALE_CHORDS, parts: {
        bass: { arp: [0, null, null], rate: 1, v: 0.85 }, chuck: { arp: [null, 1, 2], rate: 1, v: 0.7 }, pale: { line: PALE_TUNE, v: 0.95 },
        dark: { line: 'Bb2/3 | A2/3 | Bb2/2 D3/1 | C3/3 | C3/2 E3/1 | G3/3 | Bb3/2 G3/1 | F3/3', v: 0.5 }, box: { arp: [2, 4, 5], rate: 1, oct: 1, v: 0.4 } } },
      shade: { bars: 8, chords: 'D3+A3+F4/3 | G2+D3+Bb3/3 | C3+G3+E4/3 | F2+C3+A3/3 | Bb2+F3+D4/3 | G2+D3+Bb3/3 | C3+G3+E4/3 | C3+G3+Bb3/3', parts: {
        bass: { arp: [0, null, null], rate: 1, v: 0.7 }, strings: { chords: true, v: 0.7 }, box: { arp: [2, null, 4], rate: 1, oct: 1, v: 0.5 },
        dark: { line: 'D3/1 F3/1 A3/1 | Bb3/2 A3/1 | G3/1 C4/1 Bb3/1 | A3/3 | ./12', v: 0.9 },
        pale: { line: './12 | D5/1 C5/1 Bb4/1 | A4/1 G4/1 Bb4/1 | G4/1 E4/1 C5/1 | Bb4/1 A4/1 G4/1', v: 0.9 } } },
    },
  },
};

/** How far Mars has come: warmth, water and air together. */
function thaw(s) {
  return ramp(s.temp ?? -60, -25, 8) * 0.7 + ramp(s.pressure, 0.05, 0.5) * 0.3;
}
/** Dark petals as a share of all petals. */
function share(s) {
  return n(s.darkShare, 0.5);
}
