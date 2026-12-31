// The two smallest parts of the sound: a knob you can turn, and a strand, which is an endless
// loop through a filter and a volume.

import { RATE } from './loops.js';

export const NOISE = 0.25; // how loud every loop in loops.js is drawn (rms)

/**
 * Something you can turn. It always glides there, so nothing clicks and nothing steps. `clock`
 * holds the moment that counts as now: it is set once per frame.
 */
export class Knob {
  constructor(clock, param, at, glide) {
    this.clock = clock;
    this.param = param;
    this.at = at;
    this.glide = glide;
    param.value = at;
  }

  to(goal) {
    if (Math.abs(goal) < 1e-5) goal = 0;
    const gap = Math.abs(goal - this.at);
    if (gap === 0 || (goal !== 0 && gap < Math.abs(this.at) * 0.006)) return; // too small to hear
    this.at = goal;
    this.param.setTargetAtTime(goal, this.clock.now, this.glide);
  }
}

export function makeFilter(ctx, kind, hz, q) {
  const node = ctx.createBiquadFilter();
  node.type = kind;
  node.frequency.value = hz;
  node.Q.value = q;
  // Working a filter out again for every single sample is slow, and nobody can hear it.
  if ('automationRate' in node.frequency) node.frequency.automationRate = 'k-rate';
  return node;
}

/** How much of white noise gets through a filter, so that a level stays a level at any pitch. */
export function passes(kind, hz, q) {
  const all = RATE / 2;
  if (kind === 'bandpass') return Math.sqrt(Math.min(1, (1.57 * hz) / q / all));
  if (kind === 'lowpass') return Math.sqrt(Math.min(1, (1.11 * hz) / all));
  return Math.sqrt(Math.max(0.05, 1 - hz / all));
}

/** One loop, one filter, one volume. */
export class Strand {
  /** `white` says the loop is plain hiss, which gets thinner the narrower the filter is. */
  constructor(ctx, clock, source, to, { kind, hz, q = 0.5, glide = 0.018, white = false }) {
    const volume = ctx.createGain();
    volume.connect(to);
    this.kind = kind;
    this.q = q;
    this.white = white;
    this.loud = new Knob(clock, volume.gain, 0, glide);
    if (kind) {
      const filter = makeFilter(ctx, kind, hz, q);
      source.connect(filter).connect(volume);
      this.pitch = new Knob(clock, filter.frequency, hz, 0.03);
    } else {
      source.connect(volume);
      this.pitch = null;
    }
  }

  /** How loud (rms, 1 is full scale) and where the filter sits (Hz). */
  set(level, hz) {
    if (this.pitch) this.pitch.to(hz);
    this.loud.to(level / NOISE / (this.white ? passes(this.kind, hz, this.q) : 1));
  }
}
