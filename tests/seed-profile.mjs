import { seal } from '../src/profile.js';

// Only for a fresh disposable Playwright profile. No live credentials.
export async function seedProfile(worker, data, store) {
  if (!store) return worker.evaluate(values => chrome.storage.local.set(values), data);
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const secret = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const encrypted = {};
  for (const [name,value] of Object.entries(data)) encrypted[name] = await seal(name, value, secret);
  await worker.evaluate(async ({raw,encrypted}) => {
    const key = await crypto.subtle.importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['encrypt','decrypt']);
    await new Promise((resolve,reject) => {
      const req = indexedDB.open('dcview-profile', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('keys');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('keys', 'readwrite');
        tx.objectStore('keys').add(key, 'local');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
    await chrome.storage.local.set(encrypted);
  }, {raw:[...raw],encrypted});
}
