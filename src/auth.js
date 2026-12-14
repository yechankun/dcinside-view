import { DCInside } from '@green-1052/dcinside.js';
import { limitedFetch } from './network.js';
import { getProfile, setProfile } from './profile.js';

let clientPromise;

async function getClient() {
  clientPromise ??= (async () => {
    const client = new DCInside({ http: { fetch: limitedFetch, timeout: 25000 } });
    const { voiceDevice } = await getProfile('voiceDevice');
    if (voiceDevice) {
      try { client.auth.importCredentials(voiceDevice); }
      catch { await chrome.storage.local.remove('voiceDevice'); }
    }
    return client;
  })();
  return clientPromise;
}

export async function authenticate(refresh = false) {
  const client = await getClient();
  const appId = refresh ? (await client.auth.refreshAppId(), await client.auth.appId()) : await client.auth.appId();
  const credentials = client.auth.exportCredentials();
  if (credentials) await setProfile('voiceDevice', credentials);
  return appId;
}
