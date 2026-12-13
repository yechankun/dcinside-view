import { appendVoice, galleryContext, isReaderFrame, whenBodyReady } from './shared.js';

if (window === top || isReaderFrame()) whenBodyReady(install);

function install(body) {
  try { galleryContext(location.href); } catch { return; }
  if (document.documentElement.dataset.dcVoiceInstalled) return;
  document.documentElement.dataset.dcVoiceInstalled = 'true';

  const targets = new Map();
  const mic = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>';
  let queued = false;
  let lastFocused;

  async function openRecorder(textarea, button) {
    const targetId = textarea.dataset.dcVoiceId;
    if (!targetId || button.disabled) return;
    button.disabled = true;
    const box = textarea.closest('.cmt_write_box');
    const nickname = box?.querySelector('input[id^="name_"]')?.value || 'ㅇㅇ';
    try {
      const result = await chrome.runtime.sendMessage({ type: 'OPEN_RECORDER', targetId, nickname, title: document.title });
      if (!result?.ok) throw new Error(result?.error || '녹음 창을 열지 못했습니다.');
      button.title = '녹음 창에서 음성을 녹음하거나 파일을 선택하세요.';
    } catch (error) {
      const notice = box?.querySelector('[data-dc-voice-status]');
      if (notice) notice.textContent = error.message || '확장프로그램을 다시 로드하고 페이지를 새로고침해 주세요.';
    } finally { button.disabled = false; }
  }

  function scan() {
    queued = false;
    for (const [id, entry] of targets) if (!entry.textarea.isConnected) targets.delete(id);
    for (const box of document.querySelectorAll('.cmt_write_box')) {
      const textarea = box.querySelector('textarea[id^="memo_"]');
      const toolbar = box.querySelector('.dccon_guidebox');
      if (!textarea || !toolbar || !box.querySelector('.repley_add, .repley_add_vote, .nec_repley_add')) continue;
      if (textarea.dataset.dcVoiceId && targets.has(textarea.dataset.dcVoiceId) && toolbar.querySelector('[data-dc-voice-button]')) continue;
      toolbar.querySelector('[data-dc-voice-button]')?.remove();
      const id = crypto.randomUUID();
      textarea.dataset.dcVoiceId = id;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn_white small';
      button.dataset.dcVoiceButton = '';
      button.innerHTML = mic + '<span>보이스리플</span>';
      button.style.cssText = 'display:inline-flex;align-items:center;gap:5px;margin-left:4px;vertical-align:middle;cursor:pointer';
      button.title = '마이크로 녹음하거나 음성 파일을 첨부합니다.';
      button.addEventListener('click', event => { if (event.isTrusted) openRecorder(textarea, button); });
      toolbar.append(button);
      let status = box.querySelector('[data-dc-voice-status]');
      if (!status) {
        status = document.createElement('span');
        status.dataset.dcVoiceStatus = '';
        status.setAttribute('role', 'status');
        status.style.cssText = 'display:block;font:12px/1.6 "Malgun Gothic",sans-serif;color:#3b4890;margin:4px 0;overflow-wrap:anywhere';
        box.querySelector('.cmt_txt_cont')?.append(status);
      }
      textarea.addEventListener('focus', () => { lastFocused = id; });
      targets.set(id, { textarea, button, status });
    }
  }

  const observer = new MutationObserver(records => {
    if (queued || !records.some(record => record.addedNodes.length || record.removedNodes.length)) return;
    queued = true;
    requestAnimationFrame(scan);
  });
  observer.observe(body, { childList: true, subtree: true });
  scan();

  chrome.runtime.onMessage.addListener((request, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    if (document.documentElement.hasAttribute('data-dcr-pane')) {
      if (request.type === 'APPEND_VOICE') respond({ ok: false, error: '다른 글을 읽는 중입니다. 원래 게시글에서 다시 시도해 주세요.' });
      return;
    }
    if (request.type === 'FOCUS_VOICE') {
      const entry = targets.get(lastFocused) || targets.values().next().value;
      if (entry) { entry.button.scrollIntoView({ block: 'center', behavior: 'smooth' }); entry.button.focus(); }
      respond({ ok: Boolean(entry) });
    }
    if (request.type === 'APPEND_VOICE') {
      const entry = targets.get(request.targetId);
      if (!entry?.textarea.isConnected) { respond({ ok: false, error: '대상 댓글창이 닫혔습니다. 소스를 복사해 댓글창에 붙여 넣어 주세요.' }); return; }
      try {
        const textarea = entry.textarea;
        const next = appendVoice(textarea.value, request.markup, textarea.maxLength);
        // Native setter also notifies frameworks that track the value property.
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textarea, next);
        textarea.focus();
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));
        textarea.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
        entry.status.textContent = '음성이 첨부되었습니다. 댓글을 게시하려면 등록을 눌러 주세요.';
        textarea.scrollIntoView({ block: 'center', behavior: 'smooth' });
        respond({ ok: true });
      } catch (error) { respond({ ok: false, error: error.message }); }
    }
  });
}
