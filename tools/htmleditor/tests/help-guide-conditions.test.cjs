const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const test = require('node:test');

const guidePath = resolve(__dirname, '../help/USER_GUIDE.md');
let guideConditionBlocks;
test.before(async () => {
  ({ guideConditionBlocks } = await import('../../../help-desk/preview/core.mjs'));
});

test('reads the four practice prerequisites from the existing format-2 guide', () => {
  const source = readFileSync(guidePath, 'utf8').split('## 2. 利用条件\n')[1]
    .split('\n## 3.')[0].split('### 最終課題モード')[0].split('### 実習モード')[1];
  const [list, ...rest] = guideConditionBlocks(source);
  assert.deepEqual(list.entries.map(([term]) => term), [
    '対応環境', '必要なアカウント', '対象となる利用モード', '利用を始める前の条件',
  ]);
  assert.ok(list.entries.every(([, description]) => description.length > 0));
  assert.deepEqual(rest, []);
});

test('preserves prose around tables and retains cell values as text', () => {
  const source = [
    'はじめの説明',
    '',
    '| 項目 | 内容 |',
    '| :--- | ---: |',
    '| 文字 | A\\|B と <b>見本</b> |',
    '',
    '途中の説明',
    '| 項目 | 内容 |',
    '| --- | --- |',
    '| 画面 | 編集エリア |',
    '| 項目 | 内容 |',
    '| --- | --- |',
    '| 操作 | クリック |',
    '',
    '最後の説明',
    '',
    '追加の段落',
  ].join('\r\n');
  assert.deepEqual(guideConditionBlocks(source), [
    { text: 'はじめの説明' },
    { entries: [['文字', 'A|B と <b>見本</b>']] },
    { text: '途中の説明' },
    { entries: [['画面', '編集エリア']] },
    { entries: [['操作', 'クリック']] },
    { text: '最後の説明\n\n追加の段落' },
  ]);
});

test('keeps non-table sections and unsupported table formats intact', () => {
  const source = '学校アカウントを使います。\n\n| 項目 | 内容 | 例 |\n| --- | --- | --- |\n| 種類 | A | B |';
  assert.deepEqual(guideConditionBlocks(source), [{ text: source }]);
  assert.deepEqual(guideConditionBlocks(''), []);
});


test('the final guide is generated from the current source and contains only final operations and symptoms', async () => {
  const { htmlFinalGuide } = await import('../../../help-desk/preview/html-final-guide.mjs');
  const { validateGuide } = await import('../../../help-desk/preview/core.mjs');
  validateGuide(htmlFinalGuide);
  assert.equal(htmlFinalGuide.source_sha256, createHash('sha256').update(readFileSync(guidePath)).digest('hex'));
  assert.equal(htmlFinalGuide.guide_revision, 12);
  assert.match(htmlFinalGuide.operations['op-final-submit'].steps.join(''), /エディタ内のフォーム.*観光スポットの名称.*同じ画面.*［提出する］/);
  assert.match(htmlFinalGuide.operations['op-final-submit'].supplement, /［別タブで提出］.*［フォームで手動添付］/);
  assert.match(htmlFinalGuide.operations['op-final-submit'].supplement, /受け付けられていません[\s\S]*［提出状況を確認］/);
  assert.match(htmlFinalGuide.operations['op-final-submit'].expected, /受付済み/);
  assert.match(htmlFinalGuide.operations['op-final-folder'].expected, /Finderで開く方法.*サイドバー/);
  assert.match(htmlFinalGuide.operations['op-final-display'].steps.join(''), /2列.*［ファイル］.*Esc/);
  assert.match(htmlFinalGuide.operations['op-final-preview'].steps.join(''), /青い帯.*編集中のページに戻る/);
  assert.match(htmlFinalGuide.operations['op-final-edit'].steps.join(''), /表示するHTML/);
  assert.match(htmlFinalGuide.operations['op-final-edit'].steps.join(''), /2つ以上.*タブ.*未保存/);
  assert.match(htmlFinalGuide.operations['op-final-save'].steps.join(''), /⌘S.*すべて保存/);
  assert.match(htmlFinalGuide.operations['op-final-preview'].steps.join(''), /画像を閉じる/);
  assert.match(htmlFinalGuide.operations['op-final-save'].steps.join(''), /前回のファイルを開く/);
  assert.match(htmlFinalGuide.general_conditions, /HTML最終課題/);
  assert.doesNotMatch(htmlFinalGuide.general_conditions, /HTML実習/);
  assert.ok(Object.keys(htmlFinalGuide.operations).every(id => id.startsWith('op-final-')));
  assert.ok(Object.keys(htmlFinalGuide.nodes).every(id => id.startsWith('tr-final-')));
});

test('the help frame keeps guide revisions scoped to the requested mode', async () => {
  const { htmlFinalGuide } = await import('../../../help-desk/preview/html-final-guide.mjs');
  const { htmlPracticeGuide } = await import('../../../help-desk/preview/html-practice-guide.mjs');
  const { draftGuides } = await import('../../../help-desk/preview/draft-guides.mjs');
  const { embedGuide, readEmbedRequest } = await import('../../../help-desk/preview/embed-bridge.mjs');
  const request = { appId: 'htmleditor', appVersion: '0.11.4' };
  const practice = { ...request, mode: 'practice', guideRevision: 3 };
  const final = { ...request, mode: 'final', guideRevision: 12 };
  assert.equal(htmlPracticeGuide.guide_revision, 3);
  assert.equal(embedGuide(practice, htmlPracticeGuide).modeLabel, '実習モード');
  assert.equal(embedGuide(final, htmlFinalGuide).modeLabel, '最終課題モード');
  assert.equal(embedGuide({ ...final, mode: 'practice' }, htmlFinalGuide), null);
  assert.equal(embedGuide({ ...practice, mode: 'final' }, htmlPracticeGuide), null);
  assert.equal(draftGuides.htmleditor.guide_revision, 2);
  assert.equal(embedGuide(practice, draftGuides.htmleditor), null);
  const url = new URL('https://joho.kaijo.ed.jp/help-desk/preview/embed.html');
  url.search = new URLSearchParams({ app: 'htmleditor', mode: 'final', appVersion: '0.11.4', guideRevision: '12' });
  url.hash = 'f'.repeat(32);
  assert.equal(readEmbedRequest(url).mode, 'final');
  url.searchParams.set('mode', 'free');
  assert.equal(readEmbedRequest(url), null);
});
