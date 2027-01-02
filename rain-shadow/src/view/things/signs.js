// Wooden boards with a name on them, like the ones people leave for strangers (p.69): two posts, a board, and the same
// words on both sides, cut into the wood and painted white a few winters ago. All words are in one picture, which is drawn
// once, as soon as the letters have arrived. Close by the board is a model (art/things_park.py), from further away a simple one.

import * as THREE from 'three/webgpu';
import { attribute, cameraViewMatrix, mix, normalize, saturate, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { letGo } from '../real/files.js';
import { put } from '../real/things-kit.js';
import { sheet } from '../real/things-look.js';
import { point, stand } from './pile.js';

const WIDE = 1.9; // meters
const HIGH = 0.52;
const LOW = 1.25; // of the board over the snow
const CELL = { w: 380, h: 104 }; // pixels for one board: sharp from two meters away
const ACROSS = 5;
const DEEP = 1.5; // how steep the walls of the letters look
const FONT = (weight, size) => `${weight} ${size}px Overpass, 'Helvetica Neue', Arial, sans-serif`;

/** Posts and boards go on the piles they stand on, the words come back as one mesh. `on(sign, simple, fine)` draws both versions. */
export function makeSigns(signs, on, height) {
  if (!signs.length) return null;
  const rows = Math.ceil(signs.length / ACROSS);
  const width = CELL.w * ACROSS;
  const tall = CELL.h * rows;
  const places = [];
  const ways = [];
  const asides = [];
  const spots = [];
  const index = [];
  signs.forEach((s, i) => {
    const o = stand(s.x, s.y, s.z, s.faces);
    on(s, (pile) => {
      for (const t of [-0.72, 0.72]) pile.box(o, -0.045, 0.045, -0.5, LOW + HIGH + 0.06, t - 0.045, t + 0.045, 'wood');
      pile.box(o, 0.045, 0.085, LOW, LOW + HIGH, -WIDE / 2, WIDE / 2, 'wood', true);
      pile.box(o, -0.085, -0.045, LOW, LOW + HIGH, -WIDE / 2, WIDE / 2, 'wood', true);
    }, (pile) => put(pile, 'sign', stand(...point(o, 0.085, 0, 0), s.faces), { height }));
    const u0 = (i % ACROSS) / ACROSS;
    const v0 = Math.floor(i / ACROSS) / rows;
    for (const side of [1, -1]) {
      const first = places.length / 3;
      for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        // Seen from in front, left is on the board's right hand.
        places.push(...point(o, side * 0.0865, LOW + 0.015 + (HIGH - 0.03) * (1 - y), side * (0.5 - x) * (WIDE - 0.03)));
        ways.push(o.f[0] * side * 127, 0, o.f[2] * side * 127, 0);
        asides.push(-o.r[0] * side * 127, 0, -o.r[2] * side * 127, 0);
        spots.push(u0 + x / ACROSS, v0 + y / rows);
      }
      index.push(first, first + 3, first + 2, first, first + 2, first + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(ways, Math.round), 4, true));
  g.setAttribute('aside', new THREE.BufferAttribute(Int8Array.from(asides, Math.round), 4, true));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2));
  g.setIndex(index);
  g.computeBoundingSphere();

  const ink = new THREE.DataTexture(new Uint8Array(width * tall), width, tall, THREE.RedFormat);
  ink.minFilter = THREE.LinearMipmapLinearFilter;
  ink.magFilter = THREE.LinearFilter;
  ink.generateMipmaps = true;
  ink.anisotropy = 4;
  ink.unpackAlignment = 1;
  ink.needsUpdate = true;
  // Only the letters are drawn: the wood between them is the board's own. Their walls catch a little light from the sky.
  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.75 });
  const at = uv();
  const [x, y] = [1.2 / width, 1.2 / tall];
  const read = (dx, dy) => texture(ink, at.add(vec2(dx, dy))).r;
  const cut = vec2(read(-x, 0).sub(read(x, 0)), read(0, -y).sub(read(0, y))).toVar(); // the way the walls of a letter look, right and down
  const way = normalize(attribute('normal', 'vec3').add(attribute('aside', 'vec3').mul(cut.x.negate().mul(DEEP))).add(vec3(0, 1, 0).mul(cut.y.mul(DEEP))));
  look.normalNode = normalize(cameraViewMatrix.mul(vec4(way, 0)).xyz);
  const spot = at.mul(vec2(ACROSS * WIDE, rows * HIGH)); // meters
  const holds = sheet('paint', spot.div(1.1)).color.a.mul(2).sub(1).toVar(); // how well the paint holds here
  const dirt = sheet('wood', spot).color.g;
  const left = smoothstep(0.24, 0.36, holds);
  const wall = saturate(cut.length().mul(0.9));
  look.colorNode = mix(vec3(0.66, 0.63, 0.55).mul(dirt.mul(0.9).add(0.55)), vec3(0.05, 0.036, 0.026), wall.mul(0.55));
  look.opacityNode = smoothstep(0.35, 0.65, read(0, 0)).mul(mix(0.28, 1, left));
  // Blended, but in the queue of solid things, so the air lies over it like over everything else.
  look.transparent = false;
  look.depthWrite = false;
  look.blending = THREE.CustomBlending;
  look.blendSrc = THREE.SrcAlphaFactor;
  look.blendDst = THREE.OneMinusSrcAlphaFactor;
  look.blendSrcAlpha = THREE.ZeroFactor;
  look.blendDstAlpha = THREE.OneFactor;
  look.polygonOffset = true;
  look.polygonOffsetFactor = -1;
  look.polygonOffsetUnits = -4;
  const mesh = new THREE.Mesh(g, look);
  mesh.name = 'signs';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1; // after the boards
  mesh.ready = write(signs, ink, width, tall);
  return mesh;
}

/** The picture with all the words. */
async function write(signs, ink, width, height) {
  if (typeof document === 'undefined') return; // counting triangles without a browser
  const { fonts } = document;
  await Promise.allSettled([fonts?.load(FONT(800, 60)), fonts?.load(FONT(600, 60))]);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = '#fff';
  pen.textBaseline = 'middle';
  const middle = CELL.h / 2 + 4;
  signs.forEach(({ text, number }, i) => {
    const x = (i % ACROSS) * CELL.w;
    const y = Math.floor(i / ACROSS) * CELL.h;
    const room = 16;
    let from = x + room;
    if (number) {
      pen.textAlign = 'left';
      pen.font = FONT(800, 66);
      pen.fillText(String(number), from, y + middle);
      from += pen.measureText(String(number)).width + 15;
      pen.fillRect(from, y + 20, 4, CELL.h - 40);
      from += 17;
    }
    const wide = x + CELL.w - room - from;
    let size = 56;
    do pen.font = FONT(number ? 600 : 800, size);
    while (pen.measureText(text).width > wide && --size > 20);
    pen.textAlign = number ? 'left' : 'center';
    pen.fillText(text, number ? from : from + wide / 2, y + middle, wide);
  });
  const { data } = pen.getImageData(0, 0, width, height);
  for (let i = 0; i < ink.image.data.length; i++) ink.image.data[i] = data[i * 4];
  ink.needsUpdate = true;
  letGo(ink);
}
