// The points while you ski: what is running under the line with the name of the trick, and what is already yours below it.
// A thin line gets shorter with the clock of the combination. Everything is written only when it changes.

const nice = (n) => Math.round(n).toLocaleString('en-US');

export function makePoints(root) {
  const [run, clock, total] = ['run', 'clock', 'total'].map((name) => root.appendChild(Object.assign(document.createElement('p'), { className: name })));
  let said = '';
  let mine = '';
  let shown = 0; // the total counts up to what it is
  let from = 0;
  let to = 0;
  let took = 1;
  let gone = 0;
  let gold = 0; // seconds that a banked combination stays up

  return {
    /** From play.count. `seconds` is how long the sound of counting takes. */
    tell(type, item, score, seconds = 0) {
      if (type === 'bank') {
        from = shown;
        to = score.total;
        took = Math.max(0.2, seconds);
        gone = 0;
        gold = took + 0.6;
        run.textContent = said = `+${nice(item.points)}`;
      } else if (type === 'lost') {
        gold = 1;
        run.textContent = said = `${nice(item.points)} gone`;
      }
      root.classList.toggle('lost', type === 'lost');
    },
    update(dt, score) {
      const { combo, flow } = score;
      if (score.total < to) from = to = shown = score.total; // a new run
      if (gone < took) {
        gone += dt;
        shown = from + (to - from) * Math.min(1, gone / took);
      } else shown = score.total;
      gold = Math.max(0, gold - dt);
      const times = combo.times * flow.times;
      const text = combo.on ? `${nice(combo.sum)}${times > 1 ? ` \u00d7 ${times}` : ''}` : gold > 0 ? said : '';
      if (text !== said) run.textContent = said = text;
      const own = shown > 0 ? nice(shown) : '';
      if (own !== mine) total.textContent = mine = own;
      clock.style.transform = `scaleX(${combo.on ? combo.left.toFixed(3) : 0})`;
      root.classList.toggle('flow', flow.on);
      if (combo.on) root.classList.remove('lost');
    },
  };
}
