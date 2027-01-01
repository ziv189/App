// A keyboard pretending to be a controller (p.45). Keys are read by where they sit, not by
// what is printed on them, so WASD is the same four keys on any layout. Ctrl and Command are
// off limits (p.23): Ctrl+W closes the tab.

const STICKS = {
  KeyA: ['lx', -1], KeyD: ['lx', 1], KeyW: ['ly', 1], KeyS: ['ly', -1],
  ArrowLeft: ['rx', -1], ArrowRight: ['rx', 1], ArrowUp: ['ry', 1], ArrowDown: ['ry', -1],
};
const BUTTONS = {
  KeyQ: 'lb', KeyE: 'rb', ShiftLeft: 'push', ShiftRight: 'push', KeyC: 'push', KeyB: 'bail', Digit1: 'drop', Digit2: 'back', KeyR: 'back', KeyF: 'hold',
};
const MENU = { Escape: 'toggle', KeyP: 'toggle', KeyM: 'map' };
const USED = new Set([...Object.keys(STICKS), ...Object.keys(BUTTONS), 'Space', 'KeyZ', 'KeyX', 'KeyF', 'KeyG', 'Digit3', 'Digit4']);

// "Ease each one in over a tenth of a second. Without that, every turn snaps." The tenth gets a
// key most of the way, and holding on does the rest: a tap is a small correction, a hold a carve.
const FIRST = 0.6;
const QUICK = FIRST / 0.1;
const REST = (1 - FIRST) / 0.3;
const BACK = 1 / 0.08;
const SQUEEZE = 1 / 0.1;
const BOTH = 0.85; // Space makes you as small as you can get without taking hold of a ski

export function makeKeys(target) {
  const down = {};
  const eased = { lx: 0, ly: 0, rx: 0, ry: 0 };
  const hands = { both: 0, left: 0, right: 0 };
  const keys = { touched: 0, menu: '', playing: false };
  let letGoAt = 0;

  const letGo = () => {
    for (const code in down) down[code] = false;
  };

  target.addEventListener('keydown', (e) => {
    // While Command is down a Mac never says that other keys were let go.
    if (e.metaKey) letGo();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (MENU[e.code]) {
      // Held down it counts once. With the keyboard locked, Chrome doesn't say that a key repeats.
      if (!e.repeat && !down[e.code]) keys.menu = MENU[e.code];
      down[e.code] = true;
      if (keys.playing) e.preventDefault();
      return;
    }
    if (e.code === 'Tab' && keys.playing) {
      e.preventDefault(); // right next to Q, and it would hand the keyboard to the browser
      return;
    }
    if (!USED.has(e.code) || !keys.playing) return;
    e.preventDefault(); // or Space scrolls and arrows walk through the page
    if (!e.repeat && !down[e.code]) {
      down[e.code] = true;
      keys.touched = performance.now();
    }
  });
  target.addEventListener('keyup', (e) => {
    if (down[e.code]) letGoAt = e.timeStamp;
    down[e.code] = false;
  });
  // A key let go while another window has the focus never says so either.
  target.addEventListener('blur', letGo);
  target.addEventListener('contextmenu', (e) => {
    if (keys.playing) e.preventDefault();
  });

  function ease(value, goal, dt) {
    if (goal === 0 || goal * value < 0) return value > 0 ? Math.max(0, value - BACK * dt) : Math.min(0, value + BACK * dt);
    const size = Math.min(1, Math.abs(value) + (Math.abs(value) < FIRST ? QUICK : REST) * dt);
    return size * Math.sign(goal);
  }

  /** Two keys that pull one stick both ways don't cancel out. They mean: feet apart. */
  function aim(goal, axis, less, more, other) {
    if (less && more) {
      goal[axis] = other === 'r' ? -1 : 1;
      return true;
    }
    if (less) goal[axis] = -1;
    else if (more) goal[axis] = 1;
    return false;
  }
  const goal = { lx: 0, ly: 0, rx: 0, ry: 0 };

  /** Add what the keys are doing to the pad. */
  keys.read = (pad, dt) => {
    goal.lx = goal.ly = goal.rx = goal.ry = 0;
    if (aim(goal, 'lx', down.KeyA, down.KeyD, 'r')) goal.rx = 1;
    if (aim(goal, 'ly', down.KeyS, down.KeyW, '')) goal.ry = -1;
    if (down.ArrowLeft && down.ArrowRight) {
      goal.lx = -1;
      goal.rx = 1;
    } else if (down.ArrowLeft) goal.rx = -1;
    else if (down.ArrowRight) goal.rx = 1;
    if (down.ArrowUp && down.ArrowDown) {
      goal.ly = 1;
      goal.ry = -1;
    } else if (down.ArrowUp) goal.ry = 1;
    else if (down.ArrowDown) goal.ry = -1;
    eased.lx = ease(eased.lx, goal.lx, dt);
    eased.ly = ease(eased.ly, goal.ly, dt);
    eased.rx = ease(eased.rx, goal.rx, dt);
    eased.ry = ease(eased.ry, goal.ry, dt);
    // Squeezing eases in. Letting go is the pop, and that has to be now.
    hands.both = down.Space ? Math.min(BOTH, hands.both + SQUEEZE * dt) : 0;
    hands.left = down.KeyZ ? Math.min(1, hands.left + SQUEEZE * dt) : 0;
    hands.right = down.KeyX ? Math.min(1, hands.right + SQUEEZE * dt) : 0;

    // Two keys on one stick point into the corner of a round gate, not a square one.
    const l = Math.max(1, Math.hypot(eased.lx, eased.ly));
    const r = Math.max(1, Math.hypot(eased.rx, eased.ry));
    pad.lx += eased.lx / l;
    pad.ly += eased.ly / l;
    pad.rx += eased.rx / r;
    pad.ry += eased.ry / r;
    pad.lt = Math.max(pad.lt, hands.both, hands.left);
    pad.rt = Math.max(pad.rt, hands.both, hands.right);
    if (down.KeyQ) pad.lb = 1;
    if (down.KeyE) pad.rb = 1;
    if (down.ShiftLeft || down.ShiftRight || down.KeyC) pad.push = 1; // C, for computers where five Shifts open a dialog
    if (down.KeyB) pad.bail = 1;
    if (down.Digit1) pad.drop = 1;
    if (down.Digit2 || down.KeyR) pad.back = 1;
    if (down.KeyF) pad.hold = 1;
    // How long ago, in real time, the last key was let go: the browser only tells us once a frame.
    if (letGoAt > 0) pad.lag += Math.min(0.03, Math.max(0, (performance.now() - letGoAt) / 1000));
    letGoAt = 0;
  };
  return keys;
}
