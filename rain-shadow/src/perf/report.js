// The words for the speed test. The first half is for somebody who doesn't write code and ends with
// one sentence that says what it means. The technical detail is below it.
//
// The page shows it in a normal font and it gets pasted into a message, so there are no columns that
// only line up in a code font: one fact on each line.

const FRAME = 1000 / 60; // ms for one frame at 60 a second
const SPARE = 4; // ms to keep free in every frame (p.75)

const PARTS = [
  // name in the numbers, name in the text, goal in ms (p.22)
  ['ground', 'Ground', 3],
  ['trees', 'Trees, rocks and buildings', 2],
  ['shadows', 'Shadows', 1.5],
  ['skier', 'The skier', 1.5],
  ['marks', 'Tracks, spray and dust', 1.5],
  ['rest', 'The rest: sky, smooth edges, putting it on the screen', 2.5],
  ['all', 'All of it together', 12],
];

// ------------------------------------------------------------------------------------- averages

const sorted = (list) => Float64Array.from(list).sort();

/** The value this share of a list stays under. */
export function under(list, share) {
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
  const ms = average(near);
  const spread = Math.sqrt(average(near.map((x) => (x - ms) ** 2)));
  return { ms, sure: (2 * (1 + 3 / n) * Math.max(spread, step / 4)) / Math.sqrt(n) };
}

// ----------------------------------------------------------------------------------------- words

const ms = (x, digits = 1) => (Number.isFinite(x) ? x.toFixed(digits) : '?');
const big = (x) => Math.round(x).toLocaleString('en-US');
const mb = (bytes) => big(bytes / 1e6);
const many = (n, one, more = `${one}s`) => `${n === 0 ? 'no' : big(n)} ${n === 1 ? one : more}`;
const by = ({ w, h }) => `${w} by ${h}`;
/** Differences of two measurements can come out a hair under nothing. */
const part = (x) => ms(Math.max(0, x), 2);

export function writeReport(f) {
  const { machine, stills, seen } = f;
  const screen = { usual: median(f.gap), slow: under(f.gap, 0.99) };
  const work = { usual: median(f.work), slow: under(f.work, 0.99) };
  const chip = { usual: median(f.chip), slow: under(f.chip, 0.99) };
  const tooLate = f.gap.filter((x) => x > f.late).length;
  const holds = f.frames > 0 && tooLate <= f.frames * 0.01;
  const answers = f.timers && f.chip.length > 0;
  const lines = [];
  const say = (...text) => lines.push(...text);

  // Whatever makes the numbers worthless comes first.
  if (machine.software) say('These numbers mean nothing for a real computer: this browser draws with the processor instead of a graphics chip.', '');
  if (f.hidden) say('These numbers don’t count: the page was hidden during the test. Run it again and leave the window in front.', '');
  else if (f.unfocused > 5) say('These numbers don’t count: another window or program was in use during the test. Run it again and leave this one alone.', '');
  if (f.run !== 60 || f.shrink !== 1) say(`This was a short check, not the real test: ${f.run} seconds of skiing${f.shrink === 1 ? '' : `, sizes divided by ${f.shrink}`}.`, '');

  say('RAIN SHADOW, SPEED TEST', when(f.date), '');
  say('The four numbers. A ms is a thousandth of a second. At 60 frames a second, each frame has 16.7 of them.', '');

  const chipSays = (x) => (answers ? ` and ${ms(x)} ms for the graphics chip` : '');
  say(`1. The usual frame: ${ms(screen.usual)} ms on the screen, which is ${big(1000 / screen.usual)} frames a second. The work in it: ${ms(work.usual)} ms for the processor${chipSays(chip.usual)}.`, '');
  const late = tooLate === 0 ? `None of the ${big(f.frames)} frames` : `${big(tooLate)} of the ${big(f.frames)} frames`;
  say(`2. The slowest 1 in 100: ${ms(screen.slow)} ms on the screen. The work in it: ${ms(work.slow)} ms for the processor${chipSays(chip.slow)}. ${late} came too late for 60 a second.`, '');

  const mean = averageParts(stills);
  if (answers && mean.all) {
    say('3. The time each part takes on the graphics chip:');
    for (const [key, name, goal] of PARTS) {
      if (mean[key]) say(`${name}: ${part(mean[key].chip)} ms, give or take ${ms(mean[key].sure, 2)}. The goal is ${goal}.`);
      else say(`${name}: nothing to draw.`);
    }
  } else if (answers) say('3. The time each part takes: not measured.');
  else say('3. The time each part takes: this browser doesn’t tell how long the graphics chip needs. Chrome does.');
  say('');

  const heap = f.memory.at(-1);
  say(`4. The memory in use: ${heap ? `${mb(heap)} MB for the game’s own data and ` : ''}about ${mb(f.graphics + f.edges)} MB for the graphics chip. The goal for the graphics chip is under 1,000.`, '');

  const sizes = addSizes(stills);
  if (answers && sizes.length) {
    say(`How big a picture can it draw? On the screen it is always ${by(f.shown)}. In the slowest of ${many(stills.length, 'moment')} that takes:`);
    for (const s of sizes) say(`${s.wide} by ${s.high}, ${s.direct ? 'straight to the screen' : 'made bigger by three.js'}: ${ms(s.worst, 2)} ms, give or take ${ms(s.sure, 2)}.`);
    say('');
  }
  say(verdict({ sizes, answers, holds, work, hz: f.hz }), '', '');

  // ------------------------------------------------------------------------------------ the detail
  say('TECHNICAL DETAIL', '');
  say(`Browser: ${machine.browser}`);
  say(`Graphics chip: ${machine.chip ? `${machine.chip}. ` : ''}WebGPU calls it “${machine.webgpu || 'unknown'}”, WebGL “${machine.webgl || 'unknown'}”.${machine.software ? ' A software renderer.' : ''}`);
  say(`Screen: ${screenWords()}. It shows ${ms(f.hz)} pictures a second, measured before the start.`);
  say(`Draw size during the run: ${by(f.size)} pixels with 4x antialiasing, in a window of ${innerWidth} by ${innerHeight} points.`);
  if (machine.power || machine.threads) say(`Power: ${machine.power ?? 'unknown'}. Processor threads: ${machine.threads ?? 'unknown'}.`);
  const did = [`${many(seen.stops, 'hard stop')}`, `${many(seen.falls, 'fall')}`, `${seen.trees ? 'through' : 'not yet through'} the trees`].join(', ');
  say(`The run: ${f.run} seconds of skiing, always the same, took ${ms(f.took / 1000)} seconds. ${f.names.length ? `Landed: ${f.names.join(', ')}. ` : ''}${did[0].toUpperCase()}${did.slice(1)}.${seen.falls ? ' A run with a fall in it can’t be compared with one without.' : ''}`);
  say(`Fingerprint of the run: ${f.print}. Skied a second time: ${f.again === f.print ? 'the same, to the last bit' : `${f.again}, which should have been the same`}.`);
  say(`Frames measured: ${big(f.frames)}. The first ${many(+f.settle.toFixed(1), 'second')} didn’t count.${f.resized ? ' The window changed size during the test.' : ''}`);
  say(`Draw calls in a frame: usually ${big(median(f.drawn))}, at most ${big(under(f.drawn, 1))}. Triangles: usually ${big(median(f.shapes))}, at most ${big(under(f.shapes, 1))}.`);
  say(`Processor per frame, on average: ${ms(average(f.ski), 2)} ms for skiing, ${ms(average(f.move), 2)} ms for moving things, ${ms(average(f.call), 2)} ms for drawing calls.`);
  if (f.memory.length) say(`The game’s own data went from ${mb(f.memory[0])} to ${mb(f.memory.at(-1))} MB during the run, between ${mb(Math.min(...f.memory))} and ${mb(Math.max(...f.memory))}.`);
  say(`Graphics memory: three.js counts ${mb(f.graphics)} MB. The antialiasing buffers it leaves out add about ${mb(f.edges)} MB, calculated.`);

  if (stills.length) {
    say('', `Each part in ${many(stills.length, 'still moment')} (${stills.map((s) => s.name).join('; ')}). First ms of the graphics chip, then ms of the processor for the drawing calls:`);
    for (const [key, name] of PARTS) {
      const has = stills.filter((s) => s.parts[key]);
      if (has.length) say(`${name.split(':')[0]}: ${answers ? has.map((s) => part(s.parts[key].chip)).join(', ') : '?'}; ${has.map((s) => part(s.parts[key].call)).join(', ')}`);
    }
    for (const s of sizes) say(`${s.wide} by ${s.high}${s.direct ? '' : ' rebuilt'}: ${s.chips.map((x) => ms(x, 2)).join(', ')}; ${s.calls.map((x) => ms(x, 2)).join(', ')}`);
    say(`Draw calls: ${stills.map((s) => big(s.draws)).join(', ')}. Triangles: ${stills.map((s) => big(s.shapes)).join(', ')}.`);
    say(`Every number comes from ${stills.map((s) => `${s.rounds} groups of ${s.often}`).join(', ')} drawings in a row. A part is the difference between the picture with it and without it. Shadows are the time to draw the scene as the sun sees it, looking them up is counted with the ground.`);
    if (answers) say(`${rounding(f.chip)}“Give or take” is right about 19 times out of 20.`, 'During the run the chip has little to do and may slow down to save power. In the still moments it is kept busy, so the same picture can take less time there.');
  }
  if (!f.timers) say('This browser has no timestamp-query, so there are no times for the graphics chip.');
  for (const note of f.notes) say(note);
  return lines.join('\n');
}

/** One plain sentence: which size, and does it hold 60? */
function verdict({ sizes, answers, holds, work, hz }) {
  const room = FRAME - SPARE;
  const fits = sizes.find((s) => s.worst + s.sure <= room);
  let size;
  if (!answers || !sizes.length) size = 'Nobody can say which size this machine can afford, because the browser doesn’t time the graphics chip';
  else if (work.usual > room) size = `The processor alone needs ${ms(work.usual)} ms, so no size leaves 4 ms to spare`;
  else if (fits) size = `This machine can afford to draw at ${fits.wide} by ${fits.high} with 4 ms to spare`;
  else size = `This machine can’t afford any of these sizes with 4 ms to spare, not even ${sizes.at(-1).wide} by ${sizes.at(-1).high}`;
  const good = Boolean(fits) && work.usual <= room;
  if (holds) return `${size}, ${good || !answers ? 'and' : 'but'} the game holds 60 frames a second.`;
  if (hz < 55) return `${size}. Whether the game holds 60 frames a second nobody can say, because the browser only showed ${ms(hz, 0)} even with nothing to draw, as Chrome does when the battery is low.`;
  return `${size}, ${good ? 'but' : 'and'} the game does not hold 60 frames a second.`;
}

// ------------------------------------------------------------------------------------ adding up

/** The average of the still moments for every part. */
function averageParts(stills) {
  const out = {};
  for (const [key] of PARTS) {
    const has = stills.map((s) => s.parts[key]).filter(Boolean);
    if (!has.length) continue;
    out[key] = { chip: average(has.map((p) => p.chip)), sure: Math.hypot(...has.map((p) => p.sure)) / has.length };
  }
  return out;
}

/** Every size with its times in all moments, largest first. */
function addSizes(stills) {
  const out = [];
  for (const { sizes } of stills) {
    sizes.forEach((s, i) => {
      out[i] ??= { wide: s.wide, high: s.high, direct: s.direct, worst: 0, sure: 0, chips: [], calls: [] };
      if (!(s.chip.ms <= out[i].worst)) Object.assign(out[i], { worst: s.chip.ms, sure: s.chip.sure });
      out[i].chips.push(s.chip.ms);
      out[i].calls.push(s.call.ms);
    });
  }
  return out;
}

/** Chrome rounds graphics times unless a developer flag is on. Then all of them are steps of one size. */
function rounding(list) {
  const all = sorted(list);
  let step = Infinity;
  for (let i = 1; i < all.length; i++) if (all[i] - all[i - 1] > 1e-6) step = Math.min(step, all[i] - all[i - 1]);
  const even = all.length > 50 && step > 0.02 && all.every((x) => Math.abs((x - all[0]) / step - Math.round((x - all[0]) / step)) < 0.05);
  return even ? `The browser rounds graphics times to steps of ${ms(step, 2)} ms, and averages see through that. ` : '';
}

function screenWords() {
  const ratio = +devicePixelRatio.toFixed(2);
  return `${screen.width} by ${screen.height} points, ${ratio === 1 ? '1 pixel' : `${ratio} pixels`} to a point${document.fullscreenElement ? ', full screen' : ''}`;
}

const two = (n) => String(n).padStart(2, '0');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const when = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
