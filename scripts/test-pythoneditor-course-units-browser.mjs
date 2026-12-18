import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';
import { productionTestUnits } from '../tools/pythoneditor/course-units.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const browser = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? await webkit.launch() :
  await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const site = await createEditorServer({ isolate: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  for (const unit of productionTestUnits) {
    await page.goto(site.url + 'production-test-' + unit.id + '.html');
    await page.locator('body[data-course-view="question"]').waitFor({ timeout: 8000 });
    await page.locator('#py21-lesson-material > *').first().waitFor({ state: 'attached' });
    const counts = await page.locator('#question-list').evaluate(node => [
      node.querySelectorAll('details').length,
      node.querySelectorAll('button').length,
      [...node.querySelectorAll('button .question-item-state')].filter(x => x.textContent.includes('例文練習')).length
    ]);
    assert.equal(await page.locator('#course-unit').inputValue(), unit.id);
    assert.equal(await page.locator('#course-unit option').count(), productionTestUnits.length);
    assert.ok(counts[0] > 0 && counts[1] > 0);
    assert.equal(await page.getByRole('tab').count(), 1 + unit.exercises.length + unit.quizzes.length);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (unit.id === 'py22' || unit.id === 'py21') {
      const practice = unit.id === 'py22' ? 'loop-counter' : 'if';
      await page.goto(site.url + 'production-test-' + unit.id + '.html?tab=lesson&question=demo-' + unit.id + '-' + practice + '&version=demo-' + unit.id + '-v1');
      await page.locator('#py21-demo-check').waitFor();
      assert.equal(await page.locator('#question-id').textContent(), 'demo-' + unit.id + '-' + practice);
      await page.locator('#py21-lesson-material pre.python + .lesson-example-output').first().waitFor({ state: 'attached' });
    }
    console.log(unit.id, counts.join('/'));
  }
  await page.goto(site.url + 'production-test-py12.html');
  await page.locator('#question-list button').first().waitFor({ state:'attached' });
  const examples = await page.evaluate(async () => {
    const { loadCourseLesson } = await import('/tools/pythoneditor/course-lesson.mjs');
    const { productionTestUnits } = await import('/tools/pythoneditor/course-units.mjs');
    const lesson = await loadCourseLesson(productionTestUnits.find(unit => unit.id === 'py12'));
    return lesson.set.questions.filter(q => q.setupCode).map(q => q.questionId);
  });
  const expected = [
    'apple banana cherry durian', 'apple banana cherry durian.', 'applebananacherrydurian',
    'apple banana cherry durian', 'apple, banana, cherry, durian,', 'apple\nbanana',
    'apple, banana, cherry, durian', 'applebananacherrydurian', 'apple\tbanana\ncherry\tdurian',
    'apple\nbanana\ncherry\ndurian'
  ];
  assert.equal(examples.length, expected.length);
  for (const [index, id] of examples.entries()) {
    const step = page.locator('[data-question="' + id + '"]');
    const group = step.locator('xpath=ancestor::details');
    if (!(await group.evaluate(element => element.open))) await group.locator('summary').click();
    await step.click();
    const example = page.locator('#py21-lesson-material .lesson-example > pre.python code');
    assert.equal(await example.count(), 1);
    const code = await example.textContent();
    assert.match(await page.locator('#setup-code').textContent(), /d = "durian"$/m);
    await page.locator('.CodeMirror').evaluate((element, code) => element.CodeMirror.setValue(code), code);
    await page.locator('#run').click();
    await page.locator('#py21-demo-check-count').getByText('1 / 1 確認済み').waitFor({ timeout:60000 });
    assert.equal((await page.locator('#output').textContent()).trimEnd(), expected[index], id);
    assert.equal(await page.locator('#error').isHidden(), true, id);
  }
  console.log('PASS py12 Chrome/Pyodide output and star for 10 dependent print examples');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
