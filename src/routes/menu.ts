import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';

import { checkPosts, describe } from '../server/check';
import { devvitPorts } from '../server/devvit/ports';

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
