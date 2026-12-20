import test from 'node:test';
import assert from 'node:assert/strict';
import { APP, FORMAT, DRAFT_FILE_LIMITS, newWorkVersion, readWorkVersion, validateDraft } from '../core.mjs';
import { DraftStore, draftFileParts, exportDraft } from '../storage.mjs';
import { ConfirmationStore } from '../confirmation-store.mjs';

class MemoryStorage {
  values = new Map();
  get length() { return this.values.size; }
  key(i) { return Array.from(this.values.keys())[i] ?? null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}
const when = Date.parse('2026-12-20T10:00:00+09:00');
const question = { questionId:'py21a_1-01', version:'colab-import-20261014-v1' };
const base = { ...question, code:'print(1)', stdin:'24', practiced:true, updatedAt:new Date(when).toISOString() };
const repeat = (n, q = question) => ({
  ...q, version:newWorkVersion(q.version, when + n, String(n).repeat(32)), code:'', stdin:'', practiced:false, updatedAt:base.updatedAt
});

test('教材版のIDと作業版のIDを別に扱い、長い教材版の名前も保持する', () => {
  const version = 'v'.repeat(120);
  const work = repeat(1, { ...question, version });
  assert.deepEqual(readWorkVersion(work.version), { materialVersion:version, createdAt:when+1, id:'1'.repeat(32) });
  assert.ok(work.version.length <= 180);
  assert.throws(() => newWorkVersion(work.version, when, 'a'.repeat(32)));
  assert.deepEqual(validateDraft({app:APP, version:FORMAT, entries:[work]}).entries,[work]);
  assert.equal(readWorkVersion(question.version), null);
});

test('最初のコードと復習2版は保存と再読込で分離し、他の本人の履歴を混ぜない', () => {
  const storage = new MemoryStorage();
  const first = new DraftStore(storage, {keyPrefix:'scope.a.'});
  const next = { ...repeat(1), code:'print(2)', stdin:'18' };
  const latest = { ...repeat(2), code:'print(3)', stdin:'20' };
  for (const entry of [base, next, latest]) first.write(entry);
  first.last({version:latest.version},'work.' + question.version + '/' + question.questionId);
  const reloaded = new DraftStore(storage, {keyPrefix:'scope.a.'});
  const another = new DraftStore(storage, {keyPrefix:'scope.b.'});
  assert.deepEqual(reloaded.workReferences().map(x=>x.version),[next.version,latest.version]);
  assert.deepEqual(reloaded.read(base),base);
  assert.deepEqual(reloaded.read(next),next);
  assert.deepEqual(reloaded.read(latest),latest);
  assert.deepEqual(reloaded.last(undefined,'work.' + question.version + '/' + question.questionId),{version:latest.version});
  assert.deepEqual(another.workReferences(),[]);
  assert.equal(another.read(next),null);
  assert.deepEqual(validateDraft(exportDraft([base,next,latest])).entries,[base,next,latest]);
  assert.throws(() => validateDraft(exportDraft([base,next,next])));
});

test('作業版の保存失敗でも元の下書きが残る', () => {
  const storage = new MemoryStorage();
  const state = new DraftStore(storage);
  state.write(base);
  const write = storage.setItem.bind(storage);
  storage.setItem = (key,value) => {
    if (key.includes('work-')) throw new Error('容量不足');
    write(key,value);
  };
  assert.throws(()=>state.write(repeat(1)),/容量不足/);
  assert.deepEqual(state.read(question),base);
  assert.deepEqual(state.workReferences(),[]);
});

test('別タブの保存の確認では、編集中の版が参照する元の保存番号を変えない', () => {
  const storage = new MemoryStorage(), a = new DraftStore(storage), b = new DraftStore(storage);
  a.write(base);
  assert.deepEqual(b.read(question), base);
  const revision = b.revisions.get(b.key(question));
  a.write({ ...base, code:'print(8)' });
  assert.equal(b.readRecord(question).entry.code,'print(8)');
  assert.equal(b.revisions.get(b.key(question)),revision);
  assert.throws(() => b.write({ ...base, code:'print(9)' }), /競合/);
});

test('保存ファイルは件数とUTF-8のサイズで分割しても同じ形式で復元できる', () => {
  const entry = (i, code = '') => ({ ...base, questionId:'question-'+i, code, stdin:'' });
  const journal = { schema:1, trials:[], responses:{'v1/step':{answer:'passed'}} };
  for (const sources of [
    Array.from({length:DRAFT_FILE_LIMITS.entries+1}, (_, i) => entry(i)),
    Array.from({length:12}, (_, i) => entry(i, '漢'.repeat(199999)))
  ]) {
    const parts = draftFileParts(sources,journal);
    assert.equal(parts.length,2);
    const restored = parts.map(text => {
      assert.ok(new TextEncoder().encode(text).byteLength <= DRAFT_FILE_LIMITS.bytes);
      return validateDraft(JSON.parse(text));
    });
    assert.deepEqual(restored[0].confirmationJournal,journal);
    assert.equal(restored[1].confirmationJournal,undefined);
    assert.deepEqual(restored.flatMap(file=>file.entries),sources);
  }
});

test('同じコードの試行を作業版で分け、従来の記録を最初の版で利用できる', async () => {
  const storage = new MemoryStorage(), journal = new ConfirmationStore(storage);
  const input = { source:question, code:base.code, inputs:[], stdout:'1\n', stderr:'', outcome:'success', truncated:false };
  const former = await journal.record(input);
  const first = await journal.record(input, {workId:'first'});
  const another = await journal.record(input, {workId:'2'.repeat(32)});
  const reopened = new ConfirmationStore(storage);
  assert.deepEqual(reopened.trials([question],{workId:'first'}).map(trial=>trial.id),[former.id,first.id]);
  assert.deepEqual(reopened.trials([question],{workId:'2'.repeat(32)}),[another]);
  assert.deepEqual(reopened.trials([question],{workId:'3'.repeat(32)}),[]);
  assert.equal(reopened.trials([question]).length,3);
  assert.deepEqual(another.source,question);
});
