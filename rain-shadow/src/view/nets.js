// Everything people built, put together so that the graphics chip gets few and large things to draw. There are two of
// everything (weave.js). Close to you, what stands within the same square of 240 m is one mesh, whatever it is made of. A
// section of something very large, like a dune, is one of its own. And all of that once more with few triangles, sixteen
// squares in one mesh, for what is far away. The graphics chip leaves out the squares in there that you are close to.

import * as THREE from 'three/webgpu';
import { near, pieces } from '../sim/land/pieces.js';
import { isSoft, onCrest } from './soft.js';
import { weave } from './weave.js';

const SQUARE = 240; // meters. Three times ORIGIN in look.js, so patterns run on from one square to the next
const WIDE = 960; // meters, for far away
const LARGE = 220; // meters
const SEEN = 240; // something is drawn up to this many times its own height away. By then it is four pixels tall
const LAYERS = 15; // what lies on top of each other in one place, counted

const SOFT = 1 << 31; // one bit of the tone says that a corner sinks out of sight when you come close (look.js)

/** Lists of numbers that grow. All of one mesh goes in here first. */
function makeHeap(x0, z0, size) {
  let corners = 0;
  let faces = 0;
  let place = new Float32Array(3 * size);
  let slope = new Int8Array(4 * size);
  let tone = new Uint32Array(size);
  let owner = new Uint16Array(2 * size);
  let index = new Uint32Array(6 * size);
  const more = (list) => {
    const bigger = new list.constructor(list.length * 2);
    bigger.set(list);
    return bigger;
  };
  return {
    x0, z0, tall: 0,
    corner(x, y, z, nx, ny, nz, color, layer, of) {
      if (corners === tone.length) [place, slope, tone, owner] = [more(place), more(slope), more(tone), more(owner)];
      const k = corners++;
      place[k * 3] = x - x0;
      place[k * 3 + 1] = y;
      place[k * 3 + 2] = z - z0;
      const l = 127 / (Math.hypot(nx, ny, nz) || 1);
      slope[k * 4] = Math.round(nx * l);
      slope[k * 4 + 1] = Math.round(ny * l);
      slope[k * 4 + 2] = Math.round(nz * l);
      slope[k * 4 + 3] = layer;
      tone[k] = color;
      owner[k * 2] = of;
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
      owner: owner.slice(0, corners * 2),
      index: corners < 65536 ? new Uint16Array(index.subarray(0, faces * 3)) : index.slice(0, faces * 3),
    }),
  };
}

/**
 * `covers` hear where the ground is hidden (cover.js): the first one by everything, the second only by what stays there
 * when you come close. With `only`, pieces for which it says no are left out.
 */
export function makeNets(covers, only = null) {
  const wanted = pieces.map((piece) => Boolean(piece.net?.place) && (!only || only(piece)));
  const heaps = new Map(); // for when you are close
  const wide = new Map(); // and for far away
  const layers = new Uint8Array(pieces.length + 1);
  let judged = 0;
  let left = pieces.length;
  let marks = new Float64Array(6 * 4096); // triangles that hide the ground, until their piece is done
  let marked = 0; // numbers in there

  /** The close heap for a section of a piece around this place, and the wide one. */
  function open(x, z, size) {
    const [i, j] = [Math.round(x / SQUARE), Math.round(z / SQUARE)];
    const key = size > LARGE ? `large ${heaps.size}` : `${i},${j}`;
    let heap = heaps.get(key);
    if (!heap) {
      heaps.set(key, (heap = makeHeap(i * SQUARE, j * SQUARE, size > LARGE ? 4096 : 2048)));
      heap.number = heaps.size - 1;
      const [a, b] = [Math.round(x / WIDE), Math.round(z / WIDE)];
      const far = `${a},${b}`;
      if (!wide.has(far)) wide.set(far, Object.assign(makeHeap(a * WIDE, b * WIDE, 4096), { parts: [] }));
      heap.wide = wide.get(far);
      heap.wide.parts.push(heap.number);
    }
    return heap;
  }

  /** How many pieces lie below this one at some place. Each of them is drawn a hair above the one before. */
  function layerOf(piece, order) {
    let most = 0;
    for (let z = piece.z0; z <= piece.z1 + 31; z += 32) {
      for (let x = piece.x0; x <= piece.x1 + 31; x += 32) {
        for (const p of near(Math.min(x, piece.x1), Math.min(z, piece.z1)) ?? []) if (p.order < order) most = Math.max(most, layers[p.order]);
      }
    }
    return Math.min(LAYERS, most + 1);
  }

  function one(piece, order) {
    const { soft } = piece.net;
    const sharp = soft && piece.kind === 'ridge'; // only a dune has a crest
    const layer = layers[order];
    let heap = null;
    let low = Infinity;
    let high = -Infinity;
    marked = 0;
    const close = {
      section(x, z, size) {
        heap = open(x, z, size);
      },
      corner(x, y, z, nx, ny, nz, tone) {
        low = Math.min(low, y);
        high = Math.max(high, y);
        return heap.corner(x, y, z, nx, ny, nz, soft && !(sharp && onCrest(x, z, order)) ? tone | SOFT : tone, layer, heap.number);
      },
      face: (a, b, c) => heap.face(a, b, c),
      covers(a, b, c) {
        if (marked === marks.length) {
          const bigger = new Float64Array(marks.length * 2);
          bigger.set(marks);
          marks = bigger;
        }
        marks[marked++] = a.x;
        marks[marked++] = a.z;
        marks[marked++] = b.x;
        marks[marked++] = b.z;
        marks[marked++] = c.x;
        marks[marked++] = c.z;
      },
    };
    const simple = {
      section(x, z, size) {
        heap = open(x, z, size);
      },
      corner: (x, y, z, nx, ny, nz, tone) => heap.wide.corner(x, y, z, nx, ny, nz, tone, layer, heap.number),
      face: (a, b, c) => heap.wide.face(a, b, c),
    };
    weave(piece, order, close, simple, covers[0].hides);
    for (let k = 0; k < marked; k += 6) {
      covers[0].mark(marks[k], marks[k + 1], marks[k + 2], marks[k + 3], marks[k + 4], marks[k + 5]);
      if (!soft) covers[1].mark(marks[k], marks[k + 1], marks[k + 2], marks[k + 3], marks[k + 4], marks[k + 5]);
    }
    const tall = Math.min(high - low, 40);
    if (heap) heap.tall = Math.max(heap.tall, tall), heap.wide.tall = Math.max(heap.wide.tall, tall);
  }

  return {
    heaps, wide,
    /** Work on it until this moment (performance.now()). True when everything is done. */
    work(until) {
      // First find out what is soft, from the first to the last, because each one stands on those before it.
      while (judged < pieces.length) {
        const piece = pieces[judged++];
        if (!wanted[judged - 1]) continue;
        piece.net.soft = isSoft(piece, judged);
        layers[judged] = layerOf(piece, judged);
        if (performance.now() > until) return false;
      }
      // And then the other way round: whoever comes later lies on top, and hides what is below.
      while (left > 0) {
        if (wanted[left - 1]) one(pieces[left - 1], left);
        left--;
        if (performance.now() > until) break;
      }
      return left === 0;
    },
  };
}

/** A heap as a mesh, standing where it belongs. `look` is the paint. */
export function netMesh(heap, look) {
  const { place, slope, tone, owner, index } = heap.lists();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(place, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(slope, 4, true));
  g.setAttribute('tone', new THREE.BufferAttribute(tone, 4, true));
  if (heap.parts) g.setAttribute('owner', new THREE.BufferAttribute(owner, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, look);
  mesh.matrix.makeTranslation(heap.x0, 0, heap.z0);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrixWorld(true);
  mesh.receiveShadow = true;
  mesh.renderOrder = -2; // tracks go straight on top, before anything else
  g.computeBoundingBox();
  const { center, radius } = g.boundingSphere;
  mesh.userData.ball = { x: center.x + heap.x0, y: center.y, z: center.z + heap.z0, r: radius };
  mesh.userData.top = g.boundingBox.max.y;
  mesh.userData.reach = radius + heap.tall * SEEN;
  return mesh;
}
