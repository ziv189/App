// "Let it fix itself. If frames run late for two seconds, draw 10% smaller." (p.22)
//
// Count the late ones. A chip that is only a little too slow makes most frames in time and some late, and
// that is still not 60 a second. One hiccup is only a hiccup.
//
// Not every slow frame is our fault. A laptop low on battery is held at 30 frames a second, and
// drawing smaller does nothing for that. So if smaller doesn't help, put the picture back.

const LATE = 1000 / 60 + 3; // ms: 60 a second, with a little patience
const MANY = 0.05; // this share of late frames is too many...
const FEW = 0.02; // ...and this is fine
const WINDOW = 2000; // ms
const GLANCE = 400; // ms that are enough to see that a bigger picture was a mistake
const STEP = 0.9;
const SMALLEST = 0.5;
const TRIES = 4; // steps smaller that have to bring something
const GROW = 20000; // ms that all is well before trying a step bigger again

export function makePace(resize) {
  let scale = 1;
  let spent = 0;
  let frames = 0;
  let late = 0;
  let longest = 0;
  let before = 0; // the average frame before we began to draw smaller
  let tries = 0;
  let given = false; // it isn't the drawing
  let well = 0;
  let wait = GROW;
  let grew = false;

  const draw = (to) => {
    scale = to;
    well = 0;
    resize(scale);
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
      if (scale === 1) return;
      // Whatever slowed the machine down may be over. Try, and ask less often each time it wasn't.
      grew = true;
      draw(Math.min(1, scale / STEP));
      return;
    }
    well = 0;
    if (share < MANY || given) return;
    if (grew) wait *= 4;
    grew = false;
    if (tries >= TRIES && usual > before * 0.96) {
      given = true;
      draw(1);
    } else if (scale > SMALLEST) {
      if (tries === 0) before = usual;
      tries++;
      draw(Math.max(SMALLEST, scale * STEP));
    }
  };
}
