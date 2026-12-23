const siteOrigin = 'https://joho.kaijo.ed.jp';
const descriptor = { appId: 'pythoneditor', mode: 'course', appVersion: '0.1.2 BETA', guideRevision: 1 };
const protocol = 'joho-help-desk-embed-v1';

export const courseHelpURL = siteOrigin + '/help-desk/preview/?app=pythoneditor&mode=course';

export function mountCourseHelpDesk(section, { isActive, onClose }) {
  section.classList.add('senpai-help-desk');
  const notice = document.createElement('div');
  notice.className = 'senpai-help-notice';
  const status = document.createElement('p');
  status.tabIndex = -1;
  status.setAttribute('role', 'status');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = '再試行';
  const link = document.createElement('a');
  link.href = courseHelpURL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Python講座のヘルプを別タブで開く';
  notice.append(status, retry, link);
  section.append(notice);
  let state = 'idle', frame, port, token, timer;

  function discard() {
    clearTimeout(timer);
    port?.close();
    frame?.remove();
    frame = port = token = undefined;
  }

  function update(nextState, text = '', canRetry = true) {
    state = nextState;
    section.dataset.state = nextState;
    status.textContent = text;
    notice.hidden = nextState === 'ready';
    retry.hidden = nextState !== 'failed' || !canRetry;
  }

  function focus() {
    if (!isActive()) return;
    if (state === 'ready') {
      frame.focus({ preventScroll: true });
      port.postMessage({ type: 'focus-tab' });
    } else (state === 'failed' ? retry.hidden ? link : retry : status).focus({ preventScroll: true });
  }

  function syncAppearance() {
    if (!port) return;
    const preferences = window.siteDisplaySettings?.getState();
    const theme = preferences?.theme || document.documentElement.dataset.theme;
    const value = preferences?.textScale ?? 100;
    port.postMessage({ type: 'appearance',
      theme: ['light', 'dark'].includes(theme) ? theme : 'auto',
      textScale: Math.min(150, Math.max(90, Math.round(value)))
    });
  }

  function failed(text) {
    const moveFocus = document.activeElement === frame || document.activeElement === status;
    discard();
    update('failed', text);
    if (moveFocus) focus();
  }

  function load() {
    discard();
    if (location.origin !== siteOrigin) {
      update('failed', '別タブで公開ヘルプを開けます。', false);
      return;
    }
    update('loading', 'ヘルプを読み込んでいます…');
    token = Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
    const url = new URL('/help-desk/preview/embed.html', siteOrigin);
    url.search = new URLSearchParams({ app: descriptor.appId, mode: descriptor.mode,
      appVersion: descriptor.appVersion, guideRevision: descriptor.guideRevision });
    url.hash = token;
    const nextFrame = document.createElement('iframe');
    nextFrame.title = 'Python講座のヘルプと検索';
    nextFrame.referrerPolicy = 'no-referrer';
    nextFrame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    nextFrame.hidden = true;
    nextFrame.src = url.href;
    let loaded = false;
    nextFrame.addEventListener('load', () => {
      if (frame !== nextFrame) return;
      if (loaded) failed('ヘルプのページが切り替わりました。');
      loaded = true;
    });
    frame = nextFrame;
    section.prepend(frame);
    timer = setTimeout(() => failed('小窓のヘルプを読み込めませんでした。'), 10000);
  }

  addEventListener('message', event => {
    if (state !== 'loading' || event.origin !== 'null' || event.source !== frame?.contentWindow) return;
    const message = event.data;
    if (message?.type !== protocol || message.token !== token ||
        Object.entries(descriptor).some(([key, value]) => message[key] !== value)) return;
    if (message.state === 'unavailable' && event.ports.length === 0) {
      failed('この版のヘルプを読み込めませんでした。');
      return;
    }
    if (message.state !== 'ready' || event.ports.length !== 1) return;
    clearTimeout(timer);
    port = event.ports[0];
    port.onmessage = ({ data }) => {
      if (data?.type === 'close' && isActive() && document.activeElement === frame) onClose();
    };
    const selector = section.closest('.senpai-window')?.querySelector('.tool-help__topics');
    const wasWaiting = document.activeElement === status || document.activeElement === selector;
    frame.hidden = false;
    update('ready');
    syncAppearance();
    if (wasWaiting) focus();
  });

  retry.addEventListener('click', () => { load(); focus(); });
  document.addEventListener('joho:display-settings-change', syncAppearance);
  new MutationObserver(syncAppearance).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme']
  });
  return {
    open() {
      if (state === 'idle') load();
      focus();
    },
    reset() {
      discard();
      update('idle');
      if (isActive()) load();
    },
  };
}
