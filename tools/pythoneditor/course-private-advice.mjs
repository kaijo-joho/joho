import { helpChatChoices, helpChatComposer, helpChatTyping } from '../shared/help-chat.mjs?v=1';
import { archivedBlocks, chatButton as action, chatElement, chatMessage, codeSnapshot, replyDelay } from './course-chat.mjs?v=senpai-history-fixes1';

const evidenceLimit = 3000;
const encoder = new TextEncoder();
const recallKey = 'joho.pythoneditor.private-advice.receipts.v1';
const requestPattern = /^[0-9]{13}-[a-f0-9]{32}$/;
const materialId = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const retention = 7 * 24 * 60 * 60 * 1000;
const maxReceipts = 40;
const authorizationText = 'AI相談には保存用の接続の再承認が必要です。';
const monthText = '講座全体の今月のAI相談枠に達しました。手元のヒントやヘルプデスクを利用できます。';
const uncertainText = '受付結果を確認できません。同じ受付番号で結果を照会してください。';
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

const characters = value => Array.from(value.replace(/\r\n?/g, '\n')).length;
const invalidControl = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function snapshotIssue(snapshot, policy) {
  if (!snapshot.code.trim() || invalidControl.test(snapshot.code) ||
      invalidControl.test(snapshot.evidence) || (snapshot.kind === 'error' && !snapshot.evidence.trim())) {
    return 'コードや実行結果を確認し、エディタでもう一度実行してください。';
  }
  if (characters(snapshot.code) > policy.codeCharacters) {
    return 'コードを' + format(policy.codeCharacters) + '文字以内にして、もう一度実行してください。';
  }
  if (encoder.encode(snapshot.evidence).byteLength > evidenceLimit) {
    return '送る実行結果は' + format(evidenceLimit) + 'バイトまでです。出力を絞って、もう一度実行してください。';
  }
  return '';
}

function expectedField(draft, limit) {
  const caption = node('label', '期待した出力（任意）');
  const input = node('textarea');
  input.rows = 2;
  input.value = draft.expected;
  const counter = node('span');
  counter.className = 'senpai-advice-count';
  input.id = 'advice-expected-' + crypto.randomUUID();
  caption.htmlFor = input.id;
  counter.id = input.id + '-count';
  input.setAttribute('aria-describedby', counter.id);
  const group = chatElement('div', 'senpai-advice-field');
  group.append(caption, input, counter);
  function update() {
    const length = characters(input.value);
    const invalid = length > limit || invalidControl.test(input.value);
    counter.textContent = format(length) + ' / ' + format(limit) + '文字';
    counter.toggleAttribute('data-over-limit', invalid);
    input.setAttribute('aria-invalid', String(invalid));
    return invalid;
  }
  input.addEventListener('input', () => { draft.expected = input.value; update(); });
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
    answer.append(node('h4', 'AIからのヒント'));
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

export function createCoursePrivateAdvice({ getConnection, connectSchoolAccount, onRpcError, history, currentRun, handoff, openHelp,
  openHistory, openAuthorization, problemTitle, pendingNotice, append, remember, forgetMessage, activeConversation,
  restoreReplies, reveal, writeReply, showReplyChoices, present, isActive, canFocus, canStartTurn, resume }) {
  const getClient = () => getConnection().client;
  let client = null, identity = '', unit = '', policy = null;
  let quota = null, quotaFlight = null, checking = false, quotaRead = 0, historyRead = 0, historyList = null;
  let activePreview = null, activePreviewActions = null, connectionNotice = null, opening = null;
  const drafts = new Map();
  const receipts = new Map();
  const historyRows = new Map();
  const messageRows = new Set();

  function post(message, focus = false, conversation = activeConversation()) {
    messageRows.add(message.row);
    append(message.row, focus, conversation);
  }

  function leaveConversation() {
    messageRows.delete(activePreview);
    activePreview?.remove();
    activePreviewActions?.remove();
    activePreview = activePreviewActions = connectionNotice = null;
    opening = null;
    present(null);
  }

  function clearAccount() {
    for (const row of messageRows) row.remove();
    messageRows.clear();
    leaveConversation();
    for (const draft of drafts.values()) draft.view = null;
    for (const record of receipts.values()) {
      record.message = null;
      record.sentRow = null;
      record.controls?.remove();
      record.controls = null;
    }
    drafts.clear();
    receipts.clear();
    identity = unit = '';
  }

  function refresh() {
    const next = getClient() || null;
    if (next === client) return false;
    const interrupted = opening;
    const activeDraft = [...drafts.values()].find(draft => draft.view?.panel === activePreview);
    opening = null;
    quotaRead++;
    historyRead++;
    quota = quotaFlight = null;
    checking = false;
    history.replaceChildren();
    historyRows.clear();
    historyList = null;
    client = next;
    policy = client ? readPolicy(client.session) : null;
    if (client) {
      const session = client.session;
      const actor = session.scopeId + '.' + session.actorKey;
      if (actor !== identity || session.stage.subject !== unit) {
        clearAccount();
        identity = actor;
        unit = session.stage.subject;
        for (const entry of remembered(identity)) {
          if (entry.unit === unit) receipts.set(entry.id, { id: entry.id, receivedAt: Number(entry.id.slice(0, 13)) });
        }
        update();
        return true;
      }
    }
    for (const record of receipts.values()) {
      if (!record.flight) continue;
      record.flight = null;
      record.issue = uncertainText;
      redrawReceipt(record);
    }
    if (interrupted && interrupted.conversation === activeConversation()) {
      showConnectionNotice(interrupted.snapshot, interrupted.conversation, interrupted.fromConnection);
    }
    if (policy && activeDraft && activeDraft.conversation === activeConversation()) {
      showDraft(activeDraft);
      if (!activeDraft.requestId) loadQuota();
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
    if (!live(client)) return connectionText[getConnection().state] || connectionText.reconnect;
    if (!policy) return 'AI相談の利用条件を確認できません。学校アカウントに再接続してください。';
    if (draft && (draft.conversation !== activeConversation() || !draft.fromConnection && currentRun() !== draft.snapshot.runId)) {
      return '今のコードを実行して、結果から相談を開き直してください。';
    }
    if (draft && waitingFor(draft)) return '確認待ちの相談を先に照会してください。';
    if (draft) {
      const invalid = snapshotIssue(draft.snapshot, policy);
      if (invalid) return invalid;
    }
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
    const { status, connect, proceed, help, snapshot, fromConnection } = connectionNotice;
    const current = fromConnection || currentRun() === snapshot.runId;
    displayText(status, connectionText[state] ?? (!policy ? sendIssue() : current
      ? '学校アカウントに接続しました。送る内容を確認できます。'
      : '学校アカウントに接続しました。今のコードを実行して、結果から相談を開き直してください。'));
    connect.hidden = state !== 'connect' && state !== 'reconnect';
    connect.disabled = canConnect !== true;
    proceed.hidden = !policy || !current;
    help.hidden = state === 'checking' || !!policy && current;
    displayText(connect, state === 'reconnect' ? '学校アカウントに再接続' : '学校アカウントに接続');
  }

  function update() {
    updateConnectionNotice();
    const count = client ? [...receipts.values()].filter(record => !record.flight && needsLookup(record)).length : 0;
    pendingNotice.hidden = count === 0;
    displayText(pendingNotice.querySelector('p'), count ? '確認待ちの相談が' + count + '件あります。' : '');
    for (const draft of drafts.values()) updateForm(draft);
    for (const [id, section] of historyRows) updateReceiptActions(section, receipts.get(id));
    for (const record of receipts.values()) {
      if (record.controls) updateReceiptActions(record.controls, record);
    }
  }

  function updateForm(draft) {
    if (!draft.view) return;
    const { panel, actions, quotaLine, issue, refreshButton, permission, findReceipt, help, send } = draft.view;
    panel.hidden = actions.hidden = !!draft.requestId;
    if (panel.hidden) return;
    displayText(quotaLine, quota
      ? '今週あと' + quota.remaining + ' / ' + policy.weeklyPerUser + '回（全単元共通・月曜0時更新）'
      : '');
    displayText(issue, sendIssue(draft));
    send.disabled = !!issue.textContent || !!draft.requestId;
    refreshButton.hidden = !policy || checking || !!quota && !quota.requiresAuthorization && quota.monthlyAvailable && quota.remaining > 0;
    permission.hidden = !quota?.requiresAuthorization && !draft.reapproval;
    findReceipt.hidden = !waitingFor(draft);
    help.hidden = checking || !(issue.textContent || draft.feedback);
  }

  function loadQuota() {
    if (!policy || !live(client)) return Promise.resolve();
    if (!quotaFlight) {
      const pending = readQuota(client);
      quotaFlight = pending;
      const clear = () => { if (quotaFlight === pending) quotaFlight = null; };
      pending.then(clear, clear);
    }
    return quotaFlight;
  }

  async function readQuota(owner) {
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
    if (!record) return;
    const lookup = section.querySelector('[data-advice-lookup]');
    if (lookup) lookup.disabled = !live(client) || !!record.flight;
    const retry = section.querySelector('[data-advice-retry]');
    if (!retry) return;
    const reason = record.payload?.adviceMode === policy?.mode ? sendIssue() : '受付時の利用条件が変わりました。';
    retry.disabled = !!record.flight || !!reason;
    displayText(section.querySelector('[data-advice-retry-reason]'), reason);
  }

  function renderReceipt(section, record, { inConversation = false, deferChoices = false } = {}) {
    const oldControls = inConversation ? record.controls : null;
    const focused = section.contains(document.activeElement) || oldControls?.contains(document.activeElement);
    oldControls?.remove();
    if (inConversation) {
      record.controls = null;
      if (needsLookup(record)) record.message.row.dataset.adviceReceipt = record.id;
      else delete record.message.row.dataset.adviceReceipt;
    }
    const status = record.flight ? helpChatTyping() : node('p', record.issue || '');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    section.replaceChildren(status);
    if (record.reply && !record.flight) section.append(answerView(record.reply, record.sentCode));
    if (record.flight) {
      if (focused) status.focus({ preventScroll: true });
      return;
    }
    const controls = chatElement('div', 'senpai-actions');
    if (needsLookup(record)) {
      if (!record.reply && !status.textContent) status.textContent = '同じ受付番号で、結果を確認できます。';
      const lookup = action('結果を照会', () => request(record, 'privateAdviceLookup'));
      lookup.dataset.adviceLookup = '';
      lookup.disabled = !live(client);
      controls.append(lookup);
    }
    if (record.reply?.state === 'missing') {
      if (record.payload) {
        const retry = action('同じ受付番号で再試行', () => request(record, 'privateAdviceAsk'));
        retry.dataset.adviceRetry = '';
        const reason = node('p');
        reason.dataset.adviceRetryReason = '';
        controls.append(retry, reason);
        updateReceiptActions(controls, record);
      }
      const discard = action('この受付の確認を終了', () => {
        if (!live(client) || record.flight || receipts.get(record.id) !== record) return;
        forget(record);
        if (!inConversation) showHistory();
      });
      discard.disabled = !!record.flight;
      controls.append(discard);
    }
    if (inConversation) {
      const options = chatElement('div', 'choices');
      if (record.reply?.state === 'complete' && !record.resolved && !record.handedOff) {
        options.append(action('解決した', () => {
          record.resolved = true;
          const response = chatMessage('student', '解決した');
          post(response, true, record.conversation);
          remember(response.row, record.conversation);
          renderReceipt(section, record, { inConversation: true });
        }), action('それでも解決しない', () => {
          record.handedOff = true;
          renderReceipt(section, record, { inConversation: true });
          handoff(record.conversation);
        }));
      } else if (['unavailable', 'expired'].includes(record.reply?.state)) {
        options.append(action('ヘルプデスクで調べる', () => openHelp(record.conversation)));
      }
      if (options.childElementCount) controls.append(helpChatChoices(options));
      record.controls = controls;
      if (!deferChoices) record.message.row.after(controls);
    } else {
      section.append(controls);
    }
    if (focused) {
      const target = status.textContent ? status : section.querySelector('.senpai-private-answer');
      if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
    }
  }

  function forget(record) {
    receipts.delete(record.id);
    for (const row of [record.message?.row, record.sentRow].filter(Boolean)) {
      forgetMessage(row, record.conversation);
      messageRows.delete(row);
      row.remove();
    }
    record.controls?.remove();
    if (record.draft?.requestId === record.id) {
      record.draft.requestId = null;
      const view = record.draft.view;
      if (view) {
        view.form.hidden = false;
        if (view.panel === activePreview && isActive()) present(view.form);
      }
    }
    persistReceipts();
    update();
  }

  function redrawReceipt(record, animate = false) {
    const row = historyRows.get(record.id);
    if (row) {
      row.closest('details').querySelector('summary').textContent = caption(record);
      renderReceipt(row, record);
    }
    const message = record.message;
    if (message) {
      const deferChoices = animate && !!record.reply;
      renderReceipt(message.body, record, { inConversation: true, deferChoices });
      if (record.conversation) remember(message.row, record.conversation);
      if (deferChoices) {
        const controls = record.controls;
        writeReply(message.row, record.conversation).then(() => {
          if (controls && record.controls === controls) showReplyChoices(message.row, controls);
        });
      } else if (message.row.contains(document.activeElement)) {
        reveal(message.row);
      }
    }
    update();
  }

  async function request(record, method, minimumTyping) {
    const owner = client;
    const ask = method === 'privateAdviceAsk';
    if (!live(owner) || record.flight || receipts.get(record.id) !== record) return;
    if (ask && (!record.payload || record.payload.adviceMode !== policy?.mode || sendIssue())) return;
    const firstSubmission = ask && !record.attempted;
    if (ask) record.attempted = true;
    const flight = Symbol();
    record.flight = flight;
    record.issue = '';
    const current = () => live(owner) && record.flight === flight && receipts.get(record.id) === record;
    redrawReceipt(record);
    try {
      const delay = minimumTyping ?? replyDelay();
      const response = Promise.resolve().then(() => owner.call(method, ask
        ? record.payload : { scopeId: owner.session.scopeId, requestId: record.id }));
      const reply = await response.finally(() => delay);
      if (!current()) return;
      if (!validReceipt(reply, record.id)) throw new Error();
      record.reply = reply;
      record.problem = reply.problem || record.problem;
      if (reply.kind) record.kind = reply.kind;
      applyWeek(reply.quota);
      if (!needsLookup(record)) record.payload = null;
      if (reply.state === 'missing' && record.payload && !quota) loadQuota();
      persistReceipts();
      if (!record.message) reconcileReplies([record]);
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
        if (draft.view?.panel.isConnected && canFocus()) draft.view.feedback.focus({ preventScroll: true });
        return;
      }
      record.issue = rejectedBeforeAcceptance.has(error.code) ? error.message : uncertainText;
      if (ask && rejectedBeforeAcceptance.has(error.code)) loadQuota();
    } finally {
      if (current()) {
        record.flight = null;
        redrawReceipt(record, true);
      }
    }
  }

  function mountDraft(draft) {
    if (draft.view?.mode === policy.mode && draft.view.limit === policy.freeTextCharacters) return draft.view;
    const preview = policy.mode === 'preview';
    const message = chatMessage('senpai', preview
      ? '学校の検証環境で相談を試せます。回答は検証用です。'
      : '送信すると、実行時のコードと結果、入力した補足をOpenAIのAPIへ送ります。');
    const { row: panel, body } = message;
    body.classList.add('senpai-private-advice');
    const quotaLine = chatElement('p', 'senpai-advice-quota');
    const issue = node('p');
    issue.setAttribute('role', 'status');
    issue.id = 'advice-issue-' + crypto.randomUUID();
    const refreshButton = action('受付状況を再確認', loadQuota);
    const permission = action('保存用の承認を確認する', openAuthorization);
    const findReceipt = action('確認待ちの相談を見る', openHistory);
    const help = action('ヘルプデスクで調べる', () => openHelp(draft.conversation));
    const feedback = node('p', draft.feedback);
    feedback.setAttribute('role', 'status');
    feedback.tabIndex = -1;
    const actions = chatElement('div', 'senpai-actions');
    actions.append(refreshButton, permission, findReceipt, help);
    const evidenceLabel = draft.snapshot.kind === 'error' ? '送るエラー' : '送る出力';
    const snapshot = codeSnapshot('送るコードと結果を確認', draft.snapshot.code, evidenceLabel, draft.snapshot.evidence);
    if (draft.fromConnection) body.append(node('p', '接続する前に実行したコードと結果です。送る内容を確認してください。'));
    body.append(snapshot, node('p', '送るコードを変更する場合は、エディタで直してから実行し直してください。'), quotaLine, issue, feedback);
    if (!preview) body.append(node('p', '氏名やパスワードなどが入っていないか確認してください。'));

    const expected = draft.snapshot.kind === 'output' ? expectedField(draft, policy.freeTextCharacters) : null;
    const { composer: form, send } = helpChatComposer(expected?.group, preview ? '相談を試す' : 'この内容をAIに送る',
      () => submit());
    send.setAttribute('aria-describedby', issue.id);
    const view = { panel, actions, form, quotaLine, issue, refreshButton, permission, findReceipt, help, feedback, send, submit,
      mode: policy.mode, limit: policy.freeTextCharacters };
    draft.view = view;
    updateForm(draft);

    function submit(minimumTyping) {
      if (!isActive() || draft.requestId || sendIssue(draft) || !canStartTurn(draft.conversation)) return;
      const focus = canFocus();
      if (expected?.update()) {
        feedback.textContent = '期待した出力を' + format(policy.freeTextCharacters) + '文字以内で確認してください。';
        expected.input.focus({ preventScroll: true });
        return;
      }
      const { code, evidence, kind, errorName, problem, title } = draft.snapshot;
      const supplement = expected?.input.value || '';
      const requestId = Date.now() + '-' + crypto.randomUUID().replaceAll('-', '');
      const record = { id: requestId, receivedAt: Date.now(), kind, problem, title, sentCode: code, draft, conversation: draft.conversation,
        payload: { code, evidence, expected: supplement, scopeId: client.session.scopeId, requestId, adviceMode: policy.mode,
          kind, errorName, ...(validProblem(problem) ? { problem } : {}) } };
      draft.requestId = requestId;
      draft.feedback = feedback.textContent = '';
      form.hidden = true;
      receipts.set(record.id, record);
      persistReceipts();
      const sent = chatMessage('student', kind === 'error' ? 'それでもわからないので、AIのヒントをお願いします。' : 'この出力を相談');
      sent.body.append(codeSnapshot('依頼したコードと結果', code, evidenceLabel, evidence));
      if (supplement.trim()) sent.body.append(chatElement('p', 'senpai-advice-supplement', '期待した出力　' + supplement));
      record.sentRow = sent.row;
      post(sent, false, record.conversation);
      remember(sent.row, record.conversation);
      request(record, 'privateAdviceAsk', minimumTyping);
      const message = makeReceiptMessage(record);
      if (focus) message.body.querySelector('[role="status"]')?.focus({ preventScroll: true });
    }
    return view;
  }

  function makeReceiptMessage(record) {
    const message = chatMessage('senpai');
    record.message = message;
    post(message, true, record.conversation);
    renderReceipt(message.body, record, { inConversation: true });
    remember(message.row, record.conversation);
    return message;
  }

  function setPreview(row, actions) {
    if (activePreview !== row) {
      messageRows.delete(activePreview);
      activePreview?.remove();
      activePreviewActions?.remove();
      activePreview = row;
      activePreviewActions = actions;
    }
    messageRows.add(row);
    append(row, !row.hidden);
    if (actions) row.after(actions);
  }

  function consentMode() {
    return readPolicy(getClient()?.session || {})?.mode;
  }

  function showConnectionNotice(snapshot, conversation, fromConnection = false) {
    const message = chatMessage('senpai');
    const status = node('p');
    status.setAttribute('role', 'status');
    message.body.classList.add('senpai-private-advice');
    message.body.append(status);
    const actions = chatElement('div', 'senpai-actions');
    const connect = action('', () => connectSchoolAccount(snapshot, conversation));
    const proceed = action('送信内容を確認', () => {
      if (conversation === activeConversation() && (fromConnection || currentRun() === snapshot.runId)) {
        open(snapshot, conversation, { fromConnection });
      }
    });
    const help = action('ヘルプデスクで調べる', () => openHelp(conversation));
    actions.append(connect, proceed, help);
    connectionNotice = { status, connect, proceed, help, snapshot, fromConnection };
    updateConnectionNotice();
    setPreview(message.row, actions);
    present(null);
  }

  function getDraft(snapshot, conversation, fromConnection) {
    const key = conversation.id;
    const previous = drafts.get(key);
    if (previous?.snapshot.runId === snapshot.runId) return previous;
    const draft = { key, conversation, snapshot, fromConnection, feedback: '', expected: previous?.expected || '' };
    drafts.set(key, draft);
    return draft;
  }

  function showDraft(draft) {
    const view = mountDraft(draft);
    setPreview(view.panel, view.actions);
    view.form.hidden = !!draft.requestId;
    present(view.form);
    return view;
  }

  async function open(snapshot, conversation, { agreedMode, fromConnection = false } = {}) {
    refresh();
    if (opening?.conversation === conversation) return;
    connectionNotice = null;
    const draft = policy ? getDraft(snapshot, conversation, fromConnection) : null;
    const record = receipts.get(draft?.requestId);
    if (record) {
      showDraft(draft);
      if (!record.message) makeReceiptMessage(record);
      else append(record.message.row, true, record.conversation);
      return;
    }

    const message = chatMessage('senpai');
    message.body.append(helpChatTyping());
    setPreview(message.row);
    present(null);
    const minimumTyping = replyDelay();
    const turn = { conversation, snapshot, fromConnection };
    opening = turn;
    const owner = client;
    const current = () => activePreview === message.row && client === owner && activeConversation() === conversation;
    try {
      if (draft) {
        const ready = loadQuota();
        if (!fromConnection && snapshot.kind === 'error' && agreedMode === policy.mode) {
          await ready;
          if (!current()) return;
          if (live(owner) && isActive() && !sendIssue(draft)) {
            showDraft(draft).submit(minimumTyping);
            return;
          }
        }
      }
      await minimumTyping;
      if (!current()) return;
      if (draft) showDraft(draft);
      else showConnectionNotice(snapshot, conversation, fromConnection);
    } finally {
      if (opening === turn) opening = null;
    }
  }

  function reconcileReplies(records) {
    const updates = new Map();
    for (const record of records) {
      if (record.reply && !needsLookup(record)) {
        updates.set(record.id, archivedBlocks(answerView(record.reply, '')));
      }
    }
    if (updates.size) restoreReplies(identity, updates);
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
      const message = chatMessage('senpai');
      historyRows.set(record.id, message.body);
      detail.append(node('summary', caption(record)), message.row);
      renderReceipt(message.body, record);
      historyList.append(detail);
    }
  }

  function showHistory() {
    refresh();
    const owner = client;
    if (!live(owner)) {
      const state = getConnection().state;
      history.replaceChildren(node('p', ['checking', 'restricted', 'unavailable'].includes(state)
        ? connectionText[state] : '学校アカウントに接続すると、自分の相談履歴を開けます。'));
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
      if (!draft.expected.trim() || draft.requestId) continue;
      const detail = node('details');
      detail.append(node('summary', (draft.snapshot.title || '現在の設問') + 'の相談の下書き'),
        chatElement('p', 'senpai-advice-supplement', '期待した出力　' + draft.expected));
      const canResume = () => draft.conversation === activeConversation() &&
        (draft.fromConnection || currentRun() === draft.snapshot.runId);
      if (canResume()) {
        detail.append(action('下書きへ戻る', () => {
          if (live(owner) && canResume()) resume(draft.snapshot, { fromConnection: draft.fromConnection });
        }));
      } else {
        detail.append(node('p', '相談を続けるには、コードを実行して結果から相談を開いてください。'));
      }
      draftsList.append(detail);
    }
    renderHistoryRows();
    owner.call('privateAdviceHistory', { scopeId: owner.session.scopeId }).then(({ items, quota: weekly }) => {
      if (read !== historyRead || !live(owner)) return;
      if (!Array.isArray(items) || !items.every(item => validReceipt(item) && Number.isSafeInteger(item.receivedAt))) throw new Error();
      const recovered = [];
      for (const item of items) {
        const record = receipts.get(item.requestId) || { id: item.requestId };
        if (record.flight || !needsLookup(record) && item.state === 'pending') continue;
        Object.assign(record, { reply: item, receivedAt: item.receivedAt, kind: item.kind, problem: item.problem || record.problem, issue: '' });
        if (!needsLookup(record)) record.payload = null;
        receipts.set(record.id, record);
        recovered.push(record);
      }
      applyWeek(weekly);
      status.textContent = receipts.size ? 'この単元の直近7日間の履歴です。' : 'この単元ではまだAI相談を送っていません。';
      renderHistoryRows();
      for (const record of recovered) if (record.message) redrawReceipt(record);
      reconcileReplies(recovered);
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

  return { consentMode, open, refresh, showHistory, update, leaveConversation, clearAccount };
}
