// Encryption for the synced copy, using only the browser's built-in Web Crypto:
// PBKDF2-SHA-256 turns the passphrase into a key, AES-256-GCM encrypts.

const ITERATIONS = 600_000;

export function toBase64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

export function fromBase64(text) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

export function newSalt() {
  return toBase64(crypto.getRandomValues(new Uint8Array(16)));
}

/** The key is non-extractable: it can be used, but not read back out. */
export async function deriveKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations: ITERATIONS },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function encrypt(value, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // must be new every time
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ app: 'quiet-bell', version: 1, salt, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) });
}

/** Throws if the key is wrong or the data was altered. */
export async function decrypt(envelope, key) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data));
  return JSON.parse(new TextDecoder().decode(plain));
}
