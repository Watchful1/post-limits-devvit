// An in-memory stand-in for Devvit's Redis sorted sets, for tests.

import type { SortedSetPort } from '../tracker';

export class FakeSortedSets implements SortedSetPort {
  private readonly sets = new Map<string, Map<string, number>>();

  private set(key: string): Map<string, number> {
    let set = this.sets.get(key);
    if (!set) this.sets.set(key, (set = new Map()));
    return set;
  }

  /** Members in Redis order: by score, then by member. */
  private sorted(key: string): { member: string; score: number }[] {
    return [...this.set(key)]
      .map(([member, score]) => ({ member, score }))
      .sort(
        (a, b) =>
          a.score - b.score ||
          (a.member < b.member ? -1 : a.member > b.member ? 1 : 0)
      );
  }

  async zAdd(
    key: string,
    ...members: { member: string; score: number }[]
  ): Promise<void> {
    for (const { member, score } of members) this.set(key).set(member, score);
  }

  async zRange(
    key: string,
    start: number,
    stop: number,
    options?: { by: 'score' | 'lex' | 'rank' }
  ): Promise<{ member: string; score: number }[]> {
    const all = this.sorted(key);
    if (options?.by === 'score') {
      // Devvit returns at most 1,000 members from a read by score.
      return all
        .filter((entry) => entry.score >= start && entry.score <= stop)
        .slice(0, 1000);
    }
    return all.slice(start, stop < 0 ? all.length + stop + 1 : stop + 1);
  }

  async zRem(key: string, members: string[]): Promise<void> {
    for (const member of members) this.set(key).delete(member);
  }

  members(key: string): string[] {
    return this.sorted(key).map((entry) => entry.member);
  }
}
