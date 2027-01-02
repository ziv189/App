// One run through all four levels of flow, in the game as it is (page.js stands in for the browser). Somebody very good skis all of
// Seven Courses without a browser first, and every step of what they pressed is pressed once more in the game: with the camera, the
// dives, the music and the words. So it is the real score that climbs, and not one that was made up, as in play.test.js.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './page.js';
import { rider } from '../tools/links.mjs';
import { makeRandom } from '../src/sim/random.js';
import { FLOW_AT, FLOW_TIMES } from '../src/sim/score.js';
import { nice } from '../src/ui/points.js';
import { LONG } from '../src/view/flow/when.js';

const page = await open({ saved: { 'rain-shadow': { help: 'session', helpChosen: true } }, start: false });
const { play } = page;
const { skier: s, score, flow } = play;
const music = page.sound.music;
const film = page.stage.film.flow;
after(() => page.quietly());

/** Not every run gets that far (about every second one does), so take the first that does, one level after the other. */
function best() {
  for (let n = 0; n < 40; n++) {
    const keep = [];
    const run = rider({ place: 'seven', help: 'session', limit: 'real', who: 'superb', skill: 2, random: makeRandom(5000 + n), seconds: 90, meters: 1050, keep });
    const levels = run.log.filter((l) => l.includes('** flow ')).map((l) => Number(l.slice(-1)));
    if (!run.falls.length && levels.join() === '1,2,3,4') return { keep, run };
  }
  return assert.fail('nobody gets to the fourth level any more');
}
const { keep, run } = best();

/** Ski it in the game, until `each(dt)` says that it is enough. It is asked after every picture. Answers what the score said. */
function ski(each) {
  let i = 0;
  let over = false;
  const said = [];
  play.count((type, item) => said.push(type === 'scored' ? `${item.name}${item.grade ? ` ${item.grade}` : ''} ${item.base} x${item.times}` : `${type} ${type === 'flow' ? item : ''}`.trim()));
  page.hands = (pad) => Object.assign(pad, keep[Math.min(i++, keep.length - 1)]);
  page.every = (dt) => { over ||= each(dt); };
  page.click('#ski');
  play.place('seven'); // before the first step, or it is not the same run any more
  page.until(() => over, 200);
  page.every = page.hands = null;
  assert.ok(over && i < keep.length);
  return said;
}

test('from the first trick to the fourth level: every dive once, more of everything on every level, and then a fall', () => {
  const seen = []; // the levels in the order in which the picture had them
  const at = [0, 1, 2, 3, 4].map(() => ({ rush: 0, step: 0, copies: 0, look: 0, times: '' }));
  const shots = [];
  let wrong = 0; // seconds
  const said = ski((dt) => {
    const { level } = flow;
    if (seen.at(-1) !== level) seen.push(level);
    const here = at[level];
    if (flow.away) {
      if (shots.at(-1) !== flow.when.shots) shots.push(flow.when.shots);
      assert.ok('dive' in document.body.dataset, 'nothing to read in there');
      return false;
    }
    // Words, picture and music say the same. The music and the sign beside the number may take a moment.
    if (score.combo.on) assert.equal(page.run, nice(score.combo.raw));
    const words = page.$('#points .times').textContent;
    const fits = music.state.step === (level > 0 ? 4 + level : Math.min(4, music.state.step)) && words === (score.flow.on ? `×${score.flow.times}` : '');
    wrong = fits ? 0 : wrong + dt;
    assert.ok(wrong < 1.2, `level ${level}: the music is at ${music.state.step}, and the number says ${words}`);
    here.step = Math.max(here.step, music.state.step);
    here.times = words || here.times;
    if (score.flow.level === level) here.rush = Math.max(here.rush, s.rush); // while a dive waits you are faster already
    here.copies += play.body.echo.left;
    play.body.echo.left = 0;
    here.look = film.level.value;
    return at[4].copies > 30 && at[4].rush === 2.5 && s.mode === 0; // a jump on the fourth level, and down again
  });
  assert.deepEqual(seen, [0, 1, 2, 3, 4]);
  assert.deepEqual(page.dives, ['goggles', 'star', 'crown'], 'each dive once');
  assert.ok(shots.every((l) => l === LONG), 'and the long one');
  assert.deepEqual(at.slice(1).map((l) => l.look), [1, 2, 3, 4]);
  assert.deepEqual(at.slice(1).map((l) => l.step), [5, 6, 7, 8]);
  assert.equal(at[4].times, '×20');
  assert.deepEqual(at.slice(1).map((l) => l.rush), [1, 1.5, 2, 2.5]);
  for (let level = 1; level <= 4; level++) assert.ok(at[level].copies > 30, `somebody stays behind in the air on level ${level}`);
  assert.equal(at[0].copies, 0);

  // Pictures and sound cost nothing: it is the same run, trick for trick and point for point.
  const same = run.log.filter((l) => !l.includes('==')).map((l) => l.replace(/^[\d.]+ (\*\* )?/, ''));
  assert.deepEqual(said, same.slice(0, said.length));
  assert.ok(score.combo.raw >= FLOW_AT[4] && score.combo.points === score.combo.raw * FLOW_TIMES[4]);

  const { total } = score;
  page.press('KeyB'); // and that is that
  assert.equal(s.mode, 2);
  page.seconds(0.2);
  assert.deepEqual([flow.level, score.flow.level, score.flow.on, score.combo.on, flow.away], [0, 0, false, false, false]);
  assert.ok(page.$('#points').classList.contains('lost') && page.line === s.why);
  page.seconds(3);
  assert.deepEqual([flow.much, film.on.value, film.dark.value, flow.speed, s.rush], [0, 0, 1, 1, 0]);
  assert.deepEqual([music.state.step, music.state.flow, page.run, page.$('#points .times').textContent], [0, false, '', '']);
  assert.ok(!page.$('#points').classList.contains('flow') && score.total === total);
  assert.equal(page.dives.length, 3, 'no dive comes after it');
  assert.deepEqual(page.warned, []);
});
