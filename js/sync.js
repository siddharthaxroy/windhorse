// Sync through one secret GitHub gist holding the encrypted journal.
// Each sync reads the gist, merges it with this device, and writes back only
// if something changed. Nothing is ever overwritten without being merged first.

import { newSalt, deriveKey, encrypt, decrypt } from './crypto.js';
import { sameEntries, normaliseSummary } from './store.js';
import { normaliseWorkout } from './workouts.js';

const API = 'https://api.github.com/gists';
export const FILE = 'quiet-bell-journal.json'; // the app's first name; changing it would lose the synced journal

export class SyncError extends Error {}

async function call(token, url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
  } catch {
    throw new SyncError('GitHub could not be reached. Your sits are safe on this device and will sync later.');
  }
  if (response.ok) return response.json();
  const reasons = {
    401: 'GitHub did not accept the token. It may have expired; disconnect and connect with a new one.',
    403: 'GitHub refused. Check that the token has the Gists permission set to “Read and write”.',
    404: 'The synced journal was not found on GitHub, or the token has no Gists permission.',
  };
  throw new SyncError(reasons[response.status] ?? `GitHub answered with an error (${response.status}).`);
}

async function findGist(token) {
  for (let page = 1; ; page++) {
    const gists = await call(token, `${API}?per_page=100&page=${page}`);
    const match = gists.find((g) => g.files[FILE]);
    if (match) return match.id;
    if (gists.length < 100) return null;
  }
}

async function readEnvelope(token, gistId) {
  const gist = await call(token, `${API}/${encodeURIComponent(gistId)}`);
  const file = gist.files[FILE];
  if (!file) throw new SyncError('That gist does not contain a Windhorse journal.');
  let text = file.content;
  if (file.truncated) {
    // Files over 1 MB have to be fetched separately. No token is sent here.
    const raw = await fetch(file.raw_url, { cache: 'no-store' }).catch(() => null);
    if (!raw?.ok) throw new SyncError('The synced journal could not be downloaded completely.');
    text = await raw.text();
  }
  try {
    const envelope = JSON.parse(text);
    if (envelope.version === 1 && envelope.salt && envelope.iv && envelope.data) return envelope;
  } catch { /* reported below */ }
  throw new SyncError('The synced journal is not in a format this app can read.');
}

/**
 * Set up sync on this device. Returns the config to remember, or null when no
 * journal exists yet and `create` is false, so the app can ask first.
 */
export async function connect({ token, passphrase, gistId, create }) {
  const id = gistId || (await findGist(token));
  if (id) {
    const envelope = await readEnvelope(token, id);
    const key = await deriveKey(passphrase, envelope.salt);
    try {
      await decrypt(envelope, key);
    } catch {
      throw new SyncError('That passphrase does not open the synced journal.');
    }
    return { token, gistId: id, key, salt: envelope.salt };
  }
  if (!create) return null;
  const salt = newSalt();
  const key = await deriveKey(passphrase, salt);
  const gist = await call(token, API, {
    method: 'POST',
    body: JSON.stringify({
      description: 'Windhorse journal (encrypted)',
      public: false,
      files: { [FILE]: { content: await encrypt({ sessions: [], workouts: [], summary: null }, key, salt) } },
    }),
  });
  return { token, gistId: gist.id, key, salt };
}

export async function syncOnce(store, config) {
  const envelope = await readEnvelope(config.token, config.gistId);
  let remote;
  try {
    remote = await decrypt(envelope, config.key);
  } catch {
    throw new SyncError('The synced journal was encrypted with a different passphrase. Disconnect and connect again.');
  }
  // The first version of the app stored only a list of sessions.
  if (Array.isArray(remote)) remote = { sessions: remote, summary: null };
  store.mergeIn(remote.sessions);
  const remoteWorkouts = remote.workouts ?? []; // absent before version 2
  store.workouts.mergeIn(remoteWorkouts);
  store.mergeSummaryIn(remote.summary, config.gistId);
  const local = { sessions: store.all(), workouts: store.workouts.all(), summary: store.summary() };
  const sameSummary = JSON.stringify(local.summary) === JSON.stringify(normaliseSummary(remote.summary));
  const same = sameSummary
    && sameEntries(local.sessions, remote.sessions)
    && sameEntries(local.workouts, remoteWorkouts, normaliseWorkout);
  if (!same) await write(config, local);
  store.summarySynced(local.summary.updatedAt, config.gistId);
}

async function write(config, content) {
  await call(config.token, `${API}/${encodeURIComponent(config.gistId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: { [FILE]: { content: await encrypt(content, config.key, config.salt) } } }),
  });
}

// The sync config lives in IndexedDB because, unlike localStorage, it can hold
// a non-extractable key. The passphrase itself is never stored.
function idb(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('quiet-bell', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('config');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('config', mode);
      const request = action(tx.objectStore('config'));
      tx.oncomplete = () => { open.result.close(); resolve(request.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });
}
export const loadConfig = () => idb('readonly', (s) => s.get('sync'));
export const saveConfig = (config) => idb('readwrite', (s) => s.put(config, 'sync'));
export const clearConfig = () => idb('readwrite', (s) => s.delete('sync'));
