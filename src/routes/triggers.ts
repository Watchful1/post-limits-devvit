import { Hono } from 'hono';
import type { OnPostSubmitRequest, TriggerResponse } from '@devvit/web/shared';

import { takeOverFromOriginal } from '../server/devvit/legacy';
import { tracker } from '../server/devvit/ports';

export const triggers = new Hono();

// Trigger handlers never report failure to the platform: a failure is logged and dropped.
const ok: TriggerResponse = {};

/** Trigger timestamps arrive in seconds or milliseconds; both become milliseconds. */
function toMs(timestamp: number): number {
  return timestamp > 1e12 ? timestamp : timestamp * 1000;
}

// Watches the post from the moment it is submitted. This is the only way a
// post comes to be watched, so posts from before the install are never touched.
triggers.post('/on-post-submit', async (c) => {
  const { post } = await c.req.json<OnPostSubmitRequest>();
  try {
    if (post) {
      // Lookups return ids with the t3_ prefix; make sure this one matches.
      const id = post.id.startsWith('t3_') ? post.id : `t3_${post.id}`;
      await tracker().add(id, toMs(post.createdAt));
    }
  } catch (error) {
    console.error(`Tracking ${post?.id} failed: ${String(error)}`);
  }
  return c.json(ok, 200);
});

triggers.post('/on-app-upgrade', async (c) => {
  try {
    await takeOverFromOriginal();
  } catch (error) {
    console.error(`Taking over from the original app failed: ${String(error)}`);
  }
  return c.json(ok, 200);
});
