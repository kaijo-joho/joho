import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewRun } from '../course-retry.mjs';
import { py21ExampleQuestions } from '../demo-py21.mjs';
import { compileAssessment } from '../local-assessment.mjs';

test('復習も見本のコード・出力・指定された例外を確認する', () => {
  const step = { modelCode: 'print(3)', expectedStdout: '3' };
  const run = { code: step.modelCode, programStdout: '3\n', outcome: 'success' };
  const passed = change => reviewRun({}, { step }, { ...run, ...change }, []).summary.includes('確認しました');
  assert.equal(passed({}), true);
  assert.equal(passed({ code: '3' }), false);
  assert.equal(passed({ programStdout: '4' }), false);
  assert.equal(passed({ truncated: true }), false);
  step.modelCode = run.code = 'print({}["x"])';
  step.expectedException = { name: 'KeyError', message: "'x'" };
  assert.equal(passed({}), false);
  assert.equal(passed({ outcome: 'error', diagnostics: step.expectedException }), true);
  assert.equal(passed({ outcome: 'error', diagnostics: { name: 'KeyError', message: "'y'" } }), false);
});

test('値を変えて試す例文の確認は今回の復習内に限定する', () => {
  const question = py21ExampleQuestions.find(q => q.questionId === 'demo-py21-if');
  const trials = [16, 14, 15].map(age => ({
    source: question, outcome: 'success', inputs: [],
    code: 'age = ' + age + '\nif age < 15:\n    print("15歳未満です")\nelse:\n    print("15歳以上です")',
    stdout: age < 15 ? '15歳未満です' : '15歳以上です'
  }));
  const count = runs => reviewRun(question, {}, trials.at(-1), runs).checks.filter(check => check.passed).length;
  assert.equal(count(trials), 3);
  assert.equal(count(trials.slice(-1)), 1);
  assert.equal(count([]), 0);
});

test('演習の復習は正常終了した実行の得点目安だけを返し、採点設定を保持する', () => {
  const question = { kind: 'code', questionId: 'practice', version: 'v1' };
  const policy = compileAssessment({
    schema: 1, question, graded: true, gradingVersion: 'v1',
    ranges: [{ regionId: 'body', scoringId: 'test', startMarker: null, endMarker: null }],
    rules: { test: { schemaVersion: 2, minLines: 1, rules: [
      { ruleId: 'print', target: 'output', ruleType: 'match', keyword: 'hello', stepNo: 1, stepMode: 'single', points: 1, enabled: true }
    ] } }
  });
  const original = structuredClone(policy);
  const run = { code: 'print("hello")', text: 'hello', stdout: 'hello', outcome: 'success' };
  const review = changes => reviewRun(question, { policy }, { ...run, ...changes }, []);
  assert.match(review({}).summary, /目安.*2 \/ 2/);
  assert.match(review({ code: 'print("hey")', text: 'hey', stdout: 'hey' }).summary, /目安.*1 \/ 2/);
  assert.deepEqual(review({ outcome: 'error' }), {});
  assert.deepEqual(review({ truncated: true }), {});
  assert.deepEqual(policy, original);
});
