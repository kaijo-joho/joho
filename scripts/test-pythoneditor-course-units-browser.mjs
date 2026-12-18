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
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
