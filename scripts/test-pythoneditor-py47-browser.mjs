import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';
import { examples, builtins } from '../tools/pythoneditor/py47-content.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const site = process.env.PYTHONEDITOR_PUBLIC === '1'
  ? { url: 'https://joho.kaijo.ed.jp/tools/pythoneditor/' }
  : await createEditorServer({ isolate: false });
const browser = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 1360, height: 940 } });
await page.route('**/*', async route => {
  if (route.request().method() !== 'GET') return route.abort();
  const url = new URL(route.request().url());
  const asset = /^\/pyodide\/v[^/]+\/full\/([a-zA-Z0-9_.-]+)$/.exec(url.pathname)?.[1];
  if (process.env.PYTHONEDITOR_PYODIDE_CACHE && asset && url.hostname === 'cdn.jsdelivr.net') {
    const body = await readFile(join(process.env.PYTHONEDITOR_PYODIDE_CACHE, asset));
    const contentType = asset.endsWith('.wasm') ? 'application/wasm' : asset.endsWith('.json') ? 'application/json'
      : /\.m?js$/.test(asset) ? 'text/javascript' : 'application/octet-stream';
    return route.fulfill({ contentType, headers: { 'access-control-allow-origin': '*' }, body });
  }
  return route.continue();
});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(15000);

const lesson = site.url + 'lesson-test-py47.html';
const editor = site.url + 'production-test-py47.html';
const lab = page.locator('.p47-lab');
const click = name => lab.getByRole('button', { name, exact: true }).click();
const select = (key, value) => lab.locator('select[name=' + key + ']').selectOption(String(value));
const star = page.locator('#course-example-check .py21-check-star[data-complete=true]');
const code = page.locator('.CodeMirror');
const id = suffix => 'demo-py47-' + suffix;

async function step(suffix) {
  await page.locator('#question-list [data-question="' + id(suffix) + '"]').evaluate(button => button.click());
  await page.waitForFunction(name => document.querySelector('#question-id').textContent === name, id(suffix));
  assert.equal(await page.locator('#question-title .course-step-badge').textContent(), '発展');
  assert.ok(await page.locator('#py21-practice-warning').isHidden(), suffix);
  if (/(intro|flow|experiment)$/.test(suffix)) await lab.waitFor();
}
async function fits() {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(await lab.evaluate(root => [root, ...root.querySelectorAll('.p47-track, .p47-chart-view, .p47-race, .p47-screen')]
    .filter(node => node.scrollWidth > node.clientWidth + 2)
    .map(node => [node.className, node.clientWidth, node.scrollWidth])), []);
}
async function capture(name) {
  if (!process.env.PYTHONEDITOR_SHOTS) return;
  await lab.screenshot({ path: process.env.PYTHONEDITOR_SHOTS + '/py47-' + name + '.png' });
}

try {
  await page.goto(lesson + '?question=' + id('experiment'));
  await lab.locator('.p47-methods').waitFor();
  assert.equal(await page.locator('#question-list .course-step-badge').count(), 24);
  assert.equal(await page.locator('#course-tabs [role=tab]').count(), 1);
  assert.equal(await page.locator('#question-list details').count(), 6);
  assert.equal(await page.locator('#course-unit-menu a[aria-current=page]').getAttribute('href'), 'lesson-test-py47.html');
  await click('最後へ');
  await capture('experiment');
  assert.deepEqual(await lab.locator('.p47-totals tbody tr').evaluateAll(rows =>
    rows.map(row => [...row.cells].map(cell => cell.textContent))),
  [['挿入', '28', '0', '28', '35'], ['シェル', '22', '0', '12', '29']]);
  assert.match(await lab.locator('[data-method=insertion]').innerText(), /移動 28/);
  assert.match(await lab.locator('[data-method=shell]').innerText(), /移動 12/);
  for (const key of ['selection', 'quick', 'bubble', 'merge', 'count']) {
    await lab.locator('input[value=' + key + ']').check();
  }
  await select('size', 12);
  for (const type of ['random', 'ordered', 'reversed', 'almost', 'repeated']) {
    await select('type', type);
    const origin = await lab.locator('.p47-origin').textContent();
    const expected = JSON.parse(origin.slice(origin.indexOf('['))).sort((a, b) => a - b);
    await click('最後へ');
    assert.equal(await lab.locator('.p47-finished').count(), 7);
    for (const values of await lab.locator('.p47-race').evaluateAll(rows => rows.map(row =>
      [...row.querySelectorAll('.p47-value')].map(v => Number(v.textContent))))) {
      assert.deepEqual(values, expected);
    }
    await fits();
  }
  const prior = await lab.locator('.p47-origin').textContent();
  await click('サーチ');
  await click('ソート');
  assert.equal(await lab.locator('.p47-origin').textContent(), prior);
  assert.equal(await lab.locator('.p47-finished').count(), 7);
  await click('サーチ');
  await click('最後へ');
  assert.deepEqual(await lab.locator('.p47-answer').allTextContents(), Array(4).fill('添字 7'));
  assert.deepEqual(await lab.locator('.p47-totals tbody td:nth-child(3)').allTextContents(), ['8','4','5','2']);
  await capture('searches');
  await select('target', 36);
  await click('最後へ');
  assert.deepEqual(await lab.locator('.p47-answer').allTextContents(), Array(4).fill('未発見'));
  await click('最初から');
  await click('自動再生');
  await page.waitForFunction(() => Number(document.querySelector('.p47-line input').value) > 0);
  await click('一時停止');
  await click('戻る');
  console.log('PASS 同一の入力でソート7種類×5通り、探索4種類の成功・未発見、再生・停止');

  const procedure = page.locator('#py21-lesson-material .flow-procedure');
  const position = lab.locator('.p47-position');
  for (const name of Object.keys(examples)) {
    await step(name + '-intro');
    assert.equal(await lab.locator('.p47-chart').count(), 0);
    if (name === 'merge' || name === 'count') {
      assert.equal(await lab.locator('[name=size]').inputValue(), name === 'merge' ? '4' : '6');
    }
    await click('次へ');
    const second = await position.innerText();
    assert.match(second, /^2 \/ \d+ コマ$/);
    await fits();
    await step(name + '-flow');
    assert.equal(await position.innerText(), second);
    assert.equal(await procedure.locator('ol > li').count(), examples[name].steps.length);
    assert.ok(await procedure.locator('ol').isVisible());
    // すべてのコマで矢印・処理と表示範囲を検査する。
    const failures = await lab.evaluate(root => {
      const slider = root.querySelector('input[type=range]');
      const pane = root.querySelector('.p47-chart-view');
      const failures = [];
      for (let i = 0; i <= Number(slider.max); i++) {
        slider.value = i;
        slider.dispatchEvent(new Event('input'));
        const active = document.querySelectorAll('.flow-procedure [aria-current="step"]');
        const number = [...document.querySelectorAll('.flow-procedure > ol > li')].indexOf(active[0]);
        if (active.length !== 1 || number < 0 || !root.querySelector('.flow-procedure-label').innerText.startsWith(
          '手順' + '①②③④⑤'[number])) failures.push(i + ' 手順');
        const nodes = root.querySelectorAll('.p47-node.is-current');
        if (nodes.length !== 1) { failures.push(i + ' 現在地'); continue; }
        const rect = nodes[0].getBoundingClientRect(), box = pane.getBoundingClientRect();
        const key = nodes[0].dataset.node;
        if (rect.top < box.top - 1 || rect.bottom > box.bottom + 1) failures.push(i + ' ' + key);
        if (!['left','right','return','join','copy','done','hit','miss'].includes(key) &&
            !root.querySelector('.p47-edge.is-route')) failures.push(i + ' 分岐 ' + key);
      }
      return failures;
    });
    assert.deepEqual(failures, [], name + ' ' + failures.slice(0, 5));
    await click('最初から');
    for (let i = 0; i < 3; i++) await click('次へ');
    await fits();
    await capture(name + '-flow');
    await click('全体図');
    await capture(name + '-full');
    await click('現在地を追う');
    await procedure.locator('summary').click();
    await click('戻る');
    assert.match(await position.innerText(), /^3 \//);
    assert.ok(await lab.locator('.flow-procedure-label').isVisible());
    await step(name + '-intro');
    assert.ok(await lab.locator('.flow-procedure-label').isHidden());
    if (name === 'hash') {
      await click('登録後へ');
      assert.equal(await lab.locator('.p47-bucket.is-active span').textContent(), '7 → 12 → 32');
      await capture('table');
      await select('target', 37);
      await select('boxes', 1);
    } else if (name === 'jump') {
      await select('target', 20);
      await select('step', 1);
    } else {
      await select('size', 12);
    }
    await click('最後へ');
    if (name === 'jump' || name === 'hash') assert.equal(await lab.locator('.p47-answer').textContent(), '未発見');
    await fits();
    await capture(name + '-demo');
    const state = () => lab.evaluate(root => [root.querySelector('.p47-position').innerText,
      root.querySelector('.p47-visual').textContent, ...[...root.querySelectorAll('select')].map(s => s.value)]);
    const final = await state();
    await step(name + '-feature');
    if (['jump', 'merge', 'count'].includes(name)) await page.locator('.course-formula mjx-container').first().waitFor();
    await step(name + '-flow');
    assert.deepEqual(await state(), final);
    assert.ok(await procedure.locator('ol').isHidden());
    await click('最初から');
    assert.match(await lab.locator('.flow-procedure-label').innerText(), /^手順①/);
    await click('自動再生');
    await step(name + '-intro');
    assert.ok(await lab.getByRole('button', { name: '自動再生', exact: true }).isVisible());
  }
  await step('searches');
  assert.equal(await page.locator('#py21-lesson-material tbody tr').count(), 4);
  await step('sorts');
  assert.equal(await page.locator('#py21-lesson-material tbody tr').count(), 7);
  await page.waitForFunction(() => document.querySelectorAll('#py21-lesson-material td mjx-container').length === 12);
  console.log('PASS 5種類の導入・手順・フローチャート・デモ・考察、比較表');

  await page.setViewportSize({ width: 390, height: 845 });
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 150 }, { persist: false }));
  for (const name of Object.keys(examples)) {
    await step(name + '-flow');
    if (name === 'hash') await click('登録後へ');
    else await click('次へ');
    await fits();
    if (name === 'jump' || name === 'shell') await capture(name + '-narrow');
    await step(name + '-intro');
    if (name === 'count') await select('size', 12);
    await click('最後へ');
    await fits();
    if (name === 'count') await capture(name + '-narrow');
  }
  await step('experiment');
  await click('サーチ');
  await click('最後へ');
  await fits();
  await capture('narrow');
  await page.setViewportSize({ width: 1260, height: 850 });
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'light', textScale: 100 }, { persist: false }));
  console.log('PASS 390px、ダーク・文字150%');

  for (const [name, item] of Object.entries({ ...examples, builtins })) {
    await step(name === 'builtins' ? name : name + '-code');
    await code.waitFor();
    assert.equal(await page.locator('body[data-course-run-tools] #run + #find-errors').count(), 1);
    assert.equal(await code.evaluate(node => node.CodeMirror.getValue()), item.code);
    assert.equal(await page.locator('#py21-lesson-material pre.python code').textContent(), item.code);
    assert.equal(await page.locator('#py21-lesson-material pre.result code').textContent(), item.output);
    await page.locator('#run').click();
    await star.waitFor({ timeout: 60000 });
    assert.equal((await page.locator('#output').textContent()).trimEnd(), item.output);
  }
  const draft = builtins.code.replace('target = 1', 'target = 2');
  await code.evaluate((node, draft) => node.CodeMirror.setValue(draft), draft);
  await page.locator('#run').click();
  await page.waitForFunction(() => document.querySelector('#output').textContent.startsWith('-1') &&
    document.querySelector('#run').dataset.state === 'run');
  assert.ok(await star.isVisible());
  assert.ok(await page.locator('#course-example-feedback').isHidden());
  await step('jump-intro');
  await step('builtins');
  await page.reload();
  await star.waitFor();
  assert.equal(await code.evaluate(node => node.CodeMirror.getValue()), draft);
  await page.goto(editor + '?question=' + id('builtins'));
  await star.waitFor();
  assert.equal(await code.evaluate(node => node.CodeMirror.getValue()), draft);
  assert.deepEqual(errors, []);
  console.log('PASS 全6例の実行・出力・★、下書きの再読込とエディタ版への引き継ぎ');
} finally {
  await browser.close();
  site.server?.close();
}
