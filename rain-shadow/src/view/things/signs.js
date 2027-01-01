// Wooden boards with a name on them, like the ones people leave for strangers (p.69): two posts, a board, and the same
// words on both sides. All words are in one picture, which is drawn once, as soon as the letters have arrived.

import * as THREE from 'three/webgpu';
import { color, mix, texture, uv } from 'three/tsl';
import { point, stand, TONES } from './pile.js';

const WIDE = 1.9; // meters
const HIGH = 0.52;
const LOW = 1.25; // of the board over the snow
const CELL = { w: 380, h: 104 }; // pixels for one board: sharp from two meters away
const ACROSS = 5;
const FONT = (weight, size) => `${weight} ${size}px Overpass, 'Helvetica Neue', Arial, sans-serif`;

/** Posts and boards go on the piles they stand on, the words come back as one mesh. */
export function makeSigns(signs, pileAt) {
  if (!signs.length) return null;
  const rows = Math.ceil(signs.length / ACROSS);
  const width = CELL.w * ACROSS;
  const height = CELL.h * rows;
  const places = [];
  const ways = [];
  const spots = [];
  const index = [];
  signs.forEach((s, i) => {
    const o = stand(s.x, s.y, s.z, s.faces);
    const pile = pileAt(s.x, s.z);
    for (const t of [-0.72, 0.72]) pile.box(o, -0.045, 0.045, -0.5, LOW + HIGH + 0.06, t - 0.045, t + 0.045, 'wood');
    pile.box(o, 0.045, 0.085, LOW, LOW + HIGH, -WIDE / 2, WIDE / 2, 'wood', true);
    pile.box(o, -0.085, -0.045, LOW, LOW + HIGH, -WIDE / 2, WIDE / 2, 'wood', true);
    const u0 = (i % ACROSS) / ACROSS;
    const v0 = Math.floor(i / ACROSS) / rows;
    for (const side of [1, -1]) {
      const first = places.length / 3;
      for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        // Seen from in front, left is on the board's right hand.
        places.push(...point(o, side * 0.089, LOW + 0.015 + (HIGH - 0.03) * (1 - y), side * (0.5 - x) * (WIDE - 0.03)));
        ways.push(o.f[0] * side * 127, 0, o.f[2] * side * 127, 0);
        spots.push(u0 + x / ACROSS, v0 + y / rows);
      }
      index.push(first, first + 3, first + 2, first, first + 2, first + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(ways, Math.round), 4, true));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2));
  g.setIndex(index);
  g.computeBoundingSphere();

  const ink = new THREE.DataTexture(new Uint8Array(width * height), width, height, THREE.RedFormat);
  ink.minFilter = THREE.LinearMipmapLinearFilter;
  ink.magFilter = THREE.LinearFilter;
  ink.generateMipmaps = true;
  ink.anisotropy = 4;
  ink.unpackAlignment = 1;
  ink.needsUpdate = true;
  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  look.colorNode = mix(color(TONES.board), color(0x15181b), texture(ink, uv()).r);
  const mesh = new THREE.Mesh(g, look);
  mesh.name = 'signs';
  mesh.ready = write(signs, ink, width, height);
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
}
