// Everything that stands around in the gray world: rails, posts, lamps, fences, boxes, signs, huts, sails and lifts.
// What there is and where comes from the simulation (sim/land/things.js, sim/land/rails.js). Here it only gets a shape.
//
// All of it is cut into triangles once, behind the opening photo, and merged square by square: a mesh for what is small,
// which nobody sees from further than half a kilometer, and one in larger squares for what you find your way by. Every
// frame only decides which squares are close enough, and the renderer leaves out those behind you.

import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';
import * as W from '../sim/world.js';
import * as T from '../sim/land/things.js';
import { drawBox, drawPost } from './things/boxes.js';
import { makeDye } from './things/dye.js';
import { makeLifts } from './things/lifts.js';
import { Lines } from './things/lines.js';
import { Pile } from './things/pile.js';
import { drawRail } from './things/rails.js';
import { makeSigns } from './things/signs.js';
import { clock, drawBench, drawHut, makeCloth, makeSmoke } from './things/stops.js';
import { drawTrack, drawWheels } from './things/train.js';

const SMALL = { size: 250, far: 480 }; // meters: how large a square is, and from how far outside it you still see what is in it
const LARGE = { size: 1000, far: 6000 };
const HANGS = 0.0006; // a wire between two fence posts sags more than a lift cable does (things.js: SAG)

export function makeThings(scene) {
  const group = new THREE.Group();
  group.name = 'things';
  scene.add(group);
  const shown = []; // one mesh for every square that has something in it
  let lifts = null;
  let signs = null;

  /** All the work there is, in small steps. */
  function* build() {
    const squares = new Map();
    /** The pile for things at this place. */
    const pileAt = (kind) => (x, z) => {
      const i = Math.floor(x / kind.size);
      const j = Math.floor(z / kind.size);
      const key = `${kind.size},${i},${j}`;
      if (!squares.has(key)) squares.set(key, { kind, x: (i + 0.5) * kind.size, z: (j + 0.5) * kind.size, pile: new Pile() });
      return squares.get(key).pile;
    };
    const small = pileAt(SMALL);
    const large = pileAt(LARGE);
    const lines = new Lines();
    const line = (points, thick, tone, sag) => lines.add(points, thick, tone, sag);

    for (const p of T.posts) yield drawPost((p.height > 5 && p.trunk >= 0.15 ? large : small)(p.x, p.z), p);
    for (const b of T.boxes) yield drawBox((Math.max(b.long, b.wide, b.high) > 4 ? large : small)(b.x, b.z), b);
    for (const w of T.wires) yield line(w.points, w.thick, w.tone, HANGS);
    for (const r of W.rails) yield drawRail(small(r.x[0], r.z[0]), r, line);
    for (const t of T.tracks) yield drawTrack(t, small);
    for (const l of T.lifts) yield drawWheels(l, large);
    for (const s of T.stops) yield s.kind === 'stove' ? drawHut(large(s.x, s.z), s) : drawBench(small(s.x, s.z), s, line);
    yield (lifts = makeLifts(T.lifts, line));
    yield (signs = makeSigns(T.signs, small));

    const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
    const shade = attribute('color', 'vec4').xyz;
    look.colorNode = shade.mul(shade);
    for (const { kind, x, z, pile } of squares.values()) {
      if (!pile.corners) continue;
      const y = pile.places[1];
      const mesh = new THREE.Mesh(pile.geometry(x, y, z), look);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      shown.push({ mesh, x, z, reach: kind.far + kind.size * 0.5 });
      yield put(mesh);
    }
    yield put(signs);
    yield put(lines.mesh());
    yield put(makeDye(T.paint));
    yield put(makeCloth(T.stops.filter((s) => s.kind === 'sail')));
    yield put(makeSmoke(T.stops.filter((s) => s.kind === 'stove')));
    yield put(lifts.group);
  }

  function put(o) {
    if (!o) return;
    group.add(o);
    o.traverse((m) => {
      m.updateMatrix();
      m.matrixAutoUpdate = false;
    });
  }

  const work = build();
  let done = false;
  /** Work on it for about this many milliseconds. True when everything stands. */
  function grow(ms) {
    const until = performance.now() + ms;
    while (!done && performance.now() < until) done = work.next().done;
    return done;
  }

  const started = performance.now();
  const eye = new THREE.Vector3();
  return {
    group,
    grow,
    /** The words on the signs are there when this is done. */
    words: () => signs?.ready,

    /** Show what this camera is close to. `now` is the skier, or null when the camera has left them. */
    update(now, camera) {
      if (!group.visible) return;
      if (!done) grow(Infinity);
      clock.value = (performance.now() - started) / 1000;
      eye.setFromMatrixPosition(camera.matrixWorld);
      for (let i = 0; i < shown.length; i++) {
        const s = shown[i];
        s.mesh.visible = Math.abs(s.x - eye.x) < s.reach && Math.abs(s.z - eye.z) < s.reach;
      }
      lifts.update(eye);
    },
  };
}
