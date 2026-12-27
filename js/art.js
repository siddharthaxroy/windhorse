// The timer ring and scenery. Every theme's drawing is always present;
// css/style.css shows the one that belongs to the current theme.
// This file draws "dusk" and "paper"; js/paintings.js draws the other two.
import { el } from './svg.js';
import { blossomRing, laurelRing, paintings } from './paintings.js';

// Repeatable "randomness", so the brush stroke looks the same every time.
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const PETALS = 36;

function mandala() {
  const petal = (inner, outer, width) => {
    const mid = (inner + outer) / 2;
    return `M0 ${-inner} C${width} ${-mid} ${width * 0.8} ${-outer + 3} 0 ${-outer} C${-width * 0.8} ${-outer + 3} ${-width} ${-mid} 0 ${-inner}Z`;
  };
  const around = (n, make) => Array.from({ length: n }, (_, i) => make((i * 360) / n, i));
  return el('svg', { viewBox: '-100 -100 200 200', class: 'art-dusk' },
    ...around(18, (a) => el('path', { class: 'thin', d: petal(82, 99, 9), transform: `rotate(${a + 10})` })),
    ...around(PETALS, (a) => el('path', { class: 'petal', d: petal(71, 88, 4.6), transform: `rotate(${a + 5})` })),
    el('circle', { class: 'thin', r: 69 }),
    el('g', { class: 'beads' }, ...around(72, (a) => el('circle', { r: 0.7, cy: -66, transform: `rotate(${a})` }))),
    el('circle', { class: 'thin', r: 63 }),
  );
}

function enso() {
  const random = seeded(108);
  const start = -100; // degrees: a little left of the top
  const sweep = 338; // the circle is left open, as is customary
  const bristles = Array.from({ length: 34 }, (_, i) => {
    const offset = (i / 33 - 0.5) * 15;
    const from = start + random() * 5;
    // Outer bristles lift off early, giving the dry end of the stroke.
    const to = start + sweep - random() * (10 + Math.abs(offset) * 9);
    const wobble = random() * 6;
    let d = '';
    for (let a = from; a <= to; a += 4) {
      const t = (a - start) / sweep;
      const r = 80 + offset * (1.1 - 0.6 * t) + Math.sin(a / 40 + wobble) * 0.7 - 2.5 * t;
      const rad = (a * Math.PI) / 180;
      d += `${d ? 'L' : 'M'}${(r * Math.cos(rad)).toFixed(2)} ${(r * Math.sin(rad)).toFixed(2)}`;
    }
    return el('path', { class: 'bristle', d, 'stroke-width': (0.4 + random() * 0.9).toFixed(2), opacity: (0.45 + random() * 0.55).toFixed(2) });
  });
  const reveal = el('circle', { class: 'reveal', r: 80, pathLength: 360, transform: `rotate(${start - 2})` });
  return el('svg', { viewBox: '-100 -100 200 200', class: 'art-paper' },
    el('mask', { id: 'brush', maskUnits: 'userSpaceOnUse', x: -100, y: -100, width: 200, height: 200 }, reveal),
    el('circle', { class: 'enso-ghost', r: 79, pathLength: 360, 'stroke-dasharray': `${sweep} 360`, transform: `rotate(${start})`, 'stroke-linecap': 'round', opacity: 0.5 }),
    el('g', { mask: 'url(#brush)' }, ...bristles),
  );
}

/** Draws the ring and returns a function that sets progress from 0 to 1. */
export function createRing(host) {
  host.append(mandala(), enso(), blossomRing(), laurelRing());
  const rings = [...host.querySelectorAll('svg')].map((svg) => [...svg.querySelectorAll('.petal')]);
  const reveal = host.querySelector('.reveal');
  return (progress) => {
    for (const petals of rings) petals.forEach((p, i) => p.classList.toggle('lit', i < Math.round(progress * petals.length)));
    reveal.setAttribute('stroke-dasharray', `${progress * 345} 720`);
  };
}

function prayerFlags() {
  // Strands hang side by side; on a phone only the middle one is in view.
  const svg = el('svg', { viewBox: '0 0 400 60', class: 'top art-dusk', preserveAspectRatio: 'xMidYMin meet' });
  const sag = (x) => 6 + 26 * (1 - ((x - 200) / 200) ** 2);
  let cord = 'M0 6';
  for (let x = 10; x <= 400; x += 10) cord += `L${x} ${sag(x).toFixed(1)}`;
  for (const shift of [0, -400, 400, -800, 800]) {
    const strand = el('g', { transform: `translate(${shift})` }, el('path', { class: 'cord', d: cord }));
    for (let i = 0; i < 20; i++) {
      const x = 5 + i * 20;
      const [y1, y2] = [sag(x), sag(x + 14)];
      strand.append(el('path', { class: `flag-${i % 5}`, opacity: 0.75, d: `M${x} ${y1}L${x + 14} ${y2}L${x + 13} ${y2 + 14}Q${x + 7} ${y1 + 17} ${x + 1} ${y1 + 14}Z` }));
    }
    svg.append(strand);
  }
  return svg;
}

function mountains() {
  return el('svg', { viewBox: '0 0 400 160', class: 'bottom art-dusk', preserveAspectRatio: 'none' },
    el('path', { class: 'mount-far', d: 'M0 90L45 55L80 78L135 18L185 70L225 42L275 84L325 30L400 88V160H0Z' }),
    el('path', { class: 'snow', d: 'M135 18L117 38L127 35L134 43L142 34L153 37ZM325 30L309 47L318 45L325 52L333 44L342 43Z' }),
    el('path', { class: 'mount-mid', d: 'M0 118L60 84L110 112L170 76L240 116L300 82L350 108L400 92V160H0Z' }),
    el('path', { class: 'mount-near', d: 'M0 140Q60 116 130 136T260 132T400 126V160H0Z' }),
  );
}

function sandGarden() {
  const svg = el('svg', { viewBox: '0 0 400 160', class: 'bottom art-paper', preserveAspectRatio: 'xMidYMax slice' });
  // Raked lines that bend around the stones.
  for (let y = 44; y < 170; y += 9) {
    let d = '';
    for (let x = 0; x <= 400; x += 8) {
      const bend = (cx, cy, size) => {
        const away = Math.exp(-(((x - cx) / size) ** 2)) * Math.exp(-Math.abs(y - cy) / 26);
        return (y < cy ? -1 : 1) * away * 17;
      };
      d += `${d ? 'L' : 'M'}${x} ${(y + bend(312, 104, 36) + bend(92, 128, 24)).toFixed(1)}`;
    }
    svg.append(el('path', { class: 'sand', d }));
  }
  svg.append(
    el('ellipse', { class: 'moss', cx: 312, cy: 113, rx: 37, ry: 8 }),
    el('path', { class: 'stone-a', d: 'M280 112Q282 86 304 82Q332 78 342 102Q345 112 338 113Z' }),
    el('path', { class: 'stone-b', d: 'M325 113Q328 98 341 100Q352 103 351 113Z' }),
    el('path', { class: 'stone-b', d: 'M74 132Q77 117 93 117Q109 118 110 132Z' }),
  );
  return svg;
}

export function drawBackdrop(host) {
  host.append(prayerFlags(), mountains(), sandGarden(), ...paintings());
}
