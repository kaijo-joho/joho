import assert from 'node:assert/strict';
import test from 'node:test';
import { courseExampleSources, py33Matrix } from '../course-example-sources.mjs';
import { reviseCourseLesson } from '../course-lesson-revisions.mjs';
import { matchesCourseExampleRun } from '../course-lesson.mjs';
import { ProductionCourse } from '../production-course.mjs';
import { productionTestUnit } from '../production-test.mjs';

test('py33の9見本は行を4スペースでそろえ、旧検証版の字下げでも★を保つ', t => {
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ append() {} }) };
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document; });
  const cases = [
    ['1e2a8f9b', 3, 2], ['e30e81df', 3, 2], ['464958f4', 3, 2], ['783a00a3', 3, 2], ['7078c6a7', 3, 2],
    ['2181de84', 2, 0], ['4c08e9dc', 6, 4], ['7436b7d4', 6, 4], ['debe27ec', 6, 4]
  ];
  const steps = cases.map(([id, spaces, end]) => {
    const questionId = 'demo-py33-step-' + id;
    const current = courseExampleSources.get(questionId);
    assert.ok(current.startsWith(py33Matrix + '\n'));
    assert.match(current, /^data = \[\n(?:    \[[\d, ]+\],?\n){3}\]\n/);
    const previous = current.replace(/^    \[/gm, ' '.repeat(spaces) + '[').replace(/^\]$/m, ' '.repeat(end) + ']');
    const code = { textContent: previous.replace(/^( +)(?=for |print)/gm, s => s.slice(s.length / 2)) };
    return { question: { questionId }, sample: { querySelector: () => code }, blocks: [],
      modelCode: code.textContent, previous, current };
  });
  reviseCourseLesson('py33', steps);
  for (const step of steps) {
    const matches = code => matchesCourseExampleRun(step, code, { outcome: 'success' });
    assert.equal(step.sample.querySelector('code').textContent, step.current);
    assert.ok(matches(step.current));
    assert.ok(matches(step.previous));
    assert.ok(matches(step.legacyModelCode));
    assert.equal(matches(step.current.replace('11, 12', '12, 11')), false);
    if (step.current.includes('for ')) assert.equal(matches(step.current.replace(/^    print/m, '     print')), false);
    if (step.current.includes('end=')) assert.equal(matches(step.current.replace('end="', 'end=" ')), false);
  }
});

test('py33の演習A・Bに直接移動し、同名の確認テストや演習Cと区別する', () => {
  const unit = productionTestUnit('py33');
  assert.deepEqual(unit.exercises, ['py33a', 'py33b', 'py33c']);
  assert.deepEqual(unit.quizzes, ['py33a', 'py33b']);
  const course = { unit, host: { position() {} }, open(tab, target) { this.result = { tab, target }; } };
  for (const set of unit.exercises) {
    ProductionCourse.prototype.start.call(course, { set }, 'exercises');
    assert.equal(course.result.tab, 'exercises');
    assert.equal(course.result.target.set, set);
  }
  ProductionCourse.prototype.start.call(course, {}, 'quiz', 'py33b');
  assert.equal(course.result.target.quiz, 'py33b');
});
