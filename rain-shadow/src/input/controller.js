// A real controller, through the browser's Gamepad API: reading it, and deciding what it should
// feel like. Which motor does what is in rumble.js.

import { SURFACE_BY_ID } from '../sim/numbers.js';
import { makeTicks } from '../sim/railtick.js';
import { makeRumble } from './rumble.js';

// Sticks never rest exactly in the middle. On a Mac the system has already taken care of most of
// that, so take away as little as possible.
const DEAD = /Mac/.test(navigator.userAgent) ? 0.06 : 0.1;
const BUTTON = { push: 0, bail: 1, hold: 3, lb: 4, rb: 5, lt: 6, rt: 7, start: 9, up: 12, down: 13, left: 14, right: 15 };

const NONE = [];
let forbidden = false;
/** Every controller there is. Inside somebody else's page even asking may be forbidden, and then it throws. */
function plugged() {
  if (forbidden) return NONE;
  try {
    return navigator.getGamepads?.() ?? NONE;
  } catch {
    forbidden = true;
    return NONE;
  }
}

export function makeController() {
  const rumble = makeRumble();
  const ticks = makeTicks();
  plugged(); // browsers only start listening at the first call, and swallow a press right after it
  let feeling = false;
  let round = 0; // 1 while the skis swing round above a rail
  const was = new Uint8Array(20);
  const c = {
    touched: 0, connected: false, menu: '', step: 0, pick: false,
    wayX: 0, wayY: 0, // the same step as a direction, for the map. y points down
    page: 0, turn: false, // the bumpers, and Y or Triangle, on the map
    steering: false, // the stick is still pushed from skiing, so it doesn't walk through the words yet
  };
  const stick = { x: 0, y: 0 };
  let gamepad = null;
  let stepWait = 0;
  let stepped = false; // the stick has led somewhere since it was last in the middle

  function readStick(x, y) {
    const l = Math.hypot(x, y);
    if (l < DEAD) {
      stick.x = stick.y = 0;
      return false;
    }
    // Start from nothing at the edge of the dead zone, and be gentle around the middle.
    const k = Math.pow(Math.min(1, (l - DEAD) / (0.96 - DEAD)), 1.2) / l;
    stick.x = x * k;
    stick.y = -y * k; // the browser counts down as positive, we count forward
    return true;
  }

  const held = (i) => {
    const b = gamepad.buttons[i];
    return b ? b.value || (b.pressed ? 1 : 0) : 0;
  };
  /** True once, at the moment a button goes down. */
  const pressed = (i) => {
    const now = held(i) > 0.5 ? 1 : 0;
    const edge = now && !was[i];
    was[i] = now;
    return Boolean(edge);
  };

  c.read = (pad, dt) => {
    c.menu = '';
    c.step = c.wayX = c.wayY = c.page = 0;
    c.pick = c.turn = false;
    const list = plugged();
    gamepad = null;
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      if (g && g.connected && (g.mapping === 'standard' || !gamepad)) gamepad = g;
    }
    c.connected = gamepad !== null;
    if (!gamepad) return;

    let busy = readStick(gamepad.axes[0] || 0, gamepad.axes[1] || 0);
    pad.lx += stick.x;
    pad.ly += stick.y;
    const menuY = stick.y;
    const menuX = stick.x;
    busy = readStick(gamepad.axes[2] || 0, gamepad.axes[3] || 0) || busy;
    pad.rx += stick.x;
    pad.ry += stick.y;
    const lt = held(BUTTON.lt);
    const rt = held(BUTTON.rt);
    pad.lt = Math.max(pad.lt, lt < 0.03 ? 0 : lt);
    pad.rt = Math.max(pad.rt, rt < 0.03 ? 0 : rt);
    if (held(BUTTON.lb) > 0.5) pad.lb = 1;
    if (held(BUTTON.rb) > 0.5) pad.rb = 1;
    if (held(BUTTON.push) > 0.5) pad.push = 1;
    if (held(BUTTON.bail) > 0.5) pad.bail = 1;
    if (held(BUTTON.hold) > 0.5) pad.hold = 1;
    if (held(BUTTON.up) > 0.5) pad.drop = 1;
    if (held(BUTTON.down) > 0.5) pad.back = 1;

    for (let i = 0; i < gamepad.buttons.length; i++) if (held(i) > 0.3) busy = true;
    if (busy) c.touched = performance.now();

    // The same buttons, for the few words there are.
    if (pressed(BUTTON.start)) c.menu = 'toggle';
    if (pressed(BUTTON.push)) c.pick = true;
    if (pressed(BUTTON.bail)) c.menu = c.menu || 'back';
    if (pressed(3)) c.turn = true; // Y or Triangle
    c.page = (pressed(BUTTON.rb) ? 1 : 0) - (pressed(BUTTON.lb) ? 1 : 0);
    stepWait = Math.max(0, stepWait - dt);
    c.wayX = (pressed(BUTTON.right) ? 1 : 0) - (pressed(BUTTON.left) ? 1 : 0);
    c.wayY = (pressed(BUTTON.down) ? 1 : 0) - (pressed(BUTTON.up) ? 1 : 0);
    if (c.wayX === 0 && c.wayY === 0 && stepWait === 0 && !c.steering && Math.hypot(menuX, menuY) > 0.6) {
      c.wayX = menuX;
      c.wayY = -menuY;
      stepWait = stepped ? 0.2 : 0.4; // a nudge is one step. Holding on means: further
      stepped = true;
    }
    c.step = Math.sign(Math.abs(c.wayX) > Math.abs(c.wayY) ? c.wayX : c.wayY);
    if (Math.abs(menuY) < 0.3 && Math.abs(menuX) < 0.3) {
      stepWait = 0;
      stepped = c.steering = false;
    }
  };

  // ------------------------------------------------------------------------------- feeling it

  /** Shake each side by what its own ski is doing. Every signal has a sound as well (p.46). */
  c.feel = (shot, dt, on) => {
    if (!on) {
      if (feeling) rumble.stop(gamepad);
      feeling = false;
      return;
    }
    feeling = true;
    let left = 0;
    let right = 0;
    const kink = Math.abs(ticks(shot));
    if (shot.mode === 0 && shot.speed > 0.8) {
      const fast = Math.min(1, shot.speed / 18);
      // Snow buzzes with the edge, powder goes silent, sand drags.
      // A roof or a road rattles all the time, and never quite evenly.
      const hard = SURFACE_BY_ID[shot.surface].kind === 'hard';
      const ground = shot.surface === 2 ? 0 : shot.sand ? 0.14 + 0.1 * fast : hard ? 0.08 + (0.13 + 0.04 * Math.sin(shot.time * 71)) * fast : 0.02 + 0.05 * fast;
      const bite = shot.sand ? 0.12 * Math.abs(shot.lean) : 0.34 * fast;
      const slide = shot.sand ? 0 : 0.055;
      // The ramp pressing on your legs, twice before the lip. The third beat is the pop.
      const load = 0.32 * Math.min(1, Math.max(0, (shot.press - 13) / 20));
      left = ground + load + bite * Math.abs(shot.edgeL) * shot.loadL * 1.6 + slide * Math.min(6, Math.abs(shot.slipL));
      right = ground + load + bite * Math.abs(shot.edgeR) * shot.loadR * 1.6 + slide * Math.min(6, Math.abs(shot.slipR));
      // About to lose an edge: that side goes loose a moment before, so you can catch it.
      left *= 1 - shot.looseL;
      right *= 1 - shot.looseR;
      // Riding away shaky: one side, the other side, dying down.
      const side = Math.sin(shot.time * 26);
      left += 0.6 * shot.shaky * Math.max(0, side);
      right += 0.6 * shot.shaky * Math.max(0, -side);
    } else if (shot.mode === 3) {
      // On a rail both hands feel the same scrape, and the side you are tipping over to gets more and more of it.
      const fast = Math.min(1, shot.speed / 14);
      const turning = shot.railTime > 0.3 ? Math.min(1, Math.abs(shot.swing) / 9) : 0;
      const wood = shot.railMade === 'wood';
      const rough = wood ? 0.17 + 0.07 * Math.sin(shot.time * 53) : shot.railMade === 'plastic' ? 0.08 : 0.13;
      const hum = rough * (0.45 + 0.75 * fast) * (1 - turning);
      const tip = shot.railTip;
      const shake = 0.5 + 0.5 * Math.sin(shot.time * (22 + 16 * Math.abs(tip)));
      left = hum + Math.max(0, -tip - 0.15) * (0.25 + 0.4 * shake);
      right = hum + Math.max(0, tip - 0.15) * (0.25 + 0.4 * shake);
      if (kink > 0) rumble.knock(0.18 + 0.34 * kink, 0.4 + 0.5 * kink, 0.08);
      if (round > 0.6 && turning < 0.25) {
        rumble.knock(0.2, 0.5, 0.08); // both skis down again after a swap
        round = 0;
      } else round = Math.max(round, turning);
    } else round = 0;
    // In the air your hands are quiet, and that is how you know you are up there.
    rumble.skis(Math.min(1, left), Math.min(1, right));
    rumble.update(gamepad, dt);
  };

  c.tell = (type, a, b) => {
    if (type === 'pop') {
      const clean = Math.abs(b) < 0.05; // a perfect pop is one crisp click, a bad one is mush
      if (b === 0.1) rumble.knock(0.12 * a, 0.18 * a, 0.08); // just a hop, no lip under it
      else rumble.knock(clean ? 0.5 * a : 0.3 * a, clean ? 0.85 * a : 0.2 * a, clean ? 0.07 : 0.16);
    } else if (type === 'land') {
      if (a < 0.05) return;
      const hard = Math.min(1, 0.25 + a * 0.3);
      const scrappy = b === 'sketchy' || b === 'hand drag';
      rumble.knock(hard, hard * (b === 'stomped' ? 0.45 : 0.8), scrappy ? 0.42 : 0.24);
    } else if (type === 'fall' || type === 'thump') {
      const hard = Math.min(1, 0.35 + a * 0.08);
      rumble.knock(hard, hard, 0.3);
    } else if (type === 'push') rumble.knock(0.1, 0.16, 0.1);
    else if (type === 'pivot') rumble.knock(0.2, 0.2, 0.25);
    else if (type === 'rail') {
      // Steel is one hard click, a box or a log a round knock.
      const steel = b === 'steel';
      const hard = Math.min(1, 0.3 + 0.35 * a);
      rumble.knock(steel ? hard * 0.7 : hard, steel ? Math.min(1, hard + 0.35) : hard * 0.6, steel ? 0.1 : 0.13);
    }
    else if (type === 'plant') rumble.knock(a < 0 ? 0.45 : 0.2, a < 0 ? 0.2 : 0.45, 0.14);
  };
  /** In flow you feel your own heart. */
  c.beat = (hard) => rumble.knock(0.55 * hard, 0.18 * hard, 0.14);

  return c;
}
