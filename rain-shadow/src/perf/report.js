// The words for the speed test. It begins with one sentence that says what it all means. The first half is
// for somebody who doesn't write code, the technical detail is below it.
//
// The page shows it in a normal font and it gets pasted into a message, so there are no columns that only
// line up in a code font: one fact on each line.

const FRAME = 1000 / 60; // ms for one frame at 60 a second
const SPARE = 4; // ms to keep free in every frame (p.75)

const PARTS = [
  // name in the numbers, name in the text, goal in ms (p.22)
  ['ground', 'Snow and sand, with their grooves', 3],
  ['trees', 'Trees and everything people built', 2],
  ['shadows', 'Shadows', 1.5],
  ['skier', 'The skier', 1.5],
  ['marks', 'Powder, loose snow in the air, and old tracks', 1.5],
  ['rest', 'Sky and film: the sky, smooth edges, glow, blur and colors', 2],
  ['all', 'All of it together', 12],
];

export function writeReport(f) {
  const sums = addUp(f);
  return [title(f), '', ...warnings(f), verdict(f, sums), '', ...fourNumbers(f, sums), ...howBig(f, sums), '', ...detail(f, sums)].join('\n');
}

/** Everything the sentences need to know. */
function addUp(f) {
  const slow = (list) => under(list, 0.99);
  const late = f.gap.filter((x) => x > f.late).length;
  return {
    screen: { usual: median(f.gap), slow: slow(f.gap) },
    work: { usual: median(f.work), slow: slow(f.work) },
    chip: { usual: median(f.chip), slow: slow(f.chip) },
    late,
    holds: f.frames > 0 && late <= f.frames * 0.01,
    answers: f.timers && f.chip.length > 0, // does this browser time the graphics chip?
    slowest: f.stills.reduce((a, b) => (a && a.parts.all.chip >= b.parts.all.chip ? a : b), null),
    sizes: sizesOf(f.stills),
  };
}

// ------------------------------------------------------------------------------ for anybody

const title = (f) => `RAIN SHADOW, SPEED TEST\n${when(f.date)}`;

/** Whatever makes the numbers worthless comes first. */
function warnings(f) {
  const out = [];
  const again = 'Run it again and leave this window in front.';
  if (f.machine.software) {
    out.push('These numbers mean nothing for a real computer: here the processor does the drawing, not a graphics chip.', '');
  }
  if (f.hidden) out.push(`These numbers don’t count: the page was hidden during the test. ${again}`, '');
  else if (f.unfocused > 5) out.push(`These numbers don’t count: another window was in use during the test. ${again}`, '');
  if (f.run !== 60 || f.shrink !== 1) {
    const sizes = f.shrink === 1 ? '' : `, sizes divided by ${f.shrink}`;
    out.push(`This was a short check, not the real test: ${f.run} seconds of skiing${sizes}.`, '');
  }
  return out;
}

function fourNumbers(f, { screen, work, chip, late, answers, slowest }) {
  const took = (which) => `The work took the processor ${ms(work[which])} ms`
    + `${answers ? ` and the graphics chip ${ms(chip[which])} ms` : ''}.`;
  const rate = many(Math.round(1000 / screen.usual), 'frame');
  const tooLate = late === 0 ? `None of the ${big(f.frames)} frames` : `${big(late)} of the ${big(f.frames)} frames`;
  const heap = f.memory.at(-1);
  return [
    'The four numbers. A ms is a thousandth of a second. At 60 frames a second, each frame has 16.7 of them.', '',
    `1. The usual frame: ${ms(screen.usual)} ms on the screen, which is ${rate} a second. ${took('usual')}`, '',
    `2. The slowest 1 in 100: ${ms(screen.slow)} ms on the screen. ${took('slow')} ${tooLate} came too late for 60 a second.`, '',
    ...eachPart(f, answers, slowest), '',
    `4. The memory in use: ${heap ? `${mb(heap)} MB for the game’s own data and ` : ''}`
      + `at least ${mb(f.graphics)} MB for the graphics chip. The goal for the graphics chip is under 600.`, '',
  ];
}

/** One moment, so that the parts add up. The other moments are in the detail. */
function eachPart({ stills }, answers, slowest) {
  if (!answers) return ['3. The time each part takes: this browser doesn’t say how long the graphics chip needs. Chrome does.'];
  if (!slowest) return ['3. The time each part takes: not measured.'];
  const which = stills.length > 1 ? `, the slowest of ${stills.length} moments held still` : ', held still';
  return [
    `3. The time each part takes on the graphics chip. This is ${slowest.name}${which}:`,
    ...PARTS.map(([key, name, goal]) => {
      const part = slowest.parts[key];
      if (!part) return `${name}: nothing to draw.`;
      return `${name}: ${cost(part.chip)} ms, give or take ${ms(part.sure, 2)}. The goal is ${goal}.`;
    }),
  ];
}

function howBig(f, { sizes, answers }) {
  if (!answers || !sizes.length) return [];
  return [
    'How big a picture can it draw? In the slowest moment that takes:',
    ...sizes.map((s) => `${sizeName(s)}: ${ms(s.worst, 2)} ms, give or take ${ms(s.sure, 2)}.`),
    '',
  ];
}

/** What one of the sizes was. */
const sizeName = (s) => `${by({ w: s.wide, h: s.high })}${s.calm ? ', with what nobody misses much taken away' : ''}`;

/** One plain sentence: which size, and does it hold 60? */
function verdict({ hz }, { sizes: all, answers, holds, work }) {
  const sizes = all.filter((s) => !s.calm);
  const room = FRAME - SPARE;
  const fits = sizes.find((s) => s.worst + (s.sure || 0) <= room);
  const least = sizes.at(-1);
  let size;
  let good = true;
  if (!answers || !least) {
    const why = answers ? 'that part of the test is missing' : 'the browser doesn’t time the graphics chip';
    size = `Nobody can say which size this machine can afford, because ${why}`;
  } else if (work.usual > room) {
    size = `The processor alone needs ${ms(work.usual)} ms, so no size leaves 4 ms to spare`;
    good = false;
  } else if (!fits) {
    size = `This machine can’t afford any of these sizes with 4 ms to spare, not even ${least.wide} by ${least.high}`;
    good = false;
  } else size = `This machine can afford to draw at ${fits.wide} by ${fits.high} with 4 ms to spare`;
  if (holds) return `${size}, ${good ? 'and' : 'but'} the game holds 60 frames a second.`;
  if (hz < 55) {
    return `${size}, but nobody can say whether the game holds 60 frames a second, because the browser showed only `
      + `${ms(hz, 0)} even with nothing to draw, as Chrome does when the battery is low.`;
  }
  return `${size}, ${good ? 'but' : 'and'} the game does not hold 60 frames a second.`;
}

// ------------------------------------------------------------------------------ for the builder

function detail(f, { chip, answers, slowest, sizes }) {
  const { machine, seen, stills, memory } = f;
  const out = ['TECHNICAL DETAIL', ''];
  const say = (...parts) => out.push(parts.filter(Boolean).join(' '));

  say(`Browser: ${machine.browser}`);
  say('Graphics chip:', machine.chip && `${machine.chip}.`, `WebGPU calls it “${machine.webgpu || 'unknown'}”,`,
    `WebGL “${machine.webgl || 'unknown'}”.`, machine.software && 'A software renderer.');
  say(`Screen: ${screenWords()}. It shows ${ms(f.hz)} pictures a second, measured before the start with nothing to draw.`);
  say(`Draw size during the run: ${by(f.size)} pixels with 4x antialiasing, in a window of ${innerWidth} by ${innerHeight} points.`);
  if (machine.power) say(`Power: ${machine.power}.`);
  if (machine.threads) say(`Processor threads: ${machine.threads}.`);

  const did = [many(seen.stops, 'hard stop'), many(seen.falls, 'fall'), `${seen.trees ? 'through' : 'not yet through'} the trees`];
  say(`The run: ${f.run} seconds of skiing, always the same, took ${ms(f.took / 1000)} seconds.`,
    f.names.length && `Landed: ${f.names.join(', ')}.`, `${capital(did.join(', '))}.`,
    seen.falls && 'A run with a fall in it can’t be compared with one without.');
  say(`Fingerprint of the run: ${f.print}. Skied a second time:`,
    f.again === f.print ? 'the same, to the last bit.' : `${f.again}, which should have been the same.`);
  say(`Frames measured: ${big(f.frames)}. The first ${many(+f.settle.toFixed(1), 'second')} didn’t count.`,
    f.resized && 'The window changed size during the test.');
  const most = (list) => `usually ${big(median(list))}, at most ${big(under(list, 1))}`;
  say(`Draw calls in a frame: ${most(f.drawn)}. Triangles: ${most(f.shapes)}.`);
  say(`Processor per frame, on average: ${ms(average(f.ski), 2)} ms for skiing,`,
    `${ms(average(f.move), 2)} ms for moving things, ${ms(average(f.call), 2)} ms for drawing calls.`);
  if (memory.length) {
    say(`The game’s own data went from ${mb(memory[0])} to ${mb(memory.at(-1))} MB during the run,`,
      `between ${mb(Math.min(...memory))} and ${mb(Math.max(...memory))}.`);
  }
  say(`Graphics memory: three.js counts ${mb(f.graphics)} MB of pictures and shapes. It leaves out the screen itself and the samples`,
    `for smooth edges. ${'TRANSIENT_ATTACHMENT' in (globalThis.GPUTextureUsage ?? {}) ? 'This browser can leave those on the chip, so they need no memory.' : `They may need ${mb(f.size.w * f.size.h * 48)} MB more in this browser.`}`);

  if (stills.length) {
    const list = (values) => values.map((x) => ms(x, 2)).join(', ');
    say('');
    say(`Held still ${stills.map((s) => s.name).join(', then ')}.`,
      'For each part first the ms of the graphics chip, then the ms of the processor for the drawing calls:');
    for (const [key, name] of PARTS) {
      const has = stills.map((s) => s.parts[key]).filter(Boolean);
      const times = answers ? has.map((p) => cost(p.chip)).join(', ') : '?';
      if (has.length) say(`${name.split(':')[0]}: ${times}; ${has.map((p) => cost(p.call)).join(', ')}`);
    }
    for (const s of sizes) {
      say(`${sizeName(s)}: ${answers ? list(s.chips) : '?'}; ${list(s.calls)}`);
    }
    say(`Draw calls: ${stills.map((s) => big(s.draws)).join(', ')}.`, `Triangles: ${stills.map((s) => big(s.shapes)).join(', ')}.`);
    say(`Every number comes from ${stills.map((s) => `${s.rounds} groups of ${s.often}`).join(', ')} drawings in a row.`,
      'A part is the difference between the picture with it and without it.',
      'Shadows are the time to draw the scene as the sun sees it. Looking them up is counted with the snow.');
    if (answers) say(rounding(f.chip), '“Give or take” is right about 19 times out of 20.');
    if (answers && chip.usual > slowest.parts.all.chip * 1.15) {
      say('During the run the graphics chip took longer for a frame than for the same kind of picture held still.',
        'With little to do it slows down to save power, and in the still moments it is kept busy.');
    }
  }
  if (!f.timers) say('This browser has no timestamp-query, so there are no times for the graphics chip.');
  for (const note of f.notes) say(note);
  return out;
}

/** Every size with its times in all moments, largest first. */
function sizesOf(stills) {
  const out = [];
  for (const { sizes } of stills) {
    sizes.forEach((s, i) => {
      const { wide, high, calm } = s;
      const size = (out[i] ??= { wide, high, calm, worst: 0, sure: 0, chips: [], calls: [] });
      if (!(s.chip.ms <= size.worst)) Object.assign(size, { worst: s.chip.ms, sure: s.chip.sure });
      size.chips.push(s.chip.ms);
      size.calls.push(s.call.ms);
    });
  }
  return out;
}

/** Chrome rounds graphics times unless a developer flag is on. Then all of them are steps of one size. */
function rounding(list) {
  const all = [...new Set(list.map((x) => +x.toFixed(6)))].sort((a, b) => a - b);
  let step = Infinity;
  for (let i = 1; i < all.length; i++) if (all[i] - all[i - 1] > 1e-5) step = Math.min(step, all[i] - all[i - 1]);
  const even = all.every((x) => Math.abs((x - all[0]) / step - Math.round((x - all[0]) / step)) < 0.05);
  if (!even || all.length < 4 || step < 0.02) return '';
  return `The browser rounds graphics times to steps of ${ms(step, 2)} ms, and averages see through that.`;
}

function screenWords() {
  const ratio = +devicePixelRatio.toFixed(2);
  const pixels = ratio === 1 ? '1 pixel' : `${ratio} pixels`;
  return `${screen.width} by ${screen.height} points, ${pixels} to a point${document.fullscreenElement ? ', full screen' : ''}`;
}

// ------------------------------------------------------------------------------------- averages

const sorted = (list) => Float64Array.from(list).sort();

/** The value this share of a list stays under. */
function under(list, share) {
  if (!list.length) return NaN;
  const all = sorted(list);
  return all[Math.min(all.length - 1, Math.floor(all.length * share))];
}

export function median(list) {
  if (!list.length) return NaN;
  const all = sorted(list);
  const half = all.length >> 1;
  return all.length % 2 ? all[half] : (all[half - 1] + all[half]) / 2;
}

const average = (list) => (list.length ? list.reduce((sum, x) => sum + x, 0) / list.length : NaN);

/**
 * The usual value of a list, finer than the steps the browser rounds to. A median can only land on one
 * of those steps, an average lands between them, but one bad hiccup spoils it. So: an average without
 * the hiccups. `sure` is how far off it can be, 19 times out of 20.
 */
export function typical(list, step = 0.1) {
  const n = list.length;
  if (!n) return { ms: NaN, sure: NaN };
  const mid = median(list);
  const reach = 3 * Math.max(1.48 * median(list.map((x) => Math.abs(x - mid))), step);
  const near = list.filter((x) => Math.abs(x - mid) <= reach);
  const usual = average(near);
  const spread = Math.sqrt(average(near.map((x) => (x - usual) ** 2)));
  // Two or three values can agree by chance, so the fewer there are, the less that says.
  return { ms: usual, sure: n < 3 ? NaN : (2 * (1 + 3 / n) * Math.max(spread, step / 4)) / Math.sqrt(n) };
}

// ---------------------------------------------------------------------------------- small words

const ms = (x, digits = 1) => (Number.isFinite(x) ? x.toFixed(digits) : '?');
const cost = (x) => ms(Math.max(0, x), 2); // a difference can come out a hair under nothing
const big = (x) => Math.round(x).toLocaleString('en-US');
const mb = (bytes) => big(bytes / 1e6);
const by = ({ w, h }) => `${w} by ${h}`;
const many = (n, one) => `${n === 0 ? 'no' : n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;
const capital = (words) => words[0].toUpperCase() + words.slice(1);
const two = (n) => String(n).padStart(2, '0');
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const when = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
