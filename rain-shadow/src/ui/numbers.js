// Speed, air time, spin and pop for anyone who switches them on (p.71). Useful for tuning.

const KMH = 3.6;

export function makeNumbers(skier) {
  let landed = '';
  let shown = '';
  let wait = 0;

  return {
    tell(type) {
      if (type !== 'land' && type !== 'fall') return;
      const l = skier.last;
      if (l.air < 0.32) return;
      const parts = [`${l.air.toFixed(2)} s in the air`, `${l.far.toFixed(1)} m`, `${l.drop.toFixed(1)} m drop`];
      if (l.degrees >= 90) parts.push(`${l.degrees}°`);
      if (!Number.isNaN(l.popError)) {
        const ms = Math.round(l.popError * 1000);
        parts.push(ms === 0 ? 'popped on the lip' : `popped ${Math.abs(ms)} ms ${ms > 0 ? 'late' : 'early'}`);
      }
      parts.push(l.grade);
      landed = parts.join('   ');
      wait = 0;
    },
    text(dt) {
      wait -= dt;
      if (wait <= 0) {
        wait = 0.12;
        shown = `${Math.round(skier.speed * KMH)} km/h${landed ? `\n${landed}` : ''}`;
      }
      return shown;
    },
  };
}
