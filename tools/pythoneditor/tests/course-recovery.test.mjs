import test from 'node:test';
import assert from 'node:assert/strict';
import { CourseChatArchive, mergeConversation } from '../course-chat-archive.mjs';
import { Py21QuizPanel } from '../py21-quiz.mjs';

function quizWithStorageFailure(pending) {
  let saved, requests = 0, message;
  const store = {
    lastError: null,
    async setResponse(key, record) {
      assert.equal(key, 'python-test-quiz-v1/py21');
      saved = JSON.parse(record.answer);
      this.lastError = saved.pending ? new Error('ブラウザ保存の失敗') : null;
    }
  };
  const draft = { attempt: { requestId: 'a'.repeat(32) }, answers: { 'q-1-1': 1 }, pending };
  const panel = Object.assign(Object.create(Py21QuizPanel.prototype), {
    draft,
    draftKey: 'python-test-quiz-v1/py21',
    client: {
      session: { scopeId: 'fixture' },
      async call() { requests++; }
    },
    writes: Promise.resolve(),
    host: { store: () => store, changed() {} },
    render() {},
    note(value) { message = value; }
  });
  return { panel, draft, state: () => ({ saved, requests, message }) };
}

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
