import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';
import { productionTestUnits } from '../tools/pythoneditor/course-units.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const site = await createEditorServer({ isolate: false });
const browser = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const tab = id => page.locator('#course-tab-' + id);
const list = page.locator('#question-nav');
const settingsButton = page.locator('#settings-menu > summary');
const display = page.locator('#python-display-settings');
const scale = display.getByRole('slider', { name: '全体の文字サイズ' });
const wrap = display.getByRole('checkbox', { name: '長い行を折り返す' });
const resetDisplay = display.getByRole('button', { name: '表示設定を初期値に戻す' });
const current = id => page.waitForFunction(id => document.querySelector('#question-id').textContent === id &&
  document.body.dataset.courseView === 'question', id);
const unitButton = page.locator('#course-unit');
const unitMenu = page.locator('#course-unit-menu');
const chooseUnit = async id => {
  await unitButton.click();
  await unitMenu.locator('a[href="production-test-' + id + '.html"]').click();
  await page.waitForURL(url => url.pathname.endsWith('production-test-' + id + '.html'));
};
const code = () => page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue());

try {
  await page.goto(site.url + 'production-test-py21.html?set=demo-py21&question=demo-py21-if&version=demo-py21-v1');
  await current('demo-py21-if');
  assert.equal(await page.locator('#topbar h1').textContent(), 'Python講座');
  assert.deepEqual(await page.getByRole('tab').allTextContents(), ['解説・例文練習', '演習問題A', '演習問題B', '演習問題C', '確認テスト']);
  await unitButton.press('ArrowDown');
  assert.equal(await unitMenu.isVisible(), true);
  assert.equal(await unitMenu.getByRole('link').count(), productionTestUnits.length);
  assert.deepEqual(await unitMenu.locator('section').evaluateAll(sections => sections.map(section => section.querySelectorAll('a').length)),
    [3, 5, 4, 6, 3]);
  assert.equal(await unitMenu.locator('[aria-current="page"]').evaluate(link => link === document.activeElement), true);
  await page.keyboard.press('End');
  assert.equal(await unitMenu.getByRole('link').last().evaluate(link => link === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await unitMenu.isHidden(), true);
  assert.equal(await unitButton.evaluate(button => button === document.activeElement), true);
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
  const pair = page.locator('#py21-lesson-material .lesson-example');
  assert.equal(await pair.locator('pre.python + .lesson-example-output pre.result').count(), 1);
  assert.equal(await pair.locator('.lesson-output-label').textContent(), '出力例');
  assert.equal(await pair.evaluate(element => {
    const code = element.querySelector('pre.python').getBoundingClientRect();
    const output = element.querySelector('.lesson-example-output').getBoundingClientRect();
    return code.left === output.left && code.width === output.width && code.bottom === output.top;
  }), true);
  assert.equal(await page.locator('#workspace > #py21-practice-warning').isHidden(), true);
  assert.equal(await page.locator('#execution > #output-cell + #py21-demo-check').isVisible(), true);
  assert.equal(await page.locator('#py21-demo-check-count').textContent(), '獲得済みの★ 0 / 3');
  assert.match(await page.locator('#course-step-position').textContent(), /ステップ 3\/4.*if文の基本/);
  assert.equal(await page.locator('#py21-practice-instruction .course-practice-state[data-complete="false"]').count(), 3);
  assert.equal(await page.locator('#course-practice-remaining').textContent(), 'あと3つ確認できます。');
  assert.equal(await page.locator('#py21-demo-next.primary').count(), 0);
  assert.equal(await page.locator('#lesson-check-guide').isVisible(), true);
  assert.equal(await page.locator('#py21-demo-cases li').count(), 3);
  assert.equal(await page.locator('#py21-demo-cases').evaluate(list => getComputedStyle(list).listStyleType),
    await page.locator('#py21-practice-instruction ol').evaluate(list => getComputedStyle(list).listStyleType));
  assert.equal(await page.locator('#lesson-practice').isVisible(), true);
  const workState = id => page.locator('#course-question-work [data-work-state="' + id + '"]');
  assert.equal(await workState('browser').textContent(), '未保存');
  assert.equal(await workState('cloud').textContent(), '接続が必要');
  assert.equal(await workState('submission').isHidden(), true);
  await page.locator('#course-code-link').press('Enter');
  assert.equal(await page.locator('.CodeMirror').evaluate(editor => editor.CodeMirror.hasFocus()), true);
  assert.equal(await page.locator('#output-heading').textContent(), '出力');
  await page.locator('#run').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('#run').evaluate(button => {
    const { left, top, width, height } = button.getBoundingClientRect();
    const disk = getComputedStyle(button, '::before');
    return button.closest('.output-gutter') && width >= 44 && height >= 44 &&
      parseFloat(disk.width) < width && disk.borderRadius === '50%' &&
      document.elementFromPoint(left + 2, top + 2) === button;
  }), true);
  const draft = 'age = 14 # 下書き\n';
  await page.evaluate(value => document.querySelector('.CodeMirror').CodeMirror.setValue(value), draft);
  assert.equal(await workState('browser').textContent(), '保存済み');
  assert.equal(await workState('cloud').textContent(), '接続が必要');
  await page.locator('#code-cell .cm-comment').waitFor({ state: 'attached' });
  await settingsButton.click();
  assert.equal(await display.getByRole('heading', { name: '表示設定' }).isVisible(), true);
  assert.equal(await scale.inputValue(), '100');
  assert.equal(await wrap.isChecked(), false);
  for (const [theme, name] of [['light', 'ライト'], ['dark', 'ダーク']]) {
    const choice = display.getByRole('button', { name, exact: true });
    await choice.click();
    assert.equal(await choice.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('html').getAttribute('data-resolved-theme'), theme);
    const [exampleColor, editorColor, textColor] = await page.evaluate(() =>
      ['#py21-lesson-material .cm-comment', '#code-cell .cm-comment', '#py21-lesson-material pre.python code']
        .map(selector => getComputedStyle(document.querySelector(selector)).color));
    assert.equal(exampleColor, editorColor);
    assert.notEqual(exampleColor, textColor);
  }
  const editorLines = page.locator('#code-cell .CodeMirror');
  const beforeSpacing = await editorLines.evaluate(node => parseFloat(getComputedStyle(node).lineHeight));
  const beforeWrap = await editorLines.evaluate(node => node.CodeMirror.getOption('lineWrapping'));
  const exampleText = await example.textContent();
  assert.equal(await example.evaluate(node => getComputedStyle(node).whiteSpace), 'pre');
  await wrap.check();
  assert.equal(await example.evaluate(node => getComputedStyle(node).whiteSpace), 'pre-wrap');
  assert.equal(await example.textContent(), exampleText);
  assert.equal(await pair.locator('pre.result code').evaluate(node => getComputedStyle(node).whiteSpace), 'pre');
  assert.equal(await editorLines.evaluate(node => node.CodeMirror.getOption('lineWrapping')), beforeWrap);
  await display.getByRole('button', { name: 'ゆったり', exact: true }).click();
  assert.ok(await editorLines.evaluate(node => parseFloat(getComputedStyle(node).lineHeight)) > beforeSpacing);
  await scale.press('ArrowRight');
  assert.equal(await scale.getAttribute('aria-valuetext'), '101%');
  await page.keyboard.press('Escape');
  assert.equal(await display.isHidden(), true);
  assert.equal(await settingsButton.evaluate(button => button === document.activeElement), true);
  await page.locator('#py21-demo-next').click();
  await current('demo-py21-errors');
  const warning = page.locator('#workspace > #py21-practice-warning');
  assert.equal(await warning.isVisible(), true);
  assert.equal(await warning.getAttribute('data-tone'), 'warning');
  assert.match(await warning.textContent(), /注意.*クリア/);
  assert.equal(await warning.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    return bounds.bottom < document.querySelector('#problem-cell').getBoundingClientRect().top &&
      bounds.top >= document.querySelector('#editor-header').getBoundingClientRect().bottom;
  }), true);
  assert.equal(await page.locator('#py21-lesson-material .lesson-example[data-tone="error"]').count(), 2);
  await page.locator('#previous').click();
  await current('demo-py21-if');
  assert.equal(await warning.isHidden(), true);
  console.log('PASS connected examples, practice results below output, and warning above the next step');
  await tab('lesson').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await tab('exercises-py21a').evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('Enter');
  assert.equal(await tab('exercises-py21a').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#problem-cell').isHidden(), true);
  assert.match(await page.locator('#course-notice-text').textContent(), /学校アカウント/);
  assert.equal(await page.locator('#course-notice-text').getAttribute('data-tone'), 'info');
  assert.equal(new URL(page.url()).searchParams.get('set'), 'py21a');
  await tab('quiz').click();
  assert.equal(await page.locator('#course-list-title').textContent(), '確認テスト');
  assert.equal(await page.locator('#py21-quiz-questions').textContent(), '');
  await page.reload();
  await page.locator('#course-notice-title').filter({ hasText: '確認テスト' }).waitFor();
  await tab('lesson').click();
  await current('demo-py21-if');
  assert.equal(await code(), draft);
  await settingsButton.click();
  assert.equal(await scale.inputValue(), '101');
  assert.equal(await wrap.isChecked(), true);
  assert.equal(await display.getByRole('button', { name: 'ゆったり', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('html').getAttribute('data-resolved-theme'), 'dark');
  await resetDisplay.click();
  assert.equal(await scale.inputValue(), '100');
  assert.equal(await wrap.isChecked(), false);
  assert.equal(await display.getByRole('button', { name: '自動', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('html').getAttribute('data-line-spacing'), 'standard');
  assert.equal(await code(), draft);
  await page.keyboard.press('Escape');
  console.log('PASS display presets, fine scale, wrapping, spacing, reload, and reset with draft intact');
  console.log('PASS py21 tabs, keyboard selection, login prompt, reload and draft');

  await chooseUnit('py22');
  await page.locator('.course-step-group[open] [data-question="demo-py22-loop-counter"]').click();
  await current('demo-py22-loop-counter');
  assert.deepEqual(await page.getByRole('tab').allTextContents(),
    ['解説・例文練習', '演習問題A', '演習問題B', '演習問題C', '確認テストA', '確認テストB']);
  const loopExample = page.locator('#py21-lesson-material .lesson-example > pre.python code').first();
  assert.match(await loopExample.textContent(), /^    print\(i, end=" "\)  # ※1$/m);
  assert.equal(await loopExample.locator('.cm-comment').textContent(), '# ※1');
  assert.equal(await page.locator('#py21-lesson-material pre.result code').first().locator('.cm-comment').count(), 0);
  assert.equal((await page.locator('#py21-lesson-material .lesson-example > pre + .lesson-example-output pre').first().textContent()).trim(), '1 2 3 4 5');
  assert.match(await page.locator('#lesson-practice').textContent(), /見本を入力して実行/);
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
    assert.equal(await listToggle.locator('#course-list-label').textContent(), 'ステップ一覧');
    assert.match(await listToggle.locator('#course-list-context').textContent(), /^\d+\/5　/);
    await listToggle.click();
    assert.equal(await listToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await list.isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await listToggle.evaluate(button => button === document.activeElement), true);
    assert.equal(await list.isHidden(), true);
    await settingsButton.click();
    const largest = display.getByRole('button', { name: '特大：120%' });
    await largest.click();
    assert.equal(await largest.getAttribute('aria-pressed'), 'true');
    assert.equal(await scale.inputValue(), '120');
    assert.equal(await display.evaluate(node => {
      const menu = node.parentElement;
      const bounds = menu.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth + 1 && bounds.bottom <= innerHeight + 1 &&
        menu.scrollWidth <= menu.clientWidth + 1;
    }), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
    assert.equal(await unitButton.evaluate(unit => {
      const layouts = [unit, document.querySelector('#cloud-connect'), document.querySelector('#settings-menu > summary')]
        .map(button => button.getBoundingClientRect());
      return layouts[0].width >= 44 &&
        layouts.every((button, i) => Math.abs(button.height - layouts[0].height) <= 1 &&
          (!i || button.left >= layouts[i - 1].right));
    }), true);
    await unitButton.click();
    assert.equal(await unitMenu.evaluate(menu => {
      const bounds = menu.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth + 1 && bounds.bottom <= innerHeight + 1;
    }), true);
    await page.keyboard.press('Escape');
    assert.equal(await unitMenu.isHidden(), true);
    assert.equal(await page.getByRole('tab').evaluateAll(tabs => {
      const top = tabs[0].getBoundingClientRect().top;
      return tabs.every(button => button.getBoundingClientRect().top === top);
    }), true);
  }
  const scrollTabs = page.locator('#course-scroll-tabs');
  assert.equal(await scrollTabs.isVisible(), true);
  await scrollTabs.getByText('›').click();
  assert.ok(await page.locator('#course-tabs').evaluate(node => node.scrollLeft) > 0);
  await tab('lesson').focus();
  await page.keyboard.press('End');
  assert.equal(await tab('quiz-py22b').evaluate(button => {
    const row = button.parentElement.getBoundingClientRect();
    const tab = button.getBoundingClientRect();
    return button === document.activeElement && tab.left >= row.left - 1 && tab.right <= row.right + 1;
  }), true);
  await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).searchParams.get('quiz'), 'py22b');
  assert.equal(await tab('quiz-py22b').getAttribute('aria-selected'), 'true');
  await page.locator('#course-progress-open').click();
  assert.match(await page.locator('#py21-progress-title').textContent(), /while文.*進捗/);
  await page.locator('.course-progress-jumps').getByRole('button', { name:'確認テスト' }).click();
  assert.equal(await page.locator('#py21-progress-rows h3').last().evaluate(node => node === document.activeElement), true);
  const quizResults = page.locator('#py21-progress-rows .course-progress-list').last();
  assert.equal(await quizResults.getByRole('button').count(), 2);
  await quizResults.getByRole('button', { name: /確認テストA.*要接続/ }).click();
  assert.equal(await tab('quiz-py22a').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#course-connect').isVisible(), true);
  assert.deepEqual(errors, []);
  console.log('PASS responsive sidebar, overflow, progress list and quiz destination');
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
