import test from 'node:test';
import assert from 'node:assert/strict';
import { CourseChatArchive, conversationActivity, conversationWithinRetention, mergeConversation } from '../course-chat-archive.mjs';
import { mergeQuizAnswers, Py21QuizPanel } from '../py21-quiz.mjs';

function quizWithStorageFailure(pending) {
  const draft = { attempt: { requestId: 'a'.repeat(32) }, answers: { 'q-1-1': 1 }, pending };
  let saved = draft, requests = 0, message;
  const store = {
    async updateResponse(key, update) {
      assert.equal(key, 'python-test-quiz-v1/py21');
      const next = JSON.parse(update({ answer: JSON.stringify(saved) }).answer);
      if (next.pending) throw new Error('ブラウザ保存の失敗');
      saved = next;
      return { answer: JSON.stringify(saved) };
    }
  };
  const panel = Object.assign(Object.create(Py21QuizPanel.prototype), {
    edit: { draft, base: draft, writes: Promise.resolve(), conflict: null },
    quiz: { sections: [] },
    unsavedEdits: new Set(),
    draftKey: 'python-test-quiz-v1/py21',
    client: {
      session: { scopeId: 'fixture' },
      async call() { requests++; }
    },
    host: { store: () => store, changed() {} },
    render() {},
    note(value) { message = value; }
  });
  return { panel, draft, state: () => ({ saved, requests, message }) };
}

test('採点済みの概要から旧回答を編集・再送せず、受験中と送信確認待ちは維持する', async t => {
  const before = globalThis.document;
  globalThis.document = { getElementById: () => null };
  t.after(() => { if (before === undefined) delete globalThis.document; else globalThis.document = before; });
  for (const state of ['completed', 'active', 'pending']) {
    const { panel, draft } = quizWithStorageFailure(state === 'pending');
    const calls = [], quiz = panel.quiz;
    const latest = {requestId:draft.attempt.requestId, score:4, maxScore:5};
    Object.assign(panel, { attemptHistory:true, finished:state === 'completed',
      renderFields() {}, renderHistory() {}, async saveAnswers() {} });
    panel.client.call = async (action, args) => {
      calls.push({action, args});
      return { quiz, result:null, completed:state === 'completed',
        attempt:state === 'completed' ? null : draft.attempt, history:[latest] };
    };
    await panel.load();
    assert.equal(calls[0].args.overview, state === 'pending' ? undefined : true);
    assert.equal(panel.quiz, state === 'completed' ? null : quiz);
    assert.deepEqual(panel.historyEntries, [latest]);
    if (state === 'completed') {
      panel.change('q-1-1', 2);
      await panel.submit(draft);
      assert.equal(calls.length, 1);
    }
    assert.deepEqual(panel.draft, draft);
  }
});

test('確認テストの送信前に保存が失敗したら、回答と受付状態を戻す', async () => {
  const { panel, draft, state } = quizWithStorageFailure(false);
  await panel.submit();
  assert.equal(panel.busy, false);
  assert.deepEqual(panel.draft, draft);
  assert.deepEqual(state().saved, draft);
  assert.equal(state().requests, 0);
  assert.match(state().message, /送信していません/);
});

test('結果未確認の試用提出は再送前の保存が失敗しても元の受付を保持する', async () => {
  const { panel, draft, state } = quizWithStorageFailure(true);
  await panel.submit();
  assert.deepEqual(panel.draft, draft);
  assert.equal(state().saved.pending, true);
  assert.equal(state().requests, 0);
});

test('同じ受験の別の設問は統合し、消した回答も反映する', () => {
  const base = { attempt: { requestId: 'a'.repeat(32) }, answers: { q1: '1' }, pending: false };
  const local = { ...base, answers: { q3: 0 } };
  const saved = { ...base, answers: { q1: '1', q2: '2' } };
  assert.deepEqual(mergeQuizAnswers(base, local, saved).answers, { q2: '2', q3: 0 });
});

test('同じ設問の競合を確認し、提示した値が変わった場合は上書きしない', () => {
  const base = { attempt: { requestId: 'a'.repeat(32) }, answers: {}, pending: false };
  const local = { ...base, answers: { q1: '1', q2: '2' } };
  const saved = { ...base, answers: { q1: '3' } };
  assert.throws(() => mergeQuizAnswers(base, local, saved), { code: 'quiz_answers_conflict', ids: ['q1'] });
  assert.deepEqual(mergeQuizAnswers(base, local, saved, { ids: ['q1'], saved, useSaved: true }).answers, { q1: '3', q2: '2' });
  assert.deepEqual(mergeQuizAnswers(base, local, saved, { ids: ['q1'], saved, useSaved: false }).answers, { q1: '1', q2: '2' });
  const other = { ...base, answers: { q1: '4' } };
  assert.throws(() => mergeQuizAnswers(base, local, other, { ids: ['q1'], saved, useSaved: false }), { code: 'quiz_answers_conflict' });
  assert.throws(() => mergeQuizAnswers(base, local, { ...saved, pending: true }), { code: 'quiz_attempt_changed' });
  assert.throws(() => mergeQuizAnswers(base, local, { ...saved, attempt: { requestId: 'b'.repeat(32) } }), { code: 'quiz_attempt_changed' });
});

test('相談履歴の接続が異常終了したら開き直し、古い切断通知は無視する', async () => {
  const databases = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    open() {
      const request = { result: { close() {} } };
      databases.push(request.result);
      queueMicrotask(() => request.onsuccess());
      return request;
    }
  } });
  try {
    const archive = new CourseChatArchive();
    const first = await archive.open();
    first.onclose();
    const second = await archive.open();
    assert.notEqual(first, second);
    first.onclose();
    assert.equal(await archive.open(), second);
    assert.equal(databases.length, 2);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', previous);
    else delete globalThis.indexedDB;
  }
});

test('開き直した会話は別タブの発言を残し、受付待ち・削除済みの発言を復活させない', () => {
  const question = { id: 'question', speaker: 'student', blocks: [{ kind: 'text', text: '保存方法' }] };
  const answer = { id: 'answer', speaker: 'senpai', blocks: [{ kind: 'text', text: '回答です。' }] };
  const pending = { ...answer, receipt: '受付番号' };
  const removed = { id: 'discarded', speaker: 'senpai', blocks: [{ kind: 'text', text: '取り消した受付' }] };
  const followUp = { id: 'follow-up', speaker: 'student', blocks: [{ kind: 'text', text: 'もう一つ確認したい' }] };
  const saved = { messages: [question, answer], removedMessageIds: [removed.id] };
  const opened = { messages: [question, pending, removed, followUp] };
  assert.deepEqual(mergeConversation(saved, opened), {
    messages: [question, answer, followUp],
    removedMessageIds: [removed.id]
  });
  assert.deepEqual(mergeConversation(opened, saved), mergeConversation(saved, opened));
});

const tabKey = 'joho.pythoneditor.consultations.v1.tab';
const week = 7 * 24 * 60 * 60 * 1000;

function browserStorage(values = {}) {
  const data = new Map(Object.entries(values));
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
}

function tabFixture(t, { storage, opener, navigation = 'navigate', length = 2 }) {
  const previousWindow = globalThis.window;
  const previousPerformance = globalThis.performance;
  globalThis.window = { name: '', sessionStorage: storage, opener, history: { length } };
  globalThis.performance = { getEntriesByType: () => [{ type: navigation }] };
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    globalThis.performance = previousPerformance;
  });
}

function guestConversation(title, startedAt) {
  return {
    id: crypto.randomUUID(), owner: '', startedAt, title, unit: 'py21', label: '使い方の相談',
    messages: [{ id: crypto.randomUUID(), speaker: 'student', blocks: [{ kind: 'text', text: title }] }]
  };
}

test('旧形式の会話は子タブ自身の分を引き継ぎ、親と共通の分を除く', async t => {
  const now = Date.now(), copied = guestConversation('親タブ', now), own = guestConversation('子タブ', now);
  const parent = browserStorage({ [tabKey]: JSON.stringify([copied]) });
  const storage = browserStorage({ [tabKey]: JSON.stringify([copied, own]) });
  tabFixture(t, { storage, opener: { sessionStorage: parent } });
  const archive = new CourseChatArchive({ now: () => now });
  assert.deepEqual((await archive.list('')).conversations, [own]);
  assert.deepEqual(JSON.parse(parent.getItem(tabKey)), [copied]);
  assert.deepEqual((await new CourseChatArchive({ now: () => now }).list('')).conversations, [own]);
});

test('旧形式で元のタブを確認できない履歴は表示せず、そのタブに退避する', async t => {
  const now = Date.now(), saved = JSON.stringify([guestConversation('移行前の履歴', now)]);
  const storage = browserStorage({ [tabKey]: saved });
  tabFixture(t, { storage, length: 1, opener: { get sessionStorage() { throw new Error('別のオリジン'); } } });
  const archive = new CourseChatArchive({ now: () => now });
  assert.deepEqual((await archive.list('')).conversations, []);
  assert.equal(storage.getItem(tabKey + '.legacy'), saved);
});

test('会話を最後のやり取りで並べ、保存期間は開始日時から数える', async t => {
  const now = Date.now();
  const oldFormat = guestConversation('旧形式の会話', now - 1000);
  const updated = { ...guestConversation('追加で質問した会話', now - 2000), lastActivityAt: now };
  const expired = { ...guestConversation('期限切れの会話', now - week), lastActivityAt: now };
  const storage = browserStorage({ [tabKey]: JSON.stringify([oldFormat, updated, expired]) });
  tabFixture(t, { storage, opener: null });
  const archive = new CourseChatArchive({ now: () => now });
  assert.equal(conversationActivity(oldFormat), oldFormat.startedAt);
  assert.equal(conversationWithinRetention(expired, now), false);
  assert.equal(conversationWithinRetention({ startedAt: now - week + 1 }, now), true);
  assert.deepEqual((await archive.list('')).conversations, [updated, oldFormat]);
  assert.equal(mergeConversation(updated, { ...updated, lastActivityAt: now - 500 }).lastActivityAt, now);
});

test('期限切れの案内は新しい受験が空欄になることを伝え、開始前は旧回答に触れない', async t => {
  const before = globalThis.document;
  globalThis.document = { getElementById: () => null };
  t.after(() => { if (before === undefined) delete globalThis.document; else globalThis.document = before; });
  for (const code of [null, 'quiz_attempt_expired', 'quiz_attempt_invalid']) {
    const { panel, draft, state } = quizWithStorageFailure(false);
    Object.assign(panel, { attemptHistory:true, renderFields() {}, renderHistory() {}, async saveAnswers() {} });
    panel.client.call = async (_, args) => {
      assert.equal(args.start, undefined);
      if (code) throw Object.assign(new Error('受験番号を確認できません。'), { code });
      return { expired:true, quiz:null, result:null };
    };
    await panel.load();
    assert.equal(panel.expired, true);
    assert.match(state().message, /前の回答は引き継がれず、空欄/);
    assert.deepEqual(state().saved, draft);
    assert.deepEqual(panel.draft.answers, { 'q-1-1':1 });
  }
});
