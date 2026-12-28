import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { courseErrors, findCourseErrors, guideForError, guideHint } from '../course-error-guide.mjs';

test('従来のエラー処理の全見出しを一度ずつ掲載し、表示例を引ける', async () => {
  const source = await readFile(new URL('../../../py91.html', import.meta.url), 'utf8');
  const names = [...source.matchAll(/id="headline_([a-zA-Z]+Error)"/g)].map(([, name]) => name);
  assert.equal(names.length, 11);
  assert.deepEqual(courseErrors.map(e => e.name).sort(), names.sort());
  for (const entry of courseErrors) {
    for (const example of entry.examples) {
      assert.equal(guideForError(entry.name, example.message).preferred, example);
      assert.deepEqual(findCourseErrors(entry.name + ': ' + example.message), [entry]);
    }
  }
});

test('エラー名、英語、日本語、例にない変数名から検索できる', () => {
  const names = q => findCourseErrors(q).map(entry => entry.name);
  assert.deepEqual(names('  nameERROR  '), ['NameError']);
  assert.deepEqual(names("NameError: name 'total' is not defined"), ['NameError']);
  assert.deepEqual(names('U+3000'), ['SyntaxError']);
  assert.deepEqual(names('添字'), ['IndexError']);
  assert.deepEqual(names('not callable'), ['TypeError']);
  assert.deepEqual(names('TabError'), ['IndentationError']);
  assert.deepEqual(names('UnboundLocalError'), ['NameError']);
  assert.deepEqual(names('<script>'), []);
  assert.equal(names(' ').length, 11);
});

test('詳細に応じて例を選ぶ。区切りの引用符など既存の具体的なヒントは維持する', () => {
  const colon = guideForError('SyntaxError', "expected ':' (<コード>, line 5)");
  const quote = guideForError('SyntaxError', 'invalid character', [{ column: 3 }]);
  const space = guideForError('SyntaxError', 'invalid non-printable character U+3000 (<コード>, line 3)');
  const file = guideForError('FileNotFoundError', "[Errno 2] No such file or directory: 'x.csv'");
  const unknown = guideForError('OtherError', 'unknown');
  const old = { summary: '以前のヒント' };
  assert.match(colon.preferred.label, /コロン/);
  assert.match(quote.preferred.label, /引用符/);
  assert.match(guideHint(space, old).summary, /全角スペース/);
  assert.match(guideHint(file, old).summary, /ファイル/);
  assert.match(file.preferred.message, /No such file/);
  assert.equal(unknown, null);
  for (const entry of [colon, quote, unknown]) assert.equal(guideHint(entry, old), old);
});
