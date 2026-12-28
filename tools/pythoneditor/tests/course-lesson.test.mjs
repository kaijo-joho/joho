import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesCourseExample, matchesCourseExampleRun, missingCommentHint } from '../course-lesson.mjs';
import { lessonTips, lessonTipOffsets } from '../course-lesson-tips.mjs';
import { outputExcerpt } from '../course-lesson-display.mjs';
import { operatorSpacingTip } from '../example-spacing.mjs';
import { studyGuidance } from '../course-study-guidance.mjs';
import { keyboardSymbolLabel, keyboardTipText, studyKeyboardSymbol } from '../course-keyboard.mjs';

const modelCode = 'print({"幼児": 0}["大学生"])';
const expectedException = { name: 'KeyError', message: "'大学生'" };
const step = { modelCode, expectedException };
const success = { outcome: 'success' };
const raised = { outcome: 'error', diagnostics: expectedException };

test('コメントの練習だけ、指定された位置に説明が必要。説明の文面は問わない', () => {
  const inline = { modelCode: '123 + 456  # 足し算', requiredComment: 'inline' };
  const before = { modelCode: '# 引き算\n789 - 123', requiredComment: 'before' };
  for (const [step, code, position] of [[inline, '123+456', '同じ行'], [before, '789 - 123', '前の行']]) {
    for (const empty of [code, code + ' #  ', '### \n' + code, code + '\n# あとから説明']) {
      assert.equal(matchesCourseExampleRun(step, empty, success), false);
      assert.ok(missingCommentHint(step, empty).includes(position));
    }
    assert.ok(matchesCourseExampleRun(step, step.modelCode, success));
    assert.ok(matchesCourseExampleRun({ modelCode: step.modelCode }, code, success));
  }
  assert.ok(matchesCourseExampleRun(inline, '123+456#2つの数をたす', success));
  assert.ok(matchesCourseExampleRun(before, '\n# 自分で計算してから実行\n\n789-123', success));
  assert.equal(matchesCourseExampleRun(inline, '# たす\n123+456', success), false);
  assert.equal(matchesCourseExampleRun(before, '789-123 # ひく', success), false);
  assert.equal(matchesCourseExampleRun(inline, '123-456 # たす', success), false);
  assert.equal(matchesCourseExampleRun({ ...inline, modelCode: 'print("# たす")' }, 'print("# たす")', success), false);
  assert.equal(missingCommentHint(inline, '123+456 # 足す'), '');
});

test('演算子の左右どちらの半角空白を省いても合格し、見本で空ける箇所だけ助言する', () => {
  for (const op of ['=', '+=', '-=', '*=', '/=', '//=', '%=', '**=', '+', '-', '*', '/', '//', '%', '**',
    '==', '!=', '<', '<=', '>', '>=', '<<', '>>', '&', '|', '^']) {
    const modelCode = 'a = 5\nb = 2\na ' + op + ' b';
    for (const actual of [op, op + ' ', ' ' + op, ' ' + op + ' ']) {
      const code = '# メモ\n\na = 5\nb = 2\na' + actual + 'b # ここを比較';
      assert.ok(matchesCourseExampleRun({ modelCode }, code, success), code);
      const tip = operatorSpacingTip(code, modelCode);
      if (actual === ' ' + op + ' ') assert.equal(tip, '');
      else assert.ok(tip.includes('5行目の「' + op + '」の前後に半角スペース'), tip);
    }
  }
  const source = 'x = -1\nprint("a+b", x, end="") #a*b';
  assert.equal(operatorSpacingTip(source, source), '');
  assert.equal(operatorSpacingTip('x = -1\nprint("a+b", x, end="")', source), '');
  assert.ok(matchesCourseExample({ modelCode: source }, source.replace(' = -', '=-')));
  assert.ok(matchesCourseExample({ modelCode: 'x = 1', legacyModelCode: 'x = 2' }, 'x=2'));
  assert.ok(matchesCourseExample({ modelCode: 'x = 1', previousModelCode: 'x = 3' }, 'x=3'));
});

test('演算子の変更・分割、字下げ、文字列の空白、確認条件の違いは見逃さない', () => {
  for (const [modelCode, code] of [
    ['123 + 456', '123-456'], ['123 + 456', '579'], ['1 + 2', '1\t+\t2'],
    ['x ** 2', 'x * * 2'], ['x // 2', 'x / / 2'], ['x >= 2', 'x > = 2'],
    ['if x > 0:\n    x += 1', 'if x>0:\n  x+=1'],
    ['x = (1\n    + 2)', 'x=(1\n  +2)'], ['x = 1', 'x=1; print(x)'],
    ['print("a + b")', 'print("a+b")'], ["print('# a = b')", "print('# a=b')"],
    ['print("a\\" + b")', 'print("a\\"+b")'], ['s = """a\nb + c"""', 's="""a\nb+c"""'],
    ['s = "x" + " y"', 's="x"+"y"'], ['print(1, 2)', 'print(1,2)']
  ]) assert.equal(matchesCourseExample({ modelCode }, code), false, code);
  const addition = { modelCode: '123 + 456', expectedStdout: '579' };
  for (const run of [{ ...success, programStdout: '578' }, { ...success, truncated: true, programStdout: '579' },
    { outcome: 'stopped' }, raised]) assert.equal(matchesCourseExampleRun(addition, '123+456', run), false);
});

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

test('出力例は8行までそのまま。9行以上でもタブや空白を保ち、末尾の改行だけは行数に含めない', () => {
  assert.equal(outputExcerpt(''), null);
  const eight = '1\t2\r\n  3  \r\n4\r\n5\r\n6\r\n7\r\n8\r\n9\r\n';
  assert.equal(outputExcerpt(eight), null);
  const first = '1\t2\n  3  ';
  assert.deepEqual(outputExcerpt(eight + '  10\t'), { first, last: '  10\t', omitted: 6 });
  assert.deepEqual(outputExcerpt(eight + '\r\n'), { first, last: '', omitted: 6 });
  const twenty = Array.from({ length: 20 }, (_, i) => i + 1).join('\n');
  assert.deepEqual(outputExcerpt(twenty), { first: '1\n2', last: '20', omitted: 17 });
});

test('見本の補足は各対象行の最初だけ。別の行や改訂で消えた語句を補わない', () => {
  const hint = lessonTips['demo-py12-step-11db69c8'];
  assert.deepEqual(lessonTipOffsets('a\\nb\\nc\n\\n', hint), [1]);
  assert.deepEqual(lessonTipOffsets('first\n\\n', hint), []);
  const both = { lines: [1, 3], phrase: '%' };
  assert.deepEqual(lessonTipOffsets('%\n%\n% %', both), [0, 4]);
  assert.deepEqual(lessonTipOffsets('x\n%\n%', both), [4]);
});

test('5-3の割合を丸める補足は天気の見本の該当行だけに付く', () => {
  const tip = lessonTips['demo-py53-step-bbcc25b6'];
  const line = '    ratio = round(weather_counts[i] / (days + 1) * 100, 1)';
  const code = [line, ...Array(55).fill(''), line].join('\n');
  assert.deepEqual(lessonTipOffsets(code, tip), [code.lastIndexOf('round')]);
  assert.match(tip.text, /百分率.*第1位/);
});

test('見本44か所と本文1か所の補足を保持し、記号はJIS案内があるものに限定する', () => {
  assert.equal(Object.values(lessonTips).flat().flatMap(tip => tip.lines ?? []).length, 44);
  assert.deepEqual(Object.values(lessonTips).flat().filter(tip => tip.prose).map(tip => tip.phrase), ['フラグを立てる']);
  for (const { phrase, keys } of Object.values(lessonTips).flat()) {
    assert.ok(phrase && !phrase.includes('\n'));
    for (const key of keys) assert.notEqual(keyboardSymbolLabel(key), key);
  }
});
