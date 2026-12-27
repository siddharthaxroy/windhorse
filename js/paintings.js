// Artwork inspired by two traditions, all drawn in code:
//   "wave"   - Japanese woodblock prints: Mount Fuji, a great wave, cherry blossom
//   "fresco" - Italian Renaissance painting: a loggia, Tuscan hills, laurel, gold
// Also here: the painted cards on the home screen and the page borders.
import { el } from './svg.js';

const path = (cls, d, more = {}) => el('path', { class: cls, d, ...more });
const circle = (cls, cx, cy, r, more = {}) => el('circle', { class: cls, cx, cy, r, ...more });
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const xy = (points) => points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

// ---------- Great Wave ----------

function blossom(x, y, r, attributes = {}) {
  const petal = `M0 0C${-r * 0.75} ${-r * 0.35} ${-r * 0.55} ${-r} ${-r * 0.14} ${-r}L0 ${-r * 0.82}L${r * 0.14} ${-r}C${r * 0.55} ${-r} ${r * 0.75} ${-r * 0.35} 0 0Z`;
  return el('g', { class: 'blossom', transform: `translate(${x} ${y})`, ...attributes },
    ...times(5, (i) => el('path', { d: petal, transform: `rotate(${i * 72})` })),
    circle('stamen', 0, 0, r * 0.2));
}

/** Timer ring: 24 blossoms around a faint rising sun. */
export function blossomRing() {
  return el('svg', { viewBox: '-100 -100 200 200', class: 'art-wave' },
    circle('sun-wash', 0, 0, 64),
    circle('thin', 0, 0, 64),
    circle('twig', 0, 0, 82),
    ...times(24, (i) => el('g', { class: 'petal', transform: `rotate(${i * 15 + 7.5}) translate(0 -82)` },
      blossom(0, 0, i % 2 ? 9 : 11, { transform: `rotate(${i * 31})` }))));
}

function greatWave() {
  const foam = [[36, 62, 7], [48, 49, 8], [61, 37, 9], [76, 27, 9], [92, 20, 10], [109, 17, 10], [126, 18, 10], [142, 23, 10], [156, 31, 9], [167, 41, 9], [174, 53, 8], [176, 65, 6], [167, 60, 6], [158, 52, 6], [150, 57, 4], [169, 74, 4], [179, 78, 3], [160, 68, 3], [186, 66, 3], [190, 50, 2.5], [184, 37, 3], [172, 88, 2]];
  const swell = (y, height, length, shift) => {
    let d = `M-520 ${y}`;
    for (let x = -520 + shift; x < 920; x += length) d += `Q${x + length * 0.3} ${y - height * 2} ${x + length * 0.62} ${y - height * 0.3}T${x + length} ${y}`;
    return `${d}V210H-520Z`;
  };
  return el('svg', { viewBox: '0 0 400 200', class: 'bottom art-wave', preserveAspectRatio: 'xMidYMax meet' },
    // Fuji, far away.
    el('g', { class: 'fuji-far' }, path('fuji', 'M208 142Q262 118 284 80Q289 76 294 80Q316 118 372 142Z'),
    path('fuji-snow', 'M268 104Q278 92 284 80Q289 76 294 80Q300 92 310 104L302 100L297 108L290 99L283 109L277 100Z')),
    path('sea-far', swell(146, 5, 90, 0)),
    // The great wave, its lines and its foam.
    el('g', { class: 'wave-near' },
    path('sea-mid', 'M-820 210V150Q-300 128 -150 146Q-40 150 10 98C32 66 56 24 108 16C150 12 180 34 178 66C166 48 146 46 134 60C118 80 132 116 172 134C230 156 300 150 400 146Q650 138 1220 150V210Z'),
    ...[[0, 0], [10, 13], [19, 27], [27, 42]].map(([dx, dy]) => path('sea-line', `M${2 + dx} ${118 + dy * 0.7}C${36 + dx * 0.8} ${70 + dy} ${64 + dx * 0.6} ${34 + dy} ${112 + dx * 0.3} ${28 + dy}`)),
    path('sea-line', 'M122 62C112 92 130 122 170 140M112 60C98 96 118 130 158 148'),
    ...foam.map(([x, y, r]) => circle('foam', x, y, r))),
    path('sea-near', swell(176, 9, 120, -40)),
    ...times(12, (i) => circle('foam', -520 + i * 120 + 34, 166 + (i % 3) * 2, 3 + (i % 2))),
    path('sea-deep', swell(194, 7, 100, 20)));
}

function cherryBranch() {
  const flowers = [[388, 14, 10], [366, 26, 11], [343, 22, 8], [334, 41, 11], [309, 44, 9], [296, 60, 10], [270, 60, 7], [356, 50, 8], [348, 66, 6], [318, 70, 6], [256, 70, 5]];
  return el('svg', { viewBox: '0 0 400 88', class: 'top art-wave', preserveAspectRatio: 'xMaxYMin meet' },
    path('bough', 'M412 -6C390 14 366 24 340 32C312 42 292 54 262 62C284 58 312 52 342 42C372 34 396 26 412 16Z'),
    path('bough-thin', 'M366 28Q358 44 350 62M324 46Q322 58 318 68M296 56Q276 54 254 70M356 27Q350 20 340 20'),
    ...flowers.map(([x, y, r], i) => blossom(x, y, r, { transform: `translate(${x} ${y}) rotate(${i * 40})` })),
    el('g', { class: 'drifting' }, ...times(7, (i) => path('fall', 'M0 0C-6 -3 -5 -9 0 -9C5 -9 6 -3 0 0Z', { transform: `translate(${392 - i * 44} ${30 + (i % 3) * 14})` })).map((p) => el('g', { class: 'faller' }, p))));
}

/** Gold mist bands, and a title cartouche reading "wind horse". */
function goldMist() {
  const band = (x, y, w, h) => el('rect', { class: 'mist', x, y, width: w, height: h, rx: h / 2 });
  const label = (character, y) => {
    const t = el('text', { class: 'cartouche-text', x: 31, y, 'text-anchor': 'middle' });
    t.textContent = character;
    return t;
  };
  return el('svg', { viewBox: '0 0 400 88', class: 'top art-wave', preserveAspectRatio: 'xMinYMin meet' },
    band(-60, 104, 150, 13), band(-60, 115, 96, 11), band(-60, 330, 80, 12), band(-60, 340, 120, 11),
    el('rect', { class: 'cartouche', x: 18, y: 14, width: 26, height: 52 }),
    label('風', 36), label('馬', 58));
}

// ---------- Florentine fresco ----------

/** Timer ring: a laurel wreath whose leaves turn to gold, inside a halo. */
export function laurelRing() {
  const leaf = 'M0 0C6 -5 6 -14 0 -21C-6 -14 -6 -5 0 0Z';
  return el('svg', { viewBox: '-100 -100 200 200', class: 'art-fresco' },
    el('g', { class: 'halo' }, ...times(72, (i) => el('line', { y1: -91, y2: i % 2 ? -95 : -100, transform: `rotate(${i * 5})` }))),
    circle('twig', 0, 0, 78),
    ...times(18, (i) => i).flatMap((i) => [30, -32].map((tilt, j) =>
      path('petal', leaf, { transform: `rotate(${i * 20 + j * 10}) translate(0 -78) rotate(${90 - tilt})` }))),
    circle('thin', 0, 0, 64),
    el('g', { class: 'beads' }, ...times(60, (i) => el('circle', { r: 0.8, cy: -61, transform: `rotate(${i * 6})` }))));
}

const cypress = (cls, x, y, h) => path(cls, `M${x} ${y}C${x - h * 0.17} ${y - h * 0.15} ${x - h * 0.13} ${y - h * 0.6} ${x} ${y - h}C${x + h * 0.13} ${y - h * 0.6} ${x + h * 0.17} ${y - h * 0.15} ${x} ${y}Z`);

function tuscany() {
  // The floor obeys one-point perspective: every line meets at one spot.
  const [vx, vy] = [200, 70];
  const rows = [168, 175, 185, 204];
  const at = (k, y) => [vx + k * 34 * ((y - vy) / 100), y];
  const tiles = [];
  for (let r = 0; r < 3; r++) {
    for (let k = -22; k < 22; k++) {
      if ((k + r) % 2) continue;
      tiles.push(path('tile', `M${xy([at(k, rows[r]), at(k + 1, rows[r]), at(k + 1, rows[r + 1]), at(k, rows[r + 1])])}Z`));
    }
  }
  return el('svg', { viewBox: '0 0 400 200', class: 'bottom art-fresco', preserveAspectRatio: 'xMidYMax meet' },
    // Hills grow bluer with distance, as Leonardo advised.
    path('hill-1', 'M-520 90Q-420 40 -320 74T-120 56Q-60 34 0 66Q50 28 104 60Q160 30 214 62Q270 20 330 58Q390 34 440 62T640 50T920 70V200H-520Z'),
    path('hill-2', 'M-520 110Q-380 70 -240 100T0 92Q70 66 150 96Q230 118 300 88Q360 70 430 92T700 86T920 100V200H-520Z'),
    // A town with its dome and bell tower.
    el('g', { class: 'town-far' }, path('town', 'M268 92V78H276V92M280 92V74H306V92M310 92V52L314 45L318 52V92M322 92V80H334V92M254 95V84H264V95'),
    path('dome', 'M279 75Q280 57 293 54Q306 57 307 75ZM291 54V48H295V54Z')),
    path('hill-3', 'M-520 134Q-360 96 -200 126T40 112Q120 96 210 122Q300 140 400 110T680 118T920 124V200H-520Z'),
    path('river', 'M232 122C206 128 250 134 214 142C180 150 250 154 200 168H262C290 154 226 150 252 142C278 134 226 130 238 122Z'),
    ...[[62, 122, 40], [76, 124, 52], [90, 126, 36], [334, 130, 44], [348, 128, 56], [364, 126, 38], [-60, 124, 48], [-160, 126, 42], [470, 124, 50], [560, 122, 40]].map(([x, y, h]) => cypress('cypress', x, y, h)),
    path('hill-4', 'M-520 152Q-300 130 -100 148T150 150Q240 170 330 146T620 146T920 150V200H-520Z'),
    el('rect', { class: 'floor', x: -520, y: 168, width: 1440, height: 40 }),
    ...tiles,
    el('rect', { class: 'stone-edge', x: -520, y: 165, width: 1440, height: 3 }));
}

function loggia() {
  const arch = (shift) => el('g', { transform: `translate(${shift})` },
    path('stone', 'M0 0H400V84H391A191 70 0 0 0 9 84H0Z'),
    path('moulding', 'M9 84A191 70 0 0 1 391 84M16 84A184 64 0 0 1 384 84'),
    ...[[30, 24], [370, 24]].flatMap(([x, y]) => [circle('roundel', x, y, 13), circle('roundel-rim', x, y, 13), path('roundel-star', `M${x} ${y - 8}L${x + 2} ${y - 2}L${x + 8} ${y}L${x + 2} ${y + 2}L${x} ${y + 8}L${x - 2} ${y + 2}L${x - 8} ${y}L${x - 2} ${y - 2}Z`)]),
    // Half a column at each side; neighbouring arches complete it.
    ...[0, 400].map((x) => el('rect', { class: 'stone', x: x - 8, y: 90, width: 16, height: 1600 })),
    ...[0, 400].map((x) => path('fluting', `M${x - 4} 96V1700M${x} 96V1700M${x + 4} 96V1700`)),
    ...[0, 400].map((x) => path('capital', `M${x - 14} 82H${x + 14}L${x + 9} 94H${x - 9}Z`)));
  const cloud = (x, y, s) => path('cloud', 'M0 0C-14 0 -14 -12 -2 -12C2 -22 20 -22 24 -13C36 -16 42 0 28 0Z', { transform: `translate(${x} ${y}) scale(${s})` });
  return el('svg', { viewBox: '0 0 400 88', class: 'top art-fresco', preserveAspectRatio: 'xMidYMin meet' },
    el('g', { class: 'clouds' }, cloud(40, 130, 1.1), cloud(310, 112, 0.9), cloud(-260, 140, 1.2), cloud(560, 150, 1)),
    ...[-800, -400, 0, 400, 800].map(arch));
}

export function paintings() {
  return [greatWave(), goldMist(), cherryBranch(), tuscany(), loggia()];
}

// ---------- Home screen cards ----------
// One drawing each; every theme colours it with its own --p-… colours.

const seigaiha = (x0, x1, y, r, rows) => times(rows, (row) => {
  let d = '';
  for (let x = x0 + (row % 2 ? r : 0); x <= x1; x += r * 2) {
    for (const k of [1, 0.66, 0.33]) d += `M${x - r * k} ${y + row * r * 0.5}A${r * k} ${r * k} 0 0 1 ${x + r * k} ${y + row * r * 0.5}`;
  }
  return path('p-line', d);
});

export function panel(section) {
  const scenes = {
    // A temple bell at sunrise, before a mountain and still water.
    sit: () => [
      circle('p-sun', 262, 46, 25),
      el('g', { class: 'p-rays' }, ...times(28, (i) => el('line', { x1: 262, x2: 262, y1: 15, y2: i % 2 ? 11 : 7, transform: `rotate(${(i * 360) / 28} 262 46)` }))),
      path('p-far', 'M120 84Q196 66 226 32L234 30L242 32Q274 66 350 84Z'),
      path('p-pale', 'M212 48Q221 40 226 32L234 30L242 32Q247 40 256 48L247 45L241 53L234 44L227 54L221 45Z'),
      el('rect', { class: 'p-mid', x: -200, y: 80, width: 800, height: 20 }),
      path('p-line', 'M150 86H232M250 86H330M176 91H290M-20 88H60M80 92H128'),
      path('p-near', 'M40 -4H140V5H40ZM88 5H92V18H88ZM70 68C70 34 73 20 90 17C107 20 110 34 110 68L114 73H66Z'),
      path('p-gold', 'M70 60H110M72 40H108M90 40V60', { 'stroke-width': 1.6 }),
      circle('p-dot', 90, 50, 3.4)],
    // A lotus inside the circle and square of Renaissance proportion studies.
    strength: () => [
      path('p-line', 'M136 4H224V92H136ZM136 4L224 92M224 4L136 92M180 -10V100M60 48H300'),
      circle('p-line', 180, 48, 44), circle('p-line', 180, 48, 62),
      ...seigaiha(-200, 560, 90, 14, 3),
      ...[[-78, 0.86, 'p-far'], [78, 0.86, 'p-far'], [-52, 1, 'p-mid'], [52, 1, 'p-mid'], [-26, 1.08, 'p-sun'], [26, 1.08, 'p-sun'], [0, 1.14, 'p-gold-fill']]
        .map(([turn, size, cls]) => path(cls, 'M0 0C-15 -16 -13 -40 0 -54C13 -40 15 -16 0 0Z', { transform: `translate(180 80) rotate(${turn}) scale(${size})` })),
      path('p-near', 'M112 80Q180 96 248 80Q222 92 180 92T112 80Z')],
    // A road through cypress hills, up into scrolling clouds.
    run: () => [
      circle('p-sun', 92, 34, 17),
      path('p-far', 'M-200 72Q-60 34 40 60Q120 26 200 54Q280 22 380 52T600 50V100H-200Z'),
      path('p-mid', 'M-200 84Q0 52 130 74Q250 88 360 62T600 70V100H-200Z'),
      path('p-pale', 'M130 100C230 94 290 88 226 80C176 74 206 68 246 64C272 60 262 56 254 54C268 56 284 60 258 66C226 72 206 74 254 79C330 88 270 96 214 100Z'),
      ...[[38, 78, 34], [52, 80, 44], [66, 80, 30], [300, 76, 40], [316, 74, 30], [-60, 80, 40], [420, 76, 38]].map(([x, y, h]) => cypress('p-near', x, y, h)),
      ...[[196, 24, 1], [262, 38, 0.7], [-70, 28, 1], [396, 26, 0.9]].map(([x, y, s]) => el('g', { transform: `translate(${x} ${y}) scale(${s})` },
        path('p-pale', 'M-30 8C-42 8 -42 -6 -28 -5C-26 -18 -6 -20 -2 -9C6 -20 26 -14 24 -3C38 -6 40 8 28 8Z'),
        path('p-line', 'M-26 3C-20 -3 -12 0 -15 4M-4 -2C4 -9 14 -4 10 2M16 4C22 0 28 2 26 5')))],
  };
  return el('svg', { viewBox: '0 0 360 96', class: 'panel-art', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }, ...scenes[section]());
}

// ---------- Borders along the top of each page ----------

export function friezes() {
  const strip = (theme, ...content) => el('svg', { viewBox: '0 0 640 28', class: `frieze art-${theme}`, preserveAspectRatio: 'xMinYMid slice', 'aria-hidden': 'true' }, ...content);
  const curve = (y, height, half, flip = 1) => {
    let d = `M0 ${y}`;
    for (let x = 0; x < 640; x += half) d += `q${half / 2} ${(((x / half) % 2 ? 1 : -1) * flip * height * 2)} ${half} 0`;
    return d;
  };
  return [
    strip('wave', ...seigaiha(0, 660, 14, 14, 3)),
    strip('fresco', // a guilloche, the braided border of painted frames
      path('f-line', 'M0 2H640M0 26H640'), path('f-line', curve(14, 9, 20)), path('f-line', curve(14, 9, 20, -1)),
      ...times(32, (i) => circle('f-dot', 10 + i * 20, 14, 2.4))),
    strip('dusk', path('f-line', 'M0 26H640'),
      ...times(33, (i) => path(i % 2 ? 'f-dot' : 'f-line', 'M0 0C-10 -7 -9 -16 0 -22C9 -16 10 -7 0 0Z', { transform: `translate(${i * 20} 25)` }))),
    strip('paper', ...[6, 11, 16, 21].map((y) => path('f-line', curve(y, 3, 64)))),
  ];
}

/** A red signature seal, as printmakers used. */
export function seal(initials) {
  const text = el('text', { x: 20, y: 27, 'text-anchor': 'middle' });
  text.textContent = initials;
  return el('svg', { viewBox: '0 0 40 40', class: 'seal', 'aria-hidden': 'true' },
    path('', 'M3 5Q4 2 8 3L33 2Q38 3 37 8L38 33Q37 38 32 37L7 38Q2 37 3 32Z'), path('seal-rim', 'M7 7L33 6L34 33L7 34Z'), text);
}
