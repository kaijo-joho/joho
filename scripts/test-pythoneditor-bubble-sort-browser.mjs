import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const safariEngine = process.env.PYTHONEDITOR_ENGINE === 'webkit';
const browser = safariEngine ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const site = process.env.PYTHONEDITOR_PUBLIC ? { url: 'https://joho.kaijo.ed.jp/tools/pythoneditor/' }
  : await createEditorServer({ isolate: false });
const page = await browser.newPage({ viewport: { width: 1200, height: 870 }, reducedMotion: 'no-preference' });
await page.route('**/*', route => route.request().method() === 'GET' ? route.continue() : route.abort());
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const demo = page.getByRole('region', { name: 'バブルソートの配列デモ' });
const bars = demo.locator('.bubble-demo__plot li');
const next = demo.locator('[data-next]');
const back = demo.getByRole('button', { name: '戻る', exact: true });
const stats = () => demo.locator('[data-stat]').evaluateAll(nodes => nodes.map(node => Number(node.textContent)));
const values = () => bars.evaluateAll(nodes => nodes.map(node => Number(node.dataset.value)));
const markers = demo.locator('.bubble-demo__marker:visible');
const positions = () => markers.evaluateAll(nodes =>
  Object.fromEntries(nodes.map(node => [node.dataset.marker, Number(node.style.gridColumnStart) - 1])));

try {
  await page.goto(site.url + 'lesson-test-py43.html?question=demo-py43-step-5c426f39');
  await demo.waitFor();
  assert.equal(await page.locator('#question-id').textContent(), 'demo-py43-step-5c426f39');
  assert.equal(await page.url(), site.url + 'lesson-test-py43.html');
  assert.deepEqual(await values(), [4, 1, 3, 2]);
  assert.deepEqual(await positions(), {});
  const heights = await demo.locator('.bubble-demo__fill').evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().height));
  assert.ok(heights[1] > 2 && heights[0] > heights[2] && heights[2] > heights[3] && heights[3] > heights[1]);
  assert.ok(Math.abs(heights[0] / heights[1] - 4) < .03);
  assert.ok(await back.isDisabled());

  await next.press('Enter');
  assert.deepEqual(await stats(), [1, 1, 0]);
  assert.deepEqual(await positions(), { i: 0, j: 2, 'j+1': 3 });
  assert.match(await demo.getByRole('status').textContent(), /i = 0、j = 2、j \+ 1 = 3/);
  assert.deepEqual(await demo.locator('[data-phase="compare"][data-value]').evaluateAll(nodes =>
    nodes.map(node => Number(node.dataset.value))), [3, 2]);
  const compareBars = demo.getByRole('listitem', { name: /比較対象/ });
  assert.equal(await compareBars.count(), 2);
  const rapid = await next.evaluate(button => {
    const root = button.closest('.bubble-demo');
    button.click();
    const animations = [...root.querySelectorAll('.bubble-demo__bar')].flatMap(bar =>
      bar.getAnimations().map(animation => [Number(bar.dataset.value), animation.effect.getKeyframes()[0].transform]));
    button.click();
    const bars = [...root.querySelectorAll('.bubble-demo__bar')];
    const columns = [...root.querySelectorAll('.bubble-demo__index')];
    const aligned = bars.every((bar, index) =>
      Math.abs(bar.getBoundingClientRect().left - columns[index].getBoundingClientRect().left) < 1);
    return { animations, aligned, remaining: bars.flatMap(bar => bar.getAnimations()).length };
  });
  assert.match(new Map(rapid.animations).get(2), /^translateX\([1-9]/);
  assert.match(new Map(rapid.animations).get(3), /^translateX\(-[1-9]/);
  assert.equal(rapid.aligned, true);
  assert.equal(rapid.remaining, 0);
  assert.deepEqual(await values(), [4, 1, 2, 3]);
  assert.deepEqual(await stats(), [3, 2, 1]);
  assert.deepEqual(await positions(), { i: 0, j: 1, 'j+1': 2 });

  await back.press('Enter');
  assert.deepEqual(await stats(), [2, 1, 1]);
  assert.equal(await demo.getByRole('listitem', { name: /交換直後/ }).count(), 2);
  await back.press('Enter');
  assert.deepEqual(await values(), [4, 1, 3, 2]);
  assert.deepEqual(await stats(), [1, 1, 0]);
  assert.deepEqual(await positions(), { i: 0, j: 2, 'j+1': 3 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const animationCount = await next.evaluate(button => {
    button.click();
    return [...button.closest('.bubble-demo').querySelectorAll('.bubble-demo__bar')]
      .flatMap(bar => bar.getAnimations()).length;
  });
  assert.equal(animationCount, 0);
  assert.deepEqual(await values(), [4, 1, 2, 3]);
  await next.press('Enter');
  assert.deepEqual(await positions(), { i: 0, j: 1, 'j+1': 2 });
  await back.press('Enter');
  assert.deepEqual(await positions(), { i: 0, j: 2, 'j+1': 3 });

  for (let turn = 0; turn < 3; turn++) await next.press('Enter');
  assert.deepEqual(await positions(), { i: 0, j: 0, 'j+1': 1 });
  const overlappingIndices = await markers.evaluateAll(nodes => Object.fromEntries(nodes.map(node => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return [node.dataset.marker, { center: x + width / 2, top: y, bottom: y + height }];
  })));
  assert.ok(Math.abs(overlappingIndices.i.center - overlappingIndices.j.center) < 1);
  assert.ok(overlappingIndices.i.top >= overlappingIndices.j.bottom);
  await next.press('Enter');
  await next.press('Enter');
  assert.deepEqual(await positions(), { i: 1, j: 2, 'j+1': 3 });
  await back.press('Enter');
  assert.deepEqual(await positions(), { i: 0, j: 0, 'j+1': 1 });

  await next.evaluate(button => {
    for (let turn = 0; turn < 14 && !button.disabled; turn++) button.click();
  });
  assert.deepEqual(await values(), [1, 2, 3, 4]);
  assert.deepEqual(await stats(), [12, 6, 4]);
  assert.deepEqual(await positions(), { i: 2, j: 2, 'j+1': 3 });
  assert.equal(await demo.locator('.bubble-demo__bar[data-sorted="true"]').count(), 4);
  assert.ok(await next.isDisabled());
  assert.equal(await next.textContent(), '完了');
  await back.click();
  assert.deepEqual(await stats(), [11, 6, 3]);
  await next.click();
  assert.deepEqual(await stats(), [12, 6, 4]);
  await demo.getByRole('button', { name: '最初から', exact: true }).click();
  assert.deepEqual(await values(), [4, 1, 3, 2]);
  assert.deepEqual(await stats(), [0, 0, 0]);
  assert.deepEqual(await positions(), {});

  await next.click();
  const flowchart = page.locator('#question-list button[data-question="demo-py43-step-882720b1"]');
  await flowchart.click();
  await page.getByRole('link', { name: /元の教材で.*操作する/ }).waitFor();
  await page.locator('#question-list button[data-question="demo-py43-step-5c426f39"]').click();
  await demo.waitFor();
  assert.deepEqual(await stats(), [1, 1, 0]);
  assert.deepEqual(await positions(), { i: 0, j: 2, 'j+1': 3 });

  await page.setViewportSize({ width: 390, height: 830 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 150 },
    { persist: false }));
  assert.equal(await page.locator('html').getAttribute('data-resolved-theme'), 'dark');
  await demo.getByRole('spinbutton', { name: '配列の長さ' }).fill('12');
  await demo.getByRole('button', { name: '新しい配列' }).click();
  const shuffled = await values();
  assert.equal(shuffled.length, 12);
  assert.equal(await demo.locator('.bubble-demo__bar[data-value="0"] .bubble-demo__fill')
    .evaluate(node => node.getBoundingClientRect().height), 2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await next.press('Enter');
  assert.deepEqual(await positions(), { i: 0, j: 10, 'j+1': 11 });
  assert.match(await demo.getByRole('status').textContent(), /i = 0、j = 10、j \+ 1 = 11/);
  assert.ok(await demo.locator('.bubble-demo__viewport').evaluate(node => node.scrollLeft > 0));
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ textScale: 100 }, { persist: false }));
  assert.equal(await demo.locator('.bubble-demo__viewport').evaluate(node => node.scrollWidth - node.clientWidth), 0);
  assert.ok(await markers.evaluateAll(nodes => nodes.every(node => {
    const { left, right } = node.firstElementChild.getBoundingClientRect();
    const column = Number(node.style.gridColumnStart) - 1;
    const label = node.parentElement.querySelectorAll('.bubble-demo__index')[column].getBoundingClientRect();
    return left >= label.left - 1 && right <= label.right + 1;
  })));
  assert.ok(await demo.getByRole('button').evaluateAll(nodes => nodes.every(node => node.offsetHeight >= 44)));
  await next.evaluate(button => {
    for (let turn = 0; turn < 132 && !button.disabled; turn++) button.click();
  });
  const inversions = shuffled.reduce((total, value, index) =>
    total + shuffled.slice(index + 1).filter(right => value > right).length, 0);
  assert.deepEqual(await values(), [...shuffled].sort((a, b) => a - b));
  assert.ok(await demo.locator('.bubble-demo__value').evaluateAll(nodes => nodes.every(node => {
    const label = node.getBoundingClientRect();
    const column = node.closest('li').getBoundingClientRect();
    return label.left >= column.left && label.right <= column.right &&
      getComputedStyle(node, '::after').position === 'absolute';
  })));
  assert.deepEqual(await stats(), [132, 66, inversions]);
  assert.deepEqual(errors, []);
  console.log('PASS py43: bars, index markers, swapping animation, exact rewind, fixed and random arrays, mobile and reduced motion');
} finally {
  await browser.close();
  if (site.server) await new Promise(resolve => site.server.close(resolve));
}
