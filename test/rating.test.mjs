import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  pendingRatings,
  pictureId,
  withRating,
  withSent,
} from '../src/rating/ratingLogic.js';

const P = 'set_city/rain';

test('a new score replaces the old one, the same score takes it back', () => {
  assert.deepEqual(withRating({}, P, 3), { [P]: 3 });
  assert.deepEqual(withRating({ [P]: 3, x: 1 }, P, 5), { [P]: 5, x: 1 });
  assert.deepEqual(withRating({ [P]: 5, x: 1 }, P, 5), { x: 1 });
});

test('however often the score changes, one install is one vote', () => {
  let ratings = {};
  let sent = {};
  const events = [];
  // Every third change happens offline: it is not sent.
  [1, 4, 2, 2, 5, 3, 3, 1, 4].forEach((score, i) => {
    ratings = withRating(ratings, P, score);
    if (i % 3 === 2) return;
    pendingRatings(ratings, sent).forEach((e) => {
      events.push(e);
      sent = withSent(sent, e);
    });
  });
  pendingRatings(ratings, sent).forEach((e) => {
    events.push(e);
    sent = withSent(sent, e);
  });
  const votes = [1, 2, 3, 4, 5].map(
    (n) => events.filter((e) => e.score === n).length - events.filter((e) => e.previous === n).length
  );
  assert.deepEqual(votes, [1, 2, 3, 4, 5].map((n) => (ratings[P] === n ? 1 : 0)));
  assert.deepEqual(pendingRatings(ratings, sent), []);
});

test('a rating taken back is sent as score 0', () => {
  assert.deepEqual(pendingRatings({}, { [P]: 4 }), [{ picture: P, score: 0, previous: 4 }]);
  assert.deepEqual(withSent({ [P]: 4 }, { picture: P, score: 0 }), {});
});

test('picture ids fit GA4 and never mix two pictures', async () => {
  const catalog = JSON.parse(await readFile(new URL('../images/catalog.json', import.meta.url)));
  for (const [set, { images }] of Object.entries(catalog)) {
    const byMaster = new Map();
    for (const image of images) {
      const id = pictureId({ set, ...image });
      assert.ok(id.length <= 100, id);
      const master = image.file.match(/^m\d+(?=_)/)?.[0] ?? image.file;
      assert.equal(byMaster.get(id) ?? master, master, id);
      byMaster.set(id, master);
    }
  }
});
