const api = 'https://api.github.com/repos/yechankun/dcinside-view/releases/';
export const downloadOrigins = ['https://api.github.com/*', 'https://release-assets.githubusercontent.com/*'];
export const releases = 'https://github.com/yechankun/dcinside-view/releases/';
export const maxBytes = 8 * 1024 * 1024;

export function newer(version, installed) {
  if (![version, installed].every(v => /^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){2}$/.test(v) &&
    v.split('.').every(x => +x <= 65535))) return false;
  const other = installed.split('.');
  for (const [i, n] of version.split('.').entries()) {
    if (+n !== +other[i]) return +n > +other[i];
  }
  return false;
}

export async function latest() {
  const response = await fetch(api + 'latest', {
    credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('GitHub에서 버전을 확인하지 못했습니다. 잠시 뒤 다시 시도하세요.');
  const data = await response.json();
  const version = data.tag_name?.replace(/^v/, '');
  if (!version || !newer(version, '0.0.0') || data.draft !== false || data.prerelease !== false ||
      data.html_url !== releases + 'tag/v' + version) throw new Error('정식 릴리즈를 확인할 수 없습니다.');
  const zip = data.assets.find(item => item.name === 'dcinside-view.zip');
  if (!zip || !Number.isSafeInteger(zip.id) || zip.id <= 0 || !Number.isSafeInteger(zip.size) ||
      zip.size <= 0 || zip.size > maxBytes || !/^sha256:[a-f0-9]{64}$/.test(zip.digest)) {
    throw new Error('설치 ZIP이나 체크섬이 올바르지 않습니다.');
  }
  return { version, id: zip.id, size: zip.size, digest: zip.digest };
}

export async function download(release) {
  const response = await fetch(api + 'assets/' + release.id, {
    headers: { Accept: 'application/octet-stream' }, credentials: 'omit', cache: 'no-store',
    signal: AbortSignal.timeout(45000),
  });
  const url = new URL(response.url);
  if (!response.ok || !(url.href === api + 'assets/' + release.id ||
    (url.origin === 'https://release-assets.githubusercontent.com' && url.pathname.startsWith('/github-production-release-asset/1494856494/')))) {
    throw new Error('디시뷰의 설치 ZIP을 받지 못했습니다.');
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (bytes.length !== release.size || 'sha256:' + Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== release.digest) {
    throw new Error('ZIP의 SHA-256이 GitHub 릴리즈와 다릅니다. 업데이트를 중단했습니다.');
  }
  return bytes;
}

export async function showUpdate(version) {
  const available = newer(version, chrome.runtime.getManifest().version);
  await chrome.storage.local.set({ releaseInfo: { version, time: Date.now() } });
  await chrome.action.setBadgeBackgroundColor({ color: '#2452bd' });
  await chrome.action.setBadgeText({ text: available ? '↑' : '' });
  await chrome.action.setTitle({ title: available ? '디시뷰 ' + version + ' 업데이트' : chrome.runtime.getManifest().action.default_title });
}
