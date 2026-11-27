// Takes over from the original Post Limits Bot (Devvit 0.10) on an install
// that upgrades to this version.

import { redis, scheduler, ScheduledActionManager } from '@devvit/web/server';

import { parseLegacyIds } from '../legacy';
import { tracker } from './ports';

// The original's two lists of watched post ids, one per kind of author.
const LEGACY_KEYS = ['postKind1', 'postKind2'];

export async function takeOverFromOriginal(): Promise<void> {
  // The original scheduled its own job from code; devvit.json schedules it now.
  const declared = new Set(
    (await scheduler.listJobs([ScheduledActionManager.DEVVIT_JSON])).map(
      (job) => job.id
    )
  );
  const jobs = await scheduler.listJobs([
    ScheduledActionManager.USER,
    ScheduledActionManager.MANAGER_UNSPECIFIED,
  ]);
  for (const job of jobs) {
    // Never the schedule devvit.json declares, however the filter above behaves.
    if (declared.has(job.id)) continue;
    await scheduler.cancelJob(job.id);
    console.log(`Cancelled legacy job ${job.name} (${job.id}).`);
  }

  // The posts the original was watching carry over. Their ages aren't stored,
  // so each counts as new until its first lookup gives its real age, and the
  // check then drops any that are too old.
  for (const key of LEGACY_KEYS) {
    const raw = await redis.get(key);
    if (raw === undefined) continue;
    const ids = parseLegacyIds(raw);
    await tracker().addAll(ids, Date.now());
    await redis.del(key);
    console.log(
      `Took over ${ids.length} watched posts from ${key} (${raw.length} characters stored).`
    );
  }
}
