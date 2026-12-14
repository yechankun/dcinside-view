import { defaults, pageScales, postURL, preferences } from './reading.js';
import { newer } from './release.js';
import { getProfile, setProfile, onReadingChange } from './profile.js';

const byId = id => document.getElementById(id);
const form = byId('settings');
for (const value of pageScales) byId('pageScale').add(new Option(value + '%', value));
if (!__WEBSTORE__) {
  const version = chrome.runtime.getManifest().version;
  const button = byId('update');
  const displayUpdate = info => {
    const ready = newer(info?.version, version);
    button.textContent = ready ? 'v' + info.version + ' 업데이트' : 'v' + version + ' · 업데이트 확인';
    button.classList.toggle('available', ready);
  };
  chrome.management.getSelf().then(async self => {
    if (self.installType !== 'development') return;
    displayUpdate((await chrome.storage.local.get('releaseInfo')).releaseInfo);
    button.hidden = false;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.releaseInfo) displayUpdate(changes.releaseInfo.newValue);
    });
  });
}
let library = [];

function error(message) {
  byId('error').hidden = !message;
  byId('error').textContent = message;
}

function displayList() {
  const filter = byId('find').value.trim().toLowerCase();
  const list = byId('saved');
  list.replaceChildren();
  byId('count').textContent = library.length;
  for (const item of library) {
    const url = postURL(item.url);
    if (!url) continue;
    const gallery = new URL(url).searchParams.get('id');
    if (!(item.title + ' ' + gallery).toLowerCase().includes(filter)) continue;
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.textContent = item.title;
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const meta = document.createElement('small');
    meta.textContent = gallery + ' · ' + new Date(item.date).toLocaleDateString('ko-KR');
    link.append(meta);
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.title = '저장 해제';
    remove.setAttribute('aria-label', item.title + ' 저장 해제');
    remove.addEventListener('click', async () => {
      try {
        const result = await chrome.runtime.sendMessage({ type: 'SAVE_POST', url, save: false });
        error(result.ok ? '' : result.error);
      } catch { error('저장한 글을 변경할 수 없습니다. 다시 시도해 주세요.'); }
    });
    li.append(link, remove);
    list.append(li);
  }
  byId('empty').hidden = list.childElementCount > 0;
  byId('empty').textContent = library.length ? '검색 결과가 없습니다.' : '아직 저장한 글이 없습니다.\n화면 개선을 켠 뒤 글 제목 옆의\n책갈피를 눌러 보세요.';
}

function showLibrary(show) {
  byId('library').hidden = !show;
  form.hidden = show;
  byId('settingsTab').setAttribute('aria-pressed', String(!show));
  byId('savedTab').setAttribute('aria-pressed', String(show));
  if (show) byId('find').focus();
}
if (location.hash === '#saved') showLibrary(true);

function displaySettings(data) {
  const settings = preferences(data);
  document.documentElement.dataset.theme = settings.enabled ? settings.theme : 'light';
  for (const [key, value] of Object.entries(settings)) {
    const input = form.elements.namedItem(key);
    if (typeof value === 'boolean') input.checked = value;
    else if (input.value !== String(value) && input !== document.activeElement) input.value = value;
  }
  byId('details').disabled = !settings.enabled;
}

form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('input', async () => {
  const settings = {};
  for (const key of Object.keys(defaults)) {
    const input = form.elements.namedItem(key);
    settings[key] = input.type === 'checkbox' ? input.checked : input.value;
  }
  settings.pageScale = Number(settings.pageScale);
  byId('details').disabled = !settings.enabled;
  try {
    await setProfile('reading', preferences(settings));
    error('');
  } catch { error('설정을 저장하지 못했습니다. 다시 시도해 주세요.'); }
});
byId('settingsTab').onclick = () => showLibrary(false);
byId('savedTab').onclick = () => showLibrary(true);
byId('find').oninput = displayList;
byId('voice').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: 'FOCUS_VOICE' });
    if (!response?.ok) throw new Error();
    window.close();
  } catch { await chrome.tabs.create({ url: chrome.runtime.getURL('help.html') }); }
};
const readError = () => error('이 기기의 설정을 읽지 못했습니다. 확장 프로그램을 다시 열어 주세요.');
onReadingChange(changes => {
  if (changes.reading) displaySettings(changes.reading.newValue);
  if (changes.saved) {
    library = changes.saved.newValue || [];
    displayList();
  }
}, readError);
getProfile(['reading', 'saved']).then(({ reading, saved }) => {
  displaySettings(reading);
  library = saved || [];
  displayList();
}).catch(readError);
