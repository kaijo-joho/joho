import { authErrors } from './tools-store.mjs?v=20261215-py21-live1';
import { ErrorHistorySync } from './error-history.mjs?v=20261218-error-history1';
import { Py21QuizPanel, storedQuizDraft } from './py21-quiz.mjs?v=course-checks-1231';
import { cloudWorkStatus, journalCloudState, renderWorkStatus } from './course-work-status.mjs?v=20261221-step-icons';

const $ = id => document.getElementById(id);
const quizAction = { py21QuizStatus: 'quizStatus', py21QuizOpen: 'quizOpen', py21QuizSubmit: 'quizSubmit' };
const quizDraftKey = id => 'python-test-quiz-v1/' + id;

function quizScore(result) {
  const { score, maxScore } = result ?? {};
  return Number.isInteger(score) && Number.isInteger(maxScore) && maxScore > 0 && score >= 0 && score <= maxScore
    ? { score, maxScore } : null;
}

function sameQuizAnswers(draft, saved) {
  if (!draft || !saved) return false;
  try {
    const previous = JSON.parse(saved);
    return draft.attempt.requestId === previous?.attempt?.requestId &&
      JSON.stringify(draft.answers) === JSON.stringify(previous.answers);
  } catch { return false; }
}

export class ProductionTestPanel {
  constructor(host) {
    this.host = host;
    $('production-test-quiz-links').append($('py21-quiz-jumps'));
    this.quiz = new Py21QuizPanel({ ...host, changed: () => this.updateActiveQuiz(),
      renderWork: () => this.renderQuizWork() }, { opener: null, attemptHistory: true });
    this.available = [];
    this.quizSelection = 0;
    $('production-test-collect').addEventListener('click', () => this.collect());
    $('production-test-lessons-collect').addEventListener('click', () => this.collectLessonProgress());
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
    this.practice = [];
    this.quizStates = new Map();
    $('py21-quiz-title').textContent = '確認テスト';
    $('production-test-quiz-links').hidden = true;
    $('production-test-teacher').hidden = true;
    $('production-test-report').removeAttribute('href');
    $('production-test-collect-status').textContent = '';
    $('production-test-lessons-collect').hidden = true;
    $('production-test-lessons-status').textContent = '';
    $('production-test-errors-collect').hidden = true;
    $('production-test-errors-collect-status').textContent = '';
    this.host.renderTabScores?.();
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
    this.practice = !offline && Array.isArray(session.stage.practice) ? session.stage.practice : [];
    $('production-test-quiz-links').hidden = !this.available.length;
    this.readSummaries();
    if (!offline && session.stage.canCollect) {
      $('production-test-teacher').hidden = false;
      $('production-test-lessons-collect').hidden = session.stage.lessonProgress !== true;
      $('production-test-report').href = session.stage.reportURL;
      $('production-test-errors-collect').hidden = session.stage.errorHistory !== true;
    }
  }
  async openQuiz(id, position) {
    const quiz = this.available.find(item => item.id === id);
    if (!quiz) return;
    const selection = ++this.quizSelection;
    if (this.quizId === id) { this.quiz.show({ focusTitle: false }); return; }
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
    this.quiz.connect(transport, true, { draftKey:quizDraftKey(id), title:quiz.title, position });
    this.quiz.show({ focusTitle: false });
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
      const current = this.quizStates.get(item.id);
      if (this.client !== client || current?.score !== undefined) return;
      const score = quizScore(value.latest);
      this.quizStates.set(item.id, { score, requestId: value.latest?.requestId });
      this.host.renderTabScores?.();
    }));
  }
  updateActiveQuiz() {
    if (!this.quizId) return;
    this.renderQuizWork();
    if (!this.quiz.statusKnown) return;
    const latest = this.quiz.latest;
    const previous = this.quizStates.get(this.quizId);
    const score = quizScore(latest);
    this.quizStates.set(this.quizId, { score, requestId: latest?.requestId });
    if (previous?.score?.score !== score?.score || previous?.score?.maxScore !== score?.maxScore) {
      this.host.renderTabScores?.();
    }
  }
  renderQuizWork() {
    if (!this.quiz?.active) return;
    const { draft, draftKey, latest, finished, statusKnown, unavailable, client } = this.quiz;
    const store = this.host.store();
    const sync = this.host.cloudJournal();
    const browser = sameQuizAnswers(draft, store.savedAnswer(draftKey)) ? ['保存済み', 'success']
      : store.lastError ? ['保存を確認', 'error'] : draft ? ['保存待ち', 'info'] : ['未保存'];
    const matches = sameQuizAnswers(draft, sync?.acknowledgedJournal?.responses[draftKey]?.answer);
    const cloud = client ? cloudWorkStatus(journalCloudState(sync, !!draft, matches)) : cloudWorkStatus('auth');
    let submission;
    if (finished) submission = ['提出済み', 'success'];
    else if (latest && (!draft || draft.attempt.requestId === latest.requestId)) submission = ['前回提出済み', 'success'];
    else if (draft?.pending) submission = ['受付確認中', 'warning'];
    else if (!client) submission = ['再接続が必要', 'warning'];
    else if (statusKnown) submission = [latest ? '未提出・前回提出済み' : '未提出'];
    else submission = unavailable ? ['受付を確認できません', 'warning'] : ['受付状況を確認中', 'info'];
    renderWorkStatus($('course-quiz-work'), { browser, cloud, submission });
  }
  quizzesWithProgress() {
    return this.available.map(item => {
      const state = this.quizStates.get(item.id);
      const panel = this.quizId === item.id ? this.quiz : null;
      const draft = panel ? panel.draft : storedQuizDraft(this.host.store(), quizDraftKey(item.id));
      let status;
      if (panel?.finished || state?.score && (!draft || draft.attempt.requestId === state.requestId)) status = '採点済み';
      else if (panel?.expired) status = '受験期限切れ';
      else if (draft?.pending) status = '受付確認中';
      else if (draft) status = panel?.items.length ? '回答済み ' + panel.countAnswers() + '/' + panel.items.length + '問' : '回答途中';
      else if (state) status = '未受験';
      else status = this.client ? '結果未確認' : '要接続';
      return { ...item, status, score: state?.score ?? null };
    });
  }
  recordsExample(question) {
    return this.errorExamples.some(example => example.setId === question.setId &&
      example.questionId === question.questionId && example.version === question.version);
  }
  errorsChanged() { this.errorSync?.schedule(); }
  flushErrors() { return this.errorSync?.flush(); }
  async collectLessonProgress() {
    const client = this.client, button = $('production-test-lessons-collect'), status = $('production-test-lessons-status');
    if (!client?.session.stage.canCollect || client.session.stage.lessonProgress !== true || button.disabled) return;
    button.disabled = true;
    status.textContent = '保存済みの学習記録を集計しています…';
    try {
      const result = await client.call('teacherCollectLessons', {});
      if (this.client !== client) return;
      status.textContent = result.collected ? result.collected + '人分を集計しました。' : '新しい学習記録はありません。';
      if (result.remaining) status.textContent += ' 残り' + result.remaining + '人分はもう一度集計してください。';
      if (result.pending) status.textContent += ' 新しい保存の確定待ちが' + result.pending + '人分あります。';
      if (result.unavailable) status.textContent += ' 読み取りを確認できなかった保存先が' + result.unavailable + '人分あります。';
    } catch (error) {
      if (this.client === client) status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }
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
      let result, copied = 0, remaining = Infinity;
      do {
        result = await client.call('teacherCollect', {});
        if (this.client !== client) return;
        copied += result.copied;
        status.textContent = '集計中　' + copied + '件を追加しました。';
        if (result.deferred || result.remaining >= remaining) break;
        remaining = result.remaining;
      } while (remaining > 0);
      status.textContent = `${copied}件を追加し、${result.best}件の最高点を集計しました。` +
        (result.remaining ? ` 残り${result.remaining}件はもう一度集計してください。` : '') +
        (result.pending ? ` 受付確認中${result.pending}件。` : '') +
        (result.deferred ? ` 答案の取得を保留した${result.deferred}件は再集計してください。` : '') +
        ' セット提出の答案と履歴は集計シートの「演習最高点答案」「演習全採点履歴」で確認できます。';
    } catch (error) {
      if (this.client === client) status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }
}
