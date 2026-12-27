import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { courseFormulaTeX } from '../course-math.mjs';

test('4-5の最大回数、平均移動回数、4-6の処理量を区別する', () => {
  assert.equal(courseFormulaTeX('1 + 2 + … + (n − 1) = n(n − 1) ÷ 2'),
    '1 + 2 + \\cdots  + (n - 1)=\\frac{n(n - 1)}{2}');
  assert.equal(courseFormulaTeX('(1 + 2 + … + (n − 1)) ÷ 2 = n(n − 1) ÷ 4'),
    '\\frac{1 + 2 + \\cdots  + (n - 1)}{2}=\\frac{n(n - 1)}{4}');
  assert.equal(courseFormulaTeX('n log₂ n').replaceAll(' ', ''), 'n\\log_2n');
  assert.equal(courseFormulaTeX('n²'), 'n^2');
});

test('他単元の数式は分数・根号・符号を保ち、Pythonや外部命令を通さない', () => {
  assert.equal(courseFormulaTeX('π/4'), '\\frac{\\pi}{4}');
  assert.equal(courseFormulaTeX('r × (1 − N/K)').replaceAll(' ', ''), 'r\\times(1-\\frac{N}{K})');
  assert.equal(courseFormulaTeX('y = √(a + b)'), 'y=\\sqrt{a + b}');
  assert.equal(courseFormulaTeX('（2＋4）÷2 ＝ 3'), '\\frac{2+4}{2}=3');
  for (const value of ['x ** 2', '<img src="x">', '\\require{html}', '\\href{url}{x}', 'x'.repeat(121)]) {
    assert.equal(courseFormulaTeX(value), '');
  }
});

test('講座の数式と同梱したMathJax 3の版・ハッシュを照合できる', async () => {
  const lesson = await readFile(new URL('../course-lesson-revisions.mjs', import.meta.url), 'utf8');
  for (const [, source] of lesson.matchAll(/formula\('([^']+)'\)/g)) assert.ok(courseFormulaTeX(source), source);
  const vendor = new URL('../vendor/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', vendor), 'utf8'));
  for (const name of ['mathjax-tex-svg.js', 'MathJax-LICENSE']) {
    const bytes = await readFile(new URL(name, vendor));
    assert.match(manifest[name].url, /mathjax-full@3\.2\.2/);
    assert.equal(bytes.length, manifest[name].bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest[name].sha256);
  }
});
