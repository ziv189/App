// "Button hints: none. If you are stuck for a minute, somebody says it once over the radio."
// (p.7) Nobody has a voice in stage 1, so it is the one line on the left. Each is said once.

export function makeHints(skier, devices) {
  const SAY = {
    push: { keys: 'Tap Shift to push off.', pad: 'Tap A to push off.', said: false },
    back: { keys: 'Press 2 to go back to your marker.', pad: 'D-pad down takes you back to your marker.', said: false },
  };
  let still = 0;
  let skied = false;

  return (dt) => {
    if (skier.speed > 1.5) {
      still = 0;
      skied = true;
      return '';
    }
    still += dt;
    if (still < 60) return '';
    still = 0;
    const m = skier.marker;
    const away = Math.hypot(skier.p.x - m.x, skier.p.z - m.z) > 8;
    const hint = skied && away ? SAY.back : SAY.push;
    if (hint.said) return '';
    hint.said = true;
    return hint[devices.using];
  };
}
