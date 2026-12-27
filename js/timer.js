// The arithmetic of a sit. No screen, no sound: `now` is always passed in
// (milliseconds, as from Date.now()), which keeps this easy to test.
//
// Elapsed time comes from the clock rather than from counting ticks, so it
// stays right even when the phone slows the page down in the background.

import { localDay } from './stats.js';

/**
 * Start a sit. plannedSec = null means open-ended.
 * settleSec is time to settle in before the first bell. It is kept as negative
 * time already collected, so the sit itself begins when the total reaches 0.
 */
export function startSit({ plannedSec, intervalSec, settleSec = 0, now, id }) {
  const firstBell = new Date(now + settleSec * 1000);
  return {
    id,
    start: firstBell.toISOString(),
    day: localDay(firstBell),
    plannedSec,
    intervalSec,
    settleSec,
    carriedMs: -settleSec * 1000, // time collected before the last pause
    runningSince: now, // null while paused
    lastSeen: now,
  };
}

/** Like elapsedMs, but negative while settling in. */
function signedMs(sit, now) {
  return sit.carriedMs + (sit.runningSince === null ? 0 : Math.max(0, now - sit.runningSince));
}

/** Milliseconds left before the first bell; 0 once the sit has begun. */
export function settlingMs(sit, now) {
  return Math.max(0, -signedMs(sit, now));
}

/** Where the audio track should be, in seconds. */
export function trackPosition(sit, now) {
  return sit.settleSec + signedMs(sit, now) / 1000;
}

export function elapsedMs(sit, now) {
  const total = Math.max(0, signedMs(sit, now));
  return sit.plannedSec === null ? total : Math.min(total, sit.plannedSec * 1000);
}

export function pauseSit(sit, now) {
  return { ...sit, carriedMs: signedMs(sit, now), runningSince: null };
}

export function resumeSit(sit, now) {
  return sit.runningSince === null ? { ...sit, runningSince: now } : sit;
}

export function isComplete(sit, now) {
  return sit.plannedSec !== null && elapsedMs(sit, now) >= sit.plannedSec * 1000;
}

/** Turn a sit into the record kept in the journal. */
export function toSession(sit, durationMs, now) {
  return {
    id: sit.id,
    start: sit.start,
    day: sit.day,
    durationSec: Math.max(1, Math.round(durationMs / 1000)),
    plannedSec: sit.plannedSec,
    note: '',
    updatedAt: now,
    deleted: false,
  };
}
