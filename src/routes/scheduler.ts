import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';

import { checkPosts, describe } from '../server/check';
import { devvitPorts } from '../server/devvit/ports';

export const scheduler = new Hono();

// Every minute: remove posts that have reached a karma or comment limit.
scheduler.post('/check-posts', async (c) => {
  try {
    const result = await checkPosts(devvitPorts());
    // A run that changed nothing isn't worth a log line every minute.
    if (result.outcome === 'busy')
      console.log('Skipped a check: the one before it is still running.');
    else if (result.removed > 0 || result.failed > 0 || result.deferred > 0)
      console.log(describe(result));
  } catch (error) {
    console.error(`Checking posts failed: ${String(error)}`);
  }
  return c.json<TaskResponse>({}, 200);
});
