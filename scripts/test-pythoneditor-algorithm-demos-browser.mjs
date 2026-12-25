import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const browser = process.env.PYTHONEDITOR_ENGINE === 'webkit' ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const site = process.env.PYTHONEDITOR_PUBLIC ? { url: 'https://joho.kaijo.ed.jp/tools/pythoneditor/' }
  : await createEditorServer({ isolate: false });
const context = await browser.newContext({ viewport: { width: 1200, height: 890 }, reducedMotion: 'reduce' });
await context.route('**/*', route => route.request().method() === 'GET' ? route.continue() : route.abort());
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));

const values = demo => demo.locator('.bubble-demo__plot li').evaluateAll(nodes =>
  nodes.map(node => node.dataset.value === undefined ? null : Number(node.dataset.value)));
const marks = demo => demo.locator('[data-marker]:visible').evaluateAll(nodes =>
  Object.fromEntries(nodes.map(node => [node.dataset.marker, Number(node.style.gridColumnStart) - 1])));
const stat = (demo, key) => demo.locator(`[data-stat="${key}"]`).textContent();
const barHeight = bar => bar.locator('.bubble-demo__fill').evaluate(node => node.getBoundingClientRect().height);
const next = demo => demo.locator('[data-next]');
const back = demo => demo.getByRole('button', { name: '戻る', exact: true });
const opened = [];

async function open(unit, name) {
  await page.goto(site.url + `lesson-test-${unit}.html`);
  const button = page.locator('#question-list button').filter({
    has: page.getByText('デモンストレーション', { exact: true })
  });
  const group = button.locator('xpath=ancestor::details');
  if (!await group.evaluate(node => node.open)) await group.locator('summary').click();
  await button.click();
  const demo = page.getByRole('region', { name: name + 'の配列デモ' });
  await demo.waitFor();
  const id = await button.getAttribute('data-question');
  opened.push({ unit, name, id });
  return demo;
}

async function advanceTo(demo, selector) {
  await next(demo).evaluate((button, selector) => {
    const root = button.closest('.bubble-demo');
    for (let turn = 0; turn < 300 && !button.disabled && !(selector && root.querySelector(selector)); turn += 1) {
      button.click();
    }
  }, selector);
  if (selector) assert.ok(await demo.locator(selector).first().isVisible());
  else assert.ok(await next(demo).isDisabled());
}

async function assertFinished(demo, expected) {
  await advanceTo(demo, null);
  assert.equal(await demo.getAttribute('data-result'), expected);
  const end = await demo.innerText();
  await back(demo).press('Enter');
  assert.ok(await next(demo).isEnabled());
  await next(demo).press('Enter');
  assert.equal(await demo.innerText(), end);
}

try {
  const linear = await open('py41', '線形探索');
  assert.ok(await page.getByText(/^初期配列で、まず45を探します/).isVisible());
  const original = await values(linear);
  await next(linear).press('Enter');
  assert.deepEqual(await marks(linear), { i: 0 });
  await assertFinished(linear, 'found');
  assert.equal(await stat(linear, 'compare'), '3');
  assert.match(await linear.locator('[data-found="true"]').getAttribute('aria-label'), /インデックス 2/);
  const target = linear.getByRole('spinbutton', { name: '探索値' });
  await target.fill('13.5');
  await target.press('Enter');
  assert.equal(await target.getAttribute('aria-invalid'), 'true');
  assert.equal(await stat(linear, 'target'), '45');
  await target.fill('13');
  await target.press('Enter');
  assert.equal(await target.getAttribute('aria-invalid'), null);
  assert.deepEqual(await values(linear), original);
  await assertFinished(linear, 'missing');
  assert.equal(await stat(linear, 'compare'), '7');
  assert.match(await linear.getByRole('status').textContent(), /x は -1/);

  const binary = await open('py42', '二分探索');
  assert.deepEqual(await marks(binary), { left: 0, right: 11 });
  await next(binary).press('Enter');
  assert.deepEqual(await marks(binary), { left: 0, mid: 5, right: 11 });
  await next(binary).press('Enter');
  assert.deepEqual(await marks(binary), { left: 6, mid: 5, right: 11 });
  assert.match(await binary.getByRole('status').textContent(), /中央の値 5 は探索値 6 より小さい/);
  assert.equal(await binary.locator('[data-outside="true"]').count(), 6);
  await back(binary).press('Enter');
  assert.equal(await binary.locator('[data-outside="true"]').count(), 0);
  await assertFinished(binary, 'found');
  assert.equal(await stat(binary, 'compare'), '3');
  assert.match(await binary.locator('[data-found="true"]').getAttribute('aria-label'), /インデックス 6/);
  await binary.getByRole('spinbutton', { name: '探索値' }).fill('12');
  await binary.getByRole('button', { name: 'この値で開始' }).click();
  await assertFinished(binary, 'missing');
  assert.equal(await stat(binary, 'compare'), '4');

  const selection = await open('py44', '選択ソート');
  await next(selection).press('Enter');
  assert.deepEqual(await marks(selection), { i: 0, min: 0 });
  await next(selection).press('Enter');
  assert.deepEqual(await marks(selection), { i: 0, j: 1, min: 0 });
  await advanceTo(selection, '.bubble-demo__bar[data-phase="swap"]');
  assert.deepEqual(await values(selection), [1, 7, 9, 5, 3]);
  await back(selection).press('Enter');
  assert.deepEqual(await values(selection), [3, 7, 9, 5, 1]);
  await assertFinished(selection, 'sorted');
  assert.deepEqual(await values(selection), [1, 3, 5, 7, 9]);
  assert.equal(await stat(selection, 'compare'), '10');
  assert.equal(await stat(selection, 'swap'), '4');

  const insertion = await open('py45', '挿入ソート');
  const gap = insertion.locator('.bubble-demo__bar--empty');
  const threeHeight = await barHeight(insertion.locator('[data-value="3"]'));
  const zeroHeight = await barHeight(insertion.locator('[data-value="0"]'));
  await next(insertion).press('Enter');
  assert.equal(await stat(insertion, 'held'), '3');
  assert.equal(await barHeight(gap), threeHeight);
  assert.deepEqual(await values(insertion), [5, null, 0, 1, 4, 2]);
  await next(insertion).press('Enter');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const movement = await next(insertion).evaluate(button => {
    button.click();
    const moved = button.closest('.bubble-demo').querySelector('.bubble-demo__bar[data-value="5"]');
    return moved.getAnimations()[0]?.effect.getKeyframes()[0].transform;
  });
  assert.match(movement, /^translateX\(-[1-9]/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await values(insertion), [null, 5, 0, 1, 4, 2]);
  assert.equal(await barHeight(gap), threeHeight);
  assert.equal(await stat(insertion, 'move'), '1');
  await back(insertion).press('Enter');
  assert.deepEqual(await values(insertion), [5, null, 0, 1, 4, 2]);
  assert.equal(await barHeight(gap), threeHeight);
  await next(insertion).press('Enter');
  await next(insertion).press('Enter');
  assert.equal(await gap.count(), 0);
  await advanceTo(insertion, '.bubble-demo__bar--empty');
  assert.equal(await stat(insertion, 'held'), '0');
  assert.equal(await barHeight(gap), zeroHeight);
  await assertFinished(insertion, 'sorted');
  assert.deepEqual(await values(insertion), [0, 1, 2, 3, 4, 5]);
  assert.equal(await stat(insertion, 'held'), '—');
  assert.equal(await stat(insertion, 'compare'), '12');
  assert.equal(await stat(insertion, 'move'), '9');

  const quick = await open('py46', 'クイックソート');
  await next(quick).press('Enter');
  assert.equal(await stat(quick, 'pivot'), '0');
  assert.deepEqual(await marks(quick), { left: 0, right: 4, pivot: 2 });
  await advanceTo(quick, '.bubble-demo__bar[data-phase="swap"]');
  assert.deepEqual(await values(quick), [0, 4, 3, 1, 2]);
  assert.equal(await stat(quick, 'pivot'), '0');
  assert.deepEqual(await marks(quick), { left: 0, right: 2, pivot: 0 });
  await advanceTo(quick, '.bubble-demo__partition:not([hidden])');
  assert.equal(await quick.locator('.bubble-demo__partition:visible').count(), 2);
  await assertFinished(quick, 'sorted');
  assert.equal(await stat(quick, 'compare'), '15');
  assert.equal(await stat(quick, 'swap'), '4');

  await page.setViewportSize({ width: 390, height: 830 });
  for (const { unit, name, id } of opened) {
    await page.goto(site.url + `production-test-${unit}.html?question=${id}`);
    const demo = page.getByRole('region', { name: name + 'の配列デモ' });
    await demo.waitFor();
    await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 150 }, { persist: false }));
    assert.equal(await page.locator('html').getAttribute('data-resolved-theme'), 'dark');
    await demo.getByRole('spinbutton', { name: '配列の長さ' }).fill('12');
    await demo.getByRole('button', { name: '新しい配列' }).click();
    const initial = await values(demo);
    assert.equal(initial.length, 12);
    const pickedHeight = unit === 'py45' ? await barHeight(demo.locator('.bubble-demo__bar').nth(1)) : null;
    await next(demo).click();
    if (unit === 'py45') assert.equal(await barHeight(demo.locator('.bubble-demo__bar--empty')), pickedHeight);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.ok(await demo.getByRole('button').evaluateAll(nodes => nodes.every(node => node.offsetHeight >= 44)));
    await page.evaluate(() => window.siteDisplaySettings.setPreferences({ textScale: 100 }, { persist: false }));
    const view = demo.locator('.bubble-demo__viewport');
    assert.equal(await view.evaluate(node => node.scrollWidth - node.clientWidth), 0, unit + ' 標準表示で12本');
    assert.ok(await demo.locator('[data-marker]:visible').evaluateAll(nodes => nodes.every(node => {
      const box = node.firstElementChild.getBoundingClientRect();
      const column = Number(node.style.gridColumnStart) - 1;
      const cell = node.parentElement.querySelectorAll('.bubble-demo__index')[column].getBoundingClientRect();
      const center = (cell.left + cell.right) / 2;
      const view = node.closest('.bubble-demo__viewport').getBoundingClientRect();
      return box.left <= center && center <= box.right && box.left >= view.left && box.right <= view.right;
    })));
    await page.evaluate(() => window.siteDisplaySettings.setPreferences({ textScale: 150 }, { persist: false }));
    if (unit === 'py42') {
      const search = demo.getByRole('spinbutton', { name: '探索値' });
      await search.fill('5');
      await search.press('Enter');
      await next(demo).click();
      await next(demo).click();
      assert.equal(await demo.getAttribute('data-result'), 'found');
      assert.equal(await stat(demo, 'compare'), '1');
      const found = await demo.evaluate(node => {
        const view = node.querySelector('.bubble-demo__viewport').getBoundingClientRect();
        const value = node.querySelector('[data-found="true"] .bubble-demo__value').getBoundingClientRect();
        const marker = node.querySelector('[data-marker="mid"] span').getBoundingClientRect();
        return [value, marker].every(box => box.left >= view.left - 1 && box.right <= view.right + 1);
      });
      assert.equal(found, true);
    }
    if (unit === 'py41' || unit === 'py42') {
      await advanceTo(demo, null);
      assert.deepEqual(await values(demo), initial);
    } else {
      await advanceTo(demo, null);
      assert.deepEqual(await values(demo), initial.slice().sort((a, b) => a - b));
    }
    console.log('PASS', unit, id);
  }
  for (const [unit, failedAsset, anchor, targets] of [
    ['py41', /\/course-bubble-sort\.css\?/, '#linear-flow-target', ['45', '13']],
    ['py42', /\/course-bubble-sort\.mjs\?/, '#binary-flow-target', ['6', '12']]
  ]) {
    await page.route(failedAsset, route => route.abort());
    const id = opened.find(entry => entry.unit === unit).id;
    await page.goto(site.url + `lesson-test-${unit}.html?question=${id}`);
    const status = page.getByText(/^棒のデモを読み込めませんでした。/);
    await status.waitFor();
    assert.ok((await status.textContent()).includes(`フローチャートで探索値に${targets[0]}または${targets[1]}`));
    assert.equal(await page.getByText(/^初期配列で/).count(), 0);
    const link = page.getByRole('link', { name: '元の教材のフローチャートで試す' });
    const url = new URL(await link.getAttribute('href'));
    assert.equal(url.pathname, `/${unit}.html`);
    assert.equal(url.hash, anchor);
    await page.unroute(failedAsset);
    await page.goto(url.href);

    const input = page.locator(anchor);
    const flowchart = input.locator('xpath=ancestor::*[@data-flowchart-demo]');
    assert.equal(await input.inputValue(), targets[0]);
    for (const [index, target] of targets.entries()) {
      await input.fill(target);
      await flowchart.getByRole('button', { name: 'この値で開始' }).click();
      const outcome = await flowchart.evaluate(node => {
        const next = node.querySelector('[data-flow-next]');
        for (let turn = 0; turn < 80 && !next.disabled; turn++) next.click();
        return node.dataset.flowResult;
      });
      assert.equal(outcome, index === 0 ? 'found' : 'missing');
    }
    console.log('PASS fallback', unit, anchor);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  if (site.server) await new Promise(resolve => site.server.close(resolve));
}
