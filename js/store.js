// Everything you record, kept in this browser's localStorage.
// Deleted entries stay as markers so that a deletion reaches the other device
// too, instead of the entry coming back at the next sync.
//
// The keys still say "quiet-bell", the app's first name. Renaming them would
// hide everything recorded so far.

import { normaliseWorkout } from './workouts.js';

const KEY = 'quiet-bell.sessions';
const WORKOUTS_KEY = 'quiet-bell.workouts';
const SUMMARY_KEY = 'quiet-bell.summary';

/** Check one session from storage or sync. Returns null if it is not usable. */
export function normalise(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const okId = typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length <= 64;
  const okStart = typeof raw.start === 'string' && !Number.isNaN(Date.parse(raw.start));
  const okDay = typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.day);
  const okDuration = Number.isFinite(raw.durationSec) && raw.durationSec >= 0;
  if (!okId || !okStart || !okDay || !okDuration || !Number.isFinite(raw.updatedAt)) return null;
  return {
    id: raw.id,
    start: raw.start,
    day: raw.day,
    durationSec: raw.durationSec,
    plannedSec: Number.isFinite(raw.plannedSec) ? raw.plannedSec : null,
    note: typeof raw.note === 'string' ? raw.note : '',
    updatedAt: raw.updatedAt,
    deleted: raw.deleted === true,
  };
}

/** Combine two lists: for each entry the most recent edit wins. */
export function merge(a, b, check = normalise) {
  const byId = new Map();
  for (const raw of [...a, ...b]) {
    const s = check(raw);
    if (!s) continue;
    const other = byId.get(s.id);
    const newer =
      !other ||
      s.updatedAt > other.updatedAt ||
      // Same moment, different content: any fixed rule will do, as long as
      // both devices reach the same answer.
      (s.updatedAt === other.updatedAt && JSON.stringify(s) > JSON.stringify(other));
    if (newer) byId.set(s.id, s);
  }
  return [...byId.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
}

export function sameEntries(a, b, check = normalise) {
  return JSON.stringify(merge(a, [], check)) === JSON.stringify(merge(b, [], check));
}

/** One kind of entry under one key. `check` cleans or rejects each entry. */
function collection(storage, key, check, onChange) {
  // Read afresh every time, so two open tabs never overwrite each other.
  const all = () => merge(JSON.parse(storage.getItem(key) ?? '[]'), [], check);
  const write = (entries) => {
    storage.setItem(key, JSON.stringify(entries));
    onChange();
  };
  const edit = (id, changes) => {
    write(all().map((x) => (x.id === id ? { ...x, ...changes, updatedAt: Math.max(Date.now(), x.updatedAt + 1) } : x)));
  };
  return {
    key,
    /** Everything, deletion markers included (this is what gets synced). */
    all,
    list: () => all().filter((x) => !x.deleted),
    add: (entry) => write(merge(all(), [entry], check)),
    edit,
    remove: (id) => edit(id, { note: '', deleted: true }),
    mergeIn(entries) {
      const before = all();
      const after = merge(before, entries, check);
      if (!sameEntries(before, after, check)) write(after);
    },
  };
}

/** Check a summary from storage or sync. updatedAt 0 means never written. */
export function normaliseSummary(raw) {
  const ok = raw && typeof raw.text === 'string' && Number.isFinite(raw.updatedAt);
  return ok ? { text: raw.text, updatedAt: raw.updatedAt } : { text: '', updatedAt: 0 };
}

/**
 * Combine this device's summary with the synced one. `base` is the updatedAt
 * of the version both last agreed on. If only one side changed since then, it
 * wins. If both did, both texts are kept, for the writer to tidy up.
 */
export function mergeSummary(local, remote, base) {
  if (remote.updatedAt === 0 || remote.updatedAt === base) return local;
  if (local.updatedAt === 0 || local.updatedAt === base) return remote;
  if (local.text === remote.text) return local.updatedAt > remote.updatedAt ? local : remote;
  if (!local.text) return remote;
  if (!remote.text) return local;
  return {
    text: `${local.text}\n\n--- Also written on another device ---\n\n${remote.text}`,
    updatedAt: Math.max(Date.now(), local.updatedAt + 1, remote.updatedAt + 1),
  };
}

export function createStore(storage, onChange = () => {}) {
  const sessions = collection(storage, KEY, normalise, onChange);
  const readSummary = () => {
    const raw = JSON.parse(storage.getItem(SUMMARY_KEY) ?? 'null');
    return { ...normaliseSummary(raw), syncedAt: raw?.syncedAt ?? 0, syncedWith: raw?.syncedWith ?? '' };
  };
  const writeSummary = (changes) => storage.setItem(SUMMARY_KEY, JSON.stringify({ ...readSummary(), ...changes }));
  return {
    ...sessions,
    workouts: collection(storage, WORKOUTS_KEY, normaliseWorkout, onChange),
    summaryKey: SUMMARY_KEY,
    summary: () => normaliseSummary(readSummary()),
    /** Called at every keystroke, so it does not trigger a sync by itself. */
    setSummary: (text) => writeSummary({ text, updatedAt: Math.max(Date.now(), readSummary().updatedAt + 1) }),
    mergeSummaryIn(remote, gistId) {
      const local = readSummary();
      const base = local.syncedWith === gistId ? local.syncedAt : 0;
      const merged = mergeSummary(normaliseSummary(local), normaliseSummary(remote), base);
      if (merged.updatedAt === local.updatedAt && merged.text === local.text) return;
      writeSummary(merged);
      onChange();
    },
    summarySynced: (updatedAt, gistId) => writeSummary({ syncedAt: updatedAt, syncedWith: gistId }),
    /** Live sessions, newest first. */
    list: () => sessions.list().sort((a, b) => b.start.localeCompare(a.start)),
    setNote: (id, note) => sessions.edit(id, { note }),
  };
}
