import { exampleActivities } from './course-activities-data.mjs?v=20261222-practice-reading';
import { createSandbox } from './course-sandbox.mjs?v=20261222-practice-checks';
import { matchesPracticeStep, practiceQuestions, practiceSteps } from './course-practice-checks.mjs?v=20261222-practice-reading';
import { highlightPythonExample } from './python-syntax.mjs?v=20261218-lesson-code1';

const $ = id => document.getElementById(id);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(label, click) {
  const action = el('button', label);
  action.type = 'button';
  action.addEventListener('click', click);
  return action;
}

export function unitPractice(unit, authorized, quizzes) {
  const items = [...(exampleActivities[unit.id] ?? [])];
  for (const x of authorized ?? []) {
    if (!x?.id?.startsWith(unit.id + '-') || !['exercise', 'review'].includes(x.kind) ||
        !Array.isArray(x.choices) || typeof x.code !== 'string') continue;
    const locked = x.kind === 'review' && unit.quizzes.length > 0 && !quizzes.some(q => q.score);
    items.push({ ...x, locked });
  }
  return items.sort((a, b) => Number(a.optional) - Number(b.optional) || a.step - b.step);
}

function appendTrial(history, result, number) {
  const row = el('details');
  const out = result.text.trim() || '文字出力なし';
  row.append(el('summary', '試行 ' + number + '　' + out.slice(0, 50)),
    el('pre', result.code), el('pre', out.slice(0, 2000) + (out.length > 2000 ? '…' : '')));
  history.prepend(row);
  if (history.childElementCount > 12) history.lastElementChild.remove();
}

function buildOutputQuestion(question, id, index, onCorrect) {
  const questionLabel = '問' + (index + 1);
  const field = el('fieldset', '', 'practice-output-question');
  const feedback = el('p', '', 'status-text practice-output-feedback');
  feedback.setAttribute('role', 'status');
  field.append(el('legend', questionLabel + '　' + question.prompt));
  for (const choice of question.choices) {
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'practice-output-' + id + '-' + index;
    radio.value = choice;
    const label = el('label');
    label.append(radio, el('span', choice, 'practice-output-choice'));
    field.append(label);
  }
  const check = button('解答を確認', () => {
    const selected = field.querySelector('input:checked');
    if (!selected) {
      feedback.dataset.tone = 'warning';
      feedback.textContent = '選択肢を一つ選んでください。';
      return;
    }
    const correct = selected.value === question.answer;
    feedback.dataset.tone = correct ? 'success' : 'warning';
    feedback.textContent = correct ? '✓ 確認済み。' + question.explanation : '不正解です。コードを読み直して、選び直しましょう。';
    if (correct) {
      for (const option of field.querySelectorAll('input:not(:checked)')) option.disabled = true;
      if (document.activeElement === check) selected.focus();
      check.disabled = true;
      onCorrect();
    }
  });
  check.setAttribute('aria-label', questionLabel + 'の解答を確認');
  field.append(check, feedback);
  field.addEventListener('change', () => {
    feedback.textContent = '';
  });
  return field;
}

function buildReadingPractice(item, completed) {
  const root = el('div', '', 'practice-body');
  const sample = el('div', '', 'prompt');
  const block = el('pre', '', 'python');
  const code = el('code', item.code);
  highlightPythonExample(code);
  block.append(code);
  sample.append(block);

  const questions = practiceQuestions(item);
  const progress = el('p', questions.length ? '確認済み 0 / ' + questions.length
    : '設問を取得できませんでした。ページを読み込み直してください。', 'status-text');
  progress.setAttribute('role', 'status');
  let passed = 0;
  const fields = questions.map((question, index) => buildOutputQuestion(question, item.id, index, () => {
    passed += 1;
    progress.textContent = '確認済み ' + passed + ' / ' + questions.length;
    if (passed === questions.length) completed();
  }));
  root.append(el('p', item.task), sample, ...fields, progress);
  return { root };
}

function buildInlinePractice(item, completed) {
  const root = el('div', '', 'practice-body');
  const steps = practiceSteps(item);
  const instructions = el('ol', '', 'practice-steps');
  const checks = el('ol', '', 'practice-steps');
  const states = steps.map(step => {
    instructions.append(el('li', step.label));
    const row = el('li');
    const state = el('strong', '未確認', 'status-text');
    row.append(el('span', step.label), state);
    checks.append(row);
    return state;
  });
  const results = el('section', '', 'practice-results');
  const progress = el('p', '', 'status-text');
  progress.setAttribute('role', 'status');
  results.append(el('h3', '練習の結果'), progress, checks);
  if (!steps.length) progress.textContent = '確認条件を取得できませんでした。ページを読み込み直してください。';
  else progress.textContent = '確認済み 0 / ' + steps.length;

  const pastRuns = el('details', '', 'practice-history');
  const history = el('div', '', 'practice-log');
  pastRuns.append(el('summary', '実行履歴'), history);
  pastRuns.hidden = true;
  const notes = el('details', '', 'practice-notes');
  const reflection = el('label', '振り返りメモ（任意）');
  const memo = el('textarea');
  memo.rows = 2;
  reflection.append(memo);
  notes.append(el('summary', '解説・振り返り'), el('p', item.why), reflection);
  notes.hidden = true;

  const area = el('div');
  const passed = new Set();
  let runs = 0;
  const sandbox = createSandbox(area, { code: item.code, inline: true, onFinish: result => {
    if (result.outcome !== 'success' || result.truncated) return;
    appendTrial(history, result, ++runs);
    pastRuns.hidden = false;
    if (!steps.length || result.code !== sandbox.getCode()) return;
    const matching = steps.filter(step => matchesPracticeStep(step, result));
    const step = matching.find(candidate => !passed.has(candidate));
    if (step) {
      passed.add(step);
      const state = states[steps.indexOf(step)];
      state.textContent = '✓ 確認済み';
      state.dataset.tone = 'success';
      if (passed.size === steps.length) {
        notes.hidden = false;
        completed();
      }
    }
    progress.textContent = '確認済み ' + passed.size + ' / ' + steps.length +
      (matching.length ? '' : '　手順の入力や出力を確かめましょう。');
  } });
  root.append(el('p', '約' + item.minutes + '分　／　作業はページを開いている間だけ保持します。', 'muted'),
    el('p', item.task), ...(steps.length ? [instructions] : [el('p', item.compare)]), area, results, pastRuns, notes);
  return {
    root,
    dirty: () => ((steps.length === 0 || passed.size < steps.length) && sandbox.getCode() !== item.code) || !!memo.value.trim(),
    refresh: sandbox.refresh,
    stop: sandbox.stop,
    dispose: sandbox.dispose
  };
}

function buildReviewPractice(item, completed) {
  const root = el('div', '', 'practice-body');
  const intro = el('p', '約' + item.minutes + '分　／　提出なし・閉じると入力内容は消えます。', 'muted');
  const first = el('label', item.predict);
  const guess = el('textarea');
  guess.rows = 2;
  guess.placeholder = '予想を書こう。外れても大丈夫です。';
  first.append(guess);

  const play = el('section');
  const area = el('div');
  const history = el('div', '', 'practice-log');
  const reference = el('pre', item.code, 'practice-sample');
  let sandbox, runs = 0, done = false;
  const start = button('予想を残して試す', () => {
    if (!guess.value.trim()) { guess.focus(); return; }
    guess.readOnly = true;
    reference.remove();
    start.remove();
    play.hidden = false;
    sandbox = createSandbox(area, { code: item.code, onFinish: result => {
      if (result.outcome !== 'success') return;
      appendTrial(history, result, ++runs);
      check.hidden = false;
    } });
    sandbox.focus();
  });
  start.className = 'primary';
  play.hidden = true;
  play.append(el('h3', '② 実行して比較しよう'), el('p', item.compare), area, history);

  const check = el('section');
  check.hidden = true;
  const field = el('fieldset');
  field.append(el('legend', item.question));
  const feedback = el('p');
  feedback.setAttribute('role', 'status');
  const reflection = el('label', '④ 予想と比べて、どこで違いが生まれましたか？');
  const reason = el('textarea');
  reason.rows = 2;
  reason.placeholder = '根拠になった行や値を一つ挙げよう。';
  reflection.append(reason);
  reflection.hidden = true;
  for (const [index, text] of item.choices.entries()) {
    const label = el('label');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'practice-' + item.id;
    radio.value = String(index);
    label.append(radio, document.createTextNode(text));
    field.append(label);
  }
  const status = el('p');
  status.setAttribute('role', 'status');
  const finish = button('振り返りを終える', () => {
    if (!reason.value.trim()) { reason.focus(); return; }
    done = true;
    reason.readOnly = true;
    finish.hidden = true;
    status.textContent = '確認済み';
    completed();
  });
  finish.hidden = true;
  const reveal = button('答え合わせ', () => {
    const choice = field.querySelector('input:checked');
    if (!choice) {
      feedback.textContent = '選択肢を一つ選んでください。';
      return;
    }
    feedback.textContent = (Number(choice.value) === item.answer ? '正解です。' : 'もう一度比べてみましょう。') +
      '　答えは「' + item.choices[item.answer] + '」。' + item.why;
    reveal.hidden = true;
    for (const option of field.querySelectorAll('input')) option.disabled = true;
    reflection.hidden = finish.hidden = false;
    reason.focus();
  });
  check.append(el('h3', '③ 結果を確かめよう'), field, reveal, feedback, reflection, finish, status);
  root.append(intro, el('p', item.task), el('h3', '① 結果を予想しよう'), reference, first, start, play, check);
  return {
    root,
    dirty: () => !done && !!guess.value.trim(),
    refresh: () => sandbox?.refresh(),
    stop: () => sandbox?.stop(),
    dispose: () => sandbox?.dispose()
  };
}

export class CourseActivities {
  constructor(course) {
    this.course = course;
    this.finished = new Set();
    this.inline = new Map();
  }

  items() {
    return unitPractice(this.course.unit, this.course.host.practice(), this.course.host.quizzes());
  }

  status(item) {
    return this.finished.has(item.id) ? '追加練習・確認済み' : '追加練習・提出なし';
  }

  hasUnsaved() {
    return [...this.inline.values()].some(work => work.dirty?.()) || !!this.review?.work.dirty();
  }

  reset() {
    this.leaveInline();
    for (const work of this.inline.values()) work.dispose?.();
    this.inline.clear();
    const review = this.review;
    this.review = null;
    review?.dialog.close();
    this.finished.clear();
    const reviews = $('course-quiz-reviews');
    reviews.hidden = true;
    reviews.replaceChildren();
  }

  forgetUnavailable() {
    const available = new Set(this.items().map(item => item.id));
    for (const [id, work] of this.inline) {
      if (available.has(id)) continue;
      if (this.current === work) this.leaveInline();
      work.dispose?.();
      this.inline.delete(id);
      this.finished.delete(id);
    }
  }

  showInline(item) {
    this.leaveInline();
    if (!this.inline.has(item.id)) {
      const build = item.questions === undefined ? buildInlinePractice : buildReadingPractice;
      this.inline.set(item.id, build(item, () => {
        this.finished.add(item.id);
        for (const button of $('question-list').querySelectorAll('[data-practice]')) {
          if (button.dataset.practice === item.id) button.querySelector('.question-item-state').textContent = this.status(item);
        }
      }));
    }
    const work = this.current = this.inline.get(item.id);
    $('course-practice-title').textContent = item.title;
    $('course-practice-content').replaceChildren(work.root);
    $('course-practice').hidden = false;
    work.refresh?.();
  }

  leaveInline() {
    if (!this.current) return;
    this.current.stop?.();
    this.current = null;
    $('course-practice').hidden = true;
    $('course-practice-title').textContent = '';
    $('course-practice-content').replaceChildren();
  }

  renderReviews(tab, view) {
    const reviewList = $('course-quiz-reviews');
    const afterQuiz = view === 'quiz';
    const extraReview = !this.course.unit.quizzes.length && tab === 'lesson' && view === 'question';
    const items = afterQuiz || extraReview ? this.items().filter(item => item.kind === 'review' && !item.locked) : [];
    const actions = items.map(item => {
      const label = (afterQuiz ? '確認テストの復習' : '復習') + '　' + item.title;
      const action = button((this.finished.has(item.id) ? '確認済み　' : '') + label,
        event => this.openReview(item, event.currentTarget, label));
      action.setAttribute('aria-haspopup', 'dialog');
      return action;
    });
    reviewList.replaceChildren(...actions);
    reviewList.hidden = !actions.length;
  }

  openReview(item, opener, label) {
    const dialog = el('dialog', '', 'practice-dialog');
    const heading = el('h2', item.title);
    heading.id = 'practice-heading';
    dialog.setAttribute('aria-labelledby', heading.id);
    const head = el('div', '', 'practice-heading');
    const dismiss = () => {
      if (!work.dirty() || confirm('練習用のコードやメモは閉じると消えます。閉じますか？')) dialog.close();
    };
    const work = buildReviewPractice(item, () => {
      this.finished.add(item.id);
      opener.textContent = '確認済み　' + label;
      dialog.close();
    });
    head.append(heading, button('閉じる', dismiss));
    dialog.append(head, work.root);
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('close', () => {
      work.dispose();
      dialog.remove();
      if (this.review?.dialog === dialog) this.review = null;
    }, { once: true });
    this.review = { dialog, work };
    document.body.append(dialog);
    this.course.host.openDialog(dialog);
  }
}
