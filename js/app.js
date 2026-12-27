// Connects the screen to everything else. Settings and choices are at the top.

import { startSit, elapsedMs, pauseSit, resumeSit, isComplete, settlingMs, trackPosition, toSession } from './timer.js';
import { $, ask, chips, clockText, download, drawChart, drawEntries, drawTiles, duration, fullDay, make, plural } from './ui.js';
import { localDay, inPeriod, summarise, countAtLeast, streaks, buckets, toCsv } from './stats.js';
import { createStore } from './store.js';
import { createPlayer, VOICES } from './bells.js';
import { createRing, drawBackdrop } from './art.js';
import { friezes, panel, seal } from './paintings.js';
import { timeAxis } from './chart.js';
import { UNITS } from './workouts.js';
import { createTraining } from './training.js';
import { connect, syncOnce, loadConfig, saveConfig, clearConfig } from './sync.js';

const PRESETS = [5, 10, 15, 20, 30, 45, 60, null]; // minutes; null = open-ended
const INTERVALS = [0, 1, 2, 3, 5, 10, 15, 20, 30]; // minutes; 0 = off
const THRESHOLDS = [10, 20, 30, 45, 60]; // minutes, for "sits of at least…"
const MAX_MINUTES = 240;
const SETTLE_SEC = 10; // time to settle in before the first bell; 0 = none
const THEMES = {
  wave: { label: 'Great Wave', bar: '#1f3f66' },
  fresco: { label: 'Florentine fresco', bar: '#d9c7a3' },
  dusk: { label: 'Tibetan dusk', bar: '#1a1428' },
  paper: { label: 'Zen paper', bar: '#f2ebdb' },
};
const PERIODS = { '7d': 'Last 7 days', '30d': 'Last 30 days', '12m': 'Last 12 months', all: 'All time' };
// The parts of the app. Each screen named here is a <section id="view-…">.
const SECTIONS = {
  sit: { name: 'Quiet Bell', about: 'Meditation', screens: [['sit', 'Sit'], ['journal', 'Journal'], ['reflections', 'Reflections']] },
  strength: { name: 'Iron Lotus', about: 'Strength training', screens: [['strength', 'Log'], ['records', 'Journal']] },
  run: { name: 'Cloud Path', about: 'Running', screens: [['run', 'Log'], ['records', 'Journal']] },
};
const HOME_AGAIN_MS = 5 * 60_000; // away this long counts as opening the app again
const usesMiles = /-(US|LR)\b/.test(navigator.language);
const DEFAULTS = { theme: 'wave', minutes: 20, intervalMin: 0, voice: 'bowl', volume: 0.8, keepAwake: true, period: 'all', customThreshold: 25,
  units: usesMiles ? 'imperial' : 'metric', runKind: 'treadmill', runFilter: 'all' };
const PAGE = 20; // journal entries shown at a time

// ---------- Small helpers ----------

const readJson = (key) => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
const settings = { ...DEFAULTS, ...readJson('quiet-bell.settings') };
// The first time the new paintings are available, show one of them.
if (!settings.paintingsSeen) Object.assign(settings, { theme: DEFAULTS.theme, paintingsSeen: true });
function set(changes) {
  Object.assign(settings, changes);
  localStorage.setItem('quiet-bell.settings', JSON.stringify(settings));
}

// ---------- State ----------

const store = createStore(localStorage, () => { renderJournal(); renderTraining(); renderSummary(); requestSync(); });
const player = createPlayer($('audio'));
const setProgress = createRing($('ring-art'));
for (const host of document.querySelectorAll('.backdrop')) drawBackdrop(host);

let view = 'home';
let section = null; // 'sit', 'strength' or 'run'; null on the home screen
let hiddenAt = null;
let sit = null; // the sit in progress
let finished = null; // the session just completed, while its note is open
let shown = PAGE;

// ---------- Navigation and theme ----------

const VIEWS = ['home', 'sit', 'journal', 'reflections', 'strength', 'run', 'records', 'settings'];

function show(name) {
  if (view === 'reflections') syncSummary();
  view = name;
  if (name === 'home' || name === 'settings') section = null;
  else if (SECTIONS[name]) section = name;
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== name;

  const screens = [['home', 'Home'], ...(section ? SECTIONS[section].screens : [['settings', 'Settings']])];
  $('nav').replaceChildren(...screens.map(([target, label]) => {
    const button = make('button', label, { type: 'button' });
    button.dataset.view = target;
    if (target === name) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => go(target));
    return button;
  }));
  training.arrive(name);
  renderJournal();
  renderTraining();
}

/** Move by choice of the user, so that the phone's Back button returns home. */
function go(name) {
  if (name === 'home' && history.state?.inside) return history.back(); // shows home below
  if (view === 'home' && name !== 'home') history.pushState({ inside: true }, '');
  show(name);
}
window.addEventListener('popstate', () => {
  if (!sit) return show('home');
  history.pushState({ inside: true }, ''); // stay with the sit, but offer to end it
  if (!$('dialog').open) end();
});

const training = createTraining({ records: store.workouts, settings, set, periods: PERIODS, show });
const renderTraining = () => training.render(view, section);

for (const page of document.querySelectorAll('.page')) page.prepend(...friezes());
$('credit').prepend(seal('SR'));

$('sections').replaceChildren(...Object.entries(SECTIONS).map(([key, { name, about }]) => {
  const button = make('button', '', { type: 'button', id: `open-${key}` });
  const words = make('span', '', { className: 'words' });
  words.append(make('strong', name), make('span', about));
  button.append(panel(key), words);
  button.addEventListener('click', () => go(key));
  return button;
}));

function applyUnits() {
  chips($('units'), Object.entries(UNITS).map(([k, u]) => [k, u.label]), (k) => k === settings.units, (units) => {
    set({ units });
    applyUnits();
  });
  training.resetForms(); // half-typed numbers would change their meaning
}

function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  document.querySelector('meta[name=theme-color]').content = THEMES[settings.theme].bar;
  chips($('themes'), Object.entries(THEMES).map(([k, t]) => [k, t.label]), (k) => k === settings.theme, (theme) => {
    set({ theme });
    applyTheme();
  });
}

// ---------- The sit ----------

const ACTIVE = 'quiet-bell.active';
function rememberSit() {
  if (sit) localStorage.setItem(ACTIVE, JSON.stringify(sit));
  else localStorage.removeItem(ACTIVE);
}

function renderSit() {
  $('panel-idle').hidden = Boolean(sit || finished);
  $('panel-running').hidden = !sit;
  $('panel-done').hidden = !finished;
  document.body.classList.toggle('sitting', Boolean(sit));

  if (sit) {
    const ms = elapsedMs(sit, Date.now());
    const paused = sit.runningSince === null;
    const settling = Math.ceil(settlingMs(sit, Date.now()) / 1000);
    if (sit.plannedSec === null) {
      $('clock').textContent = clockText(Math.floor(ms / 1000));
      setProgress((ms % 3_600_000) / 3_600_000); // one full circle an hour
    } else {
      $('clock').textContent = clockText(Math.ceil(sit.plannedSec - ms / 1000));
      setProgress(ms / 1000 / sit.plannedSec);
    }
    $('clock-label').textContent = paused ? 'paused' : settling ? `first bell in ${settling}` : '';
    $('pause').textContent = paused ? 'Resume' : 'Pause';
    $('end').textContent = settling ? 'Cancel' : 'End';
  } else if (finished) {
    $('clock').textContent = clockText(finished.durationSec);
    $('clock-label').textContent = 'sit complete';
    setProgress(1);
  } else {
    const open = settings.minutes === null;
    $('clock').textContent = open ? 'Open' : clockText(settings.minutes * 60);
    $('clock-label').textContent = open ? 'sit until you are ready' : '';
    setProgress(1);
    chips($('presets'), PRESETS.map((m) => [m, m === null ? 'Open' : String(m)]), (m) => m === settings.minutes, (minutes) => {
      set({ minutes });
      renderSit();
    });
    $('minus').disabled = open || settings.minutes <= 1;
    $('plus').disabled = open || settings.minutes >= MAX_MINUTES;
  }
}

async function begin() {
  $('begin').disabled = true;
  const plannedSec = settings.minutes === null ? null : settings.minutes * 60;
  const intervalSec = settings.intervalMin * 60;
  $('audio-warning').hidden = true;
  try {
    await player.playTrack({ plannedSec, intervalSec, settleSec: SETTLE_SEC, voice: settings.voice }, settings.volume);
  } catch {
    $('audio-warning').hidden = false; // the sit still counts without a bell
  }
  $('begin').disabled = false;
  $('recover').hidden = true;
  document.querySelector('#open-sit .words span').textContent = SECTIONS.sit.about;
  sit = startSit({ plannedSec, intervalSec, settleSec: SETTLE_SEC, now: Date.now(), id: crypto.randomUUID() });
  rememberSit();
  setUpLockScreen();
  keepAwake();
  renderSit();
}

function pause() {
  if (!sit || sit.runningSince === null) return;
  sit = pauseSit(sit, Date.now());
  player.pause();
  rememberSit();
  renderSit();
}

function resume() {
  if (!sit || sit.runningSince !== null) return;
  sit = resumeSit(sit, Date.now());
  player.align(trackPosition(sit, Date.now()));
  if (player.trackActive()) player.resume().catch(() => { $('audio-warning').hidden = false; });
  rememberSit();
  keepAwake();
  renderSit();
}

/** Save the sit first, then offer the note: closing the app loses nothing. */
function finish(ms) {
  finished = toSession(sit, ms, Date.now());
  sit = null;
  store.add(finished);
  rememberSit();
  releaseScreen();
  if ($('dialog').open) $('dialog').close('');
  $('note').value = '';
  show('sit');
  renderSit();
}

/** Stop without saving anything. */
function abandon() {
  sit = null;
  player.pause();
  rememberSit();
  releaseScreen();
  renderSit();
}

async function end() {
  if (settlingMs(sit, Date.now()) > 0) return abandon();
  const ms = elapsedMs(sit, Date.now()); // time spent deciding is not counted
  const id = sit.id;
  const { value } = await ask(`End this sit after ${duration(ms / 1000)}?`, [['save', 'End and save', true], ['keep', 'Keep sitting'], ['discard', 'Discard']]);
  if (sit?.id !== id) return; // it reached its natural end meanwhile
  if (value === 'save') {
    player.ring(settings.voice, settings.volume).catch(() => {});
    finish(ms);
  } else if (value === 'discard') {
    abandon();
  }
}

function tick() {
  if (!sit || sit.runningSince === null) return;
  const now = Date.now();
  if (isComplete(sit, now)) {
    // Normally the track is playing its closing bell right now. If the audio
    // failed, ring separately.
    if (player.trackPlaying()) player.align(trackPosition(sit, now));
    else if (!$('audio').ended) player.ring(settings.voice, settings.volume).catch(() => {});
    finish(sit.plannedSec * 1000);
    return;
  }
  player.align(trackPosition(sit, now));
  if (now - sit.lastSeen > 10_000) {
    sit.lastSeen = now;
    rememberSit();
  }
  renderSit();
}

// A phone call, unplugged headphones or the lock-screen button stops the audio
// from outside. Pause the sit too, so clock and bell stay together.
$('audio').addEventListener('pause', () => {
  if (sit && sit.runningSince !== null && player.trackActive() && !isComplete(sit, Date.now())) pause();
});

function setUpLockScreen() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: 'Sitting', artist: 'Quiet Bell', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
  navigator.mediaSession.setActionHandler('play', resume);
  navigator.mediaSession.setActionHandler('pause', pause);
}

let screenLock = null;
async function keepAwake() {
  if (!settings.keepAwake || !sit || screenLock || !('wakeLock' in navigator)) return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!sit) return void lock.release();
    screenLock = lock;
    lock.addEventListener('release', () => { screenLock = null; });
  } catch { /* low battery or not allowed: the audio still carries the bell */ }
}
function releaseScreen() {
  screenLock?.release();
  screenLock = null;
}

/** If the app was closed in the middle of a sit, offer to keep it. */
function offerRecovery() {
  const old = readJson(ACTIVE);
  if (!old) return;
  const seenMs = elapsedMs(old, old.lastSeen);
  const fullMs = old.plannedSec === null ? 0 : old.plannedSec * 1000;
  const couldBeFull = fullMs > seenMs && elapsedMs(old, Date.now()) >= fullMs;
  if (seenMs < 1000 && !couldBeFull) return localStorage.removeItem(ACTIVE); // nothing to keep
  const when = new Date(old.start).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  $('recover-text').textContent = `The app closed during a sit that began ${when}. Keep it?`;
  $('recover-full').textContent = `Save all ${duration(fullMs / 1000)}`;
  $('recover-full').hidden = !couldBeFull;
  $('recover-seen').textContent = `Save ${duration(seenMs / 1000)}`;
  $('recover-seen').hidden = seenMs < 1000;
  $('recover').hidden = false;
  document.querySelector('#open-sit .words span').textContent = 'Meditation. You have an unfinished sit.';
  const settle = (ms) => () => {
    $('recover').hidden = true;
    localStorage.removeItem(ACTIVE);
    document.querySelector('#open-sit .words span').textContent = SECTIONS.sit.about;
    if (ms) store.add(toSession(old, ms, Date.now()));
  };
  $('recover-full').onclick = settle(fullMs);
  $('recover-seen').onclick = settle(seenMs);
  $('recover-discard').onclick = settle(0);
}

// ---------- Journal ----------

function renderJournal() {
  if (view !== 'journal') return;
  const today = localDay(new Date());
  const everything = store.list();
  const sessions = inPeriod(everything, settings.period, today);

  chips($('periods'), Object.entries(PERIODS), (p) => p === settings.period, (period) => {
    set({ period });
    shown = PAGE;
    renderJournal();
  });
  $('journal-empty').hidden = sessions.length > 0;
  $('journal-body').hidden = sessions.length === 0;
  if (!sessions.length) return;

  const s = summarise(sessions);
  const streak = streaks(everything, today);
  const tiles = [
    ['Total time', duration(s.totalSec)],
    ['Sits', String(s.count)],
    ['Average sit', duration(s.averageSec)],
    ['Median sit', duration(s.medianSec)],
    ['Longest sit', duration(s.longestSec)],
    ['Days practised', String(s.daysPractised)],
    ['Current streak', plural(streak.current, 'day')],
    ['Longest streak ever', plural(streak.longest, 'day')],
  ];
  drawTiles($('tiles'), tiles);
  drawChart('', buckets(sessions, settings.period, today), { period: settings.period, heading: 'Time', axis: timeAxis, format: duration, counted: 'sit' });

  renderThresholds(sessions);

  drawEntries($('history'), sessions.slice(0, shown), (session) => ({
    left: `${fullDay(session.day)}, ${new Date(session.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`,
    right: duration(session.durationSec),
    below: session.note,
  }), openSession);
  $('more').hidden = sessions.length <= shown;
}

function renderThresholds(sessions) {
  const lengths = [...new Set([...THRESHOLDS, settings.customThreshold])].sort((a, b) => a - b);
  const table = $('thresholds');
  table.replaceChildren();
  for (const minutes of lengths) {
    const n = countAtLeast(sessions, minutes);
    const meter = make('meter', '', { max: sessions.length, value: n });
    meter.setAttribute('aria-hidden', 'true');
    const cell = make('td');
    cell.append(meter);
    table.insertRow().append(make('th', `${minutes} min`, { scope: 'row' }), cell, make('td', `${n} (${Math.round((100 * n) / sessions.length)}%)`));
  }
}

async function openSession(session) {
  const when = new Date(session.start).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });
  const { value, note } = await ask(`${when}, ${duration(session.durationSec)}`, [['save', 'Save note', true], ['', 'Close'], ['delete', 'Delete sit']], session.note);
  if (value === 'save') store.setNote(session.id, note.trim());
  if (value === 'delete') {
    const sure = await ask('Delete this sit from your journal?', [['yes', 'Delete'], ['', 'Keep it', true]]);
    if (sure.value === 'yes') store.remove(session.id);
  }
}

// ---------- Reflections ----------

let summaryTimer = null;

/** Show the stored text, if it changed elsewhere, without moving the cursor. */
function renderSummary() {
  const box = $('summary');
  const { text } = store.summary();
  if (box.value === text) return;
  const { selectionStart, selectionEnd } = box;
  box.value = text;
  box.setSelectionRange(selectionStart, selectionEnd);
}

/** Saved on this device at every keystroke; synced once the writing pauses. */
function saveSummary() {
  try {
    store.setSummary($('summary').value);
    $('summary-status').textContent = 'Saved';
  } catch {
    $('summary-status').textContent = 'Could not be saved: this browser’s storage is full. Copy your text somewhere safe.';
  }
  clearTimeout(summaryTimer);
  summaryTimer = setTimeout(syncSummary, 5000);
}

function syncSummary() {
  if (summaryTimer === null) return;
  clearTimeout(summaryTimer);
  summaryTimer = null;
  requestSync();
}

// ---------- Sync ----------

let config = null;
let syncing = false;
let syncAgain = false;

const syncStatus = (text) => { $('sync-status').textContent = text; };

function renderSync() {
  $('sync-off').hidden = Boolean(config);
  $('sync-on').hidden = !config;
  $('sync-id').textContent = config?.gistId ?? '';
}

async function requestSync() {
  if (!config) return;
  if (syncing) { syncAgain = true; return; }
  syncing = true;
  syncStatus('Syncing…');
  try {
    do {
      syncAgain = false;
      await syncOnce(store, config);
    } while (syncAgain && config);
    if (config) syncStatus(`Synced at ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`);
  } catch (error) {
    syncStatus(error.message);
  } finally {
    syncing = false;
  }
}

async function connectSync(event) {
  event.preventDefault();
  $('connect').disabled = true;
  syncStatus('Connecting…');
  const details = { token: $('token').value.trim(), passphrase: $('passphrase').value, gistId: $('gist-id').value.trim() };
  try {
    let result = await connect(details);
    if (!result) {
      const { value } = await ask(
        'No synced journal was found in this GitHub account. Is this the first device you are connecting? If another device already syncs, copy its Sync ID here instead.',
        [['create', 'Yes, start a new one', true], ['', 'Go back']],
      );
      if (value !== 'create') return syncStatus('Not connected.');
      syncStatus('Connecting…');
      result = await connect({ ...details, create: true });
    }
    await saveConfig(result);
    config = result;
    $('sync-form').reset();
    renderSync();
    await requestSync();
  } catch (error) {
    syncStatus(error.message);
  } finally {
    $('connect').disabled = false;
  }
}

async function disconnect() {
  const { value } = await ask('Stop syncing on this device? Your sits stay here and on GitHub.', [['yes', 'Disconnect'], ['', 'Cancel', true]]);
  if (value !== 'yes') return;
  await clearConfig();
  config = null;
  renderSync();
  syncStatus('Disconnected.');
}

// ---------- Wiring ----------

$('minus').addEventListener('click', () => { set({ minutes: Math.max(1, settings.minutes - 1) }); renderSit(); });
$('plus').addEventListener('click', () => { set({ minutes: Math.min(MAX_MINUTES, settings.minutes + 1) }); renderSit(); });
$('interval').append(...INTERVALS.map((m) => make('option', m ? `every ${m} min` : 'off', { value: m })));
$('interval').value = settings.intervalMin;
$('interval').addEventListener('change', (e) => set({ intervalMin: Number(e.target.value) }));
$('begin').addEventListener('click', begin);
$('pause').addEventListener('click', () => (sit.runningSince === null ? resume() : pause()));
$('end').addEventListener('click', end);
$('done').addEventListener('click', () => {
  const note = $('note').value.trim();
  if (note) store.setNote(finished.id, note);
  finished = null;
  renderSit();
});
$('discard').addEventListener('click', () => {
  store.remove(finished.id);
  finished = null;
  renderSit();
});

$('more').addEventListener('click', () => { shown += PAGE; renderJournal(); });
$('export').addEventListener('click', () => download(`meditation-${localDay(new Date())}.csv`, toCsv(store.list())));
$('custom-threshold').value = settings.customThreshold;
$('custom-threshold').addEventListener('input', (e) => {
  if (!e.target.value || !e.target.validity.valid) return;
  set({ customThreshold: e.target.valueAsNumber });
  renderJournal();
});

$('voice').append(...Object.entries(VOICES).map(([k, v]) => make('option', v.label, { value: k })));
$('voice').value = settings.voice;
$('voice').addEventListener('change', (e) => set({ voice: e.target.value }));
$('volume').value = settings.volume;
$('volume').addEventListener('input', (e) => { set({ volume: e.target.valueAsNumber }); $('audio').volume = settings.volume; });
$('try-bell').addEventListener('click', () => player.ring(settings.voice, settings.volume).catch(() => {}));
$('keep-awake').checked = settings.keepAwake;
$('keep-awake').addEventListener('change', (e) => set({ keepAwake: e.target.checked }));

$('summary').addEventListener('input', saveSummary);
$('summary').addEventListener('blur', syncSummary);

$('sync-form').addEventListener('submit', connectSync);
$('sync-now').addEventListener('click', requestSync);
$('disconnect').addEventListener('click', disconnect);

setInterval(tick, 250);
window.addEventListener('resize', () => { renderJournal(); if (view === 'records') renderTraining(); });
window.addEventListener('online', requestSync);
window.addEventListener('storage', (e) => {
  if (e.key === store.key) renderJournal();
  if (e.key === store.workouts.key) renderTraining();
  if (e.key === store.summaryKey) renderSummary();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') {
    hiddenAt = Date.now();
    return syncSummary();
  }
  tick();
  const awayMs = hiddenAt === null ? 0 : Date.now() - hiddenAt;
  if (awayMs > HOME_AGAIN_MS && !sit && !finished && !$('dialog').open) go('home');
  keepAwake();
  renderJournal();
  requestSync();
});

set({}); // remember the settings, including the one-time theme change
applyTheme();
applyUnits();
history.replaceState(null, '');
show('home');
renderSummary();
offerRecovery();
renderSit();

navigator.storage?.persist?.(); // ask the browser not to clear the journal
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

try {
  config = (await loadConfig()) ?? null;
} catch {
  syncStatus('Sync settings could not be read in this browser.');
}
renderSync();
requestSync();
