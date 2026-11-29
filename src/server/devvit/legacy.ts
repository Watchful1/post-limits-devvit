// Takes over from the original Post Limits Bot (Devvit 0.10) on an install
// that upgrades to this version. The original's scheduled job needs nothing
// here: Devvit cancels it when it sets up the schedule in devvit.json.

import { redis } from '@devvit/web/server';

import { parseLegacyIds } from '../legacy';
import { tracker } from './ports';

// The original's two lists of watched post ids, one per kind of author.
const LEGACY_KEYS = ['postKind1', 'postKind2'];

/**
 * Carries over the posts the original was watching. Their ages aren't stored,
 * so each counts as new until its first lookup gives its real age, and the
 * check then drops any that are too old.
 */
export async function takeOverFromOriginal(): Promise<void> {
  for (const key of LEGACY_KEYS) {
    const raw = await redis.get(key);
    if (raw === undefined) {
      console.log(
        `Nothing is stored under ${key}, so it has no watched posts to take over.`
      );
      continue;
    }
    const ids = parseLegacyIds(raw);
    if (ids === undefined) {
      // The key is kept, so the list can still be read once its format is known.
      console.error(
        `${key} is not a list of post ids, so its watched posts were not taken over. It holds ${raw.length} characters, starting: ${raw.slice(0, 80)}`
      );
      continue;
    }
    await tracker().addAll(ids, Date.now());
    await redis.del(key);
    console.log(
      `Took over ${ids.length} watched posts from ${key} (${raw.length} characters stored).`
    );
  }
}
