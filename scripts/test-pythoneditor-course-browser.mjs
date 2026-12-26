import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';
import { productionTestUnits } from '../tools/pythoneditor/course-units.mjs';
import { productionTestStoragePrefix, productionTestUnit } from '../tools/pythoneditor/production-test.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const site = await createEditorServer({ isolate: false });
const browser = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const tab = id => page.locator('#course-tab-' + id);
const courseTabs = page.locator('#course-tabs').getByRole('tab');
const list = page.locator('#question-nav');
const listToggle = page.locator('#course-list-toggle');
const listClose = list.locator('#course-list-close');
const settingsButton = page.locator('#settings-menu > summary');
const display = page.locator('#python-display-settings');
const scale = display.getByRole('slider', { name: '全体の文字サイズ' });
const wrap = display.getByRole('checkbox', { name: '長い行を折り返す' });
const resetDisplay = display.getByRole('button', { name: '表示設定を初期値に戻す' });
const workState = id => page.locator('#course-question-work [data-work-state="' + id + '"]');
const saveControls = page.locator('#course-save-controls');
const browserSave = saveControls.locator('#course-save-browser-toggle');
const cloudSave = saveControls.locator('#course-save-cloud-toggle');
const browserSavePanel = saveControls.locator('#course-save-browser');
const cloudSavePanel = saveControls.locator('#course-save-cloud');
const consoleBounds = () => page.locator('#code-cell, #output-cell').evaluateAll(cells =>
  cells.map(cell => cell.getBoundingClientRect().toJSON()));
const saveStatus = id => page.locator('#course-save-' + id + '-status');
const stateIcon = id => workState(id).locator('button');
const activeTip = page.locator('.joho-tip.show');
const historyButton = page.getByRole('button', { name: '版の履歴', exact: true });
const stepToolsToggle = page.locator('#course-step-tools-toggle');
const stepTools = page.locator('#course-step-tools');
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
const assertPracticeFrame = async () => {
  const frame = page.locator('#py21-practice-editor > .editor-console');
  await frame.waitFor();
  assert.equal(await frame.evaluate(element => {
    const frameBox = element.getBoundingClientRect();
    const sampleBox = document.querySelector('#py21-lesson-material .lesson-example').getBoundingClientRect();
    const inputBox = element.querySelector(':scope > #code-cell').getBoundingClientRect();
    const outputBox = element.querySelector(':scope > #output-cell').getBoundingClientRect();
    const card = element.closest('#execution');
    const footer = card.querySelector(':scope > .code-tools');
    return getComputedStyle(element).borderTopWidth === '1px' &&
      frameBox.left > card.getBoundingClientRect().left &&
      Math.abs(frameBox.left - sampleBox.left) <= 1 && Math.abs(frameBox.right - sampleBox.right) <= 1 &&
      inputBox.left === outputBox.left && inputBox.right === outputBox.right && inputBox.bottom === outputBox.top &&
      (getComputedStyle(footer).display === 'none' || frameBox.bottom < footer.getBoundingClientRect().top);
  }), true, 'Code and output share an inset frame aligned with the sample, with the footer below it');
};

const assertPracticeToolbar = async () => {
  assert.equal(await saveControls.evaluate(status => {
    const tabs = status.previousElementSibling;
    const buttons = [...tabs.querySelectorAll('[role="tab"]'), ...status.querySelectorAll('.course-save-toggle')];
    const top = tabs.getBoundingClientRect().top;
    return tabs.getAttribute('role') === 'tablist' &&
      buttons.every(button => {
        const box = button.getBoundingClientRect();
        return Math.abs(box.top - top) <= 1 && box.width >= 44 && box.height >= 44;
      }) && status.getBoundingClientRect().right <= status.parentElement.getBoundingClientRect().right;
  }), true);
};

const assertSinglePracticeSave = async () => {
  await saveControls.waitFor();
  assert.equal(await page.locator('#py21-practice-steps').isHidden(), true);
  assert.equal(await page.locator('#lesson-practice-title').isHidden(), true);
  assert.equal(await page.locator('#py21-demo-check').isHidden(), true);
  assert.equal(await page.locator('#execution > .code-tools').isHidden(), true);
  assert.equal(await page.locator('#course-example-check .py21-check-star').textContent(), '☆');
  assert.equal(await saveControls.evaluate(status => {
    const heading = status.parentElement;
    const box = status.getBoundingClientRect();
    const check = document.getElementById('course-example-check').getBoundingClientRect();
    const instruction = document.getElementById('py21-practice-instruction').getBoundingClientRect();
    return heading.id === 'lesson-practice-heading' &&
      Math.abs(box.right - heading.getBoundingClientRect().right) <= 1 &&
      check.right <= instruction.left && instruction.right <= box.left + 1 &&
      Math.abs(box.top - instruction.top) <= 1 &&
      [...status.querySelectorAll('.course-save-toggle')].every(button => button.offsetWidth >= 44 && button.offsetHeight >= 44);
  }), true);
};

try {
  await page.goto(site.url + 'production-test-py21.html?set=demo-py21&question=demo-py21-if&version=demo-py21-v1');
  await current('demo-py21-if');
  const home = page.getByRole('link', { name: 'Python講座トップ', exact: true });
  assert.equal(await home.locator('h1').textContent(), 'Python講座');
  assert.equal(await home.locator('img').count(), 1);
  assert.equal(new URL(await home.getAttribute('href'), page.url()).pathname, '/py00.html');
  const toolbarIds = ['cloud-connect', 'course-progress-open', 'help-button', 'status-menu', 'settings-menu'];
  assert.deepEqual(await page.locator('#topbar').evaluate((bar, ids) => {
    return [...bar.querySelectorAll('[id]')].map(node => node.id).filter(id => ids.includes(id));
  }, toolbarIds), toolbarIds);
  assert.equal(await page.locator('#cloud-connect-label').isHidden(), true);
  assert.equal(await page.locator('#previous').isHidden(), true);
  assert.equal(await page.locator('#next').isHidden(), true);
  assert.equal(await listToggle.isHidden(), true);
  await listClose.press('Enter');
  assert.equal(await list.isHidden(), true);
  assert.equal(await listToggle.evaluate(button => button === document.activeElement), true);
  await listToggle.press('Enter');
  assert.equal(await list.isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'course-list-title');
  assert.equal(await page.locator('#course-reconnect-panel').isHidden(), true);
  assert.equal(await page.locator('#topbar #file-menu').count(), 0);
  assert.equal(await browserSavePanel.locator('#save-browser, #restore-browser').count(), 2);
  assert.equal(await cloudSavePanel.locator('#save-cloud, #open-cloud').count(), 2);
  const infoMenu = page.locator('#status-menu > summary');
  await infoMenu.press('Enter');
  const fileActions = page.locator('#status-menu #course-file-actions');
  await fileActions.waitFor();
  assert.deepEqual(await fileActions.getByRole('button').allTextContents(), ['ファイルに保存…', 'ファイルから開く…', '作業を終了…']);
  await fileActions.locator('#finish-work').press('Enter');
  await page.locator('#finish-dialog').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await infoMenu.evaluate(node => node === document.activeElement), true);
  assert.deepEqual(await courseTabs.allTextContents(), ['解説・例文練習', '演習問題A', '演習問題B', '演習問題C', '確認テスト']);
  await unitButton.press('ArrowDown');
  assert.equal(await unitMenu.isVisible(), true);
  assert.equal(await unitMenu.locator('section').getByRole('link').count(), productionTestUnits.length);
  const unitPageLink = unitMenu.getByRole('link', { name: '単元別ページで開く', exact: true });
  assert.match(await unitPageLink.getAttribute('href'), /lesson-test-py21\.html/);
  assert.deepEqual(await unitMenu.locator('section').evaluateAll(sections => sections.map(section => section.querySelectorAll('a').length)),
    [3, 5, 4, 7, 3]);
  assert.equal(await unitMenu.locator('[aria-current="page"]').evaluate(link => link === document.activeElement), true);
  await page.keyboard.press('End');
  assert.equal(await unitMenu.getByRole('link').last().evaluate(link => link === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await unitMenu.isHidden(), true);
  assert.equal(await unitButton.evaluate(button => button === document.activeElement), true);
  const stageBeforeSwitch = await page.locator('#question-id').textContent();
  await unitButton.press('Enter');
  await unitPageLink.press('Enter');
  assert.equal(page.url(), site.url + 'lesson-test-py21.html');
  assert.equal(await page.locator('#question-id').textContent(), stageBeforeSwitch);
  assert.equal(await page.locator('#topbar').evaluate(node =>
    document.body.firstElementChild === node.parentElement && node.getBoundingClientRect().top === 0), true);
  assert.equal(await home.isVisible(), true);
  assert.equal(await unitButton.evaluate(button => button === document.activeElement), true);
  await unitButton.press('Enter');
  assert.equal(await unitMenu.locator('a[href="lesson-test-py22.html"]').isVisible(), true);
  const editorPageLink = unitMenu.getByRole('link', { name: 'エディタ形式で開く', exact: true });
  await editorPageLink.press('Enter');
  assert.match(page.url(), /production-test-py21\.html/);
  assert.equal(new URL(page.url()).searchParams.get('question'), stageBeforeSwitch);
  assert.equal(await page.locator('#question-id').textContent(), stageBeforeSwitch);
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
  assert.equal(await page.locator('#course-example-navigation').isHidden(), true);
  assert.equal(await stateIcon('activity').getAttribute('aria-label'), '学習状況　未確認');
  assert.equal(await historyButton.isHidden(), true);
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
  assert.equal(await pair.locator('.lesson-model-label, .lesson-output-label').count(), 0);
  assert.equal(await pair.locator('pre.python + .lesson-example-output pre.result').count(), 1);
  const content = await example.evaluate(code => {
    const selection = getSelection(), range = new Range();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    const selected = selection.toString();
    selection.removeAllRanges();
    const pre = code.closest('pre');
    const start = pre.getBoundingClientRect().left + parseFloat(getComputedStyle(pre).paddingInlineStart);
    const markers = [...code.querySelectorAll('.lesson-line-number[aria-hidden="true"]')];
    return {
      text: code.textContent, selected,
      numbers: markers.map(marker => getComputedStyle(marker, '::before').content),
      gutterAligned: markers.every(marker => Math.abs(marker.getBoundingClientRect().left - start) < 1)
    };
  });
  assert.equal(content.selected, content.text);
  assert.deepEqual(content.numbers, content.text.split('\n').map((_, index) => '"' + (index + 1) + '"'));
  assert.equal(content.gutterAligned, true);
  assert.equal(await pair.locator('.lesson-example-output :is(.lesson-numbered, .lesson-line-number)').count(), 0);
  assert.equal(await pair.evaluate(element => {
    const source = element.querySelector('pre.python');
    const result = element.querySelector('.lesson-example-output pre');
    const code = source.getBoundingClientRect();
    const output = result.parentElement.getBoundingClientRect();
    const textStart = pre => pre.getBoundingClientRect().left + parseFloat(getComputedStyle(pre).paddingInlineStart);
    return code.left === output.left && code.width === output.width && code.bottom === output.top &&
      Math.abs(textStart(source) - textStart(result)) < 1 &&
      getComputedStyle(source).backgroundImage === getComputedStyle(result).backgroundImage;
  }), true);
  await assertPracticeFrame();
  assert.equal(await page.locator('#workspace > #py21-practice-warning').isHidden(), true);
  assert.equal(await page.locator('#execution .code-tools > #py21-practice-next').isVisible(), true);
  assert.equal(await page.locator('#execution > .code-tools').evaluate(bar =>
    getComputedStyle(bar).borderBlockStartWidth), '0px');
  assert.equal(await page.locator('#lesson-practice-title').isHidden(), true);
  assert.equal(await page.locator('#course-example-check').isHidden(), true);
  assert.equal(await page.getByRole('link', { name: '見本に戻る', exact: true }).count(), 0);
  assert.equal(await page.locator('#py21-demo-check').isHidden(), true);
  assert.equal(await page.locator('#py21-practice-comparison').isHidden(), true);
  assert.equal(await page.locator('#course-step-position').count(), 0);
  assert.equal(await stepToolsToggle.isHidden(), true);
  assert.equal(await stepTools.evaluate(tools => {
    const heading = tools.closest('.cell-heading');
    const title = heading?.querySelector('h2').getBoundingClientRect();
    const icons = tools.getBoundingClientRect();
    return title && title.right <= icons.left &&
      Math.abs((title.top + title.bottom) - (icons.top + icons.bottom)) <= 2 &&
      heading.getBoundingClientRect().right - icons.right <= 1;
  }), true);
  assert.equal(await page.locator('#py21-practice-instruction .py21-check-star').count(), 0);
  const checks = page.locator('#py21-practice-steps button[data-check]');
  assert.deepEqual(await checks.allTextContents(), ['①☆', '②☆', '③☆']);
  assert.equal(await checks.first().getAttribute('aria-selected'), 'true');
  assert.equal(await page.getByRole('tab', { name: 'まとめ', exact: true }).isVisible(), true);
  assert.equal(await checks.nth(1).isDisabled(), true);
  assert.equal(await page.locator('#py21-practice-next').isDisabled(), true);
  assert.equal(await page.locator('#execution + #course-example-navigation > #py21-demo-next').isVisible(), true);
  assert.equal(await page.locator('#py21-demo-next.primary').count(), 0);
  assert.match(await page.locator('#py21-practice-instruction').textContent(), /^①.*age = 16/s);
  assert.doesNotMatch(await page.locator('#py21-practice-instruction').textContent(), /age = 14|age = 15/);
  assert.equal(await page.locator('#lesson-practice').isVisible(), true);
  assert.equal(await stateIcon('activity').getAttribute('aria-label'), '学習状況　未入力');
  assert.equal(await workState('browser').count(), 0);
  assert.equal(await workState('cloud').count(), 0);
  assert.equal(await saveStatus('browser').textContent(), '未保存');
  assert.equal(await saveStatus('cloud').textContent(), '接続が必要');
  await assertPracticeToolbar();
  assert.equal(await page.locator('#save-status').isHidden(), true);
  assert.equal(await workState('submission').isHidden(), true);
  await stateIcon('activity').scrollIntoViewIfNeeded();
  await stateIcon('activity').hover();
  assert.equal(await activeTip.textContent(), '学習状況　未入力');
  await stateIcon('activity').focus();
  // WebKitの既定ではOption+Tabでボタンを含めて移動する。
  await page.keyboard.press(process.env.PYTHONEDITOR_ENGINE === 'webkit' ? 'Alt+Tab' : 'Tab');
  assert.equal(await historyButton.evaluate(node => node === document.activeElement), true);
  assert.match(await activeTip.textContent(), /版の履歴を開く.*最初の版/);
  await page.keyboard.press('Enter');
  const historyDialog = page.locator('#course-history-dialog');
  assert.equal(await historyDialog.isVisible(), true);
  assert.match(await historyDialog.locator('[aria-current="true"]').textContent(), /最初の版.*表示中/);
  await page.keyboard.press('Escape');
  assert.equal(await historyDialog.isHidden(), true);
  assert.equal(await historyButton.evaluate(node => node === document.activeElement), true);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const codeLink = page.getByRole('link', { name: 'コード入力へ' });
  await codeLink.focus();
  assert.equal(await activeTip.textContent(), 'コード入力欄へ移動');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.CodeMirror').evaluate(editor => editor.CodeMirror.hasFocus()), true);
  assert.equal(await page.locator('#code-keyboard-hint').isVisible(), true);
  assert.equal(await page.locator('.CodeMirror textarea').getAttribute('aria-describedby'), 'code-keyboard-hint');
  assert.equal(await example.evaluate(sample => {
    const model = sample.parentElement.getBoundingClientRect();
    const run = document.querySelector('#run').getBoundingClientRect();
    return model.top >= document.querySelector('#editor-header').getBoundingClientRect().bottom &&
      run.bottom <= innerHeight + 1;
  }), true);
  const placeholder = page.locator('#output-placeholder');
  assert.equal(await placeholder.isVisible(), true);
  assert.equal(await placeholder.textContent(), '出力');
  assert.deepEqual(await placeholder.evaluate(node => {
    const output = document.getElementById('output');
    const bounds = element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const rect = range.getBoundingClientRect();
      return [Math.round(rect.left), Math.round(rect.top)];
    };
    const before = bounds(node);
    output.textContent = 'True';
    const after = bounds(output);
    const hidden = getComputedStyle(node).display === 'none';
    output.textContent = '';
    return { same: before.every((position, i) => position === after[i]), hidden };
  }), { same: true, hidden: true });
  await page.locator('#run').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('#run').evaluate(button => {
    const { left, top, width, height } = button.getBoundingClientRect();
    const disk = getComputedStyle(button, '::before');
    return button.closest('.output-gutter') && width >= 44 && height >= 44 &&
      parseFloat(disk.width) < width && disk.borderRadius === '50%' &&
      document.elementFromPoint(left + 2, top + 2) === button;
  }), true);
  const draft = 'age = 14 # 下書き\n';
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await stateIcon('activity').focus();
  assert.equal(await activeTip.textContent(), '学習状況　未入力');
  await page.evaluate(value => document.querySelector('.CodeMirror').CodeMirror.setValue(value), draft);
  assert.equal(await activeTip.textContent(), '学習状況　編集中');
  assert.equal(await saveStatus('browser').textContent(), '保存済み');
  assert.equal(await stateIcon('activity').getAttribute('aria-label'), '学習状況　編集中');
  assert.match(await browserSave.locator('[data-work-mark]').getAttribute('href'), /#success$/);
  await browserSave.focus();
  assert.equal(await activeTip.textContent(), 'ブラウザの保存・読み込み。保存済み');
  await cloudSave.focus();
  assert.equal(await activeTip.textContent(), 'クラウドの保存・読み込み。接続が必要');
  await page.locator('#code-cell .cm-comment').waitFor({ state: 'attached' });
  const editor = page.locator('#code-cell .CodeMirror');
  const editorFocused = () => editor.evaluate(node => node.CodeMirror.hasFocus());
  await editor.evaluate(node => {
    node.CodeMirror.setCursor(1, 0);
    node.CodeMirror.focus();
  });
  await page.keyboard.press('Tab');
  assert.equal(await code(), draft + '    ');
  assert.equal(await editorFocused(), true);
  for (const key of ['Tab', 'Shift+Tab']) {
    await editor.evaluate(node => node.CodeMirror.focus());
    await page.keyboard.press('Escape');
    await page.keyboard.press(key);
    assert.equal(await editorFocused(), false, 'Escape then ' + key + ' moves focus');
    assert.equal(await code(), draft + '    ');
  }
  await editor.evaluate(node => node.CodeMirror.focus());
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Tab');
  assert.equal(await code(), draft + '        ');
  assert.equal(await editorFocused(), true);
  const nestedDraft = 'if True:\n    if True:\n        print(1)';
  await editor.evaluate((node, value) => {
    node.CodeMirror.setValue(value);
    node.CodeMirror.setCursor(2, Infinity);
  }, nestedDraft);
  await page.keyboard.press('Enter');
  assert.equal(await code(), nestedDraft + '\n        ');
  await page.keyboard.press('Backspace');
  assert.equal(await code(), nestedDraft + '\n    ');
  await editor.evaluate(node => node.CodeMirror.undo());
  assert.equal(await code(), nestedDraft + '\n        ');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  assert.equal(await code(), nestedDraft + '\n');
  await page.keyboard.press('Backspace');
  assert.equal(await code(), nestedDraft);
  await page.keyboard.press('Backspace');
  assert.equal(await code(), nestedDraft.slice(0, -1));
  await editor.evaluate((node, value) => node.CodeMirror.setValue(value), draft);
  await browserSave.scrollIntoViewIfNeeded();
  await browserSave.focus();
  const beforeSave = await consoleBounds();
  await page.keyboard.press('Enter');
  await browserSavePanel.waitFor();
  assert.equal(await cloudSavePanel.isHidden(), true);
  assert.equal(await cloudSave.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(await consoleBounds(), beforeSave, 'The browser menu leaves the code and output in place');
  assert.match(await browserSavePanel.locator('.course-save-context').textContent(), /確認1.*最初の版/);
  await cloudSave.click();
  assert.equal(await browserSavePanel.isHidden(), true);
  assert.equal(await browserSave.getAttribute('aria-expanded'), 'false');
  assert.equal(await cloudSave.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await consoleBounds(), beforeSave, 'The cloud menu leaves the code and output in place');
  assert.match(await cloudSavePanel.locator('.course-save-context').textContent(), /確認1.*最初の版/);
  assert.equal(await cloudSavePanel.locator('#save-cloud').isDisabled(), true);
  assert.equal(await cloudSavePanel.locator('#open-cloud').isDisabled(), true);
  assert.equal(await cloudSavePanel.locator('#course-save-connect').isEnabled(), true);
  const tabThroughControls = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? 'Alt+Tab' : 'Tab';
  await page.keyboard.press(tabThroughControls);
  assert.equal(await cloudSavePanel.locator('#course-save-connect').evaluate(node => node === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await cloudSavePanel.isHidden(), true);
  assert.equal(await cloudSave.evaluate(node => node === document.activeElement), true);
  await browserSave.press('Space');
  await page.keyboard.press(tabThroughControls);
  assert.equal(await browserSavePanel.locator('#save-browser').evaluate(node => node === document.activeElement), true);
  await page.keyboard.press('Enter');
  assert.equal(await browserSavePanel.isHidden(), true);
  assert.equal(await browserSave.evaluate(node => node === document.activeElement), true);
  await browserSave.press('Enter');
  await browserSavePanel.locator('#restore-browser').press('Enter');
  await page.locator('#restore-dialog').waitFor();
  assert.equal(await page.locator('#restore-options button').filter({ hasText: '明示保存' }).count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await browserSave.evaluate(node => node === document.activeElement), true);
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
  await list.locator('[data-question="demo-py21-if"]').click();
  await current('demo-py21-if');
  assert.equal(await warning.isHidden(), true);
  console.log('PASS connected examples, guided practice, and warning above the next step');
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
  assert.deepEqual(await courseTabs.allTextContents(),
    ['解説・例文練習', '演習問題A', '演習問題B', '演習問題C', '確認テストA', '確認テストB']);
  const loopExample = page.locator('#py21-lesson-material .lesson-example > pre.python code').first();
  assert.match(await loopExample.textContent(), /^    print\(i, end=" "\)  # ※1$/m);
  assert.equal(await loopExample.locator('.cm-comment').textContent(), '# ※1');
  assert.equal(await page.locator('#py21-lesson-material pre.result code').first().locator('.cm-comment').count(), 0);
  assert.equal((await page.locator('#py21-lesson-material .lesson-example > pre + .lesson-example-output pre').first().textContent()).trim(), '1 2 3 4 5');
  assert.match(await page.locator('#lesson-practice').textContent(), /見本を入力して実行/);
  await assertPracticeFrame();
  await assertSinglePracticeSave();
  assert.equal(await saveStatus('browser').textContent(), '未保存');
  assert.equal(await saveStatus('cloud').textContent(), '接続が必要');
  const practice = page.locator('#course-practice');
  const extra = page.locator('#question-list [data-practice="py22-1"]');
  assert.equal(await page.locator('#practice-more').count(), 0);
  assert.equal(await page.locator('#topbar #formal-submit').count(), 0);
  assert.equal(await page.locator('#course-exercise-submit > #formal-submit').count(), 1);
  assert.equal(await page.locator('#workspace #course-exercise-check ~ #course-exercise-submit').count(), 1);
  assert.equal(await page.locator('#py21-quiz-form #py21-quiz-questions + div > #py21-quiz-submit').count(), 1);
  assert.equal(await page.locator('#course-exercise-submit').isHidden(), true);
  assert.match(await extra.textContent(), /while の最初の判定を追う/);
  await page.locator('#py21-demo-next').click();
  assert.equal(await practice.locator('h2').textContent(), 'while の最初の判定を追う');
  assert.equal(await extra.getAttribute('aria-current'), 'true');
  assert.equal(await page.locator('#formal-submit').isHidden(), true);
  assert.equal(await page.locator('#problem-cell').isHidden(), true);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  const readingCode = practice.locator('pre.python code');
  const readingProgress = practice.getByRole('status').filter({ hasText: /^確認済み / });
  assert.equal(await readingCode.textContent(), 'i = 10\nwhile i <= 5:\n    print(i)\n    i = i + 1\nprint("終了", i)');
  assert.deepEqual(await readingCode.locator('.cm-keyword').allTextContents(), ['while']);
  assert.equal(await practice.locator('.course-sandbox, .CodeMirror, textarea, [contenteditable]').count(), 0);
  assert.equal(await practice.getByRole('button', { name: /実行/ }).count(), 0);
  assert.equal(await page.locator('#run').isHidden(), true);
  const firstOutput = practice.getByRole('group', { name: /i = 10/ });
  const secondOutput = practice.getByRole('group', { name: /i = 4 / });
  const firstCheck = firstOutput.getByRole('button', { name: '問1の解答を確認' });
  const secondCheck = secondOutput.getByRole('button', { name: '問2の解答を確認' });
  const firstFeedback = firstOutput.getByRole('status');
  const secondFeedback = secondOutput.getByRole('status');
  assert.deepEqual(await firstOutput.locator('.practice-output-choice').allTextContents(), ['10\n終了 10', '終了 10', '何も表示されない']);
  assert.deepEqual(await secondOutput.locator('.practice-output-choice').allTextContents(), ['4\n5\n終了 6', '4\n5\n6\n終了 6', '4\n5\n終了 5']);
  assert.equal(await readingProgress.textContent(), '確認済み 0 / 2');
  await firstCheck.click();
  assert.match(await firstFeedback.textContent(), /選択肢を一つ選んで/);
  await firstOutput.getByRole('radio').nth(0).check();
  assert.equal(await firstFeedback.textContent(), '');
  await firstCheck.click();
  assert.match(await firstFeedback.textContent(), /不正解.*選び直し/);
  assert.equal(await readingProgress.textContent(), '確認済み 0 / 2');
  await firstOutput.getByRole('radio').nth(1).check();
  assert.equal(await firstFeedback.textContent(), '');
  assert.equal(await readingProgress.textContent(), '確認済み 0 / 2');
  await firstCheck.click();
  assert.match(await firstFeedback.textContent(), /確認済み.*0回/);
  assert.equal(await firstOutput.getByRole('radio').nth(0).isDisabled(), true);
  assert.equal(await firstCheck.isDisabled(), true);
  assert.equal(await readingProgress.textContent(), '確認済み 1 / 2');
  assert.equal(await extra.locator('.question-item-state').textContent(), '例題・未確認');
  await list.locator('[data-question="demo-py22-loop-condition-1"]').click();
  await current('demo-py22-loop-condition-1');
  await extra.click();
  assert.equal(await firstOutput.getByRole('radio').nth(1).isChecked(), true);
  assert.equal(await readingProgress.textContent(), '確認済み 1 / 2');
  await secondOutput.getByRole('radio').nth(0).press('Space');
  assert.equal(await secondFeedback.textContent(), '');
  assert.equal(await readingProgress.textContent(), '確認済み 1 / 2');
  await secondCheck.press('Enter');
  assert.match(await secondFeedback.textContent(), /確認済み.*4と5を1行ずつ/);
  assert.equal(await readingProgress.textContent(), '確認済み 2 / 2');
  const viewport = page.viewportSize();
  await page.setViewportSize({ width:390, height:850 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const optionsBox = await secondOutput.boundingBox();
  assert.ok(optionsBox.x >= 0 && optionsBox.x + optionsBox.width <= 390);
  await page.setViewportSize(viewport);
  assert.equal(await extra.locator('.question-item-state').textContent(), '例題・確認済み');
  await page.reload();
  await practice.waitFor();
  assert.equal(await readingProgress.textContent(), '確認済み 2 / 2');
  assert.equal(await firstCheck.isDisabled(), true);
  assert.equal(await secondOutput.getByRole('radio').first().isChecked(), true);
  assert.equal(await extra.locator('.question-item-state').textContent(), '例題・確認済み');
  console.log('PASS py22 read-only choice practice, explicit answer checking, keyboard, saved progress and narrow layout');
  await page.locator('#question-list [data-question="demo-py22-loop-condition-2"]').click();
  await current('demo-py22-loop-condition-2');
  await chooseUnit('py21');
  await current('demo-py21-if');
  assert.equal(await code(), draft);
  await chooseUnit('py22');
  await current('demo-py22-loop-condition-2');
  console.log('PASS independent unit positions through the existing py21 and py22 links');

  for (const width of [715, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await list.waitFor({ state: 'hidden' });
    assert.equal(await listToggle.getAttribute('aria-label'), 'ステップ一覧を開く');
    assert.equal(await listToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await listToggle.evaluate(button => {
      const box = button.getBoundingClientRect();
      const header = document.querySelector('#editor-header').getBoundingClientRect();
      return box.left === 0 && box.top >= header.bottom && box.width >= 44 && box.height >= 44;
    }), true);
    await listToggle.click();
    assert.equal(await listToggle.isHidden(), true);
    assert.equal(await listClose.getAttribute('aria-label'), 'ステップ一覧を閉じる');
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
    const compactTools = width === 390;
    if (compactTools) {
      await stepToolsToggle.waitFor();
      assert.equal(await stepToolsToggle.getAttribute('aria-expanded'), 'false');
      assert.equal(await stepTools.isHidden(), true);
      assert.equal(await stepToolsToggle.evaluate(toggle => {
        const heading = toggle.closest('.cell-heading');
        const title = heading.querySelector('h2').getBoundingClientRect();
        const button = toggle.getBoundingClientRect();
        return title.right < button.left && Math.abs(button.right - heading.getBoundingClientRect().right) <= 1;
      }), true);
      await stepToolsToggle.press('Enter');
      assert.equal(await stepToolsToggle.getAttribute('aria-expanded'), 'true');
      assert.equal(await stepTools.isVisible(), true);
      assert.equal(await activeTip.count(), 0);
    } else assert.equal(await stepToolsToggle.isHidden(), true);
    assert.equal(await stepTools.locator('.course-heading-icon:visible').evaluateAll(icons =>
      icons.length === 3 && icons.every(icon => {
        const box = icon.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth + 1 && box.width >= 44 && box.height >= 44;
      })), true);
    if (compactTools) {
      await historyButton.press('Enter');
      const historyDialog = page.locator('#course-history-dialog');
      await historyDialog.waitFor();
      await page.keyboard.press('Escape');
      await historyDialog.waitFor({ state: 'hidden' });
      assert.equal(await historyButton.evaluate(button => button === document.activeElement), true);
      assert.equal(await stepTools.isVisible(), true);
      await page.keyboard.press('Escape');
      assert.equal(await stepTools.isHidden(), true);
      await page.waitForFunction(() => document.activeElement.id === 'course-step-tools-toggle');
      await stepToolsToggle.click();
      await page.locator('#question-title').click();
      assert.equal(await stepTools.isHidden(), true);
    }
    assert.equal(await unitButton.evaluate(unit => {
      const layouts = [unit, ...['#cloud-connect', '#course-progress-open', '#help-button',
        '#status-menu > summary', '#settings-menu > summary'].map(selector => document.querySelector(selector))]
        .map(button => button.getBoundingClientRect());
      return layouts.every((button, i) => button.width >= 44 && button.right <= innerWidth &&
        Math.abs(button.height - layouts[0].height) <= 1 && (!i || button.left >= layouts[i - 1].right));
    }), true);
    await unitButton.click();
    assert.equal(await unitMenu.evaluate(menu => {
      const bounds = menu.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth + 1 && bounds.bottom <= innerHeight + 1;
    }), true);
    await page.keyboard.press('Escape');
    assert.equal(await unitMenu.isHidden(), true);
    assert.equal(await courseTabs.evaluateAll(tabs => {
      const top = tabs[0].getBoundingClientRect().top;
      return tabs.every(button => button.getBoundingClientRect().top === top);
    }), true);
  }
  const scrollLeft = page.getByRole('button', { name:'左側のタブを表示' });
  const scrollRight = page.getByRole('button', { name:'右側のタブを表示' });
  assert.equal(await scrollRight.isVisible(), true);
  const offset = () => page.locator('#course-tabs').evaluate(node => node.scrollLeft);
  await scrollRight.click();
  const afterRight = await offset();
  assert.ok(afterRight > 0);
  assert.equal(await scrollLeft.getAttribute('aria-disabled'), 'false');
  await scrollLeft.click();
  assert.ok(await offset() < afterRight);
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
  assert.equal(await listToggle.getAttribute('aria-label'), '大問一覧を開く');
  await page.locator('#course-progress-open').press('Enter');
  await page.locator('#py21-progress-dialog').waitFor();
  assert.match(await page.locator('#py21-progress-title').textContent(), /while文.*進捗/);
  assert.match(await page.locator('.course-progress-list [aria-current="step"]').textContent(), /今ここ.*確認テストB/);
  await page.locator('.course-progress-jumps').getByRole('button', { name:'確認テスト' }).click();
  assert.equal(await page.locator('#py21-progress-rows h3').last().evaluate(node => node === document.activeElement), true);
  const quizResults = page.locator('#py21-progress-rows .course-progress-list').last();
  assert.equal(await quizResults.getByRole('button').count(), 2);
  await quizResults.getByRole('button', { name: /確認テストA.*要接続/ }).click();
  assert.equal(await tab('quiz-py22a').getAttribute('aria-selected'), 'true');
  await page.waitForFunction(() => document.activeElement.id === 'course-notice-title');
  assert.equal(await page.locator('#course-connect').isVisible(), true);
  await page.goto(site.url + 'production-test-py11.html?tab=exercises&set=py11a&version=py11a-20261222-v1');
  const newEdition = page.getByRole('link', { name:'新版を開く', exact:true });
  await newEdition.waitFor();
  assert.equal(await page.getByText('旧版を表示中', { exact:true }).isVisible(), true);
  await newEdition.click();
  await tab('exercises-py11c').waitFor();
  assert.equal(await tab('exercises-py11a').getAttribute('aria-selected'), 'true');
  assert.equal(await newEdition.count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  console.log('PASS responsive sidebar, overflow, progress list, quiz destination and signed-out archive navigation');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(site.url + 'production-test-py21.html?set=demo-py21&question=demo-py21-or&version=demo-py21-v1');
  await current('demo-py21-or');
  const source = 'age = 15\nprint(age <= 17 or age >= 65)\n';
  await page.evaluate(async ({ prefix, source }) => {
    const { ConfirmationStore } = await import('./confirmation-store.mjs?v=20261220-work-history-fixes');
    const { DraftStore } = await import('./storage.mjs?v=20261220-work-history-fixes');
    const ref = { questionId: 'demo-py21-or', version: 'demo-py21-v1' };
    const drafts = new DraftStore(undefined, { keyPrefix: prefix });
    drafts.write({ ...ref, code: source, updatedAt: new Date().toISOString() });
    drafts.last({ index: 0, reached: 0 }, 'checks.' + ref.version + '/' + ref.questionId);
    await new ConfirmationStore(undefined, { keyPrefix: prefix + 'demo-py21.' }).record({
      source: ref, code: source, inputs: [], stdout: 'True\n', stderr: '', outcome: 'success', truncated: false
    }, { workId: 'first' });
  }, { prefix: productionTestStoragePrefix(productionTestUnit('py21')), source });
  await page.reload();
  await current('demo-py21-or');
  const choices = page.locator('#py21-practice-steps button[data-check]');
  await choices.first().locator('[data-complete="true"]').waitFor();
  await page.locator('#py21-practice-next').press('Enter');
  assert.equal(await code(), source);
  assert.equal(await choices.nth(1).getAttribute('aria-selected'), 'true');
  const secondDraft = source.replace('age = 15', 'age = 40');
  await page.evaluate(second => document.querySelector('.CodeMirror').CodeMirror.setValue(second), secondDraft);
  await choices.first().click();
  assert.equal(await code(), source);
  await choices.nth(1).click();
  assert.equal(await code(), secondDraft);
  await page.reload();
  await choices.nth(1).and(page.locator('[aria-selected="true"]')).waitFor();
  assert.equal(await code(), secondDraft);
  assert.equal(await choices.first().locator('[data-complete="true"]').count(), 1);
  const summary = page.getByRole('tab', { name: 'まとめ', exact: true });
  await choices.nth(1).press('End');
  assert.equal(await summary.evaluate(tab => tab === document.activeElement), true);
  assert.equal(await choices.nth(1).getAttribute('aria-selected'), 'true');
  await summary.press('Enter');
  assert.equal(await summary.getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#py21-practice-editor').isHidden(), true);
  assert.equal(await browserSave.isVisible(), true);
  await cloudSave.press('Space');
  assert.equal(await cloudSavePanel.isVisible(), true);
  await page.keyboard.press('Escape');
  assert.deepEqual((await page.locator('#py21-practice-results pre').allTextContents()).map(x => x.trimEnd()), ['age = 15', 'True']);
  await choices.nth(1).click();
  assert.equal(await code(), secondDraft);
  assert.equal(await page.locator('#py21-practice-comparison').isHidden(), true);
  assert.equal(await browserSave.isVisible(), true);
  assert.equal(await saveStatus('browser').textContent(), '保存済み');

  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto(site.url + 'production-test-py21.html?set=demo-py21&question=demo-py21-nested&version=demo-py21-v1');
  await current('demo-py21-nested');
  await settingsButton.click();
  await display.getByRole('button', { name: '特大：120%' }).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#py21-practice-steps [data-check]').count(), 4);
  await assertPracticeToolbar();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  console.log('PASS guided practice restores edits and opens the summary in a separate keyboard-accessible tab');

  const chooseLessonStep = async id => {
    await listToggle.click();
    const step = list.locator('[data-question="' + id + '"]');
    if (!await step.isVisible()) await step.locator('xpath=ancestor::details[1]').locator('summary').click();
    await step.click();
    await current(id);
  };
  await chooseLessonStep('demo-py21-less');
  await assertSinglePracticeSave();
  await browserSave.press('Enter');
  assert.equal(await browserSavePanel.isVisible(), true);
  await browserSavePanel.locator('#save-browser').focus();
  await page.keyboard.press('Escape');
  assert.equal(await browserSavePanel.isHidden(), true);
  assert.equal(await browserSave.evaluate(node => node === document.activeElement), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);

  await page.setViewportSize({ width: 390, height: 560 });
  await browserSave.evaluate(node => window.scrollBy(0, node.getBoundingClientRect().bottom - innerHeight + 52));
  const header = await page.locator('#editor-header').boundingBox();
  for (const [toggle, panel] of [[browserSave, browserSavePanel], [cloudSave, cloudSavePanel]]) {
    await toggle.click();
    const anchor = await toggle.boundingBox(), popup = await panel.boundingBox();
    assert.ok(popup.x >= 0 && popup.x + popup.width <= 390 && popup.y >= header.y + header.height);
    assert.ok(popup.y + popup.height < anchor.y, 'The save menu opens above an anchor near the viewport bottom');
    await page.mouse.click(4, anchor.y + anchor.height / 2);
    assert.equal(await panel.isHidden(), true);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  }

  await chooseLessonStep('demo-py21-nested');
  await assertPracticeToolbar();
  assert.deepEqual(errors, []);
  console.log('PASS browser and cloud menus open independently, fit at narrow widths, and return focus');

  // 1つだけを開いて解く。表示だけで確認済みにならず、末尾の半角空白も判別する。
  const go21 = async id => {
    await page.goto(site.url + 'lesson-test-py21.html?tab=lesson&question=' + id);
    if (id.startsWith('practice-')) await practice.waitFor();
    else await page.locator('#py21-lesson-material > *').first().waitFor({ state:'attached' });
  };
  await go21('demo-py21-syntax');
  const body21 = page.locator('#py21-lesson-material');
  assert.doesNotMatch(await body21.innerText(), /Colab/);
  assert.match(await body21.innerText(), /Tabで半角スペース4個分/);
  await go21('demo-py21-operators');
  assert.ok((await body21.locator('p .lesson-inline-code').allTextContents()).includes('=='));
  assert.ok(await body21.locator('p .lesson-inline-code').first().evaluate(e =>
    Number(getComputedStyle(e).fontWeight) >= 600 && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'));
  await go21('practice-py21-4');
  const bounds21 = practice.locator('.practice-output-question').first();
  assert.equal(await bounds21.locator('.practice-output-grid').count(), 3);
  assert.deepEqual(await bounds21.locator('.practice-output-grid').first().locator('.muted').allTextContents(),
    ['age = 12', 'age = 13', 'age = 19', 'age = 20']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await bounds21.getByRole('radio', {name:'age = 12 のとき False、age = 13 のとき True、age = 19 のとき True、age = 20 のとき False'}).check();
  assert.equal(await bounds21.getByRole('status').textContent(), '');
  await bounds21.getByRole('button').click();
  await page.reload();
  await bounds21.locator('[data-tone=success]').waitFor();
  assert.equal(await bounds21.getByRole('radio').nth(1).isChecked(), true);
  await go21('practice-py21-1');
  const wordTabs = practice.locator('.practice-check-tabs button');
  const wordEditor = practice.locator('.CodeMirror');
  const readWord = () => wordEditor.evaluate(e => e.CodeMirror.getValue());
  const wordInitial = await readWord();
  assert.match(wordInitial, /^word = "blue"/);
  assert.doesNotMatch(wordInitial, /input\(/);
  assert.equal(await wordTabs.count(), 7);
  assert.equal(await wordTabs.nth(1).isDisabled(), true);
  assert.equal(await wordTabs.nth(5).isDisabled(), true);
  const wordNext = practice.locator('.practice-check-panel > button');
  const runWord = async () => {
    await practice.locator('.practice-run').click();
    await practice.locator('.practice-run[data-state="run"]').waitFor({timeout:45000});
  };
  const wordCode = (value, inverted) => wordInitial.replace('blue', value).replace('==', inverted ? '!=' : '==');
  const values = ['blue','Blue','blue ','','blue','Blue'];
  for (const [i,value] of values.entries()) {
    assert.equal(await wordTabs.nth(i).getAttribute('aria-selected'), 'true');
    if (i) assert.equal(await readWord(), wordCode(values[i-1], i > 4));
    if (i === 1) {
      await runWord();
      assert.equal(await wordNext.isDisabled(), true);
      assert.equal(await wordTabs.nth(i).getAttribute('data-complete'), 'false');
    }
    await wordEditor.evaluate((e,code)=>e.CodeMirror.setValue(code), wordCode(value, i >= 4));
    await runWord();
    assert.equal(await wordTabs.nth(i).getAttribute('data-complete'), 'true');
    if (i === 2) {
      assert.equal(await practice.locator('.practice-instruction code').textContent(), 'word = "blue "');
      await wordTabs.nth(i).press('ArrowLeft');
      await page.keyboard.press('Enter');
      assert.equal(await readWord(), wordCode('Blue', false));
      assert.match(await practice.locator('.sandbox-output').innerText(), /\[Blue\]/);
      await wordTabs.nth(i).click();
      assert.equal(await readWord(), wordCode('blue ', false));
    }
    await wordNext.click();
  }
  assert.equal(await practice.locator('.practice-check-panel table tr').count(), 7);
  assert.equal(await practice.locator('.practice-check-panel tr').nth(3).locator('td').last().textContent(), '[blue ]\nいいえ');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  assert.deepEqual(errors, []);
  console.log('PASS py21 inline code, age labels and saved answer, six ordered checks with independent code and output');
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
