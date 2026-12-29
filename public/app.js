// The pages: your sets, one set, and Print.
import { ICONS } from './icons.js';
import { FORMATS, PAGE, PAIRS, PATTERNS, contrast, linkFor, pages, preview, qrSvg } from './labels.js';
import { STEPS, stepOf, stepHash, swipe } from './steps.js';
import { api, esc, toast } from './util.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const bar = $('bar');
const sheet = $('sheet');
const drawer = $('drawer');

let sets = []; // [{ id, name, labels: [{ id, set_id, name, icon, block, ground, pattern }] }]
let settings = { qr_template: '' }; // kept with the labels; see the drawer for the ones kept on this phone
let query = ''; // what is typed in the search bar
const picked = new Set(); // ids of the labels to print
// qr: '' for none, 'box' for a place to put a QR sticker, 'code' to print each label's own code
const print = { format: 'wide', qr: '', copies: 1, ...JSON.parse(localStorage.print || '{}') };
if (!FORMATS[print.format]) print.format = 'wide';
if (!['', 'box', 'code'].includes(print.qr)) print.qr = print.qr ? 'box' : '';

const svg = (id) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const nameOf = (label) => label.name || 'Write-in';
const setById = (id) => sets.find((set) => set.id === id);
// The address a set's QR codes are made from: its own, or else the one for every set.
const templateOf = (set) => set.qr_template || settings.qr_template;
const iconSvg = (name) => { const icon = ICONS[name] ?? ICONS.tag; return `<svg viewBox="0 0 ${icon.box ?? 24} ${icon.box ?? 24}" fill="currentColor" aria-hidden="true"><path d="${icon.d}"/></svg>`; };

// A label as it prints, shrunk to `width` pixels across at most.
function shown(label, format, width, options) {
  const { html, w, h } = preview(label, format, options);
  const z = Math.min(1, width / w);
  return `<span class="shown" style="width: ${w * z}px; height: ${h * z}px"><span style="width: ${w}px; height: ${h}px; transform: scale(${z})">${html}</span></span>`;
}

async function load() {
  const data = await api('/api/all');
  sets = data.sets;
  settings = data.settings ?? settings;
}

// Runs a change, and says what went wrong if it didn't take.
async function change(work) {
  try { return await work(); }
  catch (err) { toast(err.message); return null; }
}

// ---------- pages ----------

// Draws the page the address names, or what the search found. `fresh` asks the server for the sets first.
async function render({ fresh = true } = {}) {
  const [, page, id] = location.hash.split('/');
  sheet.open && sheet.close();
  foldFab();
  try {
    if (fresh || !sets.length) await load();
  } catch (err) {
    if (!sets.length) {
      app.innerHTML = `<div class="empty"><p>${esc(err.message)}</p><button type="button" class="btn" data-retry>Try again</button></div>`;
      bar.hidden = true;
      return;
    }
  }
  if (query.trim()) findPage();
  else if (page === 'set' && setById(id)) setPage(setById(id));
  else if (page === 'print') printPage();
  else if (page === 'settings') settingsPage();
  else home();
  scrollTo(0, 0);
}

const setCard = (set, each) => `
  <li><a class="set" href="#/set/${set.id}">
    <span class="set-name"><strong>${esc(set.name)}</strong><span class="muted fine">${count(set.labels.length, 'label')}</span></span>
    ${set.labels.length ? `<span class="strip">${set.labels.slice(0, 4).map((label) => shown(label, 'key', each)).join('')}</span>` : ''}
  </a></li>`;
// How wide each of the four small labels on a set's card is.
const stripWidth = () => Math.max(60, (Math.min(app.clientWidth - 62, 578) - 18) / 4);

function home() {
  document.title = 'Tag Team';
  app.innerHTML = `
    <h1>Tag Team</h1>
    <p class="muted">Labels for your bins, badges and key tags. Open a set to change it, or print some.</p>
    ${sets.length ? `<ul class="list">${sets.map((set) => setCard(set, stripWidth())).join('')}</ul>`
    : '<div class="empty"><p>No sets yet. Start one of your own, or put the starter sets back from the menu.</p></div>'}`;
  bar.innerHTML = `<a class="btn primary" href="#/print">${svg('printer')}Print</a><button type="button" class="btn" data-new-set>${svg('plus')}New set</button>`;
  bar.hidden = false;
}

// ---------- search ----------

// The sets and labels that match what is typed: a set by its name, a label by its name or by what its icon shows.
function find() {
  const q = query.trim().toLowerCase();
  const byName = [];
  const byIcon = [];
  for (const set of sets) {
    for (const label of set.labels) {
      if (label.name.toLowerCase().includes(q)) byName.push({ set, label });
      else if (`${label.icon.replaceAll('-', ' ')} ${ICONS[label.icon]?.words ?? ''}`.includes(q)) byIcon.push({ set, label });
    }
  }
  return { sets: sets.filter((set) => set.name.toLowerCase().includes(q)), labels: [...byName, ...byIcon] };
}

function findPage() {
  document.title = 'Search · Tag Team';
  const found = find();
  const each = Math.min(296, (Math.min(app.clientWidth, 640) - 44) / 2);
  const said = [found.sets.length && count(found.sets.length, 'set'), found.labels.length && count(found.labels.length, 'label')].filter(Boolean).join(' and ');
  app.innerHTML = `
    <h1>Search</h1>
    <p class="muted" role="status">${said ? `${said} for "${esc(query.trim())}".` : `Nothing for "${esc(query.trim())}". Check the spelling, or try what the icon shows, such as "pipe".`}</p>
    ${found.sets.length ? `<h2>Sets</h2><ul class="list">${found.sets.map((set) => setCard(set, stripWidth())).join('')}</ul>` : ''}
    ${found.labels.length ? `<h2>Labels</h2><ul class="labels found">${found.labels.map(({ set, label }) => `
      <li><button type="button" data-edit="${label.id}" data-set="${set.id}" aria-label="Change ${esc(nameOf(label))} in ${esc(set.name)}">${shown(label, 'wide', each)}<span class="fine">${esc(set.name)}</span></button></li>`).join('')}</ul>` : ''}`;
  bar.innerHTML = `${found.labels.length ? `<button type="button" class="btn primary" data-print-found>${svg('printer')}Print ${count(found.labels.length, 'label')}</button>` : ''}<button type="button" class="btn" data-clear>Clear the search</button>`;
  bar.hidden = false;
}

function clearSearch() {
  query = '';
  $('q').value = '';
  searching(false);
}

// Swaps the top bar between its buttons and the search field.
function searching(on) {
  $('top').classList.toggle('searching', on);
  $('find').setAttribute('aria-expanded', on);
  if (on) $('q').focus();
}
$('find').addEventListener('click', () => searching(true));
$('find-close').addEventListener('click', () => { clearSearch(); render({ fresh: false }); });
$('q').addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  clearSearch();
  render({ fresh: false });
  $('find').focus();
});
$('top').addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (link) leaveSearch(link);
});

// ---------- the round button ----------

const fabs = $('fabs');
// Folds the page's buttons back into the round button.
function foldFab() {
  fabs.classList.remove('open');
  $('fab').setAttribute('aria-expanded', false);
}
$('fab').addEventListener('click', () => {
  const open = fabs.classList.toggle('open');
  $('fab').setAttribute('aria-expanded', open);
  if (open) bar.querySelector('.btn:not(:disabled)')?.focus();
});
addEventListener('click', (event) => { if (!fabs.contains(event.target)) foldFab(); });
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !fabs.classList.contains('open')) return;
  foldFab();
  $('fab').focus();
});

function setPage(set) {
  document.title = `${set.name} · Tag Team`;
  const each = Math.min(296, (Math.min(app.clientWidth, 640) - 44) / 2);
  app.innerHTML = `
    <a class="link" href="#/">${svg('back')}Sets</a>
    <div class="top"><h1>${esc(set.name)}</h1><button type="button" class="btn small" data-rename>${svg('pencil')}Rename</button></div>
    <p class="muted">${set.labels.length ? `${count(set.labels.length, 'label')}. Tap one to change it.` : 'No labels here yet. Add the first one.'}</p>
    <div class="panel">
      <div><strong>QR codes</strong><p class="muted fine clip">${set.qr_template ? esc(set.qr_template) : settings.qr_template ? `The address for every set: ${esc(settings.qr_template)}` : 'No address yet, so no codes.'}</p></div>
      <button type="button" class="btn small" data-qr-set>${set.qr_template ? 'Change' : 'Set one'}</button>
    </div>
    <ul class="labels">${set.labels.map((label) => `
      <li><button type="button" data-edit="${label.id}" aria-label="Change ${esc(nameOf(label))}">${shown(label, 'wide', each)}</button></li>`).join('')}</ul>
    <details><summary>More</summary>
      <div class="row">
        <button type="button" class="btn" data-copy-set>Copy this set</button>
        <button type="button" class="btn danger" data-delete-set>Delete this set</button>
      </div>
    </details>`;
  bar.innerHTML = `<button type="button" class="btn primary" data-add>${svg('plus')}Add a label</button><a class="btn" href="#/print/${set.id}">${svg('printer')}Print this set</a>`;
  bar.hidden = false;
}

// ---------- changing a set ----------

function ask(title, label, value, button, done) {
  sheet.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>
    <label class="field" for="ask">${esc(label)}</label><input type="text" id="ask" maxlength="60" value="${esc(value)}" autocomplete="off" required>
    <button class="btn primary wide">${esc(button)}</button><button type="button" class="btn wide" data-close>Cancel</button></form>`;
  sheet.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    const name = $('ask').value.trim();
    if (name) done(name);
  };
  sheet.showModal();
  $('ask').select();
}

const newSet = () => ask('New set', 'Name', '', 'Add the set', (name) => change(async () => {
  const { set } = await api('/api/sets', { method: 'POST', json: { name } });
  sheet.close();
  location.hash = `#/set/${set.id}`;
}));

const renameSet = (set) => ask('Rename the set', 'Name', set.name, 'Save', (name) => change(async () => {
  await api(`/api/sets/${set.id}`, { method: 'PUT', json: { name } });
  toast('Renamed');
  render();
}));

// The sheet for the address this set's QR codes are made from.
function qrSet(set) {
  sheet.innerHTML = `<form method="dialog"><h2>QR codes for ${esc(set.name)}</h2>
    <label class="field" for="set-template">Address</label>
    <input type="text" inputmode="url" id="set-template" maxlength="500" value="${esc(set.qr_template)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://example.com/find?q={name}">
    <p class="muted fine" style="margin-top: 6px">The code of each label in this set is made from this. Write <code>{name}</code>, <code>{set}</code> or <code>{id}</code> where the label's name, the set's name or the label's own id goes. ${settings.qr_template ? 'Leave it empty to use the address for every set, from the settings.' : 'Leave it empty for no codes.'} A label can also have an address of its own.</p>
    <button class="btn primary wide">Save</button><button type="button" class="btn wide" data-close>Cancel</button></form>`;
  sheet.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    change(async () => {
      const { set: saved } = await api(`/api/sets/${set.id}`, { method: 'PUT', json: { qr_template: $('set-template').value } });
      toast(saved.qr_template ? 'Saved the address' : 'Removed the address');
      render();
    });
  };
  sheet.showModal();
}

const copySet = (set) => change(async () => {
  const { set: copy } = await api('/api/sets', { method: 'POST', json: { name: `${set.name} copy`.slice(0, 60), qr_template: set.qr_template, labels: set.labels, at: sets.indexOf(set) + 1 } });
  toast(`Copied ${set.name}`);
  location.hash = `#/set/${copy.id}`;
});

const deleteSet = (set) => change(async () => {
  const at = sets.indexOf(set);
  await api(`/api/sets/${set.id}`, { method: 'DELETE' });
  location.hash = '#/';
  toast(`Deleted ${set.name}`, {
    undo: () => change(async () => {
      await api('/api/sets', { method: 'POST', json: { name: set.name, qr_template: set.qr_template, labels: set.labels, at } });
      toast(`Put back ${set.name}`);
      render();
    }),
  });
});

// ---------- changing a label ----------

// Opens the sheet for a label of this set, or for a new one when there is no label.
function editLabel(set, label) {
  const isNew = !label;
  const at = isNew ? -1 : set.labels.indexOf(label);
  const [block, ground] = PAIRS[set.labels.length % PAIRS.length];
  const draft = isNew ? { name: '', icon: 'tag', block, ground, pattern: PATTERNS[localStorage.pattern] ? localStorage.pattern : 'words', link: '' } : { ...label };
  let finding = false;

  const look = () => shown(draft, 'wide', Math.min(296, innerWidth - 32));
  const iconButtons = (query) => {
    const q = query.trim().toLowerCase();
    const names = Object.keys(ICONS).filter((name) => !q || `${name.replaceAll('-', ' ')} ${ICONS[name].words ?? ''}`.includes(q));
    return names.length
      ? names.map((name) => `<button type="button" data-icon="${name}" aria-pressed="${name === draft.icon}" aria-label="${name.replaceAll('-', ' ')}" title="${name.replaceAll('-', ' ')}">${iconSvg(name)}</button>`).join('')
      : '<p class="muted fine">No icon by that name. Try another word.</p>';
  };
  const close = () => contrast(draft.block, draft.ground) < 4.5;
  // The code this label would print, with the address it holds beside it.
  const code = () => {
    const url = linkFor(draft, set.name, templateOf(set));
    if (!url) return '';
    const drawn = qrSvg(url, 72);
    return drawn ? `${drawn}<span class="muted fine">${esc(url)}</span>` : '<span class="fine" style="color: var(--warn)">That address is too long for a QR code. Shorten it.</span>';
  };

  sheet.innerHTML = `<form method="dialog">
    <h2>${isNew ? 'New label' : 'Change the label'}</h2>
    <div id="look">${look()}</div>
    <label class="field" for="name">Name</label>
    <input type="text" id="name" maxlength="60" value="${esc(draft.name)}" autocomplete="off" placeholder="Drill Bits">
    <p class="muted fine" style="margin-top: 4px">Leave it empty for a label to write on.</p>
    <fieldset><legend>Icon</legend>
      <div class="icon-now"><span id="icon-now">${iconSvg(draft.icon)}</span><button type="button" class="btn small" data-find aria-expanded="false">Change the icon</button></div>
      <div id="finder" hidden>
        <input type="search" id="find" placeholder="Search: screw, pipe, paint…" aria-label="Search the icons" style="margin-top: 8px">
        <div class="icons" id="icons"></div>
      </div>
    </fieldset>
    <fieldset><legend>Colors</legend>
      <div class="pairs">${PAIRS.map(([b, g], i) => `<button type="button" data-pair="${i}" aria-pressed="${b === draft.block && g === draft.ground}" aria-label="Colors ${i + 1}" style="background: linear-gradient(90deg, ${b} 50%, ${g} 50%)"></button>`).join('')}</div>
      <div class="colors">
        <label>Block and words<input type="color" id="block" value="${esc(draft.block)}"></label>
        <button type="button" class="btn" data-swap aria-label="Swap the two colors">${svg('swap')}</button>
        <label>Label<input type="color" id="ground" value="${esc(draft.ground)}"></label>
      </div>
      <p class="warn fine" id="close" style="color: var(--warn); margin-top: 8px" ${close() ? '' : 'hidden'}>These two colors are close, so the words may be hard to read. Pick a darker and a lighter one.</p>
    </fieldset>
    <label class="field" for="pattern">Pattern behind it</label>
    <select id="pattern">${Object.entries(PATTERNS).map(([key, name]) => `<option value="${key}" ${key === draft.pattern ? 'selected' : ''}>${name}</option>`).join('')}</select>
    <label class="field" for="link">Address for its QR code</label>
    <input type="text" inputmode="url" id="link" maxlength="500" value="${esc(draft.link ?? '')}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…">
    <p class="muted fine" style="margin-top: 4px">${templateOf(set) ? "Leave it empty to use this set's address." : 'Leave it empty for no code, or set one address for the whole set on its page.'}</p>
    <div class="qr-now" id="qr-now">${code()}</div>
    <button class="btn primary wide">${isNew ? 'Add the label' : 'Save'}</button>
    ${isNew ? '' : `<div class="row" style="margin-top: 10px">
      <button type="button" class="btn small" data-move="-1" ${at === 0 ? 'disabled' : ''}>Move earlier</button>
      <button type="button" class="btn small" data-move="1" ${at === set.labels.length - 1 ? 'disabled' : ''}>Move later</button>
      <button type="button" class="btn small" data-copy>Copy</button>
      <button type="button" class="btn small danger" data-delete>Delete</button>
    </div>`}
    <button type="button" class="btn wide" data-close>Cancel</button>
  </form>`;

  const redraw = () => {
    $('look').innerHTML = look();
    $('icon-now').innerHTML = iconSvg(draft.icon);
    $('block').value = draft.block;
    $('ground').value = draft.ground;
    $('close').hidden = !close();
    $('qr-now').innerHTML = code();
    for (const b of sheet.querySelectorAll('[data-pair]')) b.setAttribute('aria-pressed', PAIRS[b.dataset.pair][0] === draft.block.toUpperCase() && PAIRS[b.dataset.pair][1] === draft.ground.toUpperCase());
  };
  const save = (work, said) => change(async () => {
    await work();
    sheet.close();
    if (said) toast(said);
    render();
  });

  sheet.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    draft.name = $('name').value.trim();
    draft.link = $('link').value.trim();
    save(() => (isNew
      ? api(`/api/sets/${set.id}/labels`, { method: 'POST', json: draft })
      : api(`/api/labels/${label.id}`, { method: 'PUT', json: draft })), isNew ? `Added ${nameOf(draft)}` : 'Saved');
  };
  sheet.oninput = (event) => {
    const { id, value } = event.target;
    if (id === 'find') { $('icons').innerHTML = iconButtons(value); return; }
    if (id === 'name') draft.name = value;
    else if (id === 'block' || id === 'ground' || id === 'pattern' || id === 'link') draft[id] = value;
    else return;
    redraw();
  };
  sheet.onclick = (event) => {
    const el = event.target.closest('button');
    if (!el) return;
    if (el.dataset.find !== undefined) {
      finding = !finding;
      $('finder').hidden = !finding;
      el.setAttribute('aria-expanded', finding);
      if (finding) $('icons').innerHTML = iconButtons($('find').value);
    } else if (el.dataset.icon) {
      draft.icon = el.dataset.icon;
      for (const b of $('icons').children) b.setAttribute('aria-pressed', b === el);
      redraw();
    } else if (el.dataset.pair) {
      [draft.block, draft.ground] = PAIRS[el.dataset.pair];
      redraw();
    } else if (el.dataset.swap !== undefined) {
      [draft.block, draft.ground] = [draft.ground, draft.block];
      redraw();
    } else if (el.dataset.move) {
      const ids = set.labels.map((l) => l.id);
      const to = at + Number(el.dataset.move);
      [ids[at], ids[to]] = [ids[to], ids[at]];
      save(() => api(`/api/sets/${set.id}/order`, { method: 'PUT', json: { ids } }));
    } else if (el.dataset.copy !== undefined) {
      save(() => api(`/api/sets/${set.id}/labels`, { method: 'POST', json: { ...label, at: at + 1 } }), `Copied ${nameOf(label)}`);
    } else if (el.dataset.delete !== undefined) {
      change(async () => {
        await api(`/api/labels/${label.id}`, { method: 'DELETE' });
        sheet.close();
        picked.delete(label.id);
        await render();
        toast(`Deleted ${nameOf(label)}`, {
          undo: () => change(async () => {
            await api(`/api/sets/${set.id}/labels`, { method: 'POST', json: { ...label, at } });
            toast(`Put back ${nameOf(label)}`);
            render();
          }),
        });
      });
    }
  };
  sheet.showModal();
  if (isNew) $('name').focus();
}

// ---------- print ----------

// The picked labels, each with the address its QR code would hold.
const chosen = () => sets.flatMap((set) => set.labels.filter((label) => picked.has(label.id)).map((label) => ({ ...label, url: linkFor(label, set.name, templateOf(set)) })));
// What this kind of sheet does about QR codes, given what was asked for.
const qrFor = (f) => ((print.qr === 'box' && f.box) || (print.qr === 'code' && f.code) ? print.qr : '');
const SHOW_PAGES = 3;

// A small drawing of each kind of label: its shape, with the block and the words where they go. The page kinds
// show how much of a sheet one label takes.
const KIND_ICONS = {
  wide: '<rect x="4" y="11" width="32" height="18" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="7.5" y="14.5" width="11" height="11" rx="2"/><path d="M22.5 20h9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  tall: '<rect x="11" y="4" width="18" height="32" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14.5" y="7.5" width="11" height="14" rx="2"/><path d="M16 28.5h8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  key: '<rect x="7" y="14" width="26" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="10" y="17" width="6" height="6" rx="1.2"/><path d="M20 20h9" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  fold: '<rect x="7" y="8" width="26" height="24" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 20h24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="0.1 3.2"/><rect x="10" y="23" width="6" height="6" rx="1.2"/><path d="M20 26h9" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M17 11h2.6v2.6h-2.6zM20.6 14.4h2.6V17h-2.6zM17 14.6h2v2h-2zM21 11h2v2h-2z" opacity=".55"/>',
  quarter: '<rect x="8" y="4" width="24" height="32" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="7" width="8" height="12" rx="1.5"/><g opacity=".3"><rect x="21" y="7" width="8" height="12" rx="1.5"/><rect x="11" y="21" width="8" height="12" rx="1.5"/><rect x="21" y="21" width="8" height="12" rx="1.5"/></g>',
  half: '<rect x="8" y="4" width="24" height="32" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="7" width="18" height="12" rx="1.5"/><rect x="11" y="21" width="18" height="12" rx="1.5" opacity=".3"/>',
  full: '<rect x="8" y="4" width="24" height="32" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="7" width="18" height="26" rx="1.5"/>',
};
const kindIcon = (key) => `<svg class="kind" viewBox="0 0 40 40" fill="currentColor" aria-hidden="true">${KIND_ICONS[key]}</svg>`;

// The first pages as they will print, shrunk to `width` across, and a line for the rest.
function pagesShown(sheets, width, most) {
  const z = Math.min(1, width / PAGE.w);
  const rest = sheets.length - most;
  return sheets.slice(0, most).map((html) => `<div class="shown paper" style="width: ${PAGE.w * z}px; height: ${PAGE.h * z}px"><span style="width: ${PAGE.w}px; height: ${PAGE.h}px; transform: scale(${z})">${html}</span></div>`).join('')
    + (rest > 0 ? `<p class="muted center" style="margin-top: 12px">And ${count(rest, 'more page')} like ${rest === 1 ? 'this' : 'these'}.</p>` : '');
}
const sheetsNow = () => pages(chosen(), print.format, { ...print, qr: qrFor(FORMATS[print.format]) });

// ---------- print, in three steps: what, layout, print ----------

const stepNow = () => stepOf(location.hash);
const stepsHead = (now) => `<ol class="steps" aria-label="Steps">${STEPS.map(([, name], i) => `<li ${i === now ? 'aria-current="step"' : ''} ${i < now ? 'class="done"' : ''}><span>${i + 1}</span>${name}</li>`).join('')}</ol>`;
// Back and Next, always at the bottom of the screen.
const stepsBar = (back, next) => `<div class="steps-bar">${back}${next}</div>`;
const QR_SAID = { '': 'No QR codes', box: 'A box for a QR sticker', code: 'QR codes printed' };

function printPage() {
  document.title = 'Print · Tag Team';
  const [, , part] = location.hash.split('/');
  // Coming from a set: that set is what's picked. Otherwise: whatever was picked before.
  if (part && setById(part)) {
    picked.clear();
    for (const label of setById(part).labels) picked.add(label.id);
    history.replaceState(null, '', '#/print');
  }
  const all = new Set(sets.flatMap((set) => set.labels.map((label) => label.id)));
  for (const id of picked) if (!all.has(id)) picked.delete(id);
  // The later steps need something to print.
  if (stepNow() > 0 && !picked.size) history.replaceState(null, '', '#/print');
  bar.hidden = true;
  [printWhat, printLayout, printGo][stepNow()]();
  // Slide in from the side the step came from.
  if (turned) app.dataset.turned = turned > 0 ? 'next' : 'back';
  else delete app.dataset.turned;
  turned = 0;
  printRefresh();
}

// Moves a step forward (1) or back (-1), from a button or a swipe.
let turned = 0;
function stepGo(by) {
  const to = stepNow() + by;
  if (to < 0 || to >= STEPS.length) return;
  if (by > 0 && !picked.size) return toast('Pick at least one label first');
  turned = by;
  location.hash = stepHash(to);
}

// Swipe left for the next step, right for the one before. The row of kinds scrolls sideways itself, so a swipe
// that starts there, or on something you drag or type in, is left alone.
let finger = null;
app.addEventListener('touchstart', (event) => {
  const here = location.hash.split('/')[1] === 'print' && !query.trim() && event.touches.length === 1 && !event.target.closest('.kinds, input[type=number], select');
  finger = here ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
}, { passive: true });
app.addEventListener('touchend', (event) => {
  if (!finger) return;
  const end = event.changedTouches[0];
  const by = swipe(end.clientX - finger.x, end.clientY - finger.y);
  finger = null;
  if (by) stepGo(by);
}, { passive: true });
app.addEventListener('touchcancel', () => { finger = null; }, { passive: true });

// Step 1: which labels, and whether they get a QR code.
function printWhat() {
  app.innerHTML = `
    <a class="link" href="#/">${svg('back')}Sets</a>
    <h1>Print</h1>
    ${stepsHead(0)}
    <div class="head"><h2>What to print</h2><span class="row"><button type="button" class="btn small" data-all>All</button><button type="button" class="btn small" data-none>None</button></span></div>
    ${sets.filter((set) => set.labels.length).map((set) => `
      <details class="pick" data-set="${set.id}">
        <summary><input type="checkbox" data-whole="${set.id}" aria-label="All of ${esc(set.name)}"><strong>${esc(set.name)}</strong><span class="count"></span></summary>
        <div class="chips">${set.labels.map((label) => `<label><input type="checkbox" data-label="${label.id}">${esc(nameOf(label))}</label>`).join('')}</div>
      </details>`).join('')}
    <h2><label for="qr">QR code</label></h2>
    <select id="qr"><option value="">None</option><option value="box">A box to put a sticker in</option><option value="code">Printed on the label</option></select>
    <p class="muted fine" id="qr-hint" style="margin-top: 6px"></p>
    <p class="fine" id="qr-note" style="color: var(--warn)" hidden></p>
    ${stepsBar(`<span class="muted" id="sum" role="status"></span>`, `<button type="button" class="btn primary" data-next>Next: layout</button>`)}`;
  $('qr').value = print.qr;
}

// Step 2: the kind of label, with the pages in view as it changes.
function printLayout() {
  app.innerHTML = `
    <a class="link" href="#/print">${svg('back')}What to print</a>
    <h1>Print</h1>
    ${stepsHead(1)}
    <div class="kinds" role="group" aria-label="Kind of label">${Object.entries(FORMATS).map(([key, f]) => `<button type="button" data-kind="${key}" aria-pressed="false">${kindIcon(key)}<span>${f.name}</span></button>`).join('')}</div>
    <p id="sum" role="status" style="margin-top: 10px"></p>
    <p class="fine" id="qr-note" style="color: var(--warn)" hidden></p>
    <div id="pages"></div>
    ${stepsBar(`<a class="btn" href="#/print">Back</a>`, `<button type="button" class="btn primary" data-next>Next: print</button>`)}`;
  app.querySelector(`[data-kind="${print.format}"]`).scrollIntoView({ block: 'nearest', inline: 'center' });
}

// Step 3: how many, a last look, and Print.
function printGo() {
  app.innerHTML = `
    <a class="link" href="#/print/layout">${svg('back')}Layout</a>
    <h1>Print</h1>
    ${stepsHead(2)}
    <div class="panel"><div class="icon-now">${kindIcon(print.format)}<div><strong id="sum" role="status"></strong><p class="muted fine" id="sum-more"></p></div></div></div>
    <label class="field" for="copies">Copies of each label</label>
    <input type="number" id="copies" min="1" max="40" step="1" inputmode="numeric" value="${print.copies}">
    <p class="muted fine" style="margin-top: 12px">In the print window, choose Letter paper and 100% scale (not "Fit to page"). On the badge and key tag sheets, check the 1 in mark with a ruler before cutting. A PDF comes from the same window: choose "Save as PDF" as the printer.</p>
    <div id="pages"></div>
    ${stepsBar(`<a class="btn" href="#/print/layout">Back</a>`, `<button type="button" class="btn primary" data-print>${svg('printer')}<span id="go">Print</span></button>`)}`;
}

// Brings the step on screen up to date with what is picked and chosen.
function printRefresh() {
  localStorage.print = JSON.stringify(print);
  const step = stepNow();
  const f = FORMATS[print.format];
  const labels = chosen();
  const bare = labels.filter((label) => !label.url).length;
  const next = app.querySelector('[data-next]');
  if (next) next.setAttribute('aria-disabled', !labels.length);

  if (step === 0) {
    for (const box of app.querySelectorAll('[data-label]')) box.checked = picked.has(box.dataset.label);
    for (const set of sets) {
      const details = app.querySelector(`[data-set="${set.id}"]`);
      if (!details) continue;
      const n = set.labels.filter((label) => picked.has(label.id)).length;
      const whole = details.querySelector('[data-whole]');
      whole.checked = n === set.labels.length;
      whole.indeterminate = n > 0 && n < set.labels.length;
      details.querySelector('.count').textContent = n ? `${n} of ${set.labels.length}` : `${set.labels.length}`;
    }
    $('sum').textContent = labels.length ? `${count(labels.length, 'label')} picked` : 'Nothing picked yet';
    $('qr-hint').textContent = {
      '': 'Labels print without one.',
      box: 'Badges leave a dashed box, 27 × 32 mm, to put a sticker in.',
      code: "Each label's own code is printed on it, made from its set's address. Every kind but the plain key tag has room for one.",
    }[print.qr];
    const note = print.qr === 'code' && labels.length && bare;
    $('qr-note').hidden = !note;
    $('qr-note').textContent = bare === labels.length
      ? "None of the labels you picked has an address, so no codes will print. Set an address on a set's page or in the settings, or give a label its own."
      : `${count(bare, 'label has', 'labels have')} no address and will print without a code.`;
    return;
  }

  const sheets = sheetsNow();
  const total = `${count(labels.length * print.copies, 'label')} on ${count(sheets.length, 'page')}`;
  if (step === 1) {
    for (const b of app.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', b.dataset.kind === print.format);
    $('sum').innerHTML = `<strong>${f.name}</strong> <span class="muted">${f.size}, ${f.cols * f.rows} to a page. ${total}.</span>`;
    // Say so when the QR choice from step 1 does nothing on this kind.
    const lost = print.qr && !qrFor(f);
    $('qr-note').hidden = !lost;
    $('qr-note').textContent = print.qr === 'box' ? 'Only the badges leave a box for a sticker. This kind prints without one.' : 'This kind has no room for a QR code, so none will print.';
    $('pages').innerHTML = pagesShown(sheets, Math.min(app.clientWidth, 640) - 34, SHOW_PAGES);
  } else {
    $('sum').textContent = `${count(labels.length, 'label')} as ${f.name}`;
    $('sum-more').textContent = `${f.size}. ${total}. ${QR_SAID[qrFor(f)]}.`;
    $('go').textContent = `Print ${count(sheets.length, 'page')}`;
    $('pages').innerHTML = pagesShown(sheets, Math.min(app.clientWidth, 640) - 34, 1);
  }
}

// The Android app, when the page runs inside it (android/): it prints and updates for the page.
const droid = window.TagTeamAndroid;
// An Android browser, which can get the app.
const canGetApp = !droid && /Android/.test(navigator.userAgent) && !/; wv\)/.test(navigator.userAgent);

async function printNow() {
  const sheets = sheetsNow();
  if (!sheets.length) return;
  $('print').innerHTML = sheets.map((html) => `<section>${html}</section>`).join('');
  await document.fonts.ready;
  // The Android app opens the phone's own print window, set to Letter with no margins. A browser opens its own.
  if (droid) droid.print(`Tag Team, ${FORMATS[print.format].name}`);
  else window.print();
}
addEventListener('afterprint', () => { $('print').innerHTML = ''; });

// ---------- settings ----------

function settingsPage() {
  document.title = 'Settings · Tag Team';
  const pattern = PATTERNS[localStorage.pattern] ? localStorage.pattern : 'words';
  app.innerHTML = `
    <a class="link" href="#/">${svg('back')}Sets</a>
    <h1>Settings</h1>
    <h2>On this phone</h2>
    <label class="field" for="theme">Day or night</label>
    <select id="theme">${[['', 'Match the phone'], ['light', 'Day'], ['dark', 'Night']].map(([value, name]) => `<option value="${value}" ${value === (localStorage.theme || '') ? 'selected' : ''}>${name}</option>`).join('')}</select>
    <label class="field" for="new-pattern">New labels start with</label>
    <select id="new-pattern">${Object.entries(PATTERNS).map(([key, name]) => `<option value="${key}" ${key === pattern ? 'selected' : ''}>${name}</option>`).join('')}</select>
    <h2>QR codes</h2>
    <form id="qr-form">
      <label class="field" for="template">Address for every set</label>
      <input type="text" inputmode="url" id="template" maxlength="500" value="${esc(settings.qr_template)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://example.com/find?q={name}">
      <p class="muted fine" style="margin-top: 6px">Used by the sets that have no address of their own; a set's own address is on its page. Write <code>{name}</code>, <code>{set}</code> or <code>{id}</code> where the label's name, its set's name or its own id goes. Codes print when you choose "Printed on the label" on the Print page.</p>
      <button class="btn" style="margin-top: 8px">Save the address</button>
    </form>
    <h2>Starter sets</h2>
    <button type="button" class="btn" data-starter>Put back the starter sets</button>
    <p class="muted fine" style="margin-top: 8px">Adds the starter sets you no longer have, by name. Yours stay as they are.</p>
    ${droid ? `<h2>Android app</h2>
    <p class="muted">Version ${droid.version()}. It updates itself when it isn't open.</p>
    <button type="button" class="btn" data-update style="margin-top: 8px">Look for an update now</button>` : ''}
    ${canGetApp ? `<h2>Android app</h2>
    <p class="muted">Tag Team as an app on this phone, with the phone's own print window. It keeps itself up to date.</p>
    <a class="btn" href="/android/tag-team.apk" download style="margin-top: 8px">Get the Android app</a>` : ''}`;
  bar.hidden = true;
}

app.addEventListener('submit', (event) => {
  if (event.target.id !== 'qr-form') return;
  event.preventDefault();
  change(async () => {
    ({ settings } = await api('/api/settings', { method: 'PUT', json: { qr_template: $('template').value } }));
    toast(settings.qr_template ? 'Saved the address' : 'Removed the address');
  });
});

// ---------- the drawer: where to go ----------

function openDrawer() {
  const [, page = ''] = location.hash.split('/');
  const here = (...names) => (!query.trim() && names.includes(page) ? 'aria-current="page"' : '');
  drawer.innerHTML = `
    <div class="top"><h1>Tag Team</h1><button type="button" class="icon-btn" data-close aria-label="Close">${svg('close')}</button></div>
    <nav aria-label="Pages">
      <a href="#/" ${here('', 'set')}>${svg('tags')}Sets</a>
      <a href="#/print" ${here('print')}>${svg('printer')}Print</a>
      <a href="#/settings" ${here('settings')}>${svg('cog')}Settings</a>
    </nav>`;
  drawer.showModal();
}

drawer.addEventListener('click', (event) => {
  if (event.target === drawer || event.target.closest('[data-close]')) return drawer.close();
  const link = event.target.closest('a');
  if (link) {
    drawer.close();
    leaveSearch(link);
  }
});
$('menu').addEventListener('click', openDrawer);

// ---------- taps ----------

// A link was followed while search results were showing: go there, even when it is the page underneath.
function leaveSearch(link) {
  if (!query.trim()) return;
  clearSearch();
  if (link.hash === location.hash) render();
}

let typing;
$('q').addEventListener('input', (event) => {
  query = event.target.value;
  clearTimeout(typing);
  typing = setTimeout(() => render({ fresh: false }), 120);
});

app.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (link) return leaveSearch(link);
  const el = event.target.closest('button, input');
  if (!el) return;
  const [, page, id] = location.hash.split('/');
  const d = el.dataset;
  const set = setById(d.set) ?? (page === 'set' && !query.trim() ? setById(id) : null);
  if (d.retry !== undefined) render();
  else if (d.update !== undefined) droid?.update();
  else if (d.starter !== undefined) {
    change(async () => {
      const { added } = await api('/api/starter', { method: 'POST' });
      toast(added ? `Put back ${count(added, 'set')}` : 'You already have every starter set');
      render();
    });
  } else if (set && d.rename !== undefined) renameSet(set);
  else if (set && d.qrSet !== undefined) qrSet(set);
  else if (set && d.copySet !== undefined) copySet(set);
  else if (set && d.deleteSet !== undefined) deleteSet(set);
  else if (set && d.edit) editLabel(set, set.labels.find((label) => label.id === d.edit));
  else if (d.all !== undefined || d.none !== undefined) {
    picked.clear();
    if (d.all !== undefined) for (const s of sets) for (const label of s.labels) picked.add(label.id);
    printRefresh();
  } else if (d.kind) {
    print.format = d.kind;
    printRefresh();
  } else if (d.next !== undefined) stepGo(1);
  else if (d.print !== undefined) printNow();
});
app.addEventListener('change', (event) => {
  const el = event.target;
  if (el.id === 'theme') {
    localStorage.theme = el.value;
    document.documentElement.dataset.theme = el.value;
    return;
  }
  if (el.id === 'new-pattern') { localStorage.pattern = el.value; return; }
  if (el.id === 'qr') print.qr = el.value;
  else if (el.id === 'copies') { print.copies = Math.min(40, Math.max(1, Math.floor(el.value) || 1)); el.value = print.copies; }
  else if (el.dataset.label) el.checked ? picked.add(el.dataset.label) : picked.delete(el.dataset.label);
  else if (el.dataset.whole) for (const label of setById(el.dataset.whole).labels) el.checked ? picked.add(label.id) : picked.delete(label.id);
  else return;
  printRefresh();
});
bar.addEventListener('click', (event) => {
  const el = event.target.closest('button');
  if (!el) return;
  foldFab();
  const [, page, id] = location.hash.split('/');
  if (el.dataset.printFound !== undefined) {
    picked.clear();
    for (const { label } of find().labels) picked.add(label.id);
    clearSearch();
    if (location.hash === '#/print') render(); else location.hash = '#/print';
  } else if (el.dataset.clear !== undefined) {
    clearSearch();
    render({ fresh: false });
  } else if (el.dataset.newSet !== undefined) newSet();
  else if (el.dataset.add !== undefined && page === 'set' && setById(id)) editLabel(setById(id));
});
sheet.addEventListener('click', (event) => {
  if (event.target === sheet || event.target.closest('[data-close]')) sheet.close();
});

// Moving between the print steps needs nothing new from the server.
let wasPrint = location.hash.split('/')[1] === 'print';
addEventListener('hashchange', () => {
  const isPrint = location.hash.split('/')[1] === 'print';
  clearSearch();
  render({ fresh: !(wasPrint && isPrint) });
  wasPrint = isPrint;
});
let resizing;
let width = innerWidth;
addEventListener('resize', () => {
  // The labels are drawn to fit the width, so draw them again when it changes (not when the keyboard opens).
  if (innerWidth === width || sheet.open) return;
  width = innerWidth;
  clearTimeout(resizing);
  resizing = setTimeout(() => render({ fresh: false }), 150);
});

const offline = () => { $('offline').hidden = navigator.onLine; };
addEventListener('online', offline);
addEventListener('offline', offline);
offline();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// The words are measured to fit, so the label font has to be there first.
await Promise.all([document.fonts.load('700 20px Poppins'), document.fonts.load('500 12px Poppins')]).catch(() => {});
render();
