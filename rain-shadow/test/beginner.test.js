// People who have never played: what they press, and what must not happen to them. Everything here went
// wrong once. The keys go through the game's own keyboard, on Cruise, like for everybody without a controller.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkWords, dice, GROUND, HELPS, hit, HZ, over, ride, rolling, round, runIn, startAt, under,
} from './coach.js';
import { makeKeys } from '../src/input/keys.js';
import { makePad } from '../src/sim/hands.js';
import { Skier } from '../src/sim/skier.js';
import { POUR, SHIFT } from '../src/sim/world.js';

/** Two minutes at a keyboard. `press(set, s, left, now, memo)` holds keys; `left` is seconds to the lip. */
function keyboard(place, press, minutes = 2, knowsKey2 = true) {
  const s = new Skier();
  s.help = 'cruise';
  const on = {};
  const keys = makeKeys({ addEventListener: (type, f) => (on[type] = f) });
  keys.playing = true;
  const held = new Set();
  const set = (code, down) => {
    if (down === held.has(code)) return;
    if (down) held.add(code);
    else held.delete(code);
    on[down ? 'keydown' : 'keyup']({ code, preventDefault() {}, repeat: false, timeStamp: performance.now() });
  };
  const airs = [];
  const falls = [];
  s.on = (type) => {
    if (type === 'land' && s.last.air > 0.8) airs.push(s.last.air);
    if (type === 'fall') falls.push(s.why);
  };
  s.goTo(place, true);
  const lip = place === 'pour' ? POUR.lipX : SHIFT.brinkX;
  const pad = makePad();
  const memo = {};
  for (let i = 0; i < minutes * 60 * HZ; i++) {
    if (i % 4 === 0) {
      for (const k in pad) pad[k] = 0;
      press(set, s, (s.base.x - lip) / Math.max(1, -s.v.x), i / HZ, memo);
      if (knowsKey2) {
        set('Digit2', s.mode === GROUND && s.landedAt > s.cameAt && s.time - s.landedAt > 1);
        set('ShiftLeft', s.speed < 2 && (i / HZ) % 1 < 0.1);
      }
      keys.read(pad, 4 / HZ);
      pad.lag = 0.03; // what a screen and a keyboard take
    }
    s.step(pad);
  }
  airs.sort((a, b) => a - b);
  return { airs, falls, usual: airs[airs.length >> 1] ?? 0 };
}

const luck = dice(7);

/** Holds Space for the last second and lets go about at the edge. */
const pops = (set, s, left, memo) => {
  if (s.mode !== GROUND || left <= 0) return set('Space', false);
  if (left > 1.1) memo.off = luck.bell(0, 0.07);
  return set('Space', left < 1.1 && left > (memo.off ?? 0) + 0.03);
};

describe('Beginners', () => {
  for (const place of ['pour', 'shift']) {
    test(`p.74 W held down all the way means "go". It never throws you on your face: ${place}`, (t) => {
      const { airs, falls, usual } = keyboard(place, (set, s, left, now, memo) => {
        set('KeyW', true);
        pops(set, s, left, memo);
      });
      t.diagnostic(`${airs.length} jumps, ${falls.length} falls, ${round(usual)} s of air`);
      over(airs.length, 10, 'jumps in two minutes');
      assert.deepEqual(falls, []);
    });
  }

  test('p.29 somebody who never lets go of W, and has not found key 2, still gets jump after jump', (t) => {
    for (const place of ['pour', 'shift']) {
      const { airs, falls } = keyboard(place, (set) => set('KeyW', true), 2, false);
      t.diagnostic(`${place}: ${airs.length} jumps in two minutes`);
      over(airs.length, place === 'pour' ? 2 : 5, `jumps, ${place}`); // Pour's run goes on down the whole park now
      assert.deepEqual(falls, [], place);
    }
  });

  test('p.67 Space tapped at the edge like any jump key is a small pop, holding and letting go is a big one', (t) => {
    const none = keyboard('pour', () => {});
    const tap = keyboard('pour', (set, s, left, now, memo) => {
      if (left > 1) Object.assign(memo, { at: luck.bell(0, 0.075), long: 0.08 + 0.08 * luck.flat() });
      set('Space', left < memo.at && left > memo.at - memo.long);
    });
    const full = keyboard('pour', (set, s, left, now, memo) => pops(set, s, left, memo));
    t.diagnostic(`nothing ${round(none.usual)} s, tapped ${round(tap.usual)} s, held and let go ${round(full.usual)} s`);
    over(tap.usual, none.usual + 0.15, 'a tap, s');
    over(full.usual, tap.usual + 0.08, 'a real pop, s');
    assert.deepEqual([...none.falls, ...tap.falls, ...full.falls], []);
  });

  test('p.53 and p.68 let go of the wind-up before the lip and it becomes a safe straight air', () => {
    for (const help of HELPS) {
      for (const early of [0.12, 0.14, 0.16, 0.3]) {
        const r = hit({ close: true, help, wind: 1, windLetGo: -early });
        assert.ok(!r.fell, `${help}, let go ${early} s before the lip: ${r.why}`);
        assert.match(r.name, /straight air/i, `${help}, let go ${early} s before the lip`);
      }
    }
  });

  test('p.44 "past 1.2 seconds your edges start to slip": a longer wind-up spins less, not more', (t) => {
    const spun = (wind) => Math.abs(hit({ help: 'feet', wind }).spun);
    const [best, long] = [Math.max(spun(0.8), spun(1.1)), spun(2)];
    t.diagnostic(`${round(best, 0)} degrees after about a second, ${round(long, 0)} after two`);
    under(long, best * 0.85, 'degrees of spin after winding up for two seconds');
  });

  test('p.44 a flip to the side takes both sticks. One stick pushed hard is steering, however late', () => {
    for (const help of ['cruise', 'session']) {
      for (const side of [-1, 1]) {
        for (const long of [0.35, 0.5]) {
          const from = rolling('pour', 1.6);
          const { lip, crouchAt } = runIn('pour', from, { help });
          const r = ride({
            help,
            seconds: lip + 6,
            setup: (s) => startAt(s, from),
            player: (pad, t) => {
              if (t > crouchAt && t < lip) pad.lt = pad.rt = 1;
              if (t > lip - long && t < lip + 0.05) pad.lx = side;
            },
            until: (s, t, told) => told.some((e) => e.type === 'fall' || (e.type === 'land' && e.b)),
          });
          const [land] = r.heard('land').filter((e) => e.b);
          assert.ok(land, `${help}, left stick hard over for the last ${long} s: ${r.s.why}`);
          assert.match(land.c, /straight air/i);
        }
      }
    }
  });

  test('p.29 "never more than two button presses from your next try", even from a marker below the jump', () => {
    for (const help of HELPS) {
      for (const x of [POUR.lipX - 40, POUR.lipX - 90, -480]) {
        const r = ride({
          help,
          seconds: 12,
          setup: (s) => startAt(s, { x, speed: 0 }),
          player: (pad, t) => (pad.back = (t > 1 && t < 1.1) || (t > 3 && t < 3.1) ? 1 : 0),
          until: (s) => s.base.x > POUR.lipX && s.going === 0,
        });
        over(r.s.base.x, POUR.lipX, `${help}, marker at ${x}: back above the jump, x`);
      }
    }
  });

  test('p.29 a marker above the jump is yours: no number of crashes and trips takes it away', () => {
    for (const help of HELPS) {
      const r = ride({
        help,
        seconds: 60,
        setup: (s) => startAt(s, { x: POUR.lipX + 70, speed: 9 }),
        player: (pad, t, s) => {
          pad.back = t % 4 > 3.8 && t % 4 < 3.9 ? 1 : 0;
          pad.bail = t % 8 > 2 && t % 8 < 2.1 ? 1 : 0;
          pad.lx = s.mode === GROUND ? 0.3 * Math.sin(t * 5) : 0;
        },
      });
      over(r.heard('arrive').length, 10, `${help}: trips`);
      assert.equal(Math.round(r.s.marker.x), Math.round(POUR.lipX + 70), `${help}: the marker is where you put it`);
    }
  });

  test('p.29 on Cruise a marker in a silly place gives you back to the jump after three tries', () => {
    const r = ride({
      help: 'cruise',
      seconds: 30,
      setup: (s) => startAt(s, { x: -480, speed: 0 }), // the flat at the very end of the run
      player: (pad, t) => (pad.back = t % 2.5 > 2 && t % 2.5 < 2.1 ? 1 : 0),
      until: (s) => s.base.x > POUR.lipX && s.going === 0,
    });
    over(r.s.base.x, POUR.lipX, 'back above the jump, x');
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
