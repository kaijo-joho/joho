import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createEditorServer } from './serve-pythoneditor.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const safariEngine = process.env.PYTHONEDITOR_ENGINE === 'webkit';
const browser = safariEngine ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const site = await createEditorServer({ isolate: false });
const page = await browser.newPage({ viewport: { width: 1200, height: 870 }, reducedMotion: 'no-preference' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const demo = page.getByRole('region', { name: 'バブルソートの配列デモ' });
const bars = demo.locator('.bubble-demo__plot li');
const next = demo.locator('[data-next]');
const back = demo.getByRole('button', { name: '戻る', exact: true });
const stats = () => demo.locator('[data-stat]').evaluateAll(nodes => nodes.map(node => Number(node.textContent)));
const values = () => bars.evaluateAll(nodes => nodes.map(node => Number(node.dataset.value)));

try {
  await page.goto(site.url + 'lesson-test-py43.html?question=demo-py43-step-5c426f39');
  await demo.waitFor();
  assert.equal(await page.locator('#question-id').textContent(), 'demo-py43-step-5c426f39');
  assert.equal(await page.url(), site.url + 'lesson-test-py43.html');
  assert.deepEqual(await values(), [4, 1, 3, 2]);
  const heights = await demo.locator('.bubble-demo__fill').evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().height));
  assert.ok(heights[1] > 2 && heights[0] > heights[2] && heights[2] > heights[3] && heights[3] > heights[1]);
  assert.ok(Math.abs(heights[0] / heights[1] - 4) < .03);
  assert.ok(await back.isDisabled());

  await next.press('Enter');
  assert.deepEqual(await stats(), [1, 1, 0]);
  assert.deepEqual(await demo.locator('[data-phase="compare"][data-value]').evaluateAll(nodes =>
    nodes.map(node => Number(node.dataset.value))), [3, 2]);
  const animations = await next.evaluate(button => {
    button.click();
    return [...button.closest('.bubble-demo').querySelectorAll('.bubble-demo__bar')].flatMap(bar =>
      bar.getAnimations().map(animation => [Number(bar.dataset.value), animation.effect.getKeyframes()[0].transform]));
  });
  assert.deepEqual(await values(), [4, 1, 2, 3]);
  assert.deepEqual(await stats(), [2, 1, 1]);
  assert.match(new Map(animations).get(2), /^translateX\([1-9]/);
  assert.match(new Map(animations).get(3), /^translateX\(-[1-9]/);

  await back.press('Enter');
  assert.deepEqual(await values(), [4, 1, 3, 2]);
  assert.deepEqual(await stats(), [1, 1, 0]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  await next.press('Enter');
  assert.equal(await bars.evaluateAll(nodes => nodes.flatMap(node => node.getAnimations()).length), 0);
  assert.deepEqual(await values(), [4, 1, 2, 3]);
  await next.evaluate(button => {
    for (let turn = 0; turn < 14 && !button.disabled; turn++) button.click();
  });
  assert.deepEqual(await values(), [1, 2, 3, 4]);
  assert.deepEqual(await stats(), [12, 6, 4]);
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

  await next.click();
  const flowchart = page.locator('#question-list button[data-question="demo-py43-step-882720b1"]');
  await flowchart.click();
  await page.getByRole('link', { name: /元の教材で.*操作する/ }).waitFor();
  await page.locator('#question-list button[data-question="demo-py43-step-5c426f39"]').click();
  await demo.waitFor();
  assert.deepEqual(await stats(), [1, 1, 0]);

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
  assert.ok(await demo.locator('.bubble-demo__viewport').evaluate(node => node.scrollLeft > 0));
  assert.ok(await demo.getByRole('button').evaluateAll(nodes => nodes.every(node => node.offsetHeight >= 44)));
  await next.evaluate(button => {
    for (let turn = 0; turn < 132 && !button.disabled; turn++) button.click();
  });
  const inversions = shuffled.reduce((total, value, index) =>
    total + shuffled.slice(index + 1).filter(right => value > right).length, 0);
  assert.deepEqual(await values(), [...shuffled].sort((a, b) => a - b));
  assert.deepEqual(await stats(), [132, 66, inversions]);
  assert.deepEqual(errors, []);
  console.log('PASS py43: proportional bars, swapping animation, exact rewind, fixed and random arrays, mobile and reduced motion');
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
