// Everything that stands around: rails, posts, lamps, fences, boxes, signs, huts, sails and lifts. What there is and where
// comes from the simulation (sim/land/things.js, sim/land/rails.js). Here it only gets a shape.
//
// All of it is cut into triangles once, behind the opening photo, and merged square by square. There are two of most things:
// one with everything you see from close by, in squares of 60 m that are only drawn around you, and a simple one in large
// squares. The graphics chip leaves out the simple ones of every small square that is drawn.

import * as THREE from 'three/webgpu';
import * as W from '../sim/world.js';
import * as T from '../sim/land/things.js';
import { fetchKit } from './real/things-kit.js';
import { eye, fetchSheets, NEAR, thingsLook } from './real/things-look.js';
import { makeNets } from './real/things-net.js';
import { drawBox, drawPost } from './things/boxes.js';
import { makeCrowd } from './things/crowd.js';
import { makeDye } from './things/dye.js';
import { makeFlags } from './things/flags.js';
import { drawHouse, houses } from './things/houses.js';
import { makeLifts } from './things/lifts.js';
import { Lines } from './things/lines.js';
import { findModels } from './things/models.js';
import { Pile } from './things/pile.js';
import { drawRail } from './things/rails.js';
import { bank, drawRailNear } from './things/rails-near.js';
import { makeScreen } from './things/screen.js';
import { makeSigns } from './things/signs.js';
import { clock, drawBench, drawHut, drawHutNear, makeCloth, makeSmoke } from './things/stops.js';
import { drawTrack, drawWheel } from './things/train.js';
import { findZones } from './things/zones.js';

const SMALL = { size: 250, far: 480 }; // meters: how large a square is, and from how far outside it you still see what is in it
const LARGE = { size: 1000, far: 6000 };
const HANGS = 0.0006; // a wire between two fence posts sags more than a lift cable does (things.js: SAG)
const inPage = typeof document !== 'undefined';

export function makeThings(scene) {
  const group = new THREE.Group();
  group.name = 'things';
  scene.add(group);
  const look = thingsLook();
  const shown = []; // one mesh for every square that has something in it
  const close = []; // and one for every small square with things to look at closely
  let lifts = null;
  let signs = null;
  let crowd = null;
  let screen = null;

  /** All the work there is, in small steps. `rich` also makes what you see from close by. */
  function* build(rich) {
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
    const near = pileAt(NEAR);
    const lines = new Lines();
    const line = (points, thick, tone, sag) => lines.add(points, thick, tone, sag);
    const nothing = () => {};
    /** Something with two versions. The simple one steps aside where the other one is drawn. */
    const both = (x, z, far, simple, fine) => {
      const pile = far(x, z);
      if (rich) pile.home = [Math.floor(x / NEAR.size), Math.floor(z / NEAR.size)];
      simple(pile);
      pile.home = null;
      if (rich) fine(near(x, z));
    };

    const { list, instead, nets } = rich ? findModels(T) : { list: [], instead: new Map(), nets: [] };
    const { zones, gone, people, flags, smokes, screen: board } = rich ? findZones(T) : { zones: [], gone: new Set(), people: [], flags: [], smokes: [], screen: null };
    /** A simple shape. Where a model takes its place from close by, it steps aside. Some have a model for every distance. */
    const plain = (o, far, simple) => {
      if (gone.has(o)) return;
      const m = instead.get(o);
      if (m) both(m.x, m.z, () => far(o.x, o.z), simple, nothing);
      else simple(far(o.x, o.z));
    };
    for (const p of T.posts) yield plain(p, p.height > 5 && p.trunk >= 0.15 ? large : small, (pile) => drawPost(pile, p));
    for (const b of T.boxes) yield plain(b, Math.max(b.long, b.wide, b.high) > 4 ? large : small, (pile) => drawBox(pile, b));
    for (const m of list) yield m.draw(near(m.x, m.z));
    for (const { name, parts, x, z, far } of zones) {
      const pile = new Pile();
      for (const part of parts) yield part(pile);
      squares.set(name + x, { kind: { name, size: 0, far }, x, z, pile });
    }
    for (const p of houses()) yield drawHouse(p, large(p.frame.x, p.frame.z), rich ? near(p.frame.x, p.frame.z) : null);
    for (const w of T.wires) yield line(w.points, w.thick, w.tone, HANGS);
    for (const r of W.rails) yield both(r.x[0], r.z[0], small, (pile) => drawRail(pile, r, line), (pile) => drawRailNear(pile, r, nothing));
    for (const t of T.tracks) yield drawTrack(t, small);
    for (const l of T.lifts) for (const end of [l.held[0], l.held.at(-1)]) yield drawWheel(l, end, rich && l.kind === 'bar' ? (simple) => both(end[0], end[2], large, simple, nothing) : (simple) => simple(large(end[0], end[2])));
    for (const s of T.stops) yield s.kind === 'stove' ? both(s.x, s.z, large, (pile) => drawHut(pile, s), (pile) => drawHutNear(pile, s, W.height, bank)) : drawBench(small(s.x, s.z), s, line);
    yield (lifts = makeLifts(T.lifts, line));
    yield (signs = makeSigns(T.signs, (s, simple, fine) => both(s.x, s.z, small, simple, fine), W.height));

    for (const { kind, x, z, pile } of squares.values()) {
      if (!pile.corners) continue;
      const y = pile.places[1];
      const mesh = new THREE.Mesh(pile.geometry(x, y, z), look);
      pile.clear();
      mesh.name = kind.name ?? 'things';
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      if (kind === NEAR) close.push({ mesh, x, z });
      else shown.push({ mesh, x, z, reach: kind.far + kind.size * 0.5 });
      yield put(mesh);
    }
    yield put(signs);
    yield put(lines.mesh());
    yield put(makeDye(T.paint));
    yield put(makeNets(nets, W.height));
    yield put(makeFlags(flags));
    if (people.length) yield put((crowd = makeCrowd(people))?.group);
    if (board) yield put((screen = makeScreen(board))?.mesh);
    yield put(makeCloth(T.stops.filter((s) => s.kind === 'sail')));
    yield put(makeSmoke([...T.stops.filter((s) => s.kind === 'stove'), ...smokes]));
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

  let work = null;
  let done = false;
  // The models come over the net. Without a browser there are none, and only the simple shapes are made.
  const fetched = inPage ? fetchKit().then(() => true, (e) => (console.warn('Simple shapes only:', e), false)) : null;
  if (fetched) fetched.then((rich) => (work = build(rich)));
  else work = build(false);
  /** Work on it for about this many milliseconds. True when everything stands. */
  function grow(ms) {
    if (!work) return done; // false: the models are still on their way
    const until = performance.now() + ms;
    while (!done && performance.now() < until) done = work.next().done;
    if (done) work = null; // and with it everything it remembers
    return done;
  }

  const started = performance.now();
  return {
    group,
    grow,
    /** 0 to 2: how much simpler than they could be the people are drawn (play.js: calm). */
    plainer: 0,
    /** The words on the signs and all surfaces are there when this is done. */
    words: () => Promise.all([signs?.ready, fetchSheets()]),

    /** Show what this camera is close to. `now` is the skier, or null when the camera has left them. `level` is how excited the crowd is, `board()` says what the big board says. */
    update(now, camera, level = 0.1, board = null) {
      if (!group.visible) return;
      if (!done && !grow(Infinity)) return;
      clock.value = (performance.now() - started) / 1000;
      const at = eye.value.setFromMatrixPosition(camera.matrixWorld);
      for (let i = 0; i < shown.length; i++) {
        const s = shown[i];
        s.mesh.visible = Math.abs(s.x - at.x) < s.reach && Math.abs(s.z - at.z) < s.reach;
      }
      for (let i = 0; i < close.length; i++) {
        const s = close[i];
        s.mesh.visible = Math.max(Math.abs(s.x - at.x), Math.abs(s.z - at.z)) < NEAR.far;
      }
      lifts.update(at);
      crowd?.update(at, now?.p, level, this.plainer);
      screen?.update(at, board);
    },
  };
}
