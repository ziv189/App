// How often clouds of snow paint the same pixel, for every frame of a few moments that throw a lot of it. Big soft pictures
// are what costs most on a graphics chip, and the spray has 1.5 ms. So look here after changing how much flies.
//
//   node tools/overdraw.mjs
//
// It needs no graphics chip: this is the real game, and the clouds are laid over a coarse screen the way puffs.js draws
// them. One layer of cloud over the whole picture is about 2.3 million samples at 1920 by 1200. Up to 3 on average and 5 in
// the worst frame are fine.

import { list, loosen } from '../src/view/real/loose.js';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { makePlay } from '../src/play.js';
import * as W from '../src/sim/world.js';
import { FILMS } from '../src/view/spray/puffs.js';
import { bots } from '../test/bots.js';

const stick = (from, x, y) => (pad, s, m, t) => {
  if (t < from) return;
  pad.lx = x;
  pad.ly = y;
};
const MOMENTS = [
  { name: 'a hard stop', at: [-60, 0, 15], hands: stick(0.1, 0.8, -1), lasts: 2.2 },
  { name: 'a carve on the run', at: [-60, 0, 14], hands: stick(0, 0.8, 0), lasts: 2.4 },
  { name: 'turns in powder', at: [-90, -24, 12], hands: (pad, s, m, t) => (pad.lx = Math.sin(t * 3.5) * 0.8), lasts: 2.4 },
  { name: 'the jump, and its landing', hands: bots.hit({}), lasts: 8 },
  { name: 'a spruce lets go', at: [-79, 12, 6], hands: () => {}, lasts: 2.5, when: [0.2, 'brush', -90.54, 4.2, 14.31] },
];
const WIDE = 96;
const HIGH = 60;
const SIDES = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);

const notes = {};
for (const name in FILMS) {
  const { half } = await loosen(JSON.parse(readFileSync(new URL(`../public/real/puff_${name}.json`, import.meta.url), 'utf8')));
  notes[name] = Array.from(list(half, Uint16Array), (v) => THREE.DataUtils.fromHalfFloat(v));
}

globalThis.innerWidth = 1920;
globalThis.innerHeight = 1200;
globalThis.devicePixelRatio = 1;
const nothing = () => {};
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(88, 1.6, 0.08, 12000);
const play = makePlay({ scene, camera, setMood: nothing, follow: nothing, keepSharp: nothing, renderer: { setDrawingBufferSize: nothing, compute: nothing } });
play.fit();
const clouds = scene.children.filter((o) => o.name.startsWith('puffs ')).map((o) => [o.name.slice(6), o.geometry.getAttribute('born').data]);
const grains = scene.children.find((o) => o.name === 'grains').geometry.getAttribute('born').data;
const there = ({ array: a, stride }, now, each) => {
  for (let i = 0; i < a.length; i += stride) if (a[i + 7] > 0 && now >= a[i + 3] && now < a[i + 3] + a[i + 7]) each?.(a, i, now - a[i + 3]);
};
const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const at = new THREE.Vector3();
const layers = new Uint16Array(WIDE * HIGH);

/** Lays all clouds over the screen. Answers the layers on average and at the worst spot, and how many clouds that were. */
function lay(now) {
  layers.fill(0);
  let sum = 0;
  let many = 0;
  const f = camera.projectionMatrix.elements[5];
  const wide = camera.aspect;
  camera.updateMatrixWorld();
  for (const [name, data] of clouds) {
    there(data, now, (d, i, age) => {
      many++;
      const part = age / d[i + 7];
      const drag = Math.abs(d[i + 19]);
      const far = (1 - Math.exp(-drag * age)) / drag;
      const goes = (k, end) => d[i + k] + (d[i + 4 + k] - end) * far + end * age;
      at.set(goes(0, d[i + 16]), goes(1, -d[i + 17]), goes(2, d[i + 18])).applyMatrix4(camera.matrixWorldInverse);
      const note = (k) => notes[name][Math.min(34, Math.floor(part * 35)) * 12 + k];
      if (d[i + 10] * ramp(part, 1, 0.35) * ramp(-at.z, 0.3, 1.1) * ramp((d[i + 8] * note(3)) / Math.max(-at.z, 0.01), 0.75, 0.3) < 0.02) return;
      const k = (f * d[i + 8]) / -at.z;
      const [x, y] = [(at.x * f) / -at.z, (at.y * f) / -at.z];
      const [c, s] = [Math.cos(d[i + 9]), Math.sin(d[i + 9])];
      const reach = SIDES.map((_, m) => Math.max(note(4 + m), note(16 + m)) * k);
      const most = Math.max(...reach) * 1.09;
      for (let v = Math.max(0, Math.floor(((1 - y - most) / 2) * HIGH)); v < Math.min(HIGH, ((1 - y + most) / 2) * HIGH); v++) {
        for (let u = Math.max(0, Math.floor((((x - most) / wide + 1) / 2) * WIDE)); u < Math.min(WIDE, (((x + most) / wide + 1) / 2) * WIDE); u++) {
          const px = (((u + 0.5) / WIDE) * 2 - 1) * wide - x;
          const py = 1 - ((v + 0.5) / HIGH) * 2 - y;
          if (SIDES.some(([a, b], m) => (px * c + py * s) * a + (py * c - px * s) * b > reach[m])) continue;
          layers[v * WIDE + u]++;
          sum++;
        }
      }
    });
  }
  return { mean: sum / layers.length, most: Math.max(...layers), many };
}

for (const { name, at: from, hands, lasts, when } of MOMENTS) {
  play.skier.help = 'session';
  play.place('pour');
  play.clear();
  if (from) {
    play.skier.stand(from[0], from[1], -1, 0);
    play.skier.roll(-from[2], 0, 0);
    play.settle();
  }
  const memory = {};
  let worst = { mean: 0, most: 0, many: 0 };
  let sum = 0;
  let busy = 0; // frames with a cloud in them
  let bits = 0;
  for (let n = 1; n <= lasts * 60; n++) {
    for (const k in play.pad) play.pad[k] = 0;
    hands(play.pad, play.skier, memory, n / 60);
    if (when && n === Math.round(when[0] * 60)) play.skier.on(when[1], when[2], W.height(when[2], when[4]) + when[3], when[4]);
    play.advance(1 / 60);
    play.show(1 / 60);
    const now = lay(n / 60);
    sum += now.mean;
    if (now.many > 0) busy++;
    if (now.mean > worst.mean) worst = now;
    let flying = 0;
    there(grains, n / 60, () => flying++);
    bits = Math.max(bits, flying);
  }
  console.log(`${name}: ${(sum / busy).toFixed(1)} layers on average, ${worst.mean.toFixed(1)} in the worst frame (${worst.most} at its worst spot, ${worst.many} clouds), up to ${bits} grains`);
}
process.exit(0);
