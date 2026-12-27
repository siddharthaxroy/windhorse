import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { startSit, pauseSit, resumeSit, elapsedMs, isComplete, settlingMs, trackPosition, toSession } from '../js/timer.js';
import { summarise, countAtLeast, streaks, buckets, inPeriod, toCsv } from '../js/stats.js';
import { merge, createStore, sameEntries } from '../js/store.js';
import { newSalt, deriveKey, encrypt, decrypt } from '../js/crypto.js';
import { bellTimes, buildTrack, renderBell, VOICES, SAMPLE_RATE, CLIP_SEC } from '../js/bells.js';
import { normaliseWorkout, summariseRuns, summariseStrength, byExercise, workoutsToCsv } from '../js/workouts.js';
import { numberAxis, timeAxis } from '../js/chart.js';
import { connect, syncOnce, FILE } from '../js/sync.js';

const session = (id, day, min, extra = {}) => ({
  id, day, start: `${day}T07:00:00.000Z`, durationSec: min * 60, plannedSec: null, note: '', updatedAt: 1, deleted: false, ...extra,
});
const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

test('pauses are not counted, and a planned sit stops at its length', () => {
  let sit = startSit({ plannedSec: 600, intervalSec: 0, now: 0, id: 'a' });
  sit = pauseSit(sit, 100_000);
  assert.equal(elapsedMs(sit, 900_000), 100_000);
  sit = resumeSit(sit, 900_000);
  assert.equal(elapsedMs(sit, 950_000), 150_000);
  assert.equal(isComplete(sit, 1_399_999), false);
  assert.equal(isComplete(sit, 1_400_000), true);
  assert.equal(elapsedMs(sit, 9_999_999), 600_000);
  assert.equal(toSession(sit, 600_000, 1).durationSec, 600);
});

test('settling in is not counted, and survives a pause', () => {
  let sit = startSit({ plannedSec: 60, intervalSec: 0, settleSec: 10, now: 0, id: 'a' });
  assert.equal(sit.start, new Date(10_000).toISOString());
  sit = pauseSit(sit, 4_000);
  assert.equal(settlingMs(sit, 99_000), 6_000);
  sit = resumeSit(sit, 100_000);
  assert.equal(elapsedMs(sit, 106_000), 0);
  assert.equal(settlingMs(sit, 106_000), 0);
  assert.equal(trackPosition(sit, 106_000), 10);
  assert.equal(isComplete(sit, 165_999), false);
  assert.equal(isComplete(sit, 166_000), true);
});

test('open-ended sits never complete by themselves', () => {
  const sit = startSit({ plannedSec: null, intervalSec: 0, now: 0, id: 'a' });
  assert.equal(isComplete(sit, 1e9), false);
  assert.equal(elapsedMs(sit, 1e9), 1e9);
});

test('summary statistics', () => {
  const list = [session('a', '2026-01-01', 10), session('b', '2026-01-01', 20), session('c', '2026-01-02', 60)];
  assert.deepEqual(summarise(list), { count: 3, totalSec: 5400, averageSec: 1800, medianSec: 1200, longestSec: 3600, daysPractised: 2 });
  assert.equal(summarise([]).averageSec, 0);
  assert.equal(countAtLeast(list, 20), 2, 'exactly 20 minutes counts');
});

const lift = (id, name, sets, reps, weightKg = null) => ({
  id, kind: 'strength', day: '2026-01-01', createdAt: 1, updatedAt: 1, deleted: false, note: '', name, sets, reps, weightKg,
});
const run = (id, kind, durationSec, distanceKm, extra = {}) => ({
  id, kind, day: '2026-01-01', createdAt: 1, updatedAt: 1, deleted: false, note: '', durationSec, distanceKm, calories: null, speedKmh: null, inclinePct: null, ...extra,
});

test('strength statistics group spellings of the same exercise', () => {
  const list = [lift('a', 'Squat', 3, 30, 60), lift('b', 'squat ', 2, 10, 80), lift('c', 'Push-ups', 3, 45)];
  assert.deepEqual(summariseStrength(list), { days: 1, exercises: 2, sets: 8, reps: 85, liftedKg: 2600 });
  assert.equal(byExercise(list)[0].heaviestKg, 80);
  assert.equal(byExercise(list)[1].heaviestKg, null);
});

test('running statistics', () => {
  const list = [run('a', 'outdoor', 1800, 5, { calories: 300 }), run('b', 'treadmill', 1800, 7)];
  assert.deepEqual(summariseRuns(list), { count: 2, distanceKm: 12, durationSec: 3600, paceSecPerKm: 300, longestKm: 7, calories: 300 });
  assert.equal(summariseRuns([]).paceSecPerKm, null);
  assert.match(workoutsToCsv('run', list), /2026-01-01,treadmill,1800,7,14,,,""/);
});

test('unusable workout records are rejected', () => {
  assert.equal(normaliseWorkout({ ...lift('a', 'Squat', 3, 30), reps: 'many' }), null);
  assert.equal(normaliseWorkout({ ...run('a', 'outdoor', 60, 1), kind: 'swim' }), null);
  assert.equal(normaliseWorkout(run('a', 'outdoor', 0, 1)), null);
});

test('chart axes always reach the largest value', () => {
  for (const max of [0, 0.4, 1, 3, 7.3, 42, 99, 1234]) {
    const { step, top } = numberAxis('')(max);
    assert.ok(top >= max && top / step <= 5 && step >= 1, String(max));
    assert.ok(timeAxis(max * 60).top >= max * 60);
  }
});

test('streaks', () => {
  const list = ['2026-02-26', '2026-02-27', '2026-02-28', '2026-03-01', '2026-03-05', '2026-03-06'].map((d, i) => session(String(i), d, 10));
  assert.deepEqual(streaks(list, '2026-03-06'), { current: 2, longest: 4 });
  assert.equal(streaks(list, '2026-03-07').current, 2, 'today is not over yet');
  assert.equal(streaks(list, '2026-03-08').current, 0);
  assert.deepEqual(streaks([], '2026-03-08'), { current: 0, longest: 0 });
});

test('chart buckets cover the whole period and lose no time', () => {
  const list = [session('a', '2025-12-31', 10), session('b', '2026-01-01', 20), session('c', '2026-01-15', 30)];
  assert.equal(buckets(list, '7d', '2026-01-15').bars.length, 7);
  assert.equal(buckets(list, '30d', '2026-01-15').bars.length, 30);
  assert.equal(buckets(list, '12m', '2026-01-15').bars.length, 12);
  for (const period of ['7d', '30d', '12m', 'all']) {
    const inside = inPeriod(list, period, '2026-01-15');
    const total = buckets(inside, period, '2026-01-15').bars.reduce((n, b) => n + b.value, 0);
    assert.equal(total, summarise(inside).totalSec, period);
  }
  assert.equal(buckets([session('a', '2020-01-01', 5)], 'all', '2026-01-15').unit, 'year');
});

test('CSV quotes notes safely', () => {
  const line = toCsv([session('a', '2026-01-01', 10, { note: 'calm, "clear"\nmind' })]);
  assert.match(line, /"calm, ""clear""\nmind"\r\n$/);
});

test('merging keeps the latest edit whichever way round it runs', () => {
  const old = session('a', '2026-01-01', 10);
  const edited = { ...old, note: 'x', updatedAt: 2 };
  const twin = { ...old, note: 'y', updatedAt: 2 };
  assert.equal(merge([old], [edited])[0].note, 'x');
  assert.deepEqual(merge([edited], [twin]), merge([twin], [edited]));
  assert.equal(merge([old, { junk: 1 }, null], []).length, 1);
});

test('deleted sits stay deleted after a merge', () => {
  const store = createStore(memory());
  store.add(session('a', '2026-01-01', 10));
  const copyOnOtherDevice = store.all();
  store.remove('a');
  store.mergeIn(copyOnOtherDevice);
  assert.equal(store.list().length, 0);
});

test('encryption opens only with the right passphrase', async () => {
  const salt = newSalt();
  const key = await deriveKey('correct horse battery', salt);
  const envelope = JSON.parse(await encrypt([{ note: 'private' }], key, salt));
  assert.ok(!JSON.stringify(envelope).includes('private'));
  assert.deepEqual(await decrypt(envelope, key), [{ note: 'private' }]);
  await assert.rejects(decrypt(envelope, await deriveKey('wrong passphrase!', salt)));
});

test('two devices sync through one gist', async (t) => {
  let gist = null;
  let writes = 0;
  t.mock.method(globalThis, 'fetch', async (url, { method = 'GET', body } = {}) => {
    const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
    if (method === 'POST') {
      const parsed = JSON.parse(body);
      assert.equal(parsed.public, false);
      gist = { id: 'abc123', files: parsed.files };
      return json(gist, 201);
    }
    if (url.includes('?per_page')) return json(gist ? [gist] : []);
    if (!url.endsWith('/abc123')) return json({}, 404);
    if (method === 'PATCH') { writes++; gist.files = JSON.parse(body).files; }
    return json(gist);
  });

  const login = { token: 't', passphrase: 'correct horse battery' };
  assert.equal(await connect(login), null, 'asks before creating');
  const phoneConfig = await connect({ ...login, create: true });
  const phone = createStore(memory());
  phone.workouts.add(lift('w', 'Squat', 3, 30, 60));
  phone.add(session('p', '2026-01-01', 20, { note: 'from phone' }));
  await syncOnce(phone, phoneConfig);

  const laptop = createStore(memory());
  laptop.add(session('l', '2026-01-02', 30));
  const laptopConfig = await connect(login);
  await syncOnce(laptop, laptopConfig);
  await syncOnce(phone, phoneConfig);
  assert.ok(sameEntries(phone.all(), laptop.all()));
  assert.equal(phone.list().length, 2);
  assert.equal(laptop.workouts.list()[0].name, 'Squat');

  assert.equal(writes, 2, 'nothing is written when nothing changed');
  assert.ok(!gist.files[FILE].content.includes('from phone'));
  await assert.rejects(connect({ ...login, passphrase: 'something else entirely' }), /passphrase/);
});

test('the summary syncs, and simultaneous edits are both kept', async (t) => {
  let gist = null;
  t.mock.method(globalThis, 'fetch', async (url, { method = 'GET', body } = {}) => {
    if (method === 'POST') gist = { id: `g${Date.now()}`, files: JSON.parse(body).files };
    if (method === 'PATCH') gist.files = JSON.parse(body).files;
    return new Response(JSON.stringify(url.includes('?per_page') ? (gist ? [gist] : []) : gist));
  });
  const login = { token: 't', passphrase: 'correct horse battery' };
  const config = await connect({ ...login, create: true });
  const [a, b] = [createStore(memory()), createStore(memory())];
  a.setSummary('first');
  await syncOnce(a, config);
  await syncOnce(b, config);
  assert.equal(b.summary().text, 'first');

  b.setSummary('second');
  await syncOnce(b, config);
  await syncOnce(a, config);
  assert.equal(a.summary().text, 'second', 'a plain edit replaces the old text');
  b.setSummary('');
  await syncOnce(b, config);
  await syncOnce(a, config);
  assert.equal(a.summary().text, '', 'clearing it works too');

  a.setSummary('from phone');
  b.setSummary('from laptop');
  await syncOnce(a, config);
  await syncOnce(b, config);
  await syncOnce(a, config);
  assert.match(a.summary().text, /from laptop[^]*from phone/);
  assert.deepEqual(a.summary(), b.summary());

  gist = null; // start over with a new, empty gist: nothing may be lost
  const before = a.summary();
  const fresh = await connect({ ...login, create: true });
  await syncOnce(a, fresh);
  assert.deepEqual(a.summary(), before);

  // A gist written by the first version of the app: just a list.
  gist.files[FILE].content = await encrypt([session('old', '2026-01-01', 5)], fresh.key, fresh.salt);
  await syncOnce(a, fresh);
  assert.equal(a.list().length, 1);
  assert.deepEqual(a.summary(), before);
});

test('bells ring at the right times', () => {
  assert.deepEqual(bellTimes(600, 0).map((b) => b.at), [0, 600]);
  assert.deepEqual(bellTimes(600, 300).map((b) => b.at), [0, 300, 600]);
  assert.deepEqual(bellTimes(700, 300).map((b) => b.at), [0, 300, 600, 700]);
  assert.deepEqual(bellTimes(null, 0).map((b) => b.at), [0]);
});

test('the audio track holds a bell exactly at the end of the sit', async () => {
  const bytes = await buildTrack({ plannedSec: 120, intervalSec: 60, settleSec: 10, voice: 'bowl' }).arrayBuffer();
  const pcm = new Int16Array(bytes.slice(44));
  assert.equal(pcm.length, (10 + 120 + CLIP_SEC) * SAMPLE_RATE);
  assert.equal(new DataView(bytes).getUint32(40, true), pcm.length * 2);
  const peak = (sec) => Math.max(...pcm.subarray((10 + sec) * SAMPLE_RATE, (10.5 + sec) * SAMPLE_RATE).map(Math.abs));
  assert.ok(peak(-10) < 100 && peak(-1) < 100, 'quiet while settling in');
  assert.ok(peak(0) > 20000, 'opening bell');
  assert.ok(peak(119) < 100, 'quiet just before');
  assert.ok(peak(120) > 20000, 'closing bell');
  assert.ok(peak(60) > 5000 && peak(60) < 15000, 'softer interval bell');
});

test('every bell is audible, unclipped and fades out', () => {
  for (const name of Object.keys(VOICES)) {
    const pcm = renderBell(name);
    const peak = pcm.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    assert.ok(peak > 25000 && peak < 32767, name);
    assert.ok(Math.abs(pcm[pcm.length - 1]) < 100, name);
  }
});

test('every app file is available offline', () => {
  const root = new URL('../', import.meta.url);
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  for (const dir of ['js', 'css', 'icons']) {
    for (const file of readdirSync(new URL(dir, root))) assert.ok(sw.includes(`'${dir}/${file}'`), `${dir}/${file} is missing from sw.js`);
  }
});

test('text is readable in every theme', () => {
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const themes = [...css.matchAll(/:root\[data-theme='(\w+)'\] \{([^}]*)\}/g)];
  assert.equal(themes.length, 4);
  for (const [, name, block] of themes) {
    const v = Object.fromEntries([...block.matchAll(/--([\w-]+): (#\w{6})/g)].map((m) => [m[1], m[2]]));
    for (const [ink, paper] of [['text', 'bg'], ['text', 'surface'], ['muted', 'bg'], ['muted', 'surface'], ['on-accent', 'accent']]) {
      assert.ok(contrast(v[ink], v[paper]) >= 4.5, `${name}: ${ink} on ${paper} is ${contrast(v[ink], v[paper]).toFixed(2)}`);
    }
  }
});
