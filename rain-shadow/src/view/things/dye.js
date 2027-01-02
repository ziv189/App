// Lines of dye on the snow. Shapers mark lips and knuckles that way, so you can read a jump from far above it. Each line
// is a ribbon laid on the real ground, drawn right after the ground and blended into it, like the tracks (view/tracks.js).

import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, clamp, dot, length, mix, positionGeometry, screenSize, varyingProperty, vec3 } from 'three/tsl';
import * as Pour from '../../sim/pour.js';
import { pieces } from '../../sim/land/pieces.js';
import * as W from '../../sim/world.js';
import { dyeLook } from '../real/snow.js';
import { jumps } from '../real/snowwalls.js';

const STEP = 0.3; // meters between two points of a ribbon
const OVER = 0.012; // meters over the snow
const THICK = 9; // meters of snow toward the sun: no light comes through

const NARROW = 16; // meters from the middle of a lane, as the chip gets to know them

/** Pour's take-off is marked along both sides as well. And behind its lip there is only air, so the sun shines through the edge. */
const LIP = -Pour.LIP.s;
const sides = [-1, 1].map((side) => ({
  points: [6, 4.5, 3, 1.5, 0.03].map((d) => [LIP + d, side * (Pour.jumpHalf(Pour.LIP.s - d).half - 0.14)]), wide: 0.2, strong: 0.8,
}));

/**
 * What the shapers sprayed on every other jump, so that you can read it three seconds before you are there: both edges of
 * the take-off from its foot to the lip, a second line a meter before the lip, and behind the gap the two edges of the
 * landing. The larger the jump, the wider the lines.
 */
function onJumps() {
  const list = [];
  for (const p of jumps()) {
    const f = p.frame;
    const lip = p.lip.s;
    const big = Math.min(1, p.gap / 50);
    const at = (s, t) => [f.px(s, t), f.pz(s, t)];
    const foot = Math.max(0.5, Math.min(lip - 2.5, lip - 24));
    for (const side of [-1, 1]) {
      const edge = [];
      for (let s = Math.max(foot, lip - 26); s < lip - 0.1; s += 1.5) edge.push(at(s, side * (p.halfAt(s) - 0.12 - wideOf(big) / 2)));
      edge.push(at(lip - 0.08, side * (p.halfAt(lip - 0.5) - 0.12 - wideOf(big) / 2)));
      list.push({ points: edge, wide: wideOf(big), strong: 0.95 });
      // Short strokes down the landing, and the first is the knuckle's own line.
      if (p.gap > 15 && p.marks.landing && p.long > p.marks.landing.s + 6) {
        for (let s = p.marks.landing.s; s < p.marks.landing.s + 16 + 16 * big && s + 3 < p.long; s += 5) {
          const t = side * (p.halfAt(s) - 1);
          list.push({ points: [at(s, t), at(s + 2.4, side * (p.halfAt(s + 2.4) - 1))], wide: 0.28 + 0.2 * big, strong: 0.9 });
        }
      }
    }
    const half = p.halfAt(lip - 0.6) - 0.1;
    list.push({ points: [at(lip - 0.95 - 0.5 * big, -half), at(lip - 0.95 - 0.5 * big, half)], wide: 0.2 + 0.3 * big, strong: 1 });
  }
  return list;
}
/** Short strokes along the crest of the spine between the two easier lanes (park-south.js). */
function onDivider() {
  const spine = pieces.find((p) => p.name === 'The Divider');
  const list = [];
  if (spine) for (let x = spine.x1 - 42; x > spine.x0 + 42; x -= 7) list.push({ points: [[x, (spine.z0 + spine.z1) / 2], [x - 2.6, (spine.z0 + spine.z1) / 2]], wide: 0.26, strong: 0.9 });
  return list;
}
const wideOf = (big) => 0.24 + 0.32 * big;

/** If this line lies right at a lip, with open air behind it: where along x that begins. */
function airAt(line, lips) {
  for (const l of lips) if (line.points.every(([x, z]) => x > l.x && x < l.x + 0.56 && Math.abs(z - l.z) < l.half)) return l.x;
  return null;
}

/** All lines of the map as one mesh, or null. */
export function makeDye(paint) {
  const places = [];
  const ways = [];
  const half = []; // from the middle of the line to this corner
  const spray = []; // across the line, meters along it, how much dye, how thick the snow is toward the sun
  const index = [];
  const g = W.makeSample();
  /** One piece of ribbon from one pair of corners to another. */
  const all = jumps();
  const lips = [{ x: LIP, z: 0, half: 4 }, ...all.map((p) => ({ x: p.lip.x, z: p.lip.z, half: p.halfAt(p.lip.s - 0.6) + 0.3 }))];
  const lay = (a, b, much, open, middle) => {
    if (a === b) return;
    const c = places.length / 3;
    for (const p of [...a, ...b]) {
      places.push(p[0], p[1], p[2]);
      ways.push(p[3] * 127, p[4] * 127, p[5] * 127, Math.max(-127, Math.min(127, ((p[2] - middle) / NARROW) * 127)));
      half.push(p[8], p[9]);
      spray.push(p[6], p[7], much, open === null ? THICK : Math.max(0, p[0] - open));
    }
    index.push(c, c + 1, c + 2, c + 2, c + 1, c + 3);
  };
  for (const line of [...paint, ...sides, ...onJumps(), ...onDivider()]) {
    const { points, wide = 0.12 } = line;
    const open = airAt(line, lips); // where the air begins
    // In the middle of a lane skis have carried most of the dye away.
    const near = lips.find((l) => Math.abs(line.points[0][0] - l.x) < 120 && Math.abs((line.points[0][1] + line.points.at(-1)[1]) / 2 - l.z) < l.half + 8);
    const middle = near ? near.z : 1e3;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const [bx, bz] = points[i];
      const long = Math.hypot(bx - ax, bz - az);
      if (long < 1e-6) continue;
      const sx = (-(bz - az) / long) * (wide / 2);
      const sz = ((bx - ax) / long) * (wide / 2);
      const n = Math.max(1, Math.ceil(long / STEP));
      const rows = [];
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n;
        const z = az + ((bz - az) * k) / n;
        rows.push([-1, 1].map((side) => {
          W.sample(x + sx * side, z + sz * side, g);
          return [x + sx * side, g.y + OVER, z + sz * side, g.nx, g.ny, g.nz, side, (long * k) / n, sx * side, sz * side];
        }));
      }
      // Only as many as the ground is uneven. And never down a wall: where the ground is cut, the ribbon is too.
      const level = (p, q, r, k) => Math.abs(p[1] + (r[1] - p[1]) * k - q[1]) < 0.004;
      const torn = (a, c) => Math.max(a[0][1], a[1][1], c[0][1], c[1][1]) - Math.min(a[0][1], a[1][1], c[0][1], c[1][1]) > wide + STEP * 1.6;
      let from = 0;
      for (let k = 1; k <= n; k++) {
        if (torn(rows[k - 1], rows[k])) {
          lay(rows[from], rows[k - 1], line.strong ?? 1, open, middle);
          from = k;
          continue;
        }
        if (k < n && !torn(rows[k], rows[k + 1])) {
          let flat = true;
          for (let q = from + 1; q <= k && flat; q++) for (const c of [0, 1]) flat &&= level(rows[from][c], rows[q][c], rows[k + 1][c], (q - from) / (k + 1 - from));
          if (flat) continue;
        }
        lay(rows[from], rows[k], line.strong ?? 1, open, middle);
        from = k;
      }
    }
  }
  if (!index.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(ways, Math.round), 4, true));
  geometry.setAttribute('half', new THREE.Float32BufferAttribute(half, 2));
  geometry.setAttribute('spray', new THREE.Float32BufferAttribute(spray, 4));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();

  const look = dyeLook(attribute('spray', 'vec4'), attribute('normal', 'vec4').w.mul(NARROW));
  // Far away the ground is drawn with few points, and where it bends it would come up through the line. So the line comes a
  // little toward the eye: that changes what it hides, and not where it is in the picture. And a line that is thinner than a
  // pixel would break into dashes that run along it as you move. So it gets a little wider there, and fades.
  const much = varyingProperty('float', 'vDyeMuch');
  look.positionNode = Fn(() => {
    const to = attribute('half', 'vec2');
    const way = positionGeometry.sub(cameraPosition).toVar();
    const far = length(way).toVar();
    way.divAssign(far);
    const across = vec3(to.x, 0, to.y).toVar();
    const thick = length(across.sub(way.mul(dot(across, way)))).mul(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).div(far).toVar(); // in pixels
    const wider = clamp(thick.reciprocal().mul(1.3), 1, 3).toVar();
    much.assign(clamp(thick.div(1.3), 0.04, 1));
    return mix(positionGeometry.add(across.mul(wider.sub(1))), cameraPosition, 0.007);
  })();
  look.opacityNode = look.opacityNode.mul(much);
  look.depthWrite = false;
  look.side = THREE.DoubleSide;
  // Blended, but in the queue of solid things, so it never ends up on top of a ski.
  look.transparent = false;
  look.blending = THREE.CustomBlending;
  look.blendSrc = THREE.SrcAlphaFactor;
  look.blendDst = THREE.OneMinusSrcAlphaFactor;
  look.blendSrcAlpha = THREE.ZeroFactor;
  look.blendDstAlpha = THREE.OneFactor;
  look.polygonOffset = true;
  look.polygonOffsetFactor = -2;
  look.polygonOffsetUnits = -8;
  const mesh = new THREE.Mesh(geometry, look);
  mesh.name = 'dye';
  mesh.receiveShadow = true;
  mesh.renderOrder = -1.5; // after the ground, before the tracks
  return mesh;
}
