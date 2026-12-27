// Small building blocks shared by every section of the app.
import { drawBars } from './chart.js';

export const $ = (id) => document.getElementById(id);

export function make(tag, text = '', props = {}) {
  const node = Object.assign(document.createElement(tag), props);
  node.textContent = text;
  return node;
}

export function clockText(totalSec) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = String(totalSec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function duration(sec) {
  if (sec === 0) return '0 min';
  if (sec < 60) return `${Math.round(sec)} s`;
  const minutes = Math.floor(sec / 60);
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
}

export const number = (x, digits = 0) => x.toLocaleString(undefined, { maximumFractionDigits: digits });
export const plural = (n, word) => `${number(n)} ${word}${n === 1 ? '' : 's'}`;

/** Show a stored "YYYY-MM[-DD]" without any time-zone shift. */
export const showDay = (key, options) =>
  new Date(`${key.padEnd(10, '-01')}T00:00:00Z`).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });
export const fullDay = (day) => showDay(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export function chips(host, entries, isOn, onPick) {
  host.replaceChildren(...entries.map(([value, label]) => {
    const button = make('button', label, { type: 'button' });
    button.setAttribute('aria-pressed', String(isOn(value)));
    button.addEventListener('click', () => onPick(value));
    return button;
  }));
}

/** Ask something. buttons: [[value, label, primary?]]. Resolves to { value, note }. */
export function ask(text, buttons, note = null) {
  const dialog = $('dialog');
  $('dialog-text').textContent = text;
  $('dialog-note').hidden = note === null;
  $('dialog-note').value = note ?? '';
  return new Promise((resolve) => {
    $('dialog-buttons').replaceChildren(...buttons.map(([value, label, primary]) => {
      const button = make('button', label, { type: 'button', className: primary ? 'btn primary' : 'btn' });
      button.addEventListener('click', () => dialog.close(value));
      return button;
    }));
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve({ value: dialog.returnValue, note: $('dialog-note').value }), { once: true });
    dialog.showModal();
  });
}

/** tiles: [[label, value]] */
export function drawTiles(host, tiles) {
  host.replaceChildren(...tiles.map(([label, value]) => {
    const box = make('div');
    box.append(make('dt', label), make('dd', value));
    return box;
  }));
}

export function fillTable(table, headings, rows) {
  table.replaceChildren();
  table.createTHead().insertRow().append(...headings.map((h) => make('th', h, { scope: 'col' })));
  const body = table.createTBody();
  for (const row of rows) body.insertRow().append(...row.map((cell) => make('td', cell)));
}

/** The bar chart with its heading and table. `prefix` finds the elements. */
export function drawChart(prefix, { unit, bars }, { period, heading, axis, format, counted }) {
  const short = { day: period === '7d' ? { weekday: 'short' } : { day: 'numeric', month: 'short' }, month: { month: 'short' }, year: { year: 'numeric' } }[unit];
  const long = { day: { weekday: 'short', day: 'numeric', month: 'short' }, month: { month: 'long', year: 'numeric' }, year: { year: 'numeric' } }[unit];
  $(`${prefix}chart-title`).textContent = `${heading} per ${unit}`;
  drawBars($(`${prefix}chart`), bars, {
    axis,
    title: heading,
    shortLabel: (b) => showDay(b.key, short),
    describe: (b) => `${showDay(b.key, long)}: ${format(b.value)}, ${plural(b.count, counted)}`,
  });
  fillTable($(`${prefix}chart-table`), [unit[0].toUpperCase() + unit.slice(1), heading, `${counted[0].toUpperCase()}${counted.slice(1)}s`],
    bars.filter((b) => b.count).reverse().map((b) => [showDay(b.key, long), format(b.value), number(b.count)]));
}

/** A list of tappable entries. describe(item) gives { left, right, below }. */
export function drawEntries(host, items, describe, onOpen) {
  host.replaceChildren(...items.map((item) => {
    const { left, right, below } = describe(item);
    const button = make('button', '', { type: 'button' });
    button.append(make('span', left), make('span', right));
    if (below) button.append(make('span', below, { className: 'note' }));
    button.addEventListener('click', () => onOpen(item));
    const row = make('li');
    row.append(button);
    return row;
  }));
}

export function download(name, csv) {
  const link = make('a', '', { download: name });
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
