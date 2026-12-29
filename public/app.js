// The pages: your sets, one set, and Print.
import { ICONS } from './icons.js';
import { FORMATS, PAGE, PAIRS, PATTERNS, contrast, pages, preview } from './labels.js';
import { api, esc, toast } from './util.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const bar = $('bar');
const sheet = $('sheet');

let sets = []; // [{ id, name, labels: [{ id, set_id, name, icon, block, ground, pattern }] }]
const picked = new Set(); // ids of the labels to print
const print = { format: 'wide', qr: false, copies: 1, ...JSON.parse(localStorage.print || '{}') };
if (!FORMATS[print.format]) print.format = 'wide';

const svg = (id) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const nameOf = (label) => label.name || 'Write-in';
const setById = (id) => sets.find((set) => set.id === id);
const iconSvg = (name) => { const icon = ICONS[name] ?? ICONS.tag; return `<svg viewBox="0 0 ${icon.box ?? 24} ${icon.box ?? 24}" fill="currentColor" aria-hidden="true"><path d="${icon.d}"/></svg>`; };

// A label as it prints, shrunk to `width` pixels across at most.
function shown(label, format, width, options) {
  const { html, w, h } = preview(label, format, options);
  const z = Math.min(1, width / w);
  return `<span class="shown" style="width: ${w * z}px; height: ${h * z}px"><span style="width: ${w}px; height: ${h}px; transform: scale(${z})">${html}</span></span>`;
}

async function load() {
  ({ sets } = await api('/api/all'));
}

// Runs a change, and says what went wrong if it didn't take.
async function change(work) {
  try { return await work(); }
  catch (err) { toast(err.message); return null; }
}

// ---------- pages ----------

async function render() {
  const [, page, id] = location.hash.split('/');
  sheet.open && sheet.close();
  try {
    await load();
  } catch (err) {
    if (!sets.length) {
      app.innerHTML = `<div class="empty"><p>${esc(err.message)}</p><button type="button" class="btn" data-retry>Try again</button></div>`;
      bar.hidden = true;
      return;
    }
  }
  if (page === 'set' && setById(id)) setPage(setById(id));
  else if (page === 'print') printPage();
  else home();
  scrollTo(0, 0);
}

function home() {
  document.title = 'Tag Team';
  const width = Math.min(app.clientWidth - 62, 578);
  const each = Math.max(60, (width - 18) / 4);
  app.innerHTML = `
    <h1>Tag Team</h1>
    <p class="muted">Labels for your bins, badges and key tags. Open a set to change it, or print some.</p>
    ${sets.length ? `<ul class="list">${sets.map((set) => `
      <li><a class="set" href="#/set/${set.id}">
        <span class="set-name"><strong>${esc(set.name)}</strong><span class="muted fine">${count(set.labels.length, 'label')}</span></span>
        ${set.labels.length ? `<span class="strip">${set.labels.slice(0, 4).map((label) => shown(label, 'key', each)).join('')}</span>` : ''}
      </a></li>`).join('')}</ul>`
    : '<div class="empty"><p>No sets yet. Start one of your own, or put the starter sets back.</p></div>'}
    <details><summary>More</summary>
      <button type="button" class="btn" data-starter>Put back the starter sets</button>
      <p class="muted fine" style="margin-top: 8px">Adds the starter sets you no longer have, by name. Yours stay as they are.</p>
    </details>`;
  bar.innerHTML = `<a class="btn primary" href="#/print">${svg('printer')}Print</a><button type="button" class="btn" data-new-set>${svg('plus')}New set</button>`;
  bar.hidden = false;
}

function setPage(set) {
  document.title = `${set.name} · Tag Team`;
  const each = Math.min(296, (Math.min(app.clientWidth, 640) - 44) / 2);
  app.innerHTML = `
    <a class="link" href="#/">${svg('back')}Sets</a>
    <div class="top"><h1>${esc(set.name)}</h1><button type="button" class="btn small" data-rename>${svg('pencil')}Rename</button></div>
    <p class="muted">${set.labels.length ? `${count(set.labels.length, 'label')}. Tap one to change it.` : 'No labels here yet. Add the first one.'}</p>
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

const copySet = (set) => change(async () => {
  const { set: copy } = await api('/api/sets', { method: 'POST', json: { name: `${set.name} copy`.slice(0, 60), labels: set.labels, at: sets.indexOf(set) + 1 } });
  toast(`Copied ${set.name}`);
  location.hash = `#/set/${copy.id}`;
});

const deleteSet = (set) => change(async () => {
  const at = sets.indexOf(set);
  await api(`/api/sets/${set.id}`, { method: 'DELETE' });
  location.hash = '#/';
  toast(`Deleted ${set.name}`, {
    undo: () => change(async () => {
      await api('/api/sets', { method: 'POST', json: { name: set.name, labels: set.labels, at } });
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
  const draft = isNew ? { name: '', icon: 'tag', block, ground, pattern: 'words' } : { ...label };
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
    save(() => (isNew
      ? api(`/api/sets/${set.id}/labels`, { method: 'POST', json: draft })
      : api(`/api/labels/${label.id}`, { method: 'PUT', json: draft })), isNew ? `Added ${nameOf(draft)}` : 'Saved');
  };
  sheet.oninput = (event) => {
    const { id, value } = event.target;
    if (id === 'find') { $('icons').innerHTML = iconButtons(value); return; }
    if (id === 'name') draft.name = value;
    else if (id === 'block' || id === 'ground' || id === 'pattern') draft[id] = value;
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

const chosen = () => sets.flatMap((set) => set.labels.filter((label) => picked.has(label.id)));
const SHOW_PAGES = 3;

function printPage() {
  document.title = 'Print · Tag Team';
  const [, , only] = location.hash.split('/');
  // Coming from a set: that set is what's picked. Coming from the first page: whatever was picked before.
  if (only && setById(only)) {
    picked.clear();
    for (const label of setById(only).labels) picked.add(label.id);
    history.replaceState(null, '', '#/print');
  }
  const all = new Set(sets.flatMap((set) => set.labels.map((label) => label.id)));
  for (const id of picked) if (!all.has(id)) picked.delete(id);

  app.innerHTML = `
    <a class="link" href="#/">${svg('back')}Sets</a>
    <h1>Print</h1>
    <p class="muted">Letter paper, upright. Pick the kind of label, then what goes on it.</p>
    <fieldset><legend>Kind of label</legend>
      <div class="formats">${Object.entries(FORMATS).map(([key, f]) => `
        <label><input type="radio" name="format" value="${key}" ${key === print.format ? 'checked' : ''}><strong>${f.name}</strong><span class="muted fine">${f.size}, ${f.cols * f.rows} to a page</span></label>`).join('')}</div>
      <label class="check" id="qr-row" style="margin-top: 8px"><input type="checkbox" id="qr" ${print.qr ? 'checked' : ''}>Leave a box for a QR sticker</label>
      <label class="field" for="copies">Copies of each label</label>
      <input type="number" id="copies" min="1" max="40" step="1" inputmode="numeric" value="${print.copies}">
    </fieldset>
    <div class="head"><h2>What to print</h2><span class="row"><button type="button" class="btn small" data-all>All</button><button type="button" class="btn small" data-none>None</button></span></div>
    ${sets.filter((set) => set.labels.length).map((set) => `
      <details class="pick" data-set="${set.id}">
        <summary><input type="checkbox" data-whole="${set.id}" aria-label="All of ${esc(set.name)}"><strong>${esc(set.name)}</strong><span class="count"></span></summary>
        <div class="chips">${set.labels.map((label) => `<label><input type="checkbox" data-label="${label.id}" ${picked.has(label.id) ? 'checked' : ''}>${esc(nameOf(label))}</label>`).join('')}</div>
      </details>`).join('')}
    <h2 id="sum"></h2>
    <p class="muted fine">In the print window, choose Letter paper and 100% scale (not "Fit to page"). On the badge and key tag sheets, check the 1 in mark with a ruler before cutting. A PDF comes from the same window: choose "Save as PDF" as the printer.</p>
    <div id="pages"></div>`;
  bar.innerHTML = `<button type="button" class="btn primary" data-print>${svg('printer')}<span id="go">Print</span></button>`;
  bar.hidden = false;
  updatePrint();
}

function updatePrint() {
  localStorage.print = JSON.stringify(print);
  const f = FORMATS[print.format];
  $('qr-row').hidden = !f.qr;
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
  const labels = chosen();
  const sheets = pages(labels, print.format, print);
  const total = labels.length * print.copies;
  $('sum').textContent = labels.length ? `${count(total, 'label')} on ${count(sheets.length, 'page')}` : 'Nothing picked yet';
  $('go').textContent = sheets.length ? `Print ${count(sheets.length, 'page')}` : 'Print';
  bar.querySelector('[data-print]').disabled = !sheets.length;
  const z = Math.min(1, (Math.min(app.clientWidth, 640) - 34) / PAGE.w);
  $('pages').innerHTML = sheets.slice(0, SHOW_PAGES).map((html) => `<div class="shown paper" style="width: ${PAGE.w * z}px; height: ${PAGE.h * z}px"><span style="width: ${PAGE.w}px; height: ${PAGE.h}px; transform: scale(${z})">${html}</span></div>`).join('')
    + (sheets.length > SHOW_PAGES ? `<p class="muted center" style="margin-top: 12px">And ${count(sheets.length - SHOW_PAGES, 'more page')} like ${sheets.length - SHOW_PAGES === 1 ? 'this' : 'these'}.</p>` : '');
}

async function printNow() {
  const sheets = pages(chosen(), print.format, print);
  if (!sheets.length) return;
  $('print').innerHTML = sheets.map((html) => `<section>${html}</section>`).join('');
  await document.fonts.ready;
  window.print();
}
addEventListener('afterprint', () => { $('print').innerHTML = ''; });

// ---------- taps ----------

app.addEventListener('click', (event) => {
  const el = event.target.closest('button, input');
  if (!el) return;
  const [, page, id] = location.hash.split('/');
  const set = page === 'set' ? setById(id) : null;
  const d = el.dataset;
  if (d.retry !== undefined) render();
  else if (d.starter !== undefined) {
    change(async () => {
      const { added } = await api('/api/starter', { method: 'POST' });
      toast(added ? `Put back ${count(added, 'set')}` : 'You already have every starter set');
      render();
    });
  } else if (set && d.rename !== undefined) renameSet(set);
  else if (set && d.copySet !== undefined) copySet(set);
  else if (set && d.deleteSet !== undefined) deleteSet(set);
  else if (set && d.edit) editLabel(set, set.labels.find((label) => label.id === d.edit));
  else if (d.all !== undefined || d.none !== undefined) {
    picked.clear();
    if (d.all !== undefined) for (const s of sets) for (const label of s.labels) picked.add(label.id);
    updatePrint();
  }
});
app.addEventListener('change', (event) => {
  const el = event.target;
  if (el.name === 'format') print.format = el.value;
  else if (el.id === 'qr') print.qr = el.checked;
  else if (el.id === 'copies') { print.copies = Math.min(40, Math.max(1, Math.floor(el.value) || 1)); el.value = print.copies; }
  else if (el.dataset.label) el.checked ? picked.add(el.dataset.label) : picked.delete(el.dataset.label);
  else if (el.dataset.whole) for (const label of setById(el.dataset.whole).labels) el.checked ? picked.add(label.id) : picked.delete(label.id);
  else return;
  updatePrint();
});
bar.addEventListener('click', (event) => {
  const el = event.target.closest('button');
  if (!el) return;
  const [, page, id] = location.hash.split('/');
  if (el.dataset.newSet !== undefined) newSet();
  else if (el.dataset.add !== undefined && page === 'set' && setById(id)) editLabel(setById(id));
  else if (el.dataset.print !== undefined) printNow();
});
sheet.addEventListener('click', (event) => {
  if (event.target === sheet || event.target.closest('[data-close]')) sheet.close();
});

addEventListener('hashchange', render);
let resizing;
let width = innerWidth;
addEventListener('resize', () => {
  // The labels are drawn to fit the width, so draw them again when it changes (not when the keyboard opens).
  if (innerWidth === width || sheet.open) return;
  width = innerWidth;
  clearTimeout(resizing);
  resizing = setTimeout(render, 150);
});

const offline = () => { $('offline').hidden = navigator.onLine; };
addEventListener('online', offline);
addEventListener('offline', offline);
offline();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// The words are measured to fit, so the label font has to be there first.
await Promise.all([document.fonts.load('700 20px Poppins'), document.fonts.load('500 12px Poppins')]).catch(() => {});
render();
