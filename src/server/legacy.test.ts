import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseLegacyIds } from './legacy';

test("the original's list of ids is read, with or without the t3_ prefix", () => {
  assert.deepEqual(parseLegacyIds('["t3_abc","def","t3_abc"]'), [
    't3_abc',
    't3_def',
  ]);
});

test('a value that is not a list is told apart from an empty list', () => {
  for (const raw of ['', 'not json', '{"a":1}', '"t3_abc"'])
    assert.equal(parseLegacyIds(raw), undefined);
  assert.deepEqual(parseLegacyIds('[]'), []);
});

test('entries of a list that are not post ids are left out', () => {
  assert.deepEqual(parseLegacyIds('[1, null, "t1_abc", "bad id", "t3_ok"]'), [
    't3_ok',
  ]);
});
