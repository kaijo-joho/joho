import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesCourseExample, matchesCourseExampleRun } from '../course-lesson.mjs';

const modelCode = 'print({"幼児": 0}["大学生"])';
const expectedException = { name: 'KeyError', message: "'大学生'" };
const step = { modelCode, expectedException };
const success = { outcome: 'success' };
const raised = { outcome: 'error', diagnostics: expectedException };

test('指定した例外と見本コードがともに一致する場合だけ例外の練習に合格する', () => {
  assert.ok(matchesCourseExampleRun(step, modelCode, raised));
  assert.ok(matchesCourseExampleRun(step, '# 料金を確認する\n' + modelCode, raised));
  assert.equal(matchesCourseExampleRun(step, 'raise KeyError("大学生")', raised), false);
  assert.equal(matchesCourseExampleRun(step, modelCode, { ...raised, diagnostics: { ...expectedException, name: 'ValueError' } }), false);
  assert.equal(matchesCourseExampleRun(step, modelCode, { ...raised, diagnostics: { ...expectedException, message: "'小人'" } }), false);
});

test('文字列の表示、読込み失敗、停止、出力制限では指定した例外を確認できない', () => {
  for (const result of [
    { ...success, stdout: "KeyError: '大学生'" },
    { outcome: 'error', error: "KeyError: '大学生'" },
    { ...raised, outcome: 'environment_error' },
    { ...raised, outcome: 'stopped' },
    { ...raised, truncated: true }
  ]) assert.equal(matchesCourseExampleRun(step, modelCode, result), false);
});

test('通常の例文は見本と互換用の見本を正常に実行すると合格する', () => {
  const regular = { modelCode: 'print("確認")', legacyModelCode: 'print("旧見本")' };
  assert.ok(matchesCourseExample(regular, regular.legacyModelCode));
  assert.ok(matchesCourseExampleRun(regular, regular.modelCode, success));
  assert.ok(matchesCourseExampleRun(regular, regular.legacyModelCode, success));
  assert.equal(matchesCourseExampleRun(regular, regular.modelCode, raised), false);
  assert.equal(matchesCourseExampleRun(regular, regular.modelCode, { ...success, truncated: true }), false);
  assert.equal(matchesCourseExampleRun(regular, 'print("変更")', success), false);
});

test('指定された標準出力がある練習では、同じ見本が結果を表示した場合に合格する', () => {
  const expectedStdout = '7 の探索回数は 1 回\n15 の探索回数は 5 回';
  const reviewed = { modelCode:'print("確認")', expectedStdout };
  assert.ok(matchesCourseExampleRun(reviewed,reviewed.modelCode,{...success,programStdout:expectedStdout+'\n'}));
  assert.equal(matchesCourseExampleRun(reviewed,reviewed.modelCode,{...success,programStdout:''}),false);
  assert.equal(matchesCourseExampleRun(reviewed,reviewed.modelCode,{...success,programStdout:'7 の探索回数は 1 回'}),false);
  assert.equal(matchesCourseExampleRun(reviewed,'print("別の入力")',{...success,programStdout:expectedStdout}),false);
});
