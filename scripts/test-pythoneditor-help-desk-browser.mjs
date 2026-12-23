import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const engine = process.env.PYTHONEDITOR_ENGINE;
const browser = engine === 'webkit' ? await webkit.launch()
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const site = 'https://joho.kaijo.ed.jp';
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const narrowViewport = { width: 390, height: 600 };
const startNarrow = process.env.PYTHONEDITOR_HELP_NARROW === '1';
const context = await browser.newContext({ viewport: startNarrow ? narrowViewport : { width: 1440, height: 1000 } });
const posts = [], errors = [];
const publicReadback = process.env.PYTHONEDITOR_HELP_PUBLIC === '1';
let wrongGuideVersion = false;
await context.route('**/*', async route => {
  const request = route.request();
  if (request.method() === 'POST') {
    posts.push(new URL(request.url()).pathname);
    return route.abort();
  }
  const url = new URL(request.url());
  if (url.hostname === 'script.google.com') return route.fulfill({ body: 'School sign-in (test)' });
  if (publicReadback || url.origin !== site) return route.continue();
  const path = decodeURIComponent(url.pathname);
  const file = resolve(root, '.' + (path.endsWith('/') ? path + 'index.html' : path));
  if (!file.startsWith(root + sep) || !types[extname(file)]) return route.fulfill({ status: 404 });
  try {
    let body = await readFile(file);
    if (wrongGuideVersion && path === '/help-desk/preview/python-course-guide.mjs') {
      body = body.toString().replace('"guide_revision": 1', '"guide_revision": 2');
    }
    return route.fulfill({ contentType: types[extname(file)], body });
  } catch { return route.fulfill({ status: 404 }); }
});
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(15000);
const panel = page.locator('#operation-help');
const frame = panel.locator('iframe');
const help = panel.frameLocator('iframe');
const settings = page.locator('#settings-menu > summary');
const draft = '# テスト用の下書き\nprint(3)';
const openHelp = async () => {
  await settings.click();
  await page.getByRole('button', { name: '使い方・ヘルプデスク' }).click();
};
const article = '確認テストを始める・保存する・提出する';
const search = help.getByRole('searchbox');

try {
  await page.goto(site + '/tools/pythoneditor/production-test-py21.html?question=demo-py21-if');
  await page.waitForFunction(() => document.body.dataset.courseView === 'question' &&
    document.querySelector('#question-id').textContent === 'demo-py21-if');
  const codeField = page.locator('#code-cell .CodeMirror');
  await codeField.waitFor();
  await codeField.evaluate((element, value) => element.CodeMirror.setValue(value), draft);
  await openHelp();
  await help.getByRole('heading', { name: 'Python講座のヘルプ（検証版）' }).waitFor({ state: 'attached' });
  const embedURL = new URL(await frame.getAttribute('src'));
  assert.deepEqual([...embedURL.searchParams], [
    ['app', 'pythoneditor'], ['mode', 'course'], ['appVersion', '0.1.2 BETA'], ['guideRevision', '1']
  ]);
  assert.match(embedURL.hash, /^#[0-9a-f]{32}$/);
  assert.equal(await search.evaluate(() => document.referrer), '');
  assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 120 }, { persist: false }));
  await help.locator('html[data-theme="dark"]').waitFor({ state: 'attached' });
  assert.equal(await search.evaluate(() => document.documentElement.style.getPropertyValue('--site-text-scale')), '1.2');
  console.log('PASS course guide and inherited appearance; only the public guide descriptor crosses the frame boundary');

  await search.fill('確認テスト');
  await search.press('Enter');
  await help.getByRole('button', { name: article, exact: true }).click();
  await help.getByText(/途中の回答をクラウドに保存/).first().waitFor();
  await panel.locator('[data-help-minimize]').click();
  assert.equal(await frame.isHidden(), true);
  await panel.locator('[data-help-minimize]').click();
  await help.getByText(/途中の回答をクラウドに保存/).first().waitFor();
  await panel.getByRole('button', { name: 'このアプリについて', exact: true }).click();
  await panel.getByText(/Python講座 0.1.2 BETA・本番前検証版/).waitFor();
  await panel.getByRole('button', { name: 'ヘルプ', exact: true }).click();
  await help.getByText(/途中の回答をクラウドに保存/).first().waitFor();
  assert.equal(await frame.getAttribute('src'), embedURL.href);

  if (!startNarrow) await page.setViewportSize(narrowViewport);
  await page.waitForFunction(() => {
    const help = document.querySelector('#operation-help');
    const { left, right, bottom } = help.getBoundingClientRect();
    return help.dataset.compact === 'true' && left >= 0 && right <= innerWidth && bottom <= innerHeight;
  });
  await search.waitFor();
  assert.ok((await frame.boundingBox()).height >= 105);
  await search.fill('保存');
  await search.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement.matches('#settings-menu > summary'));
  await openHelp();
  assert.equal(await search.inputValue(), '保存');
  assert.equal(await codeField.evaluate(element => element.CodeMirror.getValue()), draft);
  console.log('PASS article and unfinished search survive minimize, close, view switch and reopen; Escape restores focus');

  await search.fill('senpai-help-test-no-matching-entry');
  await search.press('Enter');
  await help.getByRole('button', { name: '相談へ進む', exact: true }).click();
  const schoolLink = help.getByRole('link', { name: '相談へ進む', exact: true });
  const schoolURL = new URL(engine === 'webkit' ? await help.locator('#school-access-url').inputValue() : await schoolLink.getAttribute('href'));
  assert.equal(schoolURL.hostname, 'script.google.com');
  assert.deepEqual([...schoolURL.searchParams], [['app', 'pythoneditor']]);
  if (engine !== 'webkit') {
    const [popup] = await Promise.all([
      context.waitForEvent('page'), startNarrow ? schoolLink.click() : schoolLink.press('Enter')
    ]);
    await popup.waitForURL(schoolURL.href);
    await popup.close();
  }
  assert.deepEqual(posts, []);
  console.log('PASS school consultation uses the existing separate-tab entry or Safari copy guidance');

  if (!publicReadback) {
    wrongGuideVersion = true;
    await page.reload();
    await openHelp();
    await panel.getByText('この版のヘルプを読み込めませんでした。').waitFor();
    const fallback = panel.locator('.senpai-help-notice a');
    const [standalone] = await Promise.all([context.waitForEvent('page'), fallback.click()]);
    await standalone.getByRole('heading', { name: 'Python講座のヘルプ', exact: true }).waitFor();
    assert.equal(new URL(standalone.url()).searchParams.get('mode'), 'course');
    await standalone.close();
    wrongGuideVersion = false;
    await panel.getByRole('button', { name: '再試行' }).click();
    await help.getByRole('heading', { name: 'Python講座のヘルプ（検証版）' }).waitFor({ state: 'attached' });
    assert.ok(await frame.isVisible());
    console.log('PASS version mismatch, independent guide, and retry');
  }

  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
