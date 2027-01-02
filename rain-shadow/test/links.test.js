// What counts between two jumps (links.js), heard from a real skier on a flat yard and on steel: everything you do on
// purpose is told once, nothing that happens by itself is, and the same again soon helps nobody.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from './knolls.js';
import { ride } from './yard.js';
import { makeScore } from '../src/sim/score.js';

/** Everything that scored, and what the combination was worth. */
function scored({ at = [1525, 3800], speed = 15, seconds = 4, help = 'cruise', hands }) {
  const said = [];
  let score = null;
  const r = ride({
    at, speed, seconds, help,
    hands(pad, s, t) {
      if (!score) {
        score = makeScore(s);
        const { on } = s;
        s.on = (type, a, b, c) => {
          on(type, a, b, c);
          score.tell(type, a, b, c);
        };
        score.on = (type, item) => said.push(type === 'scored' ? { name: item.name, kind: item.kind, points: item.base } : { name: type, kind: 'told', points: Math.round(item?.points ?? 0) });
      }
      score.step();
      hands?.(pad, s, t);
    },
  });
  return { score, said, s: r.s, names: said.filter((i) => i.kind !== 'told').map((i) => i.name) };
}
const bumper = (pad, t, from, to, key = 'lb') => { if (t > from && t < to) pad[key] = 1; };

test('nothing is paid for holding one key: go, crouch, a carve, a plow', () => {
  for (const keys of [{}, { ly: 1 }, { lt: 0.9, rt: 0.9 }, { lx: 0.6 }, { lx: -1 }, { ly: -1 }]) {
    assert.deepEqual(scored({ speed: 20, hands: (pad) => Object.assign(pad, keys) }).names, [], JSON.stringify(keys));
  }
});

test('every link is heard, by its name, and once', () => {
  const both = (pad, t, y) => { if (t > 0.3 && t < 2) pad.ly = pad.ry = y; };
  const cases = [
    ['Tail press', (p, s, t) => both(p, t, -1)],
    ['Nose press', (p, s, t) => both(p, t, 1)],
    ['Nose press, Nose butter 180, Riding switch', (p, s, t) => { both(p, t, 1); bumper(p, t, 0.8, 1.12); }],
    ['Tail press, Tail butter left 360', (p, s, t) => { both(p, t, -1); bumper(p, t, 0.8, 1.6); }],
    ['Slash', (p, s, t) => { if (t > 0.3 && t < 0.7) Object.assign(p, { lx: 0.71, ly: -0.71 }); }],
    ['Half turn, Riding switch', (p, s, t) => bumper(p, t, 0.3, 0.6)],
    ['360 on the snow', (p, s, t) => { bumper(p, t, 0.3, 0.6); bumper(p, t, 0.75, 0.85); }],
    ['540 on the snow, Riding switch', (p, s, t) => { bumper(p, t, 0.3, 0.6); bumper(p, t, 0.75, 0.85); bumper(p, t, 1.1, 1.2); }],
    ['Hand drag', (p, s, t) => { if (t > 0.3 && t < 1) Object.assign(p, { lx: -0.7, lt: 1 }); }],
    ['Layback', (p, s, t) => { if (t > 0.3 && t < 1.2) Object.assign(p, { ly: -1, lt: 1, rt: 1 }); }],
    ['Hand drag, Hand spin', (p, s, t) => { if (t > 0.3 && t < 1.6) Object.assign(p, { lx: -0.7, lt: 1 }); bumper(p, t, 0.8, 1.1); }],
    ['Hand drag, Hand plant', (p, s, t) => { if (t > 0.3 && t < 1.2) Object.assign(p, { lx: 0.7, rt: 1 }); if (t > 0.9 && t < 1) p.push = 1; }],
    ['Hop', (p, s, t) => { if (t > 0.3 && t < 0.7) p.lt = p.rt = 0.9; }],
    ['Right 180, Riding switch', (p, s, t) => { if (t > 0.3 && t < 0.8) p.lt = p.rt = 0.9; bumper(p, t, 0.4, 0.8, 'rb'); }],
  ];
  for (const [want, hands] of cases) {
    const { names, s } = scored({ hands });
    assert.equal(s.mode, 0, `${want}: fell, ${s.why}`);
    const got = names.join(', ');
    assert.ok(got === want || got.startsWith(`${want}, Riding switch`), `wanted "${want}" and got "${got}"`);
  }
});

test('the same again is soon worth nothing and keeps nothing alive', () => {
  for (const hands of [(p, s, t) => bumper(p, t % 1, 0, 0.3), (p, s, t) => { if (t % 1.2 < 0.5) p.lt = p.rt = 0.9; }, (p, s, t) => { if (t % 1 < 0.6) p.ly = p.ry = -1; }]) {
    const { score, said } = scored({ hands, seconds: 20, speed: 27 });
    score.bank();
    assert.ok(said.some((i) => i.name === 'bank'), 'it ended');
    assert.ok(score.best < 1500, `${score.best} points`);
  }
});

test('slash until you stand in your own cloud, and it is yours, with a tenth on top', () => {
  const { score, said } = scored({ seconds: 8, hands: (p, s, t) => { bumper(p, t, 0.3, 0.6); if (t > 2) Object.assign(p, { lx: 0.71, ly: -0.71 }); } });
  const last = said.findIndex((i) => i.name === 'Last slash');
  assert.ok(last > 0);
  assert.equal(said[last + 1].name, 'bank');
  assert.equal(score.total, said[last + 1].points);
  assert.equal(score.combo.on, false);
});

test('steel is as many things as you do on it', () => {
  const rail = { at: K.spot(0, -16, 12), speed: 8, seconds: 4 };
  assert.deepEqual(scored(rail).names, ['Slide']);
  const round = scored({ ...rail, hands: (p, s) => { if (s.mode === 3 && s.slide.time > 0.1) p.lb = 1; } });
  assert.deepEqual(round.names.slice(0, 3), ['Back swap', 'Front swap', 'Slide']);
  assert.match(round.names[3], /^(270|360|450) off$/);
  let popped = false;
  const back = scored({
    at: K.spot(0, -16, -12), speed: 10, seconds: 6,
    hands(p, s) {
      const o = s.slide;
      if (s.mode === 3 && !popped) {
        if (o.at >= 11) popped = true;
        else if (o.at > 6) Object.assign(p, { lt: 0.95, rt: 0.95, lb: 1, ly: o.at > 9 ? -0.6 : 0, ry: o.at > 9 ? -0.6 : 0 });
      } else if (s.mode === 1 && o.line && o.offAt > s.time - 1.2 && s.landIn > 0.3 && s.airTime > 0.05) p.lt = p.rt = 1;
      else if (s.mode === 3 && popped && (o.rail.length - o.at) / o.speed < 0.6) p.rb = 1;
    },
  });
  assert.match(back.names.join(', '), /^Slide, Left cork (540|720).* back on, Slide, /);
  assert.match(back.names[3], / off$/);
});
