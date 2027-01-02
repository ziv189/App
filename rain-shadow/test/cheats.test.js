// Nobody gets rich by being boring (p.57): the cheapest things one can think of, each done for a whole run down an empty
// hill or over the same jump again and again, and none of them may come anywhere near what one good run is worth (20,000 and more).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HILL } from './meadow.js';
import { ride } from './yard.js';
import { makeScore } from '../src/sim/score.js';

/** What `hands` are worth, for so many seconds. */
function worth({ seconds = 40, hands, ...o }) {
  let score = null;
  const r = ride({
    at: HILL, speed: 14, help: 'cruise', seconds, ...o,
    hands(pad, s, t) {
      if (!score) {
        score = makeScore(s);
        const { on } = s;
        s.on = (type, a, b, c) => {
          on(type, a, b, c);
          score.tell(type, a, b, c);
        };
      }
      score.step();
      hands(pad, s, t);
    },
  });
  score.bank();
  return { points: score.total, best: score.best, flow: score.flow.on, times: score.combo.times, falls: r.heard('fall').length, seconds: r.seconds };
}
const both = (p, y) => { p.ly = p.ry = y; };
const bumper = (p, t, from, to, key = 'lb') => { if (t > from && t < to) p[key] = 1; };

/** What anybody could do without looking at the screen. */
const CHEAP = {
  'tiny hops': (p, s, t) => { if (t % 0.9 < 0.35) p.lt = p.rt = 0.9; },
  'tiny hops with half a turn in them': (p, s, t) => { if (t % 1.2 < 0.5) p.lt = p.rt = 0.9; bumper(p, t % 1.2, 0.1, 0.5); },
  'up on the tails forever': (p) => both(p, -1),
  'up on the tails again and again': (p, s, t) => { if (t % 1 < 0.6) both(p, -1); },
  'a whole turn off the tips again and again': (p, s, t) => { const u = t % 3; if (u < 1.4) both(p, 1); bumper(p, u, 0.3, 1.1); },
  'round and round on the snow': (p, s, t) => { if (t % 0.3 < 0.15) p.lb = 1; },
  'backward forever': (p, s, t) => bumper(p, t, 0.2, 0.5),
  'a hand on the snow forever': (p, s, t) => { const u = t % 2; if (u < 1.9) Object.assign(p, t % 4 < 2 ? { lx: -0.6, lt: 1 } : { lx: 0.6, rt: 1 }); },
  'over one hand again and again': (p, s, t) => { const side = t % 4 < 2 ? -1 : 1; const u = t % 2; if (u < 1.2) Object.assign(p, { lx: 0.7 * side, [side < 0 ? 'lt' : 'rt']: 1 }); if (u > 1 && u < 1.1) p.push = 1; },
  'slash after slash': (p, s, t) => { if (t % 2 < 0.4) Object.assign(p, { lx: t % 4 < 2 ? 0.71 : -0.71, ly: -0.71 }); },
};

test('the same cheap thing all the way down an empty hill never gets near flow', (t) => {
  for (const name in CHEAP) {
    const r = worth({ hands: CHEAP[name] });
    t.diagnostic(`${name}: ${r.points} points in ${r.seconds.toFixed(0)} s, the best combination ${r.best}`);
    assert.ok(r.points < 5500, `${name}: ${r.points} points`);
    assert.ok(!r.flow, `${name}: that is no flow`);
  }
});

test('all the cheap things in turn are no way into flow either', (t) => {
  const list = Object.values(CHEAP);
  const r = worth({ hands: (p, s, now) => list[Math.floor(now / 2.5) % list.length](p, s, now % 2.5) });
  t.diagnostic(`${r.points} points`);
  assert.ok(r.points < 20000, `${r.points} points`);
});

test('whoever is on a level of flow does not stay there with cheap things', (t) => {
  const list = Object.values(CHEAP);
  const all = { ...CHEAP, 'all of them in turn': (p, s, now) => list[Math.floor(now / 2.5) % list.length](p, s, now % 2.5) };
  for (const level of [1, 4]) {
    const took = {};
    for (const name in all) {
      let score = null;
      let ended = 0;
      ride({
        at: HILL, speed: 14, help: 'cruise', seconds: 70,
        hands(pad, s, now) {
          if (!score) {
            score = makeScore(s);
            const { on } = s;
            s.on = (type, a, b, c) => {
              on(type, a, b, c);
              if (type !== 'fall') score.tell(type, a, b, c);
            };
            for (let i = 0; score.flow.level < level; i++) { // double corks, without skiing them
              Object.assign(s.last, { air: 2, degrees: 1080, popError: 0 });
              Object.assign(s.flight, { dipsSeen: 2, turns: 360, fromRail: false });
              score.tell('land', 1, 'stomped', `Cork number ${i}`);
            }
          }
          score.step();
          if (!score.flow.on && ended === 0) ended = now;
          all[name](pad, s, now);
        },
        until: () => ended > 0,
      });
      took[name] = ended;
      assert.ok(ended > 0 && ended < 60, `level ${level}, ${name}: still on it after ${ended || 70} s`);
    }
    t.diagnostic(`level ${level} is over after ${Object.entries(took).map(([name, s]) => `${s.toFixed(0)} s, ${name}`).join('; ')}`);
  }
});

test('round and round on the spot is nothing', () => {
  assert.equal(worth({ speed: 0, seconds: 20, at: undefined, hands: (p, s, t) => { if (t < 0.5) p.push = 1; if (t % 0.9 < 0.4) p.lb = 1; } }).points, 0);
});

test('the same jump again and again from the marker soon pays a tenth', (t) => {
  // The same turn every time, straight back up, for three minutes.
  let laps = 0;
  const points = [];
  let score = null;
  ride({
    place: 'starters', help: 'cruise', seconds: 150,
    hands(pad, s) {
      if (!score) {
        score = makeScore(s);
        const { on } = s;
        s.on = (type, a, b, c) => {
          on(type, a, b, c);
          score.tell(type, a, b, c);
        };
        score.on = (type, item) => { if (type === 'scored' && item.kind === 'air') points.push(item.base); };
        s.laps = 0;
      }
      score.step();
      if (s.going > 0) return;
      if (s.mode === 0 && s.lipIn < 0.7 && s.lipIn > 0.02) Object.assign(pad, { lt: 0.95, rt: 0.95, lb: s.lipIn < 0.4 ? 1 : 0 });
      if (s.mode === 1 && s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      if (s.mode === 0 && s.last.air > 0.6 && s.time - s.landedAt > 0.3 && s.time - s.landedAt < 0.5) {
        pad.back = 1;
        laps++;
      }
    },
  });
  t.diagnostic(`${points.length} times: ${points.join(' ')}`);
  assert.ok(points.length > 20);
  assert.ok(points.at(-1) <= points[0] * 0.12, `${points[0]} and in the end ${points.at(-1)}`);
});

test('whoever goes back in the air gives up what he had', () => {
  const r = worth({
    place: 'mains', at: undefined, seconds: 12,
    hands(pad, s) {
      if (s.mode === 0 && s.lipIn < 0.7 && s.lipIn > 0.02) pad.lt = pad.rt = 0.95;
      if (s.mode === 1 && s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      s.hops = (s.hops ?? 0) + (s.mode === 1 && s.was !== 1 ? 1 : 0);
      s.was = s.mode;
      if (s.hops === 2 && s.airTime > 0.3) pad.back = 1;
    },
  });
  assert.ok(r.best === 0 || r.points < 400, `${r.points} points`);
});
