// Lists of numbers travel as text inside JSON files. art/tight.py has packed them, and says there how. This is the way back.

/** Puts the lists of numbers back where they belong in what came as JSON. Files without packed lists stay as they are. */
export async function loosen(all) {
  if (!all.zip) return all;
  const { zip, ...rest } = all;
  const open = new Blob([raw(zip)]).stream().pipeThrough(new DecompressionStream('deflate'));
  return walk(rest, new Uint8Array(await new Response(open).arrayBuffer()));
}

const raw = (text) => {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const s = atob(text);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
};
const KINDS = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, u4: Uint32Array };
function walk(v, bytes) {
  if (Array.isArray(v)) return typeof v[0] === 'object' ? v.map((x) => walk(x, bytes)) : v;
  if (!v || typeof v !== 'object') return v;
  if (!v['#']) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, bytes)]));
  const [kind, start, many, how] = v['#'];
  const out = new KINDS[kind](many);
  const size = out.BYTES_PER_ELEMENT;
  // First come all the lowest bytes, then all the next ones.
  for (let b = 0; b < size; b++) for (let i = 0, at = start + b * many; i < many; i++) out[i] |= bytes[at + i] << (8 * b);
  if (how === -1) {
    // Triangles: how many steps back from the newest corner.
    for (let i = 0, next = 0; i < many; i++) if ((out[i] = next - out[i]) === next) next++;
  } else if (how > 0) {
    // Every number is how far it is from the one before. Odd ones go down.
    for (let i = 0; i < many; i++) {
      const d = size === 1 ? out[i] & 255 : out[i];
      out[i] = (d >>> 1 ^ -(d & 1)) + (i < how ? 0 : out[i - how]);
    }
  }
  return out;
}
/** A list as the numbers it was, also from files whose lists are plain text. */
export const list = (from, Kind) => {
  const b = typeof from === 'string' ? raw(from) : from;
  if (b instanceof Kind) return b;
  return new Kind(b.buffer, b.byteOffset, b.byteLength / Kind.BYTES_PER_ELEMENT);
};
