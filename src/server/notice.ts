// The comment left on a removed post, which keeps the post's text readable.

/**
 * The longest comment the app posts. Reddit's limit is 10,000 characters, and
 * the margin covers characters Reddit may count as more than one. A text post
 * can be four times this.
 */
export const MAX_COMMENT_LENGTH = 9_500;

const WITH_TEXT =
  'This post has reached one of our comment/karma limits. The text of the post has been preserved below.';
const WITHOUT_TEXT =
  'This post has reached one of our comment/karma limits and has been removed.';

/**
 * The comments to leave, in order: the first goes on the post, each later one
 * replies to the one before. A post with no text gets a single short comment.
 */
export function buildNotice(
  body: string | undefined,
  maxLength = MAX_COMMENT_LENGTH
): string[] {
  const text = body?.trim() ?? '';
  if (text === '') return [WITHOUT_TEXT];

  const chunks: string[] = [];
  let rest = `${WITH_TEXT}\n\n___\n\n${text}`;
  while (rest.length > maxLength) {
    const cut = breakPoint(rest, maxLength);
    chunks.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest !== '') chunks.push(rest);
  return chunks;
}

/** Where to split: after the last paragraph, line or word that fits, else mid-word. */
function breakPoint(text: string, maxLength: number): number {
  for (const separator of ['\n\n', '\n', ' ']) {
    const at = text.lastIndexOf(separator, maxLength);
    // A break in the first half would leave a needlessly short comment.
    if (at > maxLength / 2) return at;
  }
  // Never between the two halves of a character such as an emoji.
  const code = text.charCodeAt(maxLength - 1);
  return code >= 0xd800 && code <= 0xdbff ? maxLength - 1 : maxLength;
}
