// The check's ports, backed by Devvit: Reddit, Redis and the subreddit's settings.

import { randomUUID } from 'node:crypto';

import { reddit, redis, settings, type Post } from '@devvit/web/server';

import type { Ports, PostView } from '../check';
import { readConfig } from '../limits';
import { Tracker } from '../tracker';

function view(post: Post): PostView {
  return {
    id: post.id,
    authorName: post.authorName ?? '',
    createdAtMs: post.createdAt.getTime(),
    score: post.score,
    comments: post.numberOfComments,
    body: post.body,
    removed:
      post.isRemoved() ||
      post.spam ||
      post.removedByCategory !== undefined ||
      // A post its author deleted has nothing left to preserve.
      post.authorName === '[deleted]',
    stickied: post.stickied,
  };
}

export function tracker(): Tracker {
  return new Tracker(redis);
}

export function devvitPorts(): Ports {
  return {
    config: async () =>
      readConfig(await settings.getAll<Record<string, unknown>>()),
    getPosts: async (postIds) => {
      const subreddit = await reddit.getCurrentSubreddit();
      const things = await subreddit.getCommentsAndPostsByIds(postIds).all();
      return things
        .filter((thing): thing is Post => thing.id.startsWith('t3_'))
        .map(view);
    },
    comment: async (parentId, text, sticky) => {
      const comment = await reddit.submitComment({
        id: parentId as `t3_${string}` | `t1_${string}`,
        text,
        runAs: 'APP',
      });
      if (sticky) {
        try {
          await comment.distinguish(true);
        } catch (error) {
          console.error(`Stickying ${comment.id} failed: ${String(error)}`);
        }
      }
      return comment.id;
    },
    remove: (postId) => reddit.remove(postId as `t3_${string}`, false),
    store: redis,
    tracker: tracker(),
    now: Date.now,
    token: randomUUID,
  };
}
