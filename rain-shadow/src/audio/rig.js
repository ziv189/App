// The rig: everything the sound is made of, wired together once, when it starts, and left running.
// After that nothing is ever added or thrown away, only turned (p.22). What the parts are is in
// knobs.js and shorts.js; who turns them is ride.js, all the time, and moments.js, now and then.
//
//   skis, sand, load ... -> ground -+
//   wind, jacket, breath -> air ----+-> limiter -> game -+-> ceiling -> volume -> mute -> speaker
//   pops, landings ...   -> hits ---+                    |
//   the music, with a limiter of its own (music/mixer.js) +
//
// Both have a volume of their own in front of the ceiling.

import { RATE } from './loops.js';
import { Knob, makeFilter, Strand } from './knobs.js';
import { makeShorts } from './shorts.js';

const CEILING = 0.68; // -3.3 dB. Nothing ever gets out louder than this

export function makeRig(ctx, drawings, random) {
  const clock = { now: ctx.currentTime };

  const bus = (value, to) => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const pan = (side, to) => {
    const node = ctx.createStereoPanner();
    node.pan.value = side;
    node.connect(to);
    return node;
  };

  // ---------------------------------------------------------------- the way out, back to front

  const mute = bus(0, ctx.destination); // pausing
  const volume = bus(1, mute); // the setting
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = bend();
  ceiling.connect(volume);
  const half = bus(0.5, ceiling); // the curve covers twice full scale
  // The gentle limiter. It only touches the hardest hits, or a small landing would sound as big as
  // a large one. The browser turns everything up by 2.54 dB to make good what these settings take
  // away (measured in Chrome; the formula is in the standard). 0.746 undoes that.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  const loud = bus(1, half); // how loud the player wants the game...
  const song = bus(1, half); // ...and the music
  const game = bus(1, loud); // everything but the music: a pause takes only this away
  limiter.connect(bus(0.746, game));

  const ground = bus(0, limiter); // everything that stops when you leave the ground
  const thrown = bus(1, limiter); // what you threw up: it stays behind, but still comes down after a fall
  const air = bus(1, limiter); // everything that goes with you
  const hits = bus(1, limiter);

  // -------------------------------------------------------------------------------- the loops

  function buffer(name) {
    const channels = drawings.get(name);
    const b = ctx.createBuffer(channels.length, channels[0].length, RATE);
    for (let i = 0; i < channels.length; i++) b.copyToChannel(channels[i], i);
    return b;
  }

  /** Set a loop going, from somewhere in the middle. */
  function loop(b, speed = 1) {
    const node = ctx.createBufferSource();
    node.buffer = b;
    node.loop = true;
    node.playbackRate.value = speed;
    node.start(clock.now, random() * b.duration);
    return node;
  }

  const knob = (param, at, glide) => new Knob(clock, param, at, glide);
  const strand = (source, to, options) => new Strand(ctx, clock, source, to, options);

  const hiss = buffer('hiss');
  const noises = [loop(hiss), loop(hiss)];
  const teeth = buffer('zip');
  const rattle = buffer('rattle');

  /** One ski, on its own side. A warning sits further out: it belongs to one side only. */
  function ski(side) {
    const near = pan(side * 0.45, ground);
    const far = pan(side * 0.85, ground);
    const zip = loop(teeth);
    const skips = loop(rattle);
    return {
      zip: strand(zip, near, { kind: 'lowpass', hz: 4000 }),
      zipSpeed: knob(zip.playbackRate, 1, 0.03),
      scrape: strand(noises[side < 0 ? 0 : 1], near, { kind: 'bandpass', hz: 2400, q: 0.55, white: true }),
      loose: strand(skips, far, { kind: 'bandpass', hz: 1200, q: 0.8, glide: 0.014 }),
      looseSpeed: knob(skips.playbackRate, 1, 0.05),
    };
  }

  const taps = loop(buffer('rain'));
  const grains = loop(buffer('grains'), 1.25);
  const winds = loop(buffer('wind'));
  const cloth = loop(buffer('flap'));

  // The washboard: noise behind a door that opens once for every ripple you cross (p.50). Four
  // waves add up to a short bump and a long gap, and the door stands where the gap is just shut.
  const door = ctx.createGain();
  door.gain.value = 0.273;
  noises[1].connect(makeFilter(ctx, 'lowpass', 1050, 0.6)).connect(door);
  winds.connect(makeFilter(ctx, 'lowpass', 260, 0.5)).connect(door);
  const ripples = ctx.createOscillator();
  const bump = new Float32Array([0, 0.4375, 0.21875, 0.0625, 0.0078]);
  ripples.setPeriodicWave(ctx.createPeriodicWave(bump, new Float32Array(5), { disableNormalization: true }));
  ripples.frequency.value = 20;
  ripples.connect(door.gain);
  const board = bus(0, ground);
  door.connect(board);
  const judder = bus(0, ground); // the skis themselves, shaking at the same pitch
  ripples.connect(judder);
  ripples.start(clock.now);

  // Rails, roofs, roads. All five scrape along without a sound until you are on one of them.
  const under = pan(0, ground);
  const hard = ['steel', 'plastic', 'timber', 'tin', 'stone'].map((name) => {
    const source = loop(buffer(name));
    return { scrape: strand(source, under, { kind: 'lowpass', hz: 3000, glide: 0.012 }), speed: knob(source.playbackRate, 1, 0.04) };
  });

  const combing = pan(0, ground);
  const sheets = pan(0, thrown);

  const rig = {
    skis: [ski(-1), ski(1)],
    // Snow.
    spray: strand(noises[0], thrown, { kind: 'bandpass', hz: 2600, q: 0.55, glide: 0.03, white: true }),
    powder: strand(winds, ground, { kind: 'lowpass', hz: 220, glide: 0.04 }),
    // Sand.
    rain: strand(taps, ground, { kind: 'lowpass', hz: 3200 }),
    rainSpeed: knob(taps.playbackRate, 1, 0.05),
    pour: strand(grains, ground, { kind: 'lowpass', hz: 1500 }),
    ripples: knob(ripples.frequency, 20, 0.03),
    board: knob(board.gain, 0, 0.018),
    judder: knob(judder.gain, 0, 0.018),
    sheet: strand(grains, sheets, { kind: 'highpass', hz: 2100, q: 0.6, glide: 0.04 }),
    sheetSide: knob(sheets.pan, 0, 0.12),
    crumble: strand(taps, ground, { kind: 'bandpass', hz: 1300, q: 0.6, glide: 0.03 }),
    hum: strand(loop(buffer('hum')), ground, { kind: '', glide: 0.12 }),
    // Neither.
    hard, hardSide: knob(under.pan, 0, 0.06),
    // Both.
    load: strand(winds, ground, { kind: 'lowpass', hz: 300, q: 0.6 }), // your weight pressing the skis in
    comb: strand(noises[1], combing, { kind: 'bandpass', hz: 1500, q: 0.9, glide: 0.02, white: true }),
    combSide: knob(combing.pan, 0, 0.05),
    // You and the air.
    wind: strand(winds, air, { kind: 'lowpass', hz: 240, glide: 0.05 }),
    rush: strand(winds, air, { kind: 'bandpass', hz: 700, q: 0.55, glide: 0.05 }),
    flap: strand(cloth, air, { kind: 'lowpass', hz: 2400, glide: 0.03 }),
    flapSpeed: knob(cloth.playbackRate, 1, 0.08),
    rustle: strand(grains, air, { kind: 'bandpass', hz: 2700, q: 0.7, glide: 0.02 }),
    breath: strand(noises[0], air, { kind: 'bandpass', hz: 1100, q: 1.3, glide: 0.05, white: true }),
    slide: strand(noises[1], air, { kind: 'bandpass', hz: 520, glide: 0.03, white: true }),
    // The way out.
    thrown: knob(thrown.gain, 1, 0.006),
    game: knob(game.gain, 1, 0.018),
    loud: knob(loud.gain, 1, 0.03),
    song: knob(song.gain, 1, 0.03),
    half, music: song, hits, air, // where the crowd, the music and the points come in
    make: { buffer, loop, strand, pan, knob }, // for a part with loops of its own (crowd.js)
    volume: knob(volume.gain, 1, 0.03),
    mute: knob(mute.gain, 0, 0.018),
    shorts: makeShorts(ctx, drawings, noises, hits),
  };

  /** Everything turned from here on is turned at this moment. */
  rig.at = (now) => {
    clock.now = now;
  };

  let touching = 0;
  /** Skis on the ground (1) or not (0). Off is as good as instant: gone within 30 ms. */
  rig.touch = (on, when, glide = 0.0045) => {
    if (on === touching) return;
    touching = on;
    ground.gain.cancelScheduledValues(ctx.currentTime);
    ground.gain.setTargetAtTime(on, when, glide);
  };

  return rig;
}

/** Straight up to 0.4, then it bends over and never reaches past the ceiling. */
function bend() {
  const curve = new Float32Array(8193);
  const knee = 0.4;
  for (let i = 0; i < curve.length; i++) {
    const x = ((i / (curve.length - 1)) * 2 - 1) * 2;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < knee ? a : knee + (CEILING - knee) * Math.tanh((a - knee) / (CEILING - knee)));
  }
  return curve;
}
