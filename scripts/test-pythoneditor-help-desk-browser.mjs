import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { studyGuideInterval } from '../tools/pythoneditor/course-study-guidance.mjs';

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
    return route.fulfill({ contentType: types[extname(file)], body: await readFile(file) });
  } catch { return route.fulfill({ status: 404 }); }
});
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(15000);
const panel = page.locator('#operation-help');
const chat = panel.getByRole('log');
const desk = chat.locator('[data-speaker="desk"]');
const draft = '# テスト用の下書き\nprint(3)';
const openHelp = () => page.getByRole('button', { name: 'ヘルプデスク', exact: true }).click();
const article = '確認テストを始める・保存する・提出する';
const search = panel.getByRole('searchbox', { name: '使い方を検索' });
const history = panel.getByRole('button', { name: '会話履歴に戻る', exact: true });
const newConversation = panel.getByRole('button', { name: '新しい会話', exact: true });
const recentConversation = panel.getByRole('button', { name: '直近の会話に戻る', exact: true });

try {
  await page.goto(site + '/tools/pythoneditor/production-test-py21.html?question=demo-py21-if');
  await page.waitForFunction(() => document.body.dataset.courseView === 'question' &&
    document.querySelector('#question-id').textContent === 'demo-py21-if');
  const codeField = page.locator('#code-cell .CodeMirror');
  await codeField.waitFor();
  await codeField.evaluate((element, value) => element.CodeMirror.setValue(value), draft);
  await panel.locator('.senpai-transcript').evaluate(transcript => {
    const steps = transcript.choiceSteps = [];
    const observer = new MutationObserver(() => {
      const items = [...transcript.querySelectorAll('.help-chat-choices :is(button, a[href])')];
      if (!items.length) return;
      const shown = items.filter(item => !item.hidden).length;
      if (shown !== steps.at(-1)) steps.push(shown);
      if (shown === items.length) observer.disconnect();
    });
    observer.observe(transcript, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  });
  const opened = Date.now();
  await openHelp();
  const typing = desk.getByRole('status', { name: '入力中…' });
  await typing.waitFor();
  const dots = typing.locator('.help-chat-typing-dots > span');
  assert.equal(await dots.count(), 3);
  assert.deepEqual(await dots.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).animationDelay)), ['0s', '0.12s', '0.24s']);
  const introduction = 'Python講座の使い方を案内します。困っていることを選ぶか、下の欄で操作を探してください。';
  const writing = desk.locator('.senpai-message-body[aria-busy="true"]');
  await writing.waitFor();
  const partial = await writing.locator('p').textContent();
  assert.ok(partial.length > 0 && partial.length < introduction.length && introduction.startsWith(partial));
  assert.equal(await chat.getByRole('group', { name: '選択肢' }).count(), 0);
  await desk.getByText(introduction, { exact: true }).waitFor();
  assert.ok(Date.now() - opened >= 1950);
  assert.equal(await panel.locator('iframe').count(), 0);
  const avatar = desk.getByRole('img', { includeHidden: true });
  // 装飾画像は空の代替テキストにし、吹き出しの名前を読み上げる。
  assert.equal(await avatar.count(), 0);
  assert.equal(await desk.locator('img').getAttribute('alt'), '');
  await page.waitForFunction(() => {
    const image = document.querySelector('.senpai-transcript [data-speaker="desk"] img');
    return image?.complete && image.naturalWidth === 192;
  });
  await page.evaluate(() => window.siteDisplaySettings.setPreferences({ theme: 'dark', textScale: 120 }, { persist: false }));
  await page.locator('html[data-resolved-theme="dark"]').waitFor({ state: 'attached' });
  assert.equal(await search.evaluate(() => document.documentElement.style.getPropertyValue('--site-text-scale')), '1.2');
  console.log('PASS shared transcript, robot avatar, minimum typing time, dark theme and enlarged text');

  const standalone = panel.locator('.tool-help__header').getByRole('link', { name: 'ヘルプを別タブで開く', exact: true });
  assert.equal(await standalone.getAttribute('href'), 'https://joho.kaijo.ed.jp/help-desk/preview/?app=pythoneditor&mode=course');
  assert.equal(await standalone.getAttribute('target'), '_blank');
  assert.equal(await standalone.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await chat.getByRole('link', { name: 'ヘルプを別タブで開く', exact: true }).count(), 0);

  const lastChoice = '先生に相談したい';
  await chat.getByRole('button', { name: lastChoice, exact: true }).waitFor();
  await page.waitForFunction(label => {
    const content = document.querySelector('#operation-help .tool-help__content');
    const button = [...content.querySelectorAll('.help-chat-choices button')].find(item => item.textContent === label);
    const bounds = content.getBoundingClientRect();
    const choice = button?.getBoundingClientRect();
    return choice?.height > 0 && choice.top >= bounds.top && choice.bottom <= bounds.bottom + 1;
  }, lastChoice);
  const { counts, total } = await chat.evaluate(transcript => ({
    counts: transcript.choiceSteps, total: transcript.querySelectorAll('.help-chat-choices :is(button, a[href])').length
  }));
  assert.ok(total > 1);
  assert.deepEqual(counts, Array.from({ length: total }, (_, index) => index + 1));

  if (engine !== 'webkit') {
    const [popup] = await Promise.all([context.waitForEvent('page'), standalone.click()]);
    await popup.waitForURL(await standalone.getAttribute('href'));
    await popup.close();
    await chat.getByRole('button', { name: lastChoice, exact: true }).waitFor();
  }

  const firstChoice = chat.getByRole('button', { name: '確認テストの使い方を知りたい', exact: true });
  assert.equal(await firstChoice.evaluate(choice => choice.closest('.help-chat-choices') !== null &&
    choice.closest('.senpai-message') === null), true);
  assert.equal(await chat.locator('[data-speaker="student"]').count(), 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await search.fill('確認テスト');
  await search.press('Enter');
  await desk.getByRole('status', { name: '入力中…' }).waitFor();
  assert.equal(await desk.locator('.help-chat-typing-dots > span').first().evaluate(dot => getComputedStyle(dot).animationName), 'none');
  await chat.getByRole('button', { name: article, exact: true }).click();
  assert.equal(await chat.getByRole('button', { name: article, exact: true }).count(), 0);
  assert.equal(await chat.locator('[data-speaker="student"]').getByText(article, { exact: true }).count(), 1);
  const steps = desk.getByText(/途中の回答をクラウドに保存/).first();
  await steps.waitFor();
  await panel.locator('[data-help-minimize]').click();
  assert.equal(await search.isHidden(), true);
  await panel.locator('[data-help-minimize]').click();
  await steps.waitFor();
  await search.fill('保存');
  assert.ok(await history.evaluate(button => {
    const title = button.nextElementSibling?.querySelector('.tool-help__heading-text');
    const back = button.getBoundingClientRect();
    const heading = title?.getBoundingClientRect();
    return title?.textContent === '相談' && button.textContent === '‹' && back.width >= 44 &&
      back.right <= heading.left + 1 && back.top <= heading.top && back.bottom >= heading.bottom;
  }));
  await history.press('Enter');
  await panel.getByRole('heading', { name: '会話履歴', exact: true }).waitFor();
  await panel.locator('.senpai-archive-list > button').first().waitFor();
  assert.equal(await history.count(), 0);
  assert.equal(await search.isHidden(), true);
  await panel.getByRole('link', { name: '先生への相談履歴を開く' }).waitFor();
  assert.equal(await newConversation.locator('svg[data-joho-icon="new"]').count(), 1);
  const layout = await panel.locator('#senpai-history').evaluate(section => {
    const actions = section.querySelector('.senpai-conversation-actions');
    const [start, recent] = [...actions.children].map(button => button.getBoundingClientRect());
    const divider = section.querySelector('hr').getBoundingClientRect();
    const list = section.querySelector('.senpai-archive-list').getBoundingClientRect();
    return {
      stacked: start.bottom < recent.top && recent.bottom < divider.top && divider.bottom < list.top,
      prominent: start.height >= 52 && start.height > recent.height &&
        Math.abs(start.width - actions.getBoundingClientRect().width) < 1,
      visibleLine: divider.height >= 1
    };
  });
  assert.deepEqual(layout, { stacked: true, prominent: true, visibleLine: true });
  await recentConversation.press('Enter');
  assert.equal(await search.inputValue(), '保存');
  await page.waitForFunction(() => document.activeElement.getAttribute('aria-label') === '使い方を検索');
  await history.click();
  await panel.locator('.tool-help__content').press('Escape');
  await steps.waitFor();
  console.log('PASS history chevron, full-width new conversation and recent-conversation actions, divider and keyboard return');

  if (!startNarrow) await page.setViewportSize(narrowViewport);
  await page.waitForFunction(() => {
    const help = document.querySelector('#operation-help');
    const { left, right, bottom } = help.getBoundingClientRect();
    return help.dataset.compact === 'true' && left >= 0 && right <= innerWidth && bottom <= innerHeight;
  });
  const before = await panel.locator('.tool-help__content').boundingBox();
  assert.ok(before.height >= 105);
  assert.equal(await search.evaluate(input => {
    const button = input.closest('.help-chat-composer').querySelector('button').getBoundingClientRect();
    const frame = input.closest('.senpai-window').getBoundingClientRect();
    return button.right < frame.right - 8 && button.bottom < frame.bottom - 8;
  }), true);
  await search.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement.matches('#help-button'));
  await openHelp();
  assert.equal(await search.inputValue(), '保存');
  assert.equal(await codeField.evaluate(element => element.CodeMirror.getValue()), draft);
  console.log('PASS search draft and prior guidance through history, minimize and reopen; footer clears resize edges');

  await search.fill('senpai-help-test-no-matching-entry');
  await search.press('Enter');
  await desk.getByText(/該当する案内が見つかりませんでした/).waitFor();
  await chat.getByRole('button', { name: '先生に相談したい', exact: true }).click();
  const schoolLink = chat.getByRole('link', { name: '先生への相談へ進む', exact: true });
  const schoolURL = new URL(await schoolLink.getAttribute('href'));
  assert.equal(schoolURL.hostname, 'script.google.com');
  assert.deepEqual([...schoolURL.searchParams], [['app', 'pythoneditor']]);
  assert.equal(await schoolLink.getAttribute('rel'), 'noopener noreferrer');
  if (engine !== 'webkit') {
    const [popup] = await Promise.all([context.waitForEvent('page'), schoolLink.click()]);
    await popup.waitForURL(schoolURL.href);
    await popup.close();
  }
  assert.deepEqual(posts, []);
  console.log('PASS teacher connection receives only the approved app identifier; no form or consultation submitted');

  const savedConversation = panel.locator('.senpai-archive-list').getByRole('button', { name: /使い方の相談.*確認テスト/ });
  await history.click();
  assert.equal(await savedConversation.getAttribute('aria-current'), 'true');
  await newConversation.click();
  await chat.getByText('何を確認したいですか？', { exact: true }).waitFor();
  assert.equal(await chat.getByText(article, { exact: true }).count(), 0);
  await history.click();
  await savedConversation.waitFor();
  assert.equal(await panel.locator('.senpai-archive-list > button').count(), 1);
  await recentConversation.click();
  await chat.getByText('先生に相談したい', { exact: true }).waitFor();
  await search.fill('クラウド保存');
  await search.press('Enter');
  await chat.locator('[data-speaker="student"]').getByText('クラウド保存', { exact: true }).waitFor();
  await chat.getByRole('group', { name: '選択肢' }).waitFor();
  await history.click();
  await panel.locator('.senpai-archive-list > button').last().waitFor();
  assert.equal(await panel.locator('.senpai-archive-list > button').count(), 1);
  assert.equal(await savedConversation.getAttribute('aria-current'), 'true');
  console.log('PASS new conversation, switch back, continue in the same saved conversation');

  const url = page.url();
  await page.reload();
  await page.locator('.senpai-resident > button').waitFor();
  await page.locator('#topbar #help-button').click();
  await history.click();
  await recentConversation.click();
  await chat.getByText('先生に相談したい', { exact: true }).waitFor();
  await chat.locator('[data-speaker="student"]').getByText('クラウド保存', { exact: true }).waitFor();
  const otherTab = await context.newPage();
  await otherTab.goto(url);
  await otherTab.locator('.senpai-resident > button').waitFor();
  await otherTab.locator('#topbar #help-button').click();
  await otherTab.locator('#operation-help').getByRole('button', { name: '会話履歴に戻る', exact: true }).click();
  await otherTab.getByText('まだ会話の記録がありません。').waitFor();
  await otherTab.close();
  const [openedTab] = await Promise.all([
    context.waitForEvent('page'),
    page.evaluate(address => { window.open(address, '_blank'); }, url)
  ]);
  await openedTab.locator('#topbar #help-button').click();
  await openedTab.locator('#operation-help').getByRole('button', { name: '会話履歴に戻る', exact: true }).click();
  await openedTab.getByText('まだ会話の記録がありません。').waitFor();
  await openedTab.close();
  console.log('PASS unsigned conversation history survives reload and stays in its original tab');

  await history.click();
  await newConversation.click();
  await chat.getByRole('button', { name: 'ヘルプデスクで使い方を調べたい', exact: true }).click();
  await chat.getByRole('button', { name: '先生に相談したい', exact: true }).click();
  await history.click();
  await newConversation.click();
  await chat.getByText('何を確認したいですか？', { exact: true }).waitFor();
  await history.click();
  await panel.locator('.senpai-archive-list').getByRole('button', { name: /ヘルプデスクで使い方を調べたい/ }).click();
  await chat.getByText(/学校アカウントで相談フォームを開けます/).waitFor();
  console.log('PASS a reply still reaches its original conversation after switching');

  const learner = await context.newPage();
  learner.on('pageerror', error => errors.push(error.message));
  await learner.setViewportSize({ width: 1440, height: 900 });
  await learner.clock.install();
  await learner.goto(site + '/tools/pythoneditor/production-test-py21.html?question=demo-py21-if');
  await learner.bringToFront();
  const tip = learner.locator('#senpai-callout-tip');
  const nextTip = learner.getByRole('button', { name: '次の案内を表示', exact: true });
  const tipStatus = learner.locator('#senpai-callout-content [role="status"]');
  const waitForTip = phrase => learner.waitForFunction(value => {
    const tip = document.querySelector('#senpai-callout-tip');
    return tip?.textContent.includes(value) && !tip.querySelector('[aria-busy="true"]');
  }, phrase);
  const elapse = () => learner.clock.fastForward(studyGuideInterval + 250);
  await waitForTip('age = 16');
  const firstTip = await tip.textContent();
  await elapse();
  await waitForTip('「<」は、JISキーボード');
  assert.match(await tip.textContent(), /Shift を押しながら 「,／ね」キー/);
  assert.equal(await tipStatus.textContent(), firstTip);
  await elapse();
  await waitForTip('条件が成り立つ場合');
  await elapse();
  await waitForTip('結果になるか一度予想');
  const fourthTip = await tip.textContent();
  assert.notEqual(fourthTip, firstTip);

  await learner.getByRole('button', { name: 'パイソン先輩の案内を縮める', exact: true }).click();
  await elapse();
  assert.equal(await tip.textContent(), fourthTip);
  await learner.getByRole('button', { name: 'パイソン先輩の案内を表示', exact: true }).press('Enter');
  await learner.mouse.move(2, 2);
  await waitForTip(fourthTip);
  await elapse();
  assert.equal(await tip.textContent(), fourthTip);
  await learner.locator('#question-title').focus();
  await elapse();
  await waitForTip('age = 16');

  await learner.locator('#question-list').getByRole('button', { name: /条件分岐の流れ/ }).click();
  await waitForTip('「条件分岐の流れ」の解説');
  await learner.getByRole('button', { name: 'パイソン先輩の案内を縮める', exact: true }).click();
  await learner.locator('#course-tabs').getByRole('tab', { name: /確認テスト/ }).first().click();
  const newGuide = learner.getByRole('button', { name: 'パイソン先輩の新しい案内を表示', exact: true });
  assert.equal(await newGuide.locator('.senpai-callout-new').innerText(), '新着');
  await newGuide.click();
  await waitForTip('学校アカウント');
  const restrictedTip = await tip.textContent();
  assert.equal(await nextTip.count(), 0);
  await elapse();
  assert.equal(await tip.textContent(), restrictedTip);

  await learner.goto(site + '/tools/pythoneditor/production-test-py21.html?question=demo-py21-operators');
  const tableCode = learner.locator('#py21-lesson-material table tt').first();
  assert.match(await tableCode.evaluate(node => getComputedStyle(node).fontFamily), /Roboto Mono/);
  await learner.goto(site + '/tools/pythoneditor/production-test-py21.html?question=demo-py21-lottery');
  const inlineCode = learner.locator('#py21-lesson-material p :is(tt,code)').filter({ hasText: 'import random' }).first();
  const sampleCode = learner.locator('#py21-lesson-material pre.python code').first();
  assert.equal(await inlineCode.evaluate(node => getComputedStyle(node).fontFamily),
    await sampleCode.evaluate(node => getComputedStyle(node).fontFamily));
  assert.ok(await learner.evaluate(async () =>
    (await document.fonts.load('16px "Roboto Mono"', 'import random')).some(face => face.status === 'loaded')));
  await waitForTip('「くじびき」の見本');
  await nextTip.press('Enter');
  await waitForTip('「.／る」キー');
  assert.match(await tip.textContent(), /「>」.*Shift を押しながら/);

  await learner.goto(site + '/tools/pythoneditor/production-test-py21.html?question=demo-py21-less');
  await waitForTip('「比較演算子1」の見本');
  await learner.setViewportSize(narrowViewport);
  assert.equal(await nextTip.textContent(), '→');
  assert.ok((await nextTip.boundingBox()).width >= 44);
  await nextTip.press('Enter');
  const writingTip = tip.locator('[aria-busy="true"]');
  await writingTip.waitFor();
  const partialTip = await tip.textContent();
  const fullTip = await tip.getAttribute('data-full-text');
  const writingHeight = (await tip.boundingBox()).height;
  assert.ok(partialTip && partialTip.length < fullTip.length && fullTip.startsWith(partialTip));
  await waitForTip('「,／ね」キー');
  assert.ok(Math.abs((await tip.boundingBox()).height - writingHeight) < 1);
  assert.equal(await tipStatus.textContent(), await tip.textContent());
  const keyGuide = learner.getByRole('button', { name: 'キーの位置を見る', exact: true });
  await keyGuide.click();
  const diagram = learner.locator('#operation-help .senpai-keyboard-diagram');
  await diagram.locator('[data-key="comma"][data-highlight="press"]').waitFor();
  await diagram.locator('[data-key="shift"][data-highlight="hold"]').waitFor();
  assert.equal(await tip.isHidden(), true);
  await learner.locator('#operation-help [data-help-close]').click();
  await learner.waitForFunction(() => document.activeElement.textContent === 'キーの位置を見る');
  await learner.emulateMedia({ reducedMotion: 'reduce' });
  await nextTip.press('Enter');
  assert.equal(await tip.textContent(), await tip.getAttribute('data-full-text'));
  assert.equal(await writingTip.count(), 0);
  await learner.emulateMedia({ reducedMotion: 'no-preference' });
  await nextTip.press('Enter');
  await nextTip.press('Enter');
  await waitForTip('「比較演算子1」の見本');
  await learner.clock.fastForward(1800);
  await waitForTip('「比較演算子1」の見本');

  await learner.goto(site + '/tools/pythoneditor/production-test-py24.html');
  await waitForTip('「for文とは」の解説');
  await elapse();
  await waitForTip('「:」は、JISキーボード');
  await elapse();
  await waitForTip('最初に使う値');
  await learner.close();
  assert.deepEqual(posts, []);
  assert.deepEqual(errors, []);
  console.log('PASS inline fonts, timed and manual tips, typing and reduced motion, contextual JIS diagram, and quiz notice');
} finally {
  await browser.close();
}
