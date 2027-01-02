// The music: does the score make sense, does it sound right as far as numbers can say, and does it follow the skiing.

import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECES } from '../src/audio/music/pieces.js';
import { aboutOf, barsOf, secondsOf, TRACKS, wayOf } from '../src/audio/music/way.js';
import { draw, read } from '../src/audio/music/draw.js';
import { listen } from '../src/audio/music/listen.js';
import { Filter, RATE } from '../src/audio/music/tone.js';
import { makeTapes } from '../src/audio/music/tapes.js';
import { makeMusic } from '../src/audio/music/music.js';
import { makeMixer } from '../src/audio/music/mixer.js';
import { makeDrawings } from '../src/audio/drawings.js';
import { onPlayer } from '../src/audio/music/program.js';
import { bars, clashes, floats, strangers } from './score.js';
import { Ears, makeHand, Sound, standing, wait } from './ears.js';

for (const piece of PIECES) {
  test(`${piece.name}: every note fits the chord it is played over`, () => {
    assert.deepEqual(clashes(piece), []);
    assert.deepEqual(strangers(piece), []);
    assert.deepEqual(floats(piece), [], 'the bass names every chord');
  });

  test(`${piece.name}: a minute and a half before anything comes again`, () => {
    assert.ok(secondsOf(piece) >= 90, `${secondsOf(piece)} s`);
    assert.equal(wayOf(piece).at(-1).bar + 1, barsOf(piece));
    const all = TRACKS.map((name) => bars(piece, name));
    const mix = Array.from({ length: barsOf(piece) }, (_, b) => all.map((t) => t[b]).join('|'));
    assert.equal(new Set(mix).size, mix.length, 'no bar of the whole is there twice');
    // And of a single track never more than four bars in a row.
    TRACKS.forEach((name, i) => {
      const t = all[i];
      for (let a = 0; a < t.length; a++) for (let b = a + 1; b + 4 < t.length; b++) {
        assert.ok([0, 1, 2, 3, 4].some((k) => t[a + k] !== t[b + k]), `${name}: bars ${a} to ${a + 4} come again at ${b}`);
      }
    });
  });

  test(`${piece.name}: a drummer, not a machine`, () => {
    const kit = ['beat', 'hats'].map((name) => bars(piece, name));
    const same = (t, a, b) => t[a] === t[b];
    for (const t of kit) {
      for (let b = 0; b + 1 < t.length; b++) assert.ok(!same(t, b, b + 1), `bar ${b} is played twice`);
      for (let b = 0; b + 3 < t.length; b += 2) assert.ok(t[b] + t[b + 1] !== t[b + 2] + t[b + 3], `bars ${b} and ${b + 1} are played twice`);
      for (let b = 0; b + 7 < t.length; b += 4) assert.ok(t.slice(b, b + 4).join() !== t.slice(b + 4, b + 8).join(), `bars ${b} to ${b + 3} are played twice`);
    }
    const hits = [...read(piece, 'beat'), ...read(piece, 'hats')];
    const soft = hits.filter((h) => h.v < 0.4).length / hits.length;
    assert.ok(soft > 0.1 && soft < 0.6, `${Math.round(soft * 100)}% of the hits are soft ones`);
    // The last bar of eight has more in it than the first: a fill.
    const many = (b) => hits.filter((h) => Math.floor(h.at / 16) === b && h.drum !== 'hat' && h.drum !== 'shaker').length;
    let more = 0;
    let all = 0;
    for (let b = 7; b < barsOf(piece); b += 8) {
      all++;
      if (many(b) > many(b - 7)) more++;
    }
    assert.ok(more >= all * 0.7, `${more} of ${all} phrases end in a fill`);
  });
}

/** Loudness of one track (or the sum of some), above or below a pitch. */
const power = (x) => 10 * Math.log10(x.reduce((s, v) => s + v * v, 0) / x.length + 1e-12);

test('a track as it is drawn: no clicks, nothing too loud, the low end the same in both ears', () => {
  const piece = PIECES.find((p) => p.name === 'Tow Rope');
  for (const name of ['beat', 'hats']) {
    const { rate, channels } = draw(piece, name);
    assert.equal(rate, RATE);
    assert.equal(channels[0].length, Math.round(secondsOf(piece) * RATE));
    const [l, r] = channels;
    const n = l.length;
    let top = 0;
    let sum = 0;
    let step = 0;
    for (let i = 0; i < n; i++) {
      assert.ok(Number.isFinite(l[i]));
      top = Math.max(top, Math.abs(l[i]), Math.abs(r[i]));
      sum += l[i];
      if (i) step = Math.max(step, Math.abs(l[i] - l[i - 1]));
    }
    assert.ok(top > 0.2 && top < 0.8, `peak ${top}`);
    assert.ok(Math.abs(sum / n) < 0.002, 'it stands on zero');
    assert.ok(Math.abs(l[0] - l[n - 1]) < step * 0.8 + 0.01, 'the end runs into the start');
    const low = new Filter(120, 0.7);
    const side = Float32Array.from(l, (v, i) => low.run((v - r[i]) / 2));
    const low2 = new Filter(120, 0.7);
    const mid = Float32Array.from(l, (v, i) => low2.run((v + r[i]) / 2));
    if (name === 'beat') assert.ok(power(mid) - power(side) > 25, 'the kick is in the middle');
    assert.deepEqual(draw(piece, name).channels[0].slice(5000, 5050), l.slice(5000, 5050), 'and it is the same every time');
    if (name === 'beat') {
      const heard = listen(Float32Array.from({ length: Math.floor(n / 2) }, (_, i) => l[i * 2]), RATE / 2);
      assert.ok(Math.abs(heard.bpm / piece.bpm - 1) < 0.01, `heard ${heard.bpm}`);
      assert.ok(heard.sure > 0.4);
    }
  }
});

// ---------------------------------------------------------------------------------------- following the skiing

async function stand({ tracks = null, piece = 0 } = {}) {
  const ctx = new Ears();
  const hand = await makeHand({ tracks });
  const tapes = makeTapes({ hire: () => hand, make: (c, n, r) => new Sound(c, n, r) });
  const music = makeMusic();
  const mixer = makeMixer(ctx, makeDrawings(false), ctx.destination);
  music.wire(mixer);
  const ready = new Promise((done) => {
    tapes.on = (i, track, buffer, tape) => {
      buffer.name = track;
      tape.buffers[track] = buffer;
      if (TRACKS.every((t) => tape.buffers[t])) done(tape);
    };
    tapes.started = () => tapes.want([piece]);
  });
  const tape = await ready;
  const program = onPlayer(mixer.players[0], tape, tapes.pieces[piece]);
  music.play(program);
  const go = (seconds, shot = standing) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      ctx.currentTime += 1 / 60;
      music.update(typeof shot === 'function' ? shot(i / 60) : shot, 1 / 60);
    }
  };
  /** How loud a track is, all the way out. */
  const loud = (name) => Math.max(0, ...ctx.heard(0).filter((s) => s.name === name).map((s) => s.loud));
  const fly = (air, grade = 'clean') => {
    music.tell('takeoff', 1);
    go(air, (s) => ({ mode: 1, lipIn: Infinity, airTime: s, landIn: Math.max(0.005, air - s), speed: 14 }));
    music.tell('land', 1, grade);
    go(1 / 60);
  };
  return { ctx, music, mixer, program, go, loud, fly, about: tapes.pieces[piece] };
}

const db = (x) => 20 * Math.log10(x + 1e-9);

test('the combination opens the music, one track after the other', async () => {
  const { music, mixer, go, loud } = await stand();
  go(2);
  const was = { hz: mixer.hz, beat: loud('beat'), hats: loud('hats') };
  assert.ok(loud('bed') > 0.05);
  assert.equal(loud('flow'), 0);
  for (const step of [1, 2, 3, 4]) {
    music.step(step);
    go(1);
    assert.ok(mixer.hz > was.hz, `step ${step} is brighter`);
    was.hz = mixer.hz;
  }
  assert.ok(loud('beat') > was.beat * 2);
  assert.ok(loud('hats') > was.hats);
  assert.ok(loud('flow') < 1e-3, 'flow is for flow');
  music.step(0);
  go(3);
  assert.ok(Math.abs(db(loud('beat')) - db(was.beat)) < 1, 'and it closes again');
});

test('in the air it steps back, on the landing it is there at once and on the beat', async () => {
  const { ctx, music, go, loud, fly, about } = await stand();
  const beat = 60 / about.bpm;
  for (const step of [0, 1, 2, 4]) {
    music.step(step);
    go(3.3);
    const was = loud('bass');
    const bed = loud('bed');
    music.tell('takeoff', 1);
    go(1.2, (s) => ({ mode: 1, lipIn: Infinity, airTime: s, landIn: 1.9 - s, speed: 14 }));
    const less = db(was) - db(loud('bass'));
    assert.ok(less > [12, 9, 7, 5, 4][step] && less < [18, 15, 12, 9, 8][step], `step ${step}: the bass steps back ${less.toFixed(1)} dB`);
    assert.ok(db(bed) - db(loud('bed')) < less, 'the bed less');
    go(0.7, (s) => ({ mode: 1, lipIn: Infinity, airTime: 1.2 + s, landIn: Math.max(0.005, 0.7 - s), speed: 14 }));
    music.tell('land', 1, 'clean');
    go(2 / 60);
    assert.ok(Math.abs(db(loud('bass')) - db(was)) < 1.5, 'all of it is back within two pictures');
    const [s] = ctx.heard().filter((h) => h.name === 'beat');
    const off = (s.at / beat + 0.5) % 1 - 0.5;
    assert.ok(Math.abs(off * beat - 1 / 60) < 0.03, `step ${step}: ${Math.round(off * beat * 1000)} ms from a beat`);
    assert.equal(new Set(ctx.heard().filter((h) => h.loud > 0.02).map((h) => h.at.toFixed(4))).size, 1, 'and all tracks are at the same place');
  }
  const was = loud('bass');
  music.tell('takeoff', 1);
  go(0.3, (s) => ({ mode: 1, lipIn: Infinity, airTime: s, landIn: 0.35 - s, speed: 8 }));
  assert.ok(db(was) - db(loud('bass')) < 0.5, 'a small hop changes nothing');
  music.tell('land', 0.1, '');
  fly(2);
});

test('the dive: everything goes under, a heart, a moment of nothing, and the floor', async () => {
  const { ctx, music, mixer, go, loud, about } = await stand();
  music.step(4);
  go(2);
  const was = loud('bass');
  music.dive(2.4);
  music.step(5);
  let most = 0;
  go(1.45);
  assert.ok(mixer.hz < 200);
  assert.ok(db(was) - db(loud('bass')) > 15);
  for (let i = 0; i < 20; i++) {
    go(1 / 60);
    most = Math.max(most, music.heart());
  }
  assert.ok(most > 0.9, `the heart beats: ${most}`);
  go(2.33 - 1.45 - 20 / 60);
  assert.ok(loud('bass') < was * 0.01, 'silence just before');
  go(0.1);
  assert.ok(music.state.flow);
  assert.ok(loud('bass') > was, 'the floor is back');
  assert.ok(loud('flow') > 0.1, 'and what only flow has');
  const [s] = ctx.heard().filter((h) => h.name === 'bass');
  const from = Math.min(...about.drops.map((d) => Math.abs(s.at - 0.03 - d)));
  assert.ok(from < 0.03, `it comes in where the piece wants it: ${from.toFixed(3)} s off`);
  let beats = 0;
  let last = 0;
  for (let i = 0; i < 600; i++) {
    go(1 / 60);
    const h = music.heart();
    assert.ok(h >= 0 && h <= 1);
    if (h > 0.2 && last <= 0.2) beats++;
    last = h;
  }
  assert.ok(beats >= 6 && beats <= 30, `ten seconds of flow, ${beats} beats of the heart that can be seen`);
});

test('in flow the floor goes before a lip and comes in again on it', async () => {
  const { music, mixer, go, loud } = await stand();
  music.step(4);
  music.dive(1);
  music.step(5);
  go(4);
  const was = loud('bass');
  go(0.45, (s) => ({ ...standing, lipIn: 0.5 - s }));
  assert.ok(mixer.cut.goal > 200, 'the low end goes');
  assert.ok(loud('bass') < was * 0.05, 'and then everything');
  go(0.05, (s) => ({ ...standing, lipIn: 0.05 - s }));
  music.tell('takeoff', 1);
  go(3 / 60, (s) => ({ mode: 1, lipIn: Infinity, airTime: s, landIn: 2 - s, speed: 20 }));
  assert.ok(loud('bass') >= was, 'on the lip it is all there, and it stays there in the air');
  go(1.9, (s) => ({ mode: 1, lipIn: Infinity, airTime: s, landIn: Math.max(0.005, 1.95 - s), speed: 20 }));
  assert.ok(loud('bass') > was * 0.9);
  music.tell('land', 1, 'stomped');
  go(2);
  // Straight onto a rail, without a moment in the air: it may not stay silent for the whole of it.
  go(0.45, (s) => ({ ...standing, lipIn: 0.5 - s }));
  go(0.3, () => ({ mode: 3, lipIn: Infinity, airTime: 0, landIn: 0, speed: 12 }));
  assert.ok(loud('bass') > was * 0.9, 'on the rail it is all there again');
  go(1);
  // A lip you turn away from gives it back as well.
  go(0.42, (s) => ({ ...standing, lipIn: 0.5 - s }));
  go(0.3);
  assert.ok(loud('bass') > was * 0.9);
});

test('surface() ends a dive at once, and later on it ends flow', async () => {
  const { music, go } = await stand();
  music.dive(2.4);
  go(0.5);
  music.surface();
  go(0.2);
  assert.ok(music.state.flow && !music.state.dive);
  music.surface(); // somebody says it twice
  go(0.1);
  assert.ok(music.state.flow);
  go(4);
  music.surface();
  assert.equal(music.state.flow, false);
});

test('a fall: dark, back to the first step, open again after two seconds', async () => {
  const { music, mixer, go, loud } = await stand();
  music.step(4);
  go(2);
  music.fall();
  go(0.9);
  assert.equal(mixer.hz, 420);
  assert.equal(music.state.step, 0);
  assert.ok(loud('bed') > 0.03, 'it is not gone');
  go(2);
  assert.ok(mixer.hz > 3000);
});

test('the first level has no dive: one beat of the heart, one breath, and the floor within a second', async () => {
  const { music, mixer, go, loud } = await stand();
  const hits = listenTo(mixer);
  music.step(4);
  go(2);
  const was = loud('bass');
  music.step(5);
  let most = 0;
  for (let i = 0; i < 15; i++) {
    go(1 / 60);
    most = Math.max(most, music.heart());
    assert.ok(!music.state.dive, 'the skis are still to be heard');
  }
  assert.ok(most > 0.9, `within a quarter of a second the heart beats: ${most}`);
  go(0.5);
  assert.ok(hits.breath === 1 && !hits.boom && !hits.crackle, 'a breath, and nothing of a dive');
  assert.ok(loud('bass') < was * 0.6, 'the music holds its own');
  go(0.45);
  assert.ok(music.state.flow && music.state.step === 5);
  go(1);
  assert.ok(loud('bass') >= was * 0.95);
  music.step(2);
  assert.ok(!music.state.flow);
});

/** How often each of the extras is played from now on. */
function listenTo(mixer) {
  const hits = {};
  const { hit, glass } = mixer;
  mixer.hit = (name, when, db, speed, bright) => {
    assert.ok(Number.isFinite(when) && Number.isFinite(db) && (speed === undefined || (speed > 0.3 && speed < 4)), `${name}: ${when}, ${db}, ${speed}`);
    hits[name] = (hits[name] ?? 0) + 1;
    hit(name, when, db, speed, bright);
  };
  mixer.glass = (when, db, note, side) => {
    assert.ok(Number.isFinite(when + db + note) && note > 50 && note < 110, `glass ${note}`);
    hits.glass = (hits.glass ?? 0) + 1;
    glass(when, db, note, side);
  };
  return hits;
}

test('every level has more music than the one before, and every dive its own sound', async () => {
  const { music, mixer, go, loud, fly } = await stand();
  const hits = listenTo(mixer);
  const clear = () => { for (const name in hits) delete hits[name]; };
  music.step(4);
  go(2);
  music.step(5);
  go(4);
  const first = loud('flow');
  assert.ok(first > 0.02, 'something that only flow has');
  clear();
  go(4);
  assert.ok(!hits.throb && !hits.glass);

  music.dive(2.4, 2);
  go(2.3);
  assert.ok(hits.crackle === 2 && hits.climb === 1 && !hits.blood && !hits.threadLow, `the eye: ${JSON.stringify(hits)}`);
  go(3);
  assert.equal(music.state.step, 6);
  assert.ok(loud('flow') > first * 1.6, 'all of it on the second level');
  music.step(5); // somebody is late
  assert.equal(music.state.step, 6);

  clear();
  const shots = { iris: 0.4, artery: 0.56, lungs: 1.42, out: 2.05, end: 2.4, beats: [0.7, 1.12, 1.55] };
  music.dive(2.4, 3, shots);
  const beats = [];
  let last = 0;
  for (let i = 0; i < 138; i++) {
    go(1 / 60);
    const h = music.heart();
    if (h > 0.85 && last <= 0.85) beats.push(i / 60);
    last = h;
  }
  assert.equal(beats.length, 3);
  beats.forEach((at, i) => assert.ok(Math.abs(at - 0.05 - shots.beats[i]) < 0.03, `the heart beats with the picture: ${at} and ${shots.beats[i]}`));
  assert.ok(hits.blood === 3 && hits.breath === 1 && !hits.crackle && !hits.climb, `the blood: ${JSON.stringify(hits)}`);
  go(3);
  assert.equal(music.state.step, 7);
  clear();
  go(4);
  assert.ok(hits.throb >= 12 && !hits.glass, `the third level drives: ${JSON.stringify(hits)}`);

  clear();
  music.dive(2.4, 4, { iris: 0.4, out: 2.05, end: 2.4 });
  go(2.3);
  const strings = hits.threadLow + hits.threadMid + hits.threadHigh;
  assert.ok(strings === 14 && !hits.throb, `the fibers: ${JSON.stringify(hits)}`);
  go(0.2);
  assert.ok(hits.glass >= 14, 'a hand over the harp');
  go(3);
  assert.equal(music.state.step, 8);
  clear();
  go(4);
  assert.ok(hits.throb >= 12 && hits.glass >= 24, `and the fourth shines: ${JSON.stringify(hits)}`);
  clear();
  music.away(true);
  go(2);
  assert.ok(!hits.throb && !hits.glass, 'not on the map');
  music.away(false);
  fly(1.4);
  music.fall();
  clear();
  go(3);
  assert.ok(!hits.throb && !hits.glass && !music.state.flow, 'and all of it is over with a fall');
});

test('nobody dives: a higher level comes by itself after a short one', async () => {
  const { music, go } = await stand();
  music.step(7);
  go(0.3);
  assert.ok(music.state.dive);
  go(1.3);
  assert.ok(music.state.flow && music.state.step === 7);
  music.step(8);
  go(2);
  assert.ok(music.state.flow && music.state.step === 8);
  // While the first level still draws its breath, the next one waits for it.
  music.step(0);
  music.step(5);
  go(0.5);
  music.step(6);
  go(0.5);
  assert.equal(music.state.step, 5);
  go(2);
  assert.equal(music.state.step, 6);
});

test('nothing new is made on a landing, and nothing piles up', async () => {
  const { ctx, music, go, fly } = await stand();
  music.step(3);
  go(3);
  const made = ctx.made;
  music.tell('takeoff', 1);
  go(1.99, (s) => ({ mode: 1, lipIn: Infinity, airTime: s, landIn: Math.max(0.005, 2 - s), speed: 14 }));
  const before = ctx.made;
  music.tell('land', 1, 'clean');
  assert.equal(ctx.made, before, 'the landing uses what was made before');
  for (let i = 0; i < 20; i++) {
    go(2);
    fly(1.5);
  }
  go(1);
  const running = ctx.sources.filter((s) => s.ends > ctx.currentTime).length;
  assert.ok(running <= 12, `${running} sources run`);
  assert.ok(ctx.sources.filter((s) => s.to.length > 0).length <= 24, 'the old ones are taken out');
  assert.ok(ctx.made - made < 21 * 7 + 20, `${ctx.made - made} in twenty jumps`);
});

test('without a sound machine everything can be said and the heart still beats', () => {
  const music = makeMusic();
  let most = 0;
  const go = (s) => {
    for (let i = 0; i < s * 60; i++) {
      music.update(standing, 1 / 60);
      most = Math.max(most, music.heart());
    }
  };
  music.step(3);
  music.dive(2.4);
  music.step(5);
  go(2.3);
  assert.ok(most > 0.9);
  go(5);
  assert.ok(music.state.flow);
  most = 0;
  go(3);
  assert.ok(most > 0.3, 'in flow too');
  music.tell('takeoff');
  music.tell('land', 1, 'clean');
  music.fall();
  music.next();
  music.surface();
  music.away(true);
  music.away(false);
  assert.equal(music.notes(60, 4).length, 4);
  music.update(null, 1 / 60);
  for (const bad of [undefined, null, NaN, 99, -3, 'x']) music.step(bad);
  music.dive(NaN);
  music.dive(-1);
  go(1);
});

test('pieces come one track at a time, the most wanted first, and no more than asked for are kept', async () => {
  const hand = await makeHand();
  const tapes = makeTapes({ hire: () => hand, make: (c, n, r) => new Sound(c, n, r) });
  const came = [];
  tapes.on = (i, track) => came.push(`${i} ${track}`);
  tapes.started = () => tapes.want([2, 3]);
  while (!tapes.full(2)) await wait(1);
  assert.deepEqual(came.slice(0, 6), TRACKS.map((t) => `2 ${t}`));
  tapes.want([5, 2]);
  while (!tapes.full(5)) await wait(1);
  assert.equal(tapes.get(3), null);
  assert.ok(tapes.full(2));
  assert.equal(tapes.pieces.length, 6);
});

test('a browser that has no workers has no pieces, and nothing else happens', () => {
  const refused = makeTapes({ hire: () => { throw new Error('refused'); } });
  refused.want([0]);
  assert.ok(refused.dead);
  const silent = { postMessage() {} };
  const broken = makeTapes({ hire: () => silent });
  silent.onmessage({ data: { pieces: PIECES.map(aboutOf) } });
  broken.want([0]);
  silent.onerror({ preventDefault() {} });
  broken.want([1]);
  assert.equal(broken.get(0), null);
});
