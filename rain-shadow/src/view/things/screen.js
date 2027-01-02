// The big board at the finish. What it says comes from whoever keeps the words (ui/board.js):
//
//   { title, big, rows: [{ left, right, you }], turn }      `turn` is one higher whenever something else is written there
//
// It is painted into one small picture, and only when `turn` has changed and somebody is close enough to read it.

import * as THREE from 'three/webgpu';
import { cameraPosition, float, fract, mix, positionWorld, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import { point, stand } from './pile.js';

const WIDE = 14.66; // meters
const HIGH = 7.66;
const MIDDLE = 9; // meters over the snow
const AHEAD = 0.40; // of the middle of the frame
const PIXELS = [640, 336];
const READ = 420; // meters
const BULBS = [160, 84]; // small lamps across and up
const FONT = (weight, size) => `${weight} ${size}px Overpass, 'Helvetica Neue', Arial, sans-serif`;
const [CREAM, MUSTARD, TOMATO, DARK] = ['#f6e7c8', '#ffb638', '#ff5436', '#10131a'];

/** `at`: { x, y, z, faces }, the snow under its middle. */
export function makeScreen(at) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = PIXELS;
  const pen = canvas.getContext('2d');
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  const o = stand(at.x, at.y, at.z, at.faces);
  const g = new THREE.BufferGeometry();
  const corner = (t, h) => point(o, AHEAD, MIDDLE + h * HIGH, t * WIDE);
  // Seen from in front, left is on the board's right hand.
  g.setAttribute('position', new THREE.Float32BufferAttribute([...corner(0.5, -0.5), ...corner(-0.5, -0.5), ...corner(-0.5, 0.5), ...corner(0.5, 0.5)], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([...o.f, ...o.f, ...o.f, ...o.f], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.45 });
  look.colorNode = vec3(0.012, 0.013, 0.016);
  // From close by you see the single lamps it is made of.
  const bulb = fract(uv().mul(vec2(...BULBS))).sub(0.5).length();
  const close = smoothstep(60, 14, positionWorld.distance(cameraPosition));
  look.emissiveNode = texture(picture).rgb.mul(mix(float(1), smoothstep(0.52, 0.26, bulb).mul(1.9), close)).mul(1.9);
  const mesh = new THREE.Mesh(g, look);
  mesh.name = 'the big board';
  let turn = -1;

  function text(words, x, y, size, color, align = 'left', room = 600, weight = 800) {
    pen.fillStyle = color;
    pen.textAlign = align;
    do pen.font = FONT(weight, size);
    while (pen.measureText(words).width > room && --size > 12);
    pen.fillText(words, x, y, room);
  }

  function paint({ title, big, rows }) {
    const [w, h] = PIXELS;
    const many = rows.filter((r) => r.left || r.right).length;
    pen.fillStyle = DARK;
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = TOMATO;
    pen.fillRect(0, 0, w, 50);
    pen.textBaseline = 'middle';
    text(title, 20, 28, 32, CREAM, 'left', w - 40);
    // Few lines: a huge number and the rest small below it. The table of eight needs all the room there is.
    const table = many > 5;
    const from = table ? 104 : 214;
    text(big, w / 2, table ? 78 : 134, table ? 38 : 124, MUSTARD, 'center', w - 40);
    const each = (h - from - 8) / Math.max(many, table ? 8 : 3);
    let y = from + each / 2;
    for (const r of rows) {
      if (!r.left && !r.right) continue;
      if (r.you) {
        pen.fillStyle = '#3a2410';
        pen.fillRect(10, y - each / 2 + 1, w - 20, each - 2);
      }
      const size = Math.min(30, each * 0.84);
      text(r.left, 22, y + 2, size, r.you ? MUSTARD : CREAM, 'left', w * 0.6, r.you ? 800 : 600);
      text(r.right, w - 22, y + 2, size, r.you ? MUSTARD : CREAM, 'right', w * 0.42, 800);
      y += each;
    }
    picture.needsUpdate = true;
  }

  const empty = { title: 'The Bake-Off', big: 'Ready', rows: [], turn: 0 };
  paint(empty);
  return {
    mesh,
    /** `eye` is the camera, `read()` answers what should be there. */
    update(eye, read) {
      if (!read || Math.hypot(eye.x - at.x, eye.z - at.z) > READ) return;
      const now = read();
      if (!now || now.turn === turn) return;
      turn = now.turn;
      paint(now);
    },
  };
}
