// Whole stories, played through main.js and play.js as they are (page.js stands in for the browser): being in the middle of one
// thing and doing another. Every one of these went wrong once.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { makePadOf, open } from './page.js';
import { makeRandom } from '../src/sim/random.js';
import { SURFACES } from '../src/sim/numbers.js';
import { nice } from '../src/ui/points.js';
import { DOWN } from '../src/sim/legs.js';

const page = await open({ saved: { 'rain-shadow': { help: 'session', helpChosen: true } } });
const { play } = page;
const { skier: s, score, flow } = play;
const music = page.sound.music;
const menu = (word) => page.click(`[data-do="${word}"]`);
const travel = (key) => {
  page.press('KeyM');
  page.sheet.go(key);
};
/** So many double corks, without skiing them. */
let corks = 0;
function cork(times = 1) {
  for (let i = 0; i < times; i++) {
    Object.assign(s.last, { air: 2, degrees: 1080, popError: 0 });
    Object.assign(s.flight, { dipsSeen: 2, fromRail: false });
    score.tell('land', 1, 'stomped', `Cork number ${corks++}`);
  }
}
/** In flow, and in the first moment of the dive. */
function dive() {
  play.place('crust');
  page.seconds(1.5);
  cork(4);
  assert.ok(score.flow.on && score.flow.waits);
  assert.equal(music.state.flow, false, 'the music waits for the dive');
  assert.ok(page.until(() => flow.away, 8) < 8, 'the dive comes');
}
after(() => page.quietly());

test('every kind of ground has a sound', () => {
  for (const name in SURFACES) assert.doesNotThrow(() => page.sound.update({ ...play.now, cuts: -5, surface: SURFACES[name].id }, 1 / 60), name);
  for (const name in SURFACES) page.sound.update({ ...play.now, surface: SURFACES[name].id }, 1 / 60);
});

test('a combination: on the screen, in flow, and then yours', () => {
  dive();
  assert.ok('dive' in document.body.dataset, 'nothing to read in there');
  page.seconds(4);
  assert.ok(!('dive' in document.body.dataset) && music.state.flow);
  assert.equal(page.run, nice(score.combo.sum));
  assert.ok(page.$('#points').classList.contains('flow'));
  const { best } = score;
  page.until(() => !score.combo.on, 20);
  assert.ok(score.best > best && score.total >= 240000, String(score.total));
  page.seconds(4);
  assert.equal(page.$('#points .total').textContent, nice(score.total));
  assert.equal(page.run, '');
  assert.ok(page.store.get('rain-shadow-best').includes(String(score.best)));
});

test('a key that ends the dive does nothing else', () => {
  const heard = [];
  let on = false;
  play.watch((type) => on && heard.push(type));
  for (const key of ['ShiftLeft', 'Digit2', 'Space', 'KeyB', 'Digit1']) {
    dive();
    page.seconds(0.7);
    on = true;
    page.press(key, 0.3);
    page.seconds(0.1);
    on = false;
    assert.ok(!flow.away, `${key} ends it`);
  }
  assert.deepEqual(heard, []);
  page.press('Digit1', 0.1);
  assert.ok(s.marker.set);
});

test('back to the marker: in the air it costs the combination, in the dive the picture is covered once', () => {
  play.place('starters');
  page.seconds(1);
  cork();
  page.press('Digit2');
  const mine = score.total;
  assert.ok(mine > 0 && !score.combo.on, 'on the snow it is yours');
  page.until(() => s.mode === 1 && s.airTime > 0.1 && s.landIn > 0.4, 20);
  cork();
  page.press('Digit2');
  assert.equal(score.combo.on, false);
  assert.equal(score.total, mine, 'in the air it is gone');
  dive();
  page.seconds(0.1);
  page.down('Digit2');
  assert.ok(page.until(() => s.going > 0, 0.45) < 0.45, 'in its first moment a key is not for the dive');
  page.up('Digit2');
  page.frame();
  assert.ok(!flow.away);
  page.seconds(3);
  assert.equal(music.state.lip, 0);
  assert.ok(s.veil === 0 && flow.speed > 0.4);
});

test('whoever quits on the way to somewhere starts at Pour all the same, and keeps nothing out of a fall or the air', () => {
  travel('starters');
  page.frames(3);
  assert.ok(s.going > 0);
  page.press('Escape');
  menu('quit');
  page.click('#ski');
  page.seconds(1);
  assert.equal(s.home, 'pour');
  page.until(() => s.mode === 1 && s.airTime > 0.3, 30);
  cork();
  const { best } = score;
  travel('mains');
  page.press('Escape');
  menu('quit');
  assert.equal(score.best, best);
  page.click('#ski');
  page.seconds(1);
  assert.equal(s.home, 'pour');
  s.fall('bail');
  page.press('Escape');
  menu('quit');
  page.click('#ski');
  page.seconds(0.3);
  cork();
  page.press('Digit2');
  assert.ok(!score.combo.on && score.total > 0, 'that fall is over');
});

test('gone in the middle of the dive, the music is not left in its silence', () => {
  for (const way of ['quit', 'place', 'test']) {
    dive();
    page.seconds(0.3);
    if (way === 'place') play.place('starters');
    else if (way === 'quit') {
      page.press('Escape');
      menu('quit');
      page.click('#ski');
    } else {
      page.press('KeyM');
      page.click('#test');
      page.seconds(1);
      assert.equal(page.run, '', 'and nothing of it stands beside the test');
      page.press('Escape');
      menu('go');
    }
    page.seconds(4);
    const { lip, flow: on } = music.state;
    assert.deepEqual([way, lip, on, score.flow.on, page.run.length > 8], [way, 0, false, false, false]);
  }
});

test('whoever falls in all three runs reads every mark and then the table', () => {
  const said = [];
  page.every = () => page.line && said.at(-1) !== page.line && said.push(page.line);
  travel('bakeoff');
  for (let run = 1; run <= 3; run++) {
    assert.ok(page.until(() => play.event.now?.going && play.event.now.run === run, 20) < 20, `run ${run}`);
    page.seconds(1);
    s.fall('bail');
    page.seconds(0.2);
  }
  page.until(() => !page.$('#table').hidden, 9);
  page.seconds(3);
  assert.equal(page.$('#table').hidden, false, 'it stays, although the next one has begun');
  assert.equal(page.$('#table').children.length, 8);
  assert.deepEqual(said.filter((l) => /^\d/.test(l)), ['0.0, 8th', '0.0, 8th', '8th of eight']);
  page.seconds(6);
  travel('mains'); // and out of the middle of a run
  page.seconds(2);
  assert.ok(play.event.now === null && play.event.last.marks[0] !== null);
  page.press('Escape');
  menu('quit');
  assert.equal(page.$('#table').hidden, true);
  page.click('#ski');
  page.every = null;
});

test('a controller shakes once for a landing, and lets go of everything when it is pulled out', () => {
  const pad = makePadOf();
  page.pads = [pad];
  play.place('starters');
  page.seconds(0.5);
  page.until(() => s.mode === 1 && s.airTime > 0.5, 20);
  page.shaken.length = 0;
  page.until(() => s.mode !== 1, 5);
  page.seconds(0.2);
  const hard = Math.max(...page.shaken.map((e) => e.hard));
  assert.ok(hard > 0.3 && hard <= 1, `${hard}`);
  pad.press(6);
  pad.press(7);
  page.seconds(0.2);
  assert.equal(play.pad.lt, 1);
  page.pads = [null];
  page.frame();
  assert.deepEqual([play.pad.lt, play.pad.rt], [0, 0]);
  page.seconds(1);
  pad.press(6, false);
  pad.press(7, false);
  page.pads = [pad];
  page.seconds(0.2);
  assert.equal(page.screen, 'play');
  page.pads = [];
});

test('anything at any moment, for two minutes: nothing hangs, nothing stays, nothing contradicts itself', () => {
  const random = makeRandom(4);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const keys = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'KeyQ', 'KeyE', 'KeyZ', 'KeyX', 'ShiftLeft', 'ArrowUp', 'ArrowDown'];
  const places = ['pour', 'starters', 'flambe', 'bakeoff', 'seven', 'stairs', 'cutlery', 'crust'];
  const acts = [
    () => page.press(pick(keys), random()), () => page.press(pick(keys), random()), () => page.seconds(random() * 3),
    () => { if (s.mode !== DOWN && s.going <= 0) cork(4); page.seconds(random() * 2); },
    () => page.press(pick(['Digit2', 'Digit1', 'KeyB', 'KeyN', 'KeyF'])),
    () => travel(pick(places)),
    () => { page.press(pick(['Escape', 'KeyM'])); menu('go'); },
    () => { page.press('Escape'); menu('quit'); page.click('#ski'); },
    () => { page.press('KeyM'); menu('above'); page.frame(); if (random() < 0.5) page.above.pick(pick(places)); else { page.press('Escape'); menu('go'); } },
    () => { const box = page.$(`#back [name="${pick(['points', 'hints', 'steady', 'poles', 'sound'])}"]`); for (const on of [!box.checked, box.checked]) { box.checked = on; box.tell('change'); page.frame(); } },
  ];
  const since = {};
  let did = '';
  const never = (what, is, seconds, dt) => {
    since[what] = is ? (since[what] ?? 0) + dt : 0;
    assert.ok(since[what] <= seconds, `${what}, after ${did}`);
  };
  page.every = (dt) => {
    if (page.screen !== 'play') return;
    const { combo } = score;
    if (combo.on) assert.equal(page.run, nice(combo.sum));
    never('an old number', !combo.on && page.run !== '', 4, dt);
    never('a wrong total', page.$('#points .total').textContent !== (score.total ? nice(score.total) : ''), 3, dt);
    never('music in flow, and you are not', music.state.flow !== (score.flow.on && !score.flow.waits), 4, dt);
    never('silence', music.state.lip === 2, 1.5, dt);
    never('a veil', s.veil > 0.02, 3, dt);
    never('a slow mountain', flow.speed < 0.3, 3, dt);
    assert.equal('dive' in document.body.dataset, flow.away);
    assert.ok(!(flow.away && s.veil > 0), 'two things over the picture');
    assert.ok(Number.isFinite(s.p.x + s.v.y + combo.sum + combo.left + score.total + s.quick + flow.level + page.stage.camera.fov));
    assert.ok(s.quick >= 1 && s.quick <= 1.21 && combo.left <= 1);
  };
  const end = page.clock + 120000;
  while (page.clock < end) {
    const act = pick(acts);
    did = String(act).slice(6, 70);
    act();
    assert.equal(page.screen, 'play', did);
  }
  page.every = null;
  assert.deepEqual(page.warned, []);
});
