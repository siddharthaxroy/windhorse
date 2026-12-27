// Strength and running records: checking, units, statistics and CSV.
// Everything is stored in kilograms and kilometres; units only affect display.

export const UNITS = {
  metric: { label: 'Kilometres and kilograms', distance: 'km', speed: 'km/h', weight: 'kg', km: 1, kg: 1 },
  imperial: { label: 'Miles and pounds', distance: 'mi', speed: 'mph', weight: 'lb', km: 1.609344, kg: 0.45359237 },
};

const optional = (x) => (Number.isFinite(x) && x >= 0 ? x : null);
const text = (x) => (typeof x === 'string' ? x : '');

/** Check one record from storage or sync. Returns null if it is not usable. */
export function normaliseWorkout(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || !raw.id || raw.id.length > 64) return null;
  if (typeof raw.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.day)) return null;
  if (!Number.isFinite(raw.createdAt) || !Number.isFinite(raw.updatedAt)) return null;
  const base = {
    id: raw.id, kind: raw.kind, day: raw.day, createdAt: raw.createdAt,
    note: text(raw.note), updatedAt: raw.updatedAt, deleted: raw.deleted === true,
  };
  if (raw.kind === 'strength') {
    const [sets, reps] = [optional(raw.sets), optional(raw.reps)];
    if (!text(raw.name) || sets === null || reps === null) return null;
    return { ...base, name: raw.name, sets, reps, weightKg: optional(raw.weightKg) };
  }
  if (raw.kind === 'treadmill' || raw.kind === 'outdoor') {
    const [durationSec, distanceKm] = [optional(raw.durationSec), optional(raw.distanceKm)];
    if (!durationSec || distanceKm === null) return null;
    return {
      ...base, durationSec, distanceKm, calories: optional(raw.calories),
      speedKmh: optional(raw.speedKmh), inclinePct: optional(raw.inclinePct),
    };
  }
  return null;
}

export const newestFirst = (a, b) => b.day.localeCompare(a.day) || b.createdAt - a.createdAt;

const sum = (list, value) => list.reduce((total, x) => total + (value(x) ?? 0), 0);

export function summariseStrength(list) {
  return {
    days: new Set(list.map((x) => x.day)).size,
    exercises: byExercise(list).length,
    sets: sum(list, (x) => x.sets),
    reps: sum(list, (x) => x.reps),
    liftedKg: sum(list, (x) => x.reps * (x.weightKg ?? 0)),
  };
}

/** One line per exercise. "Push-ups" and "push-ups " count as the same one. */
export function byExercise(list) {
  const groups = new Map();
  for (const x of [...list].sort(newestFirst)) {
    const key = x.name.trim().replace(/\s+/g, ' ').toLowerCase();
    const g = groups.get(key) ?? { name: x.name, times: 0, sets: 0, reps: 0, heaviestKg: null };
    g.times += 1;
    g.sets += x.sets;
    g.reps += x.reps;
    if (x.weightKg !== null) g.heaviestKg = Math.max(g.heaviestKg ?? 0, x.weightKg);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.times - a.times || a.name.localeCompare(b.name));
}

export function summariseRuns(list) {
  const distanceKm = sum(list, (x) => x.distanceKm);
  // Pace only makes sense over runs that have a distance.
  const timed = sum(list.filter((x) => x.distanceKm > 0), (x) => x.durationSec);
  return {
    count: list.length,
    distanceKm,
    durationSec: sum(list, (x) => x.durationSec),
    paceSecPerKm: distanceKm ? timed / distanceKm : null,
    longestKm: Math.max(0, ...list.map((x) => x.distanceKm)),
    calories: sum(list, (x) => x.calories),
  };
}

const csvText = (value) => `"${String(value).replaceAll('"', '""')}"`;
const round = (x, digits) => (x === null ? '' : Number(x.toFixed(digits)));

export function workoutsToCsv(section, list) {
  const oldestFirst = [...list].sort(newestFirst).reverse();
  const rows = section === 'strength'
    ? [['day', 'exercise', 'sets', 'total_reps', 'weight_kg', 'note'],
      ...oldestFirst.map((x) => [x.day, csvText(x.name), x.sets, x.reps, round(x.weightKg, 2), csvText(x.note)])]
    : [['day', 'type', 'duration_sec', 'distance_km', 'speed_kmh', 'incline_pct', 'calories', 'note'],
      ...oldestFirst.map((x) => [x.day, x.kind, x.durationSec, round(x.distanceKm, 3), round(x.speedKmh ?? speed(x), 2), round(x.inclinePct, 1), round(x.calories, 0), csvText(x.note)])];
  return rows.map((r) => r.join(',')).join('\r\n') + '\r\n';
}

/** Average speed in km/h. */
export const speed = (run) => run.distanceKm / (run.durationSec / 3600);
