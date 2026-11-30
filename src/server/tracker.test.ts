import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeSortedSets } from './testing/fake-sorted-set';
import { Tracker } from './tracker';

test('expiring drops every old post, however many there are', async () => {
  const tracker = new Tracker(new FakeSortedSets());
  const old = Array.from({ length: 2500 }, (_, i) => `t3_old${i}`);
  await tracker.addAll(old, 1000);
  await tracker.add('t3_young', 5000);

  await tracker.expire(2000);
  assert.deepEqual(await tracker.queue(), ['t3_young']);
});

test('posts added together are all watched, none of them checked yet', async () => {
  const tracker = new Tracker(new FakeSortedSets());
  await tracker.add('t3_checked', 1000);
  await tracker.checked([{ id: 't3_checked', createdAtMs: 1000 }], 3000);
  const ids = Array.from({ length: 2500 }, (_, i) => `t3_${i}`);
  await tracker.addAll(ids, 2000);

  const queue = await tracker.queue();
  assert.equal(queue.length, 2501);
  assert.equal(queue.at(-1), 't3_checked');
});
