const DRAFT = 'py21-pilot-v1/quiz-draft';
const $ = id => document.getElementById(id);
const requestId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const submitted = value => requestId(value?.requestId) &&
  Number.isInteger(value.score) && Number.isInteger(value.maxScore) &&
  value.maxScore > 0 && value.score >= 0 && value.score <= value.maxScore;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function markdown(text) {
  const node = element('div', undefined, 'prompt py21-quiz-text');
  if (globalThis.marked && globalThis.DOMPurify) {
    node.append(DOMPurify.sanitize(marked.parse(text), { RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'blockquote'] }));
  } else node.textContent = text;
  return node;
}
function storedDraft(store, key) {
  try {
    const value = JSON.parse(store.snapshot().responses[key]?.answer ?? 'null');
    return requestId(value?.attempt?.requestId) && value.answers && !Array.isArray(value.answers) &&
      typeof value.answers === 'object' && typeof value.pending === 'boolean' ? value : null;
  } catch { return null; }
}

export class Py21QuizPanel {
  constructor(host, { opener = $('py21-quiz-open') } = {}) {
    this.host = host;
    this.opener = opener;
    this.draftKey = DRAFT;
    this.active = false;
    this.reset();
    this.opener?.addEventListener('click', () => this.show());
    $('py21-quiz-start').addEventListener('click', () => this.load(true));
    $('py21-quiz-save').addEventListener('click', () => this.saveCloud());
    $('py21-quiz-lookup').addEventListener('click', () => this.load());
    $('py21-quiz-resend').addEventListener('click', () => this.submit());
    $('py21-quiz-form').addEventListener('submit', event => {
      event.preventDefault();
      if (!this.draft || this.draft.pending || this.busy || this.finished) return;
      const count = this.items.length - Object.keys(this.draft.answers).length;
      $('py21-quiz-submit-note').textContent = count
        ? '未回答が' + count + '問あります。この回答で試用提出しますか？'
        : 'この回答を試用提出し、採点しますか？';
      this.host.openDialog($('py21-quiz-submit-dialog'));
    });
    $('py21-quiz-submit-confirm').addEventListener('click', () => {
      $('py21-quiz-submit-dialog').close();
      this.submit();
    });
    $('py21-quiz-form').addEventListener('copy', event => {
      const selection = document.getSelection();
      if (!this.active || this.finished || !selection || selection.isCollapsed ||
          !selection.containsNode($('py21-quiz-questions'), true)) return;
      event.clipboardData?.clearData();
      event.clipboardData?.setData('text/plain', '');
      event.preventDefault();
    });
  }
  reset() {
    this.close();
    this.client = null;
    this.available = false;
    this.draft = null;
    this.quiz = null;
    this.result = null;
    this.latest = null;
    this.statusKnown = false;
    this.finished = false;
    this.expired = false;
    this.unavailable = false;
    this.busy = false;
    this.writes = Promise.resolve();
    if (this.opener) this.opener.hidden = true;
    $('py21-quiz-questions').replaceChildren();
    $('py21-quiz-status').textContent = '';
    $('py21-quiz-results').replaceChildren();
  }
  connect(client, available, { draftKey = DRAFT, title = '確認テスト' } = {}) {
    this.reset();
    this.draftKey = draftKey;
    $('py21-quiz-title').textContent = title;
    this.client = client;
    this.available = available;
    if (!available) return;
    this.draft = storedDraft(this.host.store(), this.draftKey);
    if (this.opener) this.opener.hidden = false;
    if (!client) return;
    client.call('py21QuizStatus', { scopeId: client.session.scopeId }).then(value => {
      if (this.client !== client || this.statusKnown) return;
      this.latest = submitted(value.latest) ? value.latest : null;
      this.statusKnown = true;
      this.host.changed();
    }).catch(() => {});
  }
  get items() { return this.quiz?.sections.flatMap(section => section.items) ?? []; }
  progress() {
    const current = this.draft?.attempt.requestId === this.latest?.requestId;
    const pending = !!this.draft?.pending && !current;
    return {
      acquired: this.draft || this.latest ? '取得済み' : '—',
      submission: pending ? '受付確認中' : this.latest ? '試用提出済み' : this.statusKnown ? '未提出' : '確認待ち',
      evaluation: this.latest ? this.latest.score + ' / ' + this.latest.maxScore + ' 点' : '—'
    };
  }
  show() {
    if (!this.available) return;
    if (this.active) { $('py21-quiz-title').focus(); return; }
    this.active = true;
    this.host.open();
    $('workspace').setAttribute('data-active-quiz', '');
    $('py21-quiz-panel').hidden = false;
    this.opener?.setAttribute('aria-current', 'true');
    $('py21-quiz-title').focus();
    this.load();
  }
  close() {
    if (!this.active) return;
    this.active = false;
    $('workspace').removeAttribute('data-active-quiz');
    $('py21-quiz-panel').hidden = true;
    this.opener?.removeAttribute('aria-current');
  }
  leave() {
    const client = this.client;
    const draft = this.draft;
    this.close();
    if (client && draft) this.writes.then(() => {
      if (this.client === client) return this.host.saveCloud();
    }).catch(() => {});
  }
  async load(start = false) {
    if (this.busy) return;
    const client = this.client;
    if (!client) {
      this.note('学校アカウントへ再接続して確認テストを開いてください。', 'warning');
      this.render();
      return;
    }
    const store = this.host.store();
    const draft = this.draft ?? storedDraft(store, this.draftKey);
    this.busy = true;
    this.render();
    this.note('確認テストを読み込んでいます…');
    try {
      const value = await client.call('py21QuizOpen', { scopeId: client.session.scopeId,
        ...(start ? { start: true } : draft ? { attempt: draft.attempt } : {}) });
      if (client !== this.client) return;
      this.quiz = value.quiz;
      this.latest = submitted(value.latest) ? value.latest : null;
      this.statusKnown = true;
      this.result = value.result;
      this.finished = !!value.result;
      this.expired = value.expired;
      this.unavailable = false;
      this.draft = start ? { attempt: value.attempt, answers: {}, pending: false } : draft;
      if (this.result && this.draft?.attempt.requestId === this.result.requestId) {
        this.draft = { ...this.draft, pending: false };
      }
      this.renderFields();
      if (start || this.result && draft?.pending) {
        await this.persist(this.draft, store);
        if (this.result && client === this.client) await this.host.saveCloud().catch(() => {});
      }
      if (client !== this.client) return;
      const pending = !this.finished && this.draft?.pending;
      const tone = value.expired || pending ? 'warning' : this.finished ? 'success' : 'info';
      this.note(value.expired ? '受験の有効期限が切れました。新しく受験できます。'
        : this.finished ? '採点結果を保存しました。'
          : pending ? '提出結果を照会できます。同じ回答での再送もできます。'
            : value.attempt && !start ? '保存していた回答から再開しました。' : '', tone);
    } catch (error) {
      if (client !== this.client) return;
      if (error.code === 'quiz_attempt_invalid') this.expired = true;
      this.unavailable = true;
      this.note(error.message || '問題の取得を確認できません。', this.expired ? 'warning' : 'error');
    } finally {
      if (client === this.client) { this.busy = false; this.render(); this.host.changed(); }
    }
  }
  note(message, tone = 'info') {
    const status = $('py21-quiz-status');
    status.dataset.tone = tone;
    status.textContent = message;
  }
  persist(draft, store = this.host.store()) {
    const record = { answer: JSON.stringify(draft) };
    const key = this.draftKey;
    const save = this.writes.catch(() => {}).then(async () => {
      await store.setResponse(key, record);
      if (store.lastError) throw store.lastError;
    });
    this.writes = save;
    return save;
  }
  change(id, index) {
    if (!this.draft || this.draft.pending || this.finished || this.busy) return;
    const answers = { ...this.draft.answers, [id]: index };
    if (typeof index === 'string' && !index.trim()) delete answers[id];
    this.draft = { ...this.draft, answers };
    this.render();
    this.host.changed();
    const draft = this.draft;
    this.persist(draft).then(() => {
      if (draft === this.draft) this.note('回答をブラウザに保存しました。', 'success');
    }).catch(error => {
      if (draft === this.draft) this.note(error.message, 'error');
    });
  }
  async saveCloud() {
    const client = this.client;
    if (!this.draft || !client || this.busy) return;
    this.busy = true;
    this.render();
    try {
      await this.persist(this.draft);
      if (client !== this.client) return;
      const state = await this.host.saveCloud();
      if (client === this.client) this.note(state.saved ? '途中の回答をクラウドに保存しました。' : 'クラウドへの保存を確認できません。ブラウザに回答を保持しています。',
        state.saved ? 'success' : 'warning');
    } catch (error) {
      if (client === this.client) this.note(error.message, 'error');
    } finally {
      if (client === this.client) { this.busy = false; this.render(); }
    }
  }
  async submit() {
    const client = this.client;
    if (!client || !this.draft || this.busy || this.finished || this.expired || !Object.keys(this.draft.answers).length) return;
    const frozen = this.draft = { ...this.draft, pending: true };
    this.busy = true;
    this.render();
    this.note('回答を送信しています…');
    try {
      await this.persist(frozen);
      if (this.client !== client) return;
      const result = await client.call('py21QuizSubmit', {
        scopeId: client.session.scopeId, attempt: frozen.attempt, answers: frozen.answers
      });
      if (this.client !== client) return;
      if (!submitted(result) || result.requestId !== frozen.attempt.requestId) throw new Error('この受験の採点結果を確認できません。');
      this.result = this.latest = result;
      this.statusKnown = true;
      this.finished = true;
      this.draft = { ...frozen, pending: false };
      this.note('試用提出を受け付け、採点結果を保存しました。', 'success');
      this.renderFields();
      this.host.changed();
      await this.persist(this.draft);
      if (this.client === client) await this.host.saveCloud().catch(() => {});
    } catch (error) {
      if (this.client === client) {
        if (error.code === 'quiz_attempt_expired') this.expired = true;
        this.note(error.message || '採点結果を確認できません。', this.expired ? 'warning' : 'error');
      }
    } finally {
      if (this.client === client) { this.busy = false; this.render(); this.host.changed(); }
    }
  }
  renderFields() {
    const root = $('py21-quiz-questions');
    const results = $('py21-quiz-results');
    root.replaceChildren();
    results.replaceChildren();
    if (!this.quiz || !(this.draft || this.result)) return;
    const review = new Map((this.result?.details ?? []).map(item => [item.id, item]));
    const explanations = new Map((this.result?.explanations ?? []).map(item => [item.number, item.text]));
    function sample(parent, code, output) {
      for (const [value, label] of [[code, 'コード'], [output, '出力例']]) {
        if (!value) continue;
        const pre = element('pre');
        pre.setAttribute('aria-label', label);
        pre.append(element('code', value));
        parent.append(pre);
      }
    }
    for (const section of this.quiz.sections) {
      const block = element('section', undefined, 'py21-quiz-section');
      block.append(element('h3', '問' + section.number));
      if (section.prompt) block.append(markdown(section.prompt));
      sample(block, section.code, section.output);
      for (const item of section.items) {
        const field = element('fieldset', undefined, 'py21-quiz-item');
        field.append(element('legend', '(' + item.number + ') ' + item.prompt));
        const list = element('div', undefined, 'py21-quiz-choices');
        const mark = review.get(item.id);
        sample(field, item.code, item.output);
        if (item.type === 'NUMBER') {
          const label = element('label', '数値の回答 ');
          const input = element('input');
          input.type = 'text'; input.inputMode = 'decimal'; input.maxLength = 80; input.autocomplete = 'off';
          input.value = mark?.selected ?? this.draft?.answers[item.id] ?? '';
          input.addEventListener('input', () => this.change(item.id, input.value));
          label.append(input); list.append(label);
          if (mark) list.append(element('p', '正解 ' + mark.correct.join(' / ')));
        }
        for (const [index, choice] of item.choices.entries()) {
          const label = element('label', undefined, 'py21-quiz-option');
          const radio = element('input');
          radio.type = 'radio';
          radio.name = 'quiz-' + item.id;
          radio.value = String(index);
          radio.checked = mark ? mark.selected === index : this.draft?.answers[item.id] === index;
          radio.addEventListener('change', () => this.change(item.id, index));
          label.append(radio, element('code', choice));
          if (mark?.correct.includes(index)) label.append(element('span', '正解', 'py21-quiz-correct'));
          list.append(label);
        }
        field.append(list);
        if (mark) {
          field.append(element('p', (mark.selected === null ? '未回答' : mark.earned ? '正解' : '不正解')
            + '　' + mark.earned + ' / ' + item.points + ' 点'));
          if (mark.explanation) field.append(markdown(mark.explanation));
        }
        block.append(field);
      }
      if (explanations.get(section.number)) {
        block.append(element('h4', '問' + section.number + 'の解説'), markdown(explanations.get(section.number)));
      }
      root.append(block);
    }
    if (this.result) results.append(element('strong', '試用結果　' + this.result.score + ' / ' + this.result.maxScore + ' 点'));
  }
  render() {
    const pending = !!this.draft?.pending;
    const taking = !!this.draft && !this.finished && !this.expired && !this.unavailable;
    $('py21-quiz-form').hidden = !taking && !this.finished;
    $('py21-quiz-questions').querySelectorAll('fieldset').forEach(field => { field.disabled = !taking || this.busy || pending; });
    const begin = $('py21-quiz-start');
    begin.hidden = !this.client || this.busy || taking || this.unavailable && !this.expired;
    begin.textContent = this.draft || this.finished || this.latest ? '新しく受験する' : '受験を開始する';
    const lookup = $('py21-quiz-lookup');
    lookup.hidden = !this.client || this.busy || !(this.unavailable || pending && !this.finished);
    lookup.textContent = pending ? '結果を照会' : '読み込み直す';
    $('py21-quiz-resend').hidden = !this.client || !taking || !pending;
    $('py21-quiz-resend').disabled = this.busy;
    $('py21-quiz-save').hidden = !this.client || !taking || pending;
    $('py21-quiz-save').disabled = this.busy;
    $('py21-quiz-submit').hidden = !taking || pending;
    $('py21-quiz-submit').disabled = !this.client || this.busy || !Object.keys(this.draft?.answers ?? {}).length;
    $('py21-quiz-count').textContent = taking ? Object.keys(this.draft.answers).length + ' / ' + this.items.length + ' 問回答' : '';
  }
}
