// A page inside somebody else's page, that may do nothing: keep nothing, ask for no controller, fill no screen, make no sound.
//

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './page.js';

const page = await open({ refuse: true, silent: true });
const { play } = page;
after(() => page.quietly());

test('it skis, counts, and remembers until the page is closed', () => {
  const { skier: s, score } = play;
  page.press('ShiftLeft', 0.5);
  Object.assign(s.last, { air: 2, degrees: 360, popError: 0 });
  score.tell('land', 1, 'clean', 'Left 360');
  page.press('KeyR');
  assert.ok(score.total > 100 && score.total === score.best);
  page.press('Escape');
  page.click('[data-do="map"]');
  page.sheet.go('starters');
  page.seconds(2);
  assert.equal(s.home, 'starters');
  const box = page.$('#back [name="steady"]');
  box.checked = true;
  box.tell('change');
  assert.equal(play.glide.steady, true);
  play.secrets.on('found', play.secrets.ways[0]);
  assert.match(page.line, /You found/);
  assert.deepEqual(page.warned.filter((w) => !w.startsWith('No sound')), []);
});
