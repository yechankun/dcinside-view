const ALLOWED = new Set([
  'https://json2.dcinside.com/json0/app_check_A_rina_one_new.php',
  'https://msign.dcinside.com/auth/mobile_app_verification',
  'https://upload.dcinside.com/_app_vr_board.php',
  'https://android.clients.google.com/checkin',
  'https://android.apis.google.com/c2dm/register3',
  'https://firebaseinstallations.googleapis.com/v1/projects/dcinside-b3f40/installations',
]);

export const voiceOrigins = Array.from(ALLOWED, url => new URL(url).origin + '/*');

export async function limitedFetch(input, options = {}) {
  const url = new URL(input);
  if (!ALLOWED.has(url.origin + url.pathname) || url.search || url.hash) throw new Error('허용되지 않은 네트워크 요청입니다.');
  // Notification subscriptions are unnecessary for voice uploads.
  if (options.body instanceof URLSearchParams && options.body.has('X-gcm.topic')) throw new Error('알림 구독은 사용하지 않습니다.');
  const headers = new Headers(options.headers);
  headers.delete('User-Agent');
  headers.delete('Referer');
  return fetch(url, { ...options, headers, credentials: 'omit', redirect: 'error', signal: options.signal ?? AbortSignal.timeout(25000) });
}

export function networkRules(extensionId) {
  const groups = [
    { hosts: ['json2.dcinside.com', 'msign.dcinside.com', 'upload.dcinside.com'], ua: 'dcinside.app', referer: true },
    { hosts: ['android.clients.google.com', 'android.apis.google.com'], ua: 'com.google.android.gms/254932038 (Linux; U; Android 16)' },
    { hosts: ['firebaseinstallations.googleapis.com'], ua: 'Dalvik/2.1.0 (Linux; U; Android 16)' },
  ];
  return groups.map((group, index) => ({
    id: index + 1,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        { header: 'User-Agent', operation: 'set', value: group.ua },
        ...(group.referer ? [{ header: 'Referer', operation: 'set', value: 'http://www.dcinside.com/' }] : []),
      ],
    },
    condition: { initiatorDomains: [extensionId], requestDomains: group.hosts, resourceTypes: ['xmlhttprequest'] },
  }));
}
