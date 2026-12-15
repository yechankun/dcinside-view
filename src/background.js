import { authenticate } from './auth.js';
import { galleryContext, portals, readingOrigins as origins, samePost, voiceMarkup } from './shared.js';
import { networkRules } from './network.js';
import { editSaved, postURL, preferences } from './reading.js';
import { latest, showUpdate } from './release.js';
import { getProfile, setProfile, onReadingChange } from './profile.js';

const rulesReady = chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [1, 2, 3], addRules: networkRules(chrome.runtime.id) });
// Attach a handler immediately; actual operations still report a rejected setup.
rulesReady.catch(() => {});

function recorderSender(sender) {
  return sender.id === chrome.runtime.id && sender.url?.split('?')[0] === chrome.runtime.getURL('recorder.html');
}

function isArticleFrame(sender) {
  if (!sender.frameId || !sender.documentId || sender.origin !== origins[0] || !postURL(sender.url)) return false;
  try { return origins.includes(new URL(sender.tab.url).origin); }
  catch { return false; }
}

async function targetFor(ticket) {
  if (!/^[a-f0-9-]{36}$/.test(ticket ?? '')) throw new Error('녹음 창을 다시 열어 주세요.');
  const key = 'target:' + ticket;
  const target = (await chrome.storage.session.get(key))[key];
  if (!target) throw new Error('원래 게시글에서 보이스리플 버튼을 다시 눌러 주세요.');
  return target;
}

async function handle(request, sender) {
  if (request.type === 'OPEN_RECORDER') {
    if (sender.id !== chrome.runtime.id || !sender.tab?.id || (sender.frameId !== 0 && !isArticleFrame(sender))) throw new Error('게시글에서 보이스리플 버튼을 눌러 주세요.');
    const context = galleryContext(sender.url);
    if (!/^[a-f0-9-]{36}$/.test(request.targetId ?? '')) throw new Error('댓글창을 찾지 못했습니다.');
    await rulesReady;
    const ticket = crypto.randomUUID();
    const target = { ...context, tabId: sender.tab.id, frameId: sender.frameId, documentId: sender.documentId,
      targetId: request.targetId, title: String(request.title || sender.tab.title || '').slice(0, 180),
      nickname: String(request.nickname || 'ㅇㅇ').slice(0, 40), created: Date.now() };
    await chrome.storage.session.set({ ['target:' + ticket]: target });
    try {
      await chrome.windows.create({ url: chrome.runtime.getURL('recorder.html') + '?ticket=' + ticket, type: 'popup', width: 510, height: 770, focused: true });
    } catch (error) {
      await chrome.storage.session.remove('target:' + ticket);
      throw error;
    }
    return { ok: true };
  }

  if (!recorderSender(sender)) throw new Error('허용되지 않은 요청입니다.');
  const target = await targetFor(request.ticket);
  if (request.type === 'GET_TARGET') return { ok: true, target };
  if (request.type === 'AUTHENTICATE') {
    await rulesReady;
    return { ok: true, appId: await authenticate(request.refresh === true) };
  }
  if (request.type === 'ATTACH_VOICE') {
    const markup = voiceMarkup(request.markup);
    let tab;
    try { tab = await chrome.tabs.get(target.tabId); }
    catch { throw new Error('원래 게시글 탭이 닫혔습니다. 소스를 복사해 원하는 댓글창에 붙여 넣어 주세요.'); }
    if (!target.frameId && !samePost(tab.url, target.url)) throw new Error('원래 탭이 다른 게시글로 바뀌었습니다. 소스를 복사해 원하는 댓글창에 붙여 넣어 주세요.');
    let reply;
    // A tab can display a different post by the time recording finishes.
    // Deliver only to the original document, even if a frame id is reused.
    const destination = target.documentId ? { documentId: target.documentId } : { frameId: 0 };
    try { reply = await chrome.tabs.sendMessage(target.tabId, { type: 'APPEND_VOICE', targetId: target.targetId, markup }, destination); }
    catch { throw new Error('원래 댓글창이 새로고침되었습니다. 소스를 복사해 댓글창에 붙여 넣어 주세요.'); }
    if (!reply?.ok) throw new Error(reply?.error || '댓글창에 첨부하지 못했습니다.');
    await chrome.tabs.update(target.tabId, { active: true });
    return { ok: true };
  }
  if (request.type === 'RELEASE_TARGET') {
    await chrome.storage.session.remove('target:' + request.ticket);
    return { ok: true };
  }
  throw new Error('지원하지 않는 요청입니다.');
}

chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (!['OPEN_RECORDER', 'GET_TARGET', 'AUTHENTICATE', 'ATTACH_VOICE', 'RELEASE_TARGET'].includes(request?.type)) return;
  handle(request, sender).then(respond, error => respond({ ok: false, error: error.message || '요청을 처리하지 못했습니다.' }));
  return true;
});

// Changing Chrome's tab zoom shows the zoom bubble after every navigation.
// Compensate for the existing browser zoom in the top document's CSS only.
async function pageSettings(reading, sender) {
  const settings = preferences(reading);
  if (settings.enabled && settings.pageScale && sender.frameId === 0 && sender.tab?.id) {
    const zoom = await chrome.tabs.getZoom(sender.tab.id).catch(() => 1);
    settings.cssZoom = settings.pageScale / (100 * zoom);
  }
  return settings;
}

// Keep titles and the search box in the extension popup. The toolbar icon
// must still open Settings when the user next clicks it.
async function openSaved(tab) {
  if (!tab?.active || !chrome.action.openPopup) throw new Error('저장한 글 팝업을 열 수 없습니다.');
  const tabId = tab.id;
  await chrome.action.setPopup({ tabId, popup:'panel.html#saved' });
  try {
    await chrome.action.openPopup({ windowId:tab.windowId });
  } finally {
    await chrome.action.setPopup({ tabId, popup:chrome.runtime.getManifest().action.default_popup });
  }
}

// A numbered list and its posts share the filter, never another gallery or
// another tab. Do not put the choice in links or the site's own storage.
function scopeGroup(sender) {
  if (!sender.tab?.id || sender.frameId !== 0 || sender.origin !== origins[0]) return;
  const url = new URL(sender.url);
  const match = url.pathname.match(/^(\/(?:(?:mgallery|mini|person)\/)?board)\/(?:lists|view)\/?$/);
  const id = url.searchParams.get('id');
  if (match && id) return match[1] + '/' + id;
}

// Keep the voice credentials in trusted storage. Page scripts can only request
// reading preferences and the canonical addresses needed for bookmark icons.
let saveQueue = Promise.resolve();
chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !['READING_STATE', 'SAVE_POST', 'KEEP_LIST', 'KEEP_SCOPE', 'OPEN_SAVED'].includes(request?.type)) return;
  const panel = sender.url?.split('#')[0] === chrome.runtime.getURL('panel.html');
  const embedded = !panel && sender.frameId !== 0;
  const portal = portals.get(sender.origin);
  if (portal) {
    if (embedded && !((portal === 'dccon' || portal === 'mall') &&
        sender.tab?.url?.startsWith('https://mall.dcinside.com/'))) return;
    if (request.type === 'READING_STATE') {
      getProfile('reading').then(({ reading }) => pageSettings(reading, sender)).then(settings =>
        respond({ ok:true, settings, urls:[] }), () => respond({ ok:false }));
      return true;
    }
    if (request.type !== 'OPEN_SAVED') return;
  } else {
    if (!panel && !origins.includes(sender.origin)) return;
    if (embedded && (!isArticleFrame(sender) || !['READING_STATE', 'SAVE_POST'].includes(request.type))) return;
  }
  const fail = error => respond({ ok: false, error: error.message });
  const key = 'readingTab:' + sender.tab?.id;
  const scopeKey = key + ':scope';
  if (request.type === 'OPEN_SAVED') {
    openSaved(sender.tab).then(() => respond({ ok: true }), fail);
  } else if (request.type === 'KEEP_SCOPE') {
    const group = scopeGroup(sender);
    if (!group || !['all','info','interest'].includes(request.scope)) return;
    chrome.storage.session.set({ [scopeKey]:{ group, scope:request.scope, time:Date.now() } }).then(() => respond({ ok:true }), fail);
  } else if (request.type === 'KEEP_LIST') {
    if (sender.origin !== origins[0] || !sender.tab?.id) return;
    const context = request.context;
    if (!context || !Array.isArray(context.posts) || context.posts.length > 100 ||
        !context.posts.every(post => postURL(post.url) === post.url) ||
        !/^https:\/\/gall\.dcinside\.com\/(?:(?:mgallery|mini|person)\/)?board\/lists\/?\?/.test(context.list) ||
        !(context.to === context.list || context.posts.some(post => post.url === context.to))) return;
    chrome.storage.session.set({ [key]: context }).then(() => respond({ ok: true }), fail);
  } else if (request.type === 'READING_STATE') {
    getProfile(['reading', 'saved']).then(async ({ reading, saved = [] }) => {
      const settings = await pageSettings(reading, sender);
      if (!settings.enabled) return respond({ ok: true, settings: { enabled: false }, urls: [] });
      const group = scopeGroup(sender);
      const session = group ? await chrome.storage.session.get([key, scopeKey]) : {};
      const context = session[key];
      const filter = session[scopeKey];
      const scope = filter && filter.group === group && Date.now() - filter.time < 3600000 ? filter.scope : undefined;
      const current = postURL(sender.url) || sender.url?.split('#')[0];
      const resume = context && Date.now() - context.time < 3600000 &&
        (context.to === current || context.list === current || context.posts.some(post => post.url === current));
      respond({ ok: true, settings, scope, urls: saved.map(item => item.url), context: resume ? context : null });
    }).catch(fail);
  } else {
    saveQueue = saveQueue.then(async () => {
      const { saved = [], reading } = await getProfile(['saved', 'reading']);
      if (!panel && !preferences(reading).enabled) throw new Error('화면 개선이 꺼져 있습니다.');
      await setProfile('saved', editSaved(saved, request));
      respond({ ok: true });
    }).catch(fail);
  }
  return true;
});

chrome.tabs.onRemoved.addListener(id => chrome.storage.session.remove(['readingTab:' + id, 'readingTab:' + id + ':scope']));

onReadingChange(changes => {
  if (changes.reading && !changes.reading.newValue?.enabled) {
    chrome.storage.session.get(null).then(data => chrome.storage.session.remove(Object.keys(data).filter(key => key.startsWith('readingTab:'))));
  }
  chrome.tabs.query({ url: [...origins, ...portals.keys()].map(origin => origin + '/*') }).then(tabs => {
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, { type: 'REFRESH_READING' }).catch(() => {});
    }
  });
}, () => console.warn('디시뷰의 기기 설정을 읽을 수 없습니다.'));

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
});

// Chrome Web Store builds discard this entire block and its imports at build time.
if (!__WEBSTORE__) {
  const updateAlarm = 'dcview-release';
  async function scheduleChecks() {
    if ((await chrome.management.getSelf()).installType !== 'development') return;
    if (!await chrome.alarms.get(updateAlarm)) {
      await chrome.alarms.create(updateAlarm, { delayInMinutes: 3, periodInMinutes: 360 });
    }
  }
  chrome.runtime.onStartup.addListener(scheduleChecks);
  chrome.alarms.onAlarm.addListener(async alarm => {
    if (alarm.name !== updateAlarm || (await chrome.storage.local.get('disableChecks')).disableChecks) return;
    try { await showUpdate((await latest()).version); }
    catch { /* Offline or rate limited. Keep the last successful result. */ }
  });
  chrome.runtime.onInstalled.addListener(async () => {
    await scheduleChecks();
    const { releaseInfo } = await chrome.storage.local.get('releaseInfo');
    if (releaseInfo?.version) await showUpdate(releaseInfo.version);
  });
}

// Keep only recent target references; no audio is stored here.
chrome.storage.session.get(null).then(values => {
  const stale = Object.entries(values).filter(([key, value]) => key.startsWith('target:') && Date.now() - (value?.created || 0) > 86400000).map(([key]) => key);
  if (stale.length) return chrome.storage.session.remove(stale);
}).catch(() => {});
