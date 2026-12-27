// The bar chart used in every journal.
import { el } from './svg.js';

// An axis takes the largest value and returns { step, top, label }.

const STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 1200, 3000, 6000, 12000, 30000]; // minutes

/** For values in seconds: labelled in minutes or hours, one unit throughout. */
export function timeAxis(max) {
  const minutes = Math.max(max / 60, 1);
  const step = STEPS.find((s) => minutes / s <= 4) ?? Math.ceil(minutes / 4);
  const top = Math.ceil(minutes / step) * step;
  const inHours = step >= 30 && top >= 120;
  return { step: step * 60, top: top * 60, label: (sec) => (inHours ? `${sec / 3600} h` : `${sec / 60} min`) };
}

/** For plain numbers, in steps of 1, 2 or 5 times a power of ten. */
export function numberAxis(unit) {
  return (max) => {
    const rough = Math.max(max, 1) / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(1, [1, 2, 5, 10].find((n) => n * power >= rough) * power);
    return { step, top: Math.ceil(Math.max(max, 1) / step) * step, label: (v) => v.toLocaleString() + unit };
  };
}

export function drawBars(host, bars, { axis, title, shortLabel, describe }) {
  const width = Math.max(280, host.clientWidth);
  const height = 192;
  const box = { left: 44, right: 4, top: 26, bottom: 24 };
  const plotW = width - box.left - box.right;
  const plotH = height - box.top - box.bottom;

  const { step, top, label } = axis(Math.max(...bars.map((b) => b.value)));
  const y = (value) => box.top + plotH * (1 - value / top);

  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': title });
  for (let v = 0; v <= top; v += step) {
    svg.append(
      el('line', { class: 'grid', x1: box.left, x2: width - box.right, y1: y(v), y2: y(v) }),
      el('text', { x: box.left - 6, y: y(v) + 4, 'text-anchor': 'end' }, label(v)),
    );
  }

  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;

  const slot = plotW / bars.length;
  const barW = Math.min(28, Math.max(2, slot - 2));
  const labelEvery = Math.ceil(46 / slot);
  bars.forEach((bar, i) => {
    const middle = box.left + slot * (i + 0.5);
    const h = plotH * (bar.value / top);
    const r = Math.min(4, h, barW / 2);
    const [x0, x1, base] = [middle - barW / 2, middle + barW / 2, box.top + plotH];
    const hit = el('rect', { class: 'hit', x: box.left + slot * i, y: box.top, width: slot, height: plotH, tabindex: 0, role: 'img', 'aria-label': describe(bar) });
    const show = () => {
      tip.textContent = describe(bar);
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(width - half, Math.max(half, middle))}px`;
    };
    const hide = () => { tip.hidden = true; };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('focus', show);
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('blur', hide);
    const group = el('g', { class: 'slot' }, hit);
    if (h > 0) {
      group.append(el('path', { class: 'bar', 'pointer-events': 'none', d: `M${x0} ${base}V${base - h + r}Q${x0} ${base - h} ${x0 + r} ${base - h}H${x1 - r}Q${x1} ${base - h} ${x1} ${base - h + r}V${base}Z` }));
    }
    svg.append(group);
    // Label from the newest bar backwards, so today is always named.
    if ((bars.length - 1 - i) % labelEvery === 0) {
      svg.append(el('text', { x: middle, y: height - 6, 'text-anchor': i === bars.length - 1 && slot < 40 ? 'end' : 'middle' }, shortLabel(bar)));
    }
  });
  host.replaceChildren(svg, tip);
}
