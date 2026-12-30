import { typesetProblemMath } from './course-math.mjs?v=math-1227';
import { joinExampleOutput } from './prompt.mjs?v=20261218-lesson-flow1';
import { highlightPythonExample } from './python-syntax.mjs?v=20261218-lesson-code1';

const NEW_ATTEMPT_NOTE = '新しく受験すると、前の回答は引き継がれず、空欄から始まります。';
const EXPIRED_NOTE = '受験の有効期限が切れました。' + NEW_ATTEMPT_NOTE;
const DRAFT = 'py21-pilot-v1/quiz-draft';
const BLANK_LABEL = /\[([ア-ン])\]|［([ア-ン])］/g;
const LEGACY_BLANK_LABELS = 'アイウエオカキクケコサシスセソタチツテト';
const $ = id => document.getElementById(id);
const requestId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const submitted = value => requestId(value?.requestId) &&
  Number.isInteger(value.score) && Number.isInteger(value.maxScore) &&
  value.maxScore > 0 && value.score >= 0 && value.score <= value.maxScore;
const receiptDate = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' });
const scoreText = result => result.score + ' / ' + result.maxScore + ' 点';

function reviewDetails(result) {
  return {
    review: new Map((result?.details ?? []).map(item => [item.id, item])),
    explanations: new Map((result?.explanations ?? []).map(item => [item.number, item.text]))
  };
}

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
  typesetProblemMath(node);
  return node;
}
function renderQuizBlanks(container) {
  const blanks = [...container.textContent.matchAll(BLANK_LABEL)];
  if (!blanks.length) return;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let offset = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    nodes.push({ node, start: offset, end: offset + node.length });
    offset += node.length;
  }

  // 装飾で要素が分かれていても、角括弧とカナを後ろから一つの空欄にする。
  const range = document.createRange();
  for (const match of blanks.reverse()) {
    const start = match.index, end = start + match[0].length;
    const first = nodes.find(part => start < part.end);
    const last = nodes.find(part => end <= part.end);
    range.setStart(first.node, start - first.start);
    range.setEnd(last.node, end - last.start);
    // 設問文の段落や改行を挟んだ文字列は別々の表記として扱う。
    if (first !== last && range.cloneContents().querySelector('p, br, pre, ul, ol, li, blockquote')) continue;
    const label = match[1] ?? match[2];
    const blank = element('span', label, 'py21-quiz-blank');
    blank.setAttribute('role', 'img');
    blank.setAttribute('aria-label', '空欄 ' + label);
    range.deleteContents();
    range.insertNode(blank);
  }
}
function appendSample(parent, source, output) {
  if (!source && !output) return;
  const sample = element('div', undefined, 'prompt');
  let program;
  if (source) {
    program = element('pre');
    program.tabIndex = 0;
    program.setAttribute('aria-label', 'コード');
    const code = element('code', source);
    highlightPythonExample(code);
    renderQuizBlanks(code);
    program.append(code);
    sample.append(program);
  }
  if (output) {
    const result = element('pre');
    const code = element('code', output);
    renderQuizBlanks(code);
    result.append(code);
    sample.append(result);
    joinExampleOutput(program, result);
  }
  parent.append(sample);
  return program;
}
function appendQuizImage(parent, asset) {
  if (!asset || typeof asset.data !== 'string' || asset.data.length > 300000 ||
      !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(asset.data)) return;
  const img = element('img', undefined, 'py21-quiz-image');
  img.src = asset.data;
  img.alt = typeof asset.alt === 'string' ? asset.alt : '問題の図';
  if (Number.isInteger(asset.width) && asset.width > 0 && asset.width <= 2000) img.width = asset.width;
  img.decoding = 'async';
  parent.append(img);
}
function referencedBlankLabels(prompt) {
  const text = String(prompt ?? '');
  const labels = new Set(Array.from(text.matchAll(BLANK_LABEL), match => match[1] ?? match[2]));
  const token = /^\s*[「『（(\[［【]?\s*([ア-ン])(?![ァ-ヶー])\s*[」』）)\]］】]?/;
  const separator = /^\s*(?:[・、，,／/]|と|および|及び|(?=[「『（(\[［【]))/;
  for (const mention of text.matchAll(/空欄/g)) {
    let rest = text.slice(mention.index + mention[0].length);
    let match;
    while ((match = token.exec(rest))) {
      labels.add(match[1]);
      rest = rest.slice(match[0].length);
      const between = separator.exec(rest);
      if (!between) break;
      rest = rest.slice(between[0].length);
    }
  }
  return labels;
}

function questionBlanks(item, shared, field, labels, claimedLabels) {
  const local = [...field.querySelectorAll('.py21-quiz-blank')];
  const blanks = [...shared, ...local];
  if (!blanks.length) return [];
  if (labels.size) return blanks.filter(blank => labels.has(blank.textContent));

  // 旧データの設問IDの番号は、同じ大問で明示された空欄には使わない。
  const legacy = /^q-\d+-(\d+)$/.exec(item.id);
  const label = legacy && LEGACY_BLANK_LABELS[Number(legacy[1]) - 1];
  const matching = label && !claimedLabels.has(label) ? blanks.filter(blank => blank.textContent === label) : [];
  return matching.length ? matching : local;
}

function setQuestionLocked(field, locked) {
  field.tabIndex = locked ? 0 : -1;
  for (const input of field.querySelectorAll('input')) input.disabled = locked;
}

function trackQuestionFocus(block, blanksByField, sharedCode) {
  let active;
  const show = field => {
    if (field === active) return;
    for (const blank of blanksByField.get(active) ?? []) blank.classList.remove('py21-quiz-blank--active');
    active = field;
    for (const blank of blanksByField.get(field) ?? []) blank.classList.add('py21-quiz-blank--active');
  };
  block.addEventListener('focusin', event => {
    if (!sharedCode?.contains(event.target)) show(event.target.closest('.py21-quiz-item'));
  });
  block.addEventListener('focusout', event => {
    if (!block.contains(event.relatedTarget)) show(null);
  });
  block.addEventListener('click', event => {
    const field = event.target.closest('.py21-quiz-item');
    if (!field) return;
    const input = event.target.closest('label')?.control;
    if (input && !input.matches(':disabled')) input.focus({ preventScroll: true });
    else if (!field.contains(document.activeElement)) field.focus({ preventScroll: true });
  });
}

function sizeRadioChoices(root) {
  if (!root?.getClientRects().length) return;
  for (const list of root.querySelectorAll('.py21-quiz-radio-choices')) {
    const fontSize = parseFloat(getComputedStyle(list).fontSize);
    list.classList.add('py21-quiz-radio-choices--measuring');
    const sizes = [...list.children].map(option => [option, option.getBoundingClientRect().width]);
    list.classList.remove('py21-quiz-radio-choices--measuring');

    let width = 0;
    for (const [option, intrinsicWidth] of sizes) {
      const compact = intrinsicWidth <= 12 * fontSize && !option.classList.contains('py21-quiz-option--multiline');
      option.classList.toggle('py21-quiz-option--compact', compact);
      if (compact) width = Math.max(width, intrinsicWidth);
    }
    // 列幅を文字サイズに追従させ、画面幅に応じた折り返しはCSSに任せる。
    if (width) list.style.setProperty('--quiz-compact-width', Math.ceil(width + 1) / fontSize + 'em');
  }
}

function appendQuestions(block, section, { quizId, answers, change, review, explanations, retry = false }) {
  if (section.prompt) {
    const prompt = markdown(section.prompt);
    renderQuizBlanks(prompt);
    block.append(prompt);
  }
  const sharedCode = appendSample(block, section.code, section.output);
  appendQuizImage(block, section.image);
  const sharedBlanks = [...block.querySelectorAll('.py21-quiz-blank')];
  const references = new Map(section.items.map(item => [item.id, referencedBlankLabels(item.prompt)]));
  const claimedLabels = new Set(Array.from(references.values()).flatMap(labels => [...labels]));
  const blanksByField = new Map();
  // 2-4 Bの大問1だけは、小問(1)の空欄が小問(3)のコードにも登場する。
  const paired = quizId === 'py24b' && section.number === 1;
  let firstTargets, secondCode;
  let previousProgram;
  for (const item of section.items) {
    const field = element('fieldset', undefined, 'py21-quiz-item');
    field.tabIndex = -1;
    const legend = element('legend', '(' + item.number + ') ' + item.prompt);
    renderQuizBlanks(legend);
    field.append(legend);
    const list = element('div', undefined, item.choices.length ? 'py21-quiz-radio-choices' : 'py21-quiz-choices');
    const mark = review?.get(item.id);
    const program = appendSample(field, item.code, item.output);
    appendQuizImage(field, item.image);
    const labels = references.get(item.id);
    const targets = questionBlanks(item, sharedBlanks, field, labels, claimedLabels);
    // 直前の小問に載せたプログラムを続けて読む場合。大問や自分の欄にある空欄を優先する。
    if (previousProgram && !program && !item.output && labels.size && targets.every(blank => blank.closest('legend'))) {
      for (const blank of previousProgram.querySelectorAll('.py21-quiz-blank')) {
        if (labels.has(blank.textContent)) targets.push(blank);
      }
    }
    if (paired && item.id === 'q-1-1') firstTargets = targets;
    if (paired && item.id === 'q-1-3') secondCode = program;
    blanksByField.set(field, targets);
    previousProgram = program;
    if (['NUMBER', 'FLOAT', 'TEXT'].includes(item.type)) {
      const label = element('label', undefined, 'py21-quiz-number');
      const input = element('input');
      input.dataset.quizAnswer = item.id;
      input.type = 'text'; input.inputMode = item.type === 'TEXT' ? 'text' : 'decimal'; input.maxLength = item.type === 'TEXT' ? 250 : 80; input.autocomplete = 'off';
      input.value = (retry ? answers[item.id] : mark?.selected ?? answers?.[item.id]) ?? '';
      input.addEventListener('input', () => change(item.id, input.value));
      label.append(element('span', item.type === 'TEXT' ? '記述の回答' : '数値の回答'), input);
      list.append(label);
      if (mark) list.append(element('p', '正解 ' + mark.correct.join(' / '), 'py21-quiz-correct'));
    }
    for (const [index, choice] of item.choices.entries()) {
      const label = element('label', undefined, 'py21-quiz-option');
      const radio = element('input');
      radio.type = 'radio';
      radio.dataset.quizAnswer = item.id;
      radio.name = (retry ? 'retry-' : 'quiz-') + item.id;
      radio.value = String(index);
      radio.checked = mark && !retry ? mark.selected === index : answers?.[item.id] === index;
      radio.addEventListener('change', () => change(item.id, index));
      const content = element('span', undefined, 'py21-quiz-option-content');
      const choiceText = element(item.type === 'SELECT_STR' ? 'span' : 'code', choice, 'py21-quiz-option-text');
      if (choiceText.textContent.includes('\n')) label.classList.add('py21-quiz-option--multiline');
      content.append(choiceText);
      label.append(radio, content);
      if (mark?.correct.includes(index)) {
        label.dataset.correct = 'true';
        label.append(element('span', '正解', 'py21-quiz-correct'));
      }
      list.append(label);
    }
    field.append(list);
    if (retry && mark) {
      if (!Object.hasOwn(answers, item.id)) field.append(element('p', '未回答', 'muted'));
      if (mark.explanation) field.append(markdown(mark.explanation));
    } else if (mark) {
      const summary = element('p', undefined, 'py21-quiz-mark');
      const label = mark.selected === null ? '未回答' : mark.earned ? '正解' : '不正解';
      summary.dataset.tone = mark.selected === null ? 'warning' : mark.earned ? 'success' : 'error';
      summary.append(element('strong', label), element('span', mark.earned + ' / ' + item.points + ' 点'));
      field.append(summary);
      if (mark.explanation) field.append(markdown(mark.explanation));
    }
    block.append(field);
  }
  if (secondCode && firstTargets?.some(blank => sharedCode?.contains(blank) && blank.textContent === 'ア')) {
    for (const blank of secondCode.querySelectorAll('.py21-quiz-blank')) {
      if (blank.textContent === 'ア') firstTargets.push(blank);
    }
  }
  trackQuestionFocus(block, blanksByField, sharedCode);
  if (explanations?.get(section.number)) {
    block.append(element('h4', '問' + section.number + 'の解説'), markdown(explanations.get(section.number)));
  }
}

// 受験番号も提出用フォームも持たない独立した復習。採点後に届いた正解を答え合わせに使う。
function quizReview(content, quiz, review, explanations) {
  const answers = Object.create(null);
  const questions = element('div');
  const controls = element('div', undefined, 'py21-actions');
  const count = element('span');
  count.setAttribute('role', 'status');
  const total = quiz.sections.reduce((sum, section) => sum + section.items.length, 0);
  const reveal = element('button', '正解・解説と見比べる', 'primary');
  reveal.type = 'button';
  const note = element('p', '採点済みの問題を、前回の回答を見ずに解いてみましょう。得点を記録するには元の画面の「新しく受験する」を使います。');
  controls.append(count, reveal);
  const bottom = reveal.cloneNode(true);
  content.append(note, controls, questions, bottom);
  let showing = false;
  function change(id, value) {
    if (typeof value === 'string' && !value.trim()) delete answers[id];
    else answers[id] = value;
    updateCount();
  }
  function updateCount() {
    const done = Object.keys(answers).length;
    count.textContent = '復習の回答　' + done + ' / ' + total + ' 問';
    reveal.disabled = bottom.disabled = done === 0;
  }
  function render() {
    questions.replaceChildren();
    for (const section of quiz.sections) {
      const block = element('section', undefined, 'py21-quiz-section');
      const heading = element('h3', '問' + section.number);
      heading.tabIndex = -1;
      block.append(heading);
      appendQuestions(block, section, { quizId:quiz.quizId, answers, change, retry:true,
        ...(showing ? { review, explanations } : {}) });
      if (showing) for (const field of block.querySelectorAll('fieldset')) setQuestionLocked(field, true);
      questions.append(block);
    }
    sizeRadioChoices(questions);
    reveal.textContent = bottom.textContent = showing ? '復習の回答に戻る' : '正解・解説と見比べる';
  }
  for (const button of [reveal, bottom]) button.addEventListener('click', () => {
    showing = !showing;
    render();
    questions.querySelector('h3')?.focus();
  });
  updateCount();
  render();
  return { dirty: () => Object.keys(answers).length > 0 };
}

function parseDraft(record) {
  try {
    const value = JSON.parse(record?.answer ?? 'null');
    return requestId(value?.attempt?.requestId) && value.answers && !Array.isArray(value.answers) &&
      typeof value.answers === 'object' && typeof value.pending === 'boolean' ? value : null;
  } catch { return null; }
}

export function storedQuizDraft(store, key) {
  return parseDraft(store.response(key));
}

function answerChanges(base, answers) {
  return [...new Set([...Object.keys(base), ...Object.keys(answers)])]
    .filter(id => base[id] !== answers[id]);
}

function sameDraft(a, b) {
  if (!a || !b) return a === b;
  return a.attempt.requestId === b.attempt.requestId && a.pending === b.pending &&
    !answerChanges(a.answers, b.answers).length;
}

function applyAnswers(target, source, ids) {
  const answers = { ...target };
  for (const id of ids) {
    if (Object.hasOwn(source, id)) answers[id] = source[id];
    else delete answers[id];
  }
  return answers;
}

function attemptChanged(saved) {
  return Object.assign(new Error('別のタブで受験が切り替わったか、提出の受付が始まりました。'), {
    code: 'quiz_attempt_changed', saved
  });
}

export function mergeQuizAnswers(base, draft, saved, resolution) {
  const changes = answerChanges(base.answers, draft.answers);
  if (!changes.length) return saved;
  if (!saved || base.attempt.requestId !== saved.attempt.requestId || saved.pending) throw attemptChanged(saved);
  const conflicts = changes.filter(id => saved.answers[id] !== base.answers[id] && saved.answers[id] !== draft.answers[id]);
  if (conflicts.some(id => !resolution?.ids.includes(id) || resolution.saved.answers[id] !== saved.answers[id])) {
    throw Object.assign(new Error('別のタブで同じ設問の回答が変更されました。残す回答を選んでください。'), {
      code: 'quiz_answers_conflict', saved, ids: conflicts
    });
  }
  const applied = resolution?.useSaved ? changes.filter(id => !conflicts.includes(id)) : changes;
  return { ...saved, answers: applyAnswers(saved.answers, draft.answers, applied) };
}

export class Py21QuizPanel {
  constructor(host, { opener = $('py21-quiz-open'), attemptHistory = false } = {}) {
    this.host = host;
    this.opener = opener;
    this.attemptHistory = attemptHistory;
    this.draftKey = DRAFT;
    this.active = false;
    this.editsByStore = new WeakMap();
    this.unsavedEdits = new Set();
    this.reset();
    this.opener?.addEventListener('click', () => this.show());
    $('py21-quiz-start').addEventListener('click', () => this.load({ start: true }));
    $('py21-quiz-save').addEventListener('click', () => this.saveCloud());
    $('py21-quiz-lookup').addEventListener('click', () => this.load());
    $('py21-quiz-resend').addEventListener('click', () => this.submit());
    if (attemptHistory) $('py21-quiz-history-dialog').addEventListener('close', () => {
      if ($('py21-quiz-history-dialog').open) return;
      this.historySelection = null;
      $('py21-quiz-history-result').replaceChildren();
    });
    document.addEventListener('joho:display-settings-change', () => {
      requestAnimationFrame(() => {
        sizeRadioChoices($('py21-quiz-questions'));
        if (attemptHistory) sizeRadioChoices($('py21-quiz-history-result'));
        sizeRadioChoices(document.querySelector('.course-retry[open] .course-retry-content'));
      });
    });
    $('py21-quiz-form').addEventListener('submit', event => {
      event.preventDefault();
      void this.confirmSubmission();
    });
    $('py21-quiz-submit-confirm').addEventListener('click', () => {
      const confirmed = this.confirmedDraft;
      this.confirmedDraft = null;
      $('py21-quiz-submit-dialog').close();
      if (confirmed) this.submit(confirmed);
    });
    $('py21-quiz-conflict-local').addEventListener('click', () => this.resolveConflict(false));
    $('py21-quiz-conflict-saved').addEventListener('click', () => this.resolveConflict(true));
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
    this.edit = { draft: null, base: null, writes: Promise.resolve(), conflict: null };
    this.confirmedDraft = null;
    this.quiz = null;
    this.result = null;
    this.latest = null;
    this.historyEntries = [];
    this.historySelection = null;
    this.statusKnown = false;
    this.finished = false;
    this.expired = false;
    this.unavailable = false;
    this.busy = false;
    this.sectionJumps = [];
    this.sectionPosition = null;
    if (this.opener) this.opener.hidden = true;
    if (this.host.renderWork) $('course-quiz-work').hidden = true;
    $('py21-quiz-questions').replaceChildren();
    $('py21-quiz-jumps').replaceChildren();
    $('py21-quiz-jumps').hidden = true;
    $('py21-quiz-status').textContent = '';
    $('py21-quiz-conflict').hidden = true;
    $('py21-quiz-conflict-answers').replaceChildren();
    $('py21-quiz-results').replaceChildren();
    if (this.attemptHistory) {
      $('py21-quiz-history').open = false;
      this.renderHistory();
    }
  }
  connect(client, available, { draftKey = DRAFT, title = '確認テスト', position } = {}) {
    this.reset();
    this.draftKey = draftKey;
    this.sectionPosition = position;
    $('py21-quiz-title').textContent = title;
    this.client = client;
    this.available = available;
    if (!available) return;
    const store = this.host.store();
    if (!this.editsByStore.has(store)) this.editsByStore.set(store, new Map());
    const edits = this.editsByStore.get(store);
    if (!edits.has(draftKey)) {
      const draft = storedQuizDraft(store, draftKey);
      edits.set(draftKey, { draft, base: draft, writes: Promise.resolve(), conflict: null });
    }
    this.edit = edits.get(draftKey);
    if (this.opener) this.opener.hidden = false;
    if (!client) return;
    client.call('py21QuizStatus', { scopeId: client.session.scopeId }).then(value => {
      if (this.client !== client || this.statusKnown) return;
      this.latest = submitted(value.latest) ? value.latest : null;
      this.statusKnown = true;
      this.host.changed();
    }).catch(() => {});
  }
  get draft() { return this.edit.draft; }
  set draft(value) { this.edit.draft = value; }
  get writes() { return this.edit.writes; }
  get conflict() { return this.edit.conflict; }
  hasUnsaved() { return this.unsavedEdits.size > 0; }
  get items() { return this.quiz?.sections.flatMap(section => section.items) ?? []; }
  countAnswers(items = this.items) {
    const answers = this.draft?.answers ?? {};
    return items.filter(item => Object.hasOwn(answers, item.id)).length;
  }
  progress() {
    const current = this.draft?.attempt.requestId === this.latest?.requestId;
    const pending = !!this.draft?.pending && !current;
    return {
      acquired: this.draft || this.latest ? '取得済み' : '—',
      submission: pending ? '受付確認中' : this.latest ? '試用提出済み' : this.statusKnown ? '未提出' : '確認待ち',
      evaluation: this.latest ? this.latest.score + ' / ' + this.latest.maxScore + ' 点' : '—'
    };
  }
  show({ focusTitle = true } = {}) {
    if (!this.available) return;
    const title = $('py21-quiz-title');
    if (this.active) { if (focusTitle) title.focus(); return; }
    this.active = true;
    this.host.open();
    if (this.attemptHistory) $('py21-quiz-history').open = false;
    $('workspace').setAttribute('data-active-quiz', '');
    $('py21-quiz-panel').hidden = false;
    this.opener?.setAttribute('aria-current', 'true');
    if (focusTitle) title.focus();
    else title.scrollIntoView({ block: 'start' });
    this.load({ restoreSection: true });
  }
  close() {
    if (!this.active) return;
    this.active = false;
    if (this.attemptHistory && $('py21-quiz-history-dialog').open) $('py21-quiz-history-dialog').close();
    $('workspace').removeAttribute('data-active-quiz');
    $('py21-quiz-panel').hidden = true;
    $('py21-quiz-jumps').hidden = true;
    this.opener?.removeAttribute('aria-current');
  }
  leave() {
    const client = this.client;
    const draft = this.draft;
    this.close();
    if (client && draft) this.writes.then(() => {
      if (this.client === client && !this.conflict && !this.unsavedEdits.has(this.edit)) return this.host.saveCloud();
    }).catch(() => {});
  }
  async load({ start = false, restoreSection = false } = {}) {
    if (this.busy) return;
    const client = this.client;
    if (!client) {
      this.note('学校アカウントへ再接続して確認テストを開いてください。', 'warning');
      this.render();
      return;
    }
    const store = this.host.store(), edit = this.edit;
    this.busy = true;
    this.render();
    this.note('確認テストを読み込んでいます…');
    try {
      if (start) await this.writes;
      else if (!edit.conflict) await this.saveAnswers();
      if (edit !== this.edit || client !== this.client) return;
      const draft = edit.draft;
      const overview = this.attemptHistory && !start && !draft?.pending;
      if (overview && this.finished) {
        // 採点済み画面から戻ったときも、受験の入口を表示する。
        this.quiz = this.result = null;
        this.finished = false;
        this.renderFields();
      }
      const value = await client.call('py21QuizOpen', { scopeId: client.session.scopeId,
        ...(overview ? { overview: true } : {}),
        ...(start ? { start: true } : draft ? { attempt: draft.attempt } : {}) });
      if (client !== this.client) return;
      if (start) {
        if (!requestId(value.attempt?.requestId)) throw new Error('受験番号を確認できません。');
        await this.persist({ attempt: value.attempt, answers: {}, pending: false }, draft, store);
      } else if (value.result && draft?.pending && draft.attempt.requestId === value.result.requestId) {
        await this.persist({ ...draft, pending: false }, draft, store);
        if (client === this.client) await this.host.saveCloud().catch(() => {});
      }
      if (edit !== this.edit || client !== this.client) return;
      // 一覧照会は採点済みでも結果の詳細を返さない。旧回答の控えは残し、
      // 新しい受験番号を取得するまで解答欄には結び付けない。
      this.quiz = overview && value.completed === true ? null : value.quiz;
      this.latest = submitted(value.latest) ? value.latest : null;
      this.statusKnown = true;
      this.result = value.result;
      this.finished = !!value.result;
      this.expired = value.expired;
      this.unavailable = false;
      if (this.attemptHistory) {
        this.historyEntries = (Array.isArray(value.history) ? value.history : [this.latest]).filter(submitted);
        this.renderHistory();
      }
      this.renderFields();
      const pending = !this.finished && this.draft?.pending;
      const tone = value.expired || pending ? 'warning' : this.finished ? 'success' : 'info';
      this.note(edit.conflict?.message ?? (value.expired ? EXPIRED_NOTE
        : this.finished ? '採点結果を保存しました。'
          : pending ? '提出結果を照会できます。同じ回答での再送もできます。'
            : value.attempt && !start ? '保存していた回答から再開しました。' : ''), edit.conflict ? 'warning' : tone);
    } catch (error) {
      if (client !== this.client) return;
      if (error.code === 'quiz_attempt_invalid' || error.code === 'quiz_attempt_expired') this.expired = true;
      if (!this.showConflict(error)) {
        this.unavailable = true;
        const message = error.message || '問題の取得を確認できません。';
        this.note(error.code === 'quiz_attempt_expired' ? EXPIRED_NOTE : this.expired
          ? message + ' ' + NEW_ATTEMPT_NOTE
          : message, this.expired ? 'warning' : 'error');
      }
    } finally {
      if (client === this.client) {
        this.busy = false;
        this.render();
        // 開始時は下書き保存が終わるまでフォームが非表示なので、表示後に測る。
        sizeRadioChoices($('py21-quiz-questions'));
        this.host.changed();
        if (this.active && !$('py21-quiz-jumps').hidden) {
          if (start) $('py21-quiz-count').focus();
          if (restoreSection) {
            const current = this.sectionJumps.find(({ jump }) => jump.hasAttribute('aria-current'));
            current?.heading.scrollIntoView({ block: 'start' });
          }
        }
      }
    }
  }
  note(message, tone = 'info') {
    const status = $('py21-quiz-status');
    status.dataset.tone = tone;
    status.textContent = message;
  }
  async persist(draft, expected, store = this.host.store()) {
    const edit = this.edit;
    const record = await store.updateResponse(this.draftKey, current => {
      const saved = parseDraft(current);
      if (expected?.pending && draft && !draft.pending && sameDraft(saved, draft)) return current;
      if (!sameDraft(saved, expected) || current && !saved && current.answer !== 'null') throw attemptChanged(saved);
      return { answer: JSON.stringify(draft) };
    });
    edit.draft = edit.base = parseDraft(record);
    this.unsavedEdits.delete(edit);
  }
  saveAnswers(resolution) {
    const { edit, draftKey } = this;
    const store = this.host.store();
    edit.writes = edit.writes.catch(() => {}).then(async () => {
      const requested = edit.draft;
      const base = edit.base;
      const record = await store.updateResponse(draftKey, current => {
        const saved = parseDraft(current);
        if (!requested || !base || !answerChanges(base.answers, requested.answers).length) return current;
        const merged = mergeQuizAnswers(base, requested, saved, resolution);
        return { answer: JSON.stringify(merged) };
      });
      const saved = parseDraft(record);
      const changedAttempt = requested && saved?.attempt.requestId !== requested.attempt.requestId;
      const startedReceipt = requested && !requested.pending && saved?.pending;
      if (changedAttempt || startedReceipt) throw attemptChanged(saved);
      // ロックを待つ間に入力した値を、新しく読み込んだ回答に重ねる。
      const queued = requested && edit.draft ? answerChanges(requested.answers, edit.draft.answers) : [];
      edit.base = saved;
      edit.draft = queued.length && saved ? { ...saved, answers: applyAnswers(saved.answers, edit.draft.answers, queued) } : saved;
      edit.conflict = null;
      if (sameDraft(edit.draft, saved)) this.unsavedEdits.delete(edit);
      if (edit !== this.edit || !this.active) return;
      this.syncAnswerFields();
      if (!this.busy) {
        this.note(this.host.renderWork ? '' : '回答をブラウザに保存しました。', 'success');
        this.render();
        this.host.changed();
      }
    }).catch(error => {
      if (error.code === 'quiz_attempt_changed' || error.code === 'quiz_answers_conflict') edit.conflict = error;
      if (edit === this.edit && this.active && !this.showConflict(error) && !this.busy) this.note(error.message, 'error');
      throw error;
    });
    return edit.writes;
  }
  syncAnswerFields() {
    if (this.finished) return;
    const answers = this.draft?.answers ?? {};
    for (const input of $('py21-quiz-questions').querySelectorAll('[data-quiz-answer]')) {
      const value = answers[input.dataset.quizAnswer];
      if (input.type === 'radio') input.checked = String(value) === input.value;
      else if (input.value !== (value ?? '')) input.value = value ?? '';
    }
  }
  showConflict(error) {
    if (!['quiz_attempt_changed', 'quiz_answers_conflict'].includes(error.code)) return false;
    this.edit.conflict = error;
    this.note(error.message, 'warning');
    this.render();
    return true;
  }
  renderConflict() {
    const conflict = this.conflict;
    $('py21-quiz-conflict').hidden = !conflict;
    if (!conflict) return;
    const { saved, ids } = conflict;
    const list = $('py21-quiz-conflict-answers');
    list.replaceChildren();
    for (const section of this.quiz?.sections ?? []) {
      for (const item of section.items.filter(item => ids?.includes(item.id))) {
        const label = value => typeof value === 'number' ? item.choices[value] : value;
        const local = label(this.draft?.answers[item.id]) ?? '未回答';
        const other = label(saved.answers[item.id]) ?? '未回答';
        list.append(element('li', '問' + section.number + '(' + item.number + ')　このタブ「' + local + '」　保存済み「' + other + '」'));
      }
    }
    const local = $('py21-quiz-conflict-local'), other = $('py21-quiz-conflict-saved');
    local.hidden = !ids;
    other.textContent = ids ? '競合した設問は保存済みの回答を使う' : '控えを残して保存済みの受験を開く';
    local.disabled = other.disabled = this.busy;
  }
  async resolveConflict(useSaved) {
    const edit = this.edit, conflict = edit.conflict;
    if (!conflict || this.busy) return;
    this.busy = true;
    this.render();
    try {
      if (conflict.ids) {
        await this.saveAnswers({ ...conflict, useSaved });
      } else {
        const store = this.host.store(), key = this.draftKey;
        const record = await store.updateResponse(key, current => {
          const saved = parseDraft(current);
          if (!sameDraft(saved, conflict.saved)) throw attemptChanged(saved);
          if (edit.draft && !sameDraft(edit.draft, saved)) {
            const snapshot = store.snapshot();
            snapshot.responses[key] = { answer: JSON.stringify(edit.draft) };
            store.backup('別の受験を開く前の確認テストの回答', snapshot);
          }
          return current;
        });
        edit.base = edit.draft = parseDraft(record);
        edit.conflict = null;
        this.unsavedEdits.delete(edit);
      }
    } catch (error) {
      if (edit === this.edit && !this.showConflict(error)) this.note(error.message, 'error');
      return;
    } finally {
      if (edit === this.edit) { this.busy = false; this.render(); }
    }
    if (edit !== this.edit) return;
    if (conflict.ids) {
      this.note('回答をブラウザに保存しました。', 'success');
      $('py21-quiz-count').focus({ preventScroll: true });
    } else {
      this.quiz = this.result = null;
      this.finished = false;
      this.renderFields();
      await this.load();
    }
  }
  change(id, index) {
    if (!this.quiz || !this.draft || this.draft.pending || this.finished || this.busy || this.conflict) return;
    const answers = { ...this.draft.answers, [id]: index };
    if (typeof index === 'string' && !index.trim()) delete answers[id];
    this.draft = { ...this.draft, answers };
    this.unsavedEdits.add(this.edit);
    this.render();
    this.host.changed();
    this.saveAnswers().catch(() => {});
  }
  reviewChanges(before, after) {
    const ids = new Set(answerChanges(before.answers, after.answers));
    const changes = [];
    for (const section of this.quiz.sections) {
      for (const item of section.items) {
        if (ids.has(item.id)) changes.push({ id: item.id, text: '問' + section.number + '(' + item.number + ')' });
      }
    }
    if (!changes.length) return false;
    this.confirmedDraft = null;
    this.syncAnswerFields();
    this.note('回答が別のタブで更新されました。' + changes.map(c => c.text).join('、') +
      'を見直してから提出してください。 ', 'warning');
    const status = $('py21-quiz-status');
    const jump = element('button', '変更した設問へ');
    jump.type = 'button';
    jump.addEventListener('click', () => {
      const inputs = [...$('py21-quiz-questions').querySelectorAll('[data-quiz-answer]')]
        .filter(input => input.dataset.quizAnswer === changes[0].id);
      const input = inputs.find(node => node.checked) ?? inputs[0];
      input?.focus({ preventScroll: true });
      input?.closest('fieldset')?.scrollIntoView({ block: 'center' });
    });
    status.append(jump);
    jump.focus({ preventScroll: true });
    status.scrollIntoView({ block: 'center' });
    return true;
  }
  async confirmSubmission() {
    const { edit, client } = this;
    if (!client || !this.quiz || !this.draft || this.draft.pending || this.busy || this.finished || this.conflict) return;
    // 保存待ちの間に別のタブの回答が統合されたら、提出確認に進まず見直す。
    const displayed = this.draft;
    this.confirmedDraft = null;
    this.busy = true;
    this.render();
    try {
      await this.saveAnswers();
      if (edit !== this.edit || client !== this.client || !this.active || !this.draft) return;
      if (this.reviewChanges(displayed, this.draft) || !this.countAnswers()) return;
      this.confirmedDraft = this.draft;
      const count = this.items.length - this.countAnswers();
      const note = $('py21-quiz-submit-note');
      note.dataset.tone = count ? 'warning' : 'info';
      note.textContent = count
        ? '未回答が' + count + '問あります。この回答で試用提出しますか？'
        : 'この回答を試用提出し、採点しますか？';
      $('py21-quiz-submit').focus({ preventScroll: true });
      this.host.openDialog($('py21-quiz-submit-dialog'));
    } catch (error) {
      if (edit === this.edit && !this.showConflict(error)) this.note(error.message, 'error');
    } finally {
      if (edit === this.edit) { this.busy = false; this.render(); }
    }
  }
  async saveCloud() {
    const client = this.client;
    if (!this.draft || !client || this.busy || this.conflict) return;
    this.busy = true;
    this.render();
    try {
      await this.saveAnswers();
      if (client !== this.client) return;
      const state = await this.host.saveCloud();
      if (client === this.client) this.note(state.saved
        ? this.host.renderWork ? '' : '途中の回答をクラウドに保存しました。'
        : 'クラウドへの保存を確認できません。ブラウザに回答を保持しています。', state.saved ? 'success' : 'warning');
    } catch (error) {
      if (client === this.client && !this.showConflict(error)) this.note(error.message, 'error');
    } finally {
      if (client === this.client) { this.busy = false; this.render(); }
    }
  }
  async submit(confirmed = this.draft) {
    const { client, edit } = this;
    if (!client || !this.quiz || !confirmed || this.busy || this.finished || this.expired || this.conflict ||
        !Object.keys(confirmed.answers).length) return;
    const store = this.host.store();
    this.busy = true;
    this.render();
    let mayHaveSent = confirmed.pending;
    try {
      this.note('送信前に回答をブラウザへ保存しています…');
      await this.writes;
      if (edit !== this.edit || this.client !== client) return;
      const frozen = { ...confirmed, pending: true };
      try {
        await this.persist(frozen, confirmed, store);
      } catch (error) {
        if (error.code === 'quiz_attempt_changed' && error.saved && !error.saved.pending &&
            error.saved.attempt.requestId === confirmed.attempt.requestId) {
          // 確認ダイアログを開いた後の回答変更を取り込み、送信は再確認後に行う。
          edit.base = edit.draft = error.saved;
          if (edit === this.edit && this.active && !this.reviewChanges(confirmed, error.saved)) {
            this.note('回答が別のタブで更新されました。表示中の回答を見直してから提出してください。', 'warning');
          }
          return;
        }
        throw error;
      }
      if (edit !== this.edit || this.client !== client) return;
      this.note('回答を送信しています…');
      mayHaveSent = true;
      const result = await client.call('py21QuizSubmit', {
        scopeId: client.session.scopeId, attempt: frozen.attempt, answers: frozen.answers
      });
      if (edit !== this.edit || this.client !== client) return;
      if (!submitted(result) || result.requestId !== frozen.attempt.requestId) throw new Error('この受験の採点結果を確認できません。');
      this.result = this.latest = result;
      this.statusKnown = true;
      this.finished = true;
      this.note('試用提出を受け付け、採点結果を保存しました。', 'success');
      if (this.attemptHistory) {
        const { requestId, version, receivedAt, score, maxScore } = result;
        this.historyEntries = [{ requestId, version, receivedAt, score, maxScore },
          ...this.historyEntries.filter(entry => entry.requestId !== result.requestId)];
        this.renderHistory();
      }
      this.renderFields();
      this.render();
      sizeRadioChoices($('py21-quiz-questions'));
      if (this.active) $('py21-quiz-results').focus();
      this.host.changed();
      await this.persist({ ...frozen, pending: false }, frozen);
      if (this.client === client) await this.host.saveCloud().catch(() => {});
    } catch (error) {
      if (edit === this.edit && client === this.client && !this.showConflict(error)) {
        if (error.code === 'quiz_attempt_expired') this.expired = true;
        this.note(this.expired ? EXPIRED_NOTE : !mayHaveSent
          ? '回答をブラウザへ保存できなかったため、送信していません。回答を残したまま、もう一度提出できます。'
          : error.message || '採点結果を確認できません。', this.expired ? 'warning' : 'error');
      }
    } finally {
      if (edit === this.edit && client === this.client) { this.busy = false; this.render(); this.host.changed(); }
    }
  }
  renderFields() {
    const root = $('py21-quiz-questions');
    const results = $('py21-quiz-results');
    const jumps = $('py21-quiz-jumps');
    root.replaceChildren();
    results.replaceChildren();
    jumps.replaceChildren();
    this.sectionJumps = [];
    if (!this.quiz || !(this.draft || this.result)) return;
    const attemptId = this.result?.requestId ?? this.draft?.attempt.requestId;
    const position = this.sectionPosition?.();
    const { review, explanations } = reviewDetails(this.result);
    for (const section of this.quiz.sections) {
      const block = element('section', undefined, 'py21-quiz-section');
      const heading = element('h3', '問' + section.number);
      heading.tabIndex = -1;
      block.append(heading);
      const jump = element('button');
      jump.type = 'button';
      const status = element('small');
      jump.append(element('span', heading.textContent), status);
      if (position && position.attemptId === attemptId && position.section === section.number) jump.setAttribute('aria-current', 'location');
      jump.addEventListener('click', () => {
        this.host.closeQuizList?.();
        jumps.querySelector('[aria-current]')?.removeAttribute('aria-current');
        jump.setAttribute('aria-current', 'location');
        if (attemptId) this.sectionPosition?.({ attemptId, section: section.number });
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      });
      jumps.append(jump);
      this.sectionJumps.push({ items: section.items, jump, status, heading });
      if (this.result) {
        const marks = section.items.map(item => review.get(item.id));
        if (marks.length && marks.every(Boolean)) {
          const earned = marks.reduce((sum, mark) => sum + mark.earned, 0);
          const possible = section.items.reduce((sum, item) => sum + item.points, 0);
          status.textContent = earned + ' / ' + possible + ' 点';
          jump.dataset.state = earned === possible ? 'complete' : 'review';
        }
      }
      appendQuestions(block, section, { quizId:this.quiz.quizId, answers:this.draft?.answers, review, explanations,
        change:(id, value) => this.change(id, value) });
      root.append(block);
    }
    if (this.result) {
      const score = element('p', undefined, 'py21-quiz-score');
      score.append(element('strong', String(this.result.score)), element('span', ' / ' + this.result.maxScore + ' 点'));
      results.append(element('h3', '採点結果'), score);
      if (this.host.retryQuiz && this.items.length && this.items.every(item => review.has(item.id))) {
        const retry = element('button', 'もう一度解く（復習）');
        retry.id = 'course-retry-quiz';
        retry.type = 'button';
        retry.setAttribute('aria-haspopup', 'dialog');
        const result = this.result;
        retry.addEventListener('click', () => {
          if (!this.active || !this.finished || this.result !== result || !this.quiz) return;
          this.host.retryQuiz($('py21-quiz-title').textContent,
            content => quizReview(content, this.quiz, review, explanations));
        });
        results.append(retry);
      }
    }
  }
  renderHistory() {
    const history = $('py21-quiz-history');
    const list = $('py21-quiz-history-list');
    history.hidden = !this.historyEntries.length;
    list.replaceChildren();
    if (history.hidden) return;
    $('py21-quiz-history-summary').textContent = '受験履歴　直近 ' + scoreText(this.historyEntries[0]);
    for (const entry of this.historyEntries) {
      const row = element('li');
      const time = new Date(entry.receivedAt);
      const label = Number.isNaN(time.getTime()) ? '' : receiptDate.format(time) + '　';
      const button = element('button', label + scoreText(entry) + 'の結果を見る');
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => this.openHistoryResult(entry.requestId));
      row.append(button);
      list.append(row);
    }
  }
  async openHistoryResult(id) {
    const client = this.client;
    const modal = $('py21-quiz-history-dialog');
    if (!client || !this.active || modal.open || !this.historyEntries.some(entry => entry.requestId === id)) return;
    const selection = this.historySelection = Symbol();
    const heading = $('py21-quiz-history-title');
    const status = $('py21-quiz-history-status');
    const content = $('py21-quiz-history-result');
    heading.textContent = $('py21-quiz-title').textContent + 'の受験結果';
    status.dataset.tone = 'info';
    status.textContent = '受験結果を読み込んでいます…';
    content.replaceChildren();
    this.host.openDialog(modal);
    const current = () => this.active && this.client === client && this.historySelection === selection && modal.open;
    try {
      const { quiz, result } = await client.call('py21QuizOpen', { scopeId: client.session.scopeId, resultId: id });
      if (!current()) return;
      if (!quiz || !submitted(result) || result.requestId !== id) throw new Error('この受験の結果を確認できません。');
      const { review, explanations } = reviewDetails(result);
      status.textContent = '';
      content.append(element('p', scoreText(result), 'py21-quiz-score'));
      if (this.host.retryQuiz && quiz.sections.every(section => section.items.every(item => review.has(item.id)))) {
        const retry = element('button', 'もう一度解く（復習）');
        retry.type = 'button';
        retry.setAttribute('aria-haspopup', 'dialog');
        retry.addEventListener('click', () => {
          if (!current()) return;
          modal.close();
          this.host.retryQuiz(quiz.title, page => quizReview(page, quiz, review, explanations));
        });
        content.append(retry);
      }
      for (const section of quiz.sections) {
        const block = element('section', undefined, 'py21-quiz-section');
        block.append(element('h3', '問' + section.number));
        appendQuestions(block, section, { quizId:quiz.quizId, review, explanations, change: () => {} });
        for (const field of block.querySelectorAll('fieldset')) setQuestionLocked(field, true);
        content.append(block);
      }
      sizeRadioChoices(content);
    } catch (error) {
      if (!current()) return;
      status.dataset.tone = 'error';
      status.textContent = error.message || 'この受験の結果を確認できません。';
    }
  }
  render() {
    this.host.renderWork?.();
    this.renderConflict();
    const pending = !!this.draft?.pending;
    const taking = !!this.quiz && !!this.draft && !this.finished && !this.expired && !this.unavailable;
    $('py21-quiz-form').hidden = !taking && !this.finished;
    for (const field of $('py21-quiz-questions').querySelectorAll('fieldset')) setQuestionLocked(field, !taking || this.busy || pending || !!this.conflict);
    const begin = $('py21-quiz-start');
    begin.hidden = !this.client || this.busy || !!this.conflict || taking || this.unavailable && !this.expired;
    begin.textContent = this.draft || this.finished || this.latest ? '新しく受験する' : '受験を開始する';
    $('py21-quiz-intro').hidden = begin.hidden || this.finished;
    const lookup = $('py21-quiz-lookup');
    lookup.hidden = !this.client || this.busy || !!this.conflict || !(this.unavailable || pending && !this.finished);
    lookup.textContent = pending ? '結果を照会' : '読み込み直す';
    $('py21-quiz-resend').hidden = !this.client || !taking || !pending;
    $('py21-quiz-resend').disabled = this.busy || !!this.conflict;
    $('py21-quiz-save').hidden = !this.client || !taking || pending;
    $('py21-quiz-save').disabled = this.busy || !!this.conflict;
    $('py21-quiz-submit').hidden = !taking || pending;
    $('py21-quiz-submit').disabled = !this.client || this.busy || !!this.conflict || !Object.keys(this.draft?.answers ?? {}).length;
    const jumps = $('py21-quiz-jumps');
    const progress = $('py21-quiz-progress');
    jumps.hidden = !this.active || (!taking && !this.finished) || !this.sectionJumps.length;
    progress.hidden = jumps.hidden || this.finished && !progress.contains(jumps);
    const meter = $('py21-quiz-meter');
    const items = this.items;
    const answered = this.countAnswers(items);
    meter.hidden = !taking || !items.length;
    $('py21-quiz-count').textContent = taking ? '回答済み ' + answered + ' / ' + items.length + ' 問' : '各問の採点結果';
    if (taking) {
      meter.max = items.length || 1;
      meter.value = answered;
      for (const { items, jump, status } of this.sectionJumps) {
        const count = this.countAnswers(items);
        status.textContent = count === items.length ? '回答済み' : count ? count + ' / ' + items.length + ' 問' : '未回答';
        jump.dataset.state = count === items.length ? 'complete' : '';
      }
    }
  }
}
