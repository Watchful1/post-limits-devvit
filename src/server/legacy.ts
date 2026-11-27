// Reading what the original Post Limits Bot (Devvit 0.10) stored.

/**
 * The post ids in one of the original's lists of watched posts, as full ids
 * with the t3_ prefix. The original stored each list as a JSON array of ids.
 * Anything that isn't one yields no ids.
 */
export function parseLegacyIds(raw: string | undefined): string[] {
  if (raw === undefined) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const id = entry.startsWith('t3_') ? entry : `t3_${entry}`;
    if (/^t3_[a-z0-9]+$/.test(id)) ids.add(id);
  }
  return [...ids];
}
