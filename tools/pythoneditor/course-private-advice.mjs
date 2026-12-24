const sizes = { code: 12000, evidence: 3000, expected: 1000 };
const encoder = new TextEncoder();
const recallKey = 'joho.pythoneditor.private-advice.receipts.v1';
const requestPattern = /^[0-9]{13}-[a-f0-9]{32}$/;
const materialId = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const retention = 7 * 24 * 60 * 60 * 1000;
const maxReceipts = 40;
const authorizationText = 'AI相談には保存用の接続の再承認が必要です。';
const monthText = '講座全体の今月のAI相談枠に達しました。手元のヒントやヘルプデスクを利用できます。';
const connectionText = {
  checking: '学校アカウントへの接続を確認しています。',
  connect: 'AI相談を開くには、学校アカウントに接続してください。',
  reconnect: 'AI相談を続けるには、学校アカウントに再接続してください。',
  restricted: 'この接続ではAI相談を利用できません。',
  unavailable: 'このページではAI相談を利用できません。'
};
const stateText = {
  pending: '受付済みです。しばらく待ってから結果を照会してください。',
  missing: 'この受付番号の記録はまだ見つかりません。',
  unavailable: '回答を確認できませんでした。手元のヒントやヘルプデスクを利用できます。',
  expired: 'この受付番号の照会期間が過ぎています。',
};
const rejectedBeforeAcceptance = new Set(['invalid_request', 'private_advice_input', 'private_advice_mode',
  'private_advice_weekly_limit', 'private_advice_monthly_limit', 'private_advice_limit', 'private_advice_disabled']);
const date = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' });
const format = number => number.toLocaleString('ja-JP');

function node(tag, text = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}
function displayText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function action(label, handler) {
  const button = node('button', label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function field(label, initial, rows, limit, { count = value => Array.from(value.replace(/\r\n?/g, '\n')).length,
  unit = '文字', required = false, edited } = {}) {
  const caption = node('label', label);
  const input = node('textarea');
  input.value = initial;
  input.rows = rows;
  input.spellcheck = false;
  const counter = node('p');
  counter.className = 'senpai-advice-count';
  counter.id = 'advice-count-' + crypto.randomUUID();
  input.setAttribute('aria-describedby', counter.id);
  caption.append(input);
  const group = node('div');
  group.append(caption, counter);
  function update() {
    const length = count(input.value);
    const over = length > limit;
    counter.textContent = format(length) + ' / ' + format(limit) + unit + (over ? '（上限を超えています）' : '');
    counter.toggleAttribute('data-over-limit', over);
    const empty = required && input.value.trim() === '';
    input.setAttribute('aria-invalid', String(over));
    return over ? label + 'は' + format(limit) + unit + '以内にしてください。' : empty ? label + 'を入力してください。' : '';
  }
  input.addEventListener('input', () => { update(); edited(input.value); });
  update();
  return { group, input, update };
}

function readPolicy(session) {
  const policy = session.stage?.privateAdvicePolicy;
  if (!policy || !['preview', 'openai'].includes(policy.mode) || !Number.isSafeInteger(policy.weeklyPerUser) ||
      policy.weeklyPerUser < 1 || policy.weeklyPerUser > 100 ||
      !Number.isSafeInteger(policy.codeCharacters) || policy.codeCharacters < 1 || policy.codeCharacters > 3000 ||
      !Number.isSafeInteger(policy.freeTextCharacters) || policy.freeTextCharacters < 1 || policy.freeTextCharacters > 250) return null;
  return policy;
}

function validProblem(problem) {
  return problem && typeof problem.questionId === 'string' && materialId.test(problem.questionId) &&
    typeof problem.version === 'string' && materialId.test(problem.version);
}

function validReceipt(value, id) {
  return value && typeof value.requestId === 'string' && requestPattern.test(value.requestId) && (!id || value.requestId === id) &&
    ['missing', 'expired', 'pending', 'complete', 'unavailable'].includes(value.state) &&
    (value.problem === undefined || validProblem(value.problem)) &&
    (value.state !== 'complete' || value.answer && typeof value.answer.cause === 'string' &&
      typeof value.answer.nextCheck === 'string' && (value.answer.line === null || Number.isInteger(value.answer.line)));
}

function remembered(owner) {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(recallKey));
    if (parsed?.owner === owner && Array.isArray(parsed.items)) {
      return parsed.items.slice(0, maxReceipts).filter(item => item &&
        typeof item.id === 'string' && requestPattern.test(item.id) && /^py[0-9]{2}$/.test(item.unit) &&
        Number(item.id.slice(0, 13)) > Date.now() - retention);
    }
    sessionStorage.removeItem(recallKey);
  } catch {}
  return [];
}

function needsLookup(record) {
  return !record.reply || record.reply.state === 'pending' || record.reply.state === 'missing';
}

function answerView(reply, code) {
  const answer = node('div');
  answer.className = 'senpai-private-answer';
  if (reply.state !== 'complete') {
    answer.append(node('p', stateText[reply.state]));
  } else if (reply.preview) {
    answer.append(node('h4', '検証用の回答'), node('p', reply.answer.nextCheck));
  } else {
    answer.append(node('h4', 'パイソン先輩のヒント'));
    if (Number.isInteger(reply.answer.line)) {
      answer.append(node('p', '見る行　送信したコードの' + reply.answer.line + '行目'));
      if (code === undefined) answer.append(node('p', '送信したコードは、送信したページを開いている間に確認できます。'));
    }
    answer.append(node('p', '原因の見当　' + reply.answer.cause), node('p', '次に確かめること　' + reply.answer.nextCheck));
  }
  if (code !== undefined) {
    const detail = node('details');
    detail.className = 'senpai-sent-code';
    detail.open = Number.isInteger(reply.answer?.line);
    const pre = node('pre');
    const lines = node('code');
    pre.tabIndex = 0;
    pre.setAttribute('aria-label', '送信したコード');
    const source = code.split(/\r\n?|\n/);
    const digits = String(source.length).length;
    source.forEach((text, index) => {
      const row = node('span');
      const number = node('span', String(index + 1).padStart(digits, ' '));
      number.className = 'senpai-code-line-number';
      number.setAttribute('aria-hidden', 'true');
      row.classList.toggle('senpai-review-line', index + 1 === reply.answer?.line);
      row.append(number, document.createTextNode(text || ' '));
      lines.append(row);
    });
    pre.append(lines);
    detail.append(node('summary', '送信したコード'), pre);
    answer.append(detail);
  }
  return answer;
}

export function createCoursePrivateAdvice({ getConnection, connectSchoolAccount, onRpcError, history, currentRun, openHelp,
  openHistory, openAuthorization, problemTitle, pendingNotice }) {
  const getClient = () => getConnection().client;
  let client = null, identity = '', unit = '', policy = null;
  let quota = null, checking = false, quotaRead = 0, historyRead = 0, historyList = null;
  let activePreview = null, connectionNotice = null;
  const drafts = new Map();
  const receipts = new Map();
  const historyRows = new Map();

  function discardViews() {
    quotaRead++;
    historyRead++;
    quota = null;
    checking = false;
    if (activePreview) activePreview.remove();
    activePreview = null;
    connectionNotice = null;
    for (const draft of drafts.values()) {
      draft.view?.panel.remove();
      draft.view = null;
    }
    for (const record of receipts.values()) record.flight = null;
    history.replaceChildren();
    historyRows.clear();
    historyList = null;
  }

  function refresh() {
    const next = getClient() || null;
    if (next === client) return false;
    discardViews();
    client = next;
    policy = client ? readPolicy(client.session) : null;
    if (client) {
      const session = client.session;
      const actor = session.scopeId + '.' + session.actorKey;
      if (actor !== identity || session.stage.subject !== unit) {
        receipts.clear();
        drafts.clear();
        identity = actor;
        unit = session.stage.subject;
        for (const entry of remembered(identity)) {
          if (entry.unit === unit) receipts.set(entry.id, { id: entry.id, receivedAt: Number(entry.id.slice(0, 13)) });
        }
      }
    }
    update();
    return true;
  }

  function persistReceipts() {
    const current = [...receipts.values()].filter(needsLookup).map(record => ({ id: record.id, unit }));
    const otherUnits = remembered(identity).filter(item => item.unit !== unit);
    const items = current.concat(otherUnits).sort((a, b) => b.id.localeCompare(a.id)).slice(0, maxReceipts);
    try { sessionStorage.setItem(recallKey, JSON.stringify({ owner: identity, items })); } catch {}
  }

  function allowed() { return !!getClient(); }
  function live(owner) { return owner && owner === client && owner === getClient(); }
  function validQuota(value) {
    return policy && Number.isSafeInteger(value?.remaining) && value.remaining >= 0 && value.remaining <= policy.weeklyPerUser &&
      Number.isSafeInteger(value.resetAt);
  }
  function applyWeek(weekly) {
    if (!quota || !validQuota(weekly) || weekly.resetAt < quota.resetAt) return;
    // 並行して読んだ古い応答で、消費済みの回数が戻らないようにする。
    quota.remaining = weekly.resetAt === quota.resetAt ? Math.min(quota.remaining, weekly.remaining) : weekly.remaining;
    quota.resetAt = weekly.resetAt;
  }
  function waitingFor(draft) {
    return [...receipts.values()].some(record => needsLookup(record) && (!record.problem || record.draft?.key === draft.key ||
      record.problem.questionId === draft.snapshot.problem?.questionId && record.problem.version === draft.snapshot.problem.version));
  }
  function sendIssue(draft) {
    if (!live(client)) return '学校アカウントに再接続してください。';
    if (!policy) return 'AI相談の利用条件を確認できません。学校アカウントに再接続してください。';
    if (draft && currentRun() !== draft.snapshot.runId) return '今のコードを実行して、結果から相談を開き直してください。';
    if (draft && waitingFor(draft)) return '確認待ちの相談を先に照会してください。';
    if (checking) return '相談を受け付けられるか確認しています…';
    if (!quota) return 'AI相談の受付状況を確認できませんでした。';
    if (quota.requiresAuthorization) return authorizationText;
    if (!quota.monthlyAvailable) return monthText;
    if (quota.remaining === 0) return '今週のAI相談は' + policy.weeklyPerUser + '回までです。来週の月曜0時からまた使えます。';
    return '';
  }

  function updateConnectionNotice() {
    if (!connectionNotice) return;
    const { state, canConnect } = getConnection();
    const { status, connect } = connectionNotice;
    displayText(status, connectionText[state] ?? '学校アカウントに接続しました。実行結果から相談を開き直せます。');
    connect.hidden = state !== 'connect' && state !== 'reconnect';
    connect.disabled = canConnect !== true;
    displayText(connect, state === 'reconnect' ? '学校アカウントに再接続' : '学校アカウントに接続');
  }

  function update() {
    updateConnectionNotice();
    const count = client ? [...receipts.values()].filter(needsLookup).length : 0;
    pendingNotice.hidden = count === 0;
    displayText(pendingNotice.querySelector('p'), count ? '確認待ちの相談が' + count + '件あります。' : '');
    for (const draft of drafts.values()) updateForm(draft);
    for (const [id, section] of historyRows) updateReceiptActions(section, receipts.get(id));
  }

  function updateForm(draft) {
    if (!draft.view) return;
    const { quotaLine, issue, refreshButton, permission, support, findReceipt, send, result } = draft.view;
    displayText(quotaLine, quota
      ? '今週あと' + quota.remaining + ' / ' + policy.weeklyPerUser + '回（全単元共通・月曜0時更新）'
      : '');
    displayText(issue, sendIssue(draft));
    send.disabled = !!issue.textContent || !!draft.requestId;
    refreshButton.hidden = !policy || checking || !!quota && !quota.requiresAuthorization && quota.monthlyAvailable && quota.remaining > 0;
    if (permission) permission.hidden = !quota?.requiresAuthorization && !draft.reapproval;
    support.hidden = !quota || quota.monthlyAvailable;
    findReceipt.hidden = !waitingFor(draft);
    updateReceiptActions(result, receipts.get(draft.requestId));
  }

  async function loadQuota() {
    const owner = client;
    if (!policy || !live(owner) || checking) return;
    const read = ++quotaRead;
    checking = true;
    update();
    try {
      const reply = await owner.call('privateAdviceStatus', { scopeId: owner.session.scopeId });
      if (!live(owner) || read !== quotaRead) return;
      if (!validQuota(reply?.quota) || typeof reply.monthlyAvailable !== 'boolean' ||
          typeof reply.requiresAuthorization !== 'boolean') throw new Error();
      if (!quota) quota = { ...reply.quota };
      else applyWeek(reply.quota);
      Object.assign(quota, { monthlyAvailable: reply.monthlyAvailable, requiresAuthorization: reply.requiresAuthorization });
      if (!quota.requiresAuthorization) for (const draft of drafts.values()) draft.reapproval = false;
    } catch (error) {
      if (!live(owner) || read !== quotaRead) return;
      quota = null;
      onRpcError(owner, error);
      refresh();
    } finally {
      if (live(owner) && read === quotaRead) {
        checking = false;
        update();
      }
    }
  }

  function caption(record) {
    const title = record.problem ? problemTitle(record.problem) || record.title : record.title;
    return [date.format(record.receivedAt), title, record.kind === 'output' ? '出力' : record.kind === 'error' ? 'エラー' : '',
      record.reply?.preview ? '検証' : ''].filter(Boolean).join('　');
  }

  function updateReceiptActions(section, record) {
    const retry = section.querySelector('[data-advice-retry]');
    if (!retry || !record) return;
    const reason = record.payload?.adviceMode === policy?.mode ? sendIssue() : '受付時の利用条件が変わりました。';
    retry.disabled = !!record.flight || !!reason;
    displayText(section.querySelector('[data-advice-retry-reason]'), reason);
  }

  function renderReceipt(section, record) {
    const focused = section.contains(document.activeElement);
    const status = node('p', record.issue || (record.flight ? record.progress : ''));
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    section.replaceChildren(status);
    if (record.reply) section.append(answerView(record.reply, record.sentCode));
    if (needsLookup(record)) {
      if (!record.reply && !status.textContent) status.textContent = '同じ受付番号で、結果を確認できます。';
      const lookup = action('結果を照会', () => request(record, 'privateAdviceLookup'));
      lookup.disabled = !!record.flight;
      section.append(lookup);
    }
    if (record.reply?.state === 'missing') {
      if (record.payload) {
        const retry = action('同じ受付番号で再試行', () => request(record, 'privateAdviceAsk'));
        retry.dataset.adviceRetry = '';
        const reason = node('p');
        reason.dataset.adviceRetryReason = '';
        section.append(retry, reason);
        updateReceiptActions(section, record);
      }
      const discard = action('この受付の確認を終了', () => {
        if (!live(client) || record.flight || receipts.get(record.id) !== record) return;
        forget(record);
        showHistory();
      });
      discard.disabled = !!record.flight;
      section.append(discard);
    }
    if (focused) {
      const target = status.textContent ? status : section.querySelector('.senpai-private-answer');
      if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
    }
  }

  function forget(record) {
    receipts.delete(record.id);
    if (record.draft?.requestId === record.id) {
      record.draft.requestId = null;
      const view = record.draft.view;
      if (view) {
        view.result.replaceChildren();
        view.form.hidden = false;
      }
    }
    persistReceipts();
    update();
  }

  function redrawReceipt(record) {
    const row = historyRows.get(record.id);
    if (row) {
      row.previousElementSibling.textContent = caption(record);
      renderReceipt(row, record);
    }
    const card = record.draft?.view;
    if (card && record.draft.requestId === record.id) renderReceipt(card.result, record);
    update();
  }

  async function request(record, method) {
    const owner = client;
    const ask = method === 'privateAdviceAsk';
    if (!live(owner) || record.flight || receipts.get(record.id) !== record) return;
    if (ask && (!record.payload || record.payload.adviceMode !== policy?.mode || sendIssue())) return;
    const firstSubmission = ask && !record.attempted;
    if (ask) record.attempted = true;
    const flight = Symbol();
    record.flight = flight;
    record.progress = ask ? (policy.mode === 'preview' ? '利用上限を確認しています…' : '相談を送っています…') : '受付結果を確認しています…';
    record.issue = '';
    const current = () => live(owner) && record.flight === flight && receipts.get(record.id) === record;
    redrawReceipt(record);
    try {
      const reply = await owner.call(method, ask ? record.payload : { scopeId: owner.session.scopeId, requestId: record.id });
      if (!current()) return;
      if (!validReceipt(reply, record.id)) throw new Error();
      record.reply = reply;
      record.problem = reply.problem || record.problem;
      if (reply.kind) record.kind = reply.kind;
      applyWeek(reply.quota);
      if (!needsLookup(record)) record.payload = null;
      if (reply.state === 'missing' && record.payload && !quota) loadQuota();
      persistReceipts();
    } catch (error) {
      if (!current()) return;
      onRpcError(owner, error);
      if (!current()) { refresh(); return; }
      if (firstSubmission && rejectedBeforeAcceptance.has(error.code)) {
        const draft = record.draft;
        forget(record);
        draft.feedback = error.message;
        draft.reapproval = error.code === 'private_advice_disabled' && error.message.includes('再承認');
        if (draft.view) draft.view.feedback.textContent = draft.feedback;
        loadQuota();
        if (draft.view?.panel.isConnected) draft.view.feedback.focus({ preventScroll: true });
        return;
      }
      record.issue = rejectedBeforeAcceptance.has(error.code) ? error.message :
        '受付結果を確認できません。同じ受付番号で結果を照会してください。';
      if (ask && rejectedBeforeAcceptance.has(error.code)) loadQuota();
    } finally {
      if (current()) {
        record.flight = null;
        redrawReceipt(record);
      }
    }
  }

  function mountDraft(draft) {
    if (draft.view) return draft.view.panel;
    const panel = node('div');
    panel.className = 'senpai-private-advice';
    if (!policy) {
      panel.append(node('p', sendIssue(draft)), action('情報科ヘルプデスクを開く', openHelp));
      return panel;
    }
    const form = node('form');
    const preview = policy.mode === 'preview';
    const quotaLine = node('p');
    quotaLine.className = 'senpai-advice-quota';
    const issue = node('p');
    issue.setAttribute('role', 'status');
    issue.id = 'advice-issue-' + crypto.randomUUID();
    const refreshButton = action('受付状況を再確認', loadQuota);
    const permission = action('保存用の承認を確認する', openAuthorization);
    const support = action('情報科ヘルプデスクを開く', openHelp);
    const findReceipt = action('確認待ちの相談を見る', openHistory);
    const evidenceTitle = draft.snapshot.kind === 'error' ? '送るエラー' : '実際の出力';
    const makeField = (key, title, rows, limit, options = {}) => field(title, draft.values[key], rows, limit, {
      ...options, edited: value => { draft.values[key] = value; draft.edited = true; }
    });
    const code = makeField('code', '送るコード', 6, policy.codeCharacters, { required: true });
    const evidence = makeField('evidence', evidenceTitle, 3, sizes.evidence, {
      count: value => encoder.encode(value).byteLength, unit: 'バイト', required: draft.snapshot.kind === 'error'
    });
    const expected = draft.snapshot.kind === 'output'
      ? makeField('expected', '期待した出力（任意）', 2, policy.freeTextCharacters) : null;
    const feedback = node('p', draft.feedback);
    feedback.setAttribute('role', 'status');
    feedback.tabIndex = -1;
    const result = node('div');
    const send = node('button', preview ? '相談を試す' : 'この内容をAIに送る');
    send.type = 'submit';
    send.setAttribute('aria-describedby', issue.id);
    const notice = preview
      ? '学校の検証環境で、回数と文字数の上限を試せます。回答は検証用です。'
      : '送信すると、下のコード・実行結果・補足をOpenAIのAPIへ送ります。氏名やパスワードなどは取り除いてください。';
    form.append(node('h4', preview ? 'AI相談の検証' : 'AIに送る内容を確認'), node('p', notice), issue,
      refreshButton, permission, support, findReceipt, code.group, evidence.group);
    if (expected) form.append(expected.group);
    form.append(send);
    panel.append(quotaLine, form, feedback, result);
    draft.view = { panel, form, quotaLine, issue, refreshButton, permission, support, findReceipt, feedback, result, send };
    form.hidden = !!draft.requestId;
    if (draft.requestId && receipts.has(draft.requestId)) renderReceipt(result, receipts.get(draft.requestId));
    updateForm(draft);

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (draft.requestId || sendIssue(draft)) return;
      for (const input of [code, evidence, expected].filter(Boolean)) {
        const invalid = input.update();
        if (invalid) {
          feedback.textContent = invalid;
          input.input.setAttribute('aria-invalid', 'true');
          input.input.focus();
          return;
        }
      }
      const values = { code: code.input.value, evidence: evidence.input.value, expected: expected?.input.value || '' };
      const requestId = Date.now() + '-' + crypto.randomUUID().replaceAll('-', '');
      const problem = draft.snapshot.problem;
      const record = { id: requestId, receivedAt: Date.now(), kind: draft.snapshot.kind, problem, title: draft.snapshot.title,
        sentCode: values.code, draft, payload: { ...values, scopeId: client.session.scopeId, requestId, adviceMode: policy.mode,
          kind: draft.snapshot.kind, errorName: draft.snapshot.errorName, ...(validProblem(problem) ? { problem } : {}) } };
      draft.requestId = requestId;
      draft.feedback = feedback.textContent = '';
      form.hidden = true;
      receipts.set(record.id, record);
      persistReceipts();
      request(record, 'privateAdviceAsk');
      result.querySelector('[role="status"]')?.focus({ preventScroll: true });
    });
    return panel;
  }

  function card(snapshot) {
    refresh();
    if (!client) {
      const panel = node('div');
      panel.className = 'senpai-private-advice';
      const status = node('p');
      status.setAttribute('role', 'status');
      status.tabIndex = -1;
      const connect = action('', () => {
        status.focus({ preventScroll: true });
        connectSchoolAccount();
      });
      panel.append(status, connect, action('情報科ヘルプデスクを開く', openHelp));
      activePreview = panel;
      connectionNotice = { status, connect };
      updateConnectionNotice();
      return panel;
    }
    const key = validProblem(snapshot.problem) ? snapshot.problem.questionId + '/' + snapshot.problem.version : String(snapshot.runId);
    let draft = drafts.get(key);
    if (draft?.snapshot.runId !== snapshot.runId) {
      draft?.view?.panel.remove();
      const expected = draft?.values.expected || '';
      draft = { key, snapshot, feedback: '', edited: !!expected, values: { code: snapshot.code, evidence: snapshot.evidence, expected } };
      drafts.set(key, draft);
    }
    const panel = mountDraft(draft);
    activePreview = panel;
    if (!draft.requestId) loadQuota();
    return panel;
  }

  function renderHistoryRows() {
    if (!historyList) return;
    const open = new Set([...historyList.querySelectorAll('details[data-receipt][open]')].map(item => item.dataset.receipt));
    historyRows.clear();
    historyList.replaceChildren();
    const recent = [...receipts.values()].sort((a, b) => b.receivedAt - a.receivedAt).slice(0, maxReceipts);
    for (const record of recent) {
      const detail = node('details');
      detail.dataset.receipt = record.id;
      detail.open = open.has(record.id) || needsLookup(record);
      const section = node('div');
      historyRows.set(record.id, section);
      detail.append(node('summary', caption(record)), section);
      renderReceipt(section, record);
      historyList.append(detail);
    }
  }

  function showHistory() {
    refresh();
    const owner = client;
    if (!live(owner)) {
      history.replaceChildren(node('p', '学校アカウントで再接続すると、自分の相談履歴を開けます。'));
      return;
    }
    const read = ++historyRead;
    const status = node('p', 'この単元の履歴を読み込んでいます…');
    status.setAttribute('role', 'status');
    const reload = action('履歴を更新', showHistory);
    reload.disabled = true;
    const draftsList = node('div');
    const list = node('div');
    historyList = list;
    history.replaceChildren(status, reload, draftsList, list);
    for (const draft of drafts.values()) {
      if (!draft.edited || draft.requestId) continue;
      const detail = node('details');
      detail.append(node('summary', (draft.snapshot.title || '現在の設問') + 'の相談の下書き'));
      detail.addEventListener('toggle', () => {
        if (!detail.open || !live(owner)) return;
        detail.append(mountDraft(draft));
        loadQuota();
      });
      draftsList.append(detail);
    }
    renderHistoryRows();
    owner.call('privateAdviceHistory', { scopeId: owner.session.scopeId }).then(({ items, quota: weekly }) => {
      if (read !== historyRead || !live(owner)) return;
      if (!Array.isArray(items) || !items.every(item => validReceipt(item) && Number.isSafeInteger(item.receivedAt))) throw new Error();
      for (const item of items) {
        const record = receipts.get(item.requestId) || { id: item.requestId };
        if (record.flight || !needsLookup(record) && item.state === 'pending') continue;
        Object.assign(record, { reply: item, receivedAt: item.receivedAt, kind: item.kind, problem: item.problem || record.problem });
        if (!needsLookup(record)) record.payload = null;
        receipts.set(record.id, record);
      }
      applyWeek(weekly);
      status.textContent = receipts.size ? 'この単元の直近7日間の履歴です。' : 'この単元ではまだAI相談を送っていません。';
      renderHistoryRows();
      persistReceipts();
      update();
    }).catch(error => {
      if (read !== historyRead || !live(owner)) return;
      onRpcError(owner, error);
      refresh();
      status.textContent = '履歴を読み込めませんでした。再接続するか、もう一度更新してください。';
    }).finally(() => {
      if (read === historyRead && live(owner)) reload.disabled = false;
    });
  }

  return { allowed, card, refresh, showHistory, update };
}
