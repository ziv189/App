// What a region gets to build with. Everything takes map coordinates (map.js): meters from the north-west corner.
//
// A region is a file in regions/ with two functions. `shape(k)` does the big jobs on the ground (jobs.js) and runs for
// every region before anything is built. `build(k)` puts things on top of it. What each block does is in shapes.js.

import { belt } from './belts.js';
import { beBrave, beNarrow } from './brave.js';
import { frame } from './frames.js';
import { clearings, single, thickets } from './forest.js';
import * as jobs from './jobs.js';
import { gx, gz, mapX, mapZ } from './map.js';
import { extras, lifts, spots, stops } from './places.js';
import { mover } from './movers.js';
import { rail } from './rails.js';
import * as shapes from './shapes.js';
import { boxes, paint, post, signs, stops as standing, wires } from './things.js';

const round = (v) => Math.round(v * 100) / 100;

/** `world` has height(x, z) and ground(x, z) in the game's own coordinates. */
export function makeKit(world, region) {
  const all = [...spots, ...stops, ...lifts];
  const high = (X, Z) => world.height(gx(X), gz(Z));

  const kit = {
    region,
    ...jobs,
    ...shapes,
    frame,

    /** Meters over the sea at a map point, with everything that has been built so far. */
    sea: (X, Z) => high(X, Z) + 2260,

    /** The map point `s` meters along and `t` to the right of (x, z), looking the way `faces` says. */
    from(x, z, faces, s, t = 0) {
      const f = frame(x, z, faces);
      return { x: round(mapX(f.px(s, t))), z: round(mapZ(f.pz(s, t))) };
    },

    rail: (o) => rail(o, world.height),

    /** Something that moves and can be skied on and into (movers.js). */
    mover,

    /** A strip that moves under your skis and carries you along (belts.js). */
    belt,

    /**
     * Where you arrive when you pick this place on the map: standing at (x, z), or already rolling at `speed` m/s.
     * `end` is how many meters further on the fun is over, and the way to another try is back up. `gate` is [map x, map z]
     * of a better place to stand still, if rolling in starts halfway down the run-in.
     */
    start(key, { x, z, faces, speed = 0, end = 150, gate = null, lines = [] }) {
      const place = all.find((p) => p.key === key) || extras.find((p) => p.key === key);
      if (!place) throw new Error(`No place is called ${key}`);
      place.start = { X: x, Z: z, faces, speed, end, gate };
      place.lines = lines;
      return place;
    },

    /** A new place that is not in the bible. `lines` says what there is to do, at least three ways. */
    extra({ key, name, x, z, text, lines = [] }) {
      const place = { kind: 'extra', key, name, region, X: x, Z: z, text, lines };
      extras.push(place);
      return place;
    },

    /** Between these map points Cruise neither brakes for you nor holds back your pop. */
    brave: ({ x0, x1, z0, z1 }) => beBrave({ x0: gx(x0), x1: gx(x1), z0: gz(z0), z1: gz(z1) }),

    /** Between these no level of flow goes faster than the first. */
    narrow: ({ x0, x1, z0, z1 }) => beNarrow({ x0: gx(x0), x1: gx(x1), z0: gz(z0), z1: gz(z1) }),

    /** No trees in a circle, or in a strip along map points. */
    clear({ x, z, r, path = null, half = 0 }) {
      const points = (path || [[x, z]]).map(([X, Z]) => [gx(X), gz(Z)]);
      const reach = path ? half : r;
      const xs = points.map((p) => p[0]);
      const zs = points.map((p) => p[1]);
      clearings.push({
        x0: Math.min(...xs) - reach, z0: Math.min(...zs) - reach, x1: Math.max(...xs) + reach, z1: Math.max(...zs) + reach,
        inside(px, pz) {
          for (let i = 0; i < points.length; i++) {
            const [ax, az] = points[Math.max(0, i - 1)];
            const [bx, bz] = points[i];
            const dx = bx - ax;
            const dz = bz - az;
            const u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
            if ((px - ax - dx * u) ** 2 + (pz - az - dz * u) ** 2 < reach * reach) return true;
          }
          return false;
        },
      });
    },

    /** Trees `apart` meters from each other inside a frame, closer than anywhere else. `also`: even where there is another one. */
    thicket({ x, z, faces = 0, long, wide, apart, also = false }) {
      const f = frame(x, z, faces);
      const r = Math.hypot(long, wide) / 2;
      thickets.push({ x0: f.x - r, z0: f.z - r, x1: f.x + r, z1: f.z + r, apart, also, inside: (px, pz) => Math.abs(f.s(px, pz)) < long / 2 && Math.abs(f.t(px, pz)) < wide / 2 });
    },

    /** The same along a row of map points: a hedge on both sides of it, from `near` to `far` meters away. */
    hedge({ path, near, far, apart }) {
      const points = path.map(([X, Z]) => [gx(X), gz(Z)]);
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1];
        const [bx, bz] = points[i];
        const [dx, dz] = [bx - ax, bz - az];
        const off = (x, z) => {
          const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(x - ax - dx * u, z - az - dz * u);
        };
        thickets.push({
          x0: Math.min(ax, bx) - far, z0: Math.min(az, bz) - far, x1: Math.max(ax, bx) + far, z1: Math.max(az, bz) + far,
          apart, also: true, inside: (x, z) => { const d = off(x, z); return d > near && d < far; },
        });
      }
    },

    /** One tree, exactly here. */
    tree: ({ x, z, tall = 9 }) => single.push({ x: gx(x), z: gz(z), height: tall, trunk: 0.13 + tall * 0.018 }),

    /** Something thin and upright that you can ski into. */
    post: (o) => post(o, world.height),

    /** A box to look at. You go straight through it, so use a block for anything you should meet. `on` lifts it off the ground. */
    box({ name = '', x, z, faces = 0, long, wide, high: tall, on = 0, lean = 0, tone = 'wall' }) {
      const b = { name, x: gx(x), z: gz(z), y: high(x, z) + on, long, wide, high: tall, faces, lean, tone };
      boxes.push(b);
      return b;
    },

    /** A cable, a fence rail, a washing line. Points are [map x, map z, meters over the ground]. */
    wire({ points, thick = 0.03, tone = 'steel' }) {
      wires.push({ points: points.map(([X, Z, h]) => [gx(X), high(X, Z) + h, gz(Z)]), thick, tone });
    },

    /** A wooden board with a name on it, like the ones people leave for strangers (p.69). */
    sign({ x, z, faces, text, number = 0 }) {
      signs.push({ x: gx(x), z: gz(z), y: high(x, z), faces, text, number });
    },

    /** A line of dye on the snow, along map points. Shapers mark lips and knuckles that way. */
    dye({ points, wide = 0.12, strong = 1 }) {
      paint.push({ points: points.map(([X, Z]) => [gx(X), gz(Z)]), wide, strong });
    },

    /** A stove hut or a shade sail (p.30). */
    stop({ key, x, z, faces = 180 }) {
      const s = stops.find((p) => p.key === key);
      standing.push({ key, name: s.name, kind: s.what, x: gx(x), z: gz(z), y: high(x, z), faces });
    },
  };
  return kit;
}
