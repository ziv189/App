// What the trees look like. The sun stands still and no tree is ever turned, so their light is worked out here with a few
// multiplications instead of the usual lamps: how much of the sky, the sun and the snow's own light gets to every corner past
// the rest of the tree comes with the models (art/spruce_grow.py), and who stands in whose shade with the list (woods.js).
//
// Far trees are pictures of the same models, taken in Blender from 16 sides, once in the sky and once in the sun.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, clamp, cos, cross, dot, exp, float, floor, fract, fwidth, hash, instanceIndex,
  length, log2, max, min, mix, mx_noise_vec3, normalize, positionGeometry, positionPrevious, positionWorld, pow, renderGroup, saturate, screenCoordinate,
  interleavedGradientNoise, select, sin, smoothstep, storage, texture, uniform, uniformArray, uint, varying, vec2, vec3, vec4, atan, dFdx, dFdy, step,
} from 'three/tsl';
import { cover } from './treecover.js';
import { numbers } from './files.js';
import { reaches, SKY, SUN, TO_SUN } from './light.js';
import { gustAt, WAY, wind } from './wind.js';
import { BLEND, DEAD, MIDDLE, SHARP, SWAY } from '../woods.js';

export const BUNCH = 32; // flat trees in one go: a chip draws a few large things faster than many tiny ones
const SPARSE = 1400; // meters from where on trees are left out
const FEWEST = 0.25; // and the smallest share of them that is always there
const ROWS = 5; // of the sheets of pictures, one for each sort
const SIDES = 16;
const TALL = 1.04; // a picture shows a tree from LOW to TALL of its height (art/spruce.py)
const LOW = -0.05;
const WIDE = 0.4; // and this much of its height across
const WAX = 0.06; // needles have a skin of wax. Seen flat on, it mirrors this much of the sky, and more at a glance

const level = Math.hypot(TO_SUN.x, TO_SUN.z);
const TO = vec2(TO_SUN.x / level, TO_SUN.z / level); // the level way to the sun
const TURN = Math.atan2(TO_SUN.x, -TO_SUN.z); // the same as an angle from north over east
const sunDir = vec3(TO_SUN.x, TO_SUN.y, TO_SUN.z).normalize();
const sunLight = vec3(...SUN).div(Math.PI); // what something white sends back that faces it
const skyLight = vec3(...SKY);

/** Everything that changes from picture to picture. */
export const now = {
  eye: /*@__PURE__*/ uniform(new THREE.Vector3()).setGroup(renderGroup),
  near: /*@__PURE__*/ uniform(45).setGroup(renderGroup),
  fine: /*@__PURE__*/ uniform(20).setGroup(renderGroup),
  sharp: /*@__PURE__*/ uniform(SHARP).setGroup(renderGroup), // up to here a shadow shows needles
  skier: /*@__PURE__*/ uniform(new THREE.Vector3(1e6, 0, 1e6)).setGroup(renderGroup),
  follows: /*@__PURE__*/ uniform(1).setGroup(renderGroup), // 1 while the camera follows a skier, 0 when it stands somewhere by itself
};
const from = /*@__PURE__*/ uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.from);
const to = /*@__PURE__*/ uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.to);
const seen = /*@__PURE__*/ uniform(0).onObjectUpdate(({ object }) => object.userData.seen); // up to how many meters

/** A number from 0 to 1 that is always the same for the same tree. `k` is 0 to 3, for four different ones. */
const dice = (tree, k) => hash(tree.mul(4).add(k));
/** The distance at which this very tree turns from a picture into a simple shape. */
const edge = (tree) => float(MIDDLE).mul(dice(tree, 1).mul(2 * SWAY).add(1 - SWAY));
/** Trees don't leave the ground, and the speed test wants to hear it. */
const still = (p, builder) => {
  if (builder.needsPreviousData()) positionPrevious.assign(p);
  return p;
};

/** What the sky and the snow give to a surface, from six sides: +x, -x, up, down, +z, -z. `strong` is how much of it gets to things. */
export async function sixSides(strong = 1) {
  const box = Array.from({ length: 6 }, () => [0, 0, 0]);
  // `ground` is the light that comes back up from the snow. Without it, the lower half of the picture has to do.
  const { shape: [high, wide], list, ground } = await numbers('sky_base');
  const sums = new Float64Array(6);
  for (let j = 2; j < high; j += 4) {
    const up = ((j + 0.5) / high - 0.5) * Math.PI;
    for (let i = 2; i < wide; i += 4) {
      const turn = ((i + 0.5) / wide - 0.5) * 2 * Math.PI;
      const way = [Math.cos(turn) * Math.cos(up), Math.sin(up), Math.sin(turn) * Math.cos(up)];
      for (let a = 0; a < 3; a++) {
        const q = a * 2 + (way[a] < 0 ? 1 : 0);
        const w = Math.abs(way[a]) * Math.cos(up);
        sums[q] += w;
        for (let c = 0; c < 3; c++) box[q][c] += w * (ground && up < 0 ? ground[c] : THREE.DataUtils.fromHalfFloat(list[(j * wide + i) * 3 + c]));
      }
    }
  }
  return box.map((v, q) => vec3(...v.map((c) => (c / sums[q]) * strong)));
}

/**
 * Light from all around on a surface that looks to n. `open` is how much of what is above and of what is below it can see.
 */
const ambient = (box, n, up, down) => {
  const w = n.mul(n).toVar();
  const side = mix(box[1], box[0], step(0, n.x)).mul(w.x).add(mix(box[5], box[4], step(0, n.z)).mul(w.z));
  const high = mix(vec3(0), box[2], step(0, n.y)).mul(w.y);
  const low = mix(box[3], vec3(0), step(0, n.y)).mul(w.y);
  return side.mul(up.add(down).mul(0.5)).add(high.mul(up)).add(low.mul(down));
};

/**
 * "You can always see yourself" (p.24). The camera goes around trunks, but a wide crown can still hang between the lens and
 * the skier. Such a tree dissolves down to its trunk. It begins a little ahead of you: a crown you are about to brush would
 * hide you for half a second, and one that is gone from one picture to the next would be a jump. Answers how much is left.
 */
const thinOut = Fn(([at]) => {
  const way = now.skier.xz.sub(cameraPosition.xz).toVar();
  const long = max(length(way), 0.1).toVar();
  way.divAssign(long);
  const away = at.sub(cameraPosition.xz).toVar();
  const on = dot(away, way).toVar();
  const beside = dot(away, vec2(way.y.negate(), way.x));
  const past = max(on.negate(), on.sub(long).add(0.4).mul(0.4)).max(0);
  return mix(1, smoothstep(1.1, 2.1, length(vec2(beside, past))), now.follows);
});

/** How far a tree is for deciding what it is drawn as: to the closest point of its trunk (`gatherAround` in woods.js). */
const awayFrom = (t) => length(vec3(t.x.sub(now.eye.x), max(0, max(t.y.sub(now.eye.y), now.eye.y.sub(t.y).sub(t.w))), t.z.sub(now.eye.z)));

/** Where in its shade a place is: 1 where the sun gets to it past the other trees. `aside` and `high` in tree heights. */
const sunOn = (word, aside, high) => {
  const x = clamp(aside.div(0.125).mul(2).add(1.5), 0, 2.999).toVar();
  const i = uint(x).mul(8).toVar();
  const a = float(word.shiftRight(i).bitAnd(255)).div(255);
  const b = float(word.shiftRight(i.add(8)).bitAnd(255)).div(255);
  const line = mix(a, b, fract(x));
  return smoothstep(line.sub(0.025), line.add(0.025), high.sub(0.01));
};

/** How much of the sky its neighbors leave to a tree, `high` up in parts of its height. */
const openTo = (habit, high) => mix(float(habit.shiftRight(16).bitAnd(255)).div(255).oneMinus(), 1, smoothstep(0, 0.9, high));

/** Turned around its own upright axis. */
const turned = (v, by) => vec3(v.x.mul(cos(by)).add(v.z.mul(sin(by))), v.y, v.z.mul(cos(by)).sub(v.x.mul(sin(by))));

/** Mirrored at the plane the sun stands in, so the light on it stays right. */
const mirrored = (v, yes) => {
  const k = dot(v.xz, TO).mul(2);
  return select(yes, vec3(TO.x.mul(k).sub(v.x), v.y, TO.y.mul(k).sub(v.z)), v);
};

/**
 * The slow breathing of the forest: how far the tip of a tree of one meter leans, to the east and to the south, and how hard
 * it blows there, 0 to 1. Every tree swings in its own time around where the wind holds it.
 */
const breath = (t, phase) => {
  const hard = gustAt(vec3(t.x, 0, t.z)).toVar();
  const fast = hard.mul(5.2).add(1.5).mul(wind.power);
  const swing = sin(wind.clock.mul(phase.mul(0.5).add(1.3)).add(phase.mul(40))).toVar();
  const lean = fast.mul(0.0021).mul(swing.mul(0.45).add(1));
  const aside = cos(wind.clock.mul(phase.mul(0.4).add(1)).add(phase.mul(17))).mul(fast).mul(0.0006);
  return vec3(lean.mul(WAY.x).sub(aside.mul(WAY.z)), lean.mul(WAY.z).add(aside.mul(WAY.x)), hard);
};

// In the shadow map one tree is made of spots as large as that map has them (shadows.js): some of them belong to the shadow
// with needles and the others to the soft one. They stay where they are in the world, and the soft edge of a shadow hides them.
const SPOT = 48 / 2048;
const across = vec3(0, 1, 0).cross(sunDir).normalize();
const upwards = sunDir.cross(across);
const spots = interleavedGradientNoise(vec2(dot(positionWorld, across), dot(positionWorld, upwards)).div(SPOT).floor().add(40000));

// ------------------------------------------------------------------------------------------------ models

const uv = /*@__PURE__*/ attribute('uv', 'vec2');
/** Sky, sun, snow light, and what it is: 0 needles, 0.5 wood, 0.8 to 1 snow, from a little to all there is room for. */
const own = /*@__PURE__*/ attribute('color', 'vec4');
const swayAt = /*@__PURE__*/ attribute('uv1', 'vec2');

/**
 * The color of needles, wood and snow, from the sheet all of them share (art/spruce_twigs.py). `light` is how much of the sky,
 * the sun and the snow's own light gets there, and what it is. `snow` is how much of its snow a tree still has here. `share`
 * is told how much of a pixel is covered and decides which samples are drawn. `flat` is for snow that lies on the ground.
 */
const paintTree = ({ sheets, box, light: vLight, normal: vNormal, snow: vSnow, share, flat = false }) => Fn(() => {
  const light = saturate(vLight).toVar(); // a card seen from its edge would run on past its corners and flash
  const snow = smoothstep(0.65, 0.75, light.w).toVar();
  const wood = smoothstep(0.3, 0.2, abs(light.w.sub(0.5))).toVar();
  const strip = step(1792 / 2048, uv.x); // the bark, and whatever is solid
  const c = sheets.color.sample(uv).toVar();
  const shape = sheets.shape.sample(uv).toVar();
  const way = normalize(cameraPosition.sub(positionWorld)).toVar();

  // Close by, needles have sharp edges. Further off a dot holds many of them, and lets as much light through as they do.
  const dots = max(length(dFdx(uv)), length(dFdy(uv))).mul(sheets.size);
  const small = max(0, log2(max(dots, 1e-4))).toVar();
  const soft = saturate(small.mul(0.45)).toVar();
  const needles = smoothstep(mix(0.3, 0.02, soft), mix(0.55, 0.72, soft), c.a.mul(min(small, 3).mul(0.07).add(1)));
  // The less snow there is, the thicker a spot has to be to show.
  const least = light.w.oneMinus().mul(5 * 0.55).add(vSnow.oneMinus()).add(0.05);
  const cushion = smoothstep(least, least.add(0.12), c.a);
  const there = share(mix(mix(needles, cushion, snow), 1, max(wood, strip)));

  // Which way it faces. The cards carry a soft normal of the whole crown, and the picture adds its small ups and downs.
  const n = normalize(vNormal).toVar();
  const px = dFdx(positionWorld).toVar();
  const py = dFdy(positionWorld).toVar();
  const ux = dFdx(uv).toVar();
  const uy = dFdy(uv).toVar();
  const det = ux.x.mul(uy.y).sub(uy.x.mul(ux.y)).sign();
  const right = normalize(px.mul(uy.y).sub(py.mul(ux.y)).mul(det).add(1e-7));
  const upward = normalize(py.mul(ux.x).sub(px.mul(uy.x)).mul(det).add(1e-7));
  const bump = shape.xy.mul(2).sub(1).mul(mix(mix(0.55, 1, wood), strip.oneMinus(), snow));
  n.assign(normalize(n.add(right.mul(bump.x)).sub(upward.mul(bump.y))));
  // Snow on the ground and on stones has no picture, but it is never as smooth as its net.
  if (flat) n.assign(normalize(n.add(mx_noise_vec3(positionWorld.mul(7)).mul(0.16).add(mx_noise_vec3(positionWorld.mul(26)).mul(0.09)).mul(snow.mul(strip)))));
  // Under a cushion it is dark. Whether you look at it from there, its own flat side tells.
  const side = cross(px, py).toVar();
  const below = step(0, dot(side, way).mul(dot(side, vNormal)).negate()).mul(snow).toVar();
  n.assign(mix(n, n.negate(), below));

  const paint = mix(c.rgb, vec3(0.84, 0.855, 0.875), strip.mul(snow)); // the same white as the ground (snow.js)
  // The sides of a cushion look into dark needles, and only its top at the sky.
  const rim = mix(1, mix(smoothstep(-0.1, 0.35, c.a.sub(least)).mul(0.4).add(0.6), 1, strip), snow);
  // Snow lights its own hollows: a part of what it sends back comes back to it.
  const open = mix(light.xz, light.xz.div(light.xz.mul(0.5).add(0.5)), snow).toVar();
  const around = ambient(box, n, open.x.mul(below.mul(0.6).oneMinus()).mul(rim), open.y.mul(rim)).toVar();
  const wax = mix(WAX, WAX * 2, pow(saturate(dot(n, way)).oneMinus(), 3)).mul(max(snow, wood).oneMinus());
  // Needles and snow let some light through, so what stands between you and the sun glows at its edges.
  const toward = dot(way, sunDir).negate().toVar();
  const facing = dot(n, sunDir).toVar();
  const firm = max(snow, wood);
  const answer = mix(saturate(facing.mul(0.6).add(0.4)).mul(0.75), flat ? saturate(facing) : saturate(facing.mul(0.9).add(0.1)), firm);
  const through = pow(saturate(toward), 6).mul(shape.z).mul(max(wood, strip).oneMinus()).mul(0.9);
  const sun = light.y.mul(answer.add(through)).toVar();
  // Crystals pass light on in the direction it was going, so toward the sun the ground shines. The same as in snowlight.js.
  if (flat) sun.addAssign(light.y.mul(saturate(facing)).div(saturate(facing).add(saturate(dot(n, way))).add(0.08)).mul(float(0.4524 / 4).div(pow(max(float(1.5476).sub(toward.mul(1.48)), 0.01), 1.5))).mul(0.5 / 0.855).mul(snow));
  return vec4(paint.mul(around.add(sunLight.mul(sun))).add(ambient(box, n, light.x.mul(0.65).add(0.35), light.z.mul(0.65).add(0.35)).mul(wax)), there ?? 1);
})();

/**
 * `kind`: 2 is the fine model, 1 the light one. 0 is only there to throw a shadow, and -1 throws a soft one and has no holes.
 * `sheets`: { color, shape }.
 */
export function nearLook({ trees, habits, slots, box }, sheets, kind) {
  const me = slots.element(instanceIndex.add(from)).toVar();
  const tree = me.x.toUint();
  const look = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  look.lights = false;
  const light = varying(vec4(0), 'vTreeLight');
  const normal = varying(vec3(0), 'vTreeNormal');
  const share = varying(vec3(0), 'vTreeShare'); // which part of it is drawn fine, which near, and how much is left at all
  const snow = varying(float(0), 'vTreeSnow');
  const needles = varying(float(1), 'vTreeNeedles'); // how much of its shadow is drawn with needles

  look.positionNode = Fn((_, builder) => {
    const t = trees.element(tree).toVar();
    const h = habits.element(tree).toVar();
    const flip = h.y.bitAnd(8).notEqual(0);
    const wide = dice(tree, 2).mul(0.24).add(0.9);
    const p = mirrored(positionGeometry, flip).toVar();
    const n = mirrored(attribute('normal', 'vec3'), flip);
    const high = max(p.y, 0).toVar();
    const phase = dice(tree, 3);
    const b = breath(t, phase).toVar();
    const bend = pow(high, 1.7).mul(t.w);
    const s = swayAt.x.toVar();
    const bob = sin(wind.clock.mul(swayAt.y.mul(1.6).add(1.4)).add(swayAt.y.add(phase).mul(23))).mul(b.z.mul(0.13).add(0.012)).mul(wind.power).mul(s);
    const shiver = sin(wind.clock.mul(34).add(swayAt.y.mul(40))).mul(me.w).mul(s).mul(0.1);
    // What a skier pushes aside: the branches as high up as they are.
    const reach = high.mul(t.w).sub(1.3).div(1.5);
    const pushed = me.yz.mul(exp(reach.mul(reach).negate())).mul(s.mul(2.2).min(1)).add(me.yz.mul(pow(high, 2)).mul(0.3));
    const off = vec3(p.x.mul(wide), p.y, p.z.mul(wide)).mul(t.w);
    off.addAssign(vec3(b.x.mul(bend).add(pushed.x), bob.add(shiver).sub(length(pushed).mul(s).mul(0.25)), b.y.mul(bend).add(pushed.y)));
    if (kind > 0) {
      normal.assign(n);
      const aside = p.z.mul(TO.x).sub(p.x.mul(TO.y));
      const open = openTo(h.y, high).toVar();
      light.assign(vec4(own.x.mul(open), own.y.mul(sunOn(h.x, aside, high)), own.z.mul(open), own.w));
      const d = awayFrom(t);
      share.assign(vec3(smoothstep(now.fine.add(BLEND.fine / 2), now.fine.sub(BLEND.fine / 2), d), smoothstep(now.near.add(BLEND.near / 2), now.near.sub(BLEND.near / 2), d), select(own.w.sub(0.5).abs().lessThan(0.2), 1, thinOut(t.xz))));
      // Brushed trees lose their snow from below.
      const left = float(h.y.shiftRight(8).bitAnd(255)).div(255);
      const gone = left.oneMinus().mul(0.9);
      snow.assign(smoothstep(gone.sub(0.1), gone.add(0.1), high.add(swayAt.y.sub(0.5).mul(0.25)).add(left.mul(0.2))));
    }
    else needles.assign(max(smoothstep(now.sharp, now.sharp.sub(BLEND.sharp), length(t.xz.sub(now.skier.xz))), step(DEAD, h.y.bitAnd(7).toFloat())));
    return still(t.xyz.add(off), builder);
  })();

  if (kind <= 0) {
    const a = sheets.color.sample(uv).a;
    if (kind === 0) look.maskShadowNode = mix(a, a.mul(2.2), step(0.75, own.w)).greaterThan(0.33).and(spots.lessThan(needles));
    else look.maskShadowNode = spots.greaterThanEqual(needles);
    look.colorNode = vec4(0, 0, 0, 1);
    return look;
  }
  look.colorNode = paintTree({
    sheets, box, light, normal, snow,
    share: (there) => {
      // The fine and the light model, and the picture further off, share the samples of a tree between them.
      const left = there.mul(share.z);
      if (kind === 2) cover(left, share.x);
      else cover(left, share.y, share.x);
    },
  });
  return look;
}

const TWIGS = 6; // their number in treefloor.js
/** What stands and lies between the trunks (treefloor.js): `places` has two times four numbers for each. */
export function floorLook({ places, box }, sheets) {
  const at = instanceIndex.add(from).mul(2);
  const a = places.element(at).toVar(); // place and size
  const b = places.element(at.add(1)).toVar(); // turn, what, and how the ground falls
  const look = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  look.lights = false;
  const light = varying(vec4(0), 'vFloorLight');
  const normal = varying(vec3(0), 'vFloorNormal');
  const share = varying(float(0), 'vFloorShare');
  look.positionNode = Fn((_, builder) => {
    const p = turned(positionGeometry, b.x).mul(a.w).toVar();
    const n = turned(attribute('normal', 'vec3'), b.x);
    // It stands upright, and follows the slope it stands on.
    normal.assign(normalize(vec3(n.x.sub(b.z.mul(n.y)), n.y, n.z.sub(b.w.mul(n.y)))));
    light.assign(own);
    share.assign(smoothstep(seen, seen.sub(7), length(a.xyz.sub(now.eye))));
    const w = breath(vec4(a.xyz, 1), fract(b.x)).toVar();
    const tremble = sin(wind.clock.mul(swayAt.y.add(1).mul(3)).add(swayAt.y.mul(30))).mul(w.z.mul(0.05).add(0.004)).mul(swayAt.x).mul(a.w);
    const here = vec3(p.x.add(w.x.mul(p.y).mul(2)), p.y.add(b.z.mul(p.x)).add(b.w.mul(p.z)).add(tremble), p.z.add(w.y.mul(p.y).mul(2))).add(a.xyz).toVar();
    // Nobody falls over a little spruce or a few twigs: they bend down and aside, and get up again behind you.
    const soft = b.y.lessThan(1.5).or(b.y.equal(TWIGS)).select(smoothstep(0, 0.5, p.y), 0);
    const gap = here.xz.sub(now.skier.xz).toVar();
    const push = smoothstep(1.1, 0.25, length(gap)).mul(smoothstep(2, 1, abs(now.skier.y.sub(a.y)))).mul(soft).toVar();
    here.addAssign(vec3(gap.x, 0, gap.y).div(length(gap).add(0.05)).mul(push.mul(0.55)).sub(vec3(0, push.mul(p.y).mul(0.55), 0)));
    return still(here, builder);
  })();
  const reach = reaches(positionWorld).toVar();
  look.colorNode = paintTree({
    sheets, box, normal, flat: true, snow: float(1),
    light: vec4(light.x.mul(reach.y), light.y.mul(reach.x), light.z.mul(mix(0.6, 1, reach.x)), light.w),
    share: (there) => cover(there, share),
  });
  return look;
}

/** How large the drift behind each thing is, in the order of art/rocks.py: along, across, high, and how far it is moved along. */
const DRIFTS = [[0.62, 0.62, 0.8, 0], [0.44, 0.44, 0.6, 0], [0.46, 0.46, 0.8, 0], [1.75, 0.62, 0.9, -0.7], [0.92, 0.92, 1.15, 0], [1.3, 1.15, 1, 0]];

/**
 * Snow that runs out into the ground: the hollow around a trunk, and what the wind has piled up behind things. Its edge melts
 * into the snow below it, so this is the one thing here that is really transparent. `wells` is true for the hollows.
 */
export function driftLook({ places, box }, sheets, wells) {
  const at = instanceIndex.add(from).mul(2);
  const a = places.element(at).toVar();
  const b = places.element(at.add(1)).toVar();
  const look = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  look.lights = false;
  const light = varying(vec4(0), 'vDriftLight');
  const normal = varying(vec3(0), 'vDriftNormal');
  const there = varying(float(0), 'vDriftThere');
  const size = uniformArray(DRIFTS.map((v) => new THREE.Vector4(...v)), 'vec4');
  const LEE = Math.atan2(-WAY.z, WAY.x); // behind things, seen from the wind
  look.positionNode = Fn((_, builder) => {
    const s = (wells ? vec4(1, 1, 1, 0) : size.element(b.y.toUint())).toVar();
    // A log lies as it lies, and has its drift along it.
    const turn = wells ? b.x : select(b.y.toUint().equal(3), b.x, LEE);
    const p = turned(positionGeometry.mul(s.xzy).add(vec3(s.w, 0, 0)), turn).mul(a.w).toVar();
    const n = turned(attribute('normal', 'vec3').div(s.xzy), turn).toVar();
    normal.assign(normalize(vec3(n.x.sub(b.z.mul(n.y)), n.y, n.z.sub(b.w.mul(n.y)))));
    light.assign(own);
    const d = length(a.xyz.sub(now.eye));
    // Where somebody skis it has been pressed flat.
    const here = p.add(a.xyz);
    there.assign(swayAt.y.mul(smoothstep(seen, seen.sub(10), d)).mul(smoothstep(0.5, 1.9, length(here.xz.sub(now.skier.xz)))));
    return still(vec3(here.x, here.y.add(b.z.mul(p.x)).add(b.w.mul(p.z)), here.z), builder);
  })();
  const reach = reaches(positionWorld).toVar();
  look.colorNode = paintTree({
    sheets, box, normal, flat: true, snow: float(1),
    light: vec4(light.x.mul(reach.y), light.y.mul(reach.x), light.z, light.w),
    share: (k) => k.mul(there),
  });
  return look;
}

// ---------------------------------------------------------------------------------------------- pictures

/** The level way from the eye to the tree, its height over how far that is, and the distance. */
const facing = (t) => {
  const away = t.xyz.sub(now.eye).toVar();
  const flat = length(away.xz).add(0.001);
  return { ahead: away.xz.div(flat), steep: clamp(away.y.negate().div(length(away)), 0, 1), distance: length(away) };
};

/** From which of the 16 sides somebody looks who looks `ahead`: counted from the sun on, clockwise seen from above. */
const sideOf = (ahead) => atan(ahead.x.negate(), ahead.y).sub(TURN).div(Math.PI * 2).add(2).mul(SIDES);

/** Trees as pictures from the side you see them from, from `near` on up to MIDDLE. `sheets`: { sky, sun }. */
export function pictureLook({ trees, habits }, sheets) {
  const point = positionGeometry; // to the side, up, and which tree of the bunch
  const tree = instanceIndex.mul(BUNCH).add(point.z.toUint()).add(from);
  const last = to.sub(1);
  const look = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  look.lights = false;
  const vAt = varying(vec4(0), 'vPicAt'); // across, up, from which side, which row
  const vMore = varying(vec4(0), 'vPicMore'); // how much there is of it, and where it is for the shade of the others
  const vShade = varying(vec3(0), 'vPicShade');
  look.positionNode = Fn((_, builder) => {
    const id = min(tree, last).toVar();
    const t = trees.element(id).toVar();
    const h = habits.element(id).toVar();
    const { ahead, steep, distance } = facing(t);
    const d = distance.toVar();
    const near = awayFrom(t);
    const own = edge(id);
    const k = smoothstep(now.near.sub(BLEND.near / 2), now.near.add(BLEND.near / 2), near).mul(smoothstep(own.add(BLEND.middle / 2), own.sub(BLEND.middle / 2), d));
    const here = tree.lessThanEqual(last).and(k.greaterThan(0.001));
    const wide = dice(id, 2).mul(0.24).add(0.9);
    const flip = h.y.bitAnd(8).notEqual(0);
    const turn = sideOf(ahead);
    vAt.assign(vec4(select(flip, point.x.negate(), point.x), point.y, select(flip, float(SIDES * 4).sub(turn), turn), float(h.y.bitAnd(7))));
    const high = mix(float(LOW), float(TALL), point.y).toVar();
    const side = point.x.mul(WIDE / 2).toVar();
    const b = breath(t, dice(id, 3)).toVar();
    const lean = b.xy.mul(pow(max(high, 0), 1.7));
    const right = vec2(ahead.y.negate(), ahead.x);
    vMore.assign(vec4(smoothstep(now.near.add(BLEND.near / 2), now.near.sub(BLEND.near / 2), near), side.mul(dot(right, vec2(TO.y.negate(), TO.x))), high, smoothstep(own.add(BLEND.middle / 2), own.sub(BLEND.middle / 2), d)));
    // From above you see more of the snow on the branches. A picture doesn't know that, and the simple shapes further off do:
    // without this the forest would get darker in a ring around the camera.
    vShade.assign(vec3(float(h.x.bitAnd(0xffff)), float(h.x.shiftRight(16)), openTo(h.y, high).mul(steep.mul(2).mul(smoothstep(160, MIDDLE * (1 - SWAY), d)).add(1))));
    const off = vec3(right.x.mul(side).mul(wide).add(lean.x), high, right.y.mul(side).mul(wide).add(lean.y)).mul(t.w);
    return still(t.xyz.add(off.mul(here.select(1, 0))), builder);
  })();
  look.colorNode = Fn(() => {
    // Two neighboring sides melt into each other, so nothing jumps when you pass a tree.
    const a = floor(vAt.z).toVar();
    const k = smoothstep(0.25, 0.75, vAt.z.sub(a)).toVar();
    const v = vAt.w.add(0.5).floor().add(vAt.y.oneMinus()).div(ROWS);
    const u = vAt.x.mul(0.5).add(0.5);
    const at = (n) => vec2(fract(n.div(SIDES)).mul(SIDES).add(0.001).floor().add(clamp(u, 0.01, 0.99)).div(SIDES), v);
    const one = at(a).toVar();
    const two = at(a.add(1)).toVar();
    const flat = vec2(u.div(SIDES), v);
    const dx = dFdx(flat).toVar();
    const dy = dFdy(flat).toVar();
    const sky = mix(sheets.sky.sample(one).grad(dx, dy), sheets.sky.sample(two).grad(dx, dy), k).toVar();
    const sun = mix(sheets.sun.sample(one).grad(dx, dy), sheets.sun.sample(two).grad(dx, dy), k).rgb.toVar();
    const small = max(0, log2(max(max(length(dx.mul(sheets.size)), length(dy.mul(sheets.size))), 1e-4)));
    const a2 = sky.a.mul(small.mul(0.2).add(1)).toVar();
    cover(smoothstep(0.12, 0.72, a2), vMore.w, vMore.x);
    const word = uint(vShade.x.add(0.5)).add(uint(vShade.y.add(0.5)).shiftLeft(16));
    const lit = sunOn(word, vMore.y, vMore.z);
    const c = sky.rgb.mul(sky.rgb).mul(1.6).add(WAX * 0.4).mul(skyLight).mul(vShade.z).add(sun.mul(sun).mul(sunLight).mul(lit));
    return vec4(c, 1);
  })();
  return look;
}

// ------------------------------------------------------------------------------------------- simple shapes

/**
 * Trees far away: one triangle that turns to you, and further off one of them stands for several. `far` (spruce_far.json) has
 * the color of a whole tree from every side, once in the sky and once in the sun, and how `wide` it is to one side.
 */
export function farLook({ trees, habits }, far) {
  const point = positionGeometry; // to the side, up, and which tree of the bunch
  const tree = instanceIndex.mul(BUNCH).add(point.z.toUint()).add(from);
  const last = to.sub(1);
  const look = new THREE.MeshBasicNodeMaterial();
  look.lights = false;
  const vFar = varying(vec4(0), 'vFarColor');
  const half = THREE.DataUtils.fromHalfFloat;
  const table = uniformArray(Array.from({ length: SIDES * 2 }, (_, i) => new THREE.Vector3(...[0, 1, 2].map((c) => half(far.list[i * 3 + c])))), 'vec3');
  look.positionNode = Fn((_, builder) => {
    const id = min(tree, last).toVar();
    const t = trees.element(id).toVar();
    const { ahead, steep, distance } = facing(t);
    const d = distance.toVar();
    const share = clamp(float(SPARSE).div(d), FEWEST, 1).toVar();
    const wide = dice(id, 2).mul(0.3).add(0.85).mul(far.wide).mul(t.w).div(share);
    // From above you look into a crown, so its foot comes toward you and its tip leans away.
    const top = point.x.equal(0);
    const back = top.select(steep.mul(steep), -1).mul(wide);
    const side = point.x.mul(wide);
    const own = edge(id);
    const k = smoothstep(own.add(BLEND.middle / 2), own.sub(BLEND.middle / 2), d); // what the picture still has
    const all = tree.lessThanEqual(last).and(k.lessThan(0.999)).and(dice(id, 3).lessThan(share));
    const off = vec3(ahead.x.mul(back).sub(ahead.y.mul(side)), point.y.mul(t.w).sub(0.15), ahead.y.mul(back).add(ahead.x.mul(side)));
    // The colors of the pictures, each melted down to one. From above you see more of the snow on the branches.
    const turn = sideOf(ahead).toVar();
    const color = (row) => mix(table.element(turn.floor().toUint().mod(SIDES).add(row)), table.element(turn.floor().toUint().add(1).mod(SIDES).add(row)), fract(turn));
    const h = habits.element(id);
    const line = float(h.x.bitAnd(255)).add(float(h.x.shiftRight(24))).div(510);
    const lit = smoothstep(line.sub(0.3), line.add(0.3), point.y);
    vFar.assign(vec4(skyLight.mul(color(0).add(WAX * 0.4)).mul(steep.mul(2).add(1)).mul(openTo(h.y, point.y)).add(sunLight.mul(color(SIDES)).mul(lit)), k));
    return still(t.xyz.add(off.mul(all.select(1, 0))), builder);
  })();
  look.colorNode = Fn(() => {
    cover(float(1), null, vFar.w);
    return vec4(vFar.rgb, 1);
  })();
  return look;
}
