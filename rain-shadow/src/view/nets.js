// Everything people built, put together so that the graphics chip gets few and large things to draw: what stands within
// the same square of 240 m is one mesh, whatever it is made of. Something very large, like a dune, is one of its own.
// What is behind you or too far away to be seen is left out.

import * as THREE from 'three/webgpu';
import { pieces } from '../sim/world.js';
import { isSoft, onCrest } from './soft.js';
import { weave } from './weave.js';

const SQUARE = 240; // meters. Three times ORIGIN in look.js, so patterns run on from one square to the next
const LARGE = 220; // meters
const SEEN = 240; // something is drawn up to this many times its own height away. By then it is four pixels tall

const SOFT = 1 << 31; // one bit of the tone says that a corner sinks out of sight when you come close (look.js)

/** Lists of numbers that grow. All of one square goes in here first. */
function makeHeap(x0, z0) {
  let corners = 0;
  let faces = 0;
  let place = new Float32Array(3 * 4096);
  let slope = new Int8Array(4 * 4096);
  let tone = new Uint32Array(4096);
  let index = new Uint32Array(3 * 8192);
  const more = (list) => {
    const bigger = new list.constructor(list.length * 2);
    bigger.set(list);
    return bigger;
  };
  return {
    x0, z0, tall: 0,
    corner(x, y, z, nx, ny, nz, color) {
      if (corners === tone.length) [place, slope, tone] = [more(place), more(slope), more(tone)];
      const k = corners++;
      place[k * 3] = x - x0;
      place[k * 3 + 1] = y;
      place[k * 3 + 2] = z - z0;
      const l = 127 / (Math.hypot(nx, ny, nz) || 1);
      slope[k * 4] = Math.round(nx * l);
      slope[k * 4 + 1] = Math.round(ny * l);
      slope[k * 4 + 2] = Math.round(nz * l);
      tone[k] = color;
      return k;
    },
    face(a, b, c) {
      if (faces * 3 === index.length) index = more(index);
      index[faces * 3] = a;
      index[faces * 3 + 1] = b;
      index[faces * 3 + 2] = c;
      faces++;
    },
    get corners() {
      return corners;
    },
    get faces() {
      return faces;
    },
    /** What came together, as it goes to the graphics chip. */
    lists: () => ({
      place: place.slice(0, corners * 3), slope: slope.slice(0, corners * 4), tone: new Uint8Array(tone.slice(0, corners).buffer),
      index: corners < 65536 ? new Uint16Array(index.subarray(0, faces * 3)) : index.slice(0, faces * 3),
    }),
  };
}

/**
 * `covers` hear where the ground is hidden (cover.js): the first one by everything, the second only by what stays there
 * when you come close. With `only`, pieces for which it says no are left out.
 */
export function makeNets(covers, only = null) {
  const heaps = new Map();
  let next = 0;

  function heapOf(piece) {
    const x = (piece.x0 + piece.x1) / 2;
    const z = (piece.z0 + piece.z1) / 2;
    const i = Math.round(x / SQUARE);
    const j = Math.round(z / SQUARE);
    const large = Math.max(piece.x1 - piece.x0, piece.z1 - piece.z0) > LARGE;
    const key = large ? `large ${next}` : `${i},${j}`;
    if (!heaps.has(key)) heaps.set(key, makeHeap(i * SQUARE, j * SQUARE));
    return heaps.get(key);
  }

  function one(piece) {
    const soft = isSoft(piece, next);
    const heap = heapOf(piece);
    let low = Infinity;
    let high = -Infinity;
    weave(piece, next, {
      corner(x, y, z, nx, ny, nz, tone) {
        low = Math.min(low, y);
        high = Math.max(high, y);
        return heap.corner(x, y, z, nx, ny, nz, soft && !onCrest(x, z, next) ? tone | SOFT : tone);
      },
      face: heap.face,
      covers(a, b, c) {
        covers[0].mark(a.x, a.z, b.x, b.z, c.x, c.z);
        if (!soft) covers[1].mark(a.x, a.z, b.x, b.z, c.x, c.z);
      },
    });
    heap.tall = Math.max(heap.tall, Math.min(high - low, 40));
  }

  return {
    heaps,
    /** Work on it until this moment (performance.now()). True when everything is done. */
    work(until) {
      while (next < pieces.length) {
        const piece = pieces[next++];
        if (piece.net?.place && (!only || only(piece))) one(piece);
        if (performance.now() > until) break;
      }
      return next >= pieces.length;
    },
  };
}

/** One square as a mesh, standing where it belongs. */
export function netMesh(heap, look) {
  const { place, slope, tone, index } = heap.lists();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(place, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(slope, 4, true));
  g.setAttribute('tone', new THREE.BufferAttribute(tone, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, look);
  mesh.matrix.makeTranslation(heap.x0, 0, heap.z0);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrixWorld(true);
  mesh.receiveShadow = true;
  mesh.renderOrder = -2; // tracks go straight on top, before anything else
  const { center, radius } = g.boundingSphere;
  mesh.userData.ball = { x: center.x + heap.x0, y: center.y, z: center.z + heap.z0, r: radius };
  mesh.userData.reach = radius + heap.tall * SEEN;
  return mesh;
}
