import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildNotice, MAX_COMMENT_LENGTH } from './notice';

test('a post with no text gets one short comment', () => {
  for (const body of [undefined, '', '  \n ']) {
    const notice = buildNotice(body);
    assert.equal(notice.length, 1);
    assert.doesNotMatch(notice[0]!, /preserved/);
  }
});

test("a post's text is kept under the explanation", () => {
  const notice = buildNotice('My story.\n\nThe end.');
  assert.equal(notice.length, 1);
  assert.match(
    notice[0]!,
    /preserved below\.\n\n___\n\nMy story\.\n\nThe end\.$/
  );
});

test('a long text is split into comments that each fit, losing nothing but whitespace', () => {
  const paragraph = 'word '.repeat(300).trim();
  const body = Array.from({ length: 25 }, () => paragraph).join('\n\n');
  assert.ok(body.length > 3 * MAX_COMMENT_LENGTH);

  const notice = buildNotice(body);
  assert.ok(notice.length >= 4);
  for (const chunk of notice) assert.ok(chunk.length <= MAX_COMMENT_LENGTH);
  const squash = (text: string) => text.replace(/\s+/g, '');
  assert.ok(squash(notice.join('')).endsWith(squash(body)));
});

test('text with nowhere to break is split mid-word', () => {
  const notice = buildNotice('z'.repeat(250), 100);
  for (const chunk of notice) assert.ok(chunk.length <= 100);
  assert.equal(notice.join('').match(/z/g)!.length, 250);
});

test('a split never lands inside an emoji', () => {
  // Each emoji is two UTF-16 units, so an odd limit would cut one in half.
  const notice = buildNotice('😀'.repeat(200), 101);
  for (const chunk of notice) {
    assert.ok(chunk.length <= 101);
    // No half of an emoji is left on its own.
    assert.doesNotMatch(chunk.replace(/😀/gu, ''), /[\uD800-\uDFFF]/);
  }
  assert.equal(notice.join('').match(/😀/gu)!.length, 200);
});
