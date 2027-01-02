// The fourteen stops (p.30): seven huts with a stove on the snow side, seven shade sails on poles on the sand side.
// "Smoke on the snow side, flags on the sand side" is how you find your way, so both can be seen from further than a
// kilometer: what is far away gets a little bigger than it really is.
//
// Smoke drifts east and sails fly west, because that is where the wind goes on either side (p.28).

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, clamp, color, length, max, mix, mx_noise_float, normalize,
  positionGeometry, positionWorld, screenSize, sin, smoothstep, transformNormalToView, uniform, varying, vec2, vec3,
} from 'three/tsl';
import * as W from '../../sim/world.js';
import { pieces } from '../../sim/land/pieces.js';
import { HUT } from '../../sim/land/things.js';
import { SKY, SUN, TO_SUN } from '../real/light.js';
import { put } from '../real/things-kit.js';
import { point, stand, TONES } from './pile.js';

const SMOKE = { high: 62, drift: 21, steps: 22 };
const POLE = 13.5; // meters
const FLAG = { long: 5.2, wide: 1.9, steps: 9 };

export const clock = uniform(0);

/** Meters to one pixel, here. */
const pixelAt = (p) => length(cameraPosition.sub(p)).mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));

// --------------------------------------------------------------------------------------- stoves

const blocks = new Map();
/** The height everything about a hut is counted from: its eaves are HUT.high above it. That is where its roof can be landed on. */
export function levelOf(s) {
  if (!blocks.has(s)) {
    const p = pieces.find((q) => q.name === 'hut' && Math.hypot(q.frame.x - s.x, q.frame.z - s.z) < 1);
    blocks.set(s, p ? p.y - HUT.high : s.y);
  }
  return blocks.get(s);
}

const DEEP = 0.43; // meters of snow on the boards of the roof. Its top is what you land on
const OUT = { long: 0.6, wide: 0.55 }; // how far the roof stands over the block
const RISE = Math.tan((HUT.gable * Math.PI) / 180);

/** A hut from far away: walls, a roof with half a meter of snow on it, a door, a window with light in it. Close by it is a model (art/things_hut.py). */
export function drawHut(pile, s) {
  const o = stand(s.x, levelOf(s), s.z, s.faces);
  const l = HUT.long / 2 + 0.1;
  const w = HUT.wide / 2 + 0.1;
  const snow = (t) => HUT.high + RISE * (HUT.wide / 2 - Math.abs(t)) + 0.015; // the top of the snow, t meters from the ridge
  const eaves = snow(w) - DEEP;
  const top = snow(0) - DEEP;
  const low = -1.1;
  pile.box(o, -l, l, low, eaves, -w, w, 'wall');
  const p = (a, h, t) => point(o, a, h, t);
  pile.panel([p(l, eaves, -w), p(l, eaves, w), p(l, top, 0)], 'wall', o.f);
  pile.panel([p(-l, eaves, -w), p(-l, eaves, w), p(-l, top, 0)], 'wall', o.f.map((v) => -v));
  const a = HUT.long / 2 + OUT.long;
  const e = HUT.wide / 2 + OUT.wide;
  for (const t of [-1, 1]) {
    const n = [0, 1, 2].map((i) => o.r[i] * t * RISE + o.u[i]);
    const size = Math.hypot(...n);
    const up = n.map((v) => v / size);
    const at = (long, wide, down) => p(long, snow(wide) - down, t * wide);
    // The edge of the snow is round: two strips more than a slab.
    pile.panel([at(-a + 0.2, e - 0.25, 0), at(a - 0.2, e - 0.25, 0), at(a - 0.2, 0, 0), at(-a + 0.2, 0, 0)], 'snow', up);
    pile.panel([at(-a, e, DEEP * 0.55), at(a, e, DEEP * 0.55), at(a - 0.2, e - 0.25, 0), at(-a + 0.2, e - 0.25, 0)], 'snow', o.r.map((v, i) => (v * t + o.u[i]) / 1.41));
    pile.panel([at(-a, e, DEEP), at(a, e, DEEP), at(a, e, DEEP * 0.55), at(-a, e, DEEP * 0.55)], 'snow', o.r.map((v) => v * t));
    pile.panel([at(-a, e, DEEP + 0.1), at(a, e, DEEP + 0.1), at(a, 0, DEEP + 0.1), at(-a, 0, DEEP + 0.1)], 'dark', up.map((v) => -v));
    pile.panel([at(-a, e, DEEP + 0.13), at(a, e, DEEP + 0.13), at(a, e, DEEP), at(-a, e, DEEP)], 'wall', o.r.map((v) => v * t));
    for (const k of [-1, 1]) {
      const f = o.f.map((v) => v * k);
      pile.panel([at(a * k, e, DEEP + 0.15), at(a * k, e, DEEP), at(a * k, 0, DEEP), at(a * k, 0, DEEP + 0.15)], 'wall', f);
      pile.panel([at(a * k, e, DEEP), at(a * k, e, DEEP * 0.55), at((a - 0.2) * k, e - 0.25, 0), at((a - 0.2) * k, 0, 0), at(a * k, 0, DEEP * 0.5), at(a * k, 0, DEEP)], 'snow', f);
    }
  }
  pile.box(o, l, l + 0.05, -0.25, 1.75, -1.2, -0.2, 'panel');
  pile.box(o, l, l + 0.05, 0.83, 1.38, 0.45, 1.29, 'orange');
  for (const t of [-1, 1]) pile.box(o, -0.42, 0.42, 0.83, 1.38, t > 0 ? w : -w - 0.05, t > 0 ? w + 0.05 : -w, 'orange');
  const c = chimney(s);
  pile.pole([c.x, c.y - 1.9, c.z], [c.x, c.y, c.z], 0.09, 'dark', 7);
}

/** What belongs to a hut when you stand in front of it: [model, to the right, ahead of its middle, turned]. Each stands on the ground there. */
const AROUND = [['hutstep', -0.7, 2.63, 0], ['hutbench', 0.95, 2.89, 0], ['hutwood', 2.15, -1.35, 90], ['hutskis', 1.72, 2.62, 0]];

/** The model, and the snow that lies against its walls. */
export function drawHutNear(pile, s, height, bank) {
  const o = stand(s.x, levelOf(s), s.z, s.faces);
  put(pile, 'hut', o);
  for (const [name, right, ahead, turn] of AROUND) {
    const [x, , z] = point(o, ahead, 0, right);
    put(pile, name, stand(x, height(x, z), z, s.faces + turn), { height });
  }
  const along = (points) => points.map(([a, t]) => { const [x, , z] = point(o, a, 0, t); return [x, height(x, z), z]; });
  const [l, w] = [HUT.long / 2 + 0.13, HUT.wide / 2 + 0.13];
  bank(pile, along([[-l, -w], [l, -w]]), -1, { high: 0.3, wide: 0.9, seed: s.x });
  bank(pile, along([[-l, w], [l, w]]), 1, { high: 0.26, wide: 0.8, seed: s.z });
  bank(pile, along([[-l, -w - 0.2], [-l, w + 0.2]]), 1, { high: 0.5, wide: 1.5, seed: s.x + 3 });
  bank(pile, along([[l, 0.1], [l, w + 0.1]]), -1, { high: 0.22, wide: 0.6, seed: s.z + 5 });
  bank(pile, along([[l, -w - 0.1], [l, -1.3]]), -1, { high: 0.24, wide: 0.6, seed: s.z + 8 });
}

/** The top of the chimney. */
function chimney(s) {
  return stand(...point(stand(s.x, levelOf(s), s.z, s.faces), -1.4, 4.4, -0.75), s.faces);
}

/** One column of smoke out of every chimney, as ribbons that turn to you. A stove knows where its chimney is, everything else says it itself: { x, y, z, size: how thick its smoke is }. */
export function makeSmoke(stoves) {
  if (!stoves.length) return null;
  const places = [];
  const puffs = [];
  const index = [];
  stoves.forEach((s, n) => {
    const c = s.kind === 'stove' ? chimney(s) : s;
    for (let i = 0; i <= SMOKE.steps; i++) {
      const up = (i / SMOKE.steps) ** 1.7; // closer together at the foot, where it bends most
      for (const side of [-1, 1]) {
        places.push(c.x, c.y, c.z);
        puffs.push(up, side, n * 1.7, s.size ?? 1);
      }
      const k = places.length / 3 - 4;
      if (i) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  g.setAttribute('puff', new THREE.Float32BufferAttribute(puffs, 4));
  g.setIndex(index);

  const puff = attribute('puff', 'vec4'); // how far up, to which side, a number of its own, and how thick
  const up = puff.x;
  const look = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  // 0 close by, 1 from so far away that you only look for the column: then it is wider and easier to find.
  const away = varying(smoothstep(0.12, 0.6, pixelAt(positionGeometry)));
  look.positionNode = Fn(() => {
    const t = clock.mul(0.55).add(puff.z);
    const sway = sin(up.mul(7).sub(t)).mul(up).mul(2.4);
    const at = positionGeometry.add(vec3(up.pow(1.3).mul(SMOKE.drift).add(sway), up.mul(SMOKE.high), sin(up.mul(5).sub(t.mul(0.8)).add(1)).mul(up).mul(3))).toVar();
    const off = cameraPosition.sub(at).xz;
    const side = vec2(off.y, off.x.negate()).div(length(off).add(0.01));
    const wide = max(up.pow(0.8).mul(3.2).add(0.075).mul(puff.w), pixelAt(at).mul(1.1));
    return at.add(vec3(side.x, 0, side.y).mul(puff.y).mul(wide));
  })();
  // Two sizes of billows rise with it and tear holes into it.
  const rise = up.mul(SMOKE.high).sub(clock.mul(1.5));
  const large = mx_noise_float(vec3(puff.y.mul(0.7), rise.mul(0.42), puff.z));
  const small = mx_noise_float(vec3(puff.y.mul(1.8), rise.mul(1.25), puff.z.add(7)));
  const body = large.mul(0.6).add(small.mul(0.4)).mul(0.5).add(0.5);
  const edge = smoothstep(1, 0.1, abs(puff.y).add(body.oneMinus().mul(0.75).mul(smoothstep(0, 0.05, up))));
  // Thin smoke is as light as the sky makes it. When the sun stands behind it, it glows.
  const ahead = normalize(positionWorld.sub(cameraPosition)).dot(vec3(TO_SUN.x, TO_SUN.y, TO_SUN.z)).max(0);
  const lit = vec3(...SKY).mul(0.62).add(vec3(...SUN).mul(ahead.pow(5).mul(0.20).add(0.055)));
  const spark = smoothstep(mix(0.0, 0.3, away), 0, up).mul(away);
  look.colorNode = mix(mix(lit, vec3(0.34, 0.42, 0.55), away.mul(0.55)), color(TONES.orange).mul(3), spark);
  const thin = smoothstep(0, 0.006, up).mul(mix(smoothstep(0.5, 0.02, up), smoothstep(1, 0.3, up), away));
  look.opacityNode = edge.mul(thin).mul(mix(smoothstep(0.5, 3, puff.w).mul(0.5).add(0.28), 0.62, away)).mul(mix(1, body.mul(1.5), 0.6));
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
