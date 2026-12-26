import assert from 'node:assert/strict';
import test from 'node:test';
import { py21DemoChecks, py21ExampleQuestions, summarizePy21Demo, py21PracticeSteps,
  py21PracticeParent, py21PracticeRef } from '../demo-py21.mjs';
import { newWorkVersion, readWorkVersion, validateDraft, APP, FORMAT } from '../core.mjs';

const question = id => py21ExampleQuestions.find(q => q.questionId === 'demo-py21-' + id);
const run = (source, code, stdout, second, inputs = []) => ({
  source, code, stdout, at: new Date(second * 1000).toISOString(), inputs, outcome: 'success', truncated: false
});
const ages = age => 'age = ' + age + '\nif age < 15:\n    print("15歳未満です")\nelse:\n    print("15歳以上です")\n';

test('8件の確認別下書きは元の教材IDで保存でき、最初の版とやり直しの版を復元できる', () => {
  const questions = py21ExampleQuestions.filter(q => py21PracticeSteps(q).length);
  assert.equal(questions.length, 8);
  assert.equal(questions.reduce((sum, q) => sum + py21PracticeSteps(q).length, 0), 24);
  for (const q of questions) {
    const retry = { ...q, version: newWorkVersion(q.version, 1797987600000, '1'.repeat(12) + '4' + '1'.repeat(19)) };
    assert.equal(py21PracticeParent(q), null);
    assert.equal(py21PracticeParent(retry), null);
    const entries = [q, retry].flatMap(work => py21PracticeSteps(q).map((_, index) => {
      const ref = py21PracticeRef(work, index);
      assert.deepEqual(py21PracticeParent(ref), { version: work.version, index });
      assert.equal(ref.questionId, q.questionId);
      assert.equal(readWorkVersion(ref.version).materialVersion, q.version);
      return { questionId: ref.questionId, version: ref.version, code: 'print(1)' };
    }));
    assert.equal(validateDraft({ app: APP, version: FORMAT, entries }).entries.length, entries.length);
  }
});

test('境界値は同じプログラムで比べ、確認済みの出力と★は直近の不一致でも残る', () => {
  const q = question('if');
  const records = [
    run(q, ages(16), '15歳以上です\n', 1),
    run(q, ages(14), '最新の試行の記録\n15歳未満です\n', 4),
    // 以前の記録が後から取り込まれても、表示する出力は当時刻で判定する。
    run(q, ages(14), '以前の試行の記録\n15歳未満です\n', 2),
    run(q, ages(15), '15歳以上です\n', 3),
    run(q, ages(14), '別の出力\n', 5)
  ];
  const earned = py21DemoChecks(q, summarizePy21Demo(records));
  const progress = summarizePy21Demo(records, { includeRuns:true });
  const current = py21DemoChecks(q, progress, ages(15));
  assert.deepEqual(earned.map(check => check.passed), [true, true, true]);
  assert.equal(earned.some(check => check.comparison), false);
  assert.deepEqual(current[1].comparison, {
    title: '代入した値', values: ['age = 14'], output: '最新の試行の記録\n15歳未満です\n', latestMismatch: true
  });
  assert.equal(current[2].comparison.output, '15歳以上です\n');
  const changed = py21DemoChecks(q, progress, ages(15).replace('< 15', '< 18'));
  assert.equal(changed[1].comparison, undefined);
  assert.equal(changed[2].passed, false);
});

test('演算子の空白だけを直したチェックは同じ処理として★と出力をまとめる', () => {
  const q = question('if');
  const compact = ages(14).replace(' = ', '=').replace(' < ', '<');
  const records = [run(q, ages(16), '15歳以上です\n', 1), run(q, compact, '15歳未満です\n', 2),
    run(q, ages(15), '15歳以上です\n', 3)];
  const progress = summarizePy21Demo(records, { includeRuns: true });
  for (const code of [undefined, compact, ages(15)]) {
    const checks = py21DemoChecks(q, progress, code);
    assert.deepEqual(checks.map(item => item.passed), [true, true, true]);
    assert.equal(checks[1].comparison.output, '15歳未満です\n');
  }
  assert.equal(records[1].code, compact);
  for (const code of [compact.replace('14', '14; print(1)'), compact.replace('<', '<='),
    compact.replace('15歳未満です', '15歳 未満です')]) {
    assert.equal(py21DemoChecks(q, progress, code)[1].passed, false, code);
  }
});

test('達成前も実際の出力を表示し、停止・出力上限の試行は混ざらない', () => {
  const q = question('multiple');
  const sample = 'num = 10\nprint(num % 3)\n';
  const records = [
    run(q, sample, '1\n', 1),
    { ...run(q, sample, '３の倍数ではありません。\n', 2), outcome:'stopped' },
    { ...run(q, sample, '３の倍数ではありません。\n', 3), truncated:true }
  ];
  const [, item] = py21DemoChecks(q, summarizePy21Demo(records, { includeRuns:true }), sample);
  assert.equal(item.attempted, true);
  assert.equal(item.passed, false);
  assert.equal(item.comparison.output, '1\n');
});

test('入力は実際の表記を、乱数の見本は実行した式を表示する', () => {
  const q = question('elif');
  const code = 'n = int(input())\nif n == 0:\n    print("ゼロ")\nelif n < 0:\n    print("入力された値は、負の数です。")\n';
  const input = run(q, code, '入力された値は、負の数です。\n', 1, [{ prompt:'', value:'-03' }]);
  const [example] = py21DemoChecks(q, summarizePy21Demo([input], { includeRuns:true }), code);
  assert.equal(example.passed, true);
  assert.deepEqual(example.comparison.values, ['-03']);
  const lottery = question('lottery');
  const sample = 'import random\nn = random.randint(0, 9) # 注記\nif n > 5:\n    print("あたり")\nelse:\n    print("はずれ")\n';
  const record = run(lottery, sample, 'はずれ\n', 2);
  const [random] = py21DemoChecks(lottery, summarizePy21Demo([record], { includeRuns:true }), sample);
  assert.deepEqual(random.comparison, {
    title:'実行した式', values:['n = random.randint(0, 9)'], output:'はずれ\n', latestMismatch:false
  });
});
