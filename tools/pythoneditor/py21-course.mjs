import { PY21_DEMO_SET, summarizePy21Demo } from './demo-py21.mjs?v=20261214-py21-substeps1';
import { py21LessonGroups, py21LessonSet } from './py21-lesson.mjs?v=20261218-lesson-code1';
import { PY21_VERSION } from './py21-assessment.mjs?v=20261215-py21-live1';
import { questionGroups } from './navigation.mjs?v=20261017-school-trial1';

export const PY21_COURSE_ID = 'py21';

// 教材の並びと試用の問題IDを明示して対応させる。保存・提出には試用のIDを使う。
const trialExampleIds = new Map([
  ['if', 'p25fd2d9b868d50'],
  ['less', 'p588f0a6675ac56'],
  ['greater', 'pb8a47b70c67a50'],
  ['lottery', 'p0568aebad5015b'],
  ['multiple', 'p7d59059397aa52'],
  ['or', 'p509068dcbf055f'],
  ['not', 'pa5671fc6e97e56'],
  ['and', 'p22a0a25e0b2f50'],
  ['elif', 'p903d7970fa2e59'],
  ['nested', 'pa42ca23759ef5d']
]);
const references = new Map(py21LessonSet.questions.map(q => [
  q.kind === 'explanation' ? q.questionId : trialId(q), q
]));

function trialId(reference) {
  return 'py21nb_' + trialExampleIds.get(reference.questionId.slice(PY21_DEMO_SET.length + 1));
}

export function trialLessonReference(q) {
  return q?.version === PY21_VERSION ? references.get(q.questionId) : undefined;
}

export function buildTrialCourse(catalog) {
  const notebook = catalog.sets.find(set => set.setId === 'py21nb');
  const exerciseSets = ['py21a', 'py21b'].map(id => catalog.sets.find(set => set.setId === id));
  if (notebook?.questions.length !== trialExampleIds.size || exerciseSets.some(set => !set?.questions.length)) {
    throw new Error('条件分岐の例文練習とA・B演習を取得できませんでした。');
  }
  const lesson = py21LessonSet.questions.map(reference => {
    if (reference.kind === 'explanation') return { ...reference, setId: 'py21nb', version: PY21_VERSION };
    const question = notebook.questions.find(q => q.questionId === trialId(reference) && q.version === PY21_VERSION);
    if (!question) throw new Error('例文練習と教材の対応を確認できません。');
    return { ...question, title: reference.title, prompt: reference.prompt };
  });
  return { setId: PY21_COURSE_ID, title: py21LessonSet.title, lesson, exerciseSets,
    questions: [...lesson, ...exerciseSets.flatMap(set => set.questions)] };
}

export function py21CourseGroups(course) {
  return [
    ...py21LessonGroups(course.lesson, q => trialLessonReference(q).questionId),
    ...course.exerciseSets.map(set => ({ title: set.title, groups: questionGroups(set.questions) }))
  ];
}

export function summarizeTrialExamples(trials) {
  return summarizePy21Demo(trials.flatMap(trial => {
    const reference = trialLessonReference(trial.source);
    return reference?.kind === 'explanation' || !reference ? [] : [{ ...trial, source: reference }];
  }));
}
