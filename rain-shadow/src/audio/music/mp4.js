// The sound out of a film. Most browsers read the sound of an .mp4 or .mov by themselves. Where one refuses because there is a
// picture in it, this takes the pieces of sound out of the file and puts them one after the other, each with the short
// header of a plain .aac file, and that every browser can read.
//
//   soundOf(arrayBuffer) -> ArrayBuffer, or null if there is no AAC in it

const INSIDE = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

export function soundOf(file) {
  const v = new DataView(file);
  const name = (at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

  /** Every box between two places: [name, where its inside starts, where it ends]. */
  function* boxes(at, end) {
    while (at + 8 <= end) {
      let size = v.getUint32(at);
      let head = 8;
      if (size === 1) {
        size = Number(v.getBigUint64(at + 8));
        head = 16;
      } else if (size === 0) size = end - at;
      if (size < head || at + size > end) return;
      yield [name(at + 4), at + head, at + size];
      at += size;
    }
  }

  const tracks = [];
  const walk = (at, end, track) => {
    for (const [kind, from, to] of boxes(at, end)) {
      const mine = kind === 'trak' ? {} : track;
      if (kind === 'trak') tracks.push(mine);
      if (INSIDE.has(kind)) walk(from, to, mine);
      else if (mine) mine[kind] = [from, to];
    }
  };
  walk(0, file.byteLength, null);

  for (const t of tracks) {
    if (!t.stsd || !t.stsz || !t.stsc || !(t.stco || t.co64)) continue;
    const config = configOf(t.stsd);
    if (!config) continue;
    return join(piecesOf(t), config);
  }
  return null;

  /** The two bytes that say how the AAC was made: kind, rate, channels. They lie at the bottom of a few nested lists. */
  function configOf([from, to]) {
    for (const [kind, at, end] of boxes(from + 8, to)) {
      if (kind !== 'mp4a') continue;
      const version = v.getUint16(at + 8);
      const inside = at + 28 + (version === 1 ? 16 : version === 2 ? 36 : 0);
      const found = find(inside, end);
      if (found) return found;
    }
    return null;
  }

  function find(at, end) {
    for (const [kind, from, to] of boxes(at, end)) {
      if (kind === 'wave') { // QuickTime puts one more box round it
        const found = find(from, to);
        if (found) return found;
      }
      if (kind !== 'esds') continue;
      let p = from + 4;
      while (p < to) {
        const tag = v.getUint8(p++);
        let size = 0;
        let byte;
        do {
          byte = v.getUint8(p++);
          size = (size << 7) | (byte & 127);
        } while (byte & 128 && p < to);
        if (tag === 3) p += 3; // and go on inside it
        else if (tag === 4) {
          if (v.getUint8(p) !== 0x40) return null; // not AAC
          p += 13;
        } else if (tag === 5) {
          const a = v.getUint8(p);
          const b = v.getUint8(p + 1);
          const kindOf = a >> 3;
          const rate = ((a & 7) << 1) | (b >> 7);
          if (rate > 12 || kindOf === 0 || kindOf === 31) return null;
          return { kind: Math.min(kindOf, 4) === kindOf ? kindOf : 2, rate, channels: (b >> 3) & 15 };
        } else p += size;
      }
    }
    return null;
  }

  /** Where every piece of sound lies in the file: [from, how long]. */
  function piecesOf(t) {
    const [sz] = t.stsz;
    const all = v.getUint32(sz + 4);
    const count = v.getUint32(sz + 8);
    const sizeOf = (i) => all || v.getUint32(sz + 12 + i * 4);
    const long = Boolean(t.co64);
    const [co] = t.co64 || t.stco;
    const chunks = v.getUint32(co + 4);
    const startOf = (i) => (long ? Number(v.getBigUint64(co + 8 + i * 8)) : v.getUint32(co + 8 + i * 4));
    const [sc] = t.stsc;
    const runs = v.getUint32(sc + 4);
    const out = [];
    let run = 0;
    let i = 0;
    for (let c = 0; c < chunks && i < count; c++) {
      while (run + 1 < runs && v.getUint32(sc + 8 + (run + 1) * 12) <= c + 1) run++;
      const many = v.getUint32(sc + 8 + run * 12 + 4);
      let at = startOf(c);
      for (let k = 0; k < many && i < count; k++, i++) {
        out.push([at, sizeOf(i)]);
        at += sizeOf(i);
      }
    }
    return out.filter(([at, size]) => size > 0 && at + size <= file.byteLength);
  }

  function join(pieces, { kind, rate, channels }) {
    const out = new Uint8Array(pieces.reduce((sum, [, size]) => sum + size + 7, 0));
    const from = new Uint8Array(file);
    let p = 0;
    for (const [at, size] of pieces) {
      const n = size + 7;
      out.set([0xff, 0xf1, ((kind - 1) << 6) | (rate << 2) | (channels >> 2), ((channels & 3) << 6) | (n >> 11), (n >> 3) & 255, ((n & 7) << 5) | 31, 0xfc], p);
      out.set(from.subarray(at, at + size), p + 7);
      p += n;
    }
    return out.buffer;
  }
}
