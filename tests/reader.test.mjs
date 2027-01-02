import test from 'node:test';
import assert from 'node:assert/strict';
import { indexTitle, readerView } from '../js/ui.js';
import { swipeDirection, curlGeometry } from '../js/swipe.js';
import { renderHighlightList } from '../js/highlights.js';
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
test('crossing 70 percent commits slow swipes and keeps the direction locked on release', () => {
  assert.equal(swipeDirection({ dx: -281, dy: 5, width: 400, elapsed: 2200 }), 'next');
  assert.equal(swipeDirection({ dx: 280, dy: 5, width: 400, elapsed: 2200 }), 'prev');
  assert.equal(swipeDirection({ dx: -279, dy: 5, width: 400, elapsed: 2200 }), null);
  assert.equal(swipeDirection({ dx: -20, dy: 60, width: 400, elapsed: 4000, lockedDirection: 'next' }), 'next');
  assert.equal(swipeDirection({ dx: -281, dy: 5, width: 400, elapsed: 2200, selected: true }), null);
  assert.equal(swipeDirection({ dx: -281, dy: 5, width: 400, elapsed: 2200, fingers: 2 }), null);
});
test('curl follows a continuous curved surface, mirrors in reverse and fully clears the next page', () => {
  for (const x of [10, 90, 180, 270, 350]) {
    const flat = curlGeometry(x, 360, 0); assert.equal(flat.x, x); assert.equal(flat.z, 0);
    const next = curlGeometry(x, 360, 0.4), prev = curlGeometry(360 - x, 360, 0.4, 'prev');
    assert.ok(Math.abs(prev.x - (360 - next.x)) < 0.001);
    assert.ok(Math.abs(prev.angle + next.angle) < 0.001);
    assert.ok(curlGeometry(x, 360, 1).x < 0);
  }
  const middle = curlGeometry(160, 360, 0.4);
  assert.ok(middle.z > 0 && Math.abs(middle.angle) > 0 && Math.abs(middle.angle) < 180);
});
test('highlight cards keep notes distinct, filter saved text and escape imported text', () => {
  const records = [
    {id:'one',route:'#/b/test/0',bookTitle:'વચનામૃત',title:'પ્રકરણ',quote:'પસંદ કરેલું લખાણ',note:'વ્યક્તિગત નોંધ',color:'green',updatedAt:100},
    {id:'two',route:'#/b/test/1',bookTitle:'પુસ્તક',title:'બીજું પ્રકરણ',quote:'<script>alert(1)</script>',note:'',color:'pink',updatedAt:200},
  ];
  const all = renderHighlightList(records);
  assert.match(all,/highlight-card__note/); assert.match(all,/highlight-card--green/);
  assert.doesNotMatch(all,/<script>/); assert.match(all,/&lt;script&gt;/);
  assert.doesNotMatch(renderHighlightList(records,{filter:'notes'}),/data-note-open="two"/);
  assert.match(renderHighlightList(records,{query:'વ્યક્તિગત'}),/data-note-open="one"/);
  assert.doesNotMatch(renderHighlightList(records,{query:'વ્યક્તિગત'}),/data-note-open="two"/);
  assert.match(renderHighlightList(records,{query:'કશુંનથી'}),/કોઈ પરિણામ નથી/);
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
