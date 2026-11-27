// TEMPORARY, for testing only: measures how fast post lookups are, so the
// check's lookup budget can be sized from real numbers. A test subreddit has
// too few posts to show it, so this reads a large public one. It changes
// nothing on Reddit. Remove it, with its menu item, before the app launches.

import { reddit } from '@devvit/web/server';

const SOURCE_SUBREDDIT = 'AskReddit';
const SAMPLE = 300;
const BATCH = 100;
const SINGLE_LOOKUPS = 20;

export async function timeLookups(): Promise<string> {
  let startedAt = Date.now();
  const posts = await reddit
    .getNewPosts({
      subredditName: SOURCE_SUBREDDIT,
      limit: SAMPLE,
      pageSize: 100,
    })
    .all();
  const listingMs = Date.now() - startedAt;
  const ids = posts.map((post) => post.id);

  // What the check does: a hundred ids to a request.
  const subreddit = await reddit.getSubredditByName(SOURCE_SUBREDDIT);
  const batches: string[] = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    const wanted = ids.slice(i, i + BATCH);
    startedAt = Date.now();
    try {
      const found = await subreddit.getCommentsAndPostsByIds(wanted).all();
      batches.push(
        `${found.length}/${wanted.length} in ${Date.now() - startedAt} ms`
      );
    } catch (error) {
      batches.push(`failed after ${Date.now() - startedAt} ms: ${error}`);
    }
  }

  // For comparison: one id to a request.
  const times: number[] = [];
  let failures = 0;
  for (const id of ids.slice(0, SINGLE_LOOKUPS)) {
    startedAt = Date.now();
    try {
      await reddit.getPostById(id);
    } catch {
      failures++;
    }
    times.push(Date.now() - startedAt);
  }
  const total = times.reduce((sum, ms) => sum + ms, 0);
  const average = times.length > 0 ? Math.round(total / times.length) : 0;

  const summary =
    `Listing of ${posts.length}: ${listingMs} ms. ` +
    `Batches: ${batches.join('; ')}. ` +
    `${times.length} single lookups: average ${average} ms, ` +
    `slowest ${Math.max(0, ...times)} ms, ${failures} failed.`;
  console.log(`Lookup timing: ${summary}`);
  return summary;
}
