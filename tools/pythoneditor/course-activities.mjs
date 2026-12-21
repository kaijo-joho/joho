import { exampleActivities } from './course-activities-data.mjs?v=20261220-stage4';
import { createSandbox } from './course-sandbox.mjs?v=20261221-inline-practice';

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

function buildPractice(item, inline, completed) {
  const root = el('div', '', 'practice-body');
  const info = inline ? '提出なし・入力はページを開いている間だけ保持されます。'
    : '提出なし・閉じると入力内容は消えます。';
  const intro = el('p', '約' + item.minutes + '分　／　' + info, 'muted');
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
      const row = el('details');
      const out = result.text.trim() || '文字出力なし';
      row.append(el('summary', '試行 ' + (++runs) + '　' + out.slice(0, 50)),
        el('pre', result.code), el('pre', out.slice(0, 2000) + (out.length > 2000 ? '…' : '')));
      history.prepend(row);
      if (history.childElementCount > 12) history.lastElementChild.remove();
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
    return [...this.inline.values()].some(work => work.dirty()) || !!this.review?.work.dirty();
  }

  reset() {
    this.leaveInline();
    for (const work of this.inline.values()) work.dispose();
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
      work.dispose();
      this.inline.delete(id);
      this.finished.delete(id);
    }
  }

  showInline(item) {
    this.leaveInline();
    if (!this.inline.has(item.id)) {
      this.inline.set(item.id, buildPractice(item, true, () => {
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
    work.refresh();
  }

  leaveInline() {
    if (!this.current) return;
    this.current.stop();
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
    const work = buildPractice(item, false, () => {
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
