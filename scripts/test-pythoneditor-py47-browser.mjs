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
// Playwright の route はブラウザの HTTP キャッシュを無効にする。公開先の同じ静的資材を
// 何十回も再取得しないよう、実際に読み込めたデータだけをこの試験中に限り再利用する。
const assets = new Map();
if (process.env.PYTHONEDITOR_PUBLIC === '1') page.on('response', async response => {
  const url = new URL(response.url());
  if (url.origin !== new URL(site.url).origin || response.status() !== 200 ||
      !/\.(m?js|css|png|svg|woff2?)$/.test(url.pathname) || assets.has(url.href)) return;
  const body = await response.body().catch(() => null);
  if (body?.length) assets.set(url.href, { body, contentType: response.headers()['content-type'] });
});
await page.route('**/*', async route => {
  if (route.request().method() !== 'GET') return route.abort();
  const url = new URL(route.request().url());
  if (assets.has(url.href)) return route.fulfill(assets.get(url.href));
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
const material = page.locator('#py21-lesson-material');
const sorted = a => [...a].sort((x, y) => x - y);
const demoValues = () => lab.locator('.p47-visual .p47-track').first().locator('.p47-value').evaluateAll(nodes => nodes.map(n => Number(n.textContent)));
const freeValues = async () => JSON.parse((await lab.locator('.p47-origin').textContent()).split('　')[1]);
const waitForStorage = () => page.waitForFunction(() => Object.keys(sessionStorage)
  .every(k => !k.startsWith('production-test.py47.') || !k.endsWith('.pending')));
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
  // 拡大図の中だけは縦横にスクロールできる。図の外枠とページの幅は変えない。
  assert.deepEqual(await lab.evaluate(root => [root, ...root.querySelectorAll('.p47-track, .p47-chart, .p47-race, .p47-screen')]
    .filter(node => node.scrollWidth > node.clientWidth + 2)
    .map(node => [node.className, node.clientWidth, node.scrollWidth])), []);
}
async function capture(name) {
  if (!process.env.PYTHONEDITOR_SHOTS) return;
  await lab.screenshot({ path: process.env.PYTHONEDITOR_SHOTS + '/py47-' + name + '.png' });
}

async function inView(locator) {
  assert.ok(await locator.evaluate(async target => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = target.getBoundingClientRect();
    const guide = document.querySelector('.senpai-resident')?.getBoundingClientRect();
    return rect.top >= document.querySelector('#editor-header').getBoundingClientRect().bottom - 1 &&
      rect.bottom <= innerHeight + 1 && (!guide?.width || rect.bottom <= guide.top || rect.top >= guide.bottom ||
        rect.right <= guide.left || rect.left >= guide.right);
  }), String(locator));
}

// 合成記録は専用コンテキストだけに置く。単元別とエディタ版で同じ保存先を使う。
async function checkRecordProtection() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const book = 'production-test.py47.experiments.v1';
  const record = 'production-test.py47.cases.v1.search';
  const [a, b] = await Promise.all([ctx.newPage(), ctx.newPage()]);
  const nav = async (tab, url, name) => {
    await tab.goto(url + '?question=' + id(name));
    await tab.locator('.p47-lab').waitFor();
  };
  const button = (tab, text) => tab.locator('.p47-lab').getByRole('button', { name: text, exact: true });
  const read = (tab, key) => tab.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const saved = (tab, key) => tab.waitForFunction(k => localStorage.getItem(k) && !sessionStorage.getItem(k + '.pending'), key);
  const guarded = tab => tab.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));
  const warning = tab => tab.locator('.p47-lab .p47-storage-error:visible');
  const radio = tab => tab.locator('.p47-lab input[type=radio]');
  const score = tab => tab.locator('.course-step-score').allTextContents();
  try {
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (route.request().method() !== 'GET' || url.origin !== new URL(site.url).origin) return route.abort();
      return assets.has(url.href) ? route.fulfill(assets.get(url.href)) : route.continue();
    });
    ctx.on('pageerror', e => errors.push(e.message));
    ctx.on('dialog', d => d.accept());
    await nav(a, lesson, 'jump-intro');
    const empty = [...Array(6).fill('★0/1'), '✓0/3'];
    assert.deepEqual(await score(a), empty);
    await a.locator('#py21-mark-read').click();
    await a.locator('.p47-chart').waitFor();
    assert.deepEqual(await score(a), empty);
    assert.match(await a.locator('[data-question="demo-py47-jump-intro"] .question-item-state:not([hidden])').textContent(), /✓/);
    await Promise.all([nav(a, lesson, 'experiment-find'), nav(b, editor, 'experiment-order')]);
    await Promise.all([button(a, '最後へ').click(), button(b, '最後へ').click()]);
    await Promise.all([saved(a, book), saved(b, book)]);
    const initial = await read(a, book);
    assert.deepEqual(Object.keys(initial.pages).sort(), ['find','order']);
    assert.equal(initial.search.length, 1);
    assert.equal(initial.sort.length, 1);
    assert.ok(!await guarded(b));
    await b.reload();
    await b.locator('.p47-checks [data-done=true]').waitFor();
    // 一つの配列が古い記録と回数が不整合の記録を、別の課題として混在させる。
    initial.pages.order.checks[0].result.config.input[0] = 9;
    initial.pages.find.checks[0].result.rows.linear.compare = 1;
    const raw = JSON.stringify(initial);
    await a.evaluate(([key, text]) => localStorage.setItem(key, text), [book, raw]);
    await a.reload();
    await warning(a).waitFor();
    assert.match(await warning(a).innerText(), /再計算/);
    assert.equal(await a.locator('.p47-checks [data-done=true]').count(), 1);
    assert.ok(!await guarded(a));
    await a.locator('.p47-proceed button').click();
    await saved(a, book);
    assert.equal(await a.evaluate(k => localStorage.getItem(k + '.backup.1'), book), raw);
    assert.equal((await read(a, book)).pages.find.checks[0].result.rows.linear.compare, 8);
    // 強制的にlocalStorageだけを容量不足にして、未保存の表示・離脱確認・タブ内復元を確かめる。
    await nav(a, lesson, 'experiment-duplicates');
    await a.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (this === localStorage && k.startsWith('production-test.py47.')) throw new DOMException('full', 'QuotaExceededError');
        return write.call(this, k, v);
      };
    });
    await button(a, '最後へ').click();
    await warning(a).waitFor();
    assert.match(await warning(a).innerText(), /未保存/);
    assert.equal((await read(a, book)).pages.duplicates, undefined);
    assert.ok(await guarded(a));
    await a.locator('[data-question="demo-py47-case-search"]').evaluate(node => node.click());
    await radio(a).first().check();
    await button(a, '解答を確認').click();
    await button(a, '保存を再試行').waitFor();
    assert.match(await a.locator('#py21-lesson-material > .p47-storage-error').innerText(), /実験⑥/);
    assert.equal(await read(a, record), null);
    await a.reload();
    await button(a, '保存を再試行').click();
    await saved(a, record);
    assert.equal((await read(a, record)).answers[0].done, true);
    assert.ok(await guarded(a));
    await a.locator('[data-question="demo-py47-experiment-duplicates"]').evaluate(node => node.click());
    await button(a, '保存を再試行').click();
    await saved(a, book);
    assert.ok((await read(a, book)).pages.duplicates.checks[0].result);
    assert.ok(!await guarded(a));
    // 同じ設問で異なる回答を選んだときは、選択前に正本を変更しない。
    await Promise.all([nav(a, lesson, 'case-search'), nav(b, editor, 'case-search')]);
    for (const tab of [a, b]) {
      await tab.locator('.p47-checks [role=tab]').nth(1).click();
      await saved(tab, record);
    }
    await radio(a).first().check();
    await saved(a, record);
    await radio(b).last().check();
    await button(b, '別のタブの回答を使う').waitFor();
    assert.ok(await guarded(b));
    assert.equal((await read(b, record)).answers[1].choice, 0);
    await button(b, '別のタブの回答を使う').click();
    await saved(b, record);
    assert.ok(await radio(b).first().isChecked());
    assert.ok(!await guarded(b));
    assert.equal((await read(b, record + '.backup.1')).answers[1].choice, 1);
    assert.equal((await read(b, record)).answers[0].done, true);
    console.log('PASS ★と既読の分離、別タブ統合、部分復元、未保存の警告・再試行、競合時の選択と控え');
  } finally { await ctx.close(); }
}

try {
  await page.goto(lesson + '?question=' + id('experiment'));
  await lab.locator('.p47-methods').waitFor();
  assert.equal(await page.locator('#question-list .course-step-badge').count(), 34);
  assert.equal(await page.locator('#course-tabs [role=tab]').count(), 1);
  assert.equal(await page.locator('#question-list details').count(), 7);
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
  // 既存の記録と同じ配列を保持し、再読込・手法切替でも生成し直さない。
  for (const n of [2, 3, 8]) {
    await select('type', 'repeated');
    await select('size', n);
    const input = await freeValues();
    assert.equal(input.length, n);
    assert.ok(new Set(input).size < n);
    await click('シャッフル');
    assert.deepEqual(sorted(await freeValues()), sorted(input));
  }
  const shuffled = await freeValues();
  await lab.locator('input[value=bubble]').uncheck();
  assert.deepEqual(await freeValues(), shuffled);
  await lab.locator('input[value=bubble]').check();
  await click('最後へ');
  await waitForStorage();
  await page.reload();
  await lab.locator('.p47-origin').waitFor();
  assert.deepEqual(await freeValues(), shuffled);
  assert.equal(await lab.locator('[name=type]').inputValue(), 'shuffled');
  await select('type', 'random');
  assert.deepEqual(sorted(await freeValues()), [1,2,3,4,5,6,7,8]);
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
    if (name === 'jump') {
      assert.match(await material.innerText(), /間隔を 12/);
      for (const [gap, count] of [[1,8],[3,5],[6,4],[12,9]]) {
        await select('step', gap);
        await click('最後へ');
        assert.equal(await lab.locator('.p47-metric').innerText(), '探索 ' + count);
      }
      await select('step', 3);
    }
    if (name === 'merge' || name === 'count') {
      const input = name === 'merge' ? [8,3,6,1] : [3,1,3,0,1,3];
      assert.deepEqual(await demoValues(), input);
      const caption = lab.locator('.p47-caption').first();
      if (name === 'merge') {
        assert.equal(await caption.innerText(), '配列 arr');
        await click('最後へ');
        assert.equal(await caption.innerText(), '整列後の配列');
        assert.deepEqual(await demoValues(), [1,3,6,8]);
      }
      await click('シャッフル');
      assert.equal(await lab.locator('[name=size]').inputValue(), String(input.length));
      assert.deepEqual(sorted(await demoValues()), sorted(input));
      await select('type', 'repeated');
      for (const n of [2,3]) {
        await select('size', n);
        const small = await demoValues();
        assert.equal(small.length, n);
        assert.ok(new Set(small).size < n);
        await click('シャッフル');
        assert.deepEqual(sorted(await demoValues()), sorted(small));
        await select('type', 'repeated');
      }
      await select('type', 'sample');
      assert.deepEqual(await demoValues(), input);
    }
    await click('次へ');
    const second = await position.innerText();
    assert.match(second, /^2 \/ \d+ コマ$/);
    await fits();
    await step(name + '-flow');
    assert.equal(await position.innerText(), second);
    if (name === 'jump') {
      assert.match(await material.innerText(), /「次へ」を押す前に末尾の値と探索値/);
      assert.match(await lab.locator('.p47-message').innerText(), /今回の区間/);
    }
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
      root.querySelector('.p47-visual').textContent, ...[...root.querySelectorAll('.p47-form select')].map(s => s.value)]);
    const final = await state();
    await step(name + '-feature');
    if (name === 'shell') assert.match(await material.innerText(), /添字の組/);
    if (name === 'count') assert.match(await material.innerText(), /最大で 10 個/);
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
    const frame = lab.locator('.p47-chart-view');
    assert.ok((await frame.locator('svg').first().boundingBox()).width >= 411);
    await select('zoom', 'x150');
    await frame.evaluate(el => el.scrollTo(0, 0));
    await click('最後へ');
    await inView(lab.locator('.p47-controls'));
    await inView(frame.locator('.p47-node.is-current'));
    assert.ok(await frame.evaluate(el => {
      const rect = el.querySelector('.is-current').getBoundingClientRect(), box = el.getBoundingClientRect();
      return Math.abs(el.querySelector('svg').getBoundingClientRect().width - 618) < 1 &&
        Math.abs(rect.left + rect.width / 2 - box.left - el.clientWidth / 2) <= 2 &&
        rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
    }), name);
    await fits();
    await select('zoom', 'auto');
    await click('最初から');
    await click('次へ');
    if (name === 'jump') {
      const vars = lab.locator('.p47-vars');
      await vars.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 60));
      await inView(vars);
    }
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

  const checks = {
    jump: ['arr, 21, 3', 'arr, 20, 3', '-1', 22],
    hash: ['table, 32))', 'table, 32))\nprint(hash_search(arr, table, 37))', '7\n-1', 19],
    shell: ['8, 7, 6, 5, 4, 3, 2, 1', '1, 2, 3, 4, 5, 6, 7, 8', '[1, 2, 3, 4, 5, 6, 7, 8]\n移動回数 0', 16],
    merge: ['8, 3, 6, 1', '5, 1, 3, 1, 2', '[1, 1, 2, 3, 5]', 24],
    count: ['3, 1, 3, 0, 1, 3', '3, 1, 2, 0, 1, 3', '[0, 1, 1, 2, 3, 3]', 13],
    builtins: ['target = 1', 'target = 2', '-1\n[1, 1, 3, 4]\n[4, 1, 3, 1]\n[1, 1, 3, 4]', 2]
  };
  const first = page.locator('#py21-practice-tab-1'), second = page.locator('#py21-practice-tab-2');
  const mark = second.locator('[data-complete=true]');
  const summary = page.locator('#py21-practice-comparison');
  const actual = summary.locator('.course-example-comparison > div:last-child pre');
  const getCode = () => code.evaluate(node => node.CodeMirror.getValue());
  const setCode = text => code.evaluate((node, text) => node.CodeMirror.setValue(text), text);
  const run = async target => {
    await page.locator('#run').click();
    await target.waitFor({ timeout: 60000 });
    await page.waitForFunction(() => document.querySelector('#run').dataset.state === 'run');
  };
  let tips = 0;
  for (const [name, item] of Object.entries({ ...examples, builtins })) {
    console.log('Practice', name);
    await step(name === 'builtins' ? name : name + '-code');
    const [from, to, output, line] = checks[name];
    const draft = item.code.replace(from, to);
    await code.waitFor();
    assert.equal(await page.locator('body[data-course-run-tools] #run + #find-errors').count(), 1);
    assert.equal(await getCode(), item.code);
    assert.equal(await page.locator('#py21-lesson-material pre.python code').textContent(), item.code);
    assert.equal(await page.locator('#py21-lesson-material pre.result code').textContent(), item.output);
    tips += await page.locator('.lesson-code-tip').count();
    assert.ok(await second.isDisabled());
    await run(star);
    assert.equal((await page.locator('#output').textContent()).trimEnd(), item.output);
    if (name === 'merge') {
      await page.setViewportSize({ width: 390, height: 845 });
      await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 150 }, { persist: false }));
    }
    await page.locator('#py21-practice-next').click();
    await code.locator('.p47-change-value').first().waitFor();
    assert.equal(await second.getAttribute('aria-selected'), 'true');
    assert.match(await page.locator('#py21-practice-instruction').innerText(), new RegExp(line + '行目'));
    assert.equal(await getCode(), item.code);
    assert.ok(await code.evaluate(n => {
      const line = n.querySelector('.p47-change-line').getBoundingClientRect(), box = n.getBoundingClientRect();
      return line.bottom > box.top && line.top < box.bottom;
    }));
    if (process.env.PYTHONEDITOR_SHOTS && name === 'jump') {
      await page.locator('#execution').screenshot({ path: process.env.PYTHONEDITOR_SHOTS + '/' + name + '-check.png' });
    }
    if (name === 'merge') {
      await page.waitForFunction(() => {
        const top = document.querySelector('#editor-header').getBoundingClientRect().bottom;
        const tabs = document.querySelector('#py21-practice-steps').getBoundingClientRect();
        const change = document.querySelector('.p47-change-value').getBoundingClientRect();
        return tabs.top >= top && change.top >= tabs.bottom && change.bottom < innerHeight;
      });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (process.env.PYTHONEDITOR_SHOTS) await page.screenshot({ path: process.env.PYTHONEDITOR_SHOTS + '/merge-check.png' });
      await page.setViewportSize({ width: 1260, height: 850 });
      await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'light', textScale: 100 }, { persist: false }));
    }
    if (name === 'jump') {
      await run(page.locator('#course-example-feedback'));
      assert.equal(await mark.count(), 0);
      assert.ok(await star.isVisible());
    }
    await setCode(draft);
    await run(mark);
    assert.equal((await page.locator('#output').textContent()).trimEnd(), output);
    assert.ok(await star.isVisible());
    assert.equal(await mark.textContent(), '✓');
    await page.locator('#py21-practice-next').click();
    await summary.waitFor();
    assert.deepEqual(await actual.allTextContents(), [item.output, output]);
    assert.equal(await page.locator('#py21-practice-editor').isVisible(), false);
    await summary.locator('summary').click();
    assert.ok(await summary.locator('details p').isVisible());
    if (name === 'count') {
      assert.deepEqual(await summary.locator('.changed td').allTextContents(), ['0個','1個','3個','2個']);
      if (process.env.PYTHONEDITOR_SHOTS) await summary.screenshot({path:process.env.PYTHONEDITOR_SHOTS + '/count-summary.png'});
    }
    await first.click();
    assert.equal(await getCode(), item.code);
    assert.equal(await code.locator('.p47-change-line').count(), 0);
    await second.click();
    assert.equal(await getCode(), draft);
    assert.ok(await mark.isVisible());
    assert.ok(await page.locator('#course-example-feedback').isHidden());
  }
  assert.equal(tips, 12);
  const draft = builtins.code.replace('target = 1', 'target = 2');
  await step('jump-intro');
  await step('builtins');
  await page.reload();
  await star.waitFor();
  assert.equal(await getCode(), draft);
  await page.goto(editor + '?question=' + id('builtins'));
  await star.waitFor();
  assert.equal(await getCode(), draft);
  assert.ok(await mark.isVisible());
  await page.locator('#py21-practice-summary-tab').click();
  assert.deepEqual(await actual.allTextContents(), [builtins.output, checks.builtins[2]]);
  await page.locator('#course-retry-code').click();
  assert.equal(await getCode(), builtins.code);
  assert.equal(await star.count(), 0);
  assert.equal(await mark.count(), 0);
  await run(star);
  await second.click();
  await setCode(draft + '\n# retry');
  await run(mark);
  await page.locator('#course-work-history').click();
  const versions = page.locator('#course-history-choices button');
  await versions.first().waitFor();
  assert.equal(await versions.count(), 2);
  await versions.first().click();
  assert.equal(await getCode(), draft);
  assert.ok(await mark.isVisible());
  await first.click();
  assert.equal(await getCode(), builtins.code);
  await page.locator('#course-work-history').click();
  await versions.last().click();
  assert.equal(await getCode(), draft + '\n# retry');
  assert.deepEqual(await page.locator('.course-step-score').allTextContents(), [...Array(6).fill('★1/1'), '✓0/3']);
  console.log('PASS 6組の変更と比較、12個の補足、作業版ごとの下書きと確認');
  const experiments = [
    ['find', 'target', [21, 2, 36], 1], ['stride', 'step', [1, 3, 6, 12], 2],
    ['buckets', 'boxes', [1, 3, 5, 7, 9], 0], ['order', 'type', ['reversed', 'almost', 'ordered'], 2],
    ['size', 'size', [4, 8, 16], 1], ['duplicates', 'type', ['ordered', 'repeated'], 0]
  ];
  const guided = lab.locator('.p47-checks');
  const tabs = guided.getByRole('tab');
  const result = lab.locator('.p47-discussion');
  const history = lab.locator('.p47-history');
  for (const [key, field, values, correct] of experiments) {
    await step('experiment-' + key);
    await guided.waitFor();
    assert.equal(await tabs.count(), values.length + 1);
    assert.ok(await tabs.nth(1).isDisabled());
    assert.ok(await page.locator('#py21-mark-read').isHidden());
    assert.ok(await page.locator('#py21-skip-step').isVisible());
    if (key === 'find') {
      await tabs.first().press('End');
      await page.keyboard.press('Enter');
      assert.equal(await lab.locator('.p47-recap').count(), 1);
      assert.equal(await lab.getByRole('radio').count(), 0);
      await click('① の実験へ');
      await click('次へ');
      await step('searches');
      await step('experiment-find');
      assert.equal(await lab.locator('.p47-line input').inputValue(), '1');
    }
    for (const [i, value] of values.entries()) {
      if (i) {
        await lab.locator('.p47-proceed button').click();
        if (i === 1) {
          await click('最後へ');
          assert.equal(await lab.locator('.p47-run-status').getAttribute('data-match'), 'false');
          assert.ok(await lab.locator('.p47-proceed button').isDisabled());
        }
        await select(field, value);
      }
      assert.equal(await lab.locator('.p47-form select').inputValue(), String(value));
      await click('最後へ');
      assert.equal(await tabs.nth(i).getAttribute('data-done'), 'true');
      await fits();
      if (key === 'stride' && i === 1) {
        await page.reload();
        await guided.waitFor();
        assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true');
        assert.equal(await lab.locator('.p47-form select').inputValue(), '3');
        assert.equal(await lab.locator('.p47-totals tbody tr td:first-of-type').textContent(), '―');
        assert.equal(await lab.locator('.p47-totals tbody tr td:nth-of-type(2)').textContent(), '5');
        await capture('guided');
        await select(field, 6);
        await click('最後へ');
        await waitForStorage();
        await page.reload();
        await guided.waitFor();
        assert.equal(await tabs.nth(i).getAttribute('data-done'), 'true');
        assert.match(await lab.locator('.p47-run-status').innerText(), /間隔 3 は確認済み.*間隔 6/);
      }
    }
    assert.equal(await page.locator('#py21-skip-step').innerText(), '次のステップへ');
    await click('まとめへ');
    assert.equal(await lab.locator('.p47-bar-group').count(), values.length);
    assert.ok(await lab.getByRole('button', { name: '解答を確認' }).isDisabled());
    const status = lab.locator('.p47-experiment-status');
    assert.equal(await status.textContent(), '実験条件 ' + values.length + ' / ' + values.length + '　考察 未回答');
    if (key === 'duplicates') {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 150 }, { persist: false }));
    }
    const options = lab.getByRole('radio');
    const wrong = (correct + 1) % 3;
    await options.first().focus();
    for (let k = 0; k < wrong; ++k) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.ok(await options.nth(wrong).isChecked());
    assert.ok(await result.isHidden());
    assert.match(await status.textContent(), /考察 選択中/);
    await page.keyboard.press('Enter');
    assert.equal(await result.getAttribute('data-correct'), 'false');
    assert.match(await status.textContent(), /考察 再挑戦/);
    await inView(result.locator('.p47-verdict:focus'));
    await page.keyboard.press('Tab');
    const retry = result.getByRole('button', { name: '選択肢に戻る' });
    assert.ok(await retry.evaluate(el => el === document.activeElement));
    const more = result.locator('details');
    assert.equal(await more.locator('summary').innerText(), '詳しい解説を読む');
    assert.equal(await result.locator('p').count(), 1);
    if (key === 'order') {
      assert.match(await result.innerText(), /どの2つを比べて/);
      assert.doesNotMatch(await result.innerText(), /直前と1回ずつ/);
      await waitForStorage();
      await page.reload();
      await result.waitFor();
      assert.equal(await result.getAttribute('data-correct'), 'false');
      await capture('hint');
    }
    assert.ok(!await more.evaluate(el => el.open));
    await more.locator('summary').press('Enter');
    await more.locator('p').waitFor();
    const explanation = await more.locator('p').innerText();
    await retry.press('Enter');
    assert.ok(await options.nth(wrong).evaluate(el => el === document.activeElement));
    for (let k = 0; k < Math.abs(correct - wrong); ++k) await page.keyboard.press(correct < wrong ? 'Shift+Tab' : 'Tab');
    await page.keyboard.press('Enter');
    assert.ok(await options.nth(correct).isChecked());
    assert.equal(await more.count(), 0);
    assert.ok(await result.isHidden());
    await page.keyboard.press('Enter');
    assert.equal(await result.getAttribute('data-correct'), 'true');
    assert.match(await status.textContent(), /考察 正解/);
    await inView(result.locator('.p47-verdict:focus'));
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'py21-skip-step');
    assert.match(await result.innerText(), /パイソン先輩/);
    assert.equal(await result.locator('p').innerText(), explanation);
    if (key === 'duplicates') assert.match(explanation, /12回、②で17回.*並び順も変わった.*とは言えない/);
    await result.locator('img').evaluate(img => img.decode());
    if (key === 'stride') {
      assert.deepEqual(await lab.locator('.p47-bar-line > span:last-child').allTextContents(), ['8回','5回','4回','9回']);
      await capture('recap');
    }
    await select('metric', ['find', 'stride', 'buckets'].includes(key) ? 'register' : 'write');
    if (key === 'find') assert.equal(await lab.locator('.p47-bar-line > span:last-child').nth(3).textContent(), '12件');
    if (key === 'duplicates') {
      assert.equal(await lab.locator('.p47-bar-line > span:last-child').last().textContent(), '16回');
      await fits();
      await capture('recap-narrow');
      await page.setViewportSize({ width: 1260, height: 850 });
      await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'light', textScale: 100 }, { persist: false }));
    }
    console.log('PASS 実験', key, values.length);
  }
  await page.reload();
  await result.waitFor();
  assert.equal(await result.getAttribute('data-correct'), 'true');
  await history.locator('summary').click();
  const records = history.locator('.p47-records li');
  await records.first().waitFor();
  assert.equal(await history.locator('.p47-bar-group').count(), 2);
  await records.nth(1).getByRole('checkbox').uncheck();
  assert.equal(await history.locator('.p47-bar-group').count(), 1);
  const random = records.filter({ hasText: 'ランダム' }).first();
  const array = await random.locator('.p47-record-values').textContent();
  await random.getByRole('button', { name: /再実験/ }).click();
  await lab.locator('.p47-mode').waitFor();
  assert.equal(await lab.locator('.p47-origin').textContent(), '入力　' + array);
  await click('最後へ');
  await history.locator('summary').click();
  assert.equal(await records.first().locator('.p47-record-values').textContent(), array);
  const size = await records.count();
  await records.first().getByText('削除', { exact: true }).click();
  await click('キャンセル');
  assert.equal(await records.count(), size);
  await records.first().getByText('削除', { exact: true }).click();
  await click('削除する');
  assert.equal(await records.count(), size - 1);
  await click('ソートの記録を全消去');
  await click('削除する');
  assert.equal(await records.count(), 0);
  await click('サーチ');
  assert.doesNotMatch(await history.locator('summary').innerText(), /　サーチ 0 /);
  await step('experiment-order');
  await result.waitFor();
  assert.equal(await guided.locator('[data-done=true]').count(), 3);
  await step('builtins');
  assert.equal(await getCode(), draft + '\n# retry');
  assert.ok(await mark.isVisible());
  console.log('PASS 20条件・考察6問の復元、記録の比較と再実験、削除後も確認状況と作業版を保持');

  // 第7節は実験の完了を前提にしない。予想・理由を実験の履歴とは別に復元する。
  const notebook = () => page.evaluate(() => localStorage.getItem('production-test.py47.experiments.v1'));
  await page.goto(lesson + '?question=' + id('case-search'));
  const original = await notebook();
  const studyTabs = page.locator('.p47-case [role=tab]');
  const choices = lab.getByRole('radio');
  const reaction = lab.locator('.p47-discussion');
  const outcome = lab.locator('.p47-case-results');
  const confirm = lab.getByRole('button', { name: '解答を確認', exact: true });
  for (const [key, answers, values] of [
    ['search', [0, 1, 1], [[8, 14], [27, 17]]],
    ['writes', [1, 0, 0], [[28, 8], [2, 8]]],
    ['scores', [1, 0, 2], [10, 1000001]]
  ]) {
    await step('case-' + key);
    await studyTabs.first().waitFor();
    assert.equal(await studyTabs.count(), 3);
    if (key === 'search') assert.match(await material.innerText(), /リニアサーチとハッシュサーチの2つ/);
    assert.ok(await studyTabs.nth(1).isDisabled());
    assert.ok(await page.locator('#py21-mark-read').isHidden());
    assert.equal(await page.locator('#py21-skip-step').innerText(), 'スキップして次へ');
    for (let i = 0; i < 3; ++i) {
      assert.ok(await confirm.isDisabled());
      assert.equal(await studyTabs.nth(i).getAttribute('aria-selected'), 'true');
      assert.ok(await outcome.isHidden());
      const wrong = (answers[i] + 1) % (i === 2 ? 3 : 2);
      await choices.nth(wrong).check();
      assert.ok(await outcome.isHidden());
      if (i === 0) {
        await page.reload();
        await choices.nth(wrong).waitFor();
        assert.ok(await choices.nth(wrong).isChecked());
        assert.ok(await outcome.isHidden());
      }
      await confirm.click();
      assert.equal(await reaction.getAttribute('data-correct'), 'false');
      assert.equal(await studyTabs.nth(i).getAttribute('data-done'), String(i !== 2));
      assert.equal(await reaction.locator('strong').last().innerText(), 'パイソン先輩');
      if (i < 2) {
        assert.ok(await studyTabs.nth(i + 1).isEnabled());
        if (key === 'scores') {
          assert.ok(await outcome.locator('.p47-case-values span').count() <= 10);
          assert.ok((await outcome.innerText()).includes(values[i].toLocaleString('ja-JP') + ' 個'));
        } else {
          assert.deepEqual(await outcome.locator('.p47-bar-line span:last-child:not(.p47-fill)').allTextContents(),
            values[i].map(n => n + '回'));
        }
      }
      await choices.nth(answers[i]).check();
      assert.ok(await outcome.isHidden());
      await confirm.click();
      assert.equal(await reaction.getAttribute('data-correct'), 'true');
      if (key === 'search' && i === 2) assert.match(await reaction.innerText(), /バイナリサーチ.*合計 10 回/);
      if (i === 1) {
        await capture('case-' + key);
        await fits();
        if (key === 'scores') {
          await page.setViewportSize({ width: 390, height: 840 });
          await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 150 }, { persist: false }));
          await fits();
          await capture('case-mobile');
          await page.setViewportSize({ width: 1360, height: 940 });
          await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'light', textScale: 100 }, { persist: false }));
        }
      }
      if (i === 0) {
        await studyTabs.first().press('ArrowRight');
        await page.keyboard.press('Enter');
      } else if (i === 1) await lab.locator('.p47-case-actions button').first().click();
    }
    assert.equal(await page.locator('#py21-skip-step').innerText(), '次のステップへ');
    await page.reload();
    await lab.locator('.p47-case-done').waitFor();
    if (key === 'scores') assert.match(await lab.locator('.p47-case-sample').innerText(), /101 個/);
    else {
      const recap = lab.locator('.p47-case-recap');
      if (key === 'search') {
        assert.match(await recap.innerText(), /① 1人を探すとき/);
        assert.match(await recap.innerText(), /② 3人を探すとき/);
      }
      const widths = await recap.locator('.p47-fill').evaluateAll(bars => bars.map(b => parseFloat(b.style.width)));
      const max = Math.max(...values.flat());
      assert.equal(widths.length, 4);
      values.flat().forEach((value, i) => assert.ok(Math.abs(widths[i] - value / max * 100) < .001));
    }
    assert.equal(await lab.locator('[data-done=true]').count(), 3);
    assert.ok(await choices.nth(answers[2]).isChecked());
    await choices.nth((answers[2] + 1) % 3).check();
    await confirm.click();
    await waitForStorage();
    await page.reload();
    await reaction.waitFor();
    assert.match(await reaction.innerText(), /前に正解済み.*今回は/);
    assert.equal(await lab.locator('[data-done=true]').count(), 3);
    await choices.nth(answers[2]).check();
    await confirm.click();
    assert.equal(await reaction.getAttribute('data-correct'), 'true');
    assert.equal(await notebook(), original);
    await fits();
  }
  assert.deepEqual(await page.locator('.course-step-score').allTextContents(), [...Array(6).fill('★1/1'), '✓3/3']);
  await step('overview');
  const matrix = lab.locator('.p47-method');
  await matrix.first().waitFor();
  assert.equal(await matrix.count(), 11);
  assert.equal(await matrix.locator('a').count(), 12);
  assert.equal(await matrix.locator('button').count(), 10);
  await lab.locator('.course-formula svg').first().waitFor();
  await fits();
  await capture('overview');
  await page.setViewportSize({ width: 390, height: 840 });
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 150 }, { persist: false }));
  await fits();
  await page.setViewportSize({ width: 1360, height: 940 });
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'light', textScale: 100 }, { persist: false }));
  const external = await matrix.locator('a').evaluateAll(links => links.map(a => a.href));
  for (const [j, method] of [[2, 'jump'], [3, 'hash'], [8, 'shell'], [9, 'merge'], [10, 'count']]) {
    for (const k of [0, 1]) {
      await matrix.nth(j).locator('button').nth(k).click();
      await page.waitForFunction(name => document.querySelector('#question-id').textContent === name, id(method + (k ? '-flow' : '-intro')));
      await step('overview');
    }
  }
  assert.equal(await notebook(), original);
  await step('case-search');
  await studyTabs.nth(1).click();
  await click('番号25で自由実験');
  await lab.locator('.p47-mode').waitFor();
  assert.equal(await lab.locator('select[name=target]').inputValue(), '25');
  assert.equal(await lab.locator('select[name=boxes]').inputValue(), '5');
  await step('case-writes');
  await studyTabs.first().click();
  await click('同じ配列で自由実験');
  await lab.locator('.p47-mode').waitFor();
  assert.equal(await lab.locator('select[name=type]').inputValue(), 'almost');
  assert.equal(await lab.locator('select[name=size]').inputValue(), '8');
  for (const href of external) {
    const question = new URL(href).searchParams.get('question');
    await page.goto(href);
    await page.waitForFunction(name => document.querySelector('#question-id')?.textContent === name, question);
  }
  await page.goto(editor + '?question=' + id('overview'));
  await matrix.first().waitFor();
  assert.match(await matrix.first().locator('a').last().getAttribute('href'), /production-test-py41/);
  await matrix.first().locator('a').last().click();
  await page.waitForFunction(() => document.querySelector('#question-id')?.textContent === 'demo-py41-step-882687aa');
  console.log('PASS 3ケース・予想6条件と理由3問・未確認と完了の復元・再実験・総まとめ11手法と22経路');
  await checkRecordProtection();
  assert.deepEqual(errors, []);
  console.log('PASS 全6例の実行・出力・★、下書きの再読込とエディタ版への引き継ぎ');
} finally {
  await browser.close();
  site.server?.close();
}
