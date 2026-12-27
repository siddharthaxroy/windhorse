// Iron Lotus (strength) and Cloud Path (running): the forms and the journal.
import { $, ask, chips, clockText, download, drawChart, drawEntries, drawTiles, duration, fillTable, fullDay, number, plural } from './ui.js';
import { UNITS, byExercise, newestFirst, speed, summariseRuns, summariseStrength, workoutsToCsv } from './workouts.js';
import { buckets, inPeriod, localDay } from './stats.js';
import { numberAxis } from './chart.js';

const PAGE = 20;
const RUN_KINDS = { treadmill: 'Treadmill', outdoor: 'Outdoor' };
const isRun = (x) => x.kind !== 'strength';

export function createTraining({ records, settings, set, periods, show }) {
  const units = () => UNITS[settings.units];
  const of = (section) => records.list().filter((x) => isRun(x) === (section === 'run')).sort(newestFirst);
  const editing = { strength: null, run: null }; // the record being changed
  let shown = PAGE;

  // ---------- How entries read ----------

  const distance = (km) => `${number(km / units().km, 2)} ${units().distance}`;
  const weight = (kg) => `${number(kg / units().kg, 1)} ${units().weight}`;
  const pace = (secPerKm) => `${clockText(Math.round(secPerKm * units().km))} /${units().distance}`;

  function describeStrength(x) {
    return {
      left: x.name,
      right: `${plural(x.sets, 'set')}, ${plural(x.reps, 'rep')}`,
      below: [x.weightKg === null ? fullDay(x.day) : `${fullDay(x.day)}, ${weight(x.weightKg)}`, x.note].filter(Boolean).join('\n'),
    };
  }
  function describeRun(x) {
    const facts = [clockText(x.durationSec)];
    if (x.distanceKm > 0) facts.push(pace(x.durationSec / x.distanceKm));
    if (x.kind === 'treadmill') facts.push(`${number((x.speedKmh ?? speed(x)) / units().km, 1)} ${units().speed}`);
    if (x.inclinePct !== null) facts.push(`${number(x.inclinePct, 1)}% incline`);
    if (x.calories !== null) facts.push(`${number(x.calories)} kcal`);
    return { left: `${fullDay(x.day)}, ${RUN_KINDS[x.kind].toLowerCase()}`, right: distance(x.distanceKm), below: [facts.join(' · '), x.note].filter(Boolean).join('\n') };
  }
  const describe = (x) => (isRun(x) ? describeRun(x) : describeStrength(x));

  // ---------- Form fields ----------

  // A field remembers the exact stored value behind the rounded one it shows,
  // so opening and saving an entry never changes it by a rounding error.
  function fill(id, stored, perUnit = 1) {
    const input = $(id);
    input.value = stored === null ? '' : String(Number((stored / perUnit).toFixed(2)));
    input.dataset.shown = input.value;
    input.dataset.stored = stored ?? '';
  }
  function read(id, perUnit = 1) {
    const input = $(id);
    if (input.value === '') return null;
    if (input.value === input.dataset.shown) return Number(input.dataset.stored);
    return input.valueAsNumber * perUnit;
  }
  const runSeconds = () => Math.round((read('run-min') ?? 0) * 60 + (read('run-sec') ?? 0));

  function clearForm(section, day) {
    editing[section] = null;
    $(`${section}-form`).reset();
    for (const input of $(`${section}-form`).querySelectorAll('input')) {
      delete input.dataset.shown;
      delete input.dataset.stored;
    }
    $(`${section}-day`).value = day;
    drawForm(section);
  }

  function drawForm(section) {
    const old = editing[section];
    const today = localDay(new Date());
    $(`${section}-day`).max = old && old.day > today ? old.day : today;
    $(`${section}-save`).textContent = old ? 'Save changes' : section === 'run' ? 'Log this run' : 'Log this exercise';
    $(`${section}-cancel`).hidden = $(`${section}-delete`).hidden = !old;
    for (const span of $(`${section}-form`).querySelectorAll('[data-unit]')) span.textContent = units()[span.dataset.unit];
    if (section === 'run') drawRunFields();
    else {
      $('exercise-names').replaceChildren(...byExercise(of('strength')).map((g) => new Option('', g.name)));
    }
    const todays = of(section).filter((x) => x.day === today);
    $(`${section}-today`).hidden = todays.length === 0;
    drawEntries($(`${section}-today-list`), todays, describe, open);
  }

  /** Treadmill has more fields; speed and distance fill each other in. */
  function drawRunFields() {
    chips($('run-kinds'), Object.entries(RUN_KINDS), (k) => k === settings.runKind, (runKind) => {
      set({ runKind });
      drawRunFields();
    });
    const treadmill = settings.runKind === 'treadmill';
    $('treadmill-fields').hidden = !treadmill;
    for (const input of $('treadmill-fields').querySelectorAll('input')) input.disabled = !treadmill;

    const hours = runSeconds() / 3600;
    const [km, kmh] = [read('run-distance', units().km), treadmill ? read('run-speed', units().km) : null];
    $('run-distance').placeholder = km === null && kmh && hours ? number((kmh * hours) / units().km, 2) : '';
    $('run-speed').placeholder = kmh === null && km && hours ? number(km / hours / units().km, 1) : '';
    $('run-min').setCustomValidity(hours > 0 ? '' : 'Enter how long you ran.');
    $('run-distance').setCustomValidity(km || kmh ? '' : treadmill ? 'Enter a distance or a speed.' : 'Enter a distance.');
  }

  function readStrength() {
    return {
      kind: 'strength', name: $('strength-name').value.trim().replace(/\s+/g, ' '),
      sets: read('strength-sets'), reps: read('strength-reps'), weightKg: read('strength-weight', units().kg),
    };
  }
  function readRun() {
    const treadmill = settings.runKind === 'treadmill';
    const durationSec = runSeconds();
    const speedKmh = treadmill ? read('run-speed', units().km) : null;
    return {
      kind: settings.runKind, durationSec, speedKmh,
      distanceKm: read('run-distance', units().km) ?? speedKmh * (durationSec / 3600),
      inclinePct: treadmill ? read('run-incline') : null, calories: read('run-calories'),
    };
  }

  function save(section, event) {
    event.preventDefault();
    const old = editing[section];
    const now = Date.now();
    const day = $(`${section}-day`).value;
    const values = { ...(section === 'run' ? readRun() : readStrength()), day, note: $(`${section}-note`).value.trim() };
    if (old) records.edit(old.id, values);
    else records.add({ ...values, id: crypto.randomUUID(), createdAt: now, updatedAt: now, deleted: false });
    clearForm(section, old ? localDay(new Date()) : day);
    if (old) return show('records');
    $(`${section}-status`).textContent = `Logged for ${fullDay(day)}.`;
    if (section === 'strength') $('strength-name').focus();
  }

  /** Open an entry in its form to change or delete it. */
  function open(x) {
    const section = isRun(x) ? 'run' : 'strength';
    clearForm(section, x.day);
    if (section === 'run') {
      set({ runKind: x.kind });
      fill('run-min', Math.floor(x.durationSec / 60));
      fill('run-sec', x.durationSec % 60);
      fill('run-distance', x.distanceKm, units().km);
      fill('run-speed', x.speedKmh, units().km);
      fill('run-incline', x.inclinePct);
      fill('run-calories', x.calories);
    } else {
      $('strength-name').value = x.name;
      fill('strength-sets', x.sets);
      fill('strength-reps', x.reps);
      fill('strength-weight', x.weightKg, units().kg);
    }
    $(`${section}-note`).value = x.note;
    editing[section] = x;
    show(section);
    $(`view-${section}`).scrollTop = 0;
  }

  async function remove(section) {
    const old = editing[section];
    const { value } = await ask(`Delete this ${section === 'run' ? 'run' : 'exercise'} from your journal?`, [['yes', 'Delete'], ['', 'Keep it', true]]);
    if (value !== 'yes') return;
    records.remove(old.id);
    clearForm(section, localDay(new Date()));
    show('records');
  }

  // ---------- Journal ----------

  function drawRecords(section) {
    const today = localDay(new Date());
    const redraw = (changes) => { set(changes); shown = PAGE; drawRecords(section); };
    $('rec-title').textContent = section === 'run' ? 'Cloud Path journal' : 'Iron Lotus journal';
    chips($('rec-periods'), Object.entries(periods), (p) => p === settings.period, (period) => redraw({ period }));
    $('rec-kinds').hidden = section !== 'run';
    chips($('rec-kinds'), [['all', 'All runs'], ...Object.entries(RUN_KINDS)], (k) => k === settings.runFilter, (runFilter) => redraw({ runFilter }));

    let list = inPeriod(of(section), settings.period, today);
    if (section === 'run' && settings.runFilter !== 'all') list = list.filter((x) => x.kind === settings.runFilter);
    $('rec-empty').hidden = list.length > 0;
    $('rec-body').hidden = list.length === 0;
    $('rec-exercises-part').hidden = section === 'run';
    if (!list.length) return;

    if (section === 'run') {
      const s = summariseRuns(list);
      drawTiles($('rec-tiles'), [
        ['Total distance', distance(s.distanceKm)],
        ['Total time', duration(s.durationSec)],
        ['Runs', number(s.count)],
        ['Average pace', s.paceSecPerKm === null ? '–' : pace(s.paceSecPerKm)],
        ['Longest run', distance(s.longestKm)],
        ['Calories', `${number(s.calories)} kcal`],
      ]);
      drawChart('rec-', buckets(list, settings.period, today, (x) => x.distanceKm / units().km), {
        period: settings.period, heading: 'Distance', axis: numberAxis(` ${units().distance}`),
        format: (v) => `${number(v, 2)} ${units().distance}`, counted: 'run',
      });
    } else {
      const s = summariseStrength(list);
      drawTiles($('rec-tiles'), [
        ['Days trained', number(s.days)],
        ['Different exercises', number(s.exercises)],
        ['Total sets', number(s.sets)],
        ['Total reps', number(s.reps)],
        ['Total weight lifted', `${number(s.liftedKg / units().kg)} ${units().weight}`],
      ]);
      drawChart('rec-', buckets(list, settings.period, today, (x) => x.reps), {
        period: settings.period, heading: 'Reps', axis: numberAxis(''), format: (v) => plural(v, 'rep'), counted: 'exercise',
      });
      fillTable($('rec-exercises'), ['Exercise', 'Sets', 'Reps', 'Heaviest'],
        byExercise(list).map((g) => [g.name, number(g.sets), number(g.reps), g.heaviestKg === null ? '–' : weight(g.heaviestKg)]));
    }
    drawEntries($('rec-history'), list.slice(0, shown), describe, open);
    $('rec-more').hidden = list.length <= shown;
    $('rec-more').onclick = () => { shown += PAGE; drawRecords(section); };
    $('rec-export').onclick = () => download(`${section === 'run' ? 'running' : 'strength'}-${today}.csv`, workoutsToCsv(section, of(section)));
  }

  // ---------- Wiring ----------

  for (const section of ['strength', 'run']) {
    $(`${section}-form`).addEventListener('submit', (e) => save(section, e));
    $(`${section}-form`).addEventListener('input', () => { $(`${section}-status`).textContent = ''; });
    $(`${section}-cancel`).addEventListener('click', () => { clearForm(section, localDay(new Date())); show('records'); });
    $(`${section}-delete`).addEventListener('click', () => remove(section));
  }
  $('run-form').addEventListener('input', drawRunFields);

  return {
    /** Draw whichever of this module's screens is open. */
    render(view, section) {
      if (view === 'records') drawRecords(section);
      if (view === 'strength' || view === 'run') drawForm(view);
    },
    /** A fresh visit to a form that holds nothing yet starts at today. */
    arrive(view) {
      shown = PAGE;
      if (view !== 'strength' && view !== 'run') return;
      $(`${view}-status`).textContent = '';
      const started = $(view === 'run' ? 'run-min' : 'strength-name').value;
      if (!editing[view] && !started) $(`${view}-day`).value = localDay(new Date());
    },
    resetForms() {
      for (const section of ['strength', 'run']) clearForm(section, localDay(new Date()));
    },
  };
}
