// The radio: files from the player's computer, with a browser that is made up. What only a real one can show is written down
// in src/audio/music/README.md.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRadio } from '../src/audio/music/radio.js';
import { makeMusic } from '../src/audio/music/music.js';
import { makeMixer } from '../src/audio/music/mixer.js';
import { makeTapes } from '../src/audio/music/tapes.js';
import { makeShelf } from '../src/audio/music/shelf.js';
import { trimOf } from '../src/audio/music/program.js';
import { hear } from '../src/audio/music/hear.js';
import { soundOf } from '../src/audio/music/mp4.js';
import { makeDrawings } from '../src/audio/drawings.js';
import { makeSound } from '../src/audio/sound.js';
import { Ears, makeAudio, makeHand, makeStore, Sound, standing, wait } from './ears.js';

const SONG = { bpm: 120, first: 0.5, sure: 0.8, drop: 30.5, loud: [[30.5, 62.5], [94.5, 150]], level: -20, peak: 0.9, loop: null, notes: [9, 0, 4] };

/** A file whose sound lasts so many seconds. */
/** `broken`: nobody can play it. `barred`: the page may not, but the sound machine can take it apart. */
function file(name, seconds, { type = 'audio/mpeg', size = 0, broken = false, barred = false } = {}) {
  const f = new File([`${broken ? 'noise' : 'song'} ${seconds}`.padEnd(Math.max(size, 12))], name, { type, lastModified: 5 });
  f.seconds = seconds;
  f.broken = broken || barred;
  f.slice = undefined;
  return f;
}

async function stand({ store = makeStore(), strict = false, wired = true, station = 'hollis', saved = {}, workers = true } = {}) {
  const ctx = new Ears();
  ctx.strict = strict;
  const hand = await makeHand();
  hand.song = (d) => ({ ...SONG, seconds: d.channels[0].length * 0 + listened.at(-1), loop: listened.at(-1) < 45 ? { from: 2, to: 10, like: 0.9 } : null });
  const listened = [];
  const make = (c, n, r) => new Sound(c, n, r);
  const tapes = makeTapes({ hire: () => hand, make });
  const music = makeMusic();
  const fake = makeAudio();
  const ears = await makeHand();
  ears.song = hand.song;
  const memory = { station, ...saved };
  const browser = {
    ...fake,
    OfflineAudioContext: class {
      decodeAudioData(b) {
        return ctx.decodeAudioData(b).then((s) => (listened.push(s.duration), s));
      }
    },
  };
  const radio = makeRadio({
    music, tapes, shelf: makeShelf({ idb: store, storage: undefined }), browser,
    hire: () => {
      if (!workers) throw new Error('refused');
      return ears;
    },
    store: { get: () => memory, set: (v) => Object.assign(memory, v) },
  });
  const mixer = makeMixer(ctx, makeDrawings(false), ctx.destination);
  const wire = () => {
    music.wire(mixer);
    radio.wire(mixer);
  };
  if (wired) wire();
  const go = (seconds, shot = standing) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      ctx.currentTime += 1 / 60;
      for (const el of fake.list) el.pass(1 / 60);
      music.update(shot, 1 / 60);
      radio.update();
    }
  };
  const until = async (fn, what) => {
    for (let i = 0; i < 400; i++) {
      if (fn()) return;
      await wait(2);
    }
    assert.fail(`never: ${what}`);
  };
  return { ctx, radio, music, mixer, tapes, fake, memory, go, until, wire, listened };
}

test('our own pieces play, one after the other, and skip', async () => {
  const { radio, go, until, tapes, memory } = await stand();
  await until(() => radio.now && tapes.full(0), 'the first piece');
  const list = radio.list();
  assert.equal(list.length, 6);
  assert.equal(list[0].playing, true);
  assert.equal(list[0].state, 'ready');
  assert.ok(list[0].seconds > 90);
  const first = radio.now;
  await until(() => tapes.full(1), 'the one after it');
  radio.next();
  assert.notEqual(radio.now, first);
  assert.equal(radio.list()[1].playing, true);
  assert.equal(memory.piece, 1, 'remembered for next time');
  await until(() => tapes.full(2), 'the third');
  go(100);
  assert.equal(radio.list()[1].playing, true, 'a piece stays for a while');
  go(100);
  assert.equal(radio.list()[2].playing, true, 'and then the next one comes by itself');
  radio.pick(5); // not drawn yet: it comes as soon as it can
  await until(() => radio.list()[5].playing, 'the picked one');
});

test('it never changes in the middle of a good combination', async () => {
  const { radio, music, go, until, tapes } = await stand();
  await until(() => tapes.full(0) && tapes.full(1), 'two pieces');
  music.step(3);
  go(300);
  assert.equal(radio.list()[0].playing, true);
  music.step(0);
  go(1);
  assert.equal(radio.list()[1].playing, true);
});

test('files are read, listened to, kept and played', async () => {
  const store = makeStore();
  const { radio, until, go, ctx, fake, music } = await stand({ store });
  let told = 0;
  const end = radio.on(() => told++);
  const r = await radio.add([file('My Song.mp3', 200), file('clip.mp4', 12, { type: 'video/mp4' }), file('letter.pdf', 1, { type: 'application/pdf' }), new File([], 'empty.mp3')]);
  assert.deepEqual([r.added, r.refused], [2, 2]);
  assert.equal(radio.station, 'yours', 'whoever brings music wants to hear it');
  assert.ok(told > 2);
  await until(() => radio.list().every((s) => s.state === 'ready'), 'both heard');
  assert.deepEqual(radio.list().map((s) => s.name), ['My Song', 'clip']);
  assert.equal(radio.list()[0].seconds, 200);
  assert.equal(radio.list()[0].beats, 120);
  assert.equal(store.kept.size, 2);
  assert.ok(store.kept.get([...store.kept.keys()][0]).heard, 'what was heard is kept too');
  assert.equal(radio.kept, true);
  assert.equal(radio.now, 'My Song');
  const [el] = fake.list.filter((e) => e.src);
  assert.ok(el && !el.paused, 'a long one is played by the browser itself');
  go(2);
  assert.ok(el.currentTime > 1.8);
  // The short one is taken apart and goes round.
  radio.pick(1);
  await until(() => radio.now === 'clip', 'the clip');
  assert.ok(el.src === '' || el.paused || el.currentTime < 3);
  const s = ctx.sources.at(-1);
  assert.deepEqual([s.loopStart, s.loopEnd, s.from], [2, 10, 0], 'from its start, and then round and round the good part');
  // The same file twice is one song.
  assert.equal((await radio.add([file('My Song.mp3', 200)])).added, 0);
  assert.equal(radio.list().length, 2);
  end();
  const before = told;
  radio.move(1, 0);
  assert.equal(told, before);
  assert.deepEqual(radio.list().map((x) => x.name), ['clip', 'My Song']);
  assert.ok(music.state.program);
});

test('they are there again next time', async () => {
  const store = makeStore();
  const a = await stand({ store });
  await a.radio.add([file('one.mp3', 100), file('two.mp3', 110)]);
  await a.until(() => a.radio.list().every((s) => s.state === 'ready'), 'heard');
  a.radio.move(1, 0);
  await wait(20);
  const b = await stand({ store, station: 'yours' });
  await b.until(() => b.radio.list().length === 2 && b.radio.now, 'back again');
  assert.deepEqual(b.radio.list().map((s) => s.name), ['two', 'one']);
  assert.equal(b.radio.now, 'two');
  assert.equal(b.listened.length, 0, 'and nobody has to listen to them again');
});

test('a browser that can’t keep songs plays them all the same, and says so once', async () => {
  for (const how of ['throws', 'refuses', 'silent']) {
    const { radio, until } = await stand({ store: makeStore(how) });
    const r = await radio.add([file('one.mp3', 100)]);
    assert.equal(r.added, 1);
    assert.match(r.word, /until you close it/, how);
    assert.equal((await radio.add([file('two.mp3', 110)])).word, '');
    await until(() => radio.now === 'one', 'it plays');
    assert.equal(radio.kept, false);
  }
  const full = await stand({ store: makeStore('full') });
  const r = await full.radio.add([file('big.mp3', 100, { size: 50 }), file('small.mp3', 90)]);
  assert.equal(r.word, 'No room to keep this one.');
  assert.equal(full.radio.list().length, 2);
  const bytes = makeStore('bytes');
  const c = await stand({ store: bytes });
  await c.radio.add([file('one.mp3', 100)]);
  assert.ok([...bytes.kept.values()][0].bytes, 'its bytes are kept instead');
  const d = await stand({ store: bytes, station: 'yours' });
  await d.until(() => d.radio.list().length === 1, 'and it comes back');
  const gone = await stand({ store: null });
  assert.equal((await gone.radio.add([file('one.mp3', 100)])).added, 1);
});

test('a song that can’t be played is skipped, with one line', async () => {
  const { radio, until } = await stand();
  await radio.add([file('bad.mp3', 100, { broken: true }), file('good.mp3', 100)]);
  await until(() => radio.now === 'good', 'the good one');
  assert.equal(radio.list()[0].state, 'refused');
  assert.match(radio.word, /Can’t play/);
  const only = await stand();
  await only.radio.add([file('bad.mp3', 100, { broken: true })]);
  await only.until(() => only.radio.list()[0].state === 'refused', 'refused');
  assert.equal(only.radio.now, '');
  only.radio.next();
  only.go(1);
});

test('where the page’s home forbids it to play files, long songs are taken apart, and play to their end', async () => {
  const { radio, until, ctx, go } = await stand();
  await radio.add([file('one.mp3', 100, { barred: true }), file('two.mp3', 200, { barred: true })]);
  await until(() => radio.now === 'one' && radio.list()[0].state === 'ready' && ctx.sources.some((s) => s.buffer?.duration === 100), 'it plays');
  assert.equal(radio.word, '');
  go(90);
  assert.equal(radio.now, 'one');
  go(12);
  await until(() => radio.now === 'two', 'the next one');
});

test('without <audio> in the sound machine long songs are taken apart as well', async () => {
  const { radio, until, ctx } = await stand({ strict: true });
  await radio.add([file('long.mp3', 200)]);
  await until(() => radio.now === 'long', 'it plays');
  assert.ok(ctx.sources.at(-1).buffer.duration === 200);
});

test('without a worker they play, without a beat to follow', async () => {
  const { radio, until, music, go } = await stand({ workers: false });
  await radio.add([file('long.mp3', 200)]);
  await until(() => radio.list()[0].state === 'ready' && radio.now === 'long', 'it plays');
  assert.equal(radio.list()[0].beats, 0);
  music.step(2);
  music.dive(1);
  go(3);
  music.tell('takeoff', 1);
  go(1, { mode: 1, lipIn: Infinity, airTime: 0.5, landIn: 1, speed: 10 });
  music.tell('land', 1, 'clean');
  go(1);
});

test('one song after the other, and in flow the loud part once more', async () => {
  const { radio, until, go, fake, music } = await stand();
  await radio.add([file('one.mp3', 60), file('two.mp3', 70)]);
  await until(() => radio.list().every((s) => s.state === 'ready') && radio.now === 'one', 'ready');
  const now = () => fake.list.find((e) => !e.paused && e.src && e.currentTime > 0);
  go(55);
  assert.equal(radio.now, 'one');
  go(4);
  await wait(5);
  go(3);
  assert.equal(radio.now, 'two');
  music.step(3);
  go(66);
  await wait(5);
  go(2);
  assert.equal(radio.now, 'two', 'not now');
  assert.ok(now().currentTime > 30.5 && now().currentTime < 38, `once more from its drop: ${now().currentTime}`);
});

test('flow goes to the drop of a long song', async () => {
  const { radio, until, go, fake, music } = await stand();
  await radio.add([file('one.mp3', 180)]);
  await until(() => radio.list()[0].state === 'ready' && radio.now === 'one', 'ready');
  go(5);
  music.dive(2.4);
  music.step(5);
  go(2.4);
  const el = fake.list.find((e) => !e.paused && e.src);
  assert.ok(music.state.flow);
  assert.ok(Math.abs(el.currentTime - 30.5) < 0.05, `the floor is at 30.5, the song at ${el.currentTime.toFixed(2)}`);
});

test('removing, switching off and coming back', async () => {
  const { radio, until, go, music, memory } = await stand();
  await radio.add([file('one.mp3', 60), file('two.mp3', 70)]);
  await until(() => radio.now === 'one', 'one');
  radio.remove(0);
  await until(() => radio.now === 'two', 'two');
  radio.remove(0);
  assert.equal(radio.now, '');
  assert.deepEqual(radio.list(), []);
  radio.station = 'nonsense';
  assert.equal(radio.station, 'yours');
  radio.station = 'hollis';
  await until(() => radio.now !== '', 'our own again');
  radio.station = 'off';
  assert.equal(radio.now, '');
  assert.equal(memory.station, 'off');
  go(2);
  assert.equal(music.state.program, null);
  for (const bad of [-1, 99, NaN, undefined]) {
    radio.pick(bad);
    radio.remove(bad);
  }
  await radio.add(null);
  await radio.add([]);
});

test('files can be dropped anywhere', async () => {
  const { radio, until } = await stand();
  const page = new EventTarget();
  const end = radio.drops(page);
  const event = (type, files, types = ['Files']) => Object.assign(new Event(type, { cancelable: true }), { dataTransfer: { types, files, dropEffect: '' } });
  const over = event('dragover', []);
  page.dispatchEvent(over);
  assert.ok(over.defaultPrevented && over.dataTransfer.dropEffect === 'copy');
  const text = event('dragover', [], ['text/plain']);
  page.dispatchEvent(text);
  assert.ok(!text.defaultPrevented, 'anything else is none of our business');
  page.dispatchEvent(event('drop', [file('dropped.wav', 80, { type: '' })]));
  await until(() => radio.now === 'dropped', 'it plays');
  end();
  page.dispatchEvent(event('drop', [file('late.wav', 80)]));
  await wait(20);
  assert.equal(radio.list().length, 1);
});

test('everything can be chosen before there is any sound', async () => {
  const { radio, until, wire } = await stand({ wired: false });
  await until(() => radio.list().length === 6, 'the list');
  radio.pick(3);
  radio.next();
  await radio.add([file('early.mp3', 80)]);
  await until(() => radio.list()[0].state === 'ready', 'it is listened to all the same');
  assert.equal(radio.now, '');
  wire();
  await until(() => radio.now === 'early', 'and plays once there is a sound machine');
});

test('no two songs are far apart in loudness', () => {
  assert.equal(trimOf({ level: -14, peak: 0.9 }), 0);
  assert.equal(Math.round(trimOf({ level: -24, peak: 0.3 })), 9);
  assert.equal(trimOf({ level: -2, peak: 1 }), -12);
  assert.ok(trimOf({ level: -25, peak: 1 }) <= 6, 'one with high peaks is not turned up into the limiter');
  assert.equal(trimOf(null), 0);
});

/** A click track: a kick every beat, and from `bass` seconds on a low tone. */
function clicks(seconds, bpm, bass) {
  const rate = 22050;
  const x = new Float32Array(seconds * rate);
  const beat = (60 / bpm) * rate;
  for (let i = 0; i < x.length; i++) {
    const t = (i % beat) / rate;
    x[i] = 0.4 * Math.sin(2 * Math.PI * (60 * t + 4 * (1 - Math.exp(-t / 0.03)))) * Math.exp(-t / 0.08) * (i / rate > bass ? 1 : 0.02);
    x[i] += 0.1 * Math.sin((2 * Math.PI * 440 * i) / rate) + 0.1 * Math.sin((2 * Math.PI * 523.25 * i) / rate) + 0.1 * Math.sin((2 * Math.PI * 659.26 * i) / rate);
    if (i / rate > bass) x[i] += 0.3 * Math.sin((2 * Math.PI * 55 * i) / rate) * Math.exp(-t / 0.2);
    if (t < 0.01) x[i] += (((i * 7919) % 1000) / 1000 - 0.5) * 0.3;
  }
  return x;
}

test('listening: how fast, where the bass comes in, which notes, and a loop that fits', () => {
  for (const bpm of [88, 120, 140]) {
    const bass = (16 * 60) / bpm; // on a beat, as in every song
    const h = hear([clicks(28, bpm, bass)], 22050);
    assert.ok(Math.abs(h.bpm / bpm - 1) < 0.01, `${bpm}: ${h.bpm}`);
    assert.ok(h.drop !== null && Math.abs(h.drop - bass) < 0.1, `${bpm}: bass at ${h.drop}, not ${bass}`);
    assert.deepEqual(h.notes, [9, 0, 4], 'A, C and E');
    const beats = ((h.loop.to - h.loop.from) * bpm) / 60;
    assert.ok(Math.abs(beats - Math.round(beats)) < 0.1, `a loop of ${beats} beats`);
  }
  const silence = hear([new Float32Array(22050 * 10)], 22050);
  assert.equal(silence.sure, 0);
  assert.equal(silence.notes, null);
  hear([new Float32Array(100)], 22050);
});

test('the sound of a film is taken out of it', () => {
  const box = (name, ...inside) => {
    const body = Buffer.concat(inside);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length + 8);
    head.write(name, 4);
    return Buffer.concat([head, body]);
  };
  const ints = (...list) => Buffer.concat(list.map((v) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(v);
    return b;
  }));
  const pieces = [Buffer.from([1, 2, 3]), Buffer.from([4, 5]), Buffer.from([6, 7, 8, 9])];
  const start = box('ftyp', Buffer.from('isom')).length + 8;
  const esds = box('esds', ints(0), Buffer.from([3, 25, 0, 1, 0, 4, 17, 0x40, 0x15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 2, 0x12, 0x10]));
  const sound = box('trak', box('mdia', box('minf', box('stbl',
    box('stsd', ints(0, 1), box('mp4a', Buffer.alloc(28), esds)),
    box('stsz', ints(0, 0, 3, 3, 2, 4)),
    box('stsc', ints(0, 2, 1, 2, 1, 2, 1, 1)),
    box('stco', ints(0, 2, start, start + 5))))));
  const picture = box('trak', box('mdia', box('minf', box('stbl', box('stsd', ints(0, 1), box('avc1', Buffer.alloc(80)))))));
  const film = Buffer.concat([box('ftyp', Buffer.from('isom')), box('mdat', ...pieces), box('moov', picture, sound)]);
  const bytes = film.buffer.slice(film.byteOffset, film.byteOffset + film.length);
  const out = Buffer.from(soundOf(bytes));
  assert.equal(out.length, 9 + 3 * 7);
  assert.deepEqual([...out.subarray(0, 7)], [0xff, 0xf1, 0x50, 0x80, 1, 0x5f, 0xfc], 'two channels at 44,100, AAC LC, ten bytes');
  assert.deepEqual([...out.subarray(7, 10)], [1, 2, 3]);
  assert.deepEqual([...out.subarray(-4)], [6, 7, 8, 9]);
  assert.equal(soundOf(new ArrayBuffer(50)), null);
  assert.equal(soundOf(new TextEncoder().encode('no film at all, only words in a row').buffer), null);
});

test('the whole sound runs on a machine, with everything that can happen', async () => {
  const ctx = new Ears();
  const sound = makeSound(ctx);
  sound.start();
  const { makeShot } = await import('../src/sim/shot.js');
  const s = Object.assign(makeShot(), { speed: 14, press: 9.8 });
  const score = { combo: { on: true, times: 1 }, flow: { on: false } };
  const go = (n) => {
    for (let i = 0; i < n; i++) {
      ctx.currentTime += 1 / 60;
      sound.update(s, 1 / 60);
    }
  };
  go(10);
  const said = [['spot', 1], ['tap', -1], ['takeoff', 1, 0.02], ['pop', 1, 0.02], ['land', 1, 'clean', 'Left 360'], ['rail', 1, 'steel', ''], ['offrail', 1], ['fall', 5, 'tree', 1], ['back'], ['place', 'pour'], ['something new', 1]];
  for (const [type, a, b, c] of said) {
    sound.tell(type, a, b, c, s);
    go(3);
  }
  for (const [k, v] of [['pressed', 0.4], ['slashed', 0.5]]) {
    for (let i = 0; i < 20; i++) {
      s[k] = (v * i) / 20;
      go(1);
    }
    s[k] = 0;
    go(5);
  }
  for (const times of [1, 2, 3, 5]) {
    score.combo.times = times;
    assert.equal(sound.points('scored', { points: 100 }, score), 0);
    go(5);
  }
  score.flow.on = true;
  sound.points('flow', null, score);
  go(200);
  assert.ok(sound.music.state.flow);
  score.combo.on = false;
  const time = sound.points('bank', { points: 250000 }, score);
  assert.ok(time > 0.3 && time < 1.2, `${time} s to count`);
  sound.points('lost', null, score);
  score.flow.on = false;
  sound.points('flowend', null, score);
  sound.hush(true);
  assert.ok(sound.music.state.away);
  sound.hush(false);
  sound.setVolume(0);
  go(5);
});

test('a refused sound machine, a closed one and a hidden page stop nothing', async () => {
  const { makeShot } = await import('../src/sim/shot.js');
  const warn = console.warn;
  console.warn = () => {};
  const saved = { A: globalThis.AudioContext, d: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  const page = Object.assign(new EventTarget(), { hidden: false });
  globalThis.document = page;
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  try {
    const s = makeShot();
    globalThis.AudioContext = class {
      constructor() {
        throw new Error('too many');
      }
    };
    const none = makeSound();
    none.start();
    none.update(s, 1 / 60);
    none.tell('land', 1, 'clean', '', s);
    none.points('bank', { points: 500 }, { combo: { on: false, times: 1 }, flow: { on: false } });
    none.music.dive(1);
    for (let i = 0; i < 90; i++) none.update(s, 1 / 60);
    assert.ok(none.music.state.flow, 'it counts on without sound');

    let last;
    globalThis.AudioContext = class extends Ears {
      constructor() {
        super();
        last = this;
      }
    };
    const sound = makeSound();
    sound.start();
    sound.hush(false);
    sound.update(s, 1 / 60);
    const mute = sound.parts.mute.param;
    last.currentTime += 1;
    assert.ok(mute.value > 0.9);
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    last.currentTime += 1;
    assert.ok(mute.value < 0.01, 'a hidden page is silent');
    page.hidden = false;
    sound.hush(true);
    last.currentTime += 1;
    assert.ok(mute.value > 0.9, 'a pause is not: the music goes on, quietly');
    last.currentTime += 1;
    assert.ok(sound.parts.game.param.value < 0.01, 'only the skis stop');
    sound.radio.station = 'off';
    last.currentTime += 1;
    assert.ok(mute.value < 0.01, 'unless there is no music');
    sound.hush(false);
    last.state = 'closed';
    last.dispatchEvent(new Event('statechange'));
    sound.update(s, 1 / 60);
    sound.start();
    sound.update(s, 1 / 60);
    sound.setVolume(0);
    sound.hush(true);
  } finally {
    console.warn = warn;
    globalThis.AudioContext = saved.A;
    globalThis.document = saved.d;
    globalThis.addEventListener = saved.add;
    globalThis.removeEventListener = saved.remove;
  }
});
