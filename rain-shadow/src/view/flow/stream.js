// A great artery from inside, and the blood in it: the wall with its folds (art/blood_vessel.py), and some hundred red cells that go with
// the stream, tumble and bend. Everything is measured in the width of the artery: its radius is 1.
//
// Nothing is new while it runs: where every cell is follows from the time alone, and the same numbers are written over and over.

import * as THREE from 'three/webgpu';
import {
  abs, atan, attribute, cameraPosition, cross, Discard, dot, exp, float, Fn, length, max, mix, modelWorldMatrix, normalize, positionGeometry, positionView,
  positionWorld, pow, saturate, smoothstep, sqrt, texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { makeRandom } from '../../sim/random.js';
import { list } from '../real/loose.js';
import { hills } from './dots.js';

const CELLS = 400;
const NEAR = 24; // so many of them are drawn finely
const SIZE = 0.15; // radius of a cell
const SEES = 11; // how far ahead they are drawn
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };

/** The middle of a vessel as numbers: for every step where it is, two directions across, and how wide. */
export function makeLine(points, step) {
  const n = points.length;
  const at = new Float32Array(n * 10);
  const t = new THREE.Vector3();
  const a = new THREE.Vector3(1, 0, 0);
  const b = new THREE.Vector3();
  const p = (i) => points[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n; i++) {
    const [q, r] = [p(i - 1), p(i + 1)];
    t.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]).normalize();
    a.addScaledVector(t, -a.dot(t)).normalize();
    b.crossVectors(t, a);
    at.set([points[i][0], points[i][1], points[i][2], a.x, a.y, a.z, b.x, b.y, b.z, points[i][3]], i * 10);
  }
  return {
    length: (n - 1) * step,
    /** Writes the ten numbers for the place `s` along it into `out`. Beyond the ends it goes straight on. */
    read(s, out) {
      const x = s / step;
      const i = Math.max(0, Math.min(n - 2, Math.floor(x)));
      const k = x - i;
      for (let j = 0; j < 10; j++) out[j] = at[i * 10 + j] + (at[i * 10 + 10 + j] - at[i * 10 + j]) * (j < 3 ? k : clamp(k));
      return out;
    },
  };
}

/** A red blood cell as it lies still: round, and with a dent on both sides (E. Evans and Y. C. Fung, 1972). Its radius is 1. */
function disc(rings, round) {
  const place = [];
  const normal = [];
  const index = [];
  const thick = (c) => { const r2 = 1 - c * c; return (0.5 / 3.91) * c * (0.81 + 7.83 * r2 - 4.39 * r2 * r2); };
  for (let i = 0; i <= rings; i++) {
    // More rings where it bends most, at the rim.
    const f = i / rings;
    const a = Math.PI * (f + 0.07 * Math.sin(4 * Math.PI * f));
    const r = Math.sin(a);
    const h = 1e-4;
    const slope = (thick(Math.cos(a + h)) - thick(Math.cos(a - h))) / (2 * h);
    const l = Math.hypot(slope, Math.cos(a)) || 1;
    for (let j = 0; j < round; j++) {
      const b = (2 * Math.PI * j) / round;
      place.push(Math.cos(b) * r, Math.sin(b) * r, thick(Math.cos(a)));
      normal.push((-slope / l) * Math.cos(b), (-slope / l) * Math.sin(b), Math.cos(a) / l);
      if (i === rings) continue;
      const o = i * round + j;
      const e = i * round + ((j + 1) % round);
      if (i > 0) index.push(o, e + round, e);
      if (i < rings - 1) index.push(o, o + round, e + round);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(place), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normal), 3));
  g.setIndex(index);
  return g;
}

/** What light the two of them see. The lamp goes ahead of us in the middle of the stream. */
export function makeMood() {
  return {
    lamp: uniform(new THREE.Vector3()),
    power: uniform(1),
    warm: uniform(0), // 0 the gray of a scan, 1 blood
    front: uniform(0), // so far along the red has come
    push: uniform(new THREE.Vector4(0, 0, 0, 0)), // where the last two beats are on their way, and how strong they still are
    glow: uniform(0), // in the last branch the wall itself is full of light
    from: uniform(-9), // and it begins out of nothing
  };
}

/** The light that hangs in the plasma between us and a spot: of a lamp in fog, all the way there. */
const fog = (mood, p) => {
  const way = p.sub(cameraPosition).toVar();
  const far = length(way).toVar();
  const d = way.div(far).toVar();
  const q = cameraPosition.sub(mood.lamp).toVar();
  const b = dot(d, q).toVar();
  const h = sqrt(max(dot(q, q).sub(b.mul(b)), 0.05)).toVar();
  return atan(far.add(b).div(h)).sub(atan(b.div(h))).div(h);
};
const HAZE = 0.01;
const COLDS = vec3(0.82, 0.9, 1);
const HOT = vec3(1, 0.34, 0.075);
const EMBER = vec3(1, 0.13, 0.025);
const wave = (mood, s) => {
  const a = s.sub(mood.push.x).toVar();
  const b = s.sub(mood.push.z).toVar();
  const w = (d) => exp(d.div(d.greaterThan(0).select(0.7, 1.8)).pow(2).negate()); // steep in front, long behind
  return w(a).mul(mood.push.y).add(w(b).mul(mood.push.w));
};

export function makeStream({ extra, parts: [part] }, sheet, mood) {
  // ------------------------------------------------------------------------------------------------------- the wall
  const g = new THREE.BufferGeometry();
  const fours = (a, Kind) => {
    const out = new Kind((a.length / 3) * 4);
    for (let i = 0, o = 0; i < a.length; i += 3, o += 4) for (let j = 0; j < 3; j++) out[o + j] = a[i + j];
    return out;
  };
  g.setAttribute('position', new THREE.BufferAttribute(fours(list(part.place, Uint16Array), Uint16Array), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(fours(list(part.normal, Int8Array), Int8Array), 4, true));
  g.setAttribute('kind', new THREE.BufferAttribute(list(part.kind, Uint8Array).slice(), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(list(part.uv, Uint16Array).slice(), 2, true));
  g.setIndex(new THREE.BufferAttribute(list(part.index, part.corners > 65535 ? Uint32Array : Uint16Array).slice(), 1));

  const wall = new THREE.NodeMaterial();
  const along = attribute('kind', 'vec4').y.mul(extra.far);
  wall.positionNode = Fn(() => {
    const p = attribute('position', 'vec4').xyz.mul(part.size).add(vec3(...part.low)).toVar();
    // The beat runs ahead of us and makes it wider for a moment.
    return p.sub(attribute('normal', 'vec4').xyz.mul(wave(mood, along).mul(0.085)));
  })();
  wall.fragmentNode = Fn(() => {
    const kind = varying(attribute('kind', 'vec4'), 'wallKind').toVar();
    const s = kind.y.mul(extra.far).toVar();
    const p = positionWorld.toVar();
    const way = cameraPosition.sub(p).toVar();
    const far = length(way).toVar();
    const v = way.div(far).toVar();
    const n = normalize(varying(modelWorldMatrix.mul(vec4(attribute('normal', 'vec4').xyz, 0)).xyz, 'wallNormal')).toVar();
    // The fine picture of the wall: twice around, and along as long as it is wide. Its two directions follow from the place.
    const at = varying(attribute('uv', 'vec2'), 'wallPlace').mul(part.uvRange[2]).toVar();
    const look = at.mul(vec2(3, 0.5)).toVar();
    const level = far.mul(0.75).log2().add(0.3);
    const fine = texture(sheet, look).level(max(level, 0)).mul(0.6).add(texture(sheet, look.mul(vec2(2, 2)).add(0.37)).level(max(level.add(1), 0)).mul(0.4)).toVar();
    const plain = kind.z.toVar();
    const ahead = normalize(vec3(0.16, 0.06, -1)).toVar();
    const round = normalize(cross(n, ahead)).toVar();
    const lean = fine.rg.sub(0.5).mul(1.1).mul(plain).toVar();
    n.assign(normalize(n.sub(round.mul(lean.x)).add(cross(round, n).mul(lean.y))));
    const facing = saturate(dot(n, v)).toVar();
    const open = kind.x.toVar();
    const to = mood.lamp.sub(p).toVar();
    const near = length(to).toVar();
    const l = to.div(near).toVar();
    const red = mood.warm.mul(smoothstep(0.8, -1.2, s.sub(mood.front))).toVar();
    const beat = wave(mood, s).toVar();
    // Ahead of us the lamp, which the rings catch on the side that looks away from us; at our eye a cold weak one.
    const light = saturate(dot(n, l).mul(0.75).add(0.25)).pow(1.5).mul(float(2.5).div(near.mul(near).mul(0.3).add(1))).mul(mood.power);
    const own = facing.mul(0.75).add(0.25).mul(float(0.3).div(far.mul(far).mul(0.25).add(1)));
    const edge = pow(facing.oneMinus(), 3).mul(0.34);
    const wet = pow(saturate(dot(n, normalize(l.add(v)))), 34).mul(0.5).mul(open);
    const deep = pow(open, 1.7).mul(0.94).add(0.06).mul(kind.w.mul(-0.9).add(1)).toVar();
    const skin = fine.b.mul(plain).mul(-0.42).add(1).mul(hills(at.mul(vec2(13, 2))).x.mul(0.3).add(0.85)).toVar();
    // The wall stays as gray as it is. Only around the lamp it is as warm as the blood.
    const tint = red.mul(exp(near.mul(near).mul(-0.16)).mul(0.72).add(0.14)).toVar();
    const lampColor = mix(COLDS, vec3(1.5, 0.48, 0.15), tint).toVar();
    const c = lampColor.mul(light.add(wet)).add(COLDS.mul(own)).add(mix(COLDS, EMBER.mul(1.6), red.mul(0.45)).mul(edge)).mul(deep).mul(skin).mul(0.5).toVar();
    // Skin lets some of it through: what lies in the shade of a fold glows a little darker and redder.
    c.addAssign(EMBER.mul(red).mul(float(0.3).mul(light).mul(deep.oneMinus().mul(0.8).add(0.2))));
    c.addAssign(lampColor.mul(beat.mul(0.13)).mul(open));
    c.mulAssign(exp(far.mul(-0.15)).mul(smoothstep(0.3, 2.4, far).mul(0.72).add(0.28))); // right beside us it is dark, so that the cells stand out
    c.mulAssign(mix(vec3(1), vec3(1, 0.5, 0.25), mood.glow));
    c.addAssign(mix(EMBER.mul(0.8), HOT.mul(1.2), light.mul(0.8)).mul(mood.glow).mul(open.mul(open).mul(0.5).add(edge.mul(1.4)).add(0.05)).mul(light.mul(1.3).add(0.3)).mul(skin));
    // The lip of the last branch is soft and uneven, and glows like the branches around it.
    const lip = s.sub(mood.from).sub(hills(vec2(at.x.mul(5), 3.3)).x.mul(0.7)).toVar();
    Discard(lip.lessThan(0));
    c.assign(mix(vec3(0.9, 0.13, 0.018).mul(facing.mul(0.7).add(0.2)).mul(smoothstep(-0.1, 0.7, lip)), c, smoothstep(0, 1.1, lip).max(mood.glow.oneMinus())));
    c.addAssign(lampColor.mul(fog(mood, p)).mul(mood.power).mul(HAZE));
    return vec4(c, float(1).div(max(positionView.z.negate(), 0.05)));
  })();
  const vessel = new THREE.Mesh(g, wall);
  // The triangles are in order along it. So its end can be drawn alone.
  const starts = Array.from({ length: Math.ceil(extra.far) + 1 }, () => g.index.count);
  for (let i = g.index.count - 3; i >= 0; i -= 3) starts[Math.floor((g.attributes.kind.array[g.index.array[i] * 4 + 1] / 255) * extra.far)] = i;
  for (let i = starts.length - 2; i >= 0; i--) starts[i] = Math.min(starts[i], starts[i + 1]);

  // ------------------------------------------------------------------------------------------------------ the cells
  const trunk = makeLine(extra.lines[0], extra.step);
  const other = makeLine(extra.lines[1], extra.step);
  const random = makeRandom(23);
  const own = Array.from({ length: CELLS }, (_, i) => {
    const r = Math.sqrt(0.15 + 0.85 * random()) * 0.85; // nobody swims right in front of us
    const a = random() * 2 * Math.PI;
    const axis = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    const lies = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize());
    return {
      s: i / CELLS, x: Math.cos(a) * r, y: Math.sin(a) * r, slow: 1 - 0.55 * r * r, // in the middle a stream is fastest
      axis, lies, turns: (random() < 0.5 ? -1 : 1) * (1.5 + 3.5 * random()), phase: random() * 6.28,
      bend: 0.1 + 0.34 * random() ** 2, size: SIZE * (0.9 + 0.22 * random()), seed: random(), now: 0, at: new Float32Array(3),
    };
  });
  const ours = new Float32Array(16);
  const theirs = new Float32Array(16);
  const order = own.map((_, i) => i);
  const reach = new Float32Array(CELLS);
  const nearer = (a, b) => reach[a] - reach[b];
  const spin = new THREE.Quaternion();
  const q = new THREE.Vector3();

  const look = new THREE.NodeMaterial();
  const middle = attribute('cellAt', 'vec4');
  const quat = attribute('cellTurn', 'vec4');
  const shape = attribute('cellShape', 'vec4'); // how much it bends, where to, how far along it is, a number of its own
  const rotate = (v) => v.add(cross(quat.xyz, cross(quat.xyz, v).add(v.mul(quat.w))).mul(2));
  const bent = Fn(() => {
    const p = positionGeometry.toVar();
    const way = vec2(shape.y.cos(), shape.y.sin()).toVar();
    const x = dot(p.xy, way).toVar();
    const y = dot(p.xy, vec2(way.y.negate(), way.x)).toVar();
    // Like a leaf that folds along its middle, and its rim ripples.
    p.z.addAssign(shape.x.mul(x.mul(x).sub(0.3)).add(shape.x.mul(0.35).mul(x.mul(y))).add(y.mul(y).mul(y).mul(shape.w.sub(0.5)).mul(0.2)));
    return p;
  });
  const leaned = Fn(() => {
    const n = attribute('normal', 'vec3').toVar();
    const p = positionGeometry;
    const way = vec2(shape.y.cos(), shape.y.sin()).toVar();
    const side = vec2(way.y.negate(), way.x).toVar();
    const x = dot(p.xy, way).toVar();
    const y = dot(p.xy, side).toVar();
    const dx = shape.x.mul(x.mul(2).add(y.mul(0.35)));
    const dy = shape.x.mul(0.35).mul(x).add(y.mul(y).mul(shape.w.sub(0.5)).mul(0.6));
    return vec3(n.xy.sub(way.mul(dx).add(side.mul(dy)).mul(n.z)), n.z);
  });
  look.positionNode = rotate(bent()).mul(middle.w).add(middle.xyz);
  look.fragmentNode = Fn(() => {
    const p = positionWorld.toVar();
    const way = cameraPosition.sub(p).toVar();
    const far = length(way).toVar();
    const v = way.div(far).toVar();
    const n = normalize(varying(rotate(leaned()), 'cellNormal')).toVar();
    const flat = varying(positionGeometry, 'cellFlat').toVar();
    const its = varying(shape, 'cellOwn').toVar();
    const facing = saturate(dot(n, v)).toVar();
    const r = length(flat.xy).toVar();
    const dent = smoothstep(0.72, 0.1, r).toVar(); // how deep in the dent
    const to = mood.lamp.sub(p).toVar();
    const near = length(to).toVar();
    const l = to.div(near).toVar();
    const red = mood.warm.mul(smoothstep(0.6, -0.6, its.z.sub(mood.front))).toVar();
    const beat = wave(mood, its.z).toVar();
    const strong = mood.power.mul(float(3.4).div(near.mul(near).mul(0.22).add(1))).add(beat.mul(0.7)).toVar();
    // Light that comes through it: a lot in the dent, where it is thin, and at the rim, where it goes round the corner. What has gone
    // a long way through blood is dark red, a short way orange.
    const behind = saturate(dot(v.negate(), l).mul(0.5).add(0.5)).toVar();
    const way_ = abs(flat.z).mul(2.2).div(facing.mul(0.75).add(0.25)).add(0.1).toVar();
    const through = exp(vec3(1.25, 4, 8).mul(way_).negate()).mul(behind.mul(behind).mul(0.75).add(0.12)).toVar();
    const rim = pow(facing.oneMinus(), 2.4).mul(saturate(dot(n, l).mul(0.6).add(0.55))).toVar();
    const front = saturate(dot(n, l).mul(0.6).add(0.4)).pow(1.6).toVar();
    const key = saturate(dot(n, normalize(v.add(vec3(-0.35, 0.75, 0)))).mul(0.8).add(0.2)).toVar();
    const mine = key.mul(float(0.34).div(far.mul(far).mul(0.16).add(1))).toVar();
    const wet = pow(saturate(dot(n, normalize(v.add(vec3(-0.3, 0.8, 0.1))))), 40).mul(0.3).div(far.mul(0.4).add(1));
    const shade = dent.mul(-0.5).add(1).toVar();
    const grain = hills(flat.xy.mul(7).add(its.w.mul(90))).x.mul(0.22).add(0.89);
    const blood = vec3(0.5, 0.022, 0.012).mul(mine.add(front.mul(strong).mul(0.3))).mul(shade)
      .add(vec3(1, 0.4, 0.14).mul(through).mul(strong).mul(0.42))
      .add(HOT.mul(rim).mul(strong.mul(1.5).add(0.12)))
      .add(vec3(1, 0.7, 0.6).mul(wet));
    const gray = COLDS.mul(mine.mul(0.95).add(front.mul(strong).mul(0.2)).mul(shade).add(rim.mul(strong.mul(0.42).add(0.14))).add(through.y.mul(strong).mul(0.2)).add(wet));
    const c = mix(gray, blood, red).mul(grain).toVar();
    c.mulAssign(exp(far.mul(-0.15)));
    c.addAssign(mix(COLDS, HOT.mul(1.5), red).mul(fog(mood, p)).mul(mood.power).mul(HAZE));
    return vec4(c, float(1).div(max(positionView.z.negate(), 0.05)));
  })();

  const swarm = (geometry, most) => {
    const buffers = ['cellAt', 'cellTurn', 'cellShape'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    });
    geometry.instanceCount = most;
    const mesh = new THREE.Mesh(geometry, look);
    return { mesh, buffers, many: 0 };
  };
  const fine = swarm(disc(14, 28), NEAR);
  const plain = swarm(disc(7, 12), CELLS - NEAR);
  const group = new THREE.Group();
  group.add(vessel, fine.mesh, plain.mesh);
  for (const m of group.children) m.frustumCulled = false;

  return {
    group, vessel, trunk, far: extra.far,
    triangles: () => part.faces + (fine.many * fine.mesh.geometry.index.count + plain.many * plain.mesh.geometry.index.count) / 3,

    /** Only what lies further along the artery than `s`. */
    only(s) { g.setDrawRange(starts[Math.floor(s)], g.index.count - starts[Math.floor(s)]); },

    /**
     * Where everybody is. `went` is how far the stream has come since the beginning, `first` and `last` between which places along the
     * vessel the cells began, `time` in seconds, `from` the camera and `ahead` where it looks. `out`: we have left the artery.
     */
    flow(went, first, last, time, from, ahead, out) {
      for (let i = 0; i < CELLS; i++) {
        const c = own[i];
        c.now = first + (last - first) * c.s + went * c.slow;
        // At the fork everybody takes the side he is on.
        trunk.read(c.now, ours);
        const forks = smooth(0, 2.2, c.now - extra.begin);
        const leaves = c.x < -0.05 ? forks : 0;
        const wide = c.x + (c.x < -0.05 ? 0 : forks * (c.x * 0.85 - 0.72)); // and spreads out again
        let x = ours[0] + (ours[3] * wide + ours[6] * c.y) * ours[9];
        let y = ours[1] + (ours[4] * wide + ours[7] * c.y) * ours[9];
        let z = ours[2] + (ours[5] * wide + ours[8] * c.y) * ours[9];
        if (leaves > 0) {
          other.read(c.now - extra.begin, theirs);
          const k = theirs[9];
          x += (theirs[0] + (theirs[3] * (c.x + 0.42) * 1.5 + theirs[6] * c.y) * k - x) * leaves;
          y += (theirs[1] + (theirs[4] * (c.x + 0.42) * 1.5 + theirs[7] * c.y) * k - y) * leaves;
          z += (theirs[2] + (theirs[5] * (c.x + 0.42) * 1.5 + theirs[8] * c.y) * k - z) * leaves;
        }
        c.at[0] = x;
        c.at[1] = y;
        c.at[2] = z;
        q.set(x - from.x, y - from.y, z - from.z);
        const deep = q.dot(ahead);
        reach[i] = deep < 0.05 || q.length() < 0.27 || deep > SEES || c.now > extra.far + 4 || (out && q.length() < 2.2) ? 99 : q.length();
      }
      order.sort(nearer);
      fine.many = plain.many = 0;
      for (const i of order) {
        if (reach[i] >= 99) break;
        const c = own[i];
        const to = fine.many < NEAR ? fine : plain;
        const o = to.many++ * 4;
        spin.setFromAxisAngle(c.axis, c.phase + c.turns * time).multiply(c.lies);
        const [a, b, s] = to.buffers;
        a.array[o] = c.at[0];
        a.array[o + 1] = c.at[1];
        a.array[o + 2] = c.at[2];
        // Fewer of them go on behind the fork, and nobody follows us far into the lungs.
        a.array[o + 3] = c.size * (1 - smooth(extra.far + 1, extra.far + 4, c.now)) * (c.seed < 0.6 ? 1 : 1 - smooth(1, 4, c.now - extra.begin));
        b.array[o] = spin.x;
        b.array[o + 1] = spin.y;
        b.array[o + 2] = spin.z;
        b.array[o + 3] = spin.w;
        s.array[o] = c.bend * (0.6 + 0.4 * Math.sin(c.phase * 3 + time * 7));
        s.array[o + 1] = c.phase;
        s.array[o + 2] = c.now;
        s.array[o + 3] = c.seed;
      }
      for (const s of [fine, plain]) {
        s.mesh.visible = s.many > 0;
        s.mesh.geometry.instanceCount = s.many;
        for (const a of s.buffers) a.needsUpdate = true;
      }
    },
  };
}
