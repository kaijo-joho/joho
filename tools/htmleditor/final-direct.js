/* 中３のHTML最終課題だけを、既存のfm2提出フォームへ接続する。 */
(function () {
  'use strict';
  const protocol = 'html-editor.fm2-direct.v1';
  const form = 'https://script.google.com/macros/s/AKfycbzqjPPf0oZL4LwpoYyrAcHaks0jLYFXIQ9C9YmZ7BTYav2tu6FZb6SVwF94A5lxH4hu1g/exec?page=submit&year=2026&grade=3&pid=htmlfinal';
  const receiverOrigin = 'https://n-zpxcwq4wwpbqczzft2vt2nwt2h4q2eoerlfovmq-0lu-script.googleusercontent.com';
  function available() {
    const modes = new URLSearchParams(location.search).getAll('mode');
    // Eligibility is checked independently by the signed-in submission form.
    return window.top === window && location.origin === 'https://joho.kaijo.ed.jp' &&
      modes.length === 1 && modes[0] === 'final' && !!window.crypto?.subtle && !!window.HtmlFinalProject;
  }

  // Keep only the start time, never the archive, student or form values.
  // The in-memory copy also works if sessionStorage is unavailable.
  const pendingKey = 'joho.htmleditor.html-final-submit-unconfirmed.v1';
  let pendingSince = 0;
  function unconfirmedSince() {
    if (pendingSince) return pendingSince;
    try {
      const value = Number(window.sessionStorage.getItem(pendingKey));
      return Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000 ? value : 0;
    } catch (_) { return 0; }
  }
  function markUnconfirmed() {
    pendingSince = unconfirmedSince() || Date.now();
    try { window.sessionStorage.setItem(pendingKey, String(pendingSince)); } catch (_) { /* Keep the tab's memory copy. */ }
  }
  function clearUnconfirmed() {
    pendingSince = 0;
    try { window.sessionStorage.removeItem(pendingKey); } catch (_) { /* A retained marker is conservative. */ }
  }

  // Apps Script renders its UI in nested frames. The emitting document must
  // belong to this specific iframe, even when it has the expected origin.
  function withinFrame(source, frameWindow) {
    try {
      for (let node = source, depth = 0; node && depth < 8; depth++) {
        if (node === frameWindow) return true;
        if (node === window || node.parent === node) return false;
        node = node.parent;
      }
    } catch (_) { return false; }
    return false;
  }

  function open(snapshot, update, frame) {
    if (!available()) throw Error('このページから直接提出は利用できません。');
    const nonce = crypto.randomUUID();
    const href = new URL(form);
    href.searchParams.set('editorTransfer', nonce);
    if (frame) href.searchParams.set('editorEmbed', '1');
    const target = frame ? frame.contentWindow : window.open(href.href, '_blank');
    if (!target) throw Error(frame ? 'エディタ内の提出フォームを開けません。'
      : '提出フォームを開けませんでした。ポップアップを許可するか、ZIPを保存して手動で添付してください。');
    let peer = null, ready = false, attached = false, requestId = '', ended = false;
    let watch = null, timeout = null, processing = null;
    const unknownMessage = 'まだ受付を確認できません。再提出せず、フォームまたは提出状況で今回の受付を確認してください。';
    function watchProcessing() {
      markUnconfirmed();
      window.clearTimeout(processing);
      processing = window.setTimeout(() => update('unknown', unknownMessage), 90000);
    }
    function close() {
      ended = true;
      window.removeEventListener('message', receive);
      window.clearInterval(watch);
      window.clearTimeout(timeout);
      window.clearTimeout(processing);
    }
    function disconnected() {
      close();
      update(requestId ? 'unknown' : 'closed', requestId
        ? unknownMessage
        : '提出フォームが閉じられました。エディタから正式受付は行っていません。');
    }
    async function receive(event) {
      const data = event.data;
      if (ended || event.origin !== receiverOrigin || data?.protocol !== protocol || data.nonce !== nonce) return;
      if (frame && data.type === 'embed-hello' && !peer) {
        if (!frame.isConnected || !withinFrame(event.source, target)) return;
        peer = event.source;
        peer.postMessage({protocol, nonce, type:'embed-connect', recovery:1}, receiverOrigin);
        return;
      }
      if (data.type === 'ready' && !ready) {
        try {
          if (!event.source || (frame ? event.source !== peer : event.source.top !== target)) return;
          peer = event.source;
          ready = true;
          const bytes = await snapshot.blob.arrayBuffer();
          if (ended || target.closed || (frame && !frame.isConnected)) return;
          peer.postMessage({protocol, nonce, type:'attach', name:snapshot.name, sha256:snapshot.sha256, bytes}, receiverOrigin);
        } catch (_) {
          close();
          update('error', '提出フォームとの接続を確認できません。ZIPを保存して、手動で添付してください。');
        }
        return;
      }
      if (!peer || event.source !== peer) return;
      if (frame && data.type === 'unavailable' && !attached) {
        close();
        update('unavailable', 'エディタ内で提出できません。フォームの案内を確認するか、別タブで開いてください。');
        return;
      }
      if (data.type === 'removed' || data.type === 'unable') {
        close();
        update('closed', 'エディタからの仮添付は終了しました。必要ならフォームでZIPを手動添付してください。');
        return;
      }
      if (frame && attached && data.type === 'draft') { update('draft'); return; }
      if (frame && attached && data.type === 'preparing') {
        watchProcessing();
        update('preparing', '提出する内容を確認しています…');
        return;
      }
      if (frame && attached && data.type === 'input') {
        window.clearTimeout(processing);
        if (requestId) update('unknown', unknownMessage);
        else {
          clearUnconfirmed();
          update('attached', 'まだ提出されていません。フォームの案内を確認してください。');
        }
        return;
      }
      if (data.sha256 !== snapshot.sha256) return;
      if (data.type === 'attached' && !attached) {
        if (!ready) return;
        attached = true;
        window.clearTimeout(timeout);
        update('attached', frame ? 'まだ提出されていません。下のフォームに入力し、「提出する」を押してください。'
          : '別タブのフォームにZIPを添付しました。入力し、「提出する」を押してください。');
      } else if (attached && data.type === 'submitting' && /^hd[a-f0-9]{32}_[a-f0-9]{64}$/.test(data.requestId || '') &&
          data.requestId.startsWith('hd' + nonce.replace(/-/g, '') + '_') && (!requestId || requestId === data.requestId)) {
        requestId = data.requestId;
        watchProcessing();
        update('submitting', 'フォームから送信中です。この画面で受付をお待ちください。');
      } else if (frame && attached && requestId && data.requestId === requestId && data.type === 'rejected') {
        requestId = '';
        window.clearTimeout(processing);
        clearUnconfirmed();
        update('rejected', 'この送信は受け付けられていません。フォームの案内を確認してください。');
      } else if (attached && requestId && data.requestId === requestId && data.type === 'uncertain') {
        window.clearTimeout(processing);
        update('unknown', unknownMessage);
      } else if (attached && requestId && data.requestId === requestId && data.type === 'receipt' &&
          /^[A-Za-z0-9_-]{1,100}$/.test(data.attemptId || '') && /^[0-9T :+/.Z-]{1,40}$/.test(data.submittedAt || '')) {
        clearUnconfirmed();
        close();
        update('accepted', `受付済み：${data.submittedAt}（日本時間）`);
      }
    }
    window.addEventListener('message', receive);
    if (!frame) watch = window.setInterval(() => { if (target.closed) disconnected(); }, 1000);
    timeout = window.setTimeout(() => {
      close();
      update('closed', '提出フォームに接続できませんでした。学校アカウントを確認し、別タブで開くか、ZIPを保存して手動で添付してください。');
    }, frame ? 35000 : 60000);
    if (frame) frame.src = href.href;
    return Object.freeze({close});
  }

  const status = new URL(form);
  status.searchParams.set('page','status');
  window.HtmlFinalDirect = Object.freeze({ available, open, unconfirmedSince, clearUnconfirmed, manualUrl: form, statusUrl: status.href });
})();
