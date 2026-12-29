import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS } from '../public/icons.js';
import { FORMATS, PAIRS, PATTERNS, contrast, fitWords, pages, preview } from '../public/labels.js';
import { starter } from '../public/starter.js';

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
