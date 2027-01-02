// The marker, and skis on snow and on sand.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AIR, checkWords, crooked, DEG, DOWN, G, GROUND, HELPS, HZ, KMH, len, near, over, PLACES, ride, rolling, round,
  runIn, runs, startAt, starts, turned, under,
} from './coach.js';
import { SURFACES } from '../src/sim/numbers.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { gx } from '../src/sim/land/map.js';
import { POUR, SHIFT } from '../src/sim/world.js';
import { meadow } from './meadow.js';

describe('The marker', () => {
  const press = (pad, key, t, at, long = 0.08) => {
    if (t >= at && t < at + long) pad[key] = 1;
  };
  const LIMIT_BACK = 1.5 + 1.5 / HZ;
  const FLAT = { x: -462 }; // level snow at the end of Pour

  test('p.29 tap: back on the same spot in 1.5 seconds, standing', () => {
    const spot = [];
    const r = ride({
      seconds: 9,
      setup: (s) => startAt(s, { x: -60, speed: 6 }),
      player: (pad, t) => {
        press(pad, 'drop', t, 1);
        press(pad, 'back', t, 4);
      },
      watch: (s, t) => {
        if (t > 0.99 && t < 1.1) spot.push(s.base.x);
      },
      until: (s, t, told) => told.some((e) => e.type === 'clear'),
    });
    const [mark] = r.heard('marker');
    const [back] = r.heard('clear');
    assert.ok(mark && back, 'a marker was dropped and reached');
    under(back.t - 4, LIMIT_BACK, 'seconds from the button to the marker');
    under(r.s.base.x, Math.max(...spot) + 0.3, 'x of the marker');
    over(r.s.base.x, Math.min(...spot) - 0.3, 'x of the marker');
    under(r.s.speed, 0.8, 'a tapped marker leaves you standing, m/s');
  });

  test('p.29 hold: a rolling marker keeps your speed and your direction', (t) => {
    const kept = [];
    const r = ride({
      seconds: 9,
      setup: (s) => startAt(s, { x: -40, speed: 9 }),
      player: (pad, now) => {
        pad.lx = now > 0.2 && now < 0.7 ? 0.5 : 0; // a bit across the slope, so the direction means something
        press(pad, 'drop', now, 1.2, 0.6);
        press(pad, 'back', now, 4);
      },
      watch: (s, now) => {
        if (now > 1.19 && now < 1.85) kept.push({ ...s.v });
      },
      until: (s, now, told) => told.some((e) => e.type === 'clear'),
    });
    const back = r.heard('clear')[0];
    assert.ok(back, 'never came back');
    under(back.t - 4, LIMIT_BACK, 'seconds from the button to skiing again');
    const speeds = kept.map(len);
    const ways = kept.map((v) => Math.atan2(v.z, -v.x) * DEG);
    const v = r.s.v;
    const kmh = [speeds[0], speeds.at(-1), len(v)].map((one) => round(one * KMH, 1));
    t.diagnostic(`left at ${kmh[0]} to ${kmh[1]} km/h, came back at ${kmh[2]}`);
    over(len(v), Math.min(...speeds) * 0.98, 'speed kept, m/s');
    under(len(v), Math.max(...speeds) * 1.02, 'speed kept, m/s');
    const way = Math.atan2(v.z, -v.x) * DEG;
    over(way, Math.min(...ways) - 1.5, 'direction kept, degrees');
    under(way, Math.max(...ways) + 1.5, 'direction kept, degrees');
  });

  test('p.29 and p.68 back in 1.5 seconds from anywhere: gliding, mid-air, crashing, on the way, twice in a row', () => {
    for (const place of PLACES) {
      const { lip, crouchAt } = runIn(place);
      const moments = {
        standing: 0.05,
        gliding: lip - 1,
        'just off the lip': lip + 0.05,
        'mid-air': lip + 0.45,
        'just landed': lip + 2.5,
        'riding out': lip + 4,
      };
      for (const [name, at] of Object.entries(moments)) {
        for (const crash of [false, true]) {
          const r = ride({
            place,
            seconds: at + 6,
            player: (pad, t) => {
              if (t > 0.2 && t < 0.3 && at > 0.3) pad.push = 1;
              if (t > crouchAt && t < lip) pad.lt = pad.rt = 1;
              if (crash && t > lip - 0.4 && t < lip) pad.lb = 1; // half a spin: comes down sideways
              press(pad, 'back', t, at);
              press(pad, 'back', t, at + 0.7); // again on the way
              press(pad, 'back', t, at + 2); // and again just after arriving
            },
          });
          const label = `${place}, ${name}${crash ? ', after a crooked spin' : ''}`;
          const back = r.heard('clear');
          assert.ok(back.length >= 2, `${label}: pressed twice, came back ${back.length} times`);
          under(back[0].t - at, LIMIT_BACK, `${label}: seconds to the marker`);
          under(back.at(-1).t - (at + 2), LIMIT_BACK, `${label}: seconds to the marker the second time`);
          assert.equal(r.s.mode, GROUND, `${label}: not on your feet afterwards`);
          near(r.s.base.x, r.s.marker.x, 1, `${label}: x`);
        }
      }
    }
  });

  test('p.29 leaning on the button does not trap you in a loop', () => {
    const r = ride({ seconds: 12, player: (pad, t) => (pad.back = t > 0.5 && t < 10 ? 1 : 0) });
    under(r.heard('arrive').length, 1, 'arrivals while the button stays down');
    const mash = ride({ seconds: 6, player: (pad, t) => (pad.back = t > 0.5 && t < 5 && t % 0.12 < 0.05 ? 1 : 0) });
    const first = mash.heard('clear')[0]?.t ?? Infinity;
    under(first - 0.5, LIMIT_BACK + 0.01, 'seconds to the marker while hammering the button');
  });

  test('p.30 fast travel: from anywhere except mid-air, in under three seconds, and rolling if you hold push', () => {
    for (const hold of [false, true]) {
      let asked = false;
      const r = ride({
        seconds: 6,
        setup: (s) => startAt(s, { ...FLAT, speed: 8 }),
        player: (pad, t, s) => {
          if (t > 0.1 && t < 0.4) pad.lt = pad.rt = 1; // a hop, and the map opens in the middle of it
          if (s.mode === AIR && !asked) {
            asked = true;
            s.travel('shift');
          }
          if (hold) pad.push = 1;
        },
        until: (s, t, told) => told.some((e) => e.type === 'clear'),
      });
      const [down, back, there] = ['land', 'back', 'arrive'].map((type) => r.heard(type)[0]);
      assert.ok(asked && down && back && there, 'hopped, landed and travelled');
      over(back.t, down.t - 1 / HZ, 'it lets you land first, s');
      under(there.t - back.t, 3, 'seconds on the way');
      assert.equal(r.s.sand, true, 'on the sand side');
      if (hold) over(r.s.speed, 3, 'arrives rolling, m/s');
      else under(r.s.speed, 0.5, 'arrives standing, m/s');
    }
  });

  test('a marker dropped in a silly place never traps you', () => {
    // Mid-air, mid-crash and on the way back. Afterwards one tap of the button has to give you a skier you can use.
    for (const place of PLACES) {
      const { lip, crouchAt } = runIn(place);
      for (const at of [lip + 0.2, lip + 0.6, lip + 1.5, lip + 2.6]) {
        for (const long of [0.08, 0.6]) {
          for (const crash of [false, true]) {
            const r = ride({
              place,
              seconds: at + 9,
              player: (pad, t) => {
                if (t > 0.2 && t < 0.3) pad.push = 1;
                if (t > crouchAt && t < lip) pad.lt = pad.rt = 1;
                if (crash && t > lip - 0.4 && t < lip) pad.lb = 1;
                press(pad, 'drop', t, at, long);
                press(pad, 'back', t, at + 1.5);
                if (t > at + 5 && t % 0.7 < 0.1) pad.push = 1;
              },
            });
            const how = `${long > 0.3 ? 'held' : 'tapped'}${crash ? ', crashing' : ''}`;
            const label = `${place}: marker dropped ${round(at - lip, 1)} s after the lip, ${how}`;
            assert.ok(r.heard('arrive').length > 0, `${label}: never came back`);
            const again = r.heard('fall').filter((e) => e.t > r.heard('arrive')[0].t);
            under(again.length, 1, `${label}: crashes after coming back (${r.s.why})`);
            assert.ok(r.s.mode !== DOWN, `${label}: ends up lying there`);
          }
        }
      }
    }
  });

  test('skiing off the end of the map takes you to your own marker, and leaves it where you put it', () => {
    for (const help of HELPS) {
      const far = gx(20); // across the Coldwater, past the end of the map
      const r = ride({
        help,
        seconds: 6,
        setup: (s) => {
          startAt(s, { x: POUR.lipX + 60, speed: 0 });
          s.marker.rolling = false;
          s.stand(far, 0, -1, 0);
        },
        player: () => {},
        until: (s) => s.going === 0 && s.base.x > far + 100,
      });
      near(r.s.base.x, POUR.lipX + 60, 2, `${help}: back at the marker, x`);
      near(r.s.marker.x, POUR.lipX + 60, 1, `${help}: the marker is still there, x`);
    }
  });

  test('p.36 "the one place where a jump is the same twice": twenty laps from a rolling marker', (t) => {
    const laps = [];
    let since = Infinity; // seconds since the picture was clear again
    let off = NaN;
    let down = NaN;
    const from = rolling('pour');
    const { lip } = runIn('pour', from);
    const r = ride({
      seconds: 260,
      setup: (s) => {
        startAt(s, from);
        since = 0;
      },
      player: (pad, now, s) => {
        if (Number.isNaN(off) && s.mode === GROUND && since > 0.3) pad.lt = pad.rt = since < lip ? 1 : 0;
        if (now > down + 0.5 && now < down + 0.55) pad.back = 1;
      },
      watch: (s, now, told) => {
        since += 1 / HZ;
        if (down > 0 && told.at(-1)?.type === 'clear') {
          since = 0;
          off = down = NaN;
          told.length = 0;
        }
        if (s.mode === AIR && Number.isNaN(off)) off = now;
        else if (s.mode !== AIR && off > 0 && Number.isNaN(down)) {
          down = now;
          laps.push({ rolled: since - (now - off), air: now - off, x: s.p.x, fell: s.mode === DOWN });
        }
      },
      until: () => laps.length >= 21,
    });
    assert.ok(laps.length >= 21 && laps.every((lap) => !lap.fell), `${laps.length} laps, ${r.s.why}`);
    laps.shift(); // the first one starts without the trip
    const spread = (key) => Math.max(...laps.map((l) => l[key])) - Math.min(...laps.map((l) => l[key]));
    t.diagnostic(`20 laps: ${round(laps[0].rolled, 2)} s of run-in, ${round(laps[0].air, 3)} s of air`);
    t.diagnostic(`they differ by ${round(spread('air'), 4)} s and ${round(spread('x'), 4)} m`);
    under(spread('air'), 1.1 / HZ, 'spread of the air time, seconds');
    under(spread('x'), 0.02, 'spread of the landing spot, meters');
  });
});

describe('On the ground', () => {
  const FLAT_SNOW = { ...meadow(20), speed: 0 }; // where nobody builds
  const RUNOUT = { x: -408, speed: 9 }; // 6 degrees, plain sailing
  const FLAT_SAND = { x: SHIFT.x - 69, speed: 0 };
  const shot = makeShot();

  /** Lets the skier glide with these controls and reads the shot after some seconds. */
  const glide = ({ place = 'pour', from, help = 'feet', keys = {}, seconds = 1.5, wait = 0.3 }) => {
    const seen = { edgeL: 0, edgeR: 0, dragL: 0, dragR: 0, plow: 0, spread: 0, weight: 0, lean: 0, at: {} };
    const r = ride({
      place,
      help,
      seconds: wait + seconds,
      setup: (s) => startAt(s, from),
      player: (pad, t) => {
        if (t >= wait - 1e-9) Object.assign(pad, typeof keys === 'function' ? keys(t - wait) : keys);
      },
      watch: (s, t) => {
        takeShot(shot, s);
        const way = Math.atan2(-s.v.z, -s.v.x) * DEG; // + is to the right of straight down the hill
        if (t <= wait) seen.way = way;
        for (const k of ['edgeL', 'edgeR', 'weight', 'lean']) if (Math.abs(shot[k]) > Math.abs(seen[k])) seen[k] = shot[k];
        for (const k of ['dragL', 'dragR', 'plow', 'spread']) seen[k] = Math.max(seen[k], shot[k]);
        if (t > wait) {
          for (const a of [3, 45]) if (Math.abs(way - seen.way) >= a) seen.at[a] ??= t - wait; // when they have turned this far
          for (const k of ['edgeL', 'edgeR', 'lean']) if (Math.abs(shot[k]) > 0.2) seen.at[k] ??= t - wait;
        }
        seen.turn = way - seen.way;
      },
    });
    return { ...seen, speed: len(r.s.v), r };
  };

  /** How flat ground slows you, as a friction and an air drag: a = friction x g + drag x speed squared. */
  const slowing = (place, at) => {
    const rows = [];
    for (const speed of [17, 14, 11, 8, 5, 3, 1.5]) {
      let first = null;
      let last = null;
      ride({ place, seconds: 0.7, setup: (s) => startAt(s, { ...at, speed }), watch: (s, t) => {
        if (t > 0.1 && !first) first = { t, v: len(s.v) };
        if (t < 0.6 && len(s.v) > 0.3) last = { t, v: len(s.v) };
      } });
      const v = (first.v + last.v) / 2;
      rows.push([v * v, (first.v - last.v) / (last.t - first.t)]);
    }
    const mean = (i) => rows.reduce((a, r) => a + r[i], 0) / rows.length;
    const [mx, my] = [mean(0), mean(1)];
    const drag = rows.reduce((a, [x2, y]) => a + (x2 - mx) * (y - my), 0) / rows.reduce((a, [x2]) => a + (x2 - mx) ** 2, 0);
    return { friction: (my - drag * mx) / G, drag };
  };
  const stopping = (friction, drag, v = 60 / KMH) => Math.log(1 + (drag * v * v) / (friction * G)) / (2 * drag);

  test('p.49 from 60 km/h on the flat: 175 m to stop on snow', (t) => {
    // The 175 m belong to the "about 3 degrees" row above them: snow with a friction of 0.05 (p.47).
    // The yard is groomed snow, 0.04 on p.47, so it runs further. Check that number, then the 175.
    const { friction, drag } = slowing('pour', FLAT_SNOW);
    const [salted, plain] = [stopping(friction, drag), stopping(0.05, drag)].map((meters) => round(meters, 0));
    t.diagnostic(`groomed snow: friction ${round(friction, 4)}, drag ${round(drag, 5)}, ${salted} m to stop`);
    t.diagnostic(`snow with a friction of 0.05: ${plain} m`);
    near(friction, SURFACES.groomed.friction, 0.004, 'friction of groomed snow (p.47)');
    near(stopping(0.05, drag), 175, 12, 'meters to stop on snow at 0.05');
  });

  test('p.49 from 60 km/h on the flat: 35 m to stop on sand', (t) => {
    let start = NaN;
    const r = ride({
      place: 'shift',
      seconds: 14,
      setup: (s) => {
        startAt(s, { ...FLAT_SAND, speed: 60 / KMH });
        start = s.base.x;
      },
      until: (s) => len(s.v) < 0.05,
    });
    const meters = start - r.s.base.x;
    t.diagnostic(`${round(meters, 1)} m`);
    near(meters, 35, 3, 'meters to stop on sand');
  });

  test('p.49 sand needs about 21 degrees to keep you sliding, snow about 3', (t) => {
    const sand = Math.atan(slowing('shift', FLAT_SAND).friction) * DEG;
    const snow = Math.atan(slowing('pour', FLAT_SNOW).friction) * DEG;
    t.diagnostic(`sand ${round(sand, 1)} degrees, groomed snow ${round(snow, 1)} degrees`);
    near(sand, 21, 1.5, 'slope that keeps you sliding on sand');
    near(snow, 3, 1.5, 'slope that keeps you sliding on snow');
    const gentle = ride({ place: 'shift', seconds: 6, setup: (s) => startAt(s, { x: SHIFT.x + 8, speed: 4, way: [1, 0] }) });
    under(len(gentle.s.v), 0.1, 'speed left after gliding down the gentle 13 degree side, m/s');
    const steep = ride({ place: 'shift', seconds: 1.2, setup: (s) => startAt(s, { x: SHIFT.x - 24, speed: 3 }) });
    over(len(steep.s.v), 4.5, 'speed after 1.2 s down the steep face from 3 m/s');
  });

  test('p.49 a turn on sand takes about twice as long as on snow: lean first, then wait', (t) => {
    // Like for like: level ground, and Pour's landing against the face of the dune, both about 34 degrees.
    // Each the best way it can be done, because full stick on a steep face is a slash and not a turn.
    const best = (place, from) => {
      const at = { 3: Infinity, 45: Infinity };
      for (const x of [0.55, 0.85, 1]) {
        const seen = glide({ place, from, help: 'session', keys: { lx: x, rx: x }, seconds: 2.8 }).at;
        for (const n of [3, 45]) at[n] = Math.min(at[n], seen[n] ?? Infinity);
      }
      return at;
    };
    const ratios = [];
    const spots = { level: [meadow(20), { x: SHIFT.x - 69 }], steep: [{ x: -362.5 }, { x: SHIFT.brinkX - 3 }] };
    for (const [where, speed] of [['level', 10], ['steep', 8], ['steep', 11]]) {
      const [a, b] = ['pour', 'shift'].map((place, i) => best(place, { ...spots[where][i], speed }));
      const times = b[45] / a[45];
      ratios.push(times);
      const took = `${round(a[45])} s on snow, ${round(b[45])} s on sand, ${round(times, 1)} times`;
      t.diagnostic(`${where}, ${speed} m/s: 45 degrees in ${took}`);
      t.diagnostic(`    it starts after ${round(a[3])} and ${round(b[3])} s`);
      over(b[3], a[3] * 1.5, `${where}: seconds before a sand turn starts, against 1.5 times snow`);
    }
    near(ratios.reduce((x, y) => x + y, 0) / ratios.length, 2, 0.6, 'time for a sand turn against a snow turn');
  });

  test('p.49 on snow you roll the ski onto its edge, on sand you keep it flat, lean and drift', (t) => {
    const snow = glide({ from: RUNOUT, help: 'session', keys: { lx: 1, rx: 1 } });
    const sand = glide({ place: 'shift', from: { x: SHIFT.x - 24, speed: 8 }, help: 'session', keys: { lx: 1, rx: 1 } });
    t.diagnostic(`edge ${round(snow.edgeR)} on snow, ${round(sand.edgeR)} on sand. Lean on sand ${round(sand.lean)} rad`);
    over(Math.abs(snow.edgeR), 0.7, 'edge on snow');
    under(Math.abs(sand.edgeR), Math.abs(snow.edgeR) * 0.6, 'edge on sand');
    over(Math.abs(sand.lean), 0.25, 'lean on sand, rad');
  });

  test('p.49 every turn on sand costs speed', () => {
    const from = { ...FLAT_SAND, speed: 14 };
    const straight = glide({ place: 'shift', from, help: 'session', seconds: 1.6 });
    const curve = glide({ place: 'shift', from, help: 'session', keys: { lx: 1, rx: 1 }, seconds: 1.6 });
    under(curve.speed, straight.speed - 0.7, 'speed after a turn against straight on, m/s');
  });

  test('p.43 Both Feet: every ski has its own stick', (t) => {
    const go = (lx, rx) => glide({ from: RUNOUT, help: 'feet', keys: { lx, rx } });
    const all = { none: go(0, 0), both: go(1, 1), left: go(1, 0), right: go(0, 1), plow: go(1, -1), apart: go(-1, 1) };
    const { none, both, left, right, plow, apart } = all;
    for (const [name, r] of Object.entries(all)) {
      const edges = `${round(r.edgeL, 1)}/${round(r.edgeR, 1)}`;
      t.diagnostic(`${name}: edges ${edges}, turned ${round(r.turn, 0)} degrees, ${round(r.speed, 1)} m/s`);
    }
    over(left.edgeL, 0.6, 'left stick rolls the left ski');
    under(Math.abs(left.edgeR), 0.15, 'and leaves the right ski flat');
    over(right.edgeR, 0.6, 'right stick rolls the right ski');
    under(Math.abs(right.edgeL), 0.15, 'and leaves the left ski flat');
    over(both.turn, left.turn + 3, 'two skis on edge turn harder than one, degrees');
    over(Math.min(left.turn, right.turn), 5, 'one ski on edge still turns you, degrees');
    over(plow.plow, 0.6, 'tips together is a snowplow');
    under(plow.speed, none.speed - 1, 'a snowplow brakes, m/s');
    under(Math.abs(plow.turn), 10, 'a snowplow goes straight, degrees');
    over(apart.spread, 0.6, 'edges apart and the feet drift apart');
    under(plow.speed, apart.speed, 'a plow brakes more than feet apart, m/s');
    assert.equal(plow.r.heard('fall').length, 0, 'a plow is not a crash');
  });

  test('p.46 in a hard turn the ski goes loose a moment before it slides, the outside one first', (t) => {
    const seen = [];
    ride({
      seconds: 1.2,
      setup: (s) => startAt(s, { x: -408, speed: 16 }),
      player: (pad, now) => (pad.lx = now > 0.2 ? 1 : 0), // to the right, so the left ski is outside
      watch: (s, now) => {
        takeShot(shot, s);
        seen.push({ t: now - 0.2, slide: Math.abs(shot.slipL), left: shot.looseL, right: shot.looseR });
      },
    });
    const first = (key, v) => seen.find((e) => e.t > 0 && e[key] > v)?.t ?? Infinity;
    const [left, right, slide] = [first('left', 0.25), first('right', 0.25), first('slide', 0.5)];
    t.diagnostic(`58 km/h, full stick: loose after ${round(left)} s, sliding after ${round(slide)} s`);
    assert.ok(slide < Infinity, 'at this speed the edge has to give at some point');
    over(slide - left, 0.05, 'seconds of warning');
    under(left, right, 'the outside ski warns first, seconds');
  });

  test('p.45 Cruise and Session: one stick steers both skis', () => {
    for (const help of ['cruise', 'session']) {
      const r = glide({ from: RUNOUT, help, keys: { lx: 0.8 } });
      over(r.edgeL, 0.5, `${help}: left ski`);
      near(r.edgeR, r.edgeL, 0.05, `${help}: right ski like the left`);
      over(r.turn, 8, `${help}: degrees turned to the right`);
    }
  });

  test('p.43 forward weights the tips, back weights the tails', () => {
    over(glide({ from: RUNOUT, keys: { ly: 0.8, ry: 0.8 } }).weight, 0.5, 'weight with the sticks forward');
    under(glide({ from: RUNOUT, keys: { ly: -0.8, ry: -0.8 } }).weight, -0.5, 'weight with the sticks back');
  });

  test('p.44 squeeze one trigger while leaning and that hand drags, the other does not', () => {
    for (const [side, other, key, x] of [['dragL', 'dragR', 'lt', -0.9], ['dragR', 'dragL', 'rt', 0.9]]) {
      const r = glide({ from: RUNOUT, help: 'session', keys: { lx: x, [key]: 1 } });
      over(r[side], 0.6, `${side} while leaning that way with ${key}`);
      under(r[other], 0.1, `${other} at the same time`);
      const upright = glide({ from: RUNOUT, help: 'session', keys: { [key]: 1 } });
      under(upright[side], 0.15, `${side} without a lean`);
    }
  });

  test('p.55 hand spin: drag a hand, wind up, let go, and the skis swing round. A hop before it changes nothing', () => {
    for (const hop of [false, true]) {
      for (const drag of [true, false]) { // and without the hand it is a half turn
        const start = hop ? 1.6 : 0;
        let least = 1; // how far down the dragging hand is while the skis go round
        const r = ride({
          help: 'session',
          seconds: start + 3,
          watch: (s) => {
            if (s.pivot !== 0) least = Math.min(least, s.dragL);
          },
          setup: (s) => startAt(s, { ...FLAT_SNOW, speed: 9 }),
          player: (pad, now) => {
            if (hop && now > 0.1 && now < 0.5) pad.lt = pad.rt = 1;
            const t = now - start;
            if (drag && t > 0.2 && t < 1.8) [pad.lx, pad.lt] = [-0.8, 1];
            if (t > 0.7 && t < 1.3) pad.lb = 1;
          },
        });
        const label = `${drag ? 'hand spin' : 'half turn'}${hop ? ' after a hop' : ''}`;
        assert.equal(r.heard('fall').length, 0, `${label}: ${r.s.why}`);
        assert.equal(r.heard('takeoff').length, hop ? 1 : 0, `${label}: hops`);
        assert.equal(r.heard('pivot').length, 1, `${label}: times the skis swung round`);
        assert.equal(r.s.switched, true, `${label}: facing uphill afterwards`);
        if (drag) over(least, 0.95, `${label}: the hand stays down`);
      }
    }
  });

  test('p.55 layback: both sticks back and both triggers, and both hands drag', () => {
    const r = glide({ from: RUNOUT, help: 'feet', keys: { ly: -1, ry: -1, lt: 1, rt: 1 } });
    over(r.dragL, 0.5, 'left hand');
    over(r.dragR, 0.5, 'right hand');
    assert.equal(r.r.heard('fall').length, 0, 'a layback is not a crash');
  });

  test('p.55 and p.12 pole vault: crouch, then tap Push as you pop, and both skis leave the snow', (t) => {
    const hop = (push) => {
      let air = 0;
      const r = ride({
        seconds: 3,
        setup: (s) => startAt(s, { ...FLAT_SNOW, speed: 6 }),
        player: (pad, now) => {
          if (now > 0.2 && now < 0.9) pad.lt = pad.rt = 1;
          if (push && now > 0.88 && now < 0.98) pad.push = 1;
        },
        watch: (s) => (air += s.mode === AIR ? 1 / HZ : 0),
      });
      assert.equal(r.heard('fall').length, 0);
      return air;
    };
    const [plain, vault] = [hop(false), hop(true)];
    t.diagnostic(`plain hop ${round(plain)} s, pole vault ${round(vault)} s`);
    over(vault - plain, 0.12, 'seconds more than a plain hop');
    over(vault, 0.6, 'seconds hanging on the pole (the strip on p.12 shows 0.9)');
  });

  test('p.74 thumb to ski in under 80 milliseconds', (t) => {
    const snow = glide({ from: RUNOUT, help: 'session', keys: { lx: 1 } });
    const sand = glide({ place: 'shift', from: { x: SHIFT.x - 24, speed: 8 }, help: 'session', keys: { lx: 1 } });
    const [edge, lean] = [snow.at.edgeL, sand.at.lean].map((seconds) => round(seconds * 1000, 0));
    t.diagnostic(`the edge moves after ${edge} ms on snow, the body leans after ${lean} ms on sand`);
    under(snow.at.edgeL, 0.08, 'seconds from the stick to the edge');
    under(sand.at.lean, 0.3, 'seconds from the stick to a clear lean on sand');
  });

  test('p.44 push: tap in rhythm. Hammering the button is not better', (t) => {
    const after = (gap) => ride({
      seconds: 3.6,
      setup: (s) => startAt(s, { x: -484, way: [1, 0] }),
      player: (pad, now) => (pad.push = now > 0.2 && now % gap < 0.05 ? 1 : 0),
    }).s.speed;
    const beat = Math.max(...[0.4, 0.5, 0.6, 0.7, 0.8].map(after));
    const hammer = Math.max(after(0.12), after(0.2));
    t.diagnostic(`after 3.6 s on the flat: the best beat ${round(beat, 1)} m/s, hammering ${round(hammer, 1)} m/s`);
    over(beat, 2.5, 'speed from six pushes in rhythm, m/s');
    under(hammer, beat * 1.1, 'speed from hammering, m/s');
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
