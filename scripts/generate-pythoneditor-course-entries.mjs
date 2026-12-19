// Test entries share the same course shell. This generator does not publish or change lesson links.
import { readFile, writeFile } from 'node:fs/promises';
import { productionTestExerciseRevision, productionTestUnits } from '../tools/pythoneditor/production-test.mjs';

const check = process.argv.includes('--check');
for (const unit of productionTestUnits) {
  const page = new URL('../tools/pythoneditor/production-test-' + unit.id + '.html', import.meta.url);
  const entryVersion = productionTestExerciseRevision(unit.id) ?? '20261219-course-rollout1';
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
  if (check) {
    if (await readFile(page, 'utf8') !== html) throw new Error('生成物が一致しません: ' + page.pathname);
  } else await writeFile(page, html);
}
