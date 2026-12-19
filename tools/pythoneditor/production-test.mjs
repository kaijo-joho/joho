import { validId, validateCatalog } from './core.mjs';

import { productionTestUnits } from './course-units.mjs?v=20261220-stage2';

export { productionTestUnits };

export function productionTestUnit(id) {
  return productionTestUnits.find(unit => unit.id === id);
}
export function productionTestPage(unit) {
  return 'production-test-' + unit.id + '.html';
}
const reviewedExerciseVersions = new Map([
  ['py21', '20261219-py21-reviewed1'],
  ['py22', '20261219-py22-reviewed1'],
  ['py23', '20261219-py23-reviewed1'],
  ['py24', '20261219-py24-reviewed1'],
  ['py25', '20261219-py25-reviewed1'],
  ['py31', '20261219-py31-reviewed1'],
  ['py32', '20261219-py32-reviewed1'],
  ['py41', '20261219-py41-reviewed1'],
  ['py42', '20261219-py42-reviewed1'],
  ['py43', '20261219-py43-reviewed1'],
  ['py44', '20261219-py44-reviewed1'],
  ['py45', '20261219-py45-reviewed1'],
  ['py51', '20261219-py51-reviewed1'],
  ['py52', '20261219-py52-reviewed1'],
  ['py53', '20261219-py53-reviewed1']
]);

export function productionTestExerciseRevision(unitId) {
  return reviewedExerciseVersions.get(unitId);
}

// 公開レッスンだけの更新では、学校向けの演習版や保存キーを変更しない。
export function productionTestEditorRevision(unitId) {
  if (['py21', 'py22', 'py24', 'py31', 'py51', 'py52', 'py53'].includes(unitId)) return '20261220-stage3';
  if (['py23', 'py25', 'py33'].includes(unitId)) return '20261220-stage2';
  if (unitId === 'py32') return '20261220-work1';
  if (['py11', 'py12', 'py13'].includes(unitId)) return '20261220-py11-13-reviewed1';
  if (unitId === 'py46') return '20261219-py46-reviewed1';
  return productionTestExerciseRevision(unitId);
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
  const revision = productionTestExerciseRevision(unit.id);
  const editorRevision = productionTestEditorRevision(unit.id);
  if (editorRevision) editor.searchParams.set('v', editorRevision);
  if (revision) {
    const importedExercise = ['py22', 'py23', 'py24', 'py25', 'py31', 'py32', 'py41', 'py42', 'py43', 'py44', 'py45', 'py51', 'py52', 'py53'].includes(unit.id) && unit.exercises.includes(editor.searchParams.get('set')) &&
      editor.searchParams.get('version') === 'colab-import-20261014-v1';
    if (entry.searchParams.get('legacy') === '1' || importedExercise) editor.searchParams.set('legacy', '1');
  }
  return editor;
}
export function productionTestStoragePrefix(unit) {
  return 'production-test.' + unit.id + '.';
}

export function productionTestCatalog(unit, lesson) {
  return validateCatalog({
    schema: 'python-editor-catalog-v2', label: '本番前検証 ' + unit.title, sets: [lesson]
  });
}
