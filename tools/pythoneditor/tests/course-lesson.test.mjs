import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesCourseExample, matchesCourseExampleRun } from '../course-lesson.mjs';
import { studyGuidance } from '../course-study-guidance.mjs';
import { keyboardSymbolLabel, keyboardTipText, studyKeyboardSymbol } from '../course-keyboard.mjs';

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

test('常駐案内は表示中の確認の値を引用し、代入と入力を区別する', () => {
  const action = { key: 'py21-check', text: '実行しよう。', target: { id: 'course-code-link' } };
  const assignment = studyGuidance(action, {
    phase: 'check', title: '年齢で処理を分ける', instruction: '`age = 14` に変えて実行しましょう。'
  });
  assert.match(assignment.text, /age = 14.*変えて/);
  assert.equal(assignment.target, action.target);
  const input = studyGuidance(action, {
    phase: 'check', title: '正・負・ゼロの判定', instruction: 'もう一度実行し、`0` を入力しましょう。'
  });
  assert.match(input.text, /実行し.*0.*入力/);
  assert.ok(input.alternatives.some(message => message.includes('コードはそのまま')));
  const replaceLine = studyGuidance(action, {
    phase: 'check', title: 'くじびき', instruction: '2行目を丸ごと `n = 5` に書き換えましょう。'
  });
  assert.match(replaceLine.text, /2行目を丸ごと n = 5/);
});

test('見出しを先に使い、題材が取れない見出しでは教材本文に合わせる', () => {
  const action = { key: 'learning', text: '見本を見よう。' };
  const graph = studyGuidance(action, { phase: 'example', title: '関数のグラフ', material: 'for i in range(5)' });
  assert.match(graph.text, /「関数のグラフ」の見本/);
  assert.match(graph.alternatives[0], /横軸と縦軸/);
  const loop = studyGuidance(action, { phase: 'example', title: 'プログラム', material: 'for i in range(5)' });
  assert.match(loop.alternatives[0], /繰り返し.*回数/);
  const calculation = studyGuidance(action, { phase: 'read', title: '簡単な計算', material: 'print() で式の値を表示できます。' });
  assert.match(calculation.alternatives[0], /演算が行われる順番/);
  const blank = studyGuidance(action, { phase: 'reading', title: '', material: '' });
  assert.equal(blank.text, action.text);
  assert.match(blank.alternatives[0], /上の行から順に/);
  const observation = studyGuidance(action, { phase: 'observe', title: '探索回数', material: 'バイナリサーチ' });
  assert.match(observation.text, /コードと指示を読み、実行結果/);
  assert.match(observation.alternatives[0], /いま調べている範囲/);
});

test('教材の記号から入力案内を選び、名前とキーの組み合わせを既存のJIS配列から得る', () => {
  assert.equal(studyKeyboardSymbol('print(1 < 2)'), '<');
  assert.equal(studyKeyboardSymbol('n = random.randint(0, 9)\nif n > 5:'), '>');
  assert.equal(studyKeyboardSymbol('123 + 456'), '+');
  assert.equal(studyKeyboardSymbol('True'), undefined);
  assert.equal(studyKeyboardSymbol('print("Hello!")'), '"');
  assert.equal(studyKeyboardSymbol('print("A\\nB")'), '\\');
  assert.equal(keyboardSymbolLabel('<'), '< 小なり');
  const layout = new Map([['<', ['key_shift', 'key_comma']], [':', ['key_colon']]]);
  assert.match(keyboardTipText('<', layout), /Shift を押しながら .*「,／ね」/);
  assert.doesNotMatch(keyboardTipText(':', layout), /Shift/);
  assert.match(keyboardTipText('>', null), /入力方法を確認/);
});
