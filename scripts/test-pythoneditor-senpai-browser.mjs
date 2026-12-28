import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createEditorServer } from './serve-pythoneditor.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const mode = process.env.PYTHONEDITOR_ENGINE;
const browser = mode === 'webkit' ? await webkit.launch() : await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
});
const site = await createEditorServer({ isolate: false });
const base = site.url;
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark' });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [], externalPosts = [];
page.on('pageerror', error => errors.push(error.message));
await context.route('**/*', async route => {
  const request = route.request();
  if (request.method() === 'POST') {
    externalPosts.push(new URL(request.url()).hostname);
    return route.abort();
  }
  if (process.env.PYTHONEDITOR_PYODIDE_CACHE) {
    const path = new URL(request.url()).pathname;
    const asset = /^\/pyodide\/v[^/]+\/full\/([a-zA-Z0-9_.-]+)$/.exec(path)?.[1];
    if (asset && new URL(request.url()).hostname === 'cdn.jsdelivr.net') {
      const body = await readFile(join(process.env.PYTHONEDITOR_PYODIDE_CACHE, asset));
      const type = asset.endsWith('.wasm') ? 'application/wasm' : asset.endsWith('.json') ? 'application/json'
        : /\.m?js$/.test(asset) ? 'text/javascript' : 'application/octet-stream';
      return route.fulfill({ contentType: type, headers: { 'access-control-allow-origin': '*' }, body });
    }
  }
  return route.continue();
});
const id = name => page.locator('#' + name);
const avatar = page.locator('.senpai-resident > button');
const callout = id('senpai-callout');
const bubble = id('senpai-callout-content');
const collapseBubble = callout.getByRole('button', { name: 'パイソン先輩の案内を縮める', exact: true });
const expandBubble = callout.locator('.senpai-callout-expand');
const panel = id('operation-help');
const hint = panel.locator('[data-help-topic="conversation"]');
const independent = panel.locator('.tool-help__header').getByRole('link', { name: 'ヘルプを別タブで開く' });
const results = panel.locator('.tool-help__content');
const review = id('find-errors');
const setCode = code => page.evaluate(value => document.querySelector('#code-cell .CodeMirror').CodeMirror.setValue(value), code);
const guide = text => page.waitForFunction(text => document.querySelector('.senpai-callout p')?.textContent.includes(text), text);
const isFocused = locator => locator.evaluate(node => node === document.activeElement);

try {
  const unit = 'production-test-py21.html?set=demo-py21&question=demo-py21-if&version=demo-py21-v1';
  await page.goto(base + unit);
  await avatar.waitFor();
  await guide('age = 16');
  assert.equal(await avatar.getAttribute('aria-expanded'), 'false');
  assert.equal(await avatar.getAttribute('aria-controls'), 'operation-help');
  assert.equal(await collapseBubble.locator('[data-joho-icon="close"]').count(), 1);
  await collapseBubble.click();
  assert.equal(await bubble.isHidden(), true);
  assert.equal(await panel.isHidden(), true);
  assert.equal(await expandBubble.innerText(), '・・・');
  assert.equal(await isFocused(expandBubble), true);
  await expandBubble.press('Enter');
  assert.equal(await panel.isHidden(), true);
  assert.equal(await isFocused(collapseBubble), true);
  await avatar.click();
  const greeting = hint.locator('[data-speaker="senpai"]').getByText('何を確認したいですか？', { exact: true });
  await greeting.waitFor();
  const extraSpace = await greeting.evaluate(element => {
    const row = element.closest('.senpai-reply');
    const portrait = row.querySelector('.senpai-face').getBoundingClientRect();
    const message = row.querySelector('.senpai-message').getBoundingClientRect();
    return message.left - portrait.right - parseFloat(getComputedStyle(row).columnGap);
  });
  assert.ok(Math.abs(extraSpace) < 1, `吹き出しとアバターの間に余分な空きが ${extraSpace}px あります`);
  assert.equal(await avatar.getAttribute('aria-expanded'), 'true');
  assert.equal(await avatar.isHidden(), true);
  assert.equal(await callout.isHidden(), true);
  await panel.locator('[data-help-close]').click();
  await bubble.waitFor();
  assert.equal(await avatar.isVisible(), true);
  assert.equal(await isFocused(avatar), true);
  await bubble.getByRole('button', { name: 'コード欄へ' }).click();
  assert.equal(await page.evaluate(() => document.activeElement.closest('.CodeMirror') != null), true);
  await page.waitForFunction(() => {
    const image = document.querySelector('.senpai-resident img');
    return image?.complete && image.naturalWidth > 0;
  });
  assert.equal(await id('find-errors').count(), 1);
  console.log('PASS resident launches Senpai, guide collapses separately, keyboard and focus return');

  const syntax = 'age = 16\nif age < 15\n    print(age)';
  await setCode(syntax);
  await id('run').click();
  await guide('止まった場所');
  assert.match(await id('error').textContent(), /SyntaxError/);
  await review.click();
  const marker = page.locator('.error-hint-marker').first();
  const markedLine = id('code-cell').locator('.error-hint-line').first();
  await marker.waitFor();
  await markedLine.waitFor();
  assert.equal(await review.getAttribute('aria-controls'), 'code-cell');
  assert.equal(await panel.isHidden(), true);
  assert.equal(await id('error-hint-dialog').evaluate(node => node.open), false);
  assert.equal(await isFocused(marker), true);

  // 自動操作側の待ち時間に左右されないよう、表示の順序と間隔をページ内で測る。
  await panel.evaluate(window => {
    const timing = {};
    const observer = new MutationObserver(() => {
      if (!window.hidden && timing.open === undefined) timing.open = performance.now();
      if (window.querySelector('.senpai-transcript [data-speaker="student"]') && timing.student === undefined) timing.student = performance.now();
      const dots = window.querySelectorAll('.senpai-transcript .help-chat-typing-dots > span');
      if (dots.length && timing.typing === undefined) {
        timing.typing = performance.now();
        timing.dots = dots.length;
      }
      if (window.querySelector('.senpai-transcript .senpai-hint-title')) {
        timing.hint = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(window, { attributes: true, subtree: true, childList: true });
    window.senpaiTestTiming = timing;
  });
  await markedLine.locator('pre').last().click();
  await hint.waitFor();
  assert.equal(await panel.getAttribute('aria-modal'), 'false');
  const log = hint.getByRole('log');
  const student = log.locator('[data-speaker="student"]');
  await student.getByText(/行目でエラーが出ました/).waitFor();
  assert.equal(await student.locator('details').evaluate(detail => detail.open), false);
  await log.getByRole('heading', { name: /行目のヒント/ }).waitFor();
  const timing = await panel.evaluate(window => window.senpaiTestTiming);
  assert.ok(timing.student - timing.open >= 1950, JSON.stringify(timing));
  assert.ok(timing.typing >= timing.student && timing.hint - timing.typing >= 1950, JSON.stringify(timing));
  assert.equal(timing.dots, 3);
  assert.equal(await hint.getByRole('button', { name: /行目へ|それでもわからない|ヘルプデスクに引き継ぐ/ }).count(), 0);
  await log.getByRole('button', { name: '記号の入力方法を知りたい', exact: true }).waitFor();
  assert.match(await hint.textContent(), /コロン/);
  const example = log.getByRole('button', { name: 'SyntaxError の例を見る' });
  const errorGuide = id('senpai-error-guide');
  await example.press('Enter');
  await errorGuide.waitFor();
  assert.match(await errorGuide.locator('.error-guide-message').first().textContent(), /expected ':'/);
  await errorGuide.getByRole('button', { name: 'エラーの一覧を見る' }).click();
  await errorGuide.getByRole('searchbox').fill('添字');
  assert.equal(await errorGuide.locator('.error-guide-entry > summary code').textContent(), 'IndexError');
  await panel.getByRole('button', { name: '会話に戻る' }).click();
  assert.equal(await isFocused(example), true);
  assert.equal(await student.count(), 1);
  assert.equal(await id('code-cell').locator('.CodeMirror').evaluate(node => node.CodeMirror.getValue()), syntax);
  assert.deepEqual(externalPosts, []);
  await panel.locator('.tool-help__content').press('Escape');
  assert.equal(await panel.isHidden(), true);
  assert.equal(await isFocused(marker), true);
  await marker.press('Enter');
  assert.equal(await log.getByRole('heading', { name: /行目のヒント/ }).count(), 1);
  await markedLine.locator('pre').last().click();
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('.CodeMirror')), true);

  const where = log.getByRole('button', { name: 'コロンはどこに付ける？', exact: true });
  assert.ok(await where.evaluate(control => control.closest('.help-chat-choices') && !control.closest('.senpai-message')));
  await log.evaluate(transcript => {
    const timing = transcript.followUpTiming = {};
    const observer = new MutationObserver(() => {
      const dots = transcript.querySelectorAll('[data-speaker="senpai"] .help-chat-typing-dots > span');
      if (dots.length && timing.typing === undefined) {
        timing.typing = performance.now();
        timing.dots = dots.length;
      }
      if (transcript.querySelector('[data-speaker="senpai"] pre')) {
        timing.reply = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(transcript, { subtree: true, childList: true });
  });
  await where.click();
  await log.getByText(/else の直後に半角のコロン/).waitFor();
  const followUpTiming = await log.evaluate(transcript => transcript.followUpTiming);
  assert.ok(followUpTiming.reply - followUpTiming.typing >= 1950, JSON.stringify(followUpTiming));
  assert.equal(followUpTiming.dots, 3);
  assert.equal(await student.getByText('コロンはどこに付ける？', { exact: true }).count(), 1);
  assert.equal(await where.count(), 0);
  await log.getByRole('button', { name: 'コロンは何のため？', exact: true }).press('Enter');
  await log.getByText(/ひとまとまりの処理が続くことを示す記号/).waitFor();
  assert.equal(await log.locator('details pre[aria-label="コード"]').textContent(), syntax);
  await setCode(syntax.replace('if age < 15', 'if age < 15:'));
  await log.getByText('前の実行についてのヒントです。', { exact: true }).waitFor();
  const previousHint = log.getByRole('button', { name: '直ったかどうやって確かめる？', exact: true });
  await previousHint.waitFor();
  await previousHint.press('Enter');
  await log.getByText(/同じ入力値で▶を押して/).waitFor();
  await log.getByText('前の実行についてのヒントです。', { exact: true }).waitFor();
  assert.equal(await previousHint.count(), 0);
  await log.getByRole('button', { name: '記号の入力方法を知りたい', exact: true }).waitFor();
  assert.deepEqual(externalPosts, []);
  await panel.locator('[data-help-close]').click();
  console.log('PASS Python traceback, local syntax follow-ups, reply timing, keyboard return, editing focus and previous-run follow-ups');

  await setCode('age = "16"\nprint(age < 15)');
  await id('run').click();
  await review.waitFor();
  assert.match(await id('error').textContent(), /TypeError/);
  await review.click();
  assert.equal(await panel.isHidden(), true);
  await marker.click();
  const firstHelp = hint.getByRole('button', { name: 'それでもわからない', exact: true });
  await firstHelp.waitFor();
  assert.equal(await hint.getByRole('button', { name: /ヘルプデスクに引き継ぐ|それでも解決しない/ }).count(), 0);
  await log.evaluate(transcript => {
    const timing = transcript.connectionTiming = {};
    const observer = new MutationObserver(() => {
      const dots = transcript.querySelectorAll('[data-speaker="senpai"] .help-chat-typing-dots > span');
      if (dots.length && timing.typing === undefined) {
        timing.typing = performance.now();
        timing.dots = dots.length;
      }
      if (transcript.querySelector('.senpai-private-advice')) {
        timing.reply = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(transcript, { subtree: true, childList: true });
  });
  await firstHelp.click();
  const advice = hint.locator('.senpai-private-advice');
  await advice.getByText(/学校アカウントに接続してください/).waitFor();
  const connectionTiming = await log.evaluate(transcript => transcript.connectionTiming);
  assert.ok(connectionTiming.reply - connectionTiming.typing >= 1950, JSON.stringify(connectionTiming));
  assert.equal(connectionTiming.dots, 3);
  assert.equal(await hint.getByRole('button', { name: '学校アカウントに接続', exact: true }).isEnabled(), true);
  await id('help-button').click();
  await hint.getByRole('log').getByText(/Python講座の使い方を案内します/).waitFor();
  assert.ok(await hint.getByRole('log').getByRole('heading', { name: /行目のヒント/ }).count());
  assert.deepEqual(externalPosts, []);
  await hint.getByRole('button', { name: '先生に相談したい', exact: true }).waitFor();
  const guideText = await hint.textContent();
  const dockToggle = panel.getByRole('button', { name: '右に固定', exact: true });
  assert.equal(await dockToggle.textContent(), '');
  assert.equal(await panel.getByRole('button', { name: /^実習へ/ }).count(), 0);
  await dockToggle.click();
  await page.waitForFunction(() => document.body.hasAttribute('data-senpai-docked'));
  assert.equal(await dockToggle.getAttribute('aria-pressed'), 'true');
  assert.equal(await avatar.isHidden(), true);
  assert.equal(await panel.locator('[data-help-resize="se"]').isHidden(), true);
  const bounds = () => page.evaluate(() => [document.querySelector('#workspace').getBoundingClientRect().right,
    document.querySelector('#operation-help').getBoundingClientRect().left]);
  const [editorRight, dockLeft] = await bounds();
  assert.ok(editorRight < dockLeft, [editorRight, dockLeft].join(' '));
  const placement = await panel.evaluate(window => {
    const { width, right } = window.getBoundingClientRect();
    return { width, rightGap: document.documentElement.clientWidth - right };
  });
  assert.deepEqual(placement, { width: 390, rightGap: 0 });
  for (const speaker of ['student', 'senpai', 'desk']) {
    const reply = hint.locator(`[data-speaker="${speaker}"]`).last();
    const name = reply.locator(':scope > .senpai-name');
    assert.equal(await name.evaluate(element => getComputedStyle(element).fontWeight), '400');
    assert.equal(await reply.locator('.senpai-message .senpai-name').count(), 0);
  }
  const dock = panel.locator('.senpai-dock-width');
  await dock.press('ArrowLeft');
  assert.ok((await bounds())[1] < dockLeft);
  await id('settings-menu').locator('summary').first().click();
  assert.equal(await id('help-button').evaluate(button => button.parentElement.id), 'topbar');
  await id('help-button').click();
  await hint.getByRole('log').getByText(/Python講座の使い方を案内します/).waitFor();
  assert.equal(await id('settings-menu').getAttribute('open'), null);
  assert.ok(await hint.getByRole('log').getByRole('heading', { name: /行目のヒント/ }).count());
  assert.equal(await hint.textContent(), guideText);
  assert.equal(await dockToggle.getAttribute('data-tip'), '小窓に戻す');
  await dockToggle.click();
  assert.equal(await page.locator('body').getAttribute('data-senpai-docked'), null);
  assert.equal(await dockToggle.getAttribute('aria-pressed'), 'false');
  const move = panel.locator('.tool-help__move');
  const beforeMove = (await panel.boundingBox()).x;
  await move.press('ArrowLeft');
  assert.ok((await panel.boundingBox()).x < beforeMove);
  const widthBefore = (await panel.boundingBox()).width;
  const corner = panel.locator('[data-help-resize="se"]');
  await corner.press('ArrowRight');
  const afterKeyboard = await panel.boundingBox();
  assert.ok(afterKeyboard.width > widthBefore);
  assert.equal(await corner.evaluate(handle => {
    const edge = handle.getBoundingClientRect();
    const main = handle.parentElement.querySelector('.tool-help__main').getBoundingClientRect();
    return edge.width <= 8 && edge.height <= 8 && main.right <= edge.left && main.bottom <= edge.top;
  }), true);
  const west = await panel.locator('[data-help-resize="w"]').boundingBox();
  const x = west.x + west.width / 2, y = west.y + west.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y, { steps: 4 });
  await page.mouse.up();
  const afterDrag = await panel.boundingBox();
  assert.ok(afterDrag.width > afterKeyboard.width &&
    Math.abs(afterDrag.x + afterDrag.width - afterKeyboard.x - afterKeyboard.width) < 2);
  await panel.locator('[data-help-minimize]').click();
  assert.equal(await hint.isHidden(), true);
  await avatar.waitFor();
  await avatar.press('Enter');
  await avatar.waitFor({ state: 'hidden' });
  assert.equal(await hint.textContent(), guideText);
  await setCode('print(99)');
  await hint.getByText('前の実行についてのヒントです。', { exact: true }).last().waitFor();
  assert.ok(await hint.getByRole('button', {name:'それでもわからない',exact:true}).isDisabled());
  assert.equal(await id('code-cell').locator('.error-hint-line').count(), 0);
  console.log('PASS runtime help, no submission, fixed and floating layout, native keyboard resize, minimize/reopen, outdated run guard');

  await panel.locator('[data-help-close]').click();
  await id('run').click();
  await review.getByText('出力を見直す').waitFor();
  await review.click();
  await hint.getByRole('heading', { name: '出力の見直し', exact: true }).waitFor();
  assert.equal(await hint.locator('details pre').last().textContent(), '99\n');
  assert.equal(await hint.getByText(/Python講座の使い方を案内します/).count(), 0);
  // 同じ実行でも、主ボタンから開くたびに新しい会話になる。
  await panel.locator('[data-help-close]').click();
  await review.click();
  await hint.getByRole('heading', { name: '出力の見直し', exact: true }).waitFor();
  assert.equal(await hint.locator('details pre').count(), 2);
  const history = panel.getByRole('button', { name: '会話履歴に戻る', exact: true });
  await history.click();
  const archiveList = panel.locator('.senpai-archive-list');
  await archiveList.getByRole('button', { name: /SyntaxError/ }).click();
  await log.getByText(/ひとまとまりの処理が続くことを示す記号/).waitFor();
  assert.equal(await log.getByText('コロンはどこに付ける？', { exact: true }).count(), 1);
  assert.equal(await log.getByRole('group', { name: '選択肢' }).count(), 0);
  await history.click();
  await archiveList.getByRole('button', { name: /TypeError/ }).click();
  await log.getByText(/Python講座の使い方を案内します/).waitFor();
  assert.equal(await log.getByRole('button', { name: 'ヘルプデスクに引き継ぐ' }).count(), 0);
  await history.click();
  const outputConversations = archiveList.getByRole('button', { name: /出力の見直し/ });
  await outputConversations.nth(1).waitFor();
  assert.equal(await outputConversations.count(), 2);
  await outputConversations.first().click();
  await log.getByText('出力の見直し', { exact: true }).waitFor();
  assert.equal(await hint.locator('details pre').last().textContent(), '99\n');
  await page.setViewportSize({ width: 390, height: 850 });
  await page.waitForFunction(() => document.querySelector('#operation-help').dataset.compact === 'true');
  assert.equal(await avatar.isHidden(), true);
  const [rootWidth, viewport, right] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth,
    document.querySelector('#operation-help').getBoundingClientRect().right]);
  assert.ok(rootWidth <= viewport + 1 && right <= viewport);
  await panel.locator('[data-help-close]').click();
  await id('help-button').press('Enter');
  await independent.waitFor();
  assert.equal(await independent.getAttribute('href'), 'https://joho.kaijo.ed.jp/help-desk/preview/?app=pythoneditor&mode=course');
  await log.getByRole('button', { name: '記号の入力方法を知りたい', exact: true }).last().press('Enter');
  const backslash = log.getByRole('button', { name: '\\ バックスラッシュ', exact: true });
  await backslash.waitFor();
  assert.ok(await backslash.evaluate(control => !control.closest('.senpai-message')));
  assert.ok(await log.locator('[data-speaker="senpai"]').getByText(/日本語（JIS）キーボード/).isVisible());
  await backslash.press('Enter');
  const answer = log.locator('[data-speaker="senpai"]').last();
  await answer.getByText(/delete のすぐ左/).waitFor();
  assert.deepEqual(await answer.locator('kbd').allTextContents(), ['Option', '¥']);
  assert.match(await answer.textContent(), /Shiftなし/);
  assert.equal(await answer.locator('pre').textContent(), 'print("A\\nB")');
  assert.equal(await answer.getByRole('link', { name: /教材のキーボード図|Macのキーボードビューア/ }).count(), 0);
  const zoomButton = answer.getByRole('button', { name: 'キーボード図を拡大', exact: true });
  const diagram = zoomButton.locator('.senpai-keyboard-diagram');
  assert.doesNotMatch(await zoomButton.textContent(), /拡大表示/);
  await diagram.locator('[data-key="yen"][data-highlight="press"]').waitFor();
  assert.equal(await diagram.locator('[data-highlight="hold"]').getAttribute('data-key'), 'option');
  assert.ok((await diagram.locator('[data-key="yen"] text').allTextContents()).includes('¥'));
  assert.ok((await diagram.locator('[data-key="option"] text').allTextContents()).includes('option'));
  assert.ok(await diagram.evaluate(svg => svg.getBoundingClientRect().right <= document.querySelector('#operation-help').getBoundingClientRect().right));
  const [diagramWidth, diagramHeight, buttonWidth, diagramStroke] = await diagram.evaluate(svg => {
    const bounds = svg.getBoundingClientRect();
    return [bounds.width, bounds.height, svg.parentElement.clientWidth, getComputedStyle(svg).stroke];
  });
  assert.ok(diagramWidth > 200 && Math.abs(diagramWidth - buttonWidth) < 1);
  assert.ok(Math.abs(diagramHeight - diagramWidth * 320.48 / 745.68) < 1);
  assert.equal(diagramStroke, 'none');
  const zoom = page.getByRole('dialog', { name: 'キーボード図', exact: true });
  const zoomViewport = zoom.getByRole('region', { name: '拡大したキーボード図', exact: true });
  await zoomButton.press('Enter');
  await zoom.waitFor();
  assert.equal(await isFocused(zoom.getByRole('button', { name: '閉じる', exact: true })), true);
  assert.deepEqual(await zoom.locator('kbd').allTextContents(), ['Option', '¥']);
  assert.equal(await zoomViewport.locator('[data-highlight="hold"]').getAttribute('data-key'), 'option');
  assert.equal(await zoomViewport.locator('[data-highlight="press"]').getAttribute('data-key'), 'yen');
  const [enlargedWidth, visibleWidth, keyFits] = await zoomViewport.evaluate(viewport => {
    const target = viewport.querySelector('[data-highlight="press"]').getBoundingClientRect();
    const bounds = viewport.getBoundingClientRect();
    return [viewport.scrollWidth, viewport.clientWidth, target.left >= bounds.left && target.right <= bounds.right];
  });
  assert.ok(enlargedWidth > diagramWidth && enlargedWidth > visibleWidth && keyFits);
  await zoomViewport.press('Escape');
  await zoom.waitFor({ state: 'hidden' });
  assert.equal(await panel.isVisible(), true);
  assert.equal(await isFocused(zoomButton), true);
  await diagram.click();
  await zoom.waitFor();
  await zoomViewport.locator('[data-key="yen"] .cap').click();
  assert.equal(await zoom.isVisible(), true);
  await zoom.getByRole('heading', { name: 'キーボード図', exact: true }).click();
  await zoom.waitFor({ state: 'hidden' });
  assert.equal(await isFocused(zoomButton), true);
  await zoomButton.press('Enter');
  await zoom.waitFor();
  await page.mouse.click(2, 2);
  await zoom.waitFor({ state: 'hidden' });
  assert.equal(await isFocused(zoomButton), true);
  await zoomButton.press('Enter');
  await zoom.waitFor();
  await zoom.getByRole('button', { name: '閉じる', exact: true }).click();
  await zoom.waitFor({ state: 'hidden' });
  assert.equal(await isFocused(zoomButton), true);
  await log.getByRole('button', { name: 'ほかの記号を選ぶ', exact: true }).click();
  await log.getByRole('button', { name: '( ) 丸括弧', exact: true }).press('Enter');
  await log.getByRole('button', { name: ') 丸括弧を閉じる', exact: true }).press('Enter');
  await diagram.locator('[data-key="digit9"][data-highlight="press"]').waitFor();
  assert.equal(await diagram.locator('[data-highlight="hold"]').getAttribute('data-key'), 'shift');
  assert.deepEqual(await answer.locator('kbd').allTextContents(), ['Shift', '9']);
  await log.getByRole('button', { name: 'ほかの記号を選ぶ', exact: true }).click();
  await log.getByRole('button', { name: 'キーの場所を調べる', exact: true }).click();
  await log.getByRole('button', { name: 'Caps Lock', exact: true }).press('Enter');
  await diagram.locator('[data-key="capsLock"][data-highlight="press"]').waitFor();
  assert.equal(await diagram.locator('[data-highlight="hold"]').count(), 0);
  assert.deepEqual(await diagram.locator('[data-key="capsLock"] text').allTextContents(), ['⇪', 'caps lock']);
  await log.getByRole('button', { name: 'ほかのキーを選ぶ', exact: true }).click();
  await log.getByRole('button', { name: '記号の入力方法へ', exact: true }).click();
  await log.getByRole('button', { name: '[ ] 角括弧', exact: true }).press('Enter');
  await log.getByRole('button', { name: '] 角括弧を閉じる', exact: true }).press('Enter');
  await answer.getByText(/return の左/).waitFor();
  assert.deepEqual(await answer.locator('kbd').allTextContents(), [']／む']);
  assert.equal(await answer.getByText(/Shiftなし/).count(), 1);
  assert.equal(await diagram.locator('[data-highlight="press"]').getAttribute('data-key'), 'bracketRight');
  assert.equal(await diagram.locator('[data-highlight="hold"]').count(), 0);
  assert.deepEqual(externalPosts, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await results.press('Escape');
  await page.waitForFunction(() => document.activeElement.matches('#help-button'));
  // 出力欄と重なるときの自動縮小から、案内を手動で開き直せる。
  if (await expandBubble.isVisible()) await expandBubble.press('Enter');
  await collapseBubble.press('Enter');
  assert.equal(await bubble.isHidden(), true);
  assert.equal(await expandBubble.isVisible(), true);
  await avatar.press('Enter');
  await answer.getByText(/return の左/).waitFor();
  assert.equal(await callout.isHidden(), true);
  await results.press('Escape');
  await expandBubble.waitFor();
  assert.equal(await isFocused(avatar), true);
  assert.equal(await bubble.isHidden(), true);
  console.log('PASS output review, JIS keyboard help, 390px dark layout, toolbar-button focus');

  await page.setViewportSize({ width: 1440, height: 1000 });
  const model = 'age = 16\n\nif age < 15:\n    print("15歳未満です")\nelse:\n    print("15歳以上です")';
  await setCode(model);
  await id('run').click();
  await guide('確認できた');
  assert.equal(await bubble.isHidden(), true);
  assert.equal(await callout.getAttribute('data-new-guide'), '');
  await expandBubble.click();
  assert.equal(await bubble.getByRole('button', { name: '次の案内を表示', exact: true }).isVisible(), true);
  const nextText = await id('py21-practice-next').textContent();
  await bubble.getByRole('button', { name: nextText, exact: true }).click();
  assert.match(await id('py21-practice-steps').locator('[aria-selected="true"]').getAttribute('aria-label'), /確認2/);
  const secondDraft = model.replace('16', '14');
  await setCode(secondDraft);
  await guide('指定された値（age = 14）');
  if (await expandBubble.isVisible()) await expandBubble.press('Enter');
  await bubble.waitFor();
  await collapseBubble.press('Escape');
  await page.reload();
  await guide('指定された値（age = 14）');
  assert.equal(await bubble.isHidden(), true);
  assert.equal(await expandBubble.isVisible(), true);
  assert.equal(await page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue()), secondDraft);
  assert.match(await id('py21-practice-steps').locator('[aria-selected="true"]').getAttribute('aria-label'), /確認2/);
  console.log('PASS successful guidance, guided practice step, next-check draft restored');

  await page.evaluate(() => {
    sessionStorage.setItem('joho.pythoneditor.consultations.v1.tab', JSON.stringify([{
      id: crypto.randomUUID(), owner: '', startedAt: Date.now(), unit: '条件分岐', title: '以前の記号案内', label: '学習の相談',
      messages: [
        { id: crypto.randomUUID(), speaker: 'student', blocks: [{ kind: 'text', text: 'バックスラッシュを知りたい' }] },
        { id: crypto.randomUUID(), speaker: 'senpai', blocks: [
          { kind: 'heading', text: '\\ バックスラッシュ' },
          { kind: 'text', text: '\\　Option を押したまま ¥ を押す（Shiftなし）' }
        ] }
      ]
    }]));
  });
  await page.reload();
  await avatar.click();
  await history.click();
  await panel.locator('.senpai-archive-list').getByRole('button', { name: /以前の記号案内/ }).click();
  const archivedZoom = panel.getByRole('button', { name: 'キーボード図を拡大', exact: true });
  await archivedZoom.locator('[data-key="option"][data-highlight="hold"]').waitFor();
  await archivedZoom.press('Enter');
  await zoomViewport.locator('[data-key="yen"][data-highlight="press"]').waitFor();
  await zoom.getByRole('button', { name: '閉じる', exact: true }).click();
  console.log('PASS previous keyboard help is restored with the highlighted and zoomable diagram');

  const profile = id('senpai-profile');
  const profileBack = panel.getByRole('button', { name: '会話に戻る', exact: true });
  const senpaiName = log.locator('[data-speaker="senpai"] > button.senpai-name').last();
  const profileTitle = profile.getByRole('heading');
  await senpaiName.press('Enter');
  await profileTitle.waitFor();
  assert.equal(await profileTitle.textContent(), 'パイソン先輩');
  assert.ok(await isFocused(profileTitle));
  assert.match(await profile.textContent(), /4スペース/);
  assert.match(await profile.locator('img').getAttribute('src'), /normal\.png$/);
  await profileTitle.press('Escape');
  assert.ok(await profile.isHidden());
  assert.ok(await isFocused(senpaiName));
  assert.ok(await archivedZoom.isVisible());
  await senpaiName.press('Enter');
  await profile.getByRole('button', { name: 'コードのヒント', exact: true }).click();
  await log.getByRole('heading', { name: 'エラーや出力をパイソン先輩と見直す', exact: true }).waitFor();
  await log.getByRole('button', { name: 'ほかの案内を見る', exact: true }).waitFor();
  await senpaiName.press('Enter');
  await profile.getByRole('button', { name: '記号の入力方法', exact: true }).click();
  await log.getByRole('button', { name: 'キーの場所を調べる', exact: true }).waitFor();

  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 760 });
  await page.evaluate(() => window.siteTextSize.setScale(150, { persist: false }));
  await id('help-button').click();
  const teacherChoice = log.getByRole('button', { name: '先生に相談したい', exact: true }).last();
  await teacherChoice.waitFor();
  const search = panel.getByRole('searchbox', { name: '使い方を検索', exact: true });
  const draft = 'ブラウザに保存した版を開く';
  await search.fill(draft);
  const deskPortrait = log.locator('[data-speaker="desk"] > .senpai-profile-avatar').last();
  await deskPortrait.scrollIntoViewIfNeeded();
  const beforeProfile = await results.evaluate(node => node.scrollTop);
  assert.ok(beforeProfile > 0);
  await deskPortrait.click();
  assert.equal(await profileTitle.textContent(), '情報科ヘルプデスク');
  assert.match(await profile.locator('img').getAttribute('src'), /help-desk-robot\.png$/);
  assert.match(await profile.textContent(), /提出済み/);
  assert.ok(await search.isHidden());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.ok(await panel.locator('.tool-help__heading-text').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  await profileBack.press('Enter');
  await page.waitForFunction(before => Math.abs(document.querySelector('#operation-help .tool-help__content').scrollTop - before) < 2, beforeProfile);
  assert.equal(await search.inputValue(), draft);
  assert.ok(await isFocused(deskPortrait));

  const deskName = log.locator('[data-speaker="desk"] > button.senpai-name').last();
  await deskName.press('Enter');
  await profile.getByRole('button', { name: '先生への相談方法', exact: true }).click();
  await log.getByRole('link', { name: '先生への相談へ進む', exact: true }).waitFor();
  assert.equal(await search.inputValue(), draft);
  await deskName.press('Enter');
  await profile.getByRole('button', { name: '使い方を調べる', exact: true }).click();
  await teacherChoice.waitFor();
  assert.equal(await search.inputValue(), draft);
  assert.deepEqual(externalPosts, []);
  console.log('PASS speaker profiles, keyboard and portrait access, chat scroll and search draft, four profile shortcuts');

  await page.goto(base + 'index.html');
  await id('help-button').waitFor({ state: 'attached' });
  assert.equal(await avatar.count(), 0);
  await id('settings-menu').locator('summary').first().click();
  await id('help-button').click();
  await id('operation-help').waitFor();
  assert.ok(await id('operation-help').getByRole('heading', { name: 'Pythonエディタの使い方', exact: true }).count());
  assert.deepEqual(errors, []);
  // 教材から直接参照したときは、新しい会話を作らず、読みかけの位置に戻す。
  const lessonPage = await context.newPage();
  lessonPage.on('pageerror', error => errors.push(error.message));
  const material = lessonPage.locator('#py21-lesson-material');
  const reference = lessonPage.locator('#senpai-error-guide');
  const back = lessonPage.getByRole('button', { name: '教材に戻る', exact: true });
  for (const [step, name, description] of [
    ['py11-step-57e939c3', 'ZeroDivisionError', '割る数が0'],
    ['py12-step-b5ffb3a2', 'TypeError', '関数名への代入'],
    ['py12-step-2db9c2a6', 'TypeError', '文字列と数値'],
    ['py13-step-6b846db0', 'ValueError', '整数に変換できない文字列'],
    ['py31-step-a9b16c9d', 'IndexError', '末尾より一つ先の添字'],
    ['py34-step-38e5a16a', 'KeyError', '似ているキー'],
    ['py34-step-f7db356c', 'KeyError', '似ているキー'],
    ['py21-errors', 'SyntaxError', '行末のコロン']
  ]) {
    await lessonPage.goto(base + 'lesson-test-' + step.split('-')[0] + '.html?question=demo-' + step);
    const link = material.locator(name === 'ZeroDivisionError' ? 'pre.result .lesson-error-link' : 'p .lesson-error-link').first();
    await link.press('Enter');
    assert.equal(await reference.locator('summary code').textContent(), name);
    assert.equal(await reference.locator('.error-guide-body > strong').textContent(), description);
    await lessonPage.keyboard.press('Escape');
    await lessonPage.locator('#operation-help').waitFor({ state: 'hidden' });
    assert.equal(await isFocused(link), true);
    assert.equal(await material.locator('a[href*="py91.html"], .lesson-example:not([data-tone="error"]) .lesson-error-link').count(), 0);
  }
  const examples = material.locator('.lesson-example[data-tone="error"]');
  await examples.first().locator('pre.python').click();
  assert.match(await reference.locator('.error-guide-message').first().textContent(), /expected ':'/);
  await back.click();
  await examples.last().locator('pre.result').click();
  assert.equal(await reference.locator('summary code').textContent(), 'IndentationError');
  await back.click();
  await material.getByRole('button', { name: 'エラー早見表を開く' }).click();
  assert.equal(await reference.locator('.error-guide-entry').count(), 11);
  assert.equal(await lessonPage.locator('.senpai-reply').count(), 0);
  assert.deepEqual(externalPosts, []);
  assert.deepEqual(errors, []);
  await lessonPage.close();
  console.log('PASS lesson error examples, specific hints, list and focus return');
  console.log(mode || 'Chrome', 'verified');
} finally {
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
