// How a drummer plays the same thing for two minutes without ever playing it twice.

/**
 * A drummer's bars: `a` and `b` in turn, `four` at the end of every four bars, `eight` at the end of every eight. Soft notes
 * come and go by chance (`ghosts` 0 to 1 says how many), the hard ones stay where they are.
 */
export function weave(dice, rows, count, { ghosts = 0.3, top = 2, sway = 1 } = {}) {
  const [a, b = a, four = b, eight = four] = rows;
  const out = [];
  for (let i = 0; i < count; i++) {
    const row = i % 8 === 7 ? eight : i % 4 === 3 ? four : i & 1 ? b : a;
    let bar = '';
    for (let s = 0; s < 16; s++) {
      const c = row[s];
      const near = row[s - 1] > '4' || row[s + 1] > '4';
      if (c === '.') bar += s & 1 && near && dice() < ghosts ? String(1 + Math.floor(dice() * top)) : '.';
      else if (c >= '1' && c <= '3' && dice() < ghosts * 0.6) bar += '.';
      else if (c >= '1' && c <= '7') bar += String(Math.max(1, Number(c) + Math.round((dice() * 2 - 1) * sway)));
      else bar += c;
    }
    out.push(bar);
  }
  return out;
}
