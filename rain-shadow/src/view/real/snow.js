// Snow as it really is at last light. The sun is nearly lying on it, so what you see is the shape of the surface: every
// rib and every old ski line is pink on one side and blue on the other. That shape comes from seven pictures of real height
// fields (snowtiles.js), from a picture of what a whole day of skiing has done to the run (snowrun.js), and from what skis
// do to it right now (snowdig.js). How snow answers light is in snowlight.js.
//
// One function for everything that is snow: the rings of ground, what was built out of it, old tracks and lumps.

import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraViewMatrix, cross, dFdx, dFdy, dot, exp, float, int, length, log2, max, min, mix, mx_noise_float,
  normalWorldGeometry, normalize, positionLocal, positionWorld, saturate, select, sign, smoothstep, sqrt, struct, texture, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { reaches, SUN, TO_SUN } from './light.js';
import { field, inside, WIDE } from './snowdig.js';
import { sandLook, TINT } from './sand.js';
import { SnowLight } from './snowlight.js';
import { LANES, STRIP } from './snowlanes.js';
import { CUTS, kicker, LAYER, POUR, RUN, run, tiles } from './snowtiles.js';
import { ridges, way } from './snowways.js';

const AROUND = 80; // everything here repeats after so many meters, see ORIGIN in look.js
const level = Math.hypot(TO_SUN.x, TO_SUN.z);
/** Where the sun is, seen from above, and how steeply it looks down. */
const SIDE = vec2(TO_SUN.x / level, TO_SUN.z / level);
const RISE = TO_SUN.y / level;
const STEEP = 1; // what the pictures were packed with (art/snow.py)
const HIGH = 0.75;
const OPEN = 0.75; // a point that sees as much sky as the others around it
/** How often each layer repeats within AROUND. */
const TIMES = { corduroy: 32, skied: 13, powder: 11, cut: 32, worn: 7, drift: 3, crumbs: 37 };

const SPAN = (STRIP.rows / 2 - 2) * STRIP.wide; // meters from the middle of a lane to where its strip ends
const LANES_FROM = Math.min(...LANES.map((l) => l.z)) - 12;
const ACROSS = 0.2868; // how far across the ribs of the corduroy the sun came when its picture was made, 0 to 1

const sheet = texture(tiles);
/** What a day of skiing did to the run at Pour: slopes, the tangent the sun has to clear, and how worn it is. Elsewhere nothing. */
const day = /*@__PURE__*/ Fn(([p, dx, dy]) => {
  const size = vec2(RUN.long, RUN.wide / POUR).toVar();
  const at = p.sub(vec2(RUN.x0, RUN.z0)).div(vec2(RUN.long, RUN.wide)).toVar();
  const inside = smoothstep(0.5, 4, min(min(at.x, at.x.oneMinus()).mul(RUN.long), min(at.y, at.y.oneMinus()).mul(RUN.wide))).toVar();
  at.y.mulAssign(POUR);
  // The lanes further south have strips of the same picture.
  If(p.y.greaterThan(LANES_FROM), () => {
    const [w, h] = STRIP.picture;
    size.assign(vec2(w * STRIP.long, (h / (1 - POUR)) * STRIP.wide));
    for (const l of LANES) {
      const off = p.sub(vec2(l.x1, l.z)).toVar();
      If(abs(off.y).lessThan(SPAN).and(off.x.greaterThan(0)).and(off.x.lessThan(l.x0 - l.x1)), () => {
        inside.assign(smoothstep(SPAN, SPAN - 1.6, abs(off.y)).mul(smoothstep(0.5, 9, min(off.x, float(l.x0 - l.x1).sub(off.x)))));
        at.assign(off.add(vec2(l.col * STRIP.long, (l.row + STRIP.rows / 2) * STRIP.wide)).div(size).add(vec2(0, POUR)));
      });
    }
  });
  const made = vec4(0).toVar();
  If(inside.greaterThan(0), () => {
    const t = texture(run).sample(at).grad(dx.div(size), dy.div(size)).toVar();
    made.assign(vec4(t.xy.mul(2).sub(1).mul(RUN.steep), t.z.mul(t.z).mul(RUN.high), t.w).mul(inside));
    // On the lanes of the south side it also knows the holes where people came down (art/snow_south.py): they count from 1 on.
    If(p.y.greaterThan(LANES_FROM), () => {
      made.w.addAssign(smoothstep(0.84, 0.98, t.w).mul(inside));
    });
  });
  return made;
});
/**
 * One layer at `at`, in meters: slope along x and along z, the tangent the sun has to clear, and how much sky it sees.
 * `dx` and `dy` are the way to the next pixel. With them a layer that isn't needed can be left out.
 */
const read = (name, as, at, dx, dy) => {
  const k = TIMES[as] / AROUND;
  const t = sheet.sample(at.mul(k)).depth(int(LAYER[name])).grad(dx.mul(k), dy.mul(k)).toVar();
  return vec4(t.xy.mul(2).sub(1).mul(STEEP), t.z.mul(t.z).mul(HIGH), t.w.div(OPEN));
};

/** What the light has to know about the surface at this pixel. Ways are in the world. */
const Surface = struct({
  normal: 'vec3', // with every small shape
  calm: 'vec3', // and only with the large ones
  sun: 'float', // how much of the sun gets down here past the small shapes around it
  sky: 'float', // how much of the sky it sees
  glaze: 'float', // 0 loose crystals, 1 pressed or scraped until it shines
  deep: 'float', // meters under the untouched snow
  wide: 'float', // meters across a pixel
});

/**
 * `kind`: 0 groomed, 14 hard and skied, 32 powder (tones.js). `mark` is what else gives it a shape: vec4(slope along x and z,
 * the tangent the sun has to clear, height).
 */
const surface = (kind, mark) => Fn(() => {
  const n = normalize(normalWorldGeometry).toVar();
  const at = positionLocal.toVar();
  const upright = smoothstep(0.62, 0.45, n.y).toVar(); // the side of a kicker, and everything else that was cut
  const ground = n.xz.negate().div(max(n.y, 0.35)).toVar(); // how the ground itself rises along x and z

  const dx = dFdx(at).toVar();
  const dy = dFdy(at).toVar();
  const wide = sqrt(max(length(dx).mul(length(dy)), 1e-8)).toVar();

  const groomed = smoothstep(11, 2, kind).toVar();
  const soft = smoothstep(17, 29, kind).toVar();
  const made = mark;
  const pressed = smoothstep(-0.0012, -0.006, made.w).toVar();

  // Everything a groomer and its guests left lies along the run (snowways.js). Where a run begins or two of them meet, the
  // pattern has to change its way, and it fades out for that.
  const lane = way(positionWorld.xz).toVar();
  const on = lane.get('on').toVar();
  const turned = on.greaterThan(0.5).toVar();
  const along = select(turned, lane.get('along'), vec2(1, 0)).toVar();
  const across = select(turned, lane.get('across'), vec2(0, 1)).toVar();
  const lies = (v) => vec2(dot(v, along), dot(v, across));
  const on_ = select(turned, lane.get('at'), at.xz).toVar();
  const onX = lies(dx.xz).toVar();
  const onY = lies(dy.xz).toVar();
  const firm = abs(on.mul(2).sub(1)).toVar();
  /** A layer of snow that lies along the run. Its slopes come back as slopes in the world. */
  const laid = (name) => {
    const t = read(name, name, on_, onX, onY).toVar();
    return vec4(along.mul(t.x).add(across.mul(t.y)), t.z, t.w);
  };
  const edges = ridges(lane, wide).toVar();

  // The large shapes first: on a run what a day of skiing leaves, in powder low drifts.
  const broad = vec4(0, 0, 0, 1).toVar();
  If(soft.lessThan(0.98), () => {
    const a = laid('worn').toVar();
    broad.assign(mix(vec4(0, 0, 0, 1), vec4(a.xyz.mul(0.62), a.w), firm));
  });
  If(soft.greaterThan(0.02), () => {
    broad.assign(mix(broad, read('drift', 'drift', at.xz, dx.xz, dy.xz), soft));
  });
  // And what people have done to this run since the morning.
  const old = day(positionWorld.xz, dx.xz, dy.xz).toVar();
  broad.assign(vec4(broad.xy.add(old.xy).add(edges.xy), max(max(broad.z, old.z), edges.z), broad.w));
  const worn = smoothstep(0.95, 0.86, broad.w).mul(0.7).max(smoothstep(0.1, 0.8, old.w)).toVar();
  const cord = groomed.mul(worn.oneMinus()).mul(firm).mul(smoothstep(0.03, 0.008, edges.w)).toVar();
  const hard = groomed.add(soft).oneMinus().add(groomed.sub(cord)).toVar();

  // Then the small ones.
  const fine = vec4(0).toVar();
  If(cord.greaterThan(0.01), () => {
    // The more the sun comes from the side of the ribs, the higher it would have to stand to get between them.
    const sideways = abs(dot(SIDE, across)).div(ACROSS).clamp(0.35, 1.8);
    fine.addAssign(laid('corduroy').mul(vec4(1, 1, sideways, 1)).mul(cord));
  });
  If(hard.greaterThan(0.01), () => {
    fine.addAssign(laid('skied').mul(hard));
  });
  If(soft.greaterThan(0.01), () => {
    fine.addAssign(read('powder', 'powder', at.xz, dx.xz, dy.xz).mul(soft));
  });
  // A ski irons them flat, but only under its sole: the walls of its groove are broken snow. What it throws aside is all crumbs.
  // In hard snow even those are cut clean.
  const torn = smoothstep(0.25, 0.75, length(made.xy)).mul(smoothstep(-0.015, -0.05, made.w)).mul(soft).toVar();
  const flat = pressed.mul(torn.oneMinus()).mul(0.8).oneMinus();
  const loose = max(max(smoothstep(0.0015, 0.008, made.w), torn.mul(0.7)), smoothstep(0.018, 0.05, edges.w).mul(0.85)).toVar();
  fine.assign(vec4(fine.xyz.mul(flat), mix(float(1), fine.w, flat)));
  If(loose.greaterThan(0.01), () => {
    fine.assign(mix(fine, read('crumbs', 'crumbs', at.xz, dx.xz, dy.xz), loose));
  });

  // The sun has to get over the large shapes first, and then over the small ones, which lean with the large ones. Far away
  // one pixel holds many of them, and some are always in the light.
  const blurred = saturate(log2(wide.mul(400)).div(6)).toVar();
  const edge = mix(float(0.02), 0.15, blurred).toVar();
  const low = float(RISE).sub(dot(ground, SIDE)).toVar();
  const clears = (by) => smoothstep(edge.negate(), edge, by);
  const calm = ground.add(broad.xy).add(made.xy).toVar();
  const sun = min(clears(low.sub(broad.z)), clears(float(RISE).sub(dot(calm, SIDE)).sub(fine.z))).toVar();
  sun.assign(min(sun, clears(low.sub(made.z))));
  // A landing looks straight at the sun, so its holes throw no shadow. They are darker all the same: less light gets in and out.
  const hole = smoothstep(1, 1.9, old.w).toVar();
  sun.mulAssign(hole.mul(0.42).oneMinus());
  const all = calm.add(fine.xy).toVar();
  const normal = normalize(vec3(all.x.negate(), 1, all.y.negate())).toVar();
  const even = normalize(vec3(calm.x.negate(), 1, calm.y.negate())).toVar();
  const sky = fine.w.mul(broad.w).mul(pressed.mul(0.22).oneMinus()).mul(hole.mul(0.22).oneMinus()).toVar();

  // Walls are seen from the side: across, and up.
  If(upright.greaterThan(0.01), () => {
    const x = abs(n.x).greaterThan(abs(n.z));
    const across = select(x, vec3(0, 0, 1), vec3(1, 0, 0)).toVar();
    const flatAt = (p) => vec2(select(x, p.z, p.x), p.y.negate());
    const c = read('cut', 'cut', flatAt(at), flatAt(dx), flatAt(dy)).toVar();
    const face = normalize(n.sub(across.mul(c.x)).add(vec3(0, 1, 0).mul(c.y))).toVar();
    const along = dot(TO_SUN, across);
    const reach = clears(dot(TO_SUN, n).div(max(abs(along), 0.25)).sub(c.z));
    normal.assign(normalize(mix(normal, face, upright)));
    even.assign(normalize(mix(even, n, upright)));
    sun.assign(mix(sun, reach, upright));
    sky.assign(mix(sky, c.w, upright));
  });

  const glaze = saturate(max(pressed.mul(0.85), hard.mul(0.45).add(cord.mul(0.2)))).mul(loose.oneMinus()).toVar();
  return Surface(normal, even, sun, sky, glaze, max(made.w.negate(), 0), wide);
})().toVar();

export class SnowMaterial extends THREE.MeshPhysicalNodeMaterial {
  static get type() {
    return 'SnowMaterial';
  }

  setupLightingModel() {
    return new SnowLight(this.snow);
  }
}

/** What skis have done to the snow around you: see `field` in snowdig.js. */
export const around = /*@__PURE__*/ Fn(() => {
  const at = positionLocal.xz.div(WIDE).toVar();
  const dx = dFdx(at).toVar();
  const dy = dFdy(at).toVar();
  const near = inside(positionWorld.xz).toVar();
  const made = vec4(0).toVar();
  If(near.greaterThan(0), () => {
    made.assign(texture(field).sample(at).grad(dx, dy).mul(near));
  });
  return made;
});

/** Snow for everything that is made of it. `tone`: color and kind. `plain` is the paint of all that is not snow. */
export function snowLook(tone, plain, mark = around()) {
  mark = mark.toVar();
  const look = new SnowMaterial();
  const kind = tone.w.mul(127);
  const s = surface(kind, mark);
  const part = (name) => s.get(name);
  const not = smoothstep(40, 54, kind).toVar(); // 1 for everything that isn't snow
  const dry = smoothstep(82, 92, kind).toVar(); // and of that, 1 for sand and salt (sand.js)
  const sand = sandLook(normalize(normalWorldGeometry), plain, smoothstep(102, 122, kind), mark, dry);
  const bare = normalize(normalWorldGeometry.sub(vec3(mark.x, 0, mark.y).mul(normalWorldGeometry.y)));
  const normal = mix(mix(part('normal'), bare, not), sand.get('normal'), dry);
  look.snow = {
    calm: cameraViewMatrix.transformDirection(mix(part('calm'), bare, not)),
    sun: mix(part('sun'), 1, not), sky: mix(mix(part('sky'), 1, not), sand.get('sky'), dry).mul(reaches(positionWorld).y),
    glaze: part('glaze'), deep: part('deep'), wide: part('wide'), is: not.oneMinus(),
    dry, glow: sand.get('lit').mul(vec3(...TINT)),
  };
  look.ior = 1.31; // ice. The usual 1.5 looks like plastic (p.18)
  look.roughnessNode = mix(mix(float(0.82), 0.42, part('glaze')), 0.92, not);
  look.colorNode = mix(mix(vec3(0.84, 0.855, 0.875), plain, not), sand.get('color'), dry);
  look.normalNode = cameraViewMatrix.transformDirection(normal);
  return look;
}

// -------------------------------------------------------------------------------------- what is made of snow, piece by piece

const WHITE = vec3(0.84, 0.855, 0.875);
/**
 * Snow isn't solid: some light comes out behind it, more the thinner it is. One centimeter lets a quarter through, ten of
 * them three percent. So the edge of a lip and every crumb glow when the sun stands behind them.
 */
const behind = (meters) => vec3(...SUN).mul(reaches(positionWorld).x).mul(0.27).div(max(meters, 0).div(vec3(0.0042, 0.0037, 0.003)).add(1));
const seen = (v) => cameraViewMatrix.transformDirection(v);

/**
 * The cut sides of a kicker. Its net knows which way the even wall faces (`faces`), and the picture knows every mark in it.
 * `hand` is 1 or -1: on which side of the kicker it stands, so that the picture runs toward the deck on both.
 */
export function wallLook(hand = sign(positionWorld.z), faces = attribute('color', 'vec4').xyz.mul(2).sub(1)) {
  const look = new SnowMaterial();
  const s = Fn(() => {
    const at = positionWorld.toVar();
    const dx = dFdx(at).toVar();
    const dy = dFdy(at).toVar();
    const wide = sqrt(max(length(dx).mul(length(dy)), 1e-8)).toVar();
    const n = normalize(faces).toVar();
    // Along the wall, toward the deck, and up it.
    const along = normalize(cross(n, vec3(0, 1, 0))).mul(hand).toVar();
    const up = normalize(vec3(0, 1, 0).sub(n.mul(n.y))).toVar();
    const t = texture(kicker).sample(uv()).toVar();
    // The picture runs around the corner without a jump, and so does the grain of the snow on top of it.
    const flat = uv().mul(vec2(CUTS.long, CUTS.tall)).toVar();
    const grain = read('cut', 'cut', flat, dFdx(flat), dFdy(flat)).toVar();
    const slope = t.xy.mul(2).sub(1).add(grain.xy.mul(0.35)).toVar();
    const normal = normalize(n.sub(along.mul(slope.x)).sub(up.mul(slope.y))).toVar();
    const edge = mix(float(0.03), 0.12, saturate(log2(wide.mul(400)).div(6)));
    const low = dot(TO_SUN, n).div(max(abs(dot(TO_SUN, along)), 0.25)).sub(max(t.z.mul(t.z).mul(HIGH), grain.z.mul(0.5)));
    const calm = normalize(n.sub(along.mul(t.x.mul(2).sub(1).mul(0.6))).sub(up.mul(t.y.mul(2).sub(1).mul(0.6))));
    return Surface(normal, calm, smoothstep(edge.negate(), edge, low), t.w.div(OPEN).mul(grain.w), 0.3, 0, wide);
  })().toVar();
  const part = (name) => s.get(name);
  look.snow = { calm: seen(part('calm')), sun: part('sun'), sky: part('sky').mul(reaches(positionWorld).y), glaze: part('glaze'), deep: float(0), wide: part('wide'), is: float(1) };
  look.ior = 1.31;
  look.roughnessNode = float(0.7);
  look.colorNode = WHITE;
  look.normalNode = seen(part('normal'));
  return look;
}

/** One broken piece, `size` meters large. */
export function lumpLook(size) {
  const look = new SnowMaterial();
  const at = positionWorld;
  const wide = max(length(dFdx(at)), length(dFdy(at))).toVar();
  const flat = vec2(at.x.add(at.y.mul(0.8)), at.z.sub(at.y.mul(0.6)));
  const grain = read('crumbs', 'crumbs', flat, dFdx(flat), dFdy(flat)).toVar();
  const even = normalize(normalWorldGeometry).toVar();
  const normal = normalize(even.sub(vec3(grain.x, 0, grain.y).mul(0.7))).toVar();
  const faces = dot(even, TO_SUN).toVar();
  // What looks down sees mostly the snow it lies on, and little light gets in there.
  const sky = mix(float(0.42), 1, smoothstep(-0.7, 0.55, even.y)).mul(grain.w.mul(0.5).add(0.5));
  look.snow = { calm: seen(even), sun: float(1), sky: sky.mul(reaches(at).y), glaze: float(0), deep: float(0), wide, is: float(1) };
  look.ior = 1.31;
  look.roughnessNode = float(0.85);
  look.colorNode = WHITE;
  look.normalNode = seen(normal);
  look.emissiveNode = behind(size.mul(max(faces.negate(), 0))).mul(smoothstep(0.12, -0.2, faces));
  return look;
}

/**
 * Dye that somebody sprayed on the snow: a line with a soft edge and drops beside it, gone where many skis went over it.
 * `spray`: -1 to 1 across the line, meters along it, how much dye, and how many meters of snow are left between here and the
 * open air toward the sun. `middle`: meters from the middle of the lane, where everybody skis.
 */
export function dyeLook(spray, middle) {
  const look = snowLook(vec4(0, 0, 0, 0), vec3(1));
  const line = vec2(spray.y, spray.x);
  const wobble = mx_noise_float(line.mul(vec2(1.7, 0.6))).mul(0.16).toVar();
  const off = abs(spray.x.add(wobble)).toVar();
  const drops = mx_noise_float(line.mul(vec2(26, 9))).mul(0.5).add(mx_noise_float(line.mul(vec2(71, 24))).mul(0.5)).toVar();
  const much = smoothstep(0.46, 0.1, off).mul(0.8).add(smoothstep(1, 0.3, off).mul(smoothstep(0.05, 0.5, drops)).mul(0.3)).mul(drops.mul(0.6).add(0.8)).toVar();
  const skied = smoothstep(2.1, 0.5, abs(middle)).mul(smoothstep(-0.25, 0.35, mx_noise_float(vec2(middle.mul(5), spray.x.mul(0.4))))).mul(0.6);
  const dye = saturate(much.mul(skied.oneMinus())).mul(spray.z).toVar();
  const blue = exp(dye.mul(vec3(-2.9, -2.1, -0.95))).toVar();
  look.colorNode = WHITE.mul(blue);
  look.emissiveNode = behind(spray.w).mul(smoothstep(0.3, 0.05, spray.w)).mul(blue);
  look.opacityNode = max(saturate(dye.mul(2.2)), smoothstep(0.16, 0.03, spray.w));
  return look;
}
