import test from 'node:test';
import assert from 'node:assert/strict';
import { unitPractice } from '../course-activities.mjs';
import { ProductionCourse, isLegacyColabGrade, legacyLinks } from '../production-course.mjs';
import { exampleActivities } from '../course-activities-data.mjs';
import { productionTestUnits } from '../production-test.mjs';
import { matchesPracticeStep, practiceQuestions, practiceSteps } from '../course-practice-checks.mjs';

test('旧版は公開中の同一単元の配付先だけを使う', () => {
  const nb = {id:'py21nb', fileName:'sample.ipynb', release:true,
    url:'https://script.google.com/exec?type=file&target=py21nb'};
  const page = {id:'py21',fileName:'py21.html',release:true,practiceFile:[nb],questionFile:[
    {...nb,release:false}, {...nb,id:'py22a'}, {...nb,fileName:'sample.html'},
    {...nb,url:nb.url.replace('script.google.com','example.org')}, {...nb,url:nb.url.replace('py21nb','py21b')}]};
  assert.deepEqual(legacyLinks(page,'py21').map(x=>x.href),['../../py21.html',nb.url]);
  assert.deepEqual(legacyLinks({...page,release:false}, 'py21'),[]);
  assert.deepEqual(legacyLinks(page,'py22'),[]);
  assert.equal(legacyLinks({...page,practiceFile:false,questionFile:false},'py21').length,1);
});

test('旧Colabを使った2026年度の高校生を進級後も同じ範囲で案内する', () => {
  const grades = [0, 1, 2, 3, 4, 5, 6];
  const eligible = date => grades.filter(grade => isLegacyColabGrade(grade, Date.parse(date)));
  assert.deepEqual(eligible('2026-12-20T12:00:00+09:00'), [4, 5, 6]);
  assert.deepEqual(eligible('2027-03-31T14:59:59Z'), [4, 5, 6]);
  assert.deepEqual(eligible('2027-03-31T15:00:00Z'), [5, 6]);
  assert.deepEqual(eligible('2028-04-01T00:00:00+09:00'), [6]);
  assert.deepEqual(eligible('2029-04-01T00:00:00+09:00'), []);
  for (const grade of [undefined, null, '4', 4.5, 7]) {
    assert.equal(isLegacyColabGrade(grade, Date.parse('2026-12-20T12:00:00+09:00')), false);
  }
});

test('公開例題22件は個別に確認できる設問または手順を備える', () => {
  const examples = Object.values(exampleActivities).flat();
  assert.equal(new Set(examples.map(a=>a.id)).size,22);
  assert.equal(examples.filter(item => item.questions).length, 16);
  for (const a of examples) {
    assert.equal(a.kind,'example');
    assert.ok(a.code && a.task, a.id);
    if (a.questions) {
      assert.equal(practiceQuestions(a).length, 2, a.id);
      assert.equal(a.steps, undefined, a.id);
    } else {
      assert.ok(a.why && practiceSteps(a).length >= 2, a.id);
    }
    const unit = productionTestUnits.find(u=>a.id.startsWith(u.id+'-'));
    assert.ok(unitPractice(unit,undefined,[]).some(item=>item.id===a.id));
  }
});

test('コードを読む練習の設問は選択肢に含まれる正答を持つ', () => {
  const practice = exampleActivities.py22[0];
  const questions = practiceQuestions(practice);
  assert.deepEqual(questions.map(question => question.answer), ['終了 10', '4\n5\n終了 6']);
  const [first] = questions;
  assert.deepEqual(practiceQuestions({ questions: [{ ...first, answer: '終了 6' }] }), []);
  assert.deepEqual(practiceQuestions({ questions: [{ ...first, choices: [first.answer, first.answer] }] }), []);
});

test('1-1の例題は商と余りを数式だけで確認する', () => {
  const example = exampleActivities.py11[0];
  assert.equal(example.code, '4 * (-9 // 4) + (-9 % 4)');
  assert.deepEqual(practiceQuestions(example).map(question => question.answer), ['-3 と 3', '2 と 1']);
  assert.doesNotMatch(JSON.stringify(example), /print/);
});

test('配付された読む例題は、Cだけの単元でも練習の一覧に入る', () => {
  const item = {kind:'exercise', id:'py33-reading', code:'2 + 3',
    questions:[{prompt:'式の値は？',choices:['4','5'],answer:'5',explanation:'2と3を足すと5です。'}]};
  const set = {setId:'py33c',questions:[]};
  const unit = productionTestUnits.find(unit => unit.id === 'py33');
  const course = Object.assign(Object.create(ProductionCourse.prototype), {
    unit, lessonId:'demo-py33',
    host:{sets:() => [set]},
    activities:{items:() => unitPractice(unit,[item],[])}
  });
  assert.deepEqual(course.extraSteps(set).map(step => step.questionId), ['practice-py33-reading']);
  assert.equal(unitPractice(unit,[],[]).some(candidate => candidate.id === item.id), false);
});

const run = (programStdout, rest = {}) => ({
  outcome:'success', truncated:false, code:'', inputs:[], programStdout, ...rest
});

test('条件に合う出力と入力でだけ手順を確認し、途中停止や近い値は受け入れない', () => {
  const [initial, changed] = practiceSteps(exampleActivities.py43[0]);
  const base = run('[1, 2, 3, 4, 5, 6, 7, 8] 7 0\n', {code:'early = True'});
  const then = run('[1, 2, 3, 4, 5, 6, 7, 8] 28 0\n', {code:'early = False'});
  assert.equal(matchesPracticeStep(initial, base), true);
  assert.equal(matchesPracticeStep(changed, base), false);
  assert.equal(matchesPracticeStep(changed, then), true);
  for (const wrong of [{...then,programStdout:then.programStdout.replace('28','27')},
    {...then,outcome:'error'}, {...then,outcome:'stopped'}, {...then,truncated:true}]) {
    assert.equal(matchesPracticeStep(changed, wrong), false);
  }
  const [plain] = practiceSteps(exampleActivities.py21[0]);
  assert.equal(matchesPracticeStep(plain, run('[blue]\nはい\n',{inputs:[{value:'blue'}]})), true);
  assert.equal(matchesPracticeStep(plain, run('[blue]\nはい\n',{inputs:[{value:'blue '}]})), false);
  assert.equal(matchesPracticeStep(plain, run('[blue]\nはい\n',{inputs:[{value:'blue',eof:true}]})), false);
});

test('同じ出力でも方法が指定された手順は対応するコードを確かめる', () => {
  const [early, full] = practiceSteps(exampleActivities.py43[0]).slice(-2);
  assert.equal(early.output, full.output);
  const result = run(early.output,{code:'early = True'});
  assert.equal(matchesPracticeStep(early,result), true);
  assert.equal(matchesPracticeStep(full,result), false);
});

test('乱数の確認は個数、推定値の範囲と実際の差を使う', () => {
  const [step] = practiceSteps(exampleActivities.py53[0]);
  const valid = '100 [3.2, 3.0, 3.4] 0.4\n1000 [3.12, 3.14, 3.16] 0.04\n10000 [3.1404, 3.14, 3.1408] 0.0008';
  assert.equal(matchesPracticeStep(step,run(valid)), true);
  assert.equal(matchesPracticeStep(step,run(valid.replace(' 0.0008',' 0.001'))), false);
  assert.equal(matchesPracticeStep(step,run(valid.replace('3.2', '4.2'))), false);
  assert.equal(matchesPracticeStep(step,run(valid.replace('3.2', '3.201'))), false);
});

test('無配点の復習は学校接続の単元を照合し、既存テストの採点後に案内する', () => {
  const unit = productionTestUnits.find(u=>u.id==='py11');
  const a = {kind:'review',id:'py11-extra',code:'print(1)',choices:['1','0']};
  const list = quiz => unitPractice(unit,[a,{...a,id:'py12-extra'}],quiz).filter(x=>x.kind==='review');
  assert.deepEqual(list([]),[{...a,locked:true}]);
  assert.deepEqual(list([{score:{score:0,maxScore:1}}]),[{...a,locked:false}]);
  assert.ok(!unitPractice(unit,[],[]).some(x=>x.kind==='review'));
});
