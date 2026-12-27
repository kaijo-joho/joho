import { validId, validateCatalog } from './core.mjs';

import { productionTestUnitGroups, productionTestUnits } from './course-units.mjs?v=search-1227';

export { productionTestUnitGroups, productionTestUnits };

export function productionTestUnit(id) {
  return productionTestUnits.find(unit => unit.id === id);
}
export function productionTestPage(unit) {
  return 'production-test-' + unit.id + '.html';
}

export function productionTestLessonPage(unit) {
  return 'lesson-test-' + unit.id + '.html';
}
const reviewedExerciseVersions = new Map([
  ['py11', '20261222-py11-expressions'],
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

export function hasPreviousExerciseSet(setId) {
  return setId === 'py11c' || (!['py32b', 'py33a', 'py33b', 'py42b'].includes(setId) && !setId?.endsWith('c'));
}

// 旧Aの設問IDと教材版を保ったままBへ移した5問。旧Colab版はAのまま扱う。
const py32MovedQuestions = new Set(['py32a_2-01', 'py32a_2-02', 'py32a_2-03', 'py32a_3-01', 'py32a_4-01']);
const py42MovedQuestions = new Set(['py42a_3-01', 'py42a_3-02', 'py42a_3-03', 'py42a_4-01', 'py42a_4-02']);
export function previousExerciseSet(q) {
  if (q.setId === 'py42b' && q.version === 'py42-review-20261219-v1' && py42MovedQuestions.has(q.questionId)) return 'py42a';
  if (q.setId === 'py32b' && q.version === 'py32-review-20261219-v1' && py32MovedQuestions.has(q.questionId)) return 'py32a';
}

export function productionTestExerciseRevision(unitId) {
  return reviewedExerciseVersions.get(unitId);
}

// 公開レッスンだけの更新では、学校向けの演習版や保存キーを変更しない。
export function productionTestEditorRevision(unitId) {
  if (/^py4[1-6]$/.test(unitId)) return 'search-1227';
  if (unitId === 'py33' || unitId === 'py34') return 'py33-34-1227';
  if (unitId === 'py32') return 'py32-1227';
  if (unitId === 'py31') return 'py31-1227';
  if (unitId === 'py25') return 'py25-1227';
  if (unitId === 'py24') return 'py24-1227';
  if (unitId === 'py21') return 'checks-1226';
  if (unitId === 'py47') return 'py47-1';
  if (unitId === 'py13') return 'inline-1226';
  if (unitId === 'py11' || unitId === 'py12') return 'intro-1226';
  return productionTestUnit(unitId) ? '20261222-practice-review' : undefined;
}

export const productionTestTabs = Object.freeze(['lesson', 'exercises', 'quiz']);

const lessonPositionKey = 'pythonCourseLessonPosition';

export function restoreProductionTestLocation(entryURL, state) {
  const url = new URL(entryURL);
  const position = state?.[lessonPositionKey];
  if (!url.search && position?.pathname === url.pathname && typeof position.search === 'string') {
    url.search = position.search;
  }
  return url;
}

export function productionTestLocation(url, state, unitPage) {
  const address = new URL(url);
  if (unitPage) {
    const position = { pathname: address.pathname, search: address.search };
    address.search = '';
    return { address, state: { ...state, [lessonPositionKey]: position } };
  }
  if (!Object.hasOwn(state ?? {}, lessonPositionKey)) return { address, state };
  const current = { ...state };
  delete current[lessonPositionKey];
  return { address, state: current };
}

export function productionTestEditorURL(entryURL) {
  const entry = new URL(entryURL);
  const filename = entry.pathname.split('/').at(-1);
  const unit = productionTestUnits.find(item => filename === productionTestPage(item) || filename === productionTestLessonPage(item));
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
    const setId = editor.searchParams.get('set');
    const version = editor.searchParams.get('version');
    const importedExercise = ['py22', 'py23', 'py24', 'py25', 'py31', 'py32', 'py41', 'py42', 'py43', 'py44', 'py45', 'py51', 'py52', 'py53'].includes(unit.id) && unit.exercises.includes(setId) &&
      version === 'colab-import-20261014-v1';
    const oldPy11 = unit.id === 'py11' && (['py11a','py11b'].includes(setId) && version === setId + '-20261222-v1' ||
      setId === 'py11c' && version === 'py11c-1-20261221-v1');
    if (hasPreviousExerciseSet(setId) &&
        (entry.searchParams.get('legacy') === '1' || importedExercise || oldPy11)) editor.searchParams.set('legacy', '1');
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
