// Statistics. Everything here is a plain function of a list of sessions.
// To add a statistic: compute it in summarise(), then show it in js/app.js.

const DAY_MS = 86_400_000;

/** The calendar day in the user's own time zone, as "YYYY-MM-DD". */
export function localDay(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Days since 1970, so that neighbouring days always differ by exactly 1. */
function dayNumber(day) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function dayFromNumber(n) {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

/** First day of a period, or null for all time. */
export function periodStart(period, today) {
  if (period === '7d') return dayFromNumber(dayNumber(today) - 6);
  if (period === '30d') return dayFromNumber(dayNumber(today) - 29);
  if (period === '12m') return addMonths(today.slice(0, 7), -11) + '-01';
  return null;
}

export function inPeriod(sessions, period, today) {
  const from = periodStart(period, today);
  return from === null ? sessions : sessions.filter((s) => s.day >= from);
}

export function summarise(sessions) {
  const durations = sessions.map((s) => s.durationSec).sort((a, b) => a - b);
  const count = durations.length;
  const totalSec = durations.reduce((a, b) => a + b, 0);
  const mid = Math.floor(count / 2);
  return {
    count,
    totalSec,
    averageSec: count ? totalSec / count : 0,
    medianSec: count ? (count % 2 ? durations[mid] : (durations[mid - 1] + durations[mid]) / 2) : 0,
    longestSec: count ? durations[count - 1] : 0,
    daysPractised: new Set(sessions.map((s) => s.day)).size,
  };
}

/** How many sessions lasted at least this many minutes. */
export function countAtLeast(sessions, minutes) {
  return sessions.filter((s) => s.durationSec >= minutes * 60).length;
}

/**
 * Runs of consecutive days with at least one sit.
 * The current streak survives until a whole day has been missed.
 */
export function streaks(sessions, today) {
  const days = [...new Set(sessions.map((s) => dayNumber(s.day)))].sort((a, b) => a - b);
  let run = 0;
  let longest = 0;
  days.forEach((d, i) => {
    run = i > 0 && d - days[i - 1] === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  const alive = days.length > 0 && dayNumber(today) - days[days.length - 1] <= 1;
  return { current: alive ? run : 0, longest };
}

function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/**
 * Totals per day, month or year for the bar chart, empty ones included.
 * valueOf says what to add up; seconds by default.
 * Returns { unit, bars: [{ key, value, count }] }.
 */
export function buckets(sessions, period, today, valueOf = (s) => s.durationSec) {
  const sorted = sessions.map((s) => s.day).sort();
  const first = periodStart(period, today) ?? sorted[0] ?? today;
  const last = sorted.length && sorted[sorted.length - 1] > today ? sorted[sorted.length - 1] : today;

  let unit = 'day';
  let keys = [];
  if (period === '7d' || period === '30d') {
    for (let n = dayNumber(first); n <= dayNumber(last); n++) keys.push(dayFromNumber(n));
  } else {
    unit = 'month';
    for (let m = first.slice(0, 7); m <= last.slice(0, 7); m = addMonths(m, 1)) keys.push(m);
    if (keys.length > 24) {
      unit = 'year';
      keys = [...new Set(keys.map((k) => k.slice(0, 4)))];
    }
  }

  const keyLength = { day: 10, month: 7, year: 4 }[unit];
  const bars = new Map(keys.map((key) => [key, { key, value: 0, count: 0 }]));
  for (const s of sessions) {
    const bar = bars.get(s.day.slice(0, keyLength));
    if (!bar) continue;
    bar.value += valueOf(s);
    bar.count += 1;
  }
  return { unit, bars: [...bars.values()] };
}

export function toCsv(sessions) {
  const quote = (text) => `"${String(text).replaceAll('"', '""')}"`;
  const rows = [...sessions]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((s) =>
      [s.day, s.start, s.durationSec, (s.durationSec / 60).toFixed(2), s.plannedSec === null ? '' : s.plannedSec / 60, quote(s.note)].join(','),
    );
  return ['day,start_utc,duration_sec,duration_min,planned_min,note', ...rows].join('\r\n') + '\r\n';
}
