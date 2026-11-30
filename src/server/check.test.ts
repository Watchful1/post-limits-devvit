import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  checkPosts,
  describe,
  removalState,
  WINDOW_MS,
  type KeyValuePort,
  type Ports,
  type PostView,
} from './check';
import { readConfig } from './limits';
import { buildNotice } from './notice';
import { FakeSortedSets } from './testing/fake-sorted-set';
import { Tracker } from './tracker';

const NOW = 1_700_000_000_000;
const HOUR = 60 * 60 * 1000;

class FakeStore implements KeyValuePort {
  readonly values = new Map<string, string>();
  async get(key: string) {
    return this.values.get(key);
  }
  async set(key: string, value: string, options?: { nx?: boolean }) {
    if (options?.nx && this.values.has(key)) return;
    this.values.set(key, value);
  }
  async del(...keys: string[]) {
    for (const key of keys) this.values.delete(key);
  }
}

function post(id: string, overrides: Partial<PostView> = {}): PostView {
  return {
    id,
    authorName: 'someone',
    createdAtMs: NOW - HOUR,
    score: 1,
    comments: 0,
    body: 'text',
    removed: false,
    deleted: false,
    stickied: false,
    ...overrides,
  };
}

interface Harness {
  ports: Ports;
  store: FakeStore;
  tracker: Tracker;
  /** The posts Reddit has, by id, as a lookup would return them. */
  reddit: Map<string, PostView>;
  /** The ids looked up, in order. */
  lookups: string[];
  /** How many ids each lookup request carried. */
  requests: number[];
  /** Every Reddit write, in order. */
  calls: string[];
  /** The text of every comment, in order. */
  texts: string[];
  clock: { now: number };
}

/** A subreddit with these posts, all of them watched and none checked yet. */
async function harness(
  posts: PostView[],
  settings: Record<string, unknown> = { gKarmaLimit: 100 }
): Promise<Harness> {
  const store = new FakeStore();
  const calls: string[] = [];
  const texts: string[] = [];
  const clock = { now: NOW };
  const tracker = new Tracker(new FakeSortedSets());
  const reddit = new Map<string, PostView>();
  for (const post of posts) {
    reddit.set(post.id, post);
    await tracker.add(post.id, post.createdAtMs);
  }
  const lookups: string[] = [];
  const requests: number[] = [];
  let comments = 0;
  const ports: Ports = {
    config: async () => readConfig(settings),
    getPosts: async (postIds) => {
      requests.push(postIds.length);
      lookups.push(...postIds);
      return postIds.flatMap((id) => reddit.get(id) ?? []);
    },
    comment: async (parentId, text) => {
      const id = `t1_c${++comments}`;
      calls.push(`comment ${parentId} -> ${id}`);
      texts.push(text);
      return { id, sticky: async () => void calls.push(`sticky ${id}`) };
    },
    remove: async (postId) => void calls.push(`remove ${postId}`),
    store,
    tracker,
    now: () => clock.now,
    token: () => 'token',
  };
  return {
    ports,
    store,
    tracker,
    reddit,
    lookups,
    requests,
    calls,
    texts,
    clock,
  };
}

test('a post at its limit gets a stickied comment, then is removed', async () => {
  const h = await harness([
    post('t3_a', { score: 100 }),
    post('t3_b', { score: 99 }),
  ]);
  const result = await checkPosts(h.ports);
  assert.deepEqual(h.calls, [
    'comment t3_a -> t1_c1',
    'sticky t1_c1',
    'remove t3_a',
  ]);
  assert.deepEqual(result, {
    outcome: 'done',
    checked: 2,
    removed: 1,
    failed: 0,
    deferred: 0,
    lookupFailed: false,
    elapsedMs: 0,
  });
  assert.equal(h.store.values.has('check:lock'), false);
});

test('a removed post is left alone, and limited once a moderator approves it', async () => {
  // Held by a filter from the start, as AutoModerator would.
  const h = await harness([post('t3_a', { score: 500, removed: true })]);
  assert.equal((await checkPosts(h.ports)).removed, 0);
  assert.deepEqual(h.calls, []);
  assert.deepEqual(await h.tracker.queue(), ['t3_a']);

  h.reddit.set('t3_a', post('t3_a', { score: 500 }));
  assert.equal((await checkPosts(h.ports)).removed, 1);
});

test('a post its author deleted is no longer watched', async () => {
  const h = await harness([post('t3_a', { score: 500, deleted: true })]);
  assert.equal((await checkPosts(h.ports)).removed, 0);
  assert.deepEqual(h.calls, []);
  assert.deepEqual(await h.tracker.queue(), []);
});

test('what Reddit reports about a post says whether it is removed or deleted', () => {
  const up = { removed: false, deleted: false };
  const removed = { removed: true, deleted: false };
  assert.deepEqual(removalState(false, false, undefined), up);
  assert.deepEqual(removalState(false, false, ''), up);
  assert.deepEqual(removalState(true, false, undefined), removed);
  assert.deepEqual(removalState(false, true, undefined), removed);
  assert.deepEqual(removalState(false, false, 'automod_filtered'), removed);
  for (const category of ['deleted', 'author'])
    assert.deepEqual(removalState(true, false, category), {
      removed: false,
      deleted: true,
    });
});

test('a stickied post is removed like any other unless the setting says to ignore it', async () => {
  const stickied = [post('t3_a', { score: 500, stickied: true })];

  const off = await harness(stickied);
  assert.equal((await checkPosts(off.ports)).removed, 1);

  const on = await harness(stickied, { gKarmaLimit: 100, skipStickied: true });
  assert.equal((await checkPosts(on.ports)).removed, 0);
  assert.deepEqual(on.calls, []);
});

test('a throwaway post is judged by the throwaway limits only', async () => {
  const settings = { gKarmaLimit: 100, startsW: 'throwRA', sCommLimit: 5 };
  const h = await harness(
    [
      post('t3_a', { authorName: 'ThrowRA1', score: 500 }),
      post('t3_b', { authorName: 'throwra2', comments: 5 }),
    ],
    settings
  );
  await checkPosts(h.ports);
  assert.deepEqual(
    h.calls.filter((call) => call.startsWith('remove')),
    ['remove t3_b']
  );
});

test('a long text continues in replies to the first comment', async () => {
  const body = 'word '.repeat(5000);
  const h = await harness([post('t3_a', { score: 100, body })]);
  await checkPosts(h.ports);
  assert.deepEqual(h.calls, [
    'comment t3_a -> t1_c1',
    'sticky t1_c1',
    'comment t1_c1 -> t1_c2',
    'comment t1_c2 -> t1_c3',
    'remove t3_a',
  ]);
  assert.deepEqual(h.texts, buildNotice(body));
});

test('the comment is on record before it is stickied, and a failed sticky does not stop the removal', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  h.ports.comment = async () => ({
    id: 't1_c1',
    sticky: async () => {
      assert.match(h.store.values.get('notice:t3_a')!, /"last":"t1_c1"/);
      throw new Error('boom');
    },
  });
  assert.equal((await checkPosts(h.ports)).removed, 1);
});

test('a removal that failed after the comment is finished later without a second comment', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  const remove = h.ports.remove;
  h.ports.remove = async () => {
    throw new Error('boom');
  };
  const first = await checkPosts(h.ports);
  assert.equal(first.failed, 1);

  h.ports.remove = remove;
  const second = await checkPosts(h.ports);
  assert.equal(second.removed, 1);
  assert.equal(h.calls.filter((call) => call.startsWith('comment')).length, 1);
  assert.equal(h.calls.at(-1), 'remove t3_a');
});

test('one failing post does not stop the others', async () => {
  const h = await harness([
    post('t3_a', { score: 100 }),
    post('t3_b', { score: 100 }),
  ]);
  const comment = h.ports.comment;
  h.ports.comment = async (parentId, text) => {
    if (parentId === 't3_a') throw new Error('boom');
    return comment(parentId, text);
  };
  const result = await checkPosts(h.ports);
  assert.equal(result.failed, 1);
  assert.equal(result.removed, 1);
});

test("a refused removal ends the run's removals, and its post is tried first by the next run", async () => {
  const h = await harness([
    post('t3_a', { score: 100 }),
    post('t3_b', { score: 100 }),
    post('t3_c', { score: 100 }),
  ]);
  const remove = h.ports.remove;
  h.ports.remove = async () => {
    throw new Error('boom');
  };
  for (let run = 0; run < 2; run++) {
    const result = await checkPosts(h.ports);
    assert.equal(result.failed, 1);
    assert.equal(result.deferred, 2);
  }
  // One notice in all, however many runs are refused.
  assert.deepEqual(h.calls, ['comment t3_a -> t1_c1', 'sticky t1_c1']);

  h.ports.remove = remove;
  assert.equal((await checkPosts(h.ports)).removed, 3);
  assert.equal(h.calls[2], 'remove t3_a');
});

test('a removal cut short before it was recorded is recorded by the next run, and a later approval stands', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  const set = h.store.set.bind(h.store);
  // The run dies right after Reddit removes the post.
  h.store.set = async (key, value, options) => {
    if (value.includes('"removed":true')) return new Promise(() => {});
    return set(key, value, options);
  };
  void checkPosts(h.ports);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(h.calls.at(-1), 'remove t3_a');
  assert.deepEqual(await h.tracker.queue(), ['t3_a']);

  h.store.set = set;
  h.store.values.delete('check:lock');
  h.reddit.set('t3_a', post('t3_a', { score: 100, removed: true }));
  await checkPosts(h.ports);
  assert.deepEqual(await h.tracker.queue(), []);
  assert.match(h.store.values.get('notice:t3_a')!, /"removed":true/);
});

test('nothing is looked up when no limit is set', async () => {
  const h = await harness([post('t3_a', { score: 100 })], {});
  h.ports.getPosts = async () => assert.fail('looked posts up');
  assert.equal((await checkPosts(h.ports)).outcome, 'no-limits');
});

/** A harness whose one post has its notice posted and its removal refused. */
async function withStartedNotice(overrides: Partial<PostView> = {}) {
  const h = await harness([post('t3_a', { score: 100, ...overrides })]);
  const remove = h.ports.remove;
  h.ports.remove = async () => {
    throw new Error('boom');
  };
  assert.equal((await checkPosts(h.ports)).failed, 1);
  h.ports.remove = remove;
  return h;
}

test('a notice that was started is finished after every limit is cleared', async () => {
  const h = await withStartedNotice();
  h.ports.config = async () => readConfig({});
  h.tracker.add('t3_other', NOW - HOUR);
  const result = await checkPosts(h.ports);
  assert.equal(result.removed, 1);
  assert.deepEqual(h.lookups.slice(1), ['t3_a']);
  assert.equal((await checkPosts(h.ports)).outcome, 'no-limits');
});

test('a notice that was started is finished after the post is stickied', async () => {
  const h = await withStartedNotice();
  h.ports.config = async () =>
    readConfig({ gKarmaLimit: 100, skipStickied: true });
  h.reddit.set('t3_a', post('t3_a', { score: 100, stickied: true }));
  assert.equal((await checkPosts(h.ports)).removed, 1);
});

test('a post whose first comment may have been posted is finished even below its limit', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  const comment = h.ports.comment;
  // The run dies with the comment sent and nothing saved about it.
  h.ports.comment = () => new Promise(() => {});
  void checkPosts(h.ports);
  await new Promise((resolve) => setTimeout(resolve, 10));

  h.ports.comment = comment;
  h.store.values.delete('check:lock');
  h.reddit.set('t3_a', post('t3_a', { score: 99 }));
  assert.equal((await checkPosts(h.ports)).removed, 1);
});

test('a run releases the lock only while the lock is its own', async () => {
  const h = await harness([post('t3_a')]);
  // The run overran, its lock expired, and another run took the lock.
  h.ports.getPosts = async () => {
    h.store.values.set('check:lock', 'another run');
    return [];
  };
  await checkPosts(h.ports);
  assert.equal(h.store.values.get('check:lock'), 'another run');
});

test('a run that finds the lock held does nothing', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  h.store.values.set('check:lock', 'someone else');
  assert.equal((await checkPosts(h.ports)).outcome, 'busy');
  assert.deepEqual(h.calls, []);
  assert.equal(h.store.values.get('check:lock'), 'someone else');
});

test('a run stops starting removals once its removal budget is spent', async () => {
  const h = await harness([
    post('t3_a', { score: 100 }),
    post('t3_b', { score: 100 }),
  ]);
  const remove = h.ports.remove;
  h.ports.remove = async (postId) => {
    h.clock.now += 25_000;
    return remove(postId);
  };
  const result = await checkPosts(h.ports);
  assert.equal(result.removed, 1);
  assert.equal(result.deferred, 1);
  assert.equal(h.store.values.has('check:lock'), false);
});

test('a checked post stays watched, and one the app removes is dropped', async () => {
  const h = await harness([post('t3_a'), post('t3_b', { score: 100 })]);
  await checkPosts(h.ports);
  assert.deepEqual(await h.tracker.queue(), ['t3_a']);
});

/** Watches `count` more posts, none of them at a limit. */
async function watchMore(h: Harness, count: number): Promise<string[]> {
  const ids = Array.from({ length: count }, (_, i) => `t3_${1000 + i}`);
  for (const id of ids) {
    await h.tracker.add(id, NOW - HOUR);
    h.reddit.set(id, post(id));
  }
  return ids;
}

/** Makes every lookup request take `ms` on the harness clock. */
function slowLookups(h: Harness, ms: number): void {
  const getPosts = h.ports.getPosts;
  h.ports.getPosts = async (postIds) => {
    h.clock.now += ms;
    return getPosts(postIds);
  };
}

test('lookups go a hundred to a request, the longest unchecked first', async () => {
  const h = await harness([]);
  const ids = await watchMore(h, 250);
  // Checked a minute ago, so it comes after the 250 never checked.
  await h.tracker.checked(
    [{ id: 't3_recent', createdAtMs: NOW - HOUR }],
    NOW - 60_000
  );
  h.reddit.set('t3_recent', post('t3_recent'));

  const result = await checkPosts(h.ports);
  assert.deepEqual(h.requests, [100, 100, 51]);
  assert.deepEqual(h.lookups, [...ids, 't3_recent']);
  assert.equal(result.checked, 251);
});

test('a watched post Reddit does not return goes to the back of the queue', async () => {
  const h = await harness([]);
  await h.tracker.add('t3_missing', NOW - HOUR);
  await checkPosts(h.ports);
  assert.deepEqual(await h.tracker.queue(), ['t3_missing']);

  await h.tracker.add('t3_new', NOW - HOUR);
  h.reddit.set('t3_new', post('t3_new'));
  h.lookups.length = 0;
  h.clock.now += 60_000;
  await checkPosts(h.ports);
  assert.deepEqual(h.lookups, ['t3_new', 't3_missing']);
});

test('a failed lookup request ends the lookups and sends its posts to the back of the queue', async () => {
  const h = await harness([]);
  const ids = await watchMore(h, 150);
  h.ports.getPosts = async () => {
    throw new Error('boom');
  };
  const result = await checkPosts(h.ports);
  assert.equal(result.checked, 0);
  assert.equal(result.lookupFailed, true);
  assert.match(describe(result), /Looking posts up failed/);
  assert.deepEqual((await h.tracker.queue()).slice(0, 50), ids.slice(100));
});

test('a watched post that turns out to be older than two days is dropped, not removed', async () => {
  const h = await harness([]);
  await h.tracker.add('t3_old', NOW - HOUR);
  h.reddit.set(
    't3_old',
    post('t3_old', { score: 500, createdAtMs: NOW - WINDOW_MS - HOUR })
  );
  assert.equal((await checkPosts(h.ports)).removed, 0);
  assert.deepEqual(h.calls, []);
  assert.deepEqual(await h.tracker.queue(), []);
});

test('watched posts older than two days are dropped, even with no limits set', async () => {
  const h = await harness([], {});
  await h.tracker.add('t3_old', NOW - WINDOW_MS - HOUR);
  await h.tracker.add('t3_young', NOW - HOUR);
  assert.equal((await checkPosts(h.ports)).outcome, 'no-limits');
  assert.deepEqual(await h.tracker.queue(), ['t3_young']);
  assert.equal(h.store.values.has('check:lock'), false);
});

test('a run looks up at most 3,000 posts', async () => {
  const h = await harness([]);
  await watchMore(h, 3200);
  const result = await checkPosts(h.ports);
  assert.equal(result.checked, 3000);
  assert.equal(h.requests.length, 30);
});

test('lookups stop when the lookup budget is spent, and the next run carries on from there', async () => {
  const h = await harness([]);
  const ids = await watchMore(h, 500);
  slowLookups(h, 10_000);

  // Requests start at 0, 10 and 20 seconds; at 30 the budget is spent.
  const first = await checkPosts(h.ports);
  assert.equal(first.checked, 300);

  h.lookups.length = 0;
  await checkPosts(h.ports);
  assert.equal(h.lookups[0], ids[300]);
});

test('a post found at its limit late in a run is not removed then, and is looked up first by the next run', async () => {
  const h = await harness([]);
  const ids = await watchMore(h, 300);
  // Found 10 seconds in, inside the removal budget, and 30 seconds in, outside it.
  h.reddit.set(ids[50]!, post(ids[50]!, { score: 100 }));
  h.reddit.set(ids[250]!, post(ids[250]!, { score: 100 }));
  slowLookups(h, 10_000);

  const first = await checkPosts(h.ports);
  assert.equal(first.removed, 1);
  assert.equal(first.deferred, 1);
  assert.deepEqual(
    h.calls.filter((call) => call.startsWith('remove')),
    [`remove ${ids[50]}`]
  );

  h.lookups.length = 0;
  const second = await checkPosts(h.ports);
  assert.equal(h.lookups[0], ids[250]);
  assert.equal(second.removed, 1);
});

test('a notice interrupted partway is finished, not repeated, before the post is removed', async () => {
  const h = await harness([
    post('t3_a', { score: 100, body: 'word '.repeat(5000) }),
  ]);
  const comment = h.ports.comment;
  let attempts = 0;
  h.ports.comment = async (parentId, text) => {
    if (++attempts === 2) throw new Error('boom');
    return comment(parentId, text);
  };

  const first = await checkPosts(h.ports);
  assert.equal(first.failed, 1);
  assert.deepEqual(h.calls, ['comment t3_a -> t1_c1', 'sticky t1_c1']);

  const second = await checkPosts(h.ports);
  assert.equal(second.removed, 1);
  assert.deepEqual(h.calls, [
    'comment t3_a -> t1_c1',
    'sticky t1_c1',
    'comment t1_c1 -> t1_c2',
    'comment t1_c2 -> t1_c3',
    'remove t3_a',
  ]);
});

test('a notice that was started is finished even if the post drops below its limit', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  const remove = h.ports.remove;
  h.ports.remove = async () => {
    throw new Error('boom');
  };
  assert.equal((await checkPosts(h.ports)).failed, 1);

  h.ports.remove = remove;
  h.reddit.set('t3_a', post('t3_a', { score: 99 }));
  assert.equal((await checkPosts(h.ports)).removed, 1);
  assert.deepEqual(h.calls, [
    'comment t3_a -> t1_c1',
    'sticky t1_c1',
    'remove t3_a',
  ]);
  assert.deepEqual(await h.tracker.unfinished(), []);
});

test('a removal that never returns does not keep its post at the front of the queue', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  h.ports.comment = () => new Promise(() => {});
  void checkPosts(h.ports);
  await new Promise((resolve) => setTimeout(resolve, 10));

  await h.tracker.add('t3_new', NOW - HOUR);
  assert.deepEqual(await h.tracker.queue(), ['t3_new', 't3_a']);
});

test('a post the app removed is no longer watched', async () => {
  const h = await harness([post('t3_a', { score: 100 })]);
  assert.equal((await checkPosts(h.ports)).removed, 1);
  assert.deepEqual(await h.tracker.queue(), []);
});

test('a post that is watched and up again after the app removed it is left alone, and logged once', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  // Reddit keeps returning it as not removed: a moderator approved it.
  const h = await harness([post('t3_a', { score: 100 })]);
  assert.equal((await checkPosts(h.ports)).removed, 1);
  const callsAfterFirst = [...h.calls];

  for (let run = 0; run < 2; run++) {
    await h.tracker.add('t3_a', NOW - HOUR);
    const result = await checkPosts(h.ports);
    assert.equal(result.removed, 0);
    assert.equal(result.failed, 0);
  }
  assert.deepEqual(h.calls, callsAfterFirst);
  assert.equal(logged.mock.callCount(), 1);
  assert.match(String(logged.mock.calls[0]!.arguments[0]), /up again/);
});

test('the lock is released when the run throws', async () => {
  const h = await harness([]);
  h.ports.config = async () => {
    throw new Error('boom');
  };
  await assert.rejects(checkPosts(h.ports));
  assert.equal(h.store.values.has('check:lock'), false);
});
