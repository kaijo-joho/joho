const sizes = { code: 12000, evidence: 3000, expected: 1000 };
const encoder = new TextEncoder();
const stateText = {
  pending: '受付済みです。しばらく待ってから結果を照会してください。',
  missing: 'この受付番号の記録はまだ見つかりません。',
  unavailable: '回答を確認できませんでした。手元のヒントやヘルプデスクを利用できます。',
  expired: 'この受付番号の照会期間が過ぎています。',
};

function node(tag, text = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function action(label, handler) {
  const button = node('button', label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function field(label, initial, rows) {
  const group = node('label', label);
  const input = node('textarea');
  input.value = initial;
  input.rows = rows;
  input.spellcheck = false;
  group.append(input);
  return { group, input };
}

function answerView(reply) {
  const answer = node('div');
  answer.className = 'senpai-private-answer';
  if (reply.state !== 'complete') {
    answer.append(node('p', stateText[reply.state] || '受付状況を確認してください。'));
    return answer;
  }
  answer.append(node('h4', 'パイソン先輩のヒント'));
  if (Number.isInteger(reply.answer.line)) answer.append(node('p', '見る行　送信したコードの' + reply.answer.line + '行目'));
  answer.append(node('p', '原因の見当　' + reply.answer.cause), node('p', '次に確かめること　' + reply.answer.nextCheck));
  return answer;
}

function validReceipt(value, id) {
  return value && typeof value.requestId === 'string' && /^[0-9]{13}-[a-f0-9]{32}$/.test(value.requestId) &&
    (!id || value.requestId === id) &&
    (['missing', 'expired', 'pending', 'complete', 'unavailable'].includes(value.state)) &&
    (value.state !== 'complete' || value.answer && typeof value.answer.cause === 'string' &&
      typeof value.answer.nextCheck === 'string' && (value.answer.line === null || Number.isInteger(value.answer.line)));
}

export function createCoursePrivateAdvice({ getClient, onRpcError, history, currentRun, openHelp }) {
  let client, epoch = 0, historyRead = 0;
  const cards = new Map();
  const date = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' });
  function reset() {
    epoch++;
    historyRead++;
    for (const { panel } of cards.values()) panel.remove();
    cards.clear();
    history.replaceChildren();
    client = null;
  }
  function refresh() {
    const next = getClient();
    if (next === client) return false;
    reset();
    client = next;
    return true;
  }
  function allowed() { return !!getClient(); }

  function showHistory() {
    refresh();
    if (!client) {
      history.replaceChildren(node('p', '学校アカウントで再接続すると、自分の相談履歴を開けます。'));
      return;
    }
    const owner = client, token = ++historyRead;
    const status = node('p', 'この単元の履歴を読み込んでいます…');
    status.setAttribute('role', 'status');
    const reload = action('履歴を更新', showHistory);
    reload.disabled = true;
    const rows = node('div');
    history.replaceChildren(status, reload, rows);
    owner.call('privateAdviceHistory', { scopeId: owner.session.scopeId }).then(({ items }) => {
      if (token !== historyRead || owner !== getClient()) return;
      if (!Array.isArray(items) || !items.every(item => validReceipt(item) && Number.isSafeInteger(item.receivedAt))) throw new Error();
      status.textContent = items.length ? 'この単元の直近7日間の履歴です。' : 'この単元ではまだAI相談を送っていません。';
      rows.replaceChildren(...items.map(item => {
        const detail = node('details');
        const label = date.format(item.receivedAt) + '　' + (item.kind === 'error' ? 'エラー' : '出力');
        detail.append(node('summary', label), answerView(item));
        return detail;
      }));
    }).catch(error => {
      if (token !== historyRead || owner !== getClient()) return;
      onRpcError(owner, error);
      status.textContent = '履歴を読み込めませんでした。再接続するか、もう一度更新してください。';
    }).finally(() => { if (token === historyRead && owner === getClient()) reload.disabled = false; });
  }

  function card(snapshot) {
    refresh();
    if (!client) {
      const panel = node('div');
      panel.className = 'senpai-private-advice';
      panel.append(node('p', 'AIでの相談は接続準備中です。利用できる学校アカウントで接続すると送信できます。先生への相談はヘルプデスクから開けます。'),
        action('情報科ヘルプデスクを開く', openHelp));
      return panel;
    }
    const previous = cards.get(snapshot.runId);
    if (previous) return previous.panel;
    const owner = client, token = epoch;
    const panel = node('div');
    panel.className = 'senpai-private-advice';
    cards.set(snapshot.runId, { panel });
    const form = node('form');
    const code = field('送るコード', snapshot.code, 6);
    const evidence = field(snapshot.kind === 'error' ? '送るエラー' : '実際の出力', snapshot.evidence, 3);
    const expected = field('期待した出力（任意）', '', 2);
    form.append(node('h4', 'AIに送る内容を確認'), node('p',
      '下の内容は、送信ボタンを押すとOpenAIのAPIへ送られます。氏名・パスワードなどが入っていれば送る前に取り除いてください。回答は本人の相談履歴で確認できます。'),
    code.group, evidence.group);
    if (snapshot.kind === 'output') form.append(expected.group);
    const send = node('button', 'この内容をAIに送る');
    send.type = 'submit';
    send.dataset.senpaiCurrent = '';
    form.append(send);
    const status = node('p');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    const result = node('div');
    const lookup = action('結果を照会', () => request('privateAdviceLookup'));
    const retry = action('同じ受付番号で再試行', () => request('privateAdviceAsk'));
    lookup.hidden = retry.hidden = true;
    retry.dataset.senpaiCurrent = '';
    panel.append(form, status, result, lookup, retry);
    let payload, busy = false, receipt;

    async function request(method) {
      if (busy || owner !== getClient() || token !== epoch) return;
      if (method === 'privateAdviceAsk' && currentRun() !== snapshot.runId) {
        status.textContent = '現在の実行結果を開き直してから相談してください。';
        return;
      }
      busy = true;
      receipt = null;
      lookup.disabled = retry.disabled = true;
      status.textContent = method === 'privateAdviceAsk' ? '相談を送っています…' : '受付結果を確認しています…';
      try {
        const reply = await owner.call(method, method === 'privateAdviceAsk' ? payload :
          { scopeId: owner.session.scopeId, requestId: payload.requestId });
        if (owner !== getClient() || token !== epoch) return;
        if (!validReceipt(reply, payload.requestId)) throw new Error();
        receipt = reply;
        const shouldFocus = document.activeElement === status || document.activeElement === lookup || document.activeElement === retry;
        const answer = answerView(reply);
        result.replaceChildren(answer);
        if (shouldFocus) {
          answer.tabIndex = -1;
          answer.focus({ preventScroll: true });
        }
        status.textContent = '';
        if (reply.state !== 'missing') payload = { requestId: payload.requestId };
      } catch (error) {
        if (owner !== getClient() || token !== epoch) return;
        onRpcError(owner, error);
        if (owner !== getClient() || token !== epoch) return;
        if (method === 'privateAdviceAsk' && error.code === 'private_advice_input') {
          code.input.value = payload.code;
          evidence.input.value = payload.evidence;
          expected.input.value = payload.expected;
          payload = null;
          form.hidden = false;
          status.textContent = error.message;
        } else if (['private_advice_limit', 'private_advice_disabled', 'private_advice_expired'].includes(error.code)) {
          receipt = { state: 'unavailable' };
          payload = { requestId: payload.requestId };
          status.textContent = error.message;
        } else {
          status.textContent = '送信結果を確認できません。まず同じ受付番号で結果を照会してください。';
        }
      } finally {
        busy = false;
        if (owner === getClient() && token === epoch) {
          lookup.hidden = !payload || !!receipt && ['complete', 'unavailable', 'expired'].includes(receipt.state);
          lookup.disabled = false;
          retry.hidden = receipt?.state !== 'missing' || !payload?.code;
          retry.disabled = currentRun() !== snapshot.runId;
        }
      }
    }

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (busy || payload || owner !== getClient() || currentRun() !== snapshot.runId) return;
      const values = { code: code.input.value, evidence: evidence.input.value, expected: expected.input.value };
      if (!values.code.trim() || snapshot.kind === 'error' && !values.evidence.trim() ||
          Object.entries(values).some(([key, value]) => encoder.encode(value).byteLength > sizes[key])) {
        status.textContent = '送るコードと実行結果を確認してください。長い内容は相談に必要な部分だけに絞ってください。';
        return;
      }
      payload = { ...values, scopeId: owner.session.scopeId, kind: snapshot.kind, errorName: snapshot.errorName,
        requestId: Date.now() + '-' + crypto.randomUUID().replaceAll('-', '') };
      form.hidden = true;
      for (const { input } of [code, evidence, expected]) input.value = '';
      request('privateAdviceAsk');
      status.focus({ preventScroll: true });
    });
    return panel;
  }

  return { allowed, card, refresh, reset, showHistory };
}
