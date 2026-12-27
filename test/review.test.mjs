import test from 'node:test';
import assert from 'node:assert/strict';
import { afterAnswer, afterShown, shouldAsk } from '../src/popup/reviewPrompt.js';

const ready = { activeDays: 5, working: true };

test('asks only after five days of use, and only where the art works', () => {
  assert.equal(shouldAsk({ working: true }), false);
  assert.equal(shouldAsk({ ...ready, activeDays: 4 }), false);
  assert.equal(shouldAsk(ready), true);
  assert.equal(shouldAsk({ ...ready, working: false }), false);
});

test('gives up after three popups without an answer', () => {
  let review;
  for (let i = 0; i < 3; i++) {
    assert.equal(shouldAsk({ ...ready, review }), true);
    review = afterShown(review);
  }
  assert.equal(shouldAsk({ ...ready, review }), false);
});

test('never asks again after an answer', () => {
  assert.equal(shouldAsk({ ...ready, activeDays: 500, review: afterAnswer(afterShown()) }), false);
});

test('a day counts once, and only while the extension is on', async (t) => {
  const stores = { local: {}, sync: {} };
  const area = (name) => ({
    get: async () => ({ ...stores[name] }),
    set: async (values) => void Object.assign(stores[name], values),
  });
  globalThis.chrome = { storage: { local: area('local'), sync: area('sync') } };
  t.after(() => delete globalThis.chrome);
  const { dailyPing } = await import('../src/analytics.js');
  const nextDay = () => (stores.local.lastPing = '2000-01-01');

  await Promise.all([dailyPing(), dailyPing()]);
  await dailyPing();
  assert.equal(stores.local.activeDays, 1);
  nextDay();
  await dailyPing();
  assert.equal(stores.local.activeDays, 2);
  nextDay();
  stores.sync.enabled = false;
  await dailyPing();
  assert.equal(stores.local.activeDays, 2);
});
