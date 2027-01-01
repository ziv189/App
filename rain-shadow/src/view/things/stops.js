// The fourteen stops (p.30): seven huts with a stove on the snow side, seven shade sails on poles on the sand side.
// "Smoke on the snow side, flags on the sand side" is how you find your way, so both can be seen from further than a
// kilometer: what is far away gets a little bigger than it really is.
//
// Smoke drifts east and sails fly west, because that is where the wind goes on either side (p.28).

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, clamp, color, length, max, mix, mx_noise_float, normalize,
  positionGeometry, screenSize, sin, smoothstep, transformNormalToView, uniform, varying, vec2, vec3,
} from 'three/tsl';
import * as W from '../../sim/world.js';
import { HUT } from '../../sim/land/things.js';
import { point, stand, TONES } from './pile.js';

const SMOKE = { high: 62, drift: 17, steps: 16 };
const POLE = 13.5; // meters
const FLAG = { long: 5.2, wide: 1.9, steps: 9 };

export const clock = uniform(0);

/** Meters to one pixel, here. */
const pixelAt = (p) => length(cameraPosition.sub(p)).mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));

// --------------------------------------------------------------------------------------- stoves

/** A hut with a meter of old snow on its roof. Its walls and its roof are a block you can land on (regions/lifts.js). */
export function drawHut(pile, s) {
  const o = stand(s.x, s.y, s.z, s.faces);
  const l = HUT.long / 2 + 0.03;
  const w = HUT.wide / 2 + 0.03;
  const eaves = HUT.high + 0.01;
  const rise = Math.tan((HUT.gable * Math.PI) / 180);
  const top = eaves + w * rise;
  let low = -0.3;
  for (const a of [-l, l]) for (const t of [-w, w]) low = Math.min(low, W.height(o.x + o.f[0] * a + o.r[0] * t, o.z + o.f[2] * a + o.r[2] * t) - s.y - 0.2);
  pile.box(o, -l, l, low, eaves, -w, w, 'wall');
  const p = (a, h, t) => point(o, a, h, t);
  pile.panel([p(l, eaves, -w), p(l, eaves, w), p(l, top, 0)], 'wall', o.f);
  pile.panel([p(-l, eaves, -w), p(-l, eaves, w), p(-l, top, 0)], 'wall', o.f.map((v) => -v));
  // The roof: dark boards that stand over the walls, and snow on them.
  const over = 0.4;
  for (const t of [-1, 1]) {
    const edge = (a, h, k) => p(a, eaves + h - over * rise * k, t * (w + over * k));
    const n = [0, 1, 2].map((i) => o.r[i] * t * rise + o.u[i]);
    const size = Math.hypot(...n);
    const up = n.map((v) => v / size);
    const a = l + over;
    pile.panel([edge(-a, 0.03, 1), edge(a, 0.03, 1), p(a, top + 0.03, 0), p(-a, top + 0.03, 0)], 'snow', up);
    pile.panel([edge(-a, -0.1, 1), edge(a, -0.1, 1), p(a, top - 0.1, 0), p(-a, top - 0.1, 0)], 'dark', up.map((v) => -v));
    pile.panel([edge(-a, -0.1, 1), edge(a, -0.1, 1), edge(a, 0.03, 1), edge(-a, 0.03, 1)], 'dark', o.r.map((v) => v * t));
    for (const e of [-1, 1]) pile.panel([edge(a * e, -0.1, 1), edge(a * e, 0.03, 1), p(a * e, top + 0.03, 0), p(a * e, top - 0.1, 0)], 'dark', o.f.map((v) => v * e));
  }
  // A door you can find in a storm, and two windows with light in them.
  const sill = Math.max(low + 0.2, W.height(...level(p(l, 0, -0.7))) - s.y);
  pile.box(o, l, l + 0.05, sill, sill + 2.05, -1.25, -0.15, 'dark');
  pile.box(o, l + 0.02, l + 0.08, sill, sill + 1.95, -1.17, -0.23, 'orange');
  pile.box(o, l, l + 0.06, 1.05, 1.75, 0.45, 1.3, 'orange');
  for (const t of [-1, 1]) pile.box(o, -0.5, 0.5, 1.05, 1.75, t > 0 ? w : -w - 0.05, t > 0 ? w + 0.05 : -w, 'orange');
  const c = chimney(s);
  pile.box(c, -0.26, 0.26, -1.9, 0, -0.26, 0.26, 'dark');
  pile.box(c, -0.33, 0.33, -0.12, 0.02, -0.33, 0.33, 'snow', true);
  // Wood for the winter, and somewhere to lean your skis.
  for (let i = 0; i < 3; i++) pile.box(o, -l + 0.35, -l + 1.5, low + 0.3, 0.45 + i * 0.3, w + 0.05 + i * 0.01, w + 0.5 - i * 0.07, i % 2 ? 'wood' : 'end');
  const rack = W.height(...level(p(l - 0.2, 0, w + 0.9))) - s.y;
  pile.box(o, l - 0.25, l - 0.17, rack + 0.95, rack + 1.03, w + 0.1, w + 1.7, 'wood');
  for (const t of [0.15, 1.65]) pile.box(o, l - 0.25, l - 0.17, rack - 0.2, rack + 1, w + t - 0.04, w + t + 0.04, 'wood');
  for (const t of [0.4, 0.55, 0.95, 1.1]) pile.box(stand(...p(l - 0.1, rack, w + t), s.faces, 9), -0.01, 0.01, -0.1, 1.78, -0.05, 0.05, 'rail');
}

const level = ([x, , z]) => [x, z];

/** The top of the chimney. */
function chimney(s) {
  const o = stand(s.x, s.y, s.z, s.faces);
  const top = HUT.high + (HUT.wide / 2) * Math.tan((HUT.gable * Math.PI) / 180) + 0.95;
  return stand(...point(o, -HUT.long / 2 + 1.1, top, -0.75), s.faces);
}

/** One column of smoke out of every chimney, as ribbons that turn to you. */
export function makeSmoke(stoves) {
  if (!stoves.length) return null;
  const places = [];
  const puffs = [];
  const index = [];
  stoves.forEach((s, n) => {
    const c = chimney(s);
    for (let i = 0; i <= SMOKE.steps; i++) {
      const up = (i / SMOKE.steps) ** 1.25; // closer together at the foot, where it bends most
      for (const side of [-1, 1]) {
        places.push(c.x, c.y, c.z);
        puffs.push(up, side, n * 1.7);
      }
      const k = places.length / 3 - 4;
      if (i) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  g.setAttribute('puff', new THREE.Float32BufferAttribute(puffs, 3));
  g.setIndex(index);

  const puff = attribute('puff', 'vec3');
  const up = puff.x;
  const look = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  look.positionNode = Fn(() => {
    const t = clock.mul(0.55).add(puff.z);
    const sway = sin(up.mul(7).sub(t)).mul(up).mul(2.4);
    const at = positionGeometry.add(vec3(up.pow(1.5).mul(SMOKE.drift).add(sway), up.mul(SMOKE.high), sin(up.mul(5).sub(t.mul(0.8)).add(1)).mul(up).mul(3))).toVar();
    const away = cameraPosition.sub(at).xz;
    const side = vec2(away.y, away.x.negate()).div(length(away).add(0.01));
    const wide = max(up.pow(0.75).mul(2.3).add(0.16), pixelAt(at).mul(1.1));
    return at.add(vec3(side.x, 0, side.y).mul(puff.y).mul(wide));
  })();
  const billow = mx_noise_float(vec3(puff.y.mul(0.9), up.mul(15).sub(clock.mul(0.6)), puff.z)).mul(0.5).add(0.5);
  const edge = smoothstep(1, 0.25, abs(puff.y).add(billow.mul(0.45).mul(smoothstep(0, 0.2, up))));
  // The stove glows on it. Close by that is a spark over the chimney, from far away it is what you look for.
  const glow = mix(0.018, 0.3, smoothstep(0.25, 1.2, varying(pixelAt(positionGeometry))));
  look.colorNode = mix(color(TONES.orange), color(0x9aa4ae), smoothstep(0, glow, up)); // a little darker than the sky, or nobody would find it
  look.opacityNode = edge.mul(smoothstep(1, 0.3, up)).mul(mix(0.8, 0.45, up));
  const mesh = new THREE.Mesh(g, look);
  mesh.name = 'smoke';
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------------------- sails

/** What belongs to a sail besides its poles, which are posts like any other: a bench in the shade, and two tight lines. */
export function drawBench(pile, s, line) {
  const at = point(stand(s.x, s.y, s.z, s.faces), 2.9, 0, 0);
  const o = stand(at[0], W.height(at[0], at[2]), at[2], s.faces);
  pile.box(o, -0.2, 0.2, 0.42, 0.48, -1.2, 1.2, 'wood', true);
  for (const t of [-0.9, 0.9]) pile.box(o, -0.14, 0.14, -0.3, 0.42, t - 0.05, t + 0.05, 'wood');
  for (const [x, y, z] of s.tied.slice(1)) {
    const far = x + (x - s.x) * 0.35;
    const off = z + (z - s.z) * 0.35;
    line([[x, y, z], [far, W.height(far, off), off]], 0.02, 'dark');
  }
}

/** All cloth on the sand side: seven sails and seven flags, moved by the wind. */
export function makeCloth(sails) {
  if (!sails.length) return null;
  const places = [];
  const cloth = []; // flag: how far along it, to which side, 1, which one. Sail: how loose it hangs, 0, 0, which one
  const index = [];
  sails.forEach((s, n) => {
    const first = places.length / 3;
    for (let i = 0; i <= FLAG.steps; i++) {
      for (const side of [-1, 1]) {
        places.push(s.x, s.y + POLE - FLAG.wide * 0.55, s.z);
        cloth.push(i / FLAG.steps, side, 1, n);
      }
      const k = first + i * 2;
      if (i) index.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    const [a, b, c] = s.tied;
    const N = 6;
    const at = {};
    for (let i = 0; i <= N; i++) {
      for (let j = 0; i + j <= N; j++) {
        const [u, v, w] = [1 - (i + j) / N, i / N, j / N];
        at[`${i},${j}`] = places.length / 3;
        // Its edges are cut hollow, as sails are, so that they stay tight.
        const hollow = (u * v + v * w + w * u) * 0.34 - u * v * w * 1.5;
        const m = [0, 1, 2].map((q) => (a[q] + b[q] + c[q]) / 3);
        places.push(...[0, 1, 2].map((q) => a[q] * u + b[q] * v + c[q] * w).map((p, q) => p + (m[q] - p) * hollow));
        cloth.push(u * v * w * 27, 0, 0, n);
      }
    }
    for (let i = 0; i < N; i++) {
      for (let j = 0; i + j < N; j++) {
        index.push(at[`${i},${j}`], at[`${i + 1},${j}`], at[`${i},${j + 1}`]);
        if (i + j < N - 1) index.push(at[`${i + 1},${j}`], at[`${i + 1},${j + 1}`], at[`${i},${j + 1}`]);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  g.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 4));
  g.setIndex(index);

  const c = attribute('cloth', 'vec4');
  const wave = sin(c.x.mul(6.5).sub(clock.mul(5.2)).add(c.w.mul(2.1))).mul(c.x).toVar();
  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, side: THREE.DoubleSide });
  look.positionNode = Fn(() => {
    const grow = clamp(pixelAt(positionGeometry).mul(8), 1, 5); // a flag is never smaller than a few pixels
    const tip = c.x.mul(0.45).oneMinus();
    const flag = vec3(
      c.x.mul(-FLAG.long), c.y.mul(tip).mul(FLAG.wide / 2).sub(c.x.mul(c.x).mul(0.5)).add(wave.mul(0.12)),
      wave.mul(0.55),
    ).mul(grow);
    const sail = vec3(0, c.x.mul(sin(clock.mul(1.7).add(c.w))).mul(0.1).sub(c.x.mul(0.25)), 0);
    return positionGeometry.add(mix(sail, flag, c.z));
  })();
  look.normalNode = transformNormalToView(normalize(varying(mix(vec3(0, 1, 0), vec3(wave.mul(0.5), 0.45, 1), c.z))));
  look.colorNode = color(TONES.pink);
  const mesh = new THREE.Mesh(g, look);
  mesh.name = 'cloth';
  mesh.frustumCulled = false;
  return mesh;
}
