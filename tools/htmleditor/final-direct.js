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

  function open(snapshot, update) {
    if (!available()) throw Error('このページから直接提出は利用できません。');
    const nonce = crypto.randomUUID();
    const href = new URL(form);
    href.searchParams.set('editorTransfer', nonce);
    const popup = window.open(href.href, '_blank');
    if (!popup) throw Error('提出フォームを開けませんでした。ポップアップを許可するか、ZIPを保存して手動で添付してください。');
    let peer = null, attached = false, requestId = '', ended = false;
    let watch = null, timeout = null;
    function close() {
      ended = true;
      window.removeEventListener('message', receive);
      window.clearInterval(watch);
      window.clearTimeout(timeout);
    }
    function disconnected() {
      close();
      update(requestId ? 'unknown' : 'closed', requestId
        ? '提出の受付が確認できませんでした。再提出の前に、提出状況を確認してください。'
        : '提出フォームが閉じられました。エディタから正式受付は行っていません。');
    }
    async function receive(event) {
      const data = event.data;
      if (ended || event.origin !== receiverOrigin || data?.protocol !== protocol || data.nonce !== nonce) return;
      if (data.type === 'ready' && !peer) {
        try {
          if (!event.source || event.source.top !== popup) return;
          peer = event.source;
          window.clearTimeout(timeout);
          const bytes = await snapshot.blob.arrayBuffer();
          if (ended || popup.closed) return;
          peer.postMessage({protocol, nonce, type:'attach', name:snapshot.name, sha256:snapshot.sha256, bytes}, receiverOrigin);
        } catch (_) {
          close();
          update('error', '提出フォームとの接続を確認できません。ZIPを保存して、手動で添付してください。');
        }
        return;
      }
      if (!peer || event.source !== peer) return;
      if (data.type === 'removed' || data.type === 'unable') {
        close();
        update('closed', 'エディタからの仮添付は終了しました。必要ならフォームでZIPを手動添付してください。');
        return;
      }
      if (data.sha256 !== snapshot.sha256) return;
      if (data.type === 'attached' && !attached) {
        attached = true;
        update('attached', 'フォームにZIPを仮添付しました。内容を確認し、フォームで「提出する」を押してください。');
      } else if (attached && data.type === 'submitting' && /^hd[a-f0-9]{32}_[a-f0-9]{64}$/.test(data.requestId || '') &&
          data.requestId.startsWith('hd' + nonce.replace(/-/g, '') + '_') && (!requestId || requestId === data.requestId)) {
        requestId = data.requestId;
        update('submitting', 'フォームから送信中です。この画面で受付をお待ちください。');
      } else if (attached && requestId && data.requestId === requestId && data.type === 'uncertain') {
        update('unknown', 'まだ受付を確認できません。再提出の前に、フォームまたは教員に状況を確認してください。');
      } else if (attached && requestId && data.requestId === requestId && data.type === 'receipt' &&
          /^[A-Za-z0-9_-]{1,100}$/.test(data.attemptId || '') && /^[0-9T :+/.Z-]{1,40}$/.test(data.submittedAt || '')) {
        close();
        update('accepted', `受付済み：${data.submittedAt}（日本時間）`);
      }
    }
    window.addEventListener('message', receive);
    watch = window.setInterval(() => { if (popup.closed) disconnected(); }, 1000);
    timeout = window.setTimeout(() => {
      close();
      update('closed', '仮添付できませんでした。学校アカウントのログインを確認し、必要ならZIPを保存して手動で添付してください。');
    }, 60000);
    return Object.freeze({close});
  }

  window.HtmlFinalDirect = Object.freeze({ available, open, manualUrl: form });
})();
