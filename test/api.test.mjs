// End-to-end API test against a local `wrangler dev` (local storage, no Cloudflare account needed).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { starter } from '../public/starter.js';

const PORT = 8823;
const BASE = `http://127.0.0.1:${PORT}`;
const state = mkdtempSync(join(tmpdir(), 'tag-team-'));
let dev;

before(async () => {
  dev = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', state], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${BASE}/api/all`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('wrangler dev did not start');
});

after(() => {
  try { process.kill(-dev.pid); } catch {}
  rmSync(state, { recursive: true, force: true });
});

const call = async (path, opts) => {
  const res = await fetch(BASE + path, opts);
  return { status: res.status, ...(await res.json()) };
};
const send = (method, path, json) => call(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) });
const remove = (path) => call(path, { method: 'DELETE' });
const all = async () => (await call('/api/all')).sets;
const label = (name, more = {}) => ({ name, icon: 'hammer', block: '#1E3A6E', ground: '#FFC98F', pattern: 'words', ...more });
const names = (set) => set.labels.map((l) => l.name);

test('a new collection starts with the starter sets, once', async () => {
  const sets = await all();
  assert.deepEqual(sets.map((s) => s.name), starter().map((s) => s.name));
  assert.deepEqual(names(sets[0]), starter()[0].labels.map((l) => l.name));
  assert.equal((await all()).length, sets.length);
});

test('a set can be added, renamed, copied, deleted and put back where it was', async () => {
  const { status, set } = await send('POST', '/api/sets', { name: '  Garage   shelf ' });
  assert.equal(status, 201);
  assert.equal(set.name, 'Garage shelf');
  assert.deepEqual(set.labels, []);
  assert.equal((await all()).at(-1).id, set.id);

  assert.equal((await send('PUT', `/api/sets/${set.id}`, { name: 'Garage' })).set.name, 'Garage');
  assert.equal((await send('PUT', `/api/sets/${set.id}`, { name: ' ' })).status, 400);
  assert.equal((await send('POST', '/api/sets', { name: 'x'.repeat(61) })).status, 400);
  assert.equal((await send('PUT', '/api/sets/nope', { name: 'A' })).status, 404);

  await send('POST', `/api/sets/${set.id}/labels`, label('Hammers'));
  const copy = (await send('POST', '/api/sets', { name: 'Garage copy', labels: [label('Hammers'), label('')], at: 0 })).set;
  assert.deepEqual(names(copy), ['Hammers', '']);
  assert.equal((await all())[0].id, copy.id);

  assert.equal((await remove(`/api/sets/${copy.id}`)).ok, true);
  assert.equal((await remove(`/api/sets/${copy.id}`)).status, 404);
  const sets = await all();
  assert.equal(sets.some((s) => s.id === copy.id), false);
  assert.deepEqual(names(sets.at(-1)), ['Hammers']);
  await remove(`/api/sets/${set.id}`);
});

test('labels can be added, changed, moved, deleted and put back in place', async () => {
  const { set } = await send('POST', '/api/sets', { name: 'Bench' });
  const add = (name, more) => send('POST', `/api/sets/${set.id}/labels`, { ...label(name), ...more });
  const a = (await add('Pliers')).label;
  const b = (await add('Nails')).label;
  const c = (await add('Bolts')).label;
  assert.equal(a.set_id, set.id);
  const mine = async () => (await all()).find((s) => s.id === set.id);
  assert.deepEqual(names(await mine()), ['Pliers', 'Nails', 'Bolts']);

  const changed = (await send('PUT', `/api/labels/${b.id}`, { name: 'Finish Nails', icon: 'nail', pattern: 'dots', block: '#000000', ground: '#ffffff' })).label;
  assert.deepEqual([changed.name, changed.icon, changed.pattern, changed.block], ['Finish Nails', 'nail', 'dots', '#000000']);
  assert.equal((await send('PUT', `/api/labels/${b.id}`, { name: '' })).label.name, '', 'no name: a label to write on');
  assert.equal((await send('PUT', `/api/labels/${b.id}`, { name: 'Nails' })).label.icon, 'nail', 'the rest stays');

  assert.equal((await send('PUT', `/api/sets/${set.id}/order`, { ids: [c.id, a.id, b.id] })).ok, true);
  assert.deepEqual(names(await mine()), ['Bolts', 'Pliers', 'Nails']);
  assert.equal((await send('PUT', `/api/sets/${set.id}/order`, { ids: [c.id, a.id] })).status, 409);
  assert.equal((await send('PUT', `/api/sets/${set.id}/order`, { ids: [c.id, a.id, a.id] })).status, 409);

  await remove(`/api/labels/${a.id}`);
  assert.deepEqual(names(await mine()), ['Bolts', 'Nails']);
  await add('Pliers', { at: 1 });
  assert.deepEqual(names(await mine()), ['Bolts', 'Pliers', 'Nails']);
  await add('Pliers 2', { at: 2 });
  assert.deepEqual(names(await mine()), ['Bolts', 'Pliers', 'Pliers 2', 'Nails']);
  await remove(`/api/sets/${set.id}`);
});

test('a label needs an icon, colors and a pattern that exist', async () => {
  const { set } = await send('POST', '/api/sets', { name: 'Checks' });
  const add = (more) => send('POST', `/api/sets/${set.id}/labels`, label('A', more));
  assert.equal((await add({ icon: 'not-an-icon' })).status, 400);
  assert.equal((await add({ icon: 'constructor' })).status, 400);
  assert.equal((await add({ block: 'red' })).status, 400);
  assert.equal((await add({ ground: '#fff"><script>' })).status, 400);
  assert.equal((await add({ pattern: 'plaid' })).status, 400);
  assert.equal((await add({ name: 5 })).status, 400);
  assert.equal((await send('POST', '/api/sets/nope/labels', label('A'))).status, 404);
  assert.equal((await send('PUT', '/api/labels/nope', label('A'))).status, 404);
  assert.equal((await call(`/api/sets/${set.id}/labels`, { method: 'POST', body: 'not json' })).status, 400);
  assert.equal((await send('POST', '/api/sets', { name: 'Bad', labels: [label('A', { icon: 'nope' })] })).status, 400);
  await remove(`/api/sets/${set.id}`);
});

test('sets can be put in a new order', async () => {
  const ids = (await all()).map((s) => s.id);
  const turned = [...ids].reverse();
  assert.equal((await send('PUT', '/api/order', { ids: turned })).ok, true);
  assert.deepEqual((await all()).map((s) => s.id), turned);
  assert.equal((await send('PUT', '/api/order', { ids: turned.slice(1) })).status, 409);
  await send('PUT', '/api/order', { ids });
});

test('the starter sets that were deleted can be put back, and only those', async () => {
  const before = await all();
  await remove(`/api/sets/${before[0].id}`);
  await send('PUT', `/api/sets/${before[1].id}`, { name: 'My fasteners' });
  const { added, sets } = await send('POST', '/api/starter', {});
  assert.equal(added, 2);
  assert.deepEqual(sets.slice(-2).map((s) => s.name), [starter()[0].name, starter()[1].name]);
  assert.equal(sets.length, before.length + 1);
  assert.equal((await send('POST', '/api/starter', {})).added, 0);
});

test('the page and its parts are served, and unknown API paths are not', async () => {
  for (const path of ['/', '/app.js', '/labels.js', '/icons.js', '/starter.js', '/qr-lib.js', '/sw.js', '/manifest.webmanifest', '/fonts/poppins-latin-700-normal.woff2', '/icons/icon-192.png']) {
    assert.equal((await fetch(BASE + path)).status, 200, path);
  }
  assert.equal((await call('/api/nope')).status, 404);
});

test('a label can carry its own address, and the collection a template for the rest', async () => {
  const { set } = await send('POST', '/api/sets', { name: 'Codes' });
  const plain = (await send('POST', `/api/sets/${set.id}/labels`, label('Plain'))).label;
  assert.equal(plain.link, '');
  const own = (await send('POST', `/api/sets/${set.id}/labels`, label('Own', { link: '  https://example.com/own ' }))).label;
  assert.equal(own.link, 'https://example.com/own');
  assert.equal((await send('PUT', `/api/labels/${own.id}`, { name: 'Renamed' })).label.link, 'https://example.com/own', 'the address stays');
  assert.equal((await send('PUT', `/api/labels/${own.id}`, { link: '' })).label.link, '');
  assert.equal((await send('PUT', `/api/labels/${own.id}`, { link: 'x'.repeat(501) })).status, 400);
  assert.equal((await send('PUT', `/api/labels/${own.id}`, { link: 5 })).status, 400);
  const copy = (await send('POST', '/api/sets', { name: 'Codes copy', labels: [label('A', { link: 'https://example.com/a' })] })).set;
  assert.equal(copy.labels[0].link, 'https://example.com/a');

  assert.equal((await call('/api/all')).settings.qr_template, '');
  const saved = await send('PUT', '/api/settings', { qr_template: ' https://example.com/find?q={name} ' });
  assert.equal(saved.settings.qr_template, 'https://example.com/find?q={name}');
  assert.equal((await call('/api/all')).settings.qr_template, 'https://example.com/find?q={name}');
  assert.equal((await send('PUT', '/api/settings', { qr_template: 'x'.repeat(501) })).status, 400);
  assert.equal((await send('PUT', '/api/settings', {})).status, 400);
  assert.equal((await send('PUT', '/api/settings', { qr_template: '' })).settings.qr_template, '');
  await remove(`/api/sets/${set.id}`);
  await remove(`/api/sets/${copy.id}`);
});

test('a set can have its own address for QR codes', async () => {
  const { set } = await send('POST', '/api/sets', { name: 'Shelf' });
  assert.equal(set.qr_template, '');
  const saved = (await send('PUT', `/api/sets/${set.id}`, { qr_template: ' https://example.com/shelf/{name} ' })).set;
  assert.deepEqual([saved.name, saved.qr_template], ['Shelf', 'https://example.com/shelf/{name}'], 'the name stays');
  assert.equal((await send('PUT', `/api/sets/${set.id}`, { name: 'Top shelf' })).set.qr_template, 'https://example.com/shelf/{name}', 'the address stays');
  assert.equal((await all()).find((s) => s.id === set.id).qr_template, 'https://example.com/shelf/{name}');
  assert.equal((await send('PUT', `/api/sets/${set.id}`, { qr_template: 'x'.repeat(501) })).status, 400);
  assert.equal((await send('PUT', `/api/sets/${set.id}`, { qr_template: 5 })).status, 400);
  const copy = (await send('POST', '/api/sets', { name: 'Shelf copy', qr_template: saved.qr_template })).set;
  assert.equal(copy.qr_template, 'https://example.com/shelf/{name}');
  assert.equal((await send('PUT', `/api/sets/${set.id}`, { qr_template: '' })).set.qr_template, '');
  await remove(`/api/sets/${set.id}`);
  await remove(`/api/sets/${copy.id}`);
});
