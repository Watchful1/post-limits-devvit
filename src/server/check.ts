// The check, run every minute: look up the watched posts, find those that have
// reached a limit, keep their text in a comment, and remove them. All I/O goes
// through injected ports.

import { isUnlimited, limitsFor, reachedLimit, type Config } from './limits';
import { buildNotice } from './notice';
import type { Tracker } from './tracker';

export interface PostView {
  id: string;
  authorName: string;
  createdAtMs: number;
  score: number;
  comments: number;
  body: string | undefined;
  /** Taken down by a moderator, AutoModerator or Reddit. A moderator can put it back up. */
  removed: boolean;
  /** Deleted by its author, for good. */
  deleted: boolean;
  stickied: boolean;
}

/** Whether a post is removed or deleted, from what Reddit reports about it. */
export function removalState(
  isRemoved: boolean,
  spam: boolean,
  removedByCategory: string | undefined
): Pick<PostView, 'removed' | 'deleted'> {
  const deleted = removedByCategory === 'deleted';
  return {
    deleted,
    removed: !deleted && (isRemoved || spam || Boolean(removedByCategory)),
  };
}

export interface KeyValuePort {
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    options?: { nx?: boolean; expiration?: Date }
  ): Promise<unknown>;
  del(...keys: string[]): Promise<unknown>;
}

export interface Ports {
  config(): Promise<Config>;
  /** Looks posts up by id in one request. Posts Reddit doesn't return are left out. */
  getPosts(postIds: string[]): Promise<PostView[]>;
  /**
   * Comments on a post or replies to a comment, returning the new comment's
   * id. With `sticky`, also distinguishes the comment as a moderator's and
   * stickies it; failing at that is logged, not thrown, since the comment exists.
   */
  comment(parentId: string, text: string, sticky: boolean): Promise<string>;
  remove(postId: string): Promise<void>;
  store: KeyValuePort;
  tracker: Tracker;
  now(): number;
  /** A value no other run will produce, to prove ownership of the lock. */
  token(): string;
}

export interface CheckResult {
  outcome: 'done' | 'no-limits' | 'busy';
  /** How many watched posts were looked up. */
  checked: number;
  removed: number;
  failed: number;
  /** Posts at a limit that were found too late in the run to remove; the next run takes them. */
  deferred: number;
  elapsedMs: number;
}

/** A post is watched for this long after it is submitted; older posts rarely change. */
export const WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

const LOCK_KEY = 'check:lock';
// Longer than the 30 second request limit, shorter than the one-minute schedule.
const LOCK_MS = 45 * 1000;
// No removal starts after this, which leaves room to finish one before the
// platform kills the request. Checking carries on, since a check is one read.
const REMOVAL_BUDGET_MS = 20 * 1000;
// No lookup starts after this.
const LOOKUP_BUDGET_MS = 26 * 1000;
const NOTICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// Watched posts are looked up by id, a batch per request, the longest
// unchecked first, until the lookup budget is spent or this many are done.
// A batch takes about half a second.
const LOOKUPS_PER_RUN = 3000;
const LOOKUP_BATCH = 100;

const noticeKey = (postId: string) => `notice:${postId}`;

export async function checkPosts(ports: Ports): Promise<CheckResult> {
  const result: CheckResult = {
    outcome: 'done',
    checked: 0,
    removed: 0,
    failed: 0,
    deferred: 0,
    elapsedMs: 0,
  };

  const startedAt = ports.now();
  const token = ports.token();
  await ports.store.set(LOCK_KEY, token, {
    nx: true,
    expiration: new Date(startedAt + LOCK_MS),
  });
  if ((await ports.store.get(LOCK_KEY)) !== token)
    return { ...result, outcome: 'busy' };

  try {
    // Before the run can end early, so the watch list can't grow without end.
    await ports.tracker.expire(startedAt - WINDOW_MS);

    const config = await ports.config();
    if (isUnlimited(config)) return { ...result, outcome: 'no-limits' };

    const cutoff = startedAt - WINDOW_MS;
    const elapsed = () => ports.now() - startedAt;
    // Posts with part of a notice on them. Their removal is finished even if
    // they have since dropped below the limit, so no notice is left half done.
    const unfinished = new Set(await ports.tracker.unfinished());

    /** Checks each post, removing those at a limit. */
    const check = async (posts: PostView[]): Promise<void> => {
      const gone: string[] = [];
      const kept: PostView[] = [];
      const due: PostView[] = [];
      for (const post of posts) {
        if (post.deleted || post.createdAtMs < cutoff) gone.push(post.id);
        // A removed post stays watched: a moderator may yet approve it.
        else if (post.removed || (post.stickied && config.skipStickied))
          kept.push(post);
        else if (
          reachedLimit(post, limitsFor(post.authorName, config)) ||
          unfinished.has(post.id)
        )
          due.push(post);
        else kept.push(post);
      }
      await ports.tracker.untrack(gone);
      await ports.tracker.checked(kept, ports.now());

      for (const post of due) {
        const notice = await readNotice(post.id, ports);
        if (notice.removed) {
          // Up again after this app removed it: a moderator approved it, or
          // the removal never took effect. Either way it is left alone.
          await ports.tracker.checked([post], ports.now());
          if (!notice.reported) {
            console.error(
              `${post.id} is up again after this app removed it. Leaving it alone. If no moderator approved it, check the app can remove posts.`
            );
            await writeNotice(post.id, { ...notice, reported: true }, ports);
          }
        } else if (elapsed() > REMOVAL_BUDGET_MS) {
          // Left as it was, not marked as checked, so it stays at the front
          // of the queue for the next run.
          result.deferred++;
        } else {
          // To the back of the queue before the attempt, so a removal that
          // hangs until the platform kills the run doesn't hold up the next run.
          await ports.tracker.checked([post], ports.now());
          try {
            await removeWithNotice(post, notice, ports);
            result.removed++;
            await ports.tracker.untrack([post.id]);
          } catch (error) {
            result.failed++;
            console.error(`Removing ${post.id} failed: ${String(error)}`);
          }
        }
      }
    };

    const waiting = await ports.tracker.queue(LOOKUPS_PER_RUN);
    for (let i = 0; i < waiting.length; i += LOOKUP_BATCH) {
      if (elapsed() > LOOKUP_BUDGET_MS) break;
      const ids = waiting.slice(i, i + LOOKUP_BATCH);
      result.checked += ids.length;
      let found: PostView[];
      try {
        found = await ports.getPosts(ids);
      } catch (error) {
        console.error(
          `Looking up ${ids.length} posts failed: ${String(error)}`
        );
        await ports.tracker.touch(ids, ports.now());
        break;
      }
      // A post Reddit didn't return goes to the back of the queue like any other.
      const returned = new Set(found.map((post) => post.id));
      await ports.tracker.touch(
        ids.filter((id) => !returned.has(id)),
        ports.now()
      );
      await check(found);
    }
  } finally {
    // Only this run's own lock: a run that overran may find another's here.
    if ((await ports.store.get(LOCK_KEY)) === token)
      await ports.store.del(LOCK_KEY);
    result.elapsedMs = ports.now() - startedAt;
  }
  return result;
}

/** How far the app has got with one post, so an interrupted removal resumes where it stopped. */
interface Notice {
  /** How many of the notice's comments are posted. */
  posted: number;
  /** The last comment posted, which the next one replies to. */
  last?: string;
  /** True once the post has been removed. */
  removed?: boolean;
  /** True once a post that came back after removal has been logged. */
  reported?: boolean;
}

async function readNotice(postId: string, ports: Ports): Promise<Notice> {
  const raw = await ports.store.get(noticeKey(postId));
  if (raw === undefined) return { posted: 0 };
  try {
    return JSON.parse(raw) as Notice;
  } catch {
    return { posted: 0 };
  }
}

async function writeNotice(
  postId: string,
  notice: Notice,
  ports: Ports
): Promise<void> {
  await ports.store.set(noticeKey(postId), JSON.stringify(notice), {
    expiration: new Date(ports.now() + NOTICE_TTL_MS),
  });
}

/**
 * Comments first, so the text is public before the post disappears. Progress
 * is saved after every comment, so a run that fails or is killed partway
 * neither repeats a comment nor removes the post with part of its text missing.
 */
async function removeWithNotice(
  post: PostView,
  notice: Notice,
  ports: Ports
): Promise<void> {
  const chunks = buildNotice(post.body);
  let progress = notice;
  while (progress.posted < chunks.length) {
    const isFirst = progress.posted === 0 || progress.last === undefined;
    const id = await ports.comment(
      isFirst ? post.id : progress.last!,
      chunks[progress.posted]!,
      isFirst
    );
    progress = { ...progress, posted: progress.posted + 1, last: id };
    await writeNotice(post.id, progress, ports);
    if (progress.posted === 1)
      await ports.tracker.begin(post.id, ports.now());
  }
  await ports.remove(post.id);
  await writeNotice(post.id, { ...progress, removed: true }, ports);
}

export function describe(result: CheckResult): string {
  if (result.outcome === 'no-limits')
    return 'No limits are set in the app settings, so nothing was checked.';
  if (result.outcome === 'busy')
    return 'A check is already running. Try again in a minute.';
  const seconds = (result.elapsedMs / 1000).toFixed(1);
  const parts = [
    `Checked ${result.checked} posts in ${seconds}s, removed ${result.removed}.`,
  ];
  if (result.failed > 0) parts.push(`${result.failed} could not be removed.`);
  if (result.deferred > 0)
    parts.push(`${result.deferred} left for the next check to remove.`);
  return parts.join(' ');
}
