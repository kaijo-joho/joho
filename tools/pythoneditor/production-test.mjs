import { validId, validateCatalog } from './core.mjs';

const units = [
  {
    id: 'py21',
    title: '2-1. 条件分岐（if文）',
    lesson: 'py21.html',
    exercises: ['py21a', 'py21b'], quizzes: ['py21']
  },
  {
    id: 'py22',
    title: '2-2. 繰り返し処理（while文）①',
    lesson: 'py22.html',
    exercises: ['py22a', 'py22b'], quizzes: ['py22a', 'py22b'],
    examples: [
      { id: 'loop-counter', heading: 'while文の例（ループ変数）' },
      { id: 'loop-condition-1', heading: 'while文の例（繰り返し条件①）' },
      { id: 'loop-condition-2', heading: 'while文の例（繰り返し条件②）' }
    ]
  }
];

export const productionTestUnits = Object.freeze(units.map(unit => Object.freeze({
  ...unit, exercises: Object.freeze(unit.exercises), quizzes: Object.freeze(unit.quizzes),
  ...(unit.examples ? { examples: Object.freeze(unit.examples.map(example => Object.freeze(example))) } : {})
})));

export function productionTestUnit(id) {
  return productionTestUnits.find(unit => unit.id === id);
}
export function productionTestPage(unit) {
  return 'production-test-' + unit.id + '.html';
}
export const productionTestTabs = Object.freeze(['lesson', 'exercises', 'quiz']);

export function productionTestEditorURL(entryURL) {
  const entry = new URL(entryURL);
  const unit = productionTestUnits.find(item => entry.pathname.endsWith('/' + productionTestPage(item)));
  if (!unit) throw new Error('検証する単元が登録されていません。');
  const editor = new URL('index.html', entry);
  editor.searchParams.set('mode', 'production-test');
  editor.searchParams.set('unit', unit.id);
  for (const name of ['set', 'question', 'version', 'quiz']) {
    const value = entry.searchParams.get(name);
    if (validId(value)) editor.searchParams.set(name, value);
  }
  const tab = entry.searchParams.get('tab');
  if (productionTestTabs.includes(tab)) editor.searchParams.set('tab', tab);
  return editor;
}
export function productionTestCatalogPath(unit) {
  return '/__pythoneditor/production-test/' + unit.id + '/catalog';
}
export function productionTestStoragePrefix(unit) {
  return 'production-test.' + unit.id + '.';
}

export function productionTestCatalog(unit, source) {
  const sets = (source?.sets ?? []).filter(set => unit.exercises.includes(set.setId));
  return validateCatalog({
    schema: 'python-editor-catalog-v2', label: '本番前検証 ' + unit.title, sets
  });
}

function sourceText(node) {
  const lines = node.textContent.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  const indent = Math.min(...lines.filter(line => line.trim()).map(line => line.match(/^\s*/)[0].length));
  return lines.map(line => line.slice(indent).trimEnd()).join('\n');
}
async function lessonExamples(unit) {
  if (unit.id === 'py21') {
    const { py21LessonSet } = await import('./py21-lesson.mjs?v=20261218-lesson-code1');
    return py21LessonSet;
  }
  if (!unit.examples?.length) throw new Error('この単元の公開例文は準備中です。');
  const sourceURL = new URL('../../' + unit.lesson, import.meta.url);
  const response = await fetch(sourceURL, { cache: 'no-cache', credentials: 'same-origin' });
  if (!response.ok) throw new Error('公開教材の例文を取得できませんでした。');
  const lesson = new DOMParser().parseFromString(await response.text(), 'text/html');
  const headings = [...lesson.querySelectorAll('h3')];
  const setId = 'demo-' + unit.id;
  return {
    setId, title: unit.title + '・例文練習',
    questions: unit.examples.map(example => {
      const header = headings.find(node => node.textContent.trim() === example.heading);
      let code, output;
      for (let node = header?.nextElementSibling; node && !node.matches('h2,h3'); node = node.nextElementSibling) {
        if (!code && node.matches('pre.python:not(.example)')) code = node.querySelector('code');
        if (!output && node.matches('pre.result')) output = node.querySelector('code');
      }
      if (!code || !output) throw new Error('公開教材の例文と出力例を確認できません。');
      const fence = '\x60\x60\x60';
      return {
        questionId: setId + '-' + example.id, version: setId + '-v1', kind: 'code',
        title: example.heading, templateCode: '', setupCode: '',
        prompt: '見本を入力して実行し、出力例と見比べましょう。\n\n' +
          fence + 'python\n' + sourceText(code) + '\n' + fence +
          '\n\n#### 出力例\n\n' + fence + 'text\n' + sourceText(output) + '\n' + fence
      };
    })
  };
}
export async function loadProductionTest(unit, { publicOnly = false } = {}) {
  const response = publicOnly ? null : await fetch(productionTestCatalogPath(unit), {
    cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(60000)
  });
  let exercises = productionTestCatalog(unit);
  if (response && response.status !== 404) {
    if (!response.ok) throw new Error('検証用の演習問題を取得できませんでした。');
    const raw = await response.json();
    if (raw.unit !== unit.id) throw new Error('取得した演習問題の単元を確認できません。');
    exercises = validateCatalog(raw.catalog);
    if (exercises.sets.some(set => !unit.exercises.includes(set.setId)))
      throw new Error('この単元以外の演習問題が含まれています。');
  }
  const examples = await lessonExamples(unit);
  return validateCatalog({ ...exercises, sets: [examples, ...exercises.sets] });
}
