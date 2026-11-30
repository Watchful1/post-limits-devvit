// Takes over from the original Post Limits Bot (Devvit 0.10) on an install
// that upgrades to this version.

import { redis, ScheduledActionManager, scheduler } from '@devvit/web/server';

import { parseLegacyIds } from '../legacy';
import { tracker } from './ports';

// The original's two lists of watched post ids, one per kind of author.
const LEGACY_KEYS = ['postKind1', 'postKind2'];
// The original's job, which it scheduled from code to run every 5 minutes.
// This version's schedule in devvit.json has the same name, so the job would
// call this version's check.
const LEGACY_JOB = 'check-posts';

export async function takeOverFromOriginal(): Promise<void> {
  try {
    await cancelLegacyJobs();
  } catch (error) {
    // The watched posts are still taken over.
    console.error(`Listing the original app's jobs failed: ${String(error)}`);
  }
  await takeOverWatchedPosts();
}

/**
 * Cancels the jobs the original scheduled. Devvit's own upgrade step leaves
 * a job alone when it is recorded as scheduled from the app's code. Only
 * those jobs are listed here, so the schedule in devvit.json isn't touched.
 */
async function cancelLegacyJobs(): Promise<void> {
  const jobs = await scheduler.listJobs([ScheduledActionManager.USER]);
  for (const job of jobs) {
    if (job.name !== LEGACY_JOB) continue;
    try {
      await scheduler.cancelJob(job.id);
      console.log(`Cancelled the original app's job ${job.id}.`);
    } catch (error) {
      console.error(
        `Cancelling the original app's job ${job.id} failed: ${String(error)}`
      );
    }
  }
  // Every job of any kind, as a record of the schedule the upgrade left.
  const left = (await scheduler.listJobs()).map(
    (job) => `${job.name} (${'cron' in job ? job.cron : 'once'})`
  );
  console.log(
    `Scheduled jobs after the takeover: ${left.join(', ') || 'none'}.`
  );
}

/**
 * Carries over the posts the original was watching. Their ages aren't stored,
 * so each counts as new until its first lookup gives its real age, and the
 * check then drops any that are too old.
 */
async function takeOverWatchedPosts(): Promise<void> {
  for (const key of LEGACY_KEYS) {
    const raw = await redis.get(key);
    if (raw === undefined) {
      console.log(`No watched posts to take over: ${key} holds nothing.`);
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
