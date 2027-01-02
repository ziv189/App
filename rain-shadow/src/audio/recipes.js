// What every burst of snow, sand and cloth is made of. One line each:
//   the noise passes a filter (`kind`) that slides `from` one pitch `to` another (Hz) in `slide`
//   seconds, `q` is how narrow it is. It swells for `rise`, stays for `hold`, dies away over `fall`.
// Snow is bright and quick, sand is dark and slow. How loud is up to whoever plays them.

import { hardUnder } from './hard.js';

const row = (kind, from, to, slide, q, rise, hold, fall) => ({ kind, from, to, slide, q, rise, hold, fall });

export const SNOW = {
  shove: row('bandpass', 1300, 2300, 0.16, 0.6, 0.045, 0.03, 0.07), // a push
  leave: row('highpass', 3200, 5000, 0.1, 0.6, 0.006, 0, 0.03), // tails off the lip
  climb: row('highpass', 3000, 5600, 0.12, 0.6, 0.015, 0.02, 0.05), // around a perfect pop
  hop: row('bandpass', 2200, 1500, 0.1, 0.6, 0.012, 0.01, 0.05),
  land: row('bandpass', 2250, 800, 0.25, 0.5, 0.05, 0.01, 0.07),
  glove: row('bandpass', 1900, 1500, 0.5, 0.9, 0.06, 0.2, 0.14),
  knees: row('lowpass', 900, 260, 0.3, 0.6, 0.03, 0.03, 0.12),
  body: row('bandpass', 1900, 700, 0.2, 0.5, 0.012, 0.015, 0.08),
  turnIn: row('bandpass', 1300, 2450, 0.3, 0.7, 0.15, 0, 0.066), // first half of a half turn
  turnOut: row('bandpass', 2200, 1050, 0.3, 0.7, 0.105, 0, 0.075),
};

export const POWDER = {
  ...SNOW,
  land: row('lowpass', 800, 260, 0.4, 0.6, 0.03, 0.05, 0.16),
  body: row('bandpass', 760, 500, 0.2, 0.5, 0.012, 0.015, 0.08),
};

export const SAND = {
  shove: row('lowpass', 1300, 420, 0.2, 0.6, 0.05, 0.03, 0.09),
  leave: row('lowpass', 1500, 500, 0.2, 0.6, 0.01, 0.02, 0.1),
  climb: row('bandpass', 1100, 2300, 0.14, 0.6, 0.02, 0.02, 0.08),
  hop: row('bandpass', 900, 500, 0.1, 0.6, 0.012, 0.01, 0.05),
  land: row('lowpass', 1300, 380, 0.35, 0.6, 0.022, 0.03, 0.12),
  glove: row('bandpass', 800, 600, 0.5, 0.9, 0.06, 0.2, 0.14),
  knees: row('lowpass', 600, 260, 0.3, 0.6, 0.03, 0.03, 0.12),
  body: row('lowpass', 1200, 380, 0.3, 0.6, 0.015, 0.02, 0.11),
  turnIn: row('bandpass', 520, 990, 0.55, 0.7, 0.275, 0, 0.12),
  turnOut: row('bandpass', 880, 420, 0.55, 0.7, 0.19, 0, 0.14),
};

/** Tin, wood, concrete: nothing flies up, so there is only the short scratch of skis, poles and gloves. */
export const HARD = {
  shove: row('bandpass', 1900, 2700, 0.1, 0.9, 0.02, 0.01, 0.045),
  leave: row('highpass', 4200, 5600, 0.06, 0.7, 0.003, 0, 0.014),
  climb: row('highpass', 3600, 5600, 0.12, 0.6, 0.015, 0.02, 0.05),
  hop: row('bandpass', 1500, 900, 0.06, 0.8, 0.006, 0.004, 0.025),
  land: row('bandpass', 1700, 900, 0.08, 0.8, 0.004, 0.004, 0.03),
  glove: row('bandpass', 1300, 1100, 0.5, 1.1, 0.05, 0.2, 0.1),
  knees: row('lowpass', 500, 220, 0.2, 0.6, 0.02, 0.02, 0.08),
  body: row('bandpass', 900, 480, 0.15, 0.6, 0.006, 0.01, 0.05),
  turnIn: row('bandpass', 1700, 2900, 0.28, 1.1, 0.14, 0, 0.05),
  turnOut: row('bandpass', 2600, 1500, 0.28, 1.1, 0.1, 0, 0.06),
};

export const ANY = {
  sag: row('bandpass', 1300, 420, 0.14, 0.7, 0.03, 0.01, 0.07), // a pop that came to nothing
  cloth: row('bandpass', 660, 440, 0.09, 0.75, 0.009, 0.006, 0.042), // the jacket slaps (p.25)
  skip: row('bandpass', 2300, 1000, 0.05, 0.9, 0.004, 0.006, 0.022), // a ski that won't settle
  branches: row('bandpass', 2600, 1100, 0.5, 0.5, 0.09, 0.1, 0.24), // a tree lets its snow go (p.5)
  dig: row('lowpass', 1700, 350, 0.3, 0.6, 0.02, 0.05, 0.16), // tips going in
  over: row('bandpass', 500, 1500, 0.3, 0.8, 0.12, 0.02, 0.12), // and you going over
  sheet: row('lowpass', 900, 300, 0.4, 0.6, 0.06, 0.06, 0.22), // a slab of sand lets go
  slide: row('bandpass', 2000, 3000, 0.4, 0.5, 0.2, 0.05, 0.25), // and starts to run
  lump: row('lowpass', 1450, 350, 0.12, 0.6, 0.01, 0.01, 0.07), // and breaks up
  bend: row('bandpass', 620, 300, 0.16, 1.1, 0.04, 0.04, 0.09), // a ski bends under you
  slash: row('bandpass', 1100, 3000, 0.16, 0.45, 0.06, 0.07, 0.16), // skis across the hill, all at once
  falls: row('highpass', 3600, 2200, 0.4, 0.6, 0.05, 0.08, 0.2), // and what they threw up comes down
  breath: row('bandpass', 1350, 2500, 0.14, 1.3, 0.08, 0.02, 0.03), // in, through the mouth, and held
  rushIn: row('bandpass', 380, 1400, 0.24, 0.7, 0.17, 0.02, 0.07), // on the way to the marker
  rushOut: row('bandpass', 1300, 480, 0.24, 0.7, 0.07, 0.02, 0.08),
};

/** The table for whatever is under this skier. */
export const under = (s) => (s.sand ? SAND : s.surface === 2 || s.surface === 6 ? POWDER : hardUnder(s) >= 0 ? HARD : SNOW);
