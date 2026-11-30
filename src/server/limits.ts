// The limits moderators configure, and the decision of whether a post has reached one.

/** Setting names. They match the original Post Limits Bot, so its installs keep their values. */
export const SETTINGS = {
  generalKarma: 'gKarmaLimit',
  generalComments: 'gCommLimit',
  throwawayPrefix: 'startsW',
  throwawayKarma: 'sKarmaLimit',
  throwawayComments: 'sCommLimit',
  skipStickied: 'skipStickied',
} as const;

/** A missing limit means that measure is not limited. */
export interface Limits {
  karma?: number;
  comments?: number;
}

export interface Config {
  general: Limits;
  throwaway: Limits;
  /** Lowercase. Empty means no account counts as a throwaway. */
  throwawayPrefix: string;
  /** Leave stickied posts, such as megathreads, alone whatever their numbers. */
  skipStickied: boolean;
}

export type Reason = 'karma' | 'comments';

/**
 * The lowest limit the app acts on. A new post already has 1 karma, so a
 * limit of 1 would remove every post.
 */
export const MIN_LIMIT = 2;

/** A limit setting as a number, or undefined when unset, not a number or below the lowest limit. */
function asLimit(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= MIN_LIMIT ? value : undefined;
}

/** Why a value can't be saved as a limit, or undefined when it can. Empty and 0 mean no limit. */
export function limitError(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = Number(raw);
  if (value === 0 || (Number.isFinite(value) && value >= MIN_LIMIT))
    return undefined;
  return `Enter ${MIN_LIMIT} or more, or leave empty for no limit.`;
}

function limits(karma: unknown, comments: unknown): Limits {
  const result: Limits = {};
  const karmaLimit = asLimit(karma);
  const commentLimit = asLimit(comments);
  if (karmaLimit !== undefined) result.karma = karmaLimit;
  if (commentLimit !== undefined) result.comments = commentLimit;
  return result;
}

export function readConfig(raw: Record<string, unknown>): Config {
  const prefix = raw[SETTINGS.throwawayPrefix];
  return {
    general: limits(raw[SETTINGS.generalKarma], raw[SETTINGS.generalComments]),
    throwaway: limits(
      raw[SETTINGS.throwawayKarma],
      raw[SETTINGS.throwawayComments]
    ),
    throwawayPrefix:
      typeof prefix === 'string' ? prefix.trim().toLowerCase() : '',
    skipStickied: raw[SETTINGS.skipStickied] === true,
  };
}

/** True when no limit is set at all, so there is nothing to check. */
export function isUnlimited(config: Config): boolean {
  return [config.general, config.throwaway].every(
    (set) => set.karma === undefined && set.comments === undefined
  );
}

/** The limits that apply to an author: the throwaway set replaces the general set, it doesn't add to it. */
export function limitsFor(authorName: string, config: Config): Limits {
  const isThrowaway =
    config.throwawayPrefix !== '' &&
    authorName.toLowerCase().startsWith(config.throwawayPrefix);
  return isThrowaway ? config.throwaway : config.general;
}

/** Which limit a post has reached, if any. */
export function reachedLimit(
  post: { score: number; comments: number },
  set: Limits
): Reason | undefined {
  if (set.karma !== undefined && post.score >= set.karma) return 'karma';
  if (set.comments !== undefined && post.comments >= set.comments)
    return 'comments';
  return undefined;
}
