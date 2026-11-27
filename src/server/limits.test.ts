import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isUnlimited, limitsFor, reachedLimit, readConfig } from './limits';

test('unset, zero, negative and non-numeric limits mean no limit', () => {
  const config = readConfig({
    gKarmaLimit: 0,
    gCommLimit: '',
    sKarmaLimit: -5,
    sCommLimit: 'abc',
  });
  assert.deepEqual(config, {
    general: {},
    throwaway: {},
    throwawayPrefix: '',
    skipStickied: false,
  });
  assert.ok(isUnlimited(config));
  assert.ok(isUnlimited(readConfig({})));
});

test('limits are read as numbers, whether delivered as numbers or strings', () => {
  const config = readConfig({
    gKarmaLimit: 100,
    gCommLimit: '50',
    startsW: ' ThrowRA ',
    sKarmaLimit: 10,
    skipStickied: true,
  });
  assert.deepEqual(config, {
    general: { karma: 100, comments: 50 },
    throwaway: { karma: 10 },
    throwawayPrefix: 'throwra',
    skipStickied: true,
  });
  assert.ok(!isUnlimited(config));
});

test('the throwaway limits replace the general ones for a matching author, ignoring case', () => {
  const config = readConfig({
    gKarmaLimit: 100,
    startsW: 'throwRA',
    sKarmaLimit: 10,
  });
  assert.deepEqual(limitsFor('THROWRA_someone', config), { karma: 10 });
  assert.deepEqual(limitsFor('someone_throwra', config), { karma: 100 });
});

test('with no prefix set, nobody is a throwaway', () => {
  const config = readConfig({ gKarmaLimit: 100, sKarmaLimit: 10 });
  assert.deepEqual(limitsFor('throwRA_someone', config), { karma: 100 });
});

test('a post reaches a limit at the limit, not only past it', () => {
  const set = { karma: 100, comments: 50 };
  assert.equal(reachedLimit({ score: 99, comments: 49 }, set), undefined);
  assert.equal(reachedLimit({ score: 100, comments: 0 }, set), 'karma');
  assert.equal(reachedLimit({ score: 0, comments: 50 }, set), 'comments');
  assert.equal(
    reachedLimit({ score: 1_000_000, comments: 1_000_000 }, {}),
    undefined
  );
});
