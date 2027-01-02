// "Let it fix itself. If frames run late for two seconds, draw 10% smaller." (p.22)
//
// Count the late ones. A chip that is only a little too slow makes most frames in time and some late, and
// that is still not 60 a second. One hiccup is only a hiccup.
//
// Smaller is the best help, but below three quarters of the size you see it. So in between, things are taken away that
// nobody misses much: play.calm() knows which. Its steps were all drawn once before, so nothing has to be prepared for them
// in the middle of a run.
//
// Not every slow frame is our fault. A laptop low on battery is held at 30 frames a second, and
// drawing smaller does nothing for that. So if smaller doesn't help, put the picture back. Then see whether fewer things
// help, for a machine that is slow with something else than pixels. If that doesn't help either, put everything back.

const LATE = 1000 / 60 + 3; // ms: 60 a second, with a little patience
const MANY = 0.05; // this share of late frames is too many...
const FEW = 0.02; // ...and this is fine
const WINDOW = 2000; // ms
const GLANCE = 400; // ms that are enough to see that a bigger picture was a mistake
const TRIES = 4; // steps that have to bring something
const HELPS = 0.96; // of the time a frame took before, or it was no help
const GROW = 20000; // ms that all is well before trying a step back again

/** The way down: how large the picture is, and how much is left out. */
export const DOWN = [[1, 0], [1, 1], [0.9, 1], [0.81, 1], [0.73, 1], [0.73, 2], [0.65, 2], [0.58, 2], [0.58, 3], [0.5, 3]];
/** And the way for a machine that size does nothing for. */
const FEWER = [[1, 0], [1, 1], [1, 2], [1, 3]];

/** `resize(scale)` and `calm(level)` are called when that changes, and never in between. */
export function makePace(resize, calm = () => {}) {
  let way = DOWN;
  let at = 0; // steps down that way
  let scale = 1;
  let level = 0;
  let spent = 0;
  let frames = 0;
  let late = 0;
  let longest = 0;
  let before = 0; // the average frame before anything was done
  let tries = 0;
  let given = false; // it isn't the drawing
  let well = 0;
  let wait = GROW;
  let grew = false;

  const go = (to, on = way) => {
    way = on;
    at = to;
    well = 0;
    const [size, less] = way[at];
    if (size !== scale) resize((scale = size));
    if (less !== level) calm((level = less));
  };

  return (ms) => {
    if (ms > 250) {
      spent = frames = late = longest = 0; // a hidden tab, not a slow frame
      return;
    }
    spent += ms;
    frames++;
    longest = Math.max(longest, ms);
    if (ms > LATE) late++;
    if (spent < (grew ? GLANCE : WINDOW)) return;
    // One late frame in all that time is somebody else's, or comes from the new size itself.
    const usual = (spent - longest) / Math.max(1, frames - 1);
    const share = Math.max(0, late - 1) / frames;
    const span = spent;
    spent = frames = late = longest = 0;
    if (share < FEW) {
      grew = false;
      well += span;
      if (well < wait) return;
      // All is well for long enough to forget what was tried. One good moment in between is not enough.
      tries = 0;
      given = false;
      if (at === 0) return;
      // Whatever slowed the machine down may be over. Try, and ask less often each time it wasn't.
      grew = true;
      go(at - 1);
      if (at === 0) way = DOWN;
      return;
    }
    well = 0;
    if (share < MANY || given) return;
    if (grew) {
      wait *= 4;
      grew = false;
      go(at + 1);
      return;
    }
    if (tries >= TRIES && usual > before * HELPS) {
      if (way === DOWN) {
        tries = 0;
        go(FEWER.length - 1, FEWER);
        tries = TRIES; // one look is enough
      } else {
        given = true;
        go(0, DOWN);
      }
    } else if (at < way.length - 1) {
      if (tries === 0) before = usual;
      tries++;
      go(at + 1);
    }
  };
}
