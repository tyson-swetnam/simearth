// The music of the young planet and of its peoples, age by age. See themes.js for the notation.
import { n, ramp } from './sense.js';

const kinds = (s) => (s.clades ?? []).filter((x) => x > 0).length;
const strife = (s) => { const p = s.polities ?? []; return p.length ? p.reduce((a, x) => a + ramp(x.unrest, 0.1, 0.7) * 0.5 + (x.war > 0 ? 0.5 : 0), 0) / p.length : 0; };

const BLOOM = 'D3+A3+F#4/6 | D3+A3+F#4/6 | E3+B3+G#4/6 | E3+B3+G#4/6 | B2+F#3+D4/6 | F#2+C#3+A3/6 | G#2+E3+B3/6 | A2+E3+C#4/6';
const FURROW = 'G2+D3+B3/2 | G2+D3+B3/2 | F2+C3+A3/2 | C3+G3+E4/2 | G2+D3+B3/2 | E2+B2+G3/2 | F2+C3+A3/2 | G2+D3+B3/2 | C3+G3+E4/2 | G2+D3+B3/2 | F2+C3+A3/2 | D3+A3+F4/2 | G2+D3+B3/2 | C3+G3+E4/2 | F2+C3+A3/2 | G2+D3+B3/2';
const FURROW_TUNE = 'G4/1 D5/1 | E5/.5 B4/.5 A4/1 | A4/.5 C5/.5 F5/1 | E5/2 | D5/1 B4/1 | B4/.5 A4/.5 G4/1 | F4/.5 A4/.5 C5/.5 A4/.5 | G4/2 | E5/1 G5/1 | D5/.5 B4/.5 G4/1 | C5/1 A4/1 | F4/.5 A4/.5 D5/1 | G4/1 D5/1 | E5/.5 D5/.5 C5/1 | A4/.5 F4/.5 A4/1 | G4/2';
const BRONZE = 'C3+G3+E4/4 | Bb2+F3+D4/4 | F2+C3+A3/4 | C3+G3+E4/4 | A2+E3+C4/4 | Bb2+F3+D4/4 | F2+C3+A3/2 G2+D3+Bb3/2 | C3+G3+E4/4';
const SAIL = 'D3+A3+F#4/6 | G2+D3+B3/6 | D3+A3+F#4/6 | A2+E3+C#4/6 | B2+F#3+D4/6 | G2+D3+B3/6 | E3+B3+G4/3 A2+E3+C#4/3 | D3+A3+F#4/6';
const SAIL_TUNE = 'D4/3 A4/3 | B4/2 A4/1 G4/3 | F#4/2 E4/1 D4/2 F#4/1 | E4/6 | D5/3 B4/3 | G4/2 A4/1 B4/2 D5/1 | B4/2 G4/1 E4/2 C#4/1 | D4/6';
const STEAM = 'E3+B3+G4/4 | C3+G3+E4/4 | A2+E3+C4/4 | B2+F#3+D#4/4 | E3+B3+G4/4 | G2+D3+B3/4 | A2+E3+C4/2 F#2+C3+A3/2 | B2+F#3+D#4/4';
const STEAM_TUNE = 'E4/.5 B4/.5 C5/.5 G4/.5 F#4/2 | E4/.5 G4/.5 C5/.5 B4/.5 G4/2 | A4/.5 C5/.5 E5/.5 D5/.5 C5/1 A4/1 | B4/3 F#4/1 | E4/.5 B4/.5 E5/.5 D5/.5 B4/2 | D5/1 B4/1 G4/1 A4/1 | C5/1 A4/1 F#4/1 C5/1 | B4/4';
const ATOM = 'F#2+C#3+A3/5 | D3+A3+F#4/5 | B2+F#3+D4/5 | C#3+G#3+E4/5 | F#2+C#3+A3/5 | A2+E3+C#4/5 | D3+A3+F#4/5 | C#3+G#3+F4/5';
const CURRENT = 'D3+A3+F#4/4 | E3+B3+G#4/4 | B2+F#3+D4/4 | A2+E3+C#4/4 | D3+A3+F#4/4 | E3+B3+G#4/4 | F#2+C#3+A3/4 | E3+B3+G#4/4';
const STAR = 'D3+A3+D4+F#4/4 | A2+E3+C#4/4 | B2+F#3+D4/4 | G2+D3+B3/4 | D3+A3+D4+F#4/4 | F#2+C#3+A3/4 | G2+D3+B3/4 | A2+E3+C#4/4';
const STAR_HIGH = 'E3+B3+E4+G#4/4 | B2+F#3+D#4/4 | C#3+G#3+E4/4 | A2+E3+C#4/4 | E3+B3+E4+G#4/4 | G#2+D#3+B3/4 | A2+E3+C#4/4 | B2+F#3+D#4/4';

export const AGES = {
  'phase-forge': {
    key: 0, bpm: 54, bar: 4, gain: 0.91, hall: [6, 0.75],
    parts: {
      rock: { voice: 'rumble', gain: 1, wet: 0.3 }, ground: { voice: 'sub', gain: 0.8, wet: 0.1 }, iron: { voice: 'iron', gain: 1, wet: 0.7 },
      scrape: { voice: 'metal', gain: 0.2, wet: 0.9, pan: 0.4 }, gong: { voice: 'gong', gain: 0.4, wet: 0.6, pan: -0.3 }, ash: { voice: 'dust', gain: 0.7, wet: 0.5 },
    },
    order: () => ['seethe', 'crack'],
    sections: {
      seethe: { bars: 5, parts: { ground: { line: 'D2/8 A2/8 D2/4', v: 0.8 }, rock: { line: './1 D2/7 ./2 A1/8', v: 0.8 }, iron: { line: 'D3/8 ./2 A3/8', v: 0.8 }, ash: { line: 'D5/20' }, scrape: { line: './6 D4/2 ./7 A3/2', v: 0.6 } } },
      crack: { bars: 5, parts: { ground: { line: 'A1/8 D2/12', v: 0.8 }, rock: { line: 'D2/5 ./1 A2/5 ./3 D2/6' }, gong: { line: 'D2/8 ./4 A2/8', v: 0.7 }, iron: { line: './3 A3/7 ./1 E4/7', v: 0.7 }, scrape: { line: './3 A4/1 D4/2 ./8 E4/2', v: 0.5 }, ash: { line: 'A5/20', v: 0.7 } } },
    },
  },
  'phase-broth': {
    key: 0, bpm: 54, bar: 4, gain: 0.99, hall: [4.5, 0.6],
    parts: {
      pad: { voice: 'warm', gain: 0.55, wet: 0.6 }, low: { voice: 'sub', gain: 0.6, wet: 0.1 }, drops: { voice: 'dust', gain: 0.9, wet: 0.7 },
      bubble: { voice: 'marimba', gain: 0.6, wet: 0.5, pan: -0.3, level: (s) => 0.4 + 0.6 * ramp(s.micro, 0.01, 0.4) }, second: { voice: 'marimba', gain: 0.5, wet: 0.6, pan: 0.35, level: (s) => ramp(s.micro, 0.05, 0.5) },
      tune: { voice: 'glass', gain: 0.55, wet: 0.8, pan: 0.1 },
    },
    order: (s, lap) => (lap % 2 ? ['stir', 'warm'] : ['warm', 'stir']),
    sections: {
      warm: { bars: 8, chords: 'D3+A3+F4/8 | G2+D3+B3/8 | D3+A3+E4/8 | A2+E3+C4/8', parts: { pad: { chords: true, v: 0.8 }, low: { root: true, oct: -1, v: 0.5 }, drops: { line: 'A5/32' }, bubble: { arp: [0, null, 1, 2, null, 1, null, 3], v: 0.6 }, second: { arp: [2, 3, null, 4], rate: 0.75, oct: 1, v: 0.45 }, tune: { line: 'D4/4 | A4/4 | B4/8 | ./8 | A4/2 G4/2 E4/4', v: 0.8 } } },
      stir: { bars: 8, chords: 'B2+F3+D4/8 | C3+G3+E4/8 | G2+D3+B3/8 | A2+E3+C4/8', parts: { pad: { chords: true, v: 0.8 }, low: { root: true, oct: -1, v: 0.5 }, drops: { line: 'D6/32' }, bubble: { arp: [0, 1, null, 2, 3, null, 2, 1], v: 0.65 }, second: { arp: [3, null, 4, 2, null], rate: 0.75, oct: 1, v: 0.45 }, tune: { line: './4 F4/2 A4/2 | G4/8 | ./2 B4/2 D5/4 | C5/2 B4/2 A4/4', v: 0.75 } } },
    },
  },
  'phase-bloom': {
    key: 0, bpm: 208, bar: 6, gain: 0.91, hall: [2.8, 0.5],
    parts: {
      // One more line joins for each kind of animal alive, up to six.
      marimba: { voice: 'marimba', gain: 0.7, wet: 0.35, pan: -0.35 }, bass: { voice: 'pizz', gain: 1, wet: 0.2 },
      flute: { voice: 'flute', gain: 0.6, wet: 0.5, pan: 0.15, level: (s) => ramp(kinds(s), 0, 2) }, pizz: { voice: 'pizz', gain: 0.8, wet: 0.3, pan: 0.4, level: (s) => ramp(kinds(s), 1, 3) },
      shimmer: { voice: 'tick', gain: 0.3, wet: 0.3, pan: 0.6, level: (s) => ramp(kinds(s), 2, 4) }, second: { voice: 'pipe', gain: 0.7, wet: 0.5, pan: -0.2, level: (s) => ramp(kinds(s), 3, 5) },
      strings: { voice: 'strings', gain: 0.45, wet: 0.45, level: (s) => 0.2 + 0.8 * ramp(kinds(s), 4, 6) },
    },
    order: (s, lap) => (lap % 2 ? ['weave', 'song', 'weave', 'turn'] : ['weave', 'song', 'turn', 'song']),
    sections: {
      weave: { bars: 8, chords: BLOOM, parts: { marimba: { arp: [0, 2, 1, 3, 2, 4], rate: 1, v: 0.7 }, bass: { arp: [0, null, null, 1, null, null], rate: 1, v: 0.8 }, pizz: { arp: [null, 4, null, 3, null, 5], rate: 1, v: 0.6 }, shimmer: { key: 'A7', beat: 'o.xo.x', rate: 1, v: 0.7 }, strings: { chords: true, v: 0.6 } } },
      song: { bars: 8, chords: BLOOM, parts: { marimba: { arp: [0, 2, 1, 3, 2, 4], rate: 1, v: 0.6 }, bass: { arp: [0, null, null, 1, null, null], rate: 1, v: 0.8 }, pizz: { arp: [null, 4, null, 3, null, 5], rate: 1, v: 0.5 }, shimmer: { key: 'A7', beat: 'o.xo.x', rate: 1, v: 0.7 }, strings: { chords: true, v: 0.7 },
        flute: { line: 'D5/2 A5/2 B5/2 | F#5/3 E5/3 | G#5/2 B5/2 E6/2 | B5/6 | D6/2 B5/2 F#5/2 | A5/3 F#5/3 | G#5/2 E5/2 B4/2 | C#5/6', v: 0.8 }, second: { line: './6 | D5/2 A4/2 B4/2 | E5/6 | G#4/2 B4/2 E5/2 | F#5/6 | C#5/3 A4/3 | B4/6 | A4/2 C#5/2 E5/2', v: 0.6 } } },
      turn: { bars: 8, chords: 'G#2+D3+B3/6 | A2+E3+C#4/6 | B2+F#3+D4/6 | B2+F#3+D4/6 | G#2+D3+B3/6 | A2+E3+C#4/6 | E3+B3+G#4/6 | A2+E3+C#4/6', parts: { marimba: { arp: [0, 1, 2, 3, 2, 1], rate: 1, v: 0.65 }, bass: { arp: [0, null, null, null, null, null], rate: 1, v: 0.8 }, strings: { chords: true, v: 0.9 }, shimmer: { key: 'A7', beat: 'o.....', rate: 1, v: 0.6 }, second: { line: 'B4/3 D5/3 | C#5/4 A4/2 | F#4/3 B4/3 | D5/6 | B4/3 G#4/3 | A4/3 C#5/3 | B4/3 E5/3 | C#5/6', v: 0.75 }, flute: { line: './12 | ./6 | ./2 F#5/2 A5/2 | G#5/6 | ./6 | ./2 B5/2 G#5/2 | A5/6', v: 0.6 } } },
    },
  },
  'phase-dawn': {
    key: 0, bpm: 60, bar: 4, gain: 0.65, hall: [5, 0.5],
    parts: {
      voice: { voice: 'voice', gain: 0.9, wet: 0.9 }, stone: { voice: 'stone', gain: 0.6, wet: 0.7, pan: -0.3 }, answer: { voice: 'stone', gain: 0.45, wet: 0.8, pan: 0.45 },
      air: { voice: 'shimmer', gain: 0.6, wet: 0.7 }, hum: { voice: 'hum', gain: 0.5, wet: 0.7 }, low: { voice: 'sub', gain: 0.5, wet: 0.1 }, night: { voice: 'tick', gain: 0.12, wet: 0.5, pan: 0.6 },
    },
    // The stones find a steady beat once someone is there to keep it.
    order: (s) => (n(s.tech) > 0 || n(s.nations) > 0 ? ['steady', 'steady'] : ['listen', 'try']),
    sections: {
      listen: { bars: 6, parts: { voice: { line: './4 | D4/2 A4/2 | B4/4 | ./4 | A4/1 G4/1 E4/2 | D4/4', v: 0.8 }, stone: { line: 'D5/1.5 D5/3.5 E5/2 ./4 D5/.7 D5/3.3 ./3 E5/3', v: 0.8 }, answer: { line: './3 G5/6 ./3 G5/1 A5/6', v: 0.7 }, air: { line: 'A5/12 E5/12', v: 0.6 }, low: { line: 'D2/24', v: 0.5 }, night: { key: 'A6', beat: 'ooo...ooo.......', rate: 0.25 } } },
      try: { bars: 6, parts: { voice: { line: 'F4/2 G4/2 | A4/4 | ./4 | C5/2 B4/1 G4/1 | A4/8', v: 0.8 }, hum: { line: 'D3+A3/8 G3+B3/8 D3+A3/8', v: 0.5 }, stone: { line: './1 D5/1 D5/1.5 D5/1 E5/3 D5/1 D5/1 D5/3 ./2 E5/1 D5/3', v: 0.85 }, answer: { line: './4 G5/.6 G5/5 A5/3 ./3 G5/4', v: 0.7 }, air: { line: 'D6/12 A5/12', v: 0.6 }, night: { key: 'A6', beat: 'ooo...ooo.......', rate: 0.25 } } },
      steady: { bars: 6, chords: 'D3+A3+F4/8 | G2+D3+B3/8 | D3+A3+E4/8', parts: { voice: { line: 'D4/2 A4/2 | B4/4 | ./2 G4/2 | B4/2 D5/2 | E5/2 A4/2 | D5/4', v: 0.85 }, hum: { chords: true, v: 0.6 }, stone: { key: 'D5', beat: 'X...x.x.', v: 0.8 }, answer: { key: 'G5', beat: '..X....x', v: 0.7 }, low: { root: true, oct: -1, v: 0.5 }, night: { key: 'A6', beat: 'ooo...ooo.......', rate: 0.25 } } },
    },
  },

  'age-ember': {
    key: 0, bpm: 66, bar: 4, gain: 1.13, hall: [2.6, 0.7],
    parts: {
      drum: { voice: 'frame', gain: 0.55, wet: 0.25, pan: -0.15 }, flute: { voice: 'bone', gain: 0.48, wet: 0.5, pan: 0.2 }, hum: { voice: 'hum', gain: 0.85, wet: 0.45 }, fire: { voice: 'dust', gain: 0.6, wet: 0.1 },
      voices: { voice: 'aah', gain: 0.4, wet: 0.5, pan: -0.25 }, rattle: { voice: 'seeds', gain: 0.4, wet: 0.2, pan: 0.4 }, low: { voice: 'sub', gain: 0.4, wet: 0.1 },
    },
    order: (s, lap) => (lap % 2 ? ['call', 'circle', 'call'] : ['fire', 'call', 'circle']),
    sections: {
      fire: { bars: 4, parts: { fire: { line: 'D3/16' }, hum: { line: 'D3+A3/15', v: 0.6 }, low: { line: 'D2/16', v: 0.5 }, drum: { key: 'D3', beat: 'X..o..x.', v: 0.6 } } },
      call: { bars: 8, parts: { fire: { line: 'D3/32' }, hum: { line: 'D3+A3/15 ./1 D3+A3/8 C3+G3/4 D3+A3/4', v: 0.6 }, low: { line: 'D2/32', v: 0.4 }, drum: { key: 'D3', beat: 'X..ox.x.', v: 0.7 }, rattle: { key: 'A7', beat: '..o...o.', v: 0.7 }, flute: { line: 'D5/1 A5/1 C6/1 F5/1 | G5/4 | ./8 | A5/1 C6/1 D6/1 A5/1 | F5/1 G5/1 D5/2 | ./8', v: 0.85 }, voices: { line: './8 | D4+A4/2 F4+C5/1 D4+A4/1 | G4+D5/4 | ./8 | A3+F4/2 C4+G4/2 | D4+A4/4', v: 0.7 } } },
      circle: { bars: 8, parts: { fire: { line: 'D3/32' }, hum: { line: 'D3+A3/8 F3+C4/8 G3+D4/8 D3+A3/8', v: 0.7 }, drum: { key: 'D3', high: 5, beat: 'X.xoX.xx', v: 0.8 }, rattle: { key: 'A7', beat: 'o.x.o.xo', v: 0.8 }, voices: { line: 'D4/1 F4/1 G4/2 | A4/4 | C5/1 A4/1 G4/2 | F4/4 | G4/1 A4/1 C5/2 | D5/4 | C5/1 A4/1 F4/1 G4/1 | D4/4', v: 0.8 }, flute: { line: './4 | ./2 D6/.5 C6/.5 A5/1 | ./4 | ./2 C6/.5 A5/.5 G5/1 | ./4 | ./2 F6/.5 D6/.5 C6/1 | ./4 | D5/1 A5/3', v: 0.65 } } },
    },
  },
  'age-furrow': {
    key: 5, bpm: 88, bar: 2, gain: 1.25, hall: [2.2, 0.55],
    parts: {
      lute: { voice: 'lute', gain: 0.8, wet: 0.3, pan: -0.25 }, clap: { voice: 'clap', gain: 0.4, wet: 0.3, pan: 0.2 }, seeds: { voice: 'seeds', gain: 0.5, wet: 0.2, pan: 0.45 },
      reed: { voice: 'pipe', gain: 1.1, wet: 0.4, pan: 0.15 }, bass: { voice: 'pizz', gain: 1, wet: 0.2 }, drum: { voice: 'frame', gain: 0.4, wet: 0.25 }, second: { voice: 'fiddle', gain: 0.4, wet: 0.4, pan: -0.4 }, hum: { voice: 'choir', gain: 0.4, wet: 0.5 },
    },
    order: (s, lap) => (lap % 2 ? ['two', 'three', 'four', 'one'] : ['one', 'two', 'three', 'four']),
    sections: {
      one: { bars: 16, chords: FURROW, parts: { lute: { arp: [0, 1, 2, 1], rate: 0.5, v: 0.7 }, seeds: { key: 'A7', beat: 'x.ox', v: 0.7 }, reed: { line: FURROW_TUNE, v: 0.75 } } },
      two: { bars: 16, chords: FURROW, parts: { lute: { arp: [0, 2, 1, 3, 2, 1, 2, 1], rate: 0.25, v: 0.6 }, seeds: { key: 'A7', beat: 'x.ox', v: 0.7 }, clap: { key: 'A5', beat: '..X.', v: 0.7 }, bass: { root: true, v: 0.7 }, reed: { line: FURROW_TUNE, v: 0.8 } } },
      three: { bars: 16, chords: FURROW, parts: { lute: { line: FURROW_TUNE, v: 0.95 }, seeds: { key: 'A7', beat: 'x.ox', v: 0.7 }, clap: { key: 'A5', beat: '..X...Xx', rate: 0.25, v: 0.6 }, bass: { arp: [0, null, 1, null], rate: 0.5, v: 0.8 }, drum: { key: 'G2', beat: 'X..x', v: 0.7 }, hum: { chords: true, v: 0.7 } } },
      four: { bars: 16, chords: FURROW, parts: { lute: { arp: [0, 2, 1, 3, 2, 1, 2, 1], rate: 0.25, v: 0.6 }, seeds: { key: 'A7', beat: 'xoxo', v: 0.8 }, clap: { key: 'A5', beat: '..X...Xx', rate: 0.25, v: 0.7 }, bass: { arp: [0, null, 1, null], rate: 0.5, v: 0.85 }, drum: { key: 'G2', beat: 'X..x', v: 0.8 }, reed: { line: FURROW_TUNE, v: 0.85 },
        second: { line: 'B3/2 | G4/1 F4/1 | F4/2 | G4/1 C5/1 | B4/2 | G4/1 E4/1 | A4/1 F4/1 | D4/2 | G4/2 | B4/1 G4/1 | A4/2 | A4/1 F4/1 | B4/2 | G4/2 | F4/1 C5/1 | B4/2', v: 0.8 }, hum: { chords: true, v: 0.6 } } },
    },
  },
  'age-bronze': {
    key: -2, bpm: 76, bar: 4, gain: 0.81, hall: [4.5, 0.6],
    parts: {
      horn: { voice: 'horn', gain: 0.8, wet: 0.5, pan: 0.15 }, low: { voice: 'lowbrass', gain: 0.45, wet: 0.45 }, bell: { voice: 'bell', gain: 0.3, wet: 0.5, pan: -0.35 }, gong: { voice: 'gong', gain: 0.35, wet: 0.5, pan: 0.3 },
      drum: { voice: 'deepdrum', gain: 0.4, wet: 0.35 }, frame: { voice: 'frame', gain: 0.4, wet: 0.35, pan: 0.25 }, strings: { voice: 'strings', gain: 0.4, wet: 0.45 }, choir: { voice: 'aah', gain: 0.4, wet: 0.6 },
    },
    order: (s, lap) => (lap % 2 ? ['gate', 'march', 'court', 'march'] : ['gate', 'march', 'march', 'court']),
    sections: {
      gate: { bars: 4, chords: 'C3+G3/8 | Bb2+F3/4 | C3+G3/4', parts: { gong: { line: 'C2/8 ./4 G2/4', v: 0.7 }, drum: { key: 'C2', beat: 'X...x.x.', v: 0.8 }, bell: { line: 'C5/4 G4/4 Bb4/4 C5/4', v: 0.7 }, low: { chords: true, v: 0.6 } } },
      march: { bars: 8, chords: BRONZE, parts: { gong: { line: 'C2/16 F2/16', v: 0.5 }, drum: { key: 'C2', beat: 'X...x.x.', v: 0.8 }, frame: { key: 'G3', beat: '..x.xoxo', v: 0.6 }, bell: { arp: [0, null, 2, null], rate: 1, oct: 1, v: 0.55 }, low: { chords: true, v: 0.5 }, strings: { chords: true, v: 0.6 }, horn: { line: 'C4/1 G4/1 A4/2 | F4/1 D4/3 | A4/1 C5/1 A4/1 F4/1 | E4/1 D4/3 | C4/1 E4/1 A4/2 | Bb4/2 F4/2 | A4/1 F4/1 G4/1 Bb4/1 | C5/4', v: 0.85 } } },
      court: { bars: 8, chords: 'F3+C4+A4/4 | C3+G3+E4/4 | D3+A3+F4/4 | Bb2+F3+D4/4 | F3+C4+A4/4 | G2+D3+Bb3/4 | Bb2+F3+D4/4 | C3+G3+E4/4', parts: { choir: { chords: true, v: 0.7 }, strings: { chords: true, v: 0.7 }, drum: { key: 'C2', beat: 'X.......', v: 0.6 }, bell: { line: 'C5/1 A4/1 F4/2 | G4/4 | A4/1 D5/1 F5/2 | D5/4 | C5/1 F5/1 A5/2 | G5/2 D5/2 | F5/1 D5/1 Bb4/2 | C5/4', v: 0.85 }, horn: { line: './8 | ./4 | F4/2 D4/2 | ./8 | Bb3/2 D4/2 | E4/4', v: 0.5 } } },
    },
  },
  'age-sail': {
    key: 0, bpm: 190, bar: 6, gain: 0.82, hall: [2.8, 0.5],
    parts: {
      fiddle: { voice: 'fiddle', gain: 0.52, wet: 0.4, pan: 0.15 }, box: { voice: 'concertina', gain: 0.6, wet: 0.3, pan: -0.3 }, rope: { voice: 'log', gain: 0.35, wet: 0.3, pan: 0.45 }, bass: { voice: 'pizz', gain: 1, wet: 0.2 },
      strings: { voice: 'strings', gain: 0.55, wet: 0.45 }, drum: { voice: 'frame', gain: 0.4, wet: 0.3 }, sea: { voice: 'sand', gain: 0.35, wet: 0.5 }, horn: { voice: 'horn', gain: 0.55, wet: 0.5, pan: -0.15 },
    },
    order: (s, lap) => (lap % 2 ? ['reel', 'swell', 'reel', 'becalmed'] : ['reel', 'reel', 'swell', 'reel']),
    sections: {
      reel: { bars: 8, chords: SAIL, parts: { fiddle: { line: SAIL_TUNE, oct: 1, v: 0.8 }, box: { arp: [null, 1, 2, null, 1, 2], rate: 1, oct: 0, hold: 0.8, v: 0.6 }, bass: { arp: [0, null, null, 1, null, null], rate: 1, v: 0.85 }, rope: { key: 'D4', high: 4, beat: 'X..o.x', rate: 1, v: 0.6 }, drum: { key: 'D3', beat: 'X..x.o', rate: 1, v: 0.6 }, sea: { key: 'A6', beat: 'o.....x.....', rate: 1, v: 0.6 }, strings: { chords: true, v: 0.4 } } },
      swell: { bars: 8, chords: 'B2+F#3+D4/6 | G2+D3+B3/6 | A2+E3+C#4/6 | D3+A3+F#4/6 | G2+D3+B3/6 | E3+B3+G4/6 | A2+E3+C#4/6 | A2+E3+C#4/6', parts: { strings: { chords: true, v: 1 }, horn: { line: 'B3/3 D4/3 | G4/6 | E4/3 A4/3 | F#4/6 | B4/3 G4/3 | E4/3 G4/3 | A4/6 | C#5/6', v: 0.85 }, fiddle: { line: 'F#5/6 | D5/3 B4/3 | C#5/6 | A5/3 F#5/3 | D5/3 B5/3 | G5/6 | E5/3 C#5/3 | E5/2 G5/2 A5/2', v: 0.7 }, bass: { root: true, v: 0.8 }, sea: { key: 'A6', beat: 'X.....x.....', rate: 1, v: 0.9 }, drum: { key: 'D3', beat: 'X.....', rate: 1, v: 0.5 } } },
      becalmed: { bars: 8, chords: SAIL, parts: { box: { chords: true, hold: 0.95, v: 0.6 }, rope: { key: 'D4', high: 4, beat: 'x......o....', rate: 1, v: 0.5 }, fiddle: { line: SAIL_TUNE, v: 0.6 }, sea: { key: 'A6', beat: 'o...........', rate: 1, v: 0.6 } } },
    },
  },
  'age-steam': {
    key: 2, bpm: 118, bar: 4, gain: 0.82, hall: [2.4, 0.6],
    // The engines hurry as the air thickens.
    tempo: (s) => 116 + 16 * ramp(s.haze, 0.01, 0.2),
    parts: {
      piston: { voice: 'piston', gain: 0.5, wet: 0.15 }, steam: { voice: 'steam', gain: 0.5, wet: 0.3, pan: 0.4 }, brass: { voice: 'lowbrass', gain: 0.55, wet: 0.35 }, hammer: { voice: 'hammered', gain: 0.6, wet: 0.3, pan: -0.3 },
      tune: { voice: 'horn', gain: 0.8, wet: 0.35, pan: 0.1 }, strings: { voice: 'strings', gain: 0.45, wet: 0.35 }, bass: { voice: 'cello', gain: 0.5, wet: 0.15 }, anvil: { voice: 'metal', gain: 0.14, wet: 0.4, pan: 0.5 },
    },
    order: (s, lap) => (lap % 2 ? ['engine', 'tune', 'city', 'tune'] : ['engine', 'tune', 'tune', 'city']),
    sections: {
      engine: { bars: 4, chords: 'E3+B3+G4/8 | C3+G3+E4/4 | B2+F#3+D#4/4', parts: { piston: { key: 'E2', beat: 'X.x.x.x.X.x.x.xx', rate: 0.25, v: 0.8 }, steam: { key: 'A7', beat: '..X...X.', v: 0.7 }, bass: { arp: [0, 0, 1, 0], v: 0.6, hold: 0.7 }, hammer: { arp: [0, 2, 1, 2, 3, 2, 1, 2], rate: 0.25, v: 0.6 }, anvil: { key: 'E5', beat: '...X...x', v: 0.6 } } },
      tune: { bars: 8, chords: STEAM, parts: { piston: { key: 'E2', beat: 'X.x.x.x.X.x.x.xx', rate: 0.25, v: 0.8 }, steam: { key: 'A7', beat: '..X...X.', v: 0.7 }, bass: { arp: [0, 0, 1, 0], v: 0.6, hold: 0.7 }, hammer: { arp: [0, 2, 1, 2, 3, 2, 1, 2], rate: 0.25, v: 0.45 }, brass: { chords: true, v: 0.4 }, strings: { chords: true, v: 0.5 }, tune: { line: STEAM_TUNE, v: 0.9 } } },
      city: { bars: 8, chords: 'C3+G3+E4/4 | G2+D3+B3/4 | A2+E3+C4/4 | E3+B3+G4/4 | C3+G3+E4/4 | D3+A3+F#4/4 | F#2+C3+A3/4 | B2+F#3+D#4/4', parts: { piston: { key: 'E2', beat: 'X...x...', rate: 0.5, v: 0.7 }, steam: { key: 'A7', beat: '......X.', v: 0.7 }, strings: { chords: true, v: 1 }, bass: { root: true, v: 0.6 }, hammer: { line: 'G4/1 E4/1 C5/2 | B4/3 D5/1 | C5/1 A4/1 E5/2 | B4/4 | E5/1 G5/1 E5/1 C5/1 | D5/2 A4/2 | C5/1 A4/1 F#4/2 | D#5/2 B4/2', oct: 1, v: 0.7 }, brass: { line: './8 | A3/2 C4/2 | B3/4 | ./8 | F#3/2 A3/2 | B3/4', v: 0.6 } } },
    },
  },
  'age-atom': {
    key: 4, bpm: 112, bar: 5, gain: 0.74, hall: [3, 0.45],
    parts: {
      piano: { voice: 'epiano', gain: 0.75, wet: 0.35, pan: -0.15 }, lead: { voice: 'rim', gain: 0.75, wet: 0.5, pan: 0.2 }, counter: { voice: 'tick', gain: 0.35, wet: 0.25, pan: 0.5, loose: 0.05 }, bass: { voice: 'synth', gain: 0.6, wet: 0.1 },
      // What everyone is trying not to hear.
      dread: { voice: 'strings', gain: 0.4, wet: 0.5, level: (s) => 0.15 + 0.85 * strife(s) }, strings: { voice: 'warm', gain: 0.45, wet: 0.5 }, drum: { voice: 'frame', gain: 0.35, wet: 0.2 },
    },
    order: (s, lap) => (lap % 2 ? ['lab', 'bright', 'under', 'bright'] : ['lab', 'bright', 'bright', 'under']),
    sections: {
      lab: { bars: 4, chords: 'F#2+C#3+A3/10 | D3+A3+F#4/10', parts: { piano: { line: 'F#4/1 C#5/1 D5/1 A4/1 G#4/1', loop: true, v: 0.7 }, counter: { key: 'A7', beat: 'X.o..xo..o.x..o.o..x', rate: 0.25, v: 0.8 }, bass: { root: true, hold: 0.3, v: 0.6 }, dread: { line: 'C5+D5+Eb5/20', v: 0.5 } } },
      bright: { bars: 8, chords: ATOM, parts: { piano: { arp: [0, 2, 1, 3, 2, 4, 3, 2, 1, 2], v: 0.55 }, bass: { arp: [0, null, null, 0, null, 1, null, 0, null, 1], hold: 0.8, v: 0.6 }, drum: { key: 'F#2', beat: 'X..x..X.x.', v: 0.6 }, counter: { key: 'A7', beat: 'x.oox.ox.o', v: 0.7 }, strings: { chords: true, v: 0.7 }, lead: { line: 'F#4/1 C#5/1 D5/1 A4/1 G#4/1 | A4/3 F#4/2 | D5/1 F#5/1 E5/1 D5/1 B4/1 | C#5/3 G#4/2 | F#4/1 C#5/1 F#5/1 E5/1 C#5/1 | E5/3 A4/2 | F#5/2 D5/1 A4/2 | G#4/2 C#5/3', oct: 1, v: 0.8 }, dread: { line: 'C5+Eb5/20 D5+Eb5/20', v: 0.5 } } },
      under: { bars: 8, chords: 'B2+F#3+D4/5 | B2+F#3+D4/5 | G#2+D3+B3/5 | C#3+G#3+F4/5 | D3+A3+F#4/5 | D3+A3+F#4/5 | G#2+D3+B3/5 | C#3+G#3+F4/5', parts: { strings: { chords: true, v: 0.9 }, piano: { line: 'B4/2 D5/3 | F#5/2 E5/1 D5/2 | B4/3 G#4/2 | F4/5 | A4/2 F#5/3 | E5/2 D5/1 A4/2 | G#4/2 B4/3 | C#5/5', v: 0.75 }, counter: { key: 'A7', beat: 'X.o..xo..o.x..o.o..x', rate: 0.25, v: 0.8 }, dread: { line: 'Eb5+E5/10 D5+Eb5/10 C5+C#5+D5/20', v: 0.9 }, bass: { root: true, hold: 0.9, v: 0.4 } } },
    },
  },
  'age-current': {
    key: 0, bpm: 100, bar: 4, gain: 0.77, hall: [3.4, 0.45],
    parts: {
      synth: { voice: 'synth', gain: 0.55, wet: 0.35, pan: -0.25 }, second: { voice: 'synth', gain: 0.35, wet: 0.5, pan: 0.4 }, strings: { voice: 'strings', gain: 0.5, wet: 0.45 }, wing: { voice: 'sand', gain: 0.35, wet: 0.5, pan: -0.5 }, wing2: { voice: 'sand', gain: 0.35, wet: 0.5, pan: 0.5 },
      flute: { voice: 'bone', gain: 0.6, wet: 0.55, pan: 0.1 }, bass: { voice: 'cello', gain: 0.45, wet: 0.2 }, drum: { voice: 'frame', gain: 0.35, wet: 0.2 },
      pipe: { voice: 'pipe', gain: 0.7, wet: 0.4 }, bell: { voice: 'bell', gain: 0.35, wet: 0.5 }, fiddle: { voice: 'fiddle', gain: 0.5, wet: 0.4 }, hammer: { voice: 'hammered', gain: 0.55, wet: 0.35 }, piano: { voice: 'epiano', gain: 0.6, wet: 0.35 },
    },
    order: (s, lap) => (lap % 2 ? ['air', 'tune', 'memory', 'tune'] : ['air', 'tune', 'tune', 'memory']),
    sections: {
      air: { bars: 4, chords: 'D3+A3+F#4/8 | E3+B3+G#4/8', parts: { synth: { arp: [0, 1, 2, 3, 2, 4, 3, 1], rate: 0.25, v: 0.6 }, wing: { key: 'A5', beat: 'x.......', v: 0.9 }, wing2: { key: 'A5', beat: '....x...', v: 0.9 }, strings: { chords: true, v: 0.5 } } },
      tune: { bars: 8, chords: CURRENT, parts: { synth: { arp: [0, 1, 2, 3, 2, 4, 3, 1], rate: 0.25, v: 0.5 }, second: { arp: [4, null, 3, 5], rate: 0.75, oct: 1, v: 0.4 }, wing: { key: 'A5', beat: 'x.......', v: 0.9 }, wing2: { key: 'A5', beat: '....x...', v: 0.9 }, strings: { chords: true, v: 0.7 }, bass: { root: true, v: 0.6 }, drum: { key: 'D3', beat: 'X...x..x', v: 0.6 }, flute: { line: 'D5/1 A5/1 B5/1 F#5/1 | E5/4 | D6/1 B5/1 F#5/2 | A5/2 E5/2 | F#5/1 A5/1 D6/1 E6/1 | B5/3 G#5/1 | A5/2 C#6/2 | B5/4', v: 0.8 } } },
      // Two bars of every age that came before.
      memory: { bars: 14, chords: 'D3+A3+F#4/8 | D3+A3+F#4/8 | D3+A3+F#4/8 | G#2+E3+B3/4 A2+E3+C#4/4 | B2+F#3+D4/8 | F#2+C#3+A3/8 | E3+B3+G#4/8', parts: { strings: { chords: true, v: 0.6 }, synth: { arp: [0, null, 2, null, 1, null, 3, null], rate: 0.25, v: 0.4 }, wing: { key: 'A5', beat: 'x.......', v: 0.8 }, wing2: { key: 'A5', beat: '....x...', v: 0.8 },
        flute: { line: 'D5/1 A5/1 C#6/1 F#5/1 | G#5/4 | ./48', v: 0.8 }, pipe: { line: './8 | D4/1 A4/1 B4/.5 F#4/.5 E4/1 | F#4/1 E4/1 D4/2 | ./40', oct: 1, v: 0.8 }, bell: { line: './16 | D5/1 A5/1 B5/2 | F#5/1 E5/3 | ./32', v: 0.8 }, fiddle: { line: './24 | E5/1.5 B5/1.5 C#6/1 | A5/1 G#5/1 E5/2 | ./24', v: 0.75 }, hammer: { line: './32 | B4/.5 F#5/.5 G#5/.5 D5/.5 C#5/2 | B4/.5 F#5/.5 B5/.5 A5/.5 F#5/2 | ./16', v: 0.9 }, piano: { line: './40 | F#4/.5 C#5/.5 D5/.5 A4/.5 G#4/2 | F#4/.5 C#5/.5 F#5/.5 E5/.5 C#5/2 | E5/8', v: 0.8 } } },
    },
  },
  'age-starward': {
    key: 0, bpm: 84, bar: 4, gain: 0.61, hall: [5, 0.5],
    parts: {
      strings: { voice: 'strings', gain: 0.38, wet: 0.5 }, high: { voice: 'strings', gain: 0.95, wet: 0.55, pan: 0.15 }, horn: { voice: 'horn', gain: 0.75, wet: 0.5, pan: -0.15 }, pulse: { voice: 'sub', gain: 0.7, wet: 0.1 },
      choir: { voice: 'aah', gain: 0.32, wet: 0.6, level: (s) => 0.25 + 0.75 * ramp(s.ark, 0, 0.6) }, harp: { voice: 'harp', gain: 0.5, wet: 0.45, pan: 0.35 }, drum: { voice: 'deepdrum', gain: 0.35, wet: 0.35, level: (s) => ramp(s.ark, 0.2, 0.8) }, bell: { voice: 'celesta', gain: 0.4, wet: 0.6, pan: -0.4 },
    },
    order: (s, lap) => (n(s.ark) > 0.4 ? ['vow', 'climb', 'almost'] : lap % 2 ? ['still', 'vow', 'climb'] : ['still', 'vow', 'still', 'climb']),
    sections: {
      still: { bars: 8, chords: STAR, parts: { strings: { chords: true, v: 0.5 }, harp: { arp: [0, 1, 2, 3, 4, 3, 2, 1], oct: 1, v: 0.6 }, bell: { line: './2 A5/1 D6/1 | ./4 | ./2 F#6/1 D6/1 | B5/4 | ./8 | ./2 B5/1 D6/1 | E6/4', v: 0.7 }, pulse: { root: true, oct: -1, v: 0.5 }, horn: { line: 'D4/1 A4/1 B4/2 | A4/4 | ./8 | ./16', v: 0.55 } } },
      vow: { bars: 8, chords: STAR, parts: { strings: { chords: true, v: 0.75 }, high: { line: 'D4/1 A4/1 B4/1 F#5/1 | E5/4 | D5/1 F#5/1 B5/2 | A5/2 G5/2 | F#5/1 D5/1 A4/1 F#5/1 | E5/2 C#5/2 | D5/1 B4/1 G4/1 B4/1 | A4/4', v: 0.85 }, harp: { arp: [0, 1, 2, 3, 4, 3, 2, 1], oct: 1, v: 0.6 }, choir: { chords: true, v: 0.6 }, pulse: { root: true, oct: -1, v: 0.6 }, drum: { key: 'D2', beat: 'X.....x.', v: 0.6 } } },
      climb: { bars: 8, chords: STAR_HIGH, parts: { strings: { chords: true, v: 0.9 }, high: { line: 'E4/1 B4/1 C#5/1 G#5/1 | F#5/4 | E5/1 G#5/1 C#6/2 | B5/2 A5/2 | G#5/1 E5/1 B5/2 | D#5/2 G#5/2 | C#6/1 A5/1 E5/1 A5/1 | F#5/4', v: 0.9 }, horn: { line: 'E4/4 | D#4/2 F#4/2 | G#4/4 | E4/2 A4/2 | B4/4 | G#4/2 B4/2 | A4/2 C#5/2 | B4/4', v: 0.75 }, choir: { chords: true, v: 0.85 }, harp: { arp: [0, 2, 1, 3, 2, 4, 3, 5], oct: 1, v: 0.6 }, pulse: { root: true, oct: -1, v: 0.7 }, drum: { key: 'E2', beat: 'X..xx.x.', v: 0.7 } } },
      // It stops one bar short. That bar belongs to the day the arks lift.
      almost: { bars: 8, chords: 'D3+A3+D4+F#4/4 | A2+E3+C#4/4 | B2+F#3+D4/4 | G2+D3+B3/4 | E3+B3+G4/4 | A2+E3+C#4/4 | A2+E3+D4/4 | ./4', parts: { strings: { chords: true, v: 0.9 }, choir: { chords: true, v: 0.9 }, high: { line: 'D5/1 A5/1 B5/1 F#6/1 | E6/4 | D6/2 B5/2 | G5/2 B5/2 | G5/1 B5/1 E6/2 | C#6/2 E6/2 | E6/4 | ./4', v: 0.9 }, horn: { line: 'D4/1 A4/1 B4/2 | C#5/2 A4/2 | F#4/2 B4/2 | D5/4 | B4/2 G4/2 | A4/2 C#5/2 | A4/4', v: 0.8 }, pulse: { root: true, oct: -1, v: 0.7 }, drum: { key: 'D2', beat: 'X..xx.x.X..xx.x.X..xx.x.X..xx.x.X..xx.x.X..xx.x.X.x.xxxx........', v: 0.75 } } },
    },
  },

  // ---------- rings ----------
  // The people of a ring: a round, of course. Each voice comes in a bar behind the last, as the stations did.
  'ring-people': {
    key: 2, bpm: 126, bar: 3, gain: 0.72, hall: [4.4, 0.5],
    parts: {
      harp: { voice: 'harp', gain: 0.55, wet: 0.45, pan: -0.35 }, one: { voice: 'flute', gain: 0.7, wet: 0.5, pan: -0.5 }, two: { voice: 'fiddle', gain: 0.45, wet: 0.5 }, three: { voice: 'celesta', gain: 0.6, wet: 0.6, pan: 0.5 },
      strings: { voice: 'warm', gain: 0.5, wet: 0.5 }, bass: { voice: 'cello', gain: 0.45, wet: 0.2 }, synth: { voice: 'synth', gain: 0.35, wet: 0.4, pan: 0.3 }, drum: { voice: 'frame', gain: 0.3, wet: 0.25, level: (s) => ramp(s.hoops?.[0]?.[0] ?? 1, 1.5, 3) },
    },
    order: (s, lap) => (lap % 2 ? ['turn', 'round', 'over', 'round'] : ['turn', 'round', 'round', 'over']),
    sections: {
      turn: { bars: 8, chords: 'E3+B3+G#4/6 | C#3+G#3+E4/6 | A2+E3+C#4/6 | B2+F#3+D#4/6', parts: { harp: { arp: [0, 2, 1, 3, 2, 4], rate: 0.5, oct: 1, v: 0.6 }, strings: { chords: true, v: 0.5 }, synth: { arp: [0, null, 1, null, 2, null], rate: 0.5, v: 0.4 } } },
      round: { bars: 16, chords: 'E3+B3+G#4/6 | C#3+G#3+E4/6 | A2+E3+C#4/6 | B2+F#3+D#4/6 | E3+B3+G#4/6 | C#3+G#3+E4/6 | A2+E3+C#4/6 | B2+F#3+D#4/6', parts: {
        harp: { arp: [0, 2, 1, 3, 2, 4], rate: 0.5, oct: 1, v: 0.45 }, strings: { chords: true, v: 0.6 }, bass: { root: true, v: 0.6 }, drum: { key: 'E3', beat: 'X..x.x', rate: 0.5, v: 0.6 },
        one: { line: 'E5/1 B5/1 C#6/1 | G#5/2 F#5/1 | E5/1 G#5/1 B5/1 | A5/2 F#5/1 | E5/1 C#5/1 E5/1 | A5/2 G#5/1 | F#5/1 B5/1 A5/1 | F#5/3 | E5/1 B5/1 C#6/1 | G#5/2 F#5/1 | E5/1 G#5/1 B5/1 | C#6/2 B5/1 | A5/1 C#6/1 E6/1 | C#6/2 A5/1 | B5/1 F#5/1 D#5/1 | E5/3', v: 0.75 },
        two: { line: './6 | E4/1 B4/1 C#5/1 | G#4/2 F#4/1 | E4/1 A4/1 B4/1 | A4/2 E4/1 | F#4/1 B4/1 D#5/1 | B4/3 | ./3 | E4/1 B4/1 C#5/1 | G#4/2 F#4/1 | E4/1 G#4/1 C#5/1 | A4/2 E4/1 | C#5/1 A4/1 E4/1 | F#4/2 A4/1 | G#4/3', v: 0.7 },
        three: { line: './12 | E5/1 B5/1 C#6/1 | G#5/2 E5/1 | ./6 | E5/1 B5/1 C#6/1 | G#5/2 F#5/1 | ./6 | E5/1 A5/1 C#6/1 | E6/2 C#6/1 | B5/1 F#5/1 A5/1 | G#5/3', v: 0.6 } } },
      over: { bars: 8, chords: 'A2+E3+C#4/6 | E3+B3+G#4/6 | F#2+C#3+A3/6 | B2+F#3+D#4/6', parts: { strings: { chords: true, v: 0.9 }, bass: { root: true, v: 0.6 }, harp: { arp: [0, 1, 2, 3, 4, 5], rate: 0.5, oct: 1, v: 0.5 }, two: { line: 'C#5/3 | E5/2 C#5/1 | B4/3 | G#4/3 | A4/2 C#5/1 | F#5/3 | D#5/2 B4/1 | F#5/3', v: 0.8 }, one: { line: './3 | A5/2 E5/1 | ./3 | B5/2 G#5/1 | ./3 | C#6/2 A5/1 | ./3 | B5/3', v: 0.6 }, drum: { key: 'E3', beat: 'X.....', rate: 0.5, v: 0.5 } } },
    },
  },
  // Taking worlds apart. Slow, huge and not altogether happy; the machines never miss a beat.
  'sun-work': {
    key: -2, bpm: 63, bar: 4, gain: 0.8, hall: [6.5, 0.6],
    tempo: (s) => 60 + 12 * ramp(s.hoops?.[2]?.[0] ?? 0, 0, 1),
    parts: {
      low: { voice: 'lowbrass', gain: 0.6, wet: 0.5 }, sub: { voice: 'sub', gain: 0.8, wet: 0.1 }, drum: { voice: 'deepdrum', gain: 0.5, wet: 0.5 }, works: { voice: 'synth', gain: 0.4, wet: 0.35, pan: -0.3 }, iron: { voice: 'iron', gain: 0.5, wet: 0.7, pan: 0.4 },
      strings: { voice: 'strings', gain: 0.5, wet: 0.55 }, choir: { voice: 'choir', gain: 0.45, wet: 0.7, level: (s) => 0.2 + 0.8 * ramp(s.hoops?.[2]?.[0] ?? 0.5, 0.3, 0.9) }, horn: { voice: 'horn', gain: 0.75, wet: 0.6, pan: 0.15 },
    },
    order: (s, lap) => (lap % 2 ? ['haul', 'fall', 'haul'] : ['open', 'haul', 'fall']),
    sections: {
      open: { bars: 4, chords: 'B1+F#2+B2/8 | G1+D2+B2/8', parts: { sub: { root: true, v: 0.7 }, works: { arp: [0, 1, 2, 1, 0, 1, 2, 3], rate: 0.25, oct: 1, v: 0.5 }, drum: { key: 'B1', beat: 'X...x...', v: 0.6 }, iron: { line: './4 F#4/4 | ./4 D4/4', v: 0.6 } } },
      haul: { bars: 8, chords: 'B2+F#3+D4/4 | G2+D3+B3/4 | E2+B2+G3/4 | F#2+C#3+A3/4 | B2+F#3+D4/4 | D3+A3+F#4/4 | G2+D3+B3/4 | F#2+C#3+A#3/4', parts: {
        sub: { root: true, oct: -1, v: 0.7 }, works: { arp: [0, 1, 2, 1, 0, 1, 2, 3], rate: 0.25, v: 0.45 }, drum: { key: 'B1', beat: 'X..xx...', v: 0.7 }, strings: { chords: true, v: 0.6 }, low: { chords: true, oct: -1, v: 0.45 },
        horn: { line: 'B3/1 F#4/1 G4/1 D4/1 | C#4/3 B3/1 | G4/2 E4/2 | F#4/4 | B3/1 F#4/1 B4/1 A4/1 | F#4/3 D4/1 | G4/1 B4/1 D5/2 | C#5/4', v: 0.8 } } },
      fall: { bars: 8, chords: 'G2+D3+B3/8 | E2+B2+G3/8 | C#3+G3+B3/8 | F#2+C#3+A#3/8', parts: { sub: { root: true, oct: -1, v: 0.7 }, choir: { line: 'B4/4 | D5/4 | B4/4 | G4/4 | E5/4 | C#5/4 | C#5/4 | A#4/4', v: 0.8 }, strings: { chords: true, v: 0.8 }, iron: { line: 'D4/8 | B3/8 | G4/8 | F#4/8', v: 0.6 }, drum: { key: 'B1', beat: 'X.......', v: 0.6 } } },
    },
  },
  // The one piece in which the tune gets home. D A B F# E has been left hanging since the planet was molten; here it is
  // followed at last by its D, and the end of each section is the start of the next, so it never has to stop.
  'sun-ring': {
    key: 0, bpm: 76, bar: 4, gain: 0.68, hall: [7, 0.55],
    parts: {
      strings: { voice: 'strings', gain: 0.45, wet: 0.5 }, high: { voice: 'strings', gain: 0.85, wet: 0.55, pan: 0.2 }, horn: { voice: 'horn', gain: 0.8, wet: 0.55, pan: -0.2 }, brass: { voice: 'lowbrass', gain: 0.5, wet: 0.45 }, choir: { voice: 'aah', gain: 0.5, wet: 0.65 },
      harp: { voice: 'harp', gain: 0.5, wet: 0.5, pan: 0.4 }, bell: { voice: 'bell', gain: 0.4, wet: 0.7, pan: -0.4 }, sub: { voice: 'sub', gain: 0.75, wet: 0.1 }, drum: { voice: 'deepdrum', gain: 0.45, wet: 0.45 }, voice: { voice: 'voice', gain: 0.6, wet: 0.7 }, glass: { voice: 'glass', gain: 0.4, wet: 0.8, pan: 0.4 },
    },
    order: (s, lap) => (lap % 2 ? ['light', 'home', 'around', 'home'] : ['home', 'around', 'light', 'home']),
    sections: {
      light: { bars: 8, chords: 'D3+A3+F#4/4 | A2+E3+C#4/4 | B2+F#3+D4/4 | G2+D3+B3/4 | D3+A3+F#4/4 | E3+B3+G#4/4 | G2+D3+B3/4 | A2+E3+C#4/4', parts: { harp: { arp: [0, 1, 2, 3, 4, 5, 4, 3], rate: 0.5, oct: 1, v: 0.6 }, strings: { chords: true, v: 0.45 }, voice: { line: 'D4/1 A4/1 B4/1 F#4/1 | E4/3 D4/1 | D5/1 B4/1 F#4/2 | B4/2 A4/2 | F#4/1 A4/1 D5/1 E5/1 | B4/3 G#4/1 | B4/2 D5/2 | C#5/4', v: 0.7 }, glass: { line: './2 F#6/2 | ./4 | ./2 D6/2 | ./4 | ./2 A6/2 | ./4 | ./2 B5/2 | E6/4', v: 0.6 }, sub: { root: true, oct: -1, v: 0.5 } } },
      home: { bars: 8, chords: 'D3+A3+F#4/4 | A2+E3+C#4/4 | B2+F#3+D4/4 | F#2+C#3+A3/4 | G2+D3+B3/4 | D3+A3+F#4/4 | E3+B3+G4/2 A2+E3+C#4/2 | D3+A3+F#4/4', parts: {
        strings: { chords: true, v: 0.85 }, brass: { chords: true, oct: -1, v: 0.55 }, choir: { chords: true, v: 0.75 }, harp: { arp: [0, 1, 2, 3, 4, 5, 4, 3], rate: 0.5, oct: 1, v: 0.5 }, sub: { root: true, oct: -1, v: 0.7 }, drum: { key: 'D2', beat: 'X.....x.X..xx.x.', v: 0.7 },
        high: { line: 'D5/1 A5/1 B5/1 F#5/1 | E5/3 A5/1 | D5/1 F#5/1 B5/1 D6/1 | C#6/3 A5/1 | B5/1 D6/1 E6/1 B5/1 | A5/2 F#5/2 | G5/1 B5/1 A5/1 E5/1 | D5/4', v: 0.95 }, horn: { line: 'D4/4 | E4/2 C#4/2 | D4/2 F#4/2 | A4/4 | G4/2 B4/2 | A4/4 | B4/1 G4/1 E4/1 C#4/1 | D4/4', v: 0.75 }, bell: { line: 'D5/4 | ./4 | B4/4 | ./4 | G5/4 | ./4 | ./4 | D5/4', v: 0.8 } } },
      around: { bars: 8, chords: 'G2+D3+B3/4 | D3+A3+F#4/4 | E3+B3+G4/4 | B2+F#3+D4/4 | G2+D3+B3/4 | F#2+D3+A3/4 | E2+B2+G3/4 | A2+E3+C#4/4', parts: { strings: { chords: true, v: 0.75 }, choir: { line: 'B4/4 | A4/4 | G4/2 B4/2 | F#4/4 | D5/4 | D5/2 A4/2 | B4/2 E5/2 | C#5/4', v: 0.8 }, horn: { line: 'D4/1 A4/1 B4/1 F#4/1 | E4/1 D4/3 | E4/1 B4/1 D5/1 G4/1 | F#4/4 | D4/1 A4/1 B4/1 G4/1 | F#4/1 D4/3 | E4/1 G4/1 B4/1 E5/1 | C#5/4', v: 0.85 }, high: { line: './4 | D5/1 A5/1 B5/1 F#5/1 | E5/4 | D5/1 F#5/1 B5/1 F#5/1 | G5/4 | D5/1 A5/1 D6/1 A5/1 | G5/4 | A5/1 C#6/1 E6/2', v: 0.7 }, harp: { arp: [0, 2, 1, 3, 2, 4, 3, 5], rate: 0.5, oct: 1, v: 0.5 }, sub: { root: true, oct: -1, v: 0.6 }, drum: { key: 'D2', beat: 'X...x...', v: 0.5 } } },
    },
  },
};
