// Only the store edition uses this new local format. Existing unpacked
// installations and their backups keep the original storage layout.
let keyPromise;
async function loadKey() {
  const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dcview-profile', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('keys');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      // Serialize the first open from a new popup and the service worker.
      const tx = db.transaction('keys', 'readwrite');
      const store = tx.objectStore('keys');
      const existing = store.get('local');
      existing.onsuccess = () => { if (!existing.result) store.add(candidate, 'local'); };
      tx.oncomplete = () => { db.close(); resolve(existing.result || candidate); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
function key() {
  return keyPromise ??= loadKey().catch(error => { keyPromise = null; throw error; });
}

const bytes = s => new TextEncoder().encode(s);
export async function seal(name, value, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const out = await crypto.subtle.encrypt({ name:'AES-GCM', iv, additionalData:bytes(name) }, secret, bytes(JSON.stringify(value)));
  // Chrome storage uses JSON serialization. Chunk large bookmark collections.
  const view = new Uint8Array(out);
  let binary = '';
  for (let n = 0; n < view.length; n += 8192) binary += String.fromCharCode(...view.subarray(n, n + 8192));
  return { iv:[...iv], ciphertext:btoa(binary) };
}

export async function openValue(name, value, secret) {
  if (value === undefined) return;
  const data = Uint8Array.from(atob(value.ciphertext), c => c.charCodeAt(0));
  const out = await crypto.subtle.decrypt({ name:'AES-GCM', iv:new Uint8Array(value.iv), additionalData:bytes(name) }, secret, data);
  return JSON.parse(new TextDecoder().decode(out));
}

export async function getProfile(names) {
  const values = await chrome.storage.local.get(names);
  if (!__WEBSTORE__) return values;
  for (const name of Object.keys(values)) values[name] = await openValue(name, values[name], await key());
  return values;
}

let pending = Promise.resolve();
export function setProfile(name, value) {
  if (!__WEBSTORE__) return chrome.storage.local.set({ [name]:value });
  const save = pending.then(async () => chrome.storage.local.set({ [name]:await seal(name, value, await key()) }));
  pending = save.catch(() => {});
  return save;
}

export function onReadingChange(listener, onError) {
  let queue = Promise.resolve();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !(changes.reading || changes.saved)) return;
    if (!__WEBSTORE__) return listener(changes);
    queue = queue.then(async () => {
      const decoded = {};
      for (const name of ['reading','saved']) {
        if (changes[name]) decoded[name] = { newValue:await openValue(name, changes[name].newValue, await key()) };
      }
      listener(decoded);
    }).catch(onError);
  });
}
