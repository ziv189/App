// What your hands feel (p.46). "The left half of the pad is your left ski and the right half is
// your right." A pad can only play one effect at a time and a new one replaces the old, so
// everything is mixed here and sent as a single stream, about thirty times a second.
//
// Pads with motors in the triggers (Xbox) get the skis in the triggers and the knocks in the
// handles. Others get both in the handles: the left one is low and heavy, the right one lighter.

const GAP = 32; // ms between two calls
const LENGTH = 160; // each call lasts this long, so if the page hangs the pad goes quiet by itself
const RENEW = 110;

// Chrome 148 to 159 on a Mac: the strength a motor starts with stays as a factor on every later
// call until it is sent a zero (fixed in 160). So later values are divided by the first one, and
// a motor that has to get stronger is stopped for one call before.
const chrome = /Chrome\/(\d+)/.exec(navigator.userAgent);
const STICKY = Boolean(chrome) && chrome[1] >= 148 && chrome[1] <= 159 && /Mac OS X/.test(navigator.userAgent);

const nothing = () => {};

export function makeRumble() {
  const want = new Float32Array(4); // left handle, right handle, left trigger, right trigger
  const sent = new Float32Array(4);
  const first = new Float32Array(4);
  const effect = { duration: LENGTH, startDelay: 0, strongMagnitude: 0, weakMagnitude: 0, leftTrigger: 0, rightTrigger: 0 };
  let skiL = 0;
  let skiR = 0;
  let knockL = 0;
  let knockR = 0;
  let fade = 8; // how fast a knock dies away, per second
  let sentAt = -1e9;
  let now = 0;
  let hurry = false;

  /** The skis, all the time. */
  function skis(left, right) {
    skiL = left;
    skiR = right;
  }

  /** One knock that fades out: a landing, a pop, a caught edge. */
  function knock(left, right, seconds) {
    knockL = Math.max(knockL, left);
    knockR = Math.max(knockR, right);
    fade = 1 / seconds;
    hurry = true;
  }

  function update(gamepad, dt) {
    now += dt * 1000;
    knockL = Math.max(0, knockL - dt * fade);
    knockR = Math.max(0, knockR - dt * fade);
    const motor = gamepad?.vibrationActuator;
    if (!motor?.playEffect) return;
    const triggers = Boolean(motor.effects?.includes('trigger-rumble'));
    want[0] = triggers ? Math.max(knockL, skiL * 0.3) : Math.max(knockL, skiL);
    want[1] = triggers ? Math.max(knockR, skiR * 0.3) : Math.max(knockR, skiR);
    want[2] = triggers ? skiL : 0;
    want[3] = triggers ? skiR : 0;

    const since = now - sentAt;
    if (since > LENGTH) {
      sent.fill(0); // the last effect has run out
      first.fill(0);
    }
    let on = false;
    let was = false;
    let change = 0;
    for (let i = 0; i < 4; i++) {
      if (want[i] < 0.02) want[i] = 0;
      else if (want[i] > 1) want[i] = 1;
      if (want[i] > 0) on = true;
      if (sent[i] > 0) was = true;
      change = Math.max(change, Math.abs(want[i] - sent[i]));
    }
    if (!on && !was) return;
    if (!hurry && !(since >= GAP && (change > 0.03 || !on)) && !(on && since >= RENEW)) return;
    hurry = false;
    for (let i = 0; i < 4; i++) {
      if (STICKY && want[i] > 0 && first[i] > 0 && want[i] > first[i] * 1.12) {
        want[i] = 0;
        hurry = true;
      }
      sent[i] = want[i];
      if (STICKY && want[i] > 0 && first[i] > 0) want[i] = Math.min(1, want[i] / first[i]);
      if (sent[i] === 0) first[i] = 0;
      else if (first[i] === 0) first[i] = sent[i];
    }
    sentAt = now;
    effect.strongMagnitude = want[0];
    effect.weakMagnitude = want[1];
    effect.leftTrigger = want[2];
    effect.rightTrigger = want[3];
    motor.playEffect(triggers ? 'trigger-rumble' : 'dual-rumble', effect).catch(nothing);
  }

  /** On every pause: a page that goes quiet does not stop a pad that is shaking. */
  function stop(gamepad) {
    skiL = skiR = knockL = knockR = 0;
    sent.fill(0);
    first.fill(0);
    hurry = false;
    gamepad?.vibrationActuator?.reset?.()?.catch?.(nothing);
  }

  return { skis, knock, update, stop };
}
