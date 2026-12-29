// Draws labels and the pages they print on. Used by the page and by the tests, so nothing here touches the document
// except textWidth, which measures with a canvas when there is one.
// Everything is in CSS pixels at 96 to the inch: a letter page is 816 by 1056.
import { ICONS } from './icons.js';
import qrcode from './qr-lib.js';

export const PAGE = { w: 816, h: 1056 };
const FONT = 'font-family: Poppins, sans-serif';
const QR = { w: 102, h: 121 }; // 27 x 32 mm, for half of a 50 x 30 mm sticker (25 x 30 mm)

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- color ----------

export const isColor = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
export function luminance(hex) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const darker = (label) => (luminance(label.block) < luminance(label.ground) ? label.block : label.ground);

// Color pairs that read well together: the block behind the icon (and the words), then the ground of the label.
export const PAIRS = [
  ['#1E3A6E', '#FFC98F'], ['#0F5480', '#FFE58A'], ['#5A3A1E', '#C3E8B9'], ['#2B2B2B', '#FFB0A3'], ['#9C3412', '#BFE6F0'],
  ['#0B5C60', '#FFD0C2'], ['#54297D', '#FFDD66'], ['#9A1B55', '#BFEFD0'], ['#8E1C8A', '#CDF5AE'], ['#36420B', '#DDF26B'],
  ['#37474F', '#FFBE7A'], ['#7A4A00', '#D3CCFF'], ['#1F45C4', '#FFD8B5'], ['#1B1B3A', '#7FF0C8'], ['#B3131B', '#DFF1FF'],
  ['#4A3B00', '#FFE45C'], ['#0E4D2C', '#FFC2B5'], ['#3B3486', '#CDEFA6'], ['#7D2E68', '#FFD9A8'],
  ['#17324D', '#F5BE41'], ['#0E6163', '#F8C9B8'], ['#A93420', '#FBEFD5'], ['#6B2447', '#A8DADC'], ['#2F5233', '#CFE0B0'],
];

// ---------- QR codes ----------

// The address a label's QR code holds: its own, or else the template with the label's details filled in.
// {name}, {set} and {id} stand for the label's name, its set's name and its id. Empty when there is neither.
export function linkFor(label, setName, template) {
  const source = (label.link ?? '').trim() || (template ?? '').trim();
  const values = { name: label.name ?? '', set: setName ?? '', id: label.id ?? '' };
  return source.replace(/\{(name|set|id)\}/g, (_, key) => encodeURIComponent(values[key]));
}

const utf8 = new TextEncoder();
// A QR code as an SVG, `size` pixels square with its quiet edge included. Empty when the text is too long for one.
export function qrSvg(text, size) {
  let code;
  try {
    code = qrcode(0, 'M');
    code.addData(Array.from(utf8.encode(text), (byte) => String.fromCharCode(byte)).join(''), 'Byte');
    code.make();
  } catch { return ''; }
  const n = code.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (code.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" style="display: block; flex: none"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#ffffff"/><path d="${d}" fill="#000000"/></svg>`;
}

// ---------- words ----------

// Rough widths of Poppins Bold, in ems, for when there is no canvas to measure with.
function roughWidth(text) {
  let em = 0;
  for (const c of text) {
    em += " .,'!:;|iljI".includes(c) ? 0.3 : 'ftr-/()'.includes(c) ? 0.42 : 'mwMW'.includes(c) ? 0.95 : /[A-Z&]/.test(c) ? 0.72 : 0.63;
  }
  return em;
}
let ctx;
// How wide the text is in Poppins Bold, in ems.
export function textWidth(text) {
  if (ctx === undefined) {
    ctx = globalThis.document?.createElement('canvas').getContext('2d') ?? null;
    if (ctx) ctx.font = '700 100px Poppins, sans-serif';
  }
  return (ctx ? ctx.measureText(text).width / 100 : roughWidth(text)) - 0.02 * text.length;
}

// The lines to print a name on and the largest size they fit a box at: one line, or two when that prints larger.
export function fitWords(name, w, h, max) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: [], size: max };
  const options = [[words.join(' ')]];
  for (let i = 1; i < words.length; i++) options.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
  const sized = options.map((lines) => {
    const widest = Math.max(...lines.map(textWidth));
    return { lines, widest, size: Math.min(max, w / widest, h / (lines.length * 1.12)) };
  });
  // Of the ways to break it in two, the largest, then the most even. A second line has to earn its place.
  const [one, ...two] = sized;
  two.sort((a, b) => b.size - a.size || a.widest - b.widest);
  const best = two.length && two[0].size > one.size * 1.08 ? two[0] : one;
  return { lines: best.lines, size: Math.floor(best.size * 10) / 10 };
}

// ---------- patterns ----------

const BOTEH = 'M26,3C17,5 6,13 6,25C6,33 12,38 19,38C27,38 32,32 32,25C32,17 24,16 22,11C21,8 23,5 26,3Z';
function boteh(transform) {
  let dots = '';
  for (let k = 0; k < 8; k++) dots += `<circle cx="${(19 + 6.2 * Math.cos(k * Math.PI / 4)).toFixed(1)}" cy="${(26 + 6.2 * Math.sin(k * Math.PI / 4)).toFixed(1)}" r="1.1"/>`;
  return `<g transform="${transform}"><path d="${BOTEH}" fill="none" stroke="C" stroke-width="1.8"/><circle cx="19" cy="26" r="2.8"/>${dots}<circle cx="18" cy="14.5" r="1.3"/><circle cx="20.5" cy="10" r="1"/></g>`;
}
function flower(x, y, r) {
  let o = '';
  for (let k = 0; k < 5; k++) o += `<ellipse cx="${x}" cy="${y - r * 0.62}" rx="${r * 0.34}" ry="${r * 0.5}" transform="rotate(${72 * k} ${x} ${y})"/>`;
  return o;
}
function scallops() {
  let o = '';
  for (const cy of [36, 24, 12, 0, -12]) {
    for (const cx of (cy / 12) % 2 ? [12] : [0, 24]) {
      for (const r of [12, 8, 4]) o += `<path d="M${cx - r},${cy}a${r},${r} 0 0 1 ${2 * r},0" fill="none" stroke="C" stroke-width="1.3"/>`;
    }
  }
  return o;
}
function houndstooth() {
  const u = 2.6;
  let d = '';
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      if ((i + j) % 4 < 2 ? i < 4 : j < 4) d += `M${(i * u - 0.03).toFixed(2)},${(j * u - 0.03).toFixed(2)}h${(u + 0.06).toFixed(2)}v${(u + 0.06).toFixed(2)}h-${(u + 0.06).toFixed(2)}z`;
    }
  }
  return [8 * u, 8 * u, `<path d="${d}"/>`];
}
const HEX = 9;
const HEX_W = HEX * Math.sqrt(3);
// name: [tile width, tile height, what is drawn in a tile]. "C" stands for the color.
const TILES = {
  dots: [18, 18, '<circle cx="4.5" cy="4.5" r="3"/><circle cx="13.5" cy="13.5" r="3"/>'],
  gingham: [20, 20, '<rect width="10" height="20" fill-opacity=".55"/><rect width="20" height="10" fill-opacity=".55"/>'],
  chevron: [24, 16, '<path d="M-2,14L12,2L26,14M-2,30L12,18L26,30M-2,-2L12,-14L26,-2" fill="none" stroke="C" stroke-width="4"/>'],
  herringbone: [20, 10, '<path d="M0,10L10,0M0,20L10,10M0,0L10,-10M10,0L20,10M10,-10L20,0M10,10L20,20M0,5L5,0M0,15L10,5M10,5L20,15M15,0L20,5" fill="none" stroke="C" stroke-width="1.7"/><path d="M10,0V10M0,0V10M20,0V10" stroke="C" stroke-width="1"/>'],
  honeycomb: [HEX_W, 3 * HEX, `<path d="M${HEX_W / 2},0V${HEX / 2}L${HEX_W},${HEX}V${2 * HEX}L${HEX_W / 2},${2.5 * HEX}V${3 * HEX}M${HEX_W / 2},${HEX / 2}L0,${HEX}V${2 * HEX}L${HEX_W / 2},${2.5 * HEX}" fill="none" stroke="C" stroke-width="1.6"/>`],
  scallops: [24, 24, scallops()],
  houndstooth: houndstooth(),
  floral: [46, 46, flower(12, 12, 11) + flower(35, 35, 11) + flower(35, 11, 6) + flower(12, 35, 6)],
  paisley: [80, 82, boteh('translate(0,0)') + boteh('translate(78,40) scale(-1,1)') + boteh('translate(76,38) rotate(180) scale(.72) translate(4,2)') + boteh('translate(6,48) rotate(-20 19 20) scale(.68)') + '<circle cx="38" cy="42" r="1.6"/><circle cx="2" cy="42" r="1.6"/><circle cx="42" cy="4" r="1.6"/>'],
};
// What a label can have behind it, with the name the page shows.
export const PATTERNS = {
  words: 'Its own name', icons: 'Its own icon', dots: 'Polka dots', gingham: 'Gingham', chevron: 'Chevron', herringbone: 'Herringbone',
  honeycomb: 'Honeycomb', scallops: 'Scallops', houndstooth: 'Houndstooth', floral: 'Floral', paisley: 'Paisley', none: 'Plain',
};

const iconOf = (label) => ICONS[label.icon] ?? ICONS.tag;
let uid = 0;

// The pattern behind a block or a label: w by h, in one color, faint. `size` is the type size for "words";
// `scale` shrinks the tiles on small labels.
function texture(label, w, h, size, color, opacity, scale = 1) {
  let pattern = PATTERNS[label.pattern] ? label.pattern : 'words';
  if (pattern === 'words' && !label.name.trim()) pattern = 'dots';
  if (pattern === 'none') return '';
  const open = `<svg aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="position: absolute; left: 0; top: 0; pointer-events: none">`;
  if (pattern === 'words') {
    const word = label.name.trim().replace(/\s+/g, ' ').toUpperCase();
    const advance = (word.length + 2) * size * 0.74;
    const repeats = Math.floor((w * 1.3 + h * 0.4) / advance) + 2;
    const row = esc(Array(repeats).fill(word).join(' · '));
    let rows = '';
    for (let y = -w * 0.05, i = 0; y < h + w * 0.3; y += size * 1.45, i++) {
      rows += `<text x="${Math.round(-w * 0.12 - (i % 2) * advance / 2)}" y="${y.toFixed(1)}">${row}</text>`;
    }
    return `${open}<g transform="rotate(-14 ${w / 2} ${h / 2})" fill="${color}" fill-opacity="${opacity}" font-family="Poppins, sans-serif" font-weight="700" font-size="${size}" letter-spacing="${(size * 0.06).toFixed(2)}">${rows}</g></svg>`;
  }
  let [tw, th, body] = TILES[pattern] ?? [];
  if (pattern === 'icons') {
    const icon = iconOf(label);
    const s = 18 / (icon.box ?? 24);
    const path = `<path d="${icon.d}"/>`;
    [tw, th, body] = [44, 44, `<g transform="translate(2,2) rotate(-15 9 9) scale(${s})">${path}</g><g transform="translate(24,24) rotate(15 9 9) scale(${s})">${path}</g>`];
  }
  const id = `tx${++uid}`;
  return `${open}<defs><pattern id="${id}" width="${tw}" height="${th}" patternUnits="userSpaceOnUse" patternTransform="scale(${scale})" fill="${color}">${body.replaceAll('"C"', `"${color}"`)}</pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})" opacity="${Math.min(1, opacity * 1.35).toFixed(2)}"/></svg>`;
}

// ---------- the parts of a label ----------

const box = (x, y, w, h) => `position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px`;

function block(label, x, y, w, h, radius, iconSize, textSize, scale) {
  const icon = iconOf(label);
  return `<div style="${box(x, y, w, h)}; border-radius: ${radius}px; overflow: hidden; background: ${label.block}; display: flex; align-items: center; justify-content: center">`
    + texture(label, w, h, textSize, label.ground, 0.2, scale)
    + `<svg aria-hidden="true" width="${iconSize}" height="${iconSize}" viewBox="0 0 ${icon.box ?? 24} ${icon.box ?? 24}" fill="${label.ground}" style="position: relative; flex-shrink: 0"><path d="${icon.d}"/></svg></div>`;
}
function words(label, x, y, w, h, max, pad) {
  const { lines, size } = fitWords(label.name, w - 2 * pad, h - 2 * pad, max);
  return `<div style="${box(x, y, w, h)}; display: flex; align-items: center; justify-content: center"><div style="margin: 0; text-align: center; white-space: nowrap; font-size: ${size}px; line-height: 1.12; font-weight: 700; letter-spacing: -0.02em; color: ${label.block}">${lines.map(esc).join('<br>')}</div></div>`;
}
// Where the QR code goes: the code itself when the label has an address and codes are printed, or else a dashed box
// to put a sticker in.
function qrBox(x, y, label, mode) {
  if (mode === 'code') return `<div style="${box(x, y, QR.w, QR.h)}; border-radius: 6px; background: #ffffff; display: flex; align-items: center; justify-content: center">${qrSvg(label.url, QR.w - 6)}</div>`;
  return `<div style="${box(x, y, QR.w, QR.h)}; box-sizing: border-box; border: 1.5px dashed ${darker(label)}; border-radius: 6px; background: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 500; color: #595959">QR code</div>`;
}
// On the large labels the code sits in a white tile in a corner.
const qrTile = (label, x, y, size) => `<div style="${box(x, y, size, size)}; border-radius: ${Math.round(size / 12)}px; overflow: hidden; background: #ffffff; display: flex; align-items: center; justify-content: center">${qrSvg(label.url, size - 4)}</div>`;
const writeBox = (x, y, w, h, radius = 8) => `<div style="${box(x, y, w, h)}; border-radius: ${radius}px; background: #ffffff"></div>`;
const strip = (label, x, y, w, h, radius, scale) => `<div style="${box(x, y, w, h)}; border-radius: ${radius}px; overflow: hidden; background: ${label.block}">${texture(label, w, h, 6.5, label.ground, 0.24, scale)}</div>`;

// What goes on each shape of label. A label with no name is one to write on.
const INSIDE = {
  wide(label, w, h, { qr }) {
    if (!label.name.trim()) return qr ? writeBox(9, (h - QR.h) / 2, w - QR.w - 27, QR.h) + qrBox(w - QR.w - 9, (h - QR.h) / 2, label, qr) : writeBox(9, 9, w - 18, h - 18);
    if (qr) return block(label, 6, 6, w - QR.w - 24, 92, 10, 70, 11) + words(label, 0, 98, w - QR.w - 12, h - 98, 29, 8) + qrBox(w - QR.w - 9, (h - QR.h) / 2, label, qr);
    return block(label, 6, 6, 122, h - 12, 10, 92, 11) + words(label, 128, 0, w - 128, h, 29, 8);
  },
  tall(label, w, h, { qr }) {
    if (!label.name.trim()) return qr ? writeBox(9, 9, w - 18, h - QR.h - 27) + qrBox((w - QR.w) / 2, h - QR.h - 9, label, qr) : writeBox(9, 9, w - 18, h - 18);
    if (qr) return block(label, 6, 6, w - 12, 88, 10, 68, 11) + words(label, 0, 94, w, 70, 27, 6) + qrBox((w - QR.w) / 2, h - QR.h - 9, label, qr);
    return block(label, 6, 6, w - 12, 190, 10, 132, 12) + words(label, 0, 196, w, h - 196, 31, 8);
  },
  key(label, w, h) {
    if (!label.name.trim()) return strip(label, 3, 3, 24, h - 6, 5, 0.6) + writeBox(30, 3, w - 33, h - 6, 5);
    return block(label, 3, 3, 54, h - 6, 5, 42, 6.5, 0.6) + words(label, 57, 0, w - 57, h, 16.5, 4);
  },
  // Half a page, on its side: the block on the left, the words beside it.
  half(label, w, h, { qr }) {
    if (!label.name.trim()) return writeBox(18, 18, w - 36, h - 36, 16) + (qr ? qrTile(label, w - 144, h - 144, 112) : '');
    return block(label, 16, 16, 300, h - 32, 22, 230, 24) + words(label, 316, 0, w - 316, h, 80, 22) + (qr ? qrTile(label, 204, h - 128, 100) : '');
  },
  // A quarter of a page, upright: the block on top, the words under it.
  quarter(label, w, h, { qr }) {
    if (!label.name.trim()) return writeBox(16, 16, w - 32, h - 32, 14) + (qr ? qrTile(label, w - 128, h - 128, 100) : '');
    return block(label, 12, 12, w - 24, 290, 20, 210, 20) + words(label, 0, 302, w, h - 302, 58, 16) + (qr ? qrTile(label, w - 114, 200, 92) : '');
  },
  full(label, w, h, { qr }) {
    if (!label.name.trim()) return writeBox(24, 24, w - 48, h - 48, 20) + (qr ? qrTile(label, w - 210, h - 210, 160) : '');
    return block(label, 24, 24, w - 48, 590, 20, 440, 34) + words(label, 0, 614, w, h - 614, 160, 28) + (qr ? qrTile(label, w - 194, 444, 150) : '');
  },
};

// What a label gets for a QR code on this kind of sheet: 'code' (printed, when the label has an address), 'box'
// (a place for a sticker) or '' (nothing). true is an older way to say 'box'.
function qrMode(f, label, options = {}) {
  const want = options.qr === true ? 'box' : options.qr;
  if (want === 'code') return f.code && label.url ? 'code' : '';
  return want === 'box' && f.box ? 'box' : '';
}

function card(label, shape, x, y, w, h, radius, options = {}) {
  const small = shape === 'key';
  return `<div style="${box(x, y, w, h)}; border-radius: ${radius}px; overflow: hidden; background: ${label.ground}; ${FONT}">`
    + texture(label, w, h, { full: 34, half: 24, quarter: 20, key: 6.5 }[shape] ?? 11, label.block, small ? 0.12 : 0.11, small ? 0.6 : 1)
    + INSIDE[shape](label, w, h, options) + '</div>';
}

// ---------- kinds of sheet ----------

// cell: what each label takes up on the page, cut lines included. inset: from the cut line to the label.
export const FORMATS = {
  wide: { name: 'Badge, wide', size: '3.25 × 2 in', shape: 'wide', cell: [312, 192], cols: 2, rows: 5, inset: 8, radius: 16, box: true, code: true, note: 'Wide badges, 3.25 × 2 in.' },
  tall: { name: 'Badge, tall', size: '2 × 3.25 in', shape: 'tall', cell: [312, 192], cols: 2, rows: 5, inset: 8, radius: 16, box: true, code: true, turned: true, note: 'Tall badges, 2 × 3.25 in.' },
  key: { name: 'Key tag', size: '1.7 × 0.93 in', shape: 'key', cell: [163.2, 89.28], cols: 4, rows: 10, inset: 4, radius: 8, note: 'Key tag inserts, 1.7 × 0.93 in.' },
  fold: { name: 'Key tag, fold-over', size: '1.7 × 0.93 in folded', shape: 'key', cell: [163.2, 178.56], cols: 4, rows: 5, inset: 4, radius: 8, fold: true, code: true, note: 'Key tags, 1.7 × 0.93 in folded. Cut on dashes, fold on dots.' },
  quarter: { name: 'Quarter page', size: '3.75 × 5 in', shape: 'quarter', cell: [360, 480], cols: 2, rows: 2, inset: 12, radius: 24, code: true, note: 'Quarter pages, 3.75 × 5 in.' },
  half: { name: 'Half page', size: '7.5 × 5 in', shape: 'half', cell: [720, 480], cols: 1, rows: 2, inset: 12, radius: 28, code: true, note: 'Half pages, 7.5 × 5 in.' },
  full: { name: 'Full page', size: '7.5 × 10 in', shape: 'full', cols: 1, rows: 1, code: true },
};

// One label on its own, for looking at on screen: { html, w, h }.
export function preview(label, format = 'wide', options = {}) {
  const f = FORMATS[format];
  const qr = qrMode(f, label, options);
  if (f.shape === 'full') return { html: card(label, 'full', 0, 0, 672, 912, 36, { qr }), w: 672, h: 912 };
  let [w, h] = [f.cell[0] - 2 * f.inset, (f.fold ? f.cell[1] / 2 : f.cell[1]) - 2 * f.inset];
  if (f.turned) [w, h] = [h, w];
  return { html: card(label, f.shape, 0, 0, w, h, f.radius, { qr }), w, h };
}

const sheetOpen = `<div style="position: relative; width: ${PAGE.w}px; height: ${PAGE.h}px; overflow: hidden; background: #ffffff; ${FONT}">\n`;

function fullPage(label, options) {
  return sheetOpen
    + `<svg aria-hidden="true" width="${PAGE.w}" height="${PAGE.h}" viewBox="0 0 ${PAGE.w} ${PAGE.h}" style="position: absolute; left: 0; top: 0; pointer-events: none"><rect x="48" y="48" width="720" height="960" fill="none" stroke="#a3a3a3" stroke-width="1" stroke-dasharray="8 6"/></svg>\n`
    + card(label, 'full', 72, 72, 672, 912, 36, { qr: qrMode(FORMATS.full, label, options) }) + '</div>';
}

function gridPage(labels, f, options) {
  const [cw, ch] = f.cell;
  const rows = Math.ceil(labels.length / f.cols);
  const W = cw * f.cols;
  const left = (PAGE.w - W) / 2;
  const top = (PAGE.h - ch * f.rows) / 2 + 6;
  const boxes = f.box && (options.qr === true || options.qr === 'box');
  let o = sheetOpen
    + `<div style="${box(left, top - 22, W, 16)}; font-size: 12px; line-height: 16px; font-weight: 500; color: #595959; display: flex; justify-content: space-between"><span>${f.note}${boxes ? ' QR box fits 25 × 30 mm.' : ''} Print at 100%.</span><span style="display: flex; align-items: center; gap: 6px"><span>1 in</span><span style="display: block; width: 96px; height: 7px; box-sizing: border-box; border: 1px solid #595959; border-top: 0"></span></span></div>\n`;
  let folds = '';
  labels.forEach((label, i) => {
    const qr = qrMode(f, label, options);
    const x = left + cw * (i % f.cols);
    let y = top + ch * Math.floor(i / f.cols);
    let half = ch;
    if (f.fold) {
      // The half that folds behind: a place for a QR sticker, upside down so it reads right once folded.
      half = ch / 2;
      o += qr === 'code'
        ? `<div style="${box(x + (cw - 113) / 2, y + 3, 113, 83)}; display: flex; align-items: center; justify-content: center; transform: rotate(180deg)">${qrSvg(label.url, 81)}</div>\n`
        : `<div style="${box(x + (cw - 113) / 2, y + 3, 113, 83)}; box-sizing: border-box; border: 1px dashed ${darker(label)}; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 500; color: #595959; transform: rotate(180deg)">QR code</div>\n`;
      y += half;
      folds += `<line x1="${x + 3}" y1="${y}" x2="${x + cw - 3}" y2="${y}"/>`;
    }
    const w = cw - 2 * f.inset;
    const h = half - 2 * f.inset;
    if (f.turned) {
      // An upright badge drawn at its true size and turned on its side, so the page can stay upright.
      o += `<div style="${box(0, 0, h, w)}; transform-origin: 0 0; transform: translate(${x + f.inset}px, ${y + f.inset + h}px) rotate(-90deg)">${card(label, f.shape, 0, 0, h, w, f.radius, { qr })}</div>\n`;
    } else {
      o += card(label, f.shape, x + f.inset, y + f.inset, w, h, f.radius, { qr }) + '\n';
    }
  });
  let cuts = '';
  for (let c = 0; c <= f.cols; c++) cuts += `<line x1="${left + cw * c}" y1="${top}" x2="${left + cw * c}" y2="${top + ch * rows}"/>`;
  for (let r = 0; r <= rows; r++) cuts += `<line x1="${left}" y1="${top + ch * r}" x2="${left + W}" y2="${top + ch * r}"/>`;
  o += `<svg aria-hidden="true" width="${PAGE.w}" height="${PAGE.h}" viewBox="0 0 ${PAGE.w} ${PAGE.h}" style="position: absolute; left: 0; top: 0; pointer-events: none"><g stroke="#a3a3a3" stroke-width="1" stroke-dasharray="5 4">${cuts}</g><g stroke="#404040" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="0 5">${folds}</g></svg>\n</div>`;
  return o;
}

// The pages to print these labels on, each a letter page of HTML. options: { qr, copies }, where qr is 'box' for a
// place to put a QR sticker or 'code' to print the code of each label that has a `url`.
export function pages(labels, format, options = {}) {
  const f = FORMATS[format];
  const copies = Math.min(40, Math.max(1, Math.floor(options.copies) || 1));
  const all = labels.flatMap((label) => Array(copies).fill(label));
  if (f.shape === 'full') return all.map((label) => fullPage(label, options));
  const per = f.cols * f.rows;
  const out = [];
  for (let i = 0; i < all.length; i += per) out.push(gridPage(all.slice(i, i + per), f, options));
  return out;
}
