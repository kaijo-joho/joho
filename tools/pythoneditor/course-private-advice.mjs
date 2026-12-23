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

function characterCount(value) {
  return Array.from(value.replace(/\r\n?/g, '\n')).length;
}

function field(label, initial, rows, limit) {
  const caption = node('label', label);
  const input = node('textarea');
  input.value = initial;
  input.rows = rows;
  input.spellcheck = false;
  caption.append(input);
  if (limit === undefined) return { group: caption, input };
  const count = node('p');
  count.className = 'senpai-advice-count';
  count.id = 'advice-count-' + crypto.randomUUID();
  input.setAttribute('aria-describedby', count.id);
  const group = node('div');
  group.append(caption, count);
  function update() {
    const length = characterCount(input.value);
    const overLimit = length > limit;
    count.textContent = length.toLocaleString('ja-JP') + ' / ' + limit.toLocaleString('ja-JP') + '文字' +
      (overLimit ? '（上限を超えています）' : '');
    count.toggleAttribute('data-over-limit', overLimit);
    input.setAttribute('aria-invalid', String(overLimit));
    return !overLimit;
  }
  input.addEventListener('input', update);
  update();
  return { group, input, update };
}

function readPolicy(session) {
  const policy = session.stage?.privateAdvicePolicy;
  if (!policy || !['preview', 'openai'].includes(policy.mode) ||
      ![policy.weeklyPerUser, policy.codeCharacters, policy.freeTextCharacters].every(value =>
        Number.isSafeInteger(value) && value > 0)) return null;
  return policy;
}

function answerView(reply) {
  const answer = node('div');
  answer.className = 'senpai-private-answer';
  if (reply.state !== 'complete') {
    answer.append(node('p', stateText[reply.state] || '受付状況を確認してください。'));
    return answer;
  }
  if (reply.preview) {
    answer.append(node('h4', '検証用の回答'), node('p', reply.answer.nextCheck));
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
        const label = date.format(item.receivedAt) + '　' + (item.kind === 'error' ? 'エラー' : '出力') +
          (item.preview ? '（検証）' : '');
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
    if (previous) {
      previous.loadQuota();
      return previous.panel;
    }
    const owner = client, token = epoch;
    const policy = readPolicy(owner.session), preview = policy?.mode === 'preview';
    const panel = node('div');
    panel.className = 'senpai-private-advice';
    cards.set(snapshot.runId, { panel, loadQuota });
    const quotaLine = node('p');
    quotaLine.className = 'senpai-advice-quota';
    if (policy) {
      quotaLine.setAttribute('role', 'status');
      quotaLine.textContent = '今週の残り回数を確認しています…';
    }
    const form = node('form');
    const code = field('送るコード', snapshot.code, 6, policy?.codeCharacters);
    const evidence = field(snapshot.kind === 'error' ? '送るエラー' : '実際の出力', snapshot.evidence, 3);
    const expected = field('期待した出力（任意）', '', 2, policy?.freeTextCharacters);
    const notice = preview
      ? '学校の検証環境で、回数と文字数の上限を試せます。回答は検証用です。'
      : '下の内容は、送信ボタンを押すとOpenAIのAPIへ送られます。氏名・パスワードなどが入っていれば送る前に取り除いてください。回答は本人の相談履歴で確認できます。';
    form.append(node('h4', preview ? 'AI相談の検証' : 'AIに送る内容を確認'), node('p', notice), code.group, evidence.group);
    if (snapshot.kind === 'output') form.append(expected.group);
    const send = node('button', preview ? '相談を試す' : 'この内容をAIに送る');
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
    if (policy) panel.append(quotaLine);
    panel.append(form, status, result, lookup, retry);
    let payload, busy = false, receipt, quotaRead = 0;

    function showQuota(quota) {
      if (!policy || !Number.isSafeInteger(quota?.remaining) || quota.remaining < 0 ||
          quota.remaining > policy.weeklyPerUser || !Number.isSafeInteger(quota.resetAt)) return false;
      quotaRead++;
      quotaLine.textContent = '今週あと' + quota.remaining + ' / ' + policy.weeklyPerUser + '回（全単元共通・月曜0時更新）';
      send.disabled = quota.remaining === 0 && quota.resetAt > Date.now();
      return true;
    }
    async function loadQuota() {
      if (!policy || owner !== getClient() || token !== epoch) return;
      const read = ++quotaRead;
      try {
        const reply = await owner.call('privateAdviceStatus', { scopeId: owner.session.scopeId });
        if (read !== quotaRead || owner !== getClient() || token !== epoch) return;
        if (!showQuota(reply.quota)) throw new Error();
      } catch (error) {
        if (read !== quotaRead || owner !== getClient() || token !== epoch) return;
        onRpcError(owner, error);
        quotaLine.textContent = '今週の残り回数を確認できませんでした。';
        send.disabled = false;
      }
    }
    function restoreForm() {
      for (const [field, key] of [[code, 'code'], [evidence, 'evidence'], [expected, 'expected']]) {
        field.input.value = payload[key];
        field.update?.();
      }
      payload = null;
      form.hidden = false;
    }
    loadQuota();

    async function request(method) {
      if (busy || owner !== getClient() || token !== epoch) return;
      if (method === 'privateAdviceAsk' && currentRun() !== snapshot.runId) {
        status.textContent = '現在の実行結果を開き直してから相談してください。';
        return;
      }
      busy = true;
      receipt = null;
      lookup.disabled = retry.disabled = true;
      status.textContent = method === 'privateAdviceAsk'
        ? (preview ? '利用上限を確認しています…' : '相談を送っています…')
        : '受付結果を確認しています…';
      try {
        const reply = await owner.call(method, method === 'privateAdviceAsk' ? payload :
          { scopeId: owner.session.scopeId, requestId: payload.requestId });
        if (owner !== getClient() || token !== epoch) return;
        if (!validReceipt(reply, payload.requestId)) throw new Error();
        receipt = reply;
        showQuota(reply.quota);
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
        if (method === 'privateAdviceAsk' && ['private_advice_input', 'private_advice_mode',
          'private_advice_weekly_limit', 'private_advice_monthly_limit'].includes(error.code)) {
          restoreForm();
          status.textContent = error.message;
          if (error.code === 'private_advice_weekly_limit') loadQuota();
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
      if (code.update?.() === false) {
        status.textContent = '送るコードを' + policy.codeCharacters.toLocaleString('ja-JP') + '文字以内にしてください。';
        code.input.focus();
        return;
      }
      if (expected.update?.() === false) {
        status.textContent = '期待した出力を' + policy.freeTextCharacters.toLocaleString('ja-JP') + '文字以内にしてください。';
        expected.input.focus();
        return;
      }
      const values = { code: code.input.value, evidence: evidence.input.value, expected: expected.input.value };
      if (!values.code.trim() || snapshot.kind === 'error' && !values.evidence.trim() ||
          Object.entries(values).some(([key, value]) => encoder.encode(value).byteLength > sizes[key])) {
        status.textContent = '送るコードと実行結果を確認してください。長い内容は相談に必要な部分だけに絞ってください。';
        return;
      }
      payload = { ...values, ...(policy ? { adviceMode: policy.mode } : {}), scopeId: owner.session.scopeId,
        kind: snapshot.kind, errorName: snapshot.errorName, requestId: Date.now() + '-' + crypto.randomUUID().replaceAll('-', '') };
      form.hidden = true;
      for (const { input } of [code, evidence, expected]) input.value = '';
      request('privateAdviceAsk');
      status.focus({ preventScroll: true });
    });
    return panel;
  }

  return { allowed, card, refresh, reset, showHistory };
}
