// Pictures take a lot of room on the graphics chip: four bytes for every point. Nearly every chip can also read a tighter
// kind, called BC7. There, 4 by 4 points share 16 bytes: two colors, and for each point how far it is from one to the
// other. That is a quarter of the room, and quicker to read. WebP files can't hold that, so each picture is packed anew
// here, on the graphics chip itself, in a few thousandths of a second, behind the opening photo.
//
// It suits pictures whose channels go up and down together. Where four unrelated numbers lie in one picture, like in the
// snow close up, it would smear them into each other. Those stay as they are.

import * as THREE from 'three/webgpu';

const CODE = /* wgsl */ `
struct Plan { size: vec2u, next: vec2u, layer: u32, seen: u32, start: u32, plain: u32 }
@group(0) @binding(0) var<uniform> plan: Plan;
@group(0) @binding(1) var picture: texture_2d_array<f32>;
@group(0) @binding(2) var smaller: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(3) var<storage, read_write> packed: array<vec4u>;

fn light(c: vec4f) -> vec4f {
  let l = select(pow((c.rgb + 0.055) / 1.055, vec3f(2.4)), c.rgb / 12.92, c.rgb <= vec3f(0.04045));
  return vec4f(select(c.rgb, l, plan.seen == 1u), c.a);
}
fn screen(c: vec4f) -> vec4f {
  let s = select(1.055 * pow(c.rgb, vec3f(1.0 / 2.4)) - 0.055, c.rgb * 12.92, c.rgb <= vec3f(0.0031308));
  return vec4f(select(c.rgb, s, plan.seen == 1u), c.a);
}
fn at(p: vec2i) -> vec4f { return light(textureLoad(picture, clamp(p, vec2i(0), vec2i(plan.size) - 1), plan.layer, 0)); }

// The next smaller copy. Colors are mixed as light, everything else as it is.
@compute @workgroup_size(8, 8) fn shrink(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= plan.next)) { return; }
  let p = (vec2f(id.xy) + 0.5) * vec2f(plan.size) / vec2f(plan.next) - 0.5;
  let i = vec2i(floor(p));
  let f = fract(p);
  let c = mix(mix(at(i), at(i + vec2i(1, 0)), f.x), mix(at(i + vec2i(0, 1)), at(i + vec2i(1, 1)), f.x), f.y);
  textureStore(smaller, id.xy, plan.layer, screen(c));
}

const PARTS = array<f32, 16>(0.0, 4.0, 9.0, 13.0, 17.0, 21.0, 26.0, 30.0, 34.0, 38.0, 43.0, 47.0, 51.0, 55.0, 60.0, 64.0);
var<private> spots: array<vec4f, 16>;
var<private> bits: vec4u;
var<private> used: u32;
fn put(value: u32, many: u32) {
  let word = used / 32u;
  let off = used % 32u;
  bits[word] |= value << off;
  if (off + many > 32u) { bits[word + 1u] |= value >> (32u - off); }
  used += many;
}

struct Ends { a: vec4f, b: vec4f, p: vec2u, off: f32 }
struct Near { to: vec4f, p: u32, off: f32 }
/** The closest color that can be written down: 7 bits for each channel and one last bit for all of them. */
fn round7(c: vec4f) -> Near {
  var best = Near(vec4f(0), 0u, 1e9);
  for (var p = 0u; p < 2u; p++) {
    let q = clamp(round((c - f32(p)) / 2), vec4f(0), vec4f(127)) * 2 + f32(p);
    let d = q - c;
    let off = dot(d, d);
    if (off < best.off) { best = Near(q, p, off); }
  }
  return best;
}
fn part(c: vec4f, a: vec4f, way: vec4f, long: f32) -> u32 {
  // The sixteen steps are nearly even, so the nearest is this one or a neighbor.
  let t = clamp(dot(c - a, way) / long, 0.0, 1.0) * 64;
  let k = i32(round(t * 15 / 64));
  var best = k;
  var off = abs(PARTS[k] - t);
  for (var n = max(k - 1, 0); n <= min(k + 1, 15); n++) {
    let o = abs(PARTS[n] - t);
    if (o < off) { off = o; best = n; }
  }
  return u32(best);
}
fn count(a: vec4f, b: vec4f) -> Ends {
  let A = round7(a);
  let B = round7(b);
  let way = B.to - A.to;
  let long = max(dot(way, way), 1e-3);
  var off = 0.0;
  for (var i = 0u; i < 16u; i++) {
    let d = A.to + way * PARTS[part(spots[i], A.to, way, long)] / 64 - spots[i];
    off += dot(d, d);
  }
  return Ends(A.to, B.to, vec2u(A.p, B.p), off);
}

@compute @workgroup_size(8, 8) fn pack(@builtin(global_invocation_id) id: vec3u) {
  let size = (plan.size + 3) / 4;
  if (any(id.xy >= size)) { return; }
  var middle = vec4f(0);
  for (var i = 0u; i < 16u; i++) {
    let p = min(id.xy * 4 + vec2u(i % 4, i / 4), plan.size - 1);
    var c = round(textureLoad(picture, p, plan.layer, 0) * 255);
    if (plan.plain == 1u) { c.a = 255; }
    spots[i] = c;
    middle += c / 16;
  }
  // The way along which these sixteen differ most.
  var m = mat4x4f();
  for (var i = 0u; i < 16u; i++) {
    let d = spots[i] - middle;
    m += mat4x4f(d * d.x, d * d.y, d * d.z, d * d.w);
  }
  var way = vec4f(m[0][0], m[1][1], m[2][2], m[3][3]) + vec4f(1e-3, 2e-3, 1.5e-3, 1e-3);
  // Start from the channel that differs most, or two that go against each other could cancel out.
  let most = max(max(way.x, way.y), max(way.z, way.w));
  if (way.x == most) { way = m[0]; } else if (way.y == most) { way = m[1]; } else if (way.z == most) { way = m[2]; } else { way = m[3]; }
  way += vec4f(1e-4);
  for (var n = 0; n < 6; n++) { way = m * (way / max(length(way), 1e-9)) + vec4f(1e-7); }
  way = way / length(way);
  var low = 1e9;
  var high = -1e9;
  for (var i = 0u; i < 16u; i++) {
    let t = dot(spots[i] - middle, way);
    low = min(low, t);
    high = max(high, t);
  }
  var best = count(clamp(middle + way * low, vec4f(0), vec4f(255)), clamp(middle + way * high, vec4f(0), vec4f(255)));
  // Then ask: with the steps chosen like this, which two ends would fit best? Twice is enough.
  for (var n = 0; n < 2; n++) {
    let long = max(dot(best.b - best.a, best.b - best.a), 1e-3);
    var aa = 0.0;
    var ab = 0.0;
    var bb = 0.0;
    var x = vec4f(0);
    var y = vec4f(0);
    for (var i = 0u; i < 16u; i++) {
      let t = PARTS[part(spots[i], best.a, best.b - best.a, long)] / 64;
      aa += (1 - t) * (1 - t);
      ab += (1 - t) * t;
      bb += t * t;
      x += spots[i] * (1 - t);
      y += spots[i] * t;
    }
    let det = aa * bb - ab * ab;
    if (abs(det) < 1e-4) { break; }
    let next = count(clamp((x * bb - y * ab) / det, vec4f(0), vec4f(255)), clamp((y * aa - x * ab) / det, vec4f(0), vec4f(255)));
    if (next.off >= best.off) { break; }
    best = next;
  }
  let long = max(dot(best.b - best.a, best.b - best.a), 1e-3);
  var steps: array<u32, 16>;
  for (var i = 0u; i < 16u; i++) { steps[i] = part(spots[i], best.a, best.b - best.a, long); }
  // The first step has to be one of the lower eight: turn everything around if it isn't.
  if (steps[0] > 7) {
    best = Ends(best.b, best.a, best.p.yx, best.off);
    for (var i = 0u; i < 16u; i++) { steps[i] = 15 - steps[i]; }
  }
  bits = vec4u(0);
  used = 0;
  put(64, 7);
  let a = vec4u(best.a) >> vec4u(1);
  let b = vec4u(best.b) >> vec4u(1);
  for (var c = 0; c < 4; c++) { put(a[c], 7); put(b[c], 7); }
  put(best.p.x, 1);
  put(best.p.y, 1);
  put(steps[0], 3);
  for (var i = 1; i < 16; i++) { put(steps[i], 4); }
  packed[plan.start + id.y * size.x + id.x] = bits;
}`;

let chip = null; // { device, shrink, pack }

/**
 * Whose graphics chip packs the pictures. If it can't read packed ones, or says so and then gets them wrong (drawing on the
 * processor does), pictures simply stay as they are. Answers whether it works.
 */
export async function usePress(device) {
  chip = null;
  if (!device?.features.has('texture-compression-bc')) return false;
  try {
    const module = device.createShaderModule({ code: CODE });
    const make = (entryPoint) => device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint } });
    chip = { device, tools: await Promise.all([make('shrink'), make('pack')]) };
    if (await honest(device)) return true;
  } catch (e) {
    console.info('Pictures stay unpacked:', e);
  }
  chip = null;
  return false;
}
export const canPress = () => chip !== null;

/** Pack a small picture, let the chip read it back, and compare. */
async function honest(device) {
  const SIDE = 16;
  const at = (x, y) => [40 + x * 12, 60 + y * 8, 200 - x * 9, 255];
  const spots = Uint8ClampedArray.from({ length: SIDE * SIDE * 4 }, (_, i) => at((i >> 2) % SIDE, (i >> 2) / SIDE | 0)[i % 4]);
  const image = await createImageBitmap(new ImageData(spots, SIDE, SIDE), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { mipmaps: [{ data }] } = await press(image, { plain: true });
  const t = device.createTexture({ size: [SIDE, SIDE], format: 'bc7-rgba-unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: t }, data, { bytesPerRow: SIDE * 4 }, [SIDE, SIDE]);
  const size = SIDE * SIDE * 4;
  const out = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const back = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const code = `@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var<storage, read_write> o: array<u32>;
    @compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) i: vec3u) { o[i.y * ${SIDE} + i.x] = pack4x8unorm(textureLoad(t, i.xy, 0)); }`;
  const tool = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }) } });
  const orders = device.createCommandEncoder();
  const pass = orders.beginComputePass();
  pass.setPipeline(tool);
  pass.setBindGroup(0, device.createBindGroup({ layout: tool.getBindGroupLayout(0), entries: [{ binding: 0, resource: t.createView() }, { binding: 1, resource: { buffer: out } }] }));
  pass.dispatchWorkgroups(SIDE / 8, SIDE / 8);
  pass.end();
  orders.copyBufferToBuffer(out, 0, back, 0, size);
  device.queue.submit([orders.finish()]);
  await back.mapAsync(GPUMapMode.READ);
  const got = new Uint8Array(back.getMappedRange());
  let off = 0;
  for (let i = 0; i < size; i++) off = Math.max(off, Math.abs(got[i] - spots[i]));
  for (const thing of [t, out, back]) thing.destroy();
  return off < 24;
}

let turn = Promise.resolve(); // one after the other, or all of them would need their room at the same time

/**
 * Packs a picture with all its smaller copies. `deep` is how many square sheets lie below each other in it. `plain` says
 * that nobody reads the fourth number. Returns a texture for three.js.
 */
export function press(image, { deep = 1, seen = false, plain = false } = {}) {
  const job = turn.then(() => work(image, deep, seen, plain));
  turn = job.catch(() => {});
  return job;
}

async function work(image, deep, seen, plain) {
  const { device, tools } = chip;
  const [shrink, pack] = tools;
  const wide = image.width;
  const high = image.height / deep;
  const levels = Math.floor(Math.log2(Math.max(wide, high))) + 1;
  const { TEXTURE_BINDING, COPY_DST, RENDER_ATTACHMENT, STORAGE_BINDING } = GPUTextureUsage;
  const open = device.createTexture({
    size: [wide, high, deep], mipLevelCount: levels, format: 'rgba8unorm',
    usage: TEXTURE_BINDING | COPY_DST | RENDER_ATTACHMENT | STORAGE_BINDING,
  });
  for (let i = 0; i < deep; i++) {
    device.queue.copyExternalImageToTexture({ source: image, origin: [0, i * high] }, { texture: open, origin: [0, 0, i] }, [wide, high]);
  }
  const sizes = Array.from({ length: levels }, (_, k) => {
    const w = Math.max(1, wide >> k);
    const h = Math.max(1, high >> k);
    return { w, h, blocks: Math.ceil(w / 4) * Math.ceil(h / 4) };
  });
  const all = sizes.reduce((sum, { blocks }) => sum + blocks * deep, 0) * 16;
  const store = device.createBuffer({ size: all, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const back = device.createBuffer({ size: all, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const plans = [];
  const orders = device.createCommandEncoder();
  const pass = orders.beginComputePass();
  const run = (tool, level, layer, to, start, fill, x, y) => {
    const { w, h } = sizes[level];
    const plan = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    plans.push(plan);
    device.queue.writeBuffer(plan, 0, new Uint32Array([w, h, to?.w ?? 0, to?.h ?? 0, layer, seen ? 1 : 0, start, plain ? 1 : 0]));
    const view = open.createView({ dimension: '2d-array', baseMipLevel: level, mipLevelCount: 1 });
    pass.setPipeline(tool);
    pass.setBindGroup(0, device.createBindGroup({ layout: tool.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: plan } }, { binding: 1, resource: view }, fill] }));
    pass.dispatchWorkgroups(Math.ceil(x / 8), Math.ceil(y / 8));
  };
  let start = 0; // in blocks
  sizes.forEach(({ w, h, blocks }, k) => {
    for (let i = 0; i < deep; i++) {
      run(pack, k, i, null, start, { binding: 3, resource: { buffer: store } }, Math.ceil(w / 4), Math.ceil(h / 4));
      start += blocks;
      const next = sizes[k + 1];
      if (next) run(shrink, k, i, next, 0, { binding: 2, resource: open.createView({ dimension: '2d-array', baseMipLevel: k + 1, mipLevelCount: 1 }) }, next.w, next.h);
    }
  });
  pass.end();
  orders.copyBufferToBuffer(store, 0, back, 0, all);
  device.queue.submit([orders.finish()]);
  await back.mapAsync(GPUMapMode.READ);
  const bytes = new Uint8Array(back.getMappedRange().slice(0));
  for (const thing of [back, store, open, ...plans]) thing.destroy();
  let from = 0;
  const copies = sizes.map(({ w, h, blocks }) => ({ data: bytes.subarray(from, (from += blocks * deep * 16)), width: w, height: h }));
  const t = deep > 1
    ? new THREE.CompressedArrayTexture(copies, wide, high, deep, THREE.RGBA_BPTC_Format, THREE.UnsignedByteType)
    : new THREE.CompressedTexture(copies, wide, high, THREE.RGBA_BPTC_Format, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}
