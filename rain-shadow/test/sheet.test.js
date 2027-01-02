// The paper map: nothing lies on top of anything else at any size of window, every place can be reached with the arrows,
// and the grid squares are those of the bible (p.30).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/sim/world.js'; // the regions add their own places to the list
import { arrange } from '../src/ui/sheet/arrange.js';
import { calm, trace } from '../src/ui/sheet/contours.js';
import { gather, ORDER } from '../src/ui/sheet/layout.js';
import { square } from '../src/ui/sheet/note.js';
import { makeWeb, next, reach } from '../src/ui/sheet/ways.js';
import { arrangePark, gatherPark } from '../src/ui/sheet/park.js';
import { near, over, under } from './coach.js';

// How wide the drawing is in a window of 900 x 700, 1280 x 720, 1440 x 900, 1920 x 1080 and 2560 x 1440.
const WIDTHS = [770, 998, 1123, 1497, 2057];

// Odile's hand, measured in a browser: widths of her letters at 100 pixels.
const LETTERS = { a: 42, b: 44, c: 34, d: 51, e: 34, f: 45, g: 44, h: 46, i: 23, j: 26, k: 47, l: 25, m: 67, n: 44, o: 34, p: 50, q: 46, r: 38, s: 47, t: 26, u: 48, v: 39, w: 65, x: 50, y: 52, z: 49, A: 86, B: 69, C: 43, D: 73, E: 43, F: 69, G: 68, H: 99, I: 80, J: 63, K: 48, L: 67, M: 93, N: 87, O: 49, P: 38, Q: 58, R: 58, S: 58, T: 49, U: 54, V: 36, W: 67, X: 67, Y: 59, Z: 85, ' ': 50 };
const measure = (text, size) => ({
  w: ([...text].reduce((sum, c) => sum + (LETTERS[c] ?? 48), 0) * size) / 100,
  left: 0, up: 0.78 * size, down: (/[gjpqy]/.test(text) ? 0.67 : /f/.test(text) ? 0.34 : 0.1) * size,
});

const sheets = WIDTHS.map((wide) => {
  const places = gather();
  return { wide, places, plan: arrange(places, wide, measure) };
});
const area = (b) => (b[2] - b[0]) * (b[3] - b[1]);
const shared = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

describe('The places', () => {
  test('all of them are on it, each in one of nine regions', () => {
    const places = gather();
    assert.deepEqual(places.filter((p) => p.number).map((p) => p.number), Array.from({ length: 64 }, (_, i) => i + 1));
    assert.equal(places.filter((p) => p.kind === 'stop').length, 14);
    assert.equal(places.filter((p) => p.kind === 'lift').length, 6);
    assert.equal(ORDER.length, 9);
    for (const p of places) assert.ok(ORDER.includes(p.region), `${p.name} is in no region`);
    assert.equal(new Set(places.map((p) => p.key)).size, places.length, 'two places share a key');
  });

  test('the stops stand in the squares the bible puts them in (p.30)', () => {
    const SQUARES = { hollisstation: 'B5', canteen: 'E4', shack: 'E7', marsh: 'E2', bellhut: 'G4', statichut: 'G1', peghut: 'G6', hemline: 'H4', foremansail: 'K4', paydaysail: 'J3', horn: 'K3', canteensail: 'K6', driveinsail: 'K7', kiteshed: 'L5' };
    for (const p of gather()) if (p.kind === 'stop') assert.equal(square(p.X, p.Z), SQUARES[p.key], p.name);
  });
});

describe('Nothing on top of anything else', () => {
  for (const { wide, places, plan } of sheets) {
    test(`dots on a sheet ${wide} wide`, () => {
      for (let i = 0; i < places.length; i++) {
        const a = places[i];
        for (let j = i + 1; j < places.length; j++) {
          const b = places[j];
          over(Math.hypot(a.x - b.x, a.y - b.y), a.r + b.r, `pixels between ${a.name} and ${b.name}`);
        }
        // Moving aside must not turn into lying about where a place is.
        under(Math.hypot(a.x - a.trueX, a.y - a.trueY), Math.max(14, a.r * 1.7), `pixels that ${a.name} had to give way`);
      }
    });

    test(`names on a sheet ${wide} wide`, () => {
      let hidden = 0;
      for (const region of ORDER) {
        const words = [...plan.names(region), ...plan.always];
        for (let i = 0; i < words.length; i++) {
          const { box, p } = words[i];
          const on = (other, what) => {
            const part = shared(box, other) / area(box);
            if (part > 0.06) hidden += 1;
            under(part, 0.3, `part of ${p.name} that lies on ${what}`);
          };
          for (let j = i + 1; j < words.length; j++) on(words[j].box, words[j].p.name);
          for (const d of places) on([d.x - d.r, d.y - d.r, d.x + d.r, d.y + d.r], `the dot of ${d.name}`);
          assert.ok(box[0] > 0 && box[1] > 0 && box[2] < wide && box[3] < wide / 1.48, `${p.name} runs off the sheet`);
        }
      }
      // A window of 900 is only "usable": two names may touch something there.
      under(hidden, wide < 900 ? 2 : 0, 'names that touch something');
    });
  }
});

describe('The sheet of the park', () => {
  for (const wide of WIDTHS) {
    const places = gatherPark(() => true);
    const plan = arrangePark(places, wide, measure);
    test(`every name is readable on a sheet ${wide} wide, and clear of the headings`, () => {
      assert.equal(plan.always.length, places.length);
      assert.equal(plan.titles.length, 7);
      let hidden = 0;
      plan.always.forEach(({ box, p }, i) => {
        assert.ok(box[0] > 0 && box[1] > 0 && box[2] < wide && box[3] < wide / 1.48, `${p.name} runs off the sheet`);
        const others = [...plan.always.slice(i + 1).map((n) => [n.box, n.p.name]), ...plan.titles.map((t) => [t.box, t.region]), ...places.map((d) => [[d.x - d.r * 0.65, d.y - d.r * 0.65, d.x + d.r * 0.65, d.y + d.r * 0.65], `the dot of ${d.name}`])];
        for (const [other, name] of others) {
          const part = shared(box, other) / area(box);
          if (part > 0.06) hidden++;
          under(part, 0.3, `part of ${p.name} that lies on ${name}`);
        }
      });
      under(hidden, wide < 900 ? 4 : 1, 'names that touch something');
    });
    test(`arrows lead from anywhere to everywhere on it, ${wide} wide`, () => {
      const web = makeWeb(places);
      for (const start of places) assert.equal(reach(web, start).size, places.length, start.name);
    });
  }
});

describe('Getting around', () => {
  for (const { wide, places } of sheets) {
    test(`arrows lead from anywhere to everywhere on a sheet ${wide} wide`, () => {
      const web = makeWeb(places);
      for (const start of places) {
        const seen = reach(web, start);
        assert.deepEqual(places.filter((p) => !seen.has(p)).map((p) => p.name), [], `cannot be reached from ${start.name}`);
      }
    });
  }

  test('also where one hides behind its neighbors from all four sides', () => {
    const list = [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40], [3, 3], [-3, 4], [4, -3], [-4, -4], [60, 60], [60, 20], [20, 60]].map(([x, y]) => ({ x, y }));
    const web = makeWeb(list);
    for (const p of list) assert.equal(reach(web, p).size, list.length);
  });

  test('a push goes to the nearest place in that direction, not to one far off to the side', () => {
    const at = { x: 0, y: 0 };
    const ahead = { x: 60, y: 10 };
    const aside = { x: 30, y: 45 };
    const behind = { x: -5, y: 0 };
    assert.equal(next([at, ahead, aside, behind], at, 1, 0), ahead);
    assert.equal(next([at, ahead, aside, behind], at, 0, 1), aside);
    assert.equal(next([at, ahead, aside, behind], at, 0, -1), null);
  });
});

describe('Contour lines', () => {
  test('around a cone they are circles, and closed', () => {
    const size = 41;
    const cone = new Float32Array(size * size).map((_, k) => 30 - Math.hypot((k % size) - 20, Math.floor(k / size) - 20));
    for (const [level, r] of [[25, 5], [15, 15]]) {
      const lines = trace(cone, size, size, level);
      assert.equal(lines.length, 1);
      assert.deepEqual(lines[0][0], lines[0].at(-1));
      for (const [x, y] of lines[0]) near(Math.hypot(x - 20, y - 20), r, 0.15, 'steps from the middle');
    }
  });

  test('on a slope they run from edge to edge, and evening it out moves nothing', () => {
    const slope = new Float32Array(20 * 12).map((_, k) => (k % 20) * 10);
    for (const net of [slope, calm(slope, 20, 12)]) {
      const lines = trace(net, 20, 12, 95);
      assert.equal(lines.length, 1);
      assert.equal(lines[0].length, 12);
      for (const [x] of lines[0]) near(x, 9.5, 0.001, 'where it crosses');
    }
  });

  test('two hills that almost meet don’t tear a line apart', () => {
    const size = 30;
    const net = new Float32Array(size * size).map((_, k) => {
      const x = k % size;
      const y = Math.floor(k / size);
      return Math.max(10 - Math.hypot(x - 9.5, y - 9.5), 10 - Math.hypot(x - 20.5, y - 20.5));
    });
    for (const level of [2, 2.2, 2.5, 4]) {
      for (const line of trace(net, size, size, level)) assert.deepEqual(line[0], line.at(-1), `open at ${level}`);
    }
  });
});
