import { ICONS } from '../public/icons.js';
import { PATTERNS, isColor } from '../public/labels.js';
import { later, laterFacts, starter } from '../public/starter.js';
import { database } from './store.js';

export { Store } from './store.js';

const MAX_SETS = 200;
const MAX_LABELS = 500; // in one set

// Sign-in is handled by Cloudflare Access before a request gets here; see the README.
export default {
  async fetch(request, env) {
    try {
      return await route(request, { ...env, DB: database(env) });
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Internal error' }, 500);
    }
  },
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function route(request, env) {
  const path = new URL(request.url).pathname;
  const method = request.method;

  let m;
  if (path === '/api/all' && method === 'GET') return all(env);
  if (path === '/api/starter' && method === 'POST') return addStarter(env);
  if (path === '/api/settings' && method === 'PUT') return saveSettings(request, env);
  if (path === '/api/order' && method === 'PUT') return orderSets(request, env);
  if (path === '/api/sets' && method === 'POST') return addSet(request, env);
  if ((m = path.match(/^\/api\/sets\/([\w-]+)$/))) {
    if (method === 'PUT') return renameSet(request, env, m[1]);
    if (method === 'DELETE') return deleteSet(env, m[1]);
  }
  if ((m = path.match(/^\/api\/sets\/([\w-]+)\/labels$/)) && method === 'POST') return addLabel(request, env, m[1]);
  if ((m = path.match(/^\/api\/sets\/([\w-]+)\/order$/)) && method === 'PUT') return orderLabels(request, env, m[1]);
  if ((m = path.match(/^\/api\/labels\/([\w-]+)$/))) {
    if (method === 'PUT') return updateLabel(request, env, m[1]);
    if (method === 'DELETE') return deleteLabel(env, m[1]);
  }
  throw new HttpError(404, 'Not found');
}

// ---------- reading ----------

async function everything(env) {
  const [sets, labels] = await env.DB.batch([
    env.DB.prepare('SELECT id, name, qr_template FROM sets ORDER BY position, created_at'),
    env.DB.prepare('SELECT id, set_id, name, icon, block, ground, pattern, link FROM labels ORDER BY position, created_at'),
  ]);
  return sets.results.map((set) => ({ ...set, labels: labels.results.filter((label) => label.set_id === set.id) }));
}

// Every set with its labels. The first time anyone looks, the starter sets are put in. A collection that began
// before a later starter set existed gets that set once.
async function all(env) {
  const fact = (name) => env.DB.prepare('INSERT OR IGNORE INTO facts (name, value) VALUES (?, ?)').bind(name, '1');
  const facts = (await env.DB.prepare('SELECT name FROM facts').all()).results.map((row) => row.name);
  if (!facts.includes('started')) {
    await env.DB.batch([fact('started'), ...laterFacts.map(fact), ...starterStatements(env, starter(), 0)]);
  } else {
    const have = (await env.DB.prepare('SELECT name FROM sets').all()).results.map((row) => row.name);
    const owed = later(facts, have);
    if (owed.facts.length) await env.DB.batch([...owed.facts.map(fact), ...starterStatements(env, owed.sets, have.length)]);
  }
  return json({ sets: await everything(env), settings: await settings(env) });
}

// What is set for the whole collection. qr_template: the address a label's QR code is made from when its set has
// none of its own; see linkFor in public/labels.js.
async function settings(env) {
  const row = await env.DB.prepare("SELECT value FROM facts WHERE name = 'qr-template'").first();
  return { qr_template: row?.value ?? '' };
}

async function saveSettings(request, env) {
  const template = cleanLink((await body(request)).qr_template, 'That address');
  await env.DB.prepare("INSERT INTO facts (name, value) VALUES ('qr-template', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value").bind(template).run();
  return json({ settings: await settings(env) });
}

function starterStatements(env, sets, from) {
  return sets.flatMap((set, i) => {
    const id = crypto.randomUUID();
    return [
      env.DB.prepare('INSERT INTO sets (id, name, position) VALUES (?, ?, ?)').bind(id, set.name, from + i),
      ...set.labels.map((label, j) => insertLabel(env, id, label, j)),
    ];
  });
}

// Puts back the starter sets that are no longer there, by name, after the others.
async function addStarter(env) {
  const have = await everything(env);
  const names = new Set(have.map((set) => set.name));
  const missing = starter().filter((set) => !names.has(set.name));
  if (missing.length) await env.DB.batch(starterStatements(env, missing, have.length));
  return json({ added: missing.length, sets: await everything(env) });
}

// ---------- sets ----------

function cleanName(value, what, { empty = false } = {}) {
  if (typeof value !== 'string') throw new HttpError(400, `${what} needs a name`);
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name && !empty) throw new HttpError(400, `${what} needs a name`);
  if (name.length > 60) throw new HttpError(400, 'That name is too long. Keep it under 60 letters.');
  return name;
}

// What a QR code will hold: any text, most often a web address.
function cleanLink(value, what) {
  if (typeof value !== 'string') throw new HttpError(400, `${what} has to be text`);
  const link = value.trim();
  if (link.length > 500) throw new HttpError(400, `${what} is too long for a QR code. Keep it under 500 letters.`);
  return link;
}

function cleanLabel(body) {
  const label = {
    name: cleanName(body.name ?? '', 'A label', { empty: true }),
    icon: body.icon, block: body.block, ground: body.ground, pattern: body.pattern,
    link: cleanLink(body.link ?? '', 'That address'),
  };
  if (!Object.hasOwn(ICONS, label.icon)) throw new HttpError(400, 'Pick an icon from the list');
  if (!isColor(label.block) || !isColor(label.ground)) throw new HttpError(400, 'A color looks like #1E3A6E');
  if (!Object.hasOwn(PATTERNS, label.pattern)) throw new HttpError(400, 'Pick a pattern from the list');
  return label;
}

const insertLabel = (env, setId, label, position, id = crypto.randomUUID()) => env.DB
  .prepare('INSERT INTO labels (id, set_id, name, icon, block, ground, pattern, link, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
  .bind(id, setId, label.name, label.icon, label.block, label.ground, label.pattern, label.link ?? '', position);

async function body(request) {
  try {
    const value = await request.json();
    if (value && typeof value === 'object') return value;
  } catch {}
  throw new HttpError(400, 'Send JSON');
}

async function setOf(env, id) {
  const set = await env.DB.prepare('SELECT id, name, qr_template, position FROM sets WHERE id = ?').bind(id).first();
  if (!set) throw new HttpError(404, 'That set is gone');
  return set;
}
const labelsOf = async (env, id) => (await env.DB.prepare('SELECT id, set_id, name, icon, block, ground, pattern, link FROM labels WHERE set_id = ? ORDER BY position, created_at').bind(id).all()).results;

// A new set, empty or with labels (a copy of a set, or one brought back after a delete). `at` is where it goes
// among the others; without it, last.
async function addSet(request, env) {
  const input = await body(request);
  const name = cleanName(input.name, 'A set');
  const template = cleanLink(input.qr_template ?? '', 'That address');
  const labels = (Array.isArray(input.labels) ? input.labels : []).map(cleanLabel);
  if (labels.length > MAX_LABELS) throw new HttpError(400, `A set holds ${MAX_LABELS} labels at most`);
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM sets').first();
  if (n >= MAX_SETS) throw new HttpError(400, `You have ${MAX_SETS} sets, which is the most this keeps. Delete one first.`);
  const at = Number.isInteger(input.at) ? Math.min(Math.max(input.at, 0), n) : n;
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare('UPDATE sets SET position = position + 1 WHERE position >= ?').bind(at),
    env.DB.prepare('INSERT INTO sets (id, name, qr_template, position) VALUES (?, ?, ?, ?)').bind(id, name, template, at),
    ...labels.map((label, i) => insertLabel(env, id, label, i)),
  ]);
  return json({ set: { id, name, qr_template: template, labels: await labelsOf(env, id) } }, 201);
}

// Changes a set's name, the address its QR codes are made from, or both. What isn't sent stays.
async function renameSet(request, env, id) {
  const old = await setOf(env, id);
  const input = await body(request);
  const name = input.name === undefined ? old.name : cleanName(input.name, 'A set');
  const template = input.qr_template === undefined ? old.qr_template : cleanLink(input.qr_template, 'That address');
  await env.DB.prepare('UPDATE sets SET name = ?, qr_template = ? WHERE id = ?').bind(name, template, id).run();
  return json({ set: { id, name, qr_template: template } });
}

async function deleteSet(env, id) {
  await setOf(env, id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM labels WHERE set_id = ?').bind(id),
    env.DB.prepare('DELETE FROM sets WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
}

// Saves a new order. `ids` must be exactly the ones there are, so a list from an old page changes nothing.
async function reorder(request, env, table, where, params) {
  const { ids } = await body(request);
  const have = (await env.DB.prepare(`SELECT id FROM ${table} ${where}`).bind(...params).all()).results.map((row) => row.id);
  if (!Array.isArray(ids) || ids.length !== have.length || new Set(ids).size !== ids.length || !ids.every((id) => have.includes(id))) {
    throw new HttpError(409, 'The list changed somewhere else. Reload and try again.');
  }
  if (ids.length) await env.DB.batch(ids.map((id, i) => env.DB.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`).bind(i, id)));
  return json({ ok: true });
}
const orderSets = (request, env) => reorder(request, env, 'sets', '', []);
async function orderLabels(request, env, id) {
  await setOf(env, id);
  return reorder(request, env, 'labels', 'WHERE set_id = ?', [id]);
}

// ---------- labels ----------

// A new label in a set. `at` is where it goes among the others; without it, last.
async function addLabel(request, env, setId) {
  await setOf(env, setId);
  const input = await body(request);
  const label = cleanLabel(input);
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM labels WHERE set_id = ?').bind(setId).first();
  if (n >= MAX_LABELS) throw new HttpError(400, `A set holds ${MAX_LABELS} labels at most`);
  const at = Number.isInteger(input.at) ? Math.min(Math.max(input.at, 0), n) : n;
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare('UPDATE labels SET position = position + 1 WHERE set_id = ? AND position >= ?').bind(setId, at),
    insertLabel(env, setId, label, at, id),
  ]);
  return json({ label: { id, set_id: setId, ...label } }, 201);
}

async function updateLabel(request, env, id) {
  const old = await env.DB.prepare('SELECT id, set_id, name, icon, block, ground, pattern, link FROM labels WHERE id = ?').bind(id).first();
  if (!old) throw new HttpError(404, 'That label is gone');
  const label = cleanLabel({ ...old, ...(await body(request)) });
  await env.DB.prepare('UPDATE labels SET name = ?, icon = ?, block = ?, ground = ?, pattern = ?, link = ? WHERE id = ?')
    .bind(label.name, label.icon, label.block, label.ground, label.pattern, label.link, id).run();
  return json({ label: { id, set_id: old.set_id, ...label } });
}

async function deleteLabel(env, id) {
  await env.DB.prepare('DELETE FROM labels WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
