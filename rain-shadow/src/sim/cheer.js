// How excited the people at the Bake-Off are. One number moves the whole crowd (view/things/crowd.js) and its voices
// (audio/crowd.js), so both always agree.
//
//   const cheer = makeCheer(skier);
//   cheer.tell(type, item);        everything the score says (score.js)
//   cheer.judge(type, now);        and everything about a competition (event.js)
//   cheer.step(dt);                once for every picture
//   cheer.on = (what, much) => {}  'cheer', 'ooh', 'bells': the moment something happens, much is 0 to 1
//   cheer.level                    0 nothing going on, 1 everybody jumps
//   cheer.hush                     1 while you are in the air for so long that nobody breathes
//   cheer.close                    1 in the stadium, 0 where nobody there can see you any more

import { ARCH } from './land/regions/park-contests.js';
import { gx, gz } from './land/map.js';
import { AIR } from './legs.js';

const MIDDLE = { x: gx(ARCH.x + 30), z: gz(ARCH.z) };
const NEAR = 75; // meters from the middle of the stands. In here everybody sees you...
const FAR = 480; // ...and from here on nobody does, and nobody hears them. The top of the pipe is 420 m away
const REST = 0.1; // people are never quite still
const CALM = 3.2; // seconds until half of it is gone
const HOLD = 1.1; // seconds in the air until they hold their breath

/** 100 points get a few hands, 3,000 half of them, and from 30,000 on everybody is up. */
export const worthCheering = (points) => Math.min(1, Math.max(0, (Math.log10(Math.max(points, 1)) - 1.7) / 2.8));

export function makeCheer(s) {
  const cheer = { level: REST, hush: 0, close: 0, on: () => {}, tell, judge, step };
  let held = false; // they have held their breath in this flight

  function up(much, what = 'cheer') {
    const m = much * (0.35 + 0.65 * cheer.close);
    if (cheer.close <= 0) return;
    cheer.level = Math.max(cheer.level, m);
    cheer.on(what, m);
  }

  function tell(type, item) {
    if (type === 'scored' && !item?.going) up(Math.min(1, worthCheering(item?.points ?? 0) + (held ? 0.25 : 0)));
    else if (type === 'bank') up(worthCheering(item?.points ?? 0) * 0.9, 'bells');
    else if (type === 'flow') up(1, 'bells');
    else if (type === 'lost') {
      if (cheer.close > 0) cheer.on('ooh', cheer.close);
      cheer.level = Math.min(cheer.level, 0.2);
    }
  }

  function judge(type, now) {
    if (type === 'start') up(0.5, 'bells');
    else if (type === 'finish') up(0.75, 'bells');
    else if (type === 'mark') up(Math.min(1, (now?.marks?.[now.run - 1] ?? 0) / 90), 'bells');
  }

  function step(dt) {
    const far = Math.hypot(s.p.x - MIDDLE.x, s.p.z - MIDDLE.z);
    const k = Math.min(1, Math.max(0, (FAR - far) / (FAR - NEAR)));
    cheer.close = k * k;
    const waits = s.mode === AIR && s.airTime > HOLD && cheer.close > 0 && s.v.y > -14;
    if (waits) held = true;
    else if (s.mode !== AIR) held = false;
    cheer.hush += ((waits ? 1 : 0) - cheer.hush) * Math.min(1, dt * (waits ? 3.5 : 9));
    cheer.level = REST + (cheer.level - REST) * 0.5 ** (dt / CALM);
  }

  return cheer;
}
