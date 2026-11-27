// The posts the app is watching: every post submitted while it was installed
// that is young enough to still collect votes and comments, with when each
// was last checked.

export interface SortedSetPort {
  zAdd(
    key: string,
    ...members: { member: string; score: number }[]
  ): Promise<unknown>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options?: { by: 'score' | 'lex' | 'rank' }
  ): Promise<{ member: string; score: number }[]>;
  zRem(key: string, members: string[]): Promise<unknown>;
}

// Post id -> when the post was submitted, in milliseconds.
const CREATED = 'posts:created';
// Post id -> when the app last looked at the post; 0 for never.
const CHECKED = 'posts:checked';

// Devvit returns at most this many members from one range read.
const PAGE = 1000;

export class Tracker {
  constructor(private readonly redis: SortedSetPort) {}

  /** Starts watching a post that hasn't been checked yet. */
  async add(id: string, createdAtMs: number): Promise<void> {
    await this.redis.zAdd(CREATED, { member: id, score: createdAtMs });
    await this.redis.zAdd(CHECKED, { member: id, score: 0 });
  }

  /** Starts watching several posts at once, none of them checked yet. */
  async addAll(ids: string[], createdAtMs: number): Promise<void> {
    if (ids.length === 0) return;
    await this.redis.zAdd(
      CREATED,
      ...ids.map((id) => ({ member: id, score: createdAtMs }))
    );
    await this.touch(ids, 0);
  }

  /** Records posts that were just checked, with when each was really submitted. */
  async checked(
    posts: { id: string; createdAtMs: number }[],
    at: number
  ): Promise<void> {
    if (posts.length === 0) return;
    await this.redis.zAdd(
      CREATED,
      ...posts.map((post) => ({ member: post.id, score: post.createdAtMs }))
    );
    await this.redis.zAdd(
      CHECKED,
      ...posts.map((post) => ({ member: post.id, score: at }))
    );
  }

  /** Records a check of posts that are already watched. */
  async touch(ids: string[], at: number): Promise<void> {
    if (ids.length === 0) return;
    await this.redis.zAdd(
      CHECKED,
      ...ids.map((id) => ({ member: id, score: at }))
    );
  }

  async untrack(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    // The checked entry goes first: a post left only in the created set is
    // still found, and dropped, when it ages out.
    await this.redis.zRem(CHECKED, ids);
    await this.redis.zRem(CREATED, ids);
  }

  /** Stops watching posts submitted before `cutoffMs`. */
  async expire(cutoffMs: number): Promise<void> {
    const pageSize = PAGE;
    let old: { member: string }[];
    do {
      old = await this.redis.zRange(CREATED, 0, cutoffMs, { by: 'score' });
      await this.untrack(old.map((entry) => entry.member));
    } while (old.length >= pageSize);
  }

  /** Watched posts, the longest unchecked first: all of them, or the first `limit`. */
  async queue(limit = Infinity): Promise<string[]> {
    const ids: string[] = [];
    while (ids.length < limit) {
      const wanted = Math.min(PAGE, limit - ids.length);
      const entries = await this.redis.zRange(
        CHECKED,
        ids.length,
        ids.length + wanted - 1,
        { by: 'rank' }
      );
      ids.push(...entries.map((entry) => entry.member));
      if (entries.length < wanted) break;
    }
    return ids;
  }
}
