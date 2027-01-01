import test from 'node:test';
import assert from 'node:assert/strict';
import { indexTitle, readerView } from '../js/ui.js';
import { swipeDirection, pageTurnTransform } from '../js/swipe.js';
import { CONFIG } from '../js/config.js';
import { mergeAnnotations, locateAnnotation } from '../js/annotation-data.js';

test('index strips only a leading printed number, including Gujarati and mixed digits', () => {
  for (const input of ['1. પ્રકરણનું નામ', '૧. પ્રકરણનું નામ', '1૦ - પ્રકરણનું નામ', '12) પ્રકરણનું નામ', '૧૨ પ્રકરણનું નામ']) assert.equal(indexTitle(input), 'પ્રકરણનું નામ');
  assert.equal(indexTitle('ગઢડા પ્રથમ પ્રકરણ'), 'ગઢડા પ્રથમ પ્રકરણ');
  assert.equal(indexTitle('નામ ૧૨'), 'નામ ૧૨');
});
test('horizontal swipes navigate; scroll, long-press, selection and pinch do not', () => {
  const swipe = { dx: -120, dy: 20, elapsed: 210 };
  assert.equal(swipeDirection(swipe), 'next');
  assert.equal(swipeDirection({ ...swipe, dx: 120 }), 'prev');
  for (const change of [{ dy: 100 }, { dx: 60 }, { elapsed: 900 }, { elapsed: 10 }, { selected: true }, { fingers: 2 }]) assert.equal(swipeDirection({ ...swipe, ...change }), null);
});
test('book page turns fold in opposite directions and clamp gesture progress', () => {
  assert.equal(pageTurnTransform('next', 1), 'rotateY(-155deg)');
  assert.equal(pageTurnTransform('prev', 1), 'rotateY(155deg)');
  assert.equal(pageTurnTransform('next', -1), 'rotateY(0deg)');
  assert.equal(pageTurnTransform('next', 5), pageTurnTransform('next', 1));
});
test('reader defaults are 20px and final verse paragraphs render without boxes', () => {
  assert.equal(CONFIG.font.mobileDefault, 20); assert.equal(CONFIG.font.desktopDefault, 20);
  const sample = { key: 'sample', title: 'પુસ્તક', chapters: [{ title: 'પ્રકરણ', content: 'પ્રથમ ફકરો\nઇતિ વચનામૃતમ્ ।। ૧ ।।', hasSubChapters: false }] };
  const html = readerView({ book: sample, chapterIndex: 0, subIndex: null, prefs: { fontSize: 20, lineHeight: 1.5 } }).html;
  assert.match(html, /font-size:20px/);
  assert.match(html, /<p>ઇતિ વચનામૃતમ્ ।। ૧ ।।<\/p>/);
  assert.doesNotMatch(html, /class="shloka"/);
});
const book = { key: 'sample', title: 'પુસ્તક', chapters: [
  { title: 'અ', hasSubChapters: true, subChapters: [{ title: 'એક', content: 'લખાણ' }, { title: 'બે', content: 'લખાણ' }] },
  { title: 'બ', content: 'લખાણ', hasSubChapters: false },
  { title: 'ક', hasSubChapters: true, subChapters: [{ title: 'ત્રણ', content: 'લખાણ' }] },
] };
test('swipe destinations follow the same flattened chapter/subchapter sequence as the pager', () => {
  const render = (c, s) => readerView({ book, chapterIndex: c, subIndex: s, prefs: { fontSize: 26, lineHeight: 1.5 } }).html;
  assert.match(render(0, 0), /data-prev="" data-next="#\/b\/sample\/0\/1"/);
  assert.match(render(0, 1), /data-prev="#\/b\/sample\/0\/0" data-next="#\/b\/sample\/1"/);
  assert.match(render(1, null), /data-prev="#\/b\/sample\/0\/1" data-next="#\/b\/sample\/2\/0"/);
  assert.match(render(2, 0), /data-prev="#\/b\/sample\/1" data-next=""/);
});
const sample = { id: 'note-1', updatedAt: 10, key: 'book', route: '#/b/book/0', start: 2, end: 5, quote: 'abc', prefix: 'xx', suffix: 'yy', color: 'yellow' };
test('merge retains newer edits and deletion tombstones across devices', () => {
  const removed = { id: 'note-1', updatedAt: 20, deleted: true };
  assert.deepEqual(mergeAnnotations([sample], [removed], [sample]), [removed]);
  assert.equal(mergeAnnotations([sample], [{ ...sample, updatedAt: 30, note: 'new' }])[0].note, 'new');
  assert.deepEqual(mergeAnnotations([{ ...sample, route: 'https://bad.example' }]), []);
});
test('anchors relocate after edits but never guess between ambiguous repeated quotes', () => {
  assert.deepEqual(locateAnnotation('xxabcyy', sample), { start: 2, end: 5 });
  assert.deepEqual(locateAnnotation('added xxabcyy', sample), { start: 8, end: 11 });
  assert.deepEqual(locateAnnotation('zzabczz xxabcyy', sample), { start: 10, end: 13 });
  assert.equal(locateAnnotation('zzabczz zzabczz', { ...sample, start: 50, end: 53, prefix: '', suffix: '' }), null);
  assert.equal(locateAnnotation('changed content', sample), null);
});
