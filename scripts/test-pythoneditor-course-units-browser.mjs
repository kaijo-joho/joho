import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';
import { exampleActivities } from '../tools/pythoneditor/course-activities-data.mjs';
import { lessonTips } from '../tools/pythoneditor/course-lesson-tips.mjs';
import { productionTestUnits } from '../tools/pythoneditor/course-units.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const browser = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? await webkit.launch() :
  await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const site = await createEditorServer({ isolate: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const codeEditor = page.locator('.CodeMirror');
const material = page.locator('#py21-lesson-material');
const earnedStar = page.locator('#course-example-check .py21-check-star[data-complete=true]');
const markedSteps = {
  py12: { counts: [13, 0], id: 'e603fd45', label: '応用' },
  py13: { counts: [6, 4], id: '4d7bc64b', label: '発展' },
  py31: { counts: [1, 1], id: '7ee31666', label: '応用' }
};
async function openPractice(unit, id) {
  await page.goto(site.url + 'production-test-' + unit + '.html?question=' + id);
  await page.locator('#lesson-practice').waitFor();
  assert.equal(await page.locator('#question-id').textContent(), id);
  return material.locator('.lesson-example pre.python > code').first().textContent();
}
function stepButton(id) {
  return page.locator('#question-list button[data-question="' + id + '"]');
}
async function chooseStep(id) {
  const step = stepButton(id);
  const group = step.locator('xpath=ancestor::details');
  if (!(await group.evaluate(element => element.open))) await group.locator('summary').click();
  await step.click();
  assert.equal(await page.locator('#question-id').textContent(), id);
}
async function checkLessonTips(unitId) {
  for (const [id, hints] of Object.entries(lessonTips)) {
    if (!id.startsWith('demo-' + unitId + '-')) continue;
    await chooseStep(id);
    const anchors = material.locator('.lesson-code-tip');
    const marked = await anchors.evaluateAll(nodes => nodes.map(node => {
      const range = document.createRange();
      if (!node.closest('code')) return [null, node.textContent];
      range.setStart(node.closest('code'), 0);
      range.setEndBefore(node);
      return [range.toString().split('\n').length, node.textContent];
    }));
    const expected = [hints].flat().flatMap(hint => (hint.prose ? [null] : hint.lines).map(line => [line, hint]));
    assert.deepEqual(marked, expected.map(([line, hint]) => [line, hint.phrase]), id);
    for (const [index, [, hint]] of expected.entries()) {
      const source = anchors.nth(index);
      await source.press('Enter');
      const callout = page.locator('#senpai-callout-content');
      assert.equal(await callout.locator('#senpai-callout-tip').getAttribute('data-full-text'), hint.text);
      assert.deepEqual(await callout.locator('.lesson-keyboard-keys button').allTextContents(), hint.keys);
      if (hint.phrase === '\\n' || hint.phrase === '#') {
        const zoom = page.locator('#senpai-keyboard-zoom');
        const [hold, press] = hint.phrase === '#' ? ['shift', 'digit3'] : ['option', 'yen'];
        await source.press('Tab');
        const key = callout.locator('.lesson-keyboard-keys button');
        assert.ok(await key.evaluate(node => document.activeElement === node));
        await page.keyboard.press('Enter');
        await zoom.locator('svg [data-key="' + hold + '"][data-highlight="hold"]').waitFor();
        assert.ok(await zoom.locator('svg [data-key="' + press + '"][data-highlight="press"]').isVisible());
        await page.keyboard.press('Escape');
        await zoom.waitFor({ state: 'hidden' });
        assert.ok(await key.evaluate(node => document.activeElement === node));
        assert.ok(await page.locator('#operation-help').isHidden());
      }
      await source.press('Escape');
    }
  }
}
async function runModel(id) {
  await chooseStep(id);
  const code = await material.locator('.lesson-example pre.python > code').first().textContent();
  await codeEditor.evaluate((node, code) => node.CodeMirror.setValue(code), code);
  await page.locator('#run').click();
  await earnedStar.waitFor({ timeout: 60000 });
  return code;
}
try {
  await page.goto(site.url + 'lesson-test.html');
  const index = page.locator('.course-layout-comparison');
  assert.deepEqual(await index.locator('section[aria-labelledby^="course-index-"]').evaluateAll(nodes => nodes.map(node => node.querySelectorAll('li').length)),
    [3, 5, 4, 7, 3]);
  assert.deepEqual(await index.locator('.course-layout-units a').evaluateAll(links =>
    links.map(link => [link.textContent, link.getAttribute('href')])),
  productionTestUnits.map(unit => [unit.title, 'lesson-test-' + unit.id + '.html']));
  await index.getByRole('link', { name: 'エラー早見表', exact: true }).click();
  const reference = index.locator('#course-error-reference');
  const searchErrors = reference.getByRole('searchbox');
  await searchErrors.waitFor();
  assert.equal(await reference.locator('.error-guide-entry').count(), 11);
  await searchErrors.fill('全角スペース');
  assert.match(await reference.locator('.error-guide-entry[open] .error-guide-message').first().textContent(), /U\+3000/);
  await searchErrors.press('Escape');
  assert.equal(await reference.locator('.error-guide-entry').count(), 11);
  for (const unit of productionTestUnits) {
    await page.goto(site.url + 'production-test-' + unit.id + '.html');
    await page.locator('body[data-course-view="question"]').waitFor({ timeout: 8000 });
    await page.locator('#py21-lesson-material > *').first().waitFor({ state: 'attached' });
    const counts = await page.locator('#question-list').evaluate(node => [
      node.querySelectorAll('details').length,
      node.querySelectorAll('button').length,
      [...node.querySelectorAll('button .question-item-state')].filter(x => x.textContent.includes('例文練習')).length
    ]);
    assert.equal(await page.locator('#course-unit-title').textContent(), unit.title);
    assert.equal(await page.locator('#course-unit-menu a[aria-current="page"]').getAttribute('href'), 'production-test-' + unit.id + '.html');
    assert.equal(await page.locator('#course-unit-menu section a').count(), productionTestUnits.length);
    assert.ok(counts[0] > 0 && counts[1] > 0);
    const titles = await page.locator('#question-list .question-item-title').allTextContents();
    assert.ok(titles.every(title => !/^[（(]\s*[0-9０-９]+\s*[）)]/.test(title)), unit.id);
    assert.equal(await page.getByRole('tab').count(), (unit.id === 'py47' ? 1 : 1 + Math.max(1, unit.exercises.length)) + unit.quizzes.length);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await checkLessonTips(unit.id);
    if (unit.id === 'py24') {
      for (const id of ['7d20dec9', '7c65e471']) {
        await chooseStep('demo-py24-step-' + id);
        assert.equal(await page.locator('#question-title .course-step-badge').count(), 0);
        assert.doesNotMatch(await page.locator('#question-title').innerText(), /†|応用/);
      }
    }
    if (unit.id === 'py22' || unit.id === 'py21') {
      const practice = unit.id === 'py22' ? 'loop-counter' : 'if';
      await page.goto(site.url + 'production-test-' + unit.id + '.html?tab=lesson&question=demo-' + unit.id + '-' + practice + '&version=demo-' + unit.id + '-v1');
      await page.locator('#lesson-practice').waitFor();
      assert.equal(await page.locator('#question-id').textContent(), 'demo-' + unit.id + '-' + practice);
      await page.locator('#py21-lesson-material pre.python + .lesson-example-output').first().waitFor({ state: 'attached' });
    }
    if (unit.id === 'py23') {
      await chooseStep('demo-py23-step-74e98efd');
      const toggle = material.locator('.lesson-output-toggle');
      const full = material.locator('.lesson-example-output pre.result');
      assert.equal(await toggle.innerText(), '途中の17行を表示');
      assert.ok(await full.isHidden());
      await toggle.press('Enter');
      const lines = (await full.innerText()).trimEnd().split('\n');
      assert.equal(lines.length, 20);
      await toggle.press('Space');
      assert.deepEqual(await material.locator('.lesson-output-excerpt').allTextContents(),
        [lines.slice(0, 2).join('\n'), lines.at(-1)]);
      await chooseStep('demo-py23-step-9d126764');
      assert.equal(await material.locator('pre.lesson-syntax').count(), 1);
      assert.equal(await material.locator('pre.lesson-syntax .lesson-line-number').count(), 0);
      const link = material.locator('pre.lesson-numbered .lesson-code-tip');
      assert.equal(await link.textContent(), 'end=" "');
      await link.press('Enter');
      const tip = page.locator('#senpai-callout-tip');
      assert.match(await tip.getAttribute('data-full-text'), /改行の代わりに半角スペース/);
      await link.press('Escape');
      assert.doesNotMatch(await tip.getAttribute('data-full-text'), /改行の代わりに半角スペース/);
    }
    if (unit.id === 'py12') {
      assert.equal(titles[0], '変数');
      assert.equal(titles.filter(title => title === '変数の名前の付け方').length, 1);
      assert.ok(!titles.includes('実習の前に'));
      const previous = ['be4cd6c8', 'c27020a6', '0dcdec66', '7430b6a6'];
      for (const suffix of previous) {
        const oldId = 'demo-py12-step-' + suffix;
        assert.equal(await stepButton(oldId).count(), 0);
        await page.goto(site.url + 'lesson-test-py12.html?question=' + oldId);
        const current = suffix === previous[0] ? '44e9820c' : 'b5ffb3a2';
        await page.locator('#question-list button[data-question="demo-py12-step-' + current + '"][aria-current="true"]').waitFor({ state:'attached' });
      }
      assert.equal(await material.locator('table tr').count(), 4);
      const keywords = material.locator('details').filter({hasText:'予約語の一覧'});
      assert.ok(!await keywords.evaluate(el => el.open));
      await keywords.locator('summary').click();
      assert.match(await keywords.innerText(), /for, from, global/);
      assert.match(await material.locator('pre.python code').first().textContent(), /print\(bmi\)/);
    }
    const marked = markedSteps[unit.id];
    if (unit.id === 'py31') {
      assert.deepEqual(counts, [3, 15, 12]);
      assert.ok(titles.includes('リストを作成して表示する'));
      assert.ok(!titles.includes('リストの定義') && !titles.includes('リストとfor文'));
      await chooseStep('demo-py31-step-6240abea');
      const labels = await material.locator('svg text').allTextContents();
      assert.ok(labels.includes('numbers = [24, 83, 64, 37, 19]') && labels.includes('number = 24'));
      assert.deepEqual(labels.slice(-5), ['[0]', '[1]', '[2]', '[3]', '[4]']);
      await openPractice('py31', 'demo-py31-step-a9b16c9d');
      assert.equal(await page.locator('#question-title .course-step-badge').textContent(), '発展');
    }
    if (unit.id === 'py32') {
      assert.deepEqual(counts, [2, 5, 3]);
      assert.equal(titles[0], '関数の定義と呼び出し');
      await chooseStep('demo-py32-step-25c9ff7e');
      assert.equal(await material.locator('pre.python').count(), 1);
      assert.match(await material.innerText(), /仮引数[\s\S]*実引数[\s\S]*None/);
      assert.match(await material.innerText(), /関数の定義とメインの処理.*空行を2行/);
      assert.match(await material.locator('pre.python code').textContent(), /return 戻り値\n\n\n変数 = 関数名/);
    }
    if (unit.id === 'py34') {
      assert.deepEqual(counts, [3, 18, 15]);
      await chooseStep('demo-py34-step-8f26949a');
      assert.deepEqual(await material.locator('h4').allTextContents(), ['辞書の定義', '値の取り出し']);
      assert.equal(await material.locator('pre.python').count(), 2);
      for (const suffix of ['5c1d401a', '29cde252', '16af38ab', 'cb6f65af', '7a5c0a53', 'b8edfd97',
        '39034da1', '0e7aaf49', 'f7db356c', '03996988', 'acc617fa']) {
        await chooseStep('demo-py34-step-' + suffix);
        const sample = await material.locator('.lesson-example pre.python > code').first().textContent();
        const initial = await codeEditor.evaluate(n => [n.CodeMirror.getValue(), n.CodeMirror.getCursor().line]);
        const starter = initial[0].split('#### 続きのプログラムを書きなさい ####\n\n#### ここまで ####');
        assert.equal(starter.length,2);
        assert.equal(starter[1],'');
        assert.match(starter[0], /^(?:#[^\n]*\n)*prices = \{[^\n]+\}\n$/);
        assert.ok(sample.startsWith(starter[0]) && sample.trimEnd() !== starter[0].trimEnd());
        assert.equal(initial[1], starter[0].split('\n').length);
      }
    }
    const badges = page.locator('#question-list .course-step-badge');
    assert.deepEqual(await badges.evaluateAll(nodes => [
      nodes.filter(node => node.textContent === '応用').length,
      nodes.filter(node => node.textContent === '発展').length
    ]), marked?.counts ?? [0, unit.id === 'py47' ? 30 : unit.id === 'py46' ? 1 : 0], unit.id);
    if (marked) {
      const id = 'demo-' + unit.id + '-step-' + marked.id;
      await openPractice(unit.id, id);
      assert.equal(await page.locator('#question-title .course-step-badge').textContent(), marked.label);
      assert.doesNotMatch(await page.locator('#question-title-text').textContent(), /[†‡]/);
      assert.doesNotMatch(await material.textContent(), /[†‡]/);
      const row = page.locator('#question-list button[data-question="' + id + '"]');
      assert.equal(await row.locator('.course-step-badge').textContent(), marked.label);
      await page.locator('#course-progress-open').click();
      const current = page.locator('.course-progress-list button[aria-current="step"] .course-step-badge');
      assert.equal(await current.textContent(), marked.label);
      await page.keyboard.press('Escape');
    }
    if (unit.id === 'py53') {
      const id = 'demo-py53-step-bbcc25b6';
      await openPractice(unit.id, id);
      assert.equal(await page.locator('#question-title-text').textContent(), '天気のシミュレーション');
      const section = page.locator('.course-step-group').filter({ has: page.locator('[data-question="' + id + '"]') });
      assert.equal(await section.locator('.course-step-group-title').textContent(), '(2) 天気のシミュレーション');
    }
    const unitPage = 'lesson-test-' + unit.id + '.html';
    assert.equal(new URL(await page.locator('#course-view-unit').getAttribute('href')).pathname.split('/').at(-1), unitPage);
    await page.goto(site.url + unitPage);
    await page.locator('body[data-course-unit-page][data-course-view="question"]').waitFor({ timeout: 8000 });
    await material.locator(':scope > *').first().waitFor({ state: 'attached' });
    assert.equal(page.url(), site.url + unitPage);
    assert.equal(await page.locator('#course-unit-title').textContent(), unit.title);
    assert.equal(await page.locator('#course-unit-menu a[aria-current="page"]').getAttribute('href'), unitPage);
    assert.deepEqual(await page.locator('#course-unit-menu section a').evaluateAll(nodes => nodes.map(link => link.getAttribute('href'))),
      productionTestUnits.map(item => 'lesson-test-' + item.id + '.html'));
    assert.equal(await page.locator('#topbar').evaluate(bar => document.body.firstElementChild === bar.parentElement), true);
    const order = await page.locator('#question-list button[data-question]').evaluateAll(nodes => nodes.map(b => b.dataset.question));
    const examples = exampleActivities[unit.id] ?? [];
    assert.deepEqual(order.filter(id => id.startsWith('practice-')).sort(), examples.map(x => 'practice-' + x.id).sort());
    for (const activity of examples) {
      const id = 'practice-' + activity.id, index = order.indexOf(id);
      assert.equal(order[index - 1], activity.afterId, id);
      const row = stepButton(id), group = row.locator('xpath=ancestor::details');
      if (!(await group.evaluate(element => element.open))) await group.locator('summary').click();
      await row.click();
      await page.locator('body[data-course-view="practice"]').waitFor();
      if (index + 1 < order.length) {
        const next = page.locator('#course-continue');
        assert.equal(await next.innerText(), '次のステップへ', id);
        await next.click({ timeout: 5000 });
        assert.equal(await stepButton(order[index + 1]).getAttribute('aria-current'), 'true', id);
      }
    }
    console.log(unit.id, counts.join('/'), '両方の表示を確認');
  }
  const addition = await openPractice('py11', 'demo-py11-step-4e55b703');
  const feedback = page.locator('#course-example-feedback');
  assert.equal(addition, '123 + 456');
  await codeEditor.evaluate(node => node.CodeMirror.setValue('123+456'));
  await page.locator('#run').click();
  await earnedStar.waitFor({ timeout: 60000 });
  assert.equal((await page.locator('#output').textContent()).trim(), '579');
  assert.equal(await feedback.getAttribute('data-tone'), 'info');
  assert.match(await feedback.innerText(), /1行目の「\+」の前後に半角スペース/);
  await page.reload();
  await earnedStar.waitFor();
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), '123+456');
  await codeEditor.evaluate((node, model) => node.CodeMirror.setValue(model), addition);
  await page.locator('#run').click();
  await page.waitForFunction(() => document.querySelector('#output').textContent.trim() === '579' &&
    document.querySelector('#run').dataset.state === 'run', null, { timeout: 60000 });
  assert.ok(await feedback.isHidden());
  console.log('PASS py11 演算子の空白なしで★と助言、再読込でコード復元、見本どおりなら助言なし');

  const priority = page.locator('#question-list .course-step-group').nth(2);
  assert.equal(await priority.locator('button').last().getAttribute('data-practice'), 'py11-1');
  assert.equal(await priority.locator('button').nth(-2).getAttribute('data-question'), 'demo-py11-step-8102612a');
  for (const [id, expression, position, commented] of [
    ['8ffcd4f8', '123 + 456', '同じ行', '123 + 456 # 合計を求める'],
    ['85a7378a', '789 - 123', '前の行', '# 差を求める\n789 - 123']
  ]) {
    await chooseStep('demo-py11-step-' + id);
    await codeEditor.evaluate((node, code) => node.CodeMirror.setValue(code), expression);
    await page.locator('#run').click();
    await feedback.waitFor({ timeout: 60000 });
    assert.ok((await feedback.innerText()).includes(position));
    assert.equal(await earnedStar.count(), 0);
    await codeEditor.evaluate((node, code) => node.CodeMirror.setValue(code), commented);
    await page.locator('#run').click();
    await earnedStar.waitFor();
    assert.ok(await feedback.isHidden());
  }
  await page.reload();
  await earnedStar.waitFor();
  const draft = await codeEditor.evaluate(node => node.CodeMirror.getValue());
  assert.equal(draft, '# 差を求める\n789 - 123');
  const blocked = await codeEditor.evaluate(node => {
    const cm = node.CodeMirror, input = cm.getInputField();
    cm.focus();
    cm.execCommand('selectAll');
    const options = { bubbles: true, cancelable: true };
    const events = [new KeyboardEvent('keydown', { ...options, metaKey: true, key: 'v' }),
      new KeyboardEvent('keydown', { ...options, ctrlKey: true, key: 'V', shiftKey: true }),
      new Event('paste', options),
      new InputEvent('beforeinput', { ...options, inputType: 'insertFromPaste' }),
      new Event('drop', options)];
    const prevented = events.map(event => !input.dispatchEvent(event));
    cm.replaceSelection('abc', 'end', 'paste');
    return prevented;
  });
  assert.deepEqual(blocked, [true, true, true, true, true]);
  await page.locator('#code-cell .code-paste-notice').waitFor();
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), draft);
  assert.equal(await page.locator('#input-line').evaluate(input =>
    input.dispatchEvent(new Event('paste', { bubbles: true, cancelable: true }))), true);
  await page.keyboard.type('3+4');
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), '3+4');
  assert.ok(await page.locator('#code-cell .code-paste-notice').isHidden());
  await codeEditor.evaluate(node => node.CodeMirror.undo());
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), draft);
  console.log('PASS py11 検算の位置、コメントの前後と★、貼り付け抑止・手入力・取り消し・復元');

  await openPractice('py11', 'demo-py11-step-57e939c3');
  const trace = await material.locator('pre.result code').last().textContent();
  assert.match(trace, /File "<コード>", line 1/);
  assert.ok(trace.endsWith('ZeroDivisionError: division by zero'));
  assert.doesNotMatch(await material.innerText(), /エラーの詳細は/);
  assert.equal(await material.locator('.lesson-error-link').count(), 1);

  await openPractice('py13', 'demo-py13-step-1aea858b');
  assert.equal(await material.locator('pre.result code').textContent(), "<class 'int'>");
  const typeSteps = page.locator('#question-list button').filter({ hasText: 'type関数' });
  assert.deepEqual(await typeSteps.locator('.course-step-badge').allTextContents(), Array(3).fill('応用'));
  const typeBadge = page.locator('#question-title .course-step-badge');
  const tooltip = page.locator('.joho-tip.show');
  await typeBadge.hover();
  assert.match(await tooltip.textContent(), /後の単元や演習/);
  await page.keyboard.press('Escape');
  assert.equal(await tooltip.count(), 0);
  await typeBadge.focus();
  assert.match(await tooltip.textContent(), /後の単元や演習/);
  await page.locator('#course-progress-open').click();
  const badgeInProgress = page.locator('.course-progress-list button[aria-current="step"] .course-step-badge');
  await badgeInProgress.hover();
  const progressTip = page.locator('#py21-progress-dialog > .joho-tip.show');
  assert.match(await progressTip.textContent(), /後の単元や演習/);
  await page.keyboard.press('Escape');
  await page.locator('body > .joho-tip').waitFor({ state:'attached' });
  const nameCode = await openPractice('py13', 'demo-py13-step-92b9d48f');
  const transcripts = await material.locator('pre.result code').allTextContents();
  assert.equal(transcripts.length, 1);
  assert.equal(await material.locator('pre.python').count(), 1);
  assert.equal(await material.locator(':scope > .lesson-example:last-child').count(), 1);
  await chooseStep('demo-py13-step-6b846db0');
  assert.equal(await material.locator('table').count(), 2);
  assert.deepEqual(await material.locator('pre.result code').allTextContents(), [
    "整数を入力してください: 18\n<class 'str'>", "整数を入力してください: 18\n<class 'int'>",
    "実数値を入力してください: 18\n<class 'float'>"
  ]);
  await chooseStep('demo-py13-step-91bb05a0');
  assert.equal(await material.locator('table').count(), 2);
  assert.match(await material.innerText(), /abs\(/);
  const order = await page.locator('#question-list button[data-question]').evaluateAll(nodes => nodes.map(b => b.dataset.question));
  const reading = order.indexOf('practice-py13-1');
  assert.ok(reading > 0);
  assert.equal(order[reading - 1], 'demo-py13-step-91bb05a0');
  assert.equal(order[reading + 1], 'demo-py13-step-4d7bc64b');
  for (const [from, to] of [['7d25ea22', '6b846db0'], ['e5bf5e80', '6b846db0'], ['43e03884', '91bb05a0']]) {
    await page.goto(site.url + 'lesson-test-py13.html?question=demo-py13-step-' + from);
    await page.locator('#question-list button[data-question="demo-py13-step-' + to + '"][aria-current="true"]').waitFor({ state:'attached' });
  }
  const old = 'demo-py13-step-def03745';
  const oldCode = await openPractice('py13', old);
  assert.equal(await stepButton(old).count(), 0);
  await codeEditor.evaluate((node, code) => node.CodeMirror.setValue(code), oldCode);
  await page.locator('#run').click();
  await earnedStar.waitFor();
  await codeEditor.evaluate(node => node.CodeMirror.setValue('# 前の下書き'));
  await page.locator('#py21-demo-next').click();
  await page.locator('#course-progress-open').click();
  const references = page.locator('.course-progress-list button').filter({ hasText: 'type関数　小数の型' });
  assert.match(await references.textContent(), /★1\/1/);
  await references.click();
  await earnedStar.waitFor();
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), '# 前の下書き');
  await chooseStep('demo-py13-step-92b9d48f');
  await codeEditor.evaluate((node, code) => node.CodeMirror.setValue(code), nameCode);
  await page.locator('#run').click();
  const field = page.locator('#input-line');
  await field.fill('サトシ', { timeout:60000 });
  await field.press('Enter');
  await earnedStar.waitFor();
  assert.equal((await page.locator('#output').textContent()).trimEnd(), transcripts[0]);
  await page.reload();
  await earnedStar.waitFor();
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), nameCode);

  const typeIds = await typeSteps.evaluateAll(steps => steps.map(step => step.dataset.question));
  for (const id of ['demo-py13-step-120d5f87', ...typeIds.slice(0, -1)]) await runModel(id);
  const firstExtension = 'demo-py13-step-4d7bc64b', secondExtension = 'demo-py13-step-117da66e';
  const next = page.locator('#py21-demo-next'), warning = page.locator('#py21-practice-warning');
  await chooseStep(firstExtension);
  assert.equal(await next.textContent(), 'スキップして次へ');
  await next.click();
  assert.equal(await page.locator('#question-id').textContent(), secondExtension);
  const remainingApplied = await stepButton(typeIds.at(-1)).locator('.question-item-title').textContent();
  assert.ok(await warning.isVisible());
  assert.ok((await warning.textContent()).includes(remainingApplied));

  await runModel(typeIds.at(-1));
  await chooseStep(firstExtension);
  await next.click();
  assert.ok(await warning.isHidden());
  await next.click();
  assert.equal(await page.locator('#question-id').textContent(), 'demo-py13-step-0077f8d7');
  assert.ok(await warning.isHidden());
  assert.equal(await stepButton(firstExtension).locator('.py21-check-star').textContent(), '☆');
  assert.equal(await stepButton(secondExtension).locator('.py21-check-star').textContent(), '☆');
  const extensionCode = await runModel(firstExtension);
  assert.equal(await next.textContent(), '次のステップへ');
  await page.reload();
  await earnedStar.waitFor();
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), extensionCode);

  const firstReading = 'demo-py13-step-d5b1646b', secondReading = 'demo-py13-step-b51536c5';
  const skip = page.locator('#py21-skip-step');
  await chooseStep(firstReading);
  await skip.click();
  assert.equal(await page.locator('#question-id').textContent(), secondReading);
  assert.equal(await stepButton(firstReading).locator('.py21-step-stars').getAttribute('aria-label'), '未確認');
  await page.locator('#py21-mark-read').click();
  await stepButton(secondReading).locator('.py21-step-stars[aria-label="確認済み"]').waitFor({ state: 'attached' });
  await page.reload();
  await stepButton(secondReading).locator('.py21-step-stars[aria-label="確認済み"]').waitFor({ state: 'attached' });
  assert.equal(await stepButton(firstReading).locator('.py21-step-stars').getAttribute('aria-label'), '未確認');
  assert.equal(await stepButton(firstExtension).locator('.py21-check-star').textContent(), '★');
  console.log('PASS py13 optional examples and explanations can be skipped and completed independently');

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
    await chooseStep(id);
    const example = page.locator('#py21-lesson-material .lesson-example > pre.python code');
    assert.equal(await example.count(), 1);
    const code = await example.textContent();
    assert.match(await material.textContent(), /準備済み.*apple.*durian/);
    assert.match(await page.locator('#setup-code').textContent(), /d = "durian"$/m);
    await page.locator('.CodeMirror').evaluate((element, code) => element.CodeMirror.setValue(code), code);
    await page.locator('#run').click();
    await earnedStar.waitFor({ timeout:60000 });
    assert.equal((await page.locator('#output').textContent()).trimEnd(), expected[index], id);
    assert.equal(await page.locator('#error').isHidden(), true, id);
  }
  console.log('PASS py12 Chrome/Pyodide output and star for 10 dependent print examples');

  await page.goto(site.url + 'production-test-py24.html');
  const loopStep = page.locator('#question-list button').filter({
    has: page.getByText('for文の基本', { exact: true })
  });
  const loopId = await loopStep.getAttribute('data-question');
  const loop = await openPractice('py24', loopId);
  assert.equal(await page.locator('#py21-practice-steps').isHidden(), true);
  assert.equal(await page.locator('#lesson-practice-title').isHidden(), true);
  assert.equal(await page.locator('#py21-demo-check').isHidden(), true);
  assert.equal(await page.getByRole('link', { name: '見本に戻る', exact: true }).count(), 0);
  await codeEditor.evaluate((node, code) => node.CodeMirror.setValue(code), loop);
  await page.locator('#run').click();
  await earnedStar.waitFor({ timeout: 60000 });
  assert.equal((await page.locator('#output').textContent()).trimEnd(), '0\n1\n2\n3\n4');
  await page.reload();
  await earnedStar.waitFor();
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), loop);
  await page.goto(site.url + 'lesson-test-py24.html?question=' + loopId);
  await earnedStar.waitFor();
  assert.equal(page.url(), site.url + 'lesson-test-py24.html');
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), loop);
  await page.reload();
  await earnedStar.waitFor();
  assert.equal(await page.locator('#question-id').textContent(), loopId);
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), loop);
  console.log('PASS py24 for-loop example keeps its code, star and selected step across both page formats');

  const selectionSort = await openPractice('py44', 'demo-py44-step-cf89bd88');
  const sortLines = selectionSort.split('\n');
  const indented = sortLines.findIndex(line => line.startsWith('    min_index = i'));
  assert.ok(indented >= 0);
  await codeEditor.evaluate((node, { lines, indented }) => {
    const cm = node.CodeMirror;
    lines[indented] = lines[indented].slice(4);
    cm.setValue(lines.join('\n'));
    cm.setCursor(indented, 0);
    cm.focus();
  }, { lines: sortLines, indented });
  await page.keyboard.press('Tab');
  assert.equal(await codeEditor.evaluate(node => node.CodeMirror.getValue()), selectionSort);
  await page.locator('#run').click();
  await earnedStar.waitFor({ timeout:60000 });
  assert.equal((await page.locator('#output').textContent()).trimEnd(),
    (await material.locator('pre.result code').textContent()).trimEnd());

  const quadratic = await openPractice('py32', 'demo-py32-step-39e2bbfa');
  await codeEditor.evaluate((node, code) => node.CodeMirror.setValue(code), quadratic);
  await page.locator('#stdin').evaluate(input => {
    input.value = '0.1\n0.6\n0.9';
    input.dispatchEvent(new Event('input', { bubbles:true }));
  });
  await page.locator('#run').click();
  await earnedStar.waitFor({ timeout:60000 });
  const output = await page.locator('#output').textContent();
  const root = /x = ([^ \n]+) （重解）/.exec(output);
  assert.ok(root, output);
  assert.ok(Math.abs(Number(root[1]) + 3) < 1e-12, output);
  console.log('PASS selection sort earns a star with Tab indentation, decimal repeated root earns a star');

  // グラフの試行では、式に合わせて凡例・題名も直せるようにする。
  for (const id of ['6e53e98a', 'bdccd974']) {
    await openPractice('py51', 'demo-py51-step-' + id);
    const trial = material.locator('ol').filter({ hasText: '凡例' });
    const [assignment, , legend, title] = await trial.locator('code').allTextContents();
    assert.match(assignment, /^y = /);
    assert.match(legend, /^label=".+"/);
    assert.ok(title.includes(legend.split('"')[1]));
  }

  await page.setViewportSize({ width:390, height:820 });
  await page.goto(site.url + 'lesson-test-py21.html?question=demo-py21-and');
  await page.locator('#course-current-unit').waitFor();
  assert.ok(await page.locator('#course-current-unit').evaluate(node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect().left >= document.querySelector('#course-list-toggle').getBoundingClientRect().right;
  }));
  await page.goto(site.url + 'lesson-test-py22.html?question=practice-py22-1');
  await page.locator('.practice-output-question legend').nth(1).waitFor();
  await page.waitForFunction(() => {
    const box = document.querySelector('.senpai-resident')?.getBoundingClientRect();
    return box?.width && [...document.querySelectorAll('.practice-output-question legend')].every(legend => {
      const r = legend.getBoundingClientRect();
      return r.right <= box.left || r.bottom <= box.top || r.top >= box.bottom;
    });
  });
  await page.setViewportSize({ width:1280, height:900 });
  console.log('PASS graph trials, narrow unit title and practice prompts');

  // 模擬設問。共通コードの空欄と、直前の小問のコードを参照する空欄を区別する。
  const focusTargets = await page.evaluate(async () => {
    const { Py21QuizPanel } = await import('./py21-quiz.mjs');
    const items = ['ア', 'イ', 'ウ', 'ア'].map((label, index) => ({
      id: 'test-' + index, number: index + 1, prompt: '[' + label + ']',
      type: 'NUMBER', choices: [], code: index === 1 ? 'value = [ア] + [イ] + [ウ]' : ''
    }));
    const quiz = { sections: [{ number: 1, code: 'x = [ア]', items }] };
    Py21QuizPanel.prototype.renderFields.call({ quiz, draft: { attempt: { requestId: 'sample' }, answers: {} } });
    const section = document.querySelector('#py21-quiz-questions .py21-quiz-section');
    document.body.append(section);
    return [...section.querySelectorAll('input')].map(input => {
      input.focus();
      return [...section.querySelectorAll('pre .py21-quiz-blank--active')].map(blank =>
        [blank.textContent, Boolean(blank.closest('fieldset'))]);
    });
  });
  assert.deepEqual(focusTargets, [[['ア', false]], [['イ', true]], [['ウ', true]], [['ア', false]]]);
  console.log('PASS quiz prompts focus shared and previous samples without unrelated blanks');
  // 同じ記号を上下のコードに置く。実際の設問や採点データは使わない。
  const pairedTargets = await page.evaluate(async () => {
    const { Py21QuizPanel } = await import('./py21-quiz.mjs');
    const sections = [1, 2].map(number => ({
      number, code: 'a = [ア] + [イ]',
      items: ['ア', 'イ', 'ウ', 'エ'].map((label, index) => ({
        id: 'q-' + number + '-' + (index + 1), number: index + 1, prompt: '[' + label + ']',
        type: 'NUMBER', choices: [], code: index === 2 ? 'b = [ア] + [ウ] + [エ]' : ''
      }))
    }));
    const root = document.querySelector('#py21-quiz-questions');
    document.body.append(root);
    Py21QuizPanel.prototype.renderFields.call({ quiz: { quizId:'py24b', sections },
      draft: { attempt: { requestId:'paired' }, answers:{} } });
    return [...root.querySelectorAll('input')].map(input => {
      input.focus();
      return [...root.querySelectorAll('pre .py21-quiz-blank--active')].map(blank => blank.textContent).join('');
    });
  });
  assert.deepEqual(pairedTargets, ['アア', 'イ', 'ウ', 'エ', 'ア', 'イ', 'ウ', 'エ']);
  console.log('PASS only the linked blank of the first section highlights both programs');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
