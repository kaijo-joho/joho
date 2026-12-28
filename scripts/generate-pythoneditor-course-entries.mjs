// 検証ページの入口は共通の講座画面と単元定義から生成する。
import { readFile, writeFile } from 'node:fs/promises';
import { productionTestEditorRevision, productionTestLessonPage, productionTestPage, productionTestUnitGroups,
  productionTestUnits } from '../tools/pythoneditor/production-test.mjs';

const check = process.argv.includes('--check');
const directory = new URL('../tools/pythoneditor/', import.meta.url);
async function output(filename, html) {
  const page = new URL(filename, directory);
  if (check) {
    if (await readFile(page, 'utf8') !== html) throw new Error('生成物が一致しません: ' + page.pathname);
  } else await writeFile(page, html);
}

for (const unit of productionTestUnits) {
  const entryVersion = productionTestEditorRevision(unit.id) ?? '20261219-course-rollout1';
  const html = `<!doctype html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <link rel="icon" href="icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="editor.css?v=20261215-py21-course1">
  <title>Python講座の本番前検証</title>
  <script type="module" src="production-test-entry.mjs?v=${entryVersion}"></script>
</head>
<body>
  <main class="cell" aria-labelledby="production-test-entry-title">
    <h1 id="production-test-entry-title">Python講座の本番前検証</h1>
    <p id="production-test-entry-status" role="status">${unit.id}の検証画面を開いています…</p>
    <noscript><p>検証画面にはJavaScriptが必要です。</p></noscript>
  </main>
</body>
</html>
`;
  await output(productionTestPage(unit), html);
}

const source = await readFile(new URL('index.html', directory), 'utf8');
const cssTag = source.match(/<link rel="stylesheet" href="(?:editor|production-course)\.css[^"]*">/g);
const themeScript = source.match(/<script defer src="\.\.\/\.\.\/js\/display_settings\.js[^>]+><\/script>/)?.[0];
if (cssTag?.length !== 2 || !themeScript) throw new Error('共通のスタイルと表示設定を確認できません。');

function replace(source, text, replacement) {
  if (!source.includes(text)) throw new Error('共通画面の生成箇所が見つかりません: ' + text);
  return source.replace(text, replacement);
}
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
for (const unit of productionTestUnits) {
  const title = escape(unit.title);
  const replacements = [
    ['<html lang=', '<!-- generate-pythoneditor-course-entries.mjs で生成。編集元は index.html。 -->\n<html lang='],
    ['<title>Pythonエディタ｜海城情報科</title>', `<title>${title} | Python講座（本番前検証）</title>`],
    ['<body>', '<body data-course-unit-page>']
  ];
  // 単元別ページの入口も、エディタ形式と同じ単元ごとの更新範囲に合わせる。
  const page = replacements.reduce((html, [text, value]) => replace(html, text, value), source)
    .replace(/((?:production-course\.css|editor\.mjs)\?v=)[\w.-]+/g, (_, prefix) => prefix + productionTestEditorRevision(unit.id));
  await output(productionTestLessonPage(unit), page);
}

const groups = productionTestUnitGroups.map(([prefix, label]) => {
  const options = productionTestUnits.filter(unit => unit.id.startsWith(prefix)).map(unit =>
    `        <li><a href="${productionTestLessonPage(unit)}">${escape(unit.title)}</a></li>`).join('\n');
  return `    <section aria-labelledby="course-index-${prefix}">
      <h2 id="course-index-${prefix}">${escape(label)}</h2>
      <ul class="course-layout-units">
${options}
      </ul>
    </section>`;
}).join('\n');
await output('lesson-test.html', `<!doctype html>
<!-- generate-pythoneditor-course-entries.mjs で生成 -->
<html lang="ja" data-theme="auto">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Python講座の目次</title>
  <link rel="icon" href="icon.svg" type="image/svg+xml">
  ${cssTag.join('\n  ').replace(/production-course\.css[^"]*/, 'production-course.css?v=error-guide-1228')}
  <link rel="stylesheet" href="../shared/ui-kit.css">
  ${themeScript}
  <script type="module">
    import { renderErrorGuide } from './course-error-guide.mjs?v=error-guide-1228';
    renderErrorGuide(document.getElementById('course-error-reference'));
  </script>
</head>
<body>
  <main class="course-layout-comparison">
    <div class="course-index-heading">
      <h1>Python講座の目次</h1>
      <a class="course-format-link" href="#errors">エラー早見表</a>
    </div>
${groups}
    <section class="course-index-errors" aria-labelledby="errors">
      <h2 id="errors" tabindex="-1">エラー早見表</h2>
      <div id="course-error-reference"><a href="../../py91.html">従来のエラー処理のページを開く</a></div>
    </section>
  </main>
</body>
</html>
`);
