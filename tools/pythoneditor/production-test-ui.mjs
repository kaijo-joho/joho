import { authErrors } from './tools-store.mjs?v=20261215-py21-live1';
import { ErrorHistorySync } from './error-history.mjs?v=20261218-error-history1';
import { Py21QuizPanel } from './py21-quiz.mjs?v=20261218-quiz-ui1';

const $ = id => document.getElementById(id);
const quizAction = { py21QuizStatus: 'quizStatus', py21QuizOpen: 'quizOpen', py21QuizSubmit: 'quizSubmit' };

export class ProductionTestPanel {
  constructor(host) {
    this.host = host;
    this.quiz = new Py21QuizPanel({ ...host, changed: () => this.updateActiveQuiz() }, { opener: null });
    this.available = [];
    this.quizSelection = 0;
    $('production-test-collect').addEventListener('click', () => this.collect());
    $('production-test-errors-collect').addEventListener('click', () => this.collectErrors());
    addEventListener('online', () => { void this.flushErrors(); });
  }
  reset() {
    this.errorSync?.dispose();
    this.errorSync = null;
    this.client = null;
    this.errorExamples = [];
    this.quizSelection++;
    this.quizId = null;
    this.quiz.reset();
    this.available = [];
    this.quizStates = new Map();
    $('py21-quiz-title').textContent = '確認テスト';
    $('production-test-quiz-links').hidden = true;
    $('production-test-teacher').hidden = true;
    $('production-test-report').removeAttribute('href');
    $('production-test-collect-status').textContent = '';
    $('production-test-errors-collect').hidden = true;
    $('production-test-errors-collect-status').textContent = '';
    $('production-test-quiz-summary').replaceChildren();
  }
  connect(session, client, offline = false, errorWorkspace) {
    this.reset();
    this.client = client;
    this.errorExamples = session.stage.errorExamples ?? [];
    if (client && session.stage.errorHistory === true) {
      this.errorSync = new ErrorHistorySync(this.host.errorHistory, errorWorkspace, client,
        message => { $('error-history-status').textContent = message; }, error => {
          if (this.client === client && authErrors.has(error.code)) this.host.failed?.(error);
        });
      this.errorSync.schedule();
    }
    this.available = session.stage.quizzes;
    $('production-test-quiz-summary').replaceChildren(...this.available.map(item => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      const title = document.createElement('span');
      const state = document.createElement('small');
      button.type = 'button';
      button.dataset.quiz = item.id;
      button.addEventListener('click', () => this.host.selectQuiz(item.id));
      title.textContent = item.title;
      button.append(title, state);
      row.append(button);
      return row;
    }));
    $('production-test-quiz-links').hidden = !this.available.length;
    this.renderSummaries();
    this.readSummaries();
    if (!offline && session.stage.canCollect) {
      $('production-test-teacher').hidden = false;
      $('production-test-report').href = session.stage.reportURL;
      $('production-test-errors-collect').hidden = session.stage.errorHistory !== true;
    }
  }
  async openQuiz(id) {
    const quiz = this.available.find(item => item.id === id);
    if (!quiz) return;
    const selection = ++this.quizSelection;
    if (this.quizId === id) { this.quiz.show(); return; }
    const writes = this.quiz.writes;
    this.quiz.leave();
    await writes.catch(() => {});
    if (selection !== this.quizSelection || !this.host.isQuizOpen()) return;
    const client = this.client;
    // 各テストに固有のオブジェクトを渡し、前のテストの遅い応答を画面へ反映させない。
    const transport = client ? { session:client.session,
      call: (action, input) => client.call(quizAction[action], { ...input, quizId:quiz.id }).catch(error => {
        if (this.client === client && authErrors.has(error.code)) this.host.failed?.(error);
        throw error;
      }) } : null;
    this.quizId = id;
    this.renderSummaries();
    this.quiz.connect(transport, true, { draftKey:'python-test-quiz-v1/' + id, title:quiz.title });
    this.quiz.show();
  }
  leaveQuiz() {
    this.quizSelection++;
    const active = this.quiz.active;
    this.quiz.leave();
    if (active) this.host.leave?.();
  }
  async readSummaries() {
    const client = this.client;
    if (!client) return;
    await Promise.allSettled(this.available.map(async item => {
      const value = await client.call('quizStatus', { scopeId:client.session.scopeId, quizId:item.id });
      if (this.client !== client || this.quizStates.has(item.id)) return;
      this.quizStates.set(item.id, value.latest ? value.latest.score + ' / ' + value.latest.maxScore + ' 点' : '未提出');
      this.renderSummaries();
    }));
  }
  updateActiveQuiz() {
    if (!this.quizId) return;
    const progress = this.quiz.progress();
    const answering = this.quiz.draft && !this.quiz.draft.pending && !this.quiz.finished && this.quiz.items.length;
    const current = answering ? '回答済み ' + this.quiz.countAnswers() + ' / ' + this.quiz.items.length + ' 問'
      : progress.evaluation === '—' ? progress.submission : progress.evaluation;
    this.quizStates.set(this.quizId, current);
    this.renderSummaries();
  }
  quizzesWithProgress() {
    return this.available.map(item => ({ ...item, status: this.quizStates.get(item.id) ?? '確認待ち' }));
  }
  renderSummaries() {
    for (const button of $('production-test-quiz-summary').querySelectorAll('button')) {
      const id = button.dataset.quiz;
      if (id === this.quizId) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
      button.lastElementChild.textContent = this.quizStates.get(id) ?? '確認待ち';
    }
  }
  recordsExample(question) {
    return this.errorExamples.some(example => example.setId === question.setId &&
      example.questionId === question.questionId && example.version === question.version);
  }
  errorsChanged() { this.errorSync?.schedule(); }
  flushErrors() { return this.errorSync?.flush(); }
  async collectErrors() {
    const client = this.client, button = $('production-test-errors-collect'), status = $('production-test-errors-collect-status');
    if (!client?.session.stage.canCollect || client.session.stage.errorHistory !== true || button.disabled) return;
    button.disabled = true;
    status.textContent = '個人の保存先からエラー記録を集計しています…';
    try {
      const result = await client.call('teacherCollectErrors', {});
      if (this.client === client) {
        status.textContent = 'エラー記録を集計しました（' + result.runs + '回、' + result.groups + '分類）。' +
          (result.remaining ? '残り' + result.remaining + '人分はもう一度集計してください。' : '') +
          (result.pending ? '保存確認待ちが' + result.pending + '人分あります。' : '') +
          (result.unavailable ? '読み取れなかった保存先が' + result.unavailable + '人分あります。' : '');
      }
    } catch (error) {
      if (this.client === client) status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }
  async collect() {
    const client = this.client;
    const button = $('production-test-collect'), status = $('production-test-collect-status');
    if (!client?.session.stage.canCollect || button.disabled) return;
    button.disabled = true;
    status.textContent = '確定済みの受付を集計しています…';
    try {
      const result = await client.call('teacherCollect', {});
      if (this.client === client)
        status.textContent = `${result.copied}件を追加し、${result.best}件の最高点を集計しました。` +
          (result.remaining ? ` 残り${result.remaining}件はもう一度集計してください。` : '') +
          (result.pending ? ` 受付確認中${result.pending}件。` : '');
    } catch (error) {
      if (this.client === client) status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }
}
