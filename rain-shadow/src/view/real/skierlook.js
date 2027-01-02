// What the clothes are made of: a jersey of knitted mesh with felt sewn on, washed-out denim, and the fleece of the hood. The
// sheets of everything sewn (art/skier_sew.py) hold no colors. They say how far inside of white and of navy each spot is, so
// the edge of a number is as sharp as the screen, however near you come. Threads, holes and pits are four small tiles that
// repeat (art/skier_sew_weave.py). Snow sticks to all of it in lumps.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, color, cross, dot, faceDirection, float, fwidth, int, length, max, mix, normalize, positionViewDirection, saturate, select, smoothstep, sqrt, step, texture, transformNormalToView, uv, varying,
  vec2, vec3, vec4,
} from 'three/tsl';
import { asCloth } from './skierlight.js';

const REACH = 4; // millimeters from full color to none, as in skier_sew.py
const TILES = [116, 90, 120, 64]; // how wide the tiles are on the cloth: mesh, felt, denim, fleece
const [MESH, FELT, DENIM, FLEECE] = [0, 1, 2, 3];

// As the owner's sheet shows them in white light.
const BLUE = { dark: color(0x020f58), middle: color(0x062991), light: color(0x1c49c6) };
const NAVY = { dark: color(0x070b28), light: color(0x131d48) };
const WHITE = { dark: color(0xa19fac), light: color(0xf8f6f8) };
const WOOL = { dark: color(0xaaa6b0), light: color(0xebe9ee) };
const JEANS = [0x1f2a40, 0x4a5870, 0x8796af, 0xb7c3d4, 0xe6eaf2].map((c) => color(c)); // from the bottom of a fold to a worn ridge

/** How much of the cloth is white with snow where the sheet says `where` it catches first, if `much` of it, 0 to 1, is. */
// Grains first, then a dusting with soft edges. Even at its most some cloth still shows.
export const covered = (where, much) => smoothstep(0, 0.55, where.sub(much.mul(0.85).oneMinus())).mul(smoothstep(0, 0.02, much)).mul(1.25).min(0.95);
export const SNOW = vec3(0.86, 0.88, 0.92);

/** Four square tiles below each other in one picture, as a stack. */
function stacked(t) {
  const { data, width } = t.image;
  const a = new THREE.DataArrayTexture(data, width, width, TILES.length);
  a.wrapS = a.wrapT = THREE.RepeatWrapping;
  a.minFilter = THREE.LinearMipmapLinearFilter;
  a.magFilter = THREE.LinearFilter;
  a.generateMipmaps = true;
  a.anisotropy = 8;
  a.needsUpdate = true;
  return a;
}

/** The shapes the clothes were given in Blender, mixed like the cloth itself is. Red and green: tilt, blue: how much sky it sees, and last if it sticks out. */
function mixed(folds, cloth, part, at) {
  const rest = part.x.add(part.y).add(part.z).add(part.w).oneMinus().max(0);
  const way = varying(vec2(part.dot(cloth.limbs.deep).add(rest.mul(cloth.trunk.deep)), part.dot(cloth.limbs.long).add(rest.mul(cloth.trunk.long))), 'clothPose');
  return Fn(() => {
    const k = way.toVar();
    const [a, b, c] = folds.map((t) => texture(t, at));
    return a.mul(k.x.add(k.y).oneMinus().max(0)).add(b.mul(k.x)).add(c.mul(k.y)).div(max(k.x.add(k.y), 1));
  })().toVar('fold');
}

/** Through several colors, evenly. */
const ladder = (list, t) => list.slice(1).reduce((c, next, i) => mix(c, next, saturate(t.mul(list.length - 1).sub(i))), list[0]);
const size = (t) => [t.image.width, t.image.height];

/**
 * `folds`: a texture for each of the poses. `sewn`: how the seams and everything sewn on are tilted, then white and navy, on the
 * jersey. `worn`: the same for hood and jeans, and then how light and how much thread. `weave`: the tiles. `snow`: how much sticks
 * to legs, arms, front and back.
 */
export function clothLook(cloth, { folds, sewn, worn, weave }, snow) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, metalness: 0, roughness: 1 });
  m.positionNode = cloth.position;

  // All pieces lie on one table. The jersey has a picture of its own, from the top of the table down, the rest has the other.
  const [wide, high] = size(folds[0]);
  const [aw, ah] = size(sewn);
  const [bw, bh] = size(worn);
  const top = (ah / aw); // in widths of the table
  const at = uv();
  const part = attribute('part', 'vec4');
  const fold = mixed(folds, cloth, part, vec2(at.x, at.y.mul(wide / high)));
  const upper = step(at.y, top);
  const sheet = mix(texture(worn, vec2(at.x, at.y.sub(top).mul(bw / bh).max(0))), texture(sewn, vec2(at.x, at.y.div(top).min(1))), upper).toVar('sewn');

  const mm = varying(attribute('mm', 'vec2'), 'clothMm'); // where on the cloth, so thread is equally thick everywhere
  const made = varying(attribute('ahead', 'vec4').yzw, 'clothKind'); // x denim, y fleece, neither: the jersey
  const jeans = made.x.toVar('jeans');
  const wool = made.y.toVar('wool');
  const knit = jeans.add(wool).oneMinus().max(0).toVar('knit');

  // Inside of a color by half a pixel is all of it, outside by half a pixel none. From far away the sheet has already mixed them.
  const pixel = length(fwidth(mm)).mul(0.7).clamp(0.45, 2 * REACH).toVar('clothPixel');
  const far = sheet.zw.mul(2).sub(1).mul(REACH).toVar(); // millimeters inside of white and navy
  const inside = (s) => saturate(s.div(pixel).add(0.5));
  const white = inside(far.x.add(max(far.x.sub(1.9), 0).mul(6))).mul(knit).toVar('clothWhite');
  const navy = inside(far.y).mul(knit).mul(white.oneMinus()).toVar('clothNavy');
  const felt = smoothstep(0.90, 0.97, sheet.z).mul(knit).toVar('clothFelt'); // stripes never get that far
  const thread = sheet.w.mul(jeans).toVar('clothThread');

  const tiles = stacked(weave);
  const kind = select(jeans.greaterThan(0.5), int(DENIM), select(wool.greaterThan(0.5), int(FLEECE), select(felt.greaterThan(0.5), int(FELT), int(MESH)))).toVar();
  const meshed = select(kind.equal(int(MESH)), float(1), float(0)).toVar();
  const tile = texture(tiles, mm.div(select(kind.equal(int(DENIM)), float(TILES[DENIM]), mix(float(TILES[FELT]), TILES[MESH], meshed)))).depth(kind).toVar('weave');
  // Holes only where the mesh is bare: not on the smooth ground around a sign, and on the white stripes they are just dents.
  const bare = smoothstep(0.17, 0.04, sheet.z).toVar();
  const dents = smoothstep(0.80, 0.85, sheet.z).mul(felt.oneMinus()).toVar();
  const holes = tile.z.mul(meshed).mul(knit).mul(bare.mul(navy.mul(0.45).oneMinus()).add(dents.mul(0.3))).toVar('clothHoles');
  const pits = tile.z.mul(felt).toVar();
  const yarn = tile.w.sub(0.5).mul(2).toVar(); // -1 dark, 1 light

  // Most of it lies low on the legs and where the arms end, and on the side that was down.
  const limb = varying(vec2(saturate(part.x.add(part.y)), saturate(part.z.add(part.w))), 'clothLimb');
  const ahead = varying(attribute('ahead', 'vec4').x, 'clothAhead');
  const much = limb.x.mul(snow.x).add(limb.y.mul(snow.y)).add(saturate(limb.x.add(limb.y).oneMinus()).mul(mix(snow.w, snow.z, ahead))).toVar();
  const lump = (k) => texture(tiles, mm.div(k)).depth(int(FLEECE)).z;
  const snowy = Fn(() => covered(lump(420).mul(0.42).add(lump(130).mul(0.34)).add(fold.z.oneMinus().mul(0.3)), much))().toVar('snowy');

  m.normalNode = Fn(() => {
    // On smooth ground and on white the loops are finer than on the bare mesh.
    const rough = knit.mul(mix(0.45, 1, bare)).mul(white.mul(mix(0.55, 0.15, felt)).oneMinus()).add(jeans.mul(0.55)).add(wool.mul(0.75));
    const small = tile.xy.mul(2).sub(1).mul(rough);
    const t = fold.xy.mul(2).sub(1).mul(1.45).add(sheet.xy.sub(128 / 255).mul(2).mul(1.15).add(small).mul(snowy.mul(0.8).oneMinus())).toVar();
    const n = normalize(cloth.out).toVar();
    const a = normalize(cloth.along.sub(n.mul(dot(n, cloth.along)))).toVar();
    const up = cross(n, a);
    const z = sqrt(saturate(dot(t, t).oneMinus()).max(0.04));
    // The inside shows where the cloth as a whole turns away. Asking the triangle would let thin slivers in a fold flash.
    const within = dot(transformNormalToView(n), positionViewDirection).lessThan(-0.12).and(faceDirection.lessThan(0));
    return transformNormalToView(normalize(a.mul(t.x).add(up.mul(t.y)).add(n.mul(z)))).mul(select(within, -1, 1));
  })();

  // Where the cloth folds in it is darker than the missing light alone would make it, and a ridge is lighter: that is how it is drawn.
  const out = fold.w.sub(0.5).mul(2).toVar(); // -1 in a valley, 1 on a ridge
  const open = fold.z.toVar('clothOpen');
  const lit = out.mul(0.58).add(smoothstep(0.15, 0.95, open).mul(0.8)).sub(0.66).toVar(); // about 0 where the cloth is flat

  // Jersey: thread is darker beside a hole, the felt throws a little shadow on what lies under it, and has a light edge.
  const under = smoothstep(-2.6, 0, far.x).mul(white.oneMinus()).mul(0.35).oneMinus();
  const t = saturate(lit.mul(0.62).add(yarn.mul(mix(0.20, 0.46, bare))).add(0.5)).toVar();
  const blue = ladder([BLUE.dark, BLUE.middle, BLUE.light], t);
  const dark = mix(NAVY.dark, NAVY.light, saturate(lit.mul(0.5).add(yarn.mul(0.35)).add(0.5)));
  const roll = smoothstep(4.6, 2.2, far.x.add(felt.mul(3))).mul(0.12); // light on the rolled edge
  const pale = mix(WHITE.dark, WHITE.light, saturate(lit.mul(0.55).add(yarn.mul(mix(0.30, 0.16, felt))).add(0.74).add(roll).sub(pits.mul(1.0)).sub(holes.mul(1.9))));
  const jersey = mix(mix(blue, dark, navy).mul(under).mul(holes.mul(0.86).oneMinus()), pale, white);

  // Denim wears off where a fold sticks out, and stays dark at the bottom of it.
  const worn_ = saturate(sheet.z.add(out.mul(0.26)).add(smoothstep(0.1, 0.9, open).mul(0.38)).sub(0.31).add(yarn.mul(0.34)));
  const denim = mix(ladder(JEANS, worn_), JEANS[4], thread.mul(0.7));
  const fleece = mix(WOOL.dark, WOOL.light, saturate(lit.mul(0.45).add(sheet.z.sub(0.5).mul(0.9)).add(yarn.mul(0.22)).add(0.78)));
  const c = jersey.mul(knit).add(denim.mul(jeans)).add(fleece.mul(wool)).toVar('clothColor');
  m.colorNode = mix(c, SNOW, snowy);
  asCloth(m, open.mul(holes.mul(0.6).oneMinus()), { hairy: mix(float(0.3), 0.2, snowy), deep: knit.mul(0.45).add(jeans.mul(0.4)).add(wool.mul(0.2)).mul(snowy.oneMinus()), vivid: jeans.mul(0.4).mul(snowy.oneMinus()), even: vec4(JEANS[2], jeans.mul(0.32).mul(snowy.oneMinus())) });
  return { material: m };
}
