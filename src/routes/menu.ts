import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';

import { checkPosts, describe } from '../server/check';
import { devvitPorts } from '../server/devvit/ports';
import { timeLookups } from '../server/devvit/probe';

export const menu = new Hono();

// Runs the check now, instead of at the next scheduled run.
menu.post('/check-posts', async (c) => {
  let showToast: string;
  try {
    showToast = describe(await checkPosts(devvitPorts()));
  } catch (error) {
    console.error(`Checking posts failed: ${String(error)}`);
    showToast = 'The check failed. See the app logs.';
  }
  return c.json<UiResponse>({ showToast }, 200);
});

// TEMPORARY, for testing only. Remove with src/server/devvit/probe.ts before launch.
menu.post('/time-lookups', async (c) => {
  let showToast: string;
  try {
    showToast = await timeLookups();
  } catch (error) {
    console.error(`Timing lookups failed: ${String(error)}`);
    showToast = 'The timing run failed. See the app logs.';
  }
  return c.json<UiResponse>({ showToast }, 200);
});
