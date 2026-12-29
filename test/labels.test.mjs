import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS } from '../public/icons.js';
import { FORMATS, PAIRS, PATTERNS, contrast, fitWords, linkFor, pages, preview, qrSvg } from '../public/labels.js';
import { later, starter } from '../public/starter.js';

const label = (name = 'Drill Bits', more = {}) => ({ name, icon: 'drill-bit', block: '#1E3A6E', ground: '#FFC98F', pattern: 'words', ...more });
const many = (n) => Array.from({ length: n }, (_, i) => label(`Label ${i}`));
const cards = (html) => html.split('border-radius: 16px; overflow: hidden; background: #FFC98F').length - 1;

test('every color pair can be read', () => {
  for (const [block, ground] of PAIRS) assert.ok(contrast(block, ground) >= 4.5, `${block} on ${ground}`);
});

test('the starter sets use icons, patterns and colors that exist', () => {
  const sets = starter();
  assert.ok(sets.length >= 8);
  const names = sets.flatMap((set) => set.labels.map((l) => l.name)).filter(Boolean);
  for (const want of ['Pliers', 'Screws', 'Bolts', 'Hammers', 'Nails', 'Picture Hanging', 'Drill Bits', 'Plumbing']) assert.ok(names.includes(want), want);
  for (const set of sets) {
    assert.equal(new Set(set.labels.map((l) => l.name).filter(Boolean)).size, set.labels.filter((l) => l.name).length, `${set.name} repeats a name`);
    for (const l of set.labels) {
      assert.ok(ICONS[l.icon], `${l.name}: no icon ${l.icon}`);
      assert.ok(PATTERNS[l.pattern], `${l.name}: no pattern ${l.pattern}`);
      assert.ok(contrast(l.block, l.ground) >= 4.5, l.name);
    }
  }
  for (const want of ['Grab Bag', 'Travel Sack', 'Random', 'Lost & Found']) assert.ok(names.includes(want), want);
  assert.equal(sets.at(-1).labels.every((l) => l.name === ''), true, 'the last set is the write-in one');
});

test('a name goes on two lines only when that prints larger', () => {
  assert.deepEqual(fitWords('Tools', 160, 160, 29).lines, ['Tools']);
  assert.deepEqual(fitWords('Picture Hanging', 152, 160, 29).lines, ['Picture', 'Hanging']);
  assert.deepEqual(fitWords('Pens & Markers', 152, 160, 29).lines, ['Pens &', 'Markers']);
  const long = fitWords('Screwdrivers', 152, 160, 29);
  assert.deepEqual(long.lines, ['Screwdrivers']);
  assert.ok(long.size < 29 && long.size > 12, `shrunk to fit, got ${long.size}`);
  assert.deepEqual(fitWords('   ', 100, 100, 29).lines, []);
});

test('sheets hold as many labels as the cut size allows', () => {
  assert.equal(pages(many(10), 'wide').length, 1);
  assert.equal(pages(many(11), 'wide').length, 2);
  assert.equal(cards(pages(many(11), 'wide')[1]), 1);
  assert.equal(pages(many(40), 'key').length, 1);
  assert.equal(pages(many(41), 'key').length, 2);
  assert.equal(pages(many(20), 'fold').length, 1);
  assert.equal(pages(many(3), 'full').length, 3);
  assert.equal(pages(many(4), 'quarter').length, 1);
  assert.equal(pages(many(5), 'quarter').length, 2);
  assert.equal(pages(many(2), 'half').length, 1);
  assert.equal(pages(many(3), 'half').length, 2);
  assert.equal(pages([], 'wide').length, 0);
});

test('copies repeat each label', () => {
  assert.equal(pages(many(3), 'wide', { copies: 4 }).length, 2);
  assert.equal(pages(many(1), 'full', { copies: 2 }).length, 2);
  assert.equal(pages(many(1), 'key', { copies: 'x' }).length, 1);
});

test('sizes on the page are true: a badge is 3.25 by 2 in with its cut margin', () => {
  const page = pages(many(1), 'wide')[0];
  assert.match(page, /width: 816px; height: 1056px/);
  assert.match(page, /left: 104px; top: 62px; width: 296px; height: 176px/); // 312 x 192 cell less 8 on each side
  assert.match(page, /width: 96px; height: 7px/); // the 1 in mark
  assert.match(page, /Print at 100%/);
  const tall = preview(label(), 'tall');
  assert.deepEqual([tall.w, tall.h], [176, 296]);
  assert.match(pages(many(1), 'tall')[0], /rotate\(-90deg\)/);
});

test('two half pages or four quarter pages fill 7.5 by 10 in', () => {
  assert.match(pages(many(2), 'half')[0], /left: 60px; top: 546px; width: 696px; height: 456px/);
  assert.match(pages(many(4), 'quarter')[0], /left: 420px; top: 546px; width: 336px; height: 456px/);
  assert.match(pages(many(1), 'half')[0], /<line x1="48" y1="54" x2="48" y2="534"\/>/);
  assert.doesNotMatch(pages(many(1), 'half', { qr: true })[0], /QR code/);
  assert.deepEqual([preview(label(), 'half').w, preview(label(), 'quarter').h], [696, 456]);
});

test('a QR box only where asked, and only on badges', () => {
  assert.doesNotMatch(pages(many(1), 'wide')[0], /QR code/);
  assert.match(pages(many(1), 'wide', { qr: true })[0], /QR code/);
  assert.match(pages(many(1), 'wide', { qr: true })[0], /QR box fits/);
  assert.doesNotMatch(pages(many(1), 'key', { qr: true })[0], /QR code/);
  assert.match(pages(many(1), 'fold')[0], /QR code/);
});

test('a label with no name is one to write on', () => {
  for (const format of Object.keys(FORMATS)) {
    const html = preview(label('', { pattern: 'words' }), format).html;
    assert.match(html, /background: #ffffff/, format);
    assert.doesNotMatch(html, /<text/, format);
  }
});

test('what is typed cannot break out of the label', () => {
  for (const pattern of Object.keys(PATTERNS)) {
    const html = preview(label('<img src=x onerror=alert(1)> & "more"', { pattern }), 'wide').html;
    assert.doesNotMatch(html, /<img/);
  }
  assert.match(preview(label('A & B'), 'wide').html, /A &amp; B/);
  assert.ok(preview(label('X', { icon: 'no-such-icon', pattern: 'no-such' }), 'wide').html.includes(ICONS.tag.d));
});

test('every pattern draws on every kind of label', () => {
  for (const pattern of Object.keys(PATTERNS)) {
    for (const format of Object.keys(FORMATS)) {
      const html = preview(label('Hooks', { pattern }), format).html;
      assert.equal(html.includes('<pattern') || html.includes('<text'), pattern !== 'none', `${pattern} on ${format}`);
      assert.doesNotMatch(html, /undefined|NaN/, `${pattern} on ${format}`);
    }
  }
});

test('a collection from before a later starter set gets it once', () => {
  const owed = later([], ['Hand tools', 'Mine']);
  assert.deepEqual(owed.facts, ['added-odds-and-ends']);
  assert.deepEqual(owed.sets.map((set) => set.name), ['Odds and ends']);
  assert.ok(owed.sets[0].labels.length >= 10);
  // Already has a set by that name: nothing is added, and it is not asked again.
  assert.deepEqual(later([], ['Odds and ends']).sets, []);
  assert.deepEqual(later([], ['Odds and ends']).facts, ['added-odds-and-ends']);
  // Already handed out (and maybe deleted since): left alone.
  assert.deepEqual(later(['started', 'added-odds-and-ends'], []), { facts: [], sets: [] });
});

test('an address for a QR code comes from the label, or else from the template', () => {
  const l = { id: 'abc-1', name: 'Pens & Markers', link: '' };
  assert.equal(linkFor(l, 'Around the house', 'https://example.com/{set}/{name}?id={id}'), 'https://example.com/Around%20the%20house/Pens%20%26%20Markers?id=abc-1');
  assert.equal(linkFor({ ...l, link: ' https://example.com/mine ' }, 'S', 'https://example.com/{name}'), 'https://example.com/mine');
  assert.equal(linkFor({ ...l, link: 'https://example.com/{id}' }, 'S', ''), 'https://example.com/abc-1', 'a label\'s own address can use them too');
  assert.equal(linkFor(l, 'S', ''), '');
  // The page passes a set's own address in place of the one for every set.
  assert.equal(linkFor(l, 'Shelf', 'https://example.com/shelf/{name}'), 'https://example.com/shelf/Pens%20%26%20Markers');
  assert.equal(linkFor(l, 'S', 'https://example.com/{other}'), 'https://example.com/{other}');
});

test('a QR code is drawn as squares, and not at all when the text is too long', () => {
  const svg = qrSvg('https://example.com/find?q=Drill%20Bits', 90);
  assert.match(svg, /^<svg[^>]* width="90" height="90"/);
  // 21 squares a side at the smallest, with finder squares in three corners: far more than 100 dark ones.
  assert.ok(svg.split('h1v1h-1z').length > 100);
  assert.match(svg, /viewBox="-2 -2 (\d+) \1"/);
  assert.equal(qrSvg('x'.repeat(5000), 90), '');
  assert.notEqual(qrSvg('Zürich 🧰', 90), '');
});

test('codes print only for labels with an address, on the kinds that take one', () => {
  const linked = { ...label('Hooks'), url: 'https://example.com/hooks' };
  const code = (html) => html.includes('h1v1h-1z');
  for (const format of ['wide', 'tall', 'fold', 'quarter', 'half', 'full']) {
    assert.ok(code(pages([linked], format, { qr: 'code' })[0]), format);
    assert.ok(!code(pages([label('Hooks')], format, { qr: 'code' })[0]), `${format}, no address`);
    assert.ok(!code(pages([linked], format, { qr: 'box' })[0]), `${format}, box`);
    assert.ok(!code(pages([linked], format)[0]), `${format}, nothing asked`);
    assert.ok(code(pages([{ ...linked, name: '' }], format, { qr: 'code' })[0]), `${format}, write-in`);
  }
  assert.ok(!code(pages([linked], 'key', { qr: 'code' })[0]), 'a plain key tag has no room');
  // A badge with no address prints as if no code was asked for: no empty box.
  assert.doesNotMatch(pages([label('Hooks')], 'wide', { qr: 'code' })[0], /QR code/);
  assert.doesNotMatch(pages([label('Hooks')], 'half', { qr: 'box' })[0], /QR code/);
});

test('print steps have their own addresses, and only a sideways swipe turns them', async () => {
  const { STEPS, stepOf, stepHash, swipe } = await import('../public/steps.js');
  assert.deepEqual(STEPS.map((_, i) => stepHash(i)), ['#/print', '#/print/layout', '#/print/go']);
  assert.deepEqual(['#/print', '#/print/layout', '#/print/go', '#/print/some-set-id', '#/', '#/set/layout'].map(stepOf), [0, 1, 2, 0, 0, 0]);
  assert.equal(swipe(-120, 10), 1);
  assert.equal(swipe(120, -30), -1);
  assert.equal(swipe(-40, 0), 0);
  assert.equal(swipe(-100, 80), 0);
  assert.equal(swipe(5, 300), 0);
});
