import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const site = await createEditorServer({ isolate: false });
const browser = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const tab = id => page.locator('#course-tab-' + id);
const list = page.locator('#question-nav');
const current = id => page.waitForFunction(id => document.querySelector('#question-id').textContent === id &&
  document.body.dataset.courseView === 'question', id);
const chooseUnit = async id => {
  await page.locator('#course-unit').selectOption(id);
  await page.waitForURL(url => url.pathname.endsWith('production-test-' + id + '.html'));
};
const code = () => page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue());

try {
  await page.goto(site.url + 'production-test-py21.html?set=demo-py21&question=demo-py21-if&version=demo-py21-v1');
  await current('demo-py21-if');
  assert.equal(await page.locator('#topbar h1').textContent(), 'Python講座');
  assert.deepEqual(await page.getByRole('tab').allTextContents(), ['解説・例文練習', '演習問題', '確認テスト']);
  assert.equal(await page.locator('#course-unit option').count(), 2);
  assert.equal(await page.locator('.course-step-group').count(), 4);
  assert.equal(await page.locator('.course-step-group[open]').count(), 1);
  const firstGroup = page.locator('.course-step-group').first();
  const groupHeading = firstGroup.locator('summary');
  const groupScore = firstGroup.locator('.course-step-score');
  assert.equal(await groupScore.isHidden(), true);
  await groupHeading.click();
  assert.equal(await groupScore.isVisible(), true);
  assert.equal(await groupScore.textContent(), '★0/6');
  await groupHeading.click();
  const card = firstGroup.locator('[data-question="demo-py21-errors"]');
  assert.equal(await card.getAttribute('title'), 'コロンやインデントのエラー');
  assert.equal(await card.locator('.question-item-title').evaluate(title => {
    const style = getComputedStyle(title);
    return style.whiteSpace === 'nowrap' && title.getBoundingClientRect().height <= parseFloat(style.lineHeight) + 1;
  }), true);
  await firstGroup.locator('[data-question="demo-py21-flow"]').click();
  await page.locator('#py21-mark-read').click();
  await current('demo-py21-syntax');
  await groupHeading.click();
  assert.equal(await groupScore.textContent(), '★1/6');
  await groupHeading.click();
  await firstGroup.locator('[data-question="demo-py21-if"]').click();
  await current('demo-py21-if');
  const example = page.locator('#py21-lesson-material pre.python code');
  await example.waitFor();
  assert.match(await example.textContent(), /^    print\("15歳未満です"\)$/m);
  assert.equal(await page.locator('#py21-lesson-material pre.result .cm-comment').count(), 0);
  const draft = 'age = 14 # 下書き\n';
  await page.evaluate(value => document.querySelector('.CodeMirror').CodeMirror.setValue(value), draft);
  await page.locator('#code-cell .cm-comment').waitFor({ state: 'attached' });
  for (const theme of ['light', 'dark']) {
    await page.evaluate(theme => {
      const input = document.querySelector('#theme');
      input.value = theme;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, theme);
    const [exampleColor, editorColor, textColor] = await page.evaluate(() =>
      ['#py21-lesson-material .cm-comment', '#code-cell .cm-comment', '#py21-lesson-material pre.python code']
        .map(selector => getComputedStyle(document.querySelector(selector)).color));
    assert.equal(exampleColor, editorColor);
    assert.notEqual(exampleColor, textColor);
  }
  console.log('PASS collapsed group scores, single-line titles and matching example/editor comment colors');
  await tab('lesson').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await tab('exercises').evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('Enter');
  assert.equal(await tab('exercises').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#problem-cell').isHidden(), true);
  assert.match(await page.locator('#course-notice-text').textContent(), /学校アカウント/);
  assert.match(page.url(), /tab=exercises/);
  await tab('quiz').click();
  assert.equal(await page.locator('#course-list-title').textContent(), '確認テスト');
  assert.equal(await page.locator('#py21-quiz-questions').textContent(), '');
  await page.reload();
  await page.locator('#course-notice-title').filter({ hasText: '確認テスト' }).waitFor();
  await tab('lesson').click();
  await current('demo-py21-if');
  assert.equal(await code(), draft);
  console.log('PASS py21 tabs, keyboard selection, login prompt, reload and draft');

  await chooseUnit('py22');
  await current('demo-py22-loop-counter');
  const loopExample = page.locator('#prompt pre code').first();
  assert.match(await loopExample.textContent(), /^    print\(i, end=" "\)  # ※1$/m);
  assert.equal(await loopExample.locator('.cm-comment').textContent(), '# ※1');
  assert.equal(await page.locator('#prompt pre code').last().locator('.cm-comment').count(), 0);
  await page.locator('#question-list [data-question="demo-py22-loop-condition-2"]').click();
  await current('demo-py22-loop-condition-2');
  await chooseUnit('py21');
  await current('demo-py21-if');
  assert.equal(await code(), draft);
  await chooseUnit('py22');
  await current('demo-py22-loop-condition-2');
  console.log('PASS independent unit positions through the existing py21 and py22 links');

  const listToggle = page.locator('#course-list-toggle');
  for (const width of [715, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await list.waitFor({ state: 'hidden' });
    await listToggle.click();
    assert.equal(await listToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await list.isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await listToggle.evaluate(button => button === document.activeElement), true);
    assert.equal(await list.isHidden(), true);
    await page.evaluate(() => {
      const input = document.querySelector('#text-size');
      input.value = 'largest';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
  }
  await page.locator('#course-progress-open').click();
  assert.match(await page.locator('#py21-progress-title').textContent(), /while文.*進捗/);
  await page.locator('#py21-progress-rows').getByRole('button', { name: /確認テスト/ }).click();
  assert.equal(await tab('quiz').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#course-connect').isVisible(), true);
  assert.deepEqual(errors, []);
  console.log('PASS responsive sidebar, overflow, progress list and quiz destination');
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
