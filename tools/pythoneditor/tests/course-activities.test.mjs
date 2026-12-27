import test from 'node:test';
import assert from 'node:assert/strict';
import { practiceTips } from '../course-lesson-tips.mjs';
import { CourseActivities, unitPractice } from '../course-activities.mjs';
import { ProductionCourse, isLegacyColabGrade, legacyLinks } from '../production-course.mjs';
import { exampleActivities } from '../course-activities-data.mjs';
import { productionTestUnits } from '../production-test.mjs';
import { allowCheckPreview, matchesPracticeStep, piEstimateRows, practiceQuestions, practiceSteps } from '../course-practice-checks.mjs';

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
  const item = {kind:'exercise', id:'py34-reading', code:'2 + 3',
    questions:[{prompt:'式の値は？',choices:['4','5'],answer:'5',explanation:'2と3を足すと5です。'}]};
  const set = {setId:'py34c',questions:[]};
  const unit = productionTestUnits.find(unit => unit.id === 'py34');
  const course = Object.assign(Object.create(ProductionCourse.prototype), {
    unit, lessonId:'demo-py34',
    host:{sets:() => [set]},
    activities:{items:() => unitPractice(unit,[item],[])}
  });
  assert.deepEqual(course.extraSteps(set).map(step => step.questionId), ['practice-py34-reading']);
  assert.equal(unitPractice(unit,[],[]).some(candidate => candidate.id === item.id), false);
});

test('4-1の旧例題は以前の配付に含まれていても順路から外す', () => {
  const unit = productionTestUnits.find(u => u.id === 'py41');
  const previous = {id:'py41-2',kind:'exercise',code:'',choices:[]};
  assert.equal(unitPractice(unit,[previous],[]).some(item => item.id === previous.id),false);
});

test('関連する演習の版が複数あっても、例題は指定の位置に一度だけ入る', () => {
  for (const [id, anchor, before] of [
    ['py23-4','py23b_2-02'], ['py24-2','py24a_1-03'], ['py25-2','py25b_4-01'],
    ['py31-2','py31b_3-01',true], ['py44-2','py44a_2-01']
  ]) {
    const unit = productionTestUnits.find(u => u.id === id.slice(0,4));
    const sets = unit.exercises.map(setId => ({ setId, questions:anchor.startsWith(setId)
      ? [{questionId:'first'}, {questionId:anchor,version:'1'}, {questionId:anchor,version:'2'}, {questionId:'last'}]
      : [{questionId:'other'}] }));
    const initial = structuredClone(sets);
    const item = {id,kind:'exercise',code:'',choices:[]};
    let available = sets, authorized = [item];
    const course = Object.assign(Object.create(ProductionCourse.prototype), {
      unit, host:{sets:() => available}, activities:{items:() => unitPractice(unit,authorized,[])}
    });
    const ordered = () => course.exerciseLists.flatMap(s => course.steps(s).map(q => q.questionId));
    const extra = 'practice-' + id;
    const owner = sets.find(s => anchor.startsWith(s.setId));
    assert.deepEqual(course.steps(owner).map(q => q.questionId), ['first',
      ...(before ? [extra,anchor,anchor] : [anchor,anchor,extra]), 'last']);
    assert.equal(ordered().filter(q => q === extra).length,1);
    assert.deepEqual(sets,initial);
    if (owner !== sets[0]) {
      available = [sets[0]];
      assert.deepEqual(ordered(),['other',extra]);
    }
    authorized = [];
    assert.equal(ordered().includes(extra),false);
  }
});

const run = (programStdout, rest = {}) => ({
  outcome:'success', truncated:false, code:'', inputs:[], programStdout, ...rest
});

test('5-2の時刻5の例題は3通りと4通りの結果を区別し、誤差や計算回数を確認する', () => {
  const item = exampleActivities.py52.find(entry => entry.id === 'py52-1');
  const [first, second] = practiceSteps(item);
  const original = '基準値 13.5335\n1 5 7.776 5.7575\n0.5 10 10.7374 2.7961\n0.2 25 12.4364 1.0971';
  const added = original + '\n0.1 50 12.9886 0.5449';
  assert.equal(matchesPracticeStep(first, run(original)), true);
  assert.equal(matchesPracticeStep(first, run(added)), false);
  assert.equal(matchesPracticeStep(second, run(original)), false);
  assert.equal(matchesPracticeStep(second, run(added)), true);
  for (const output of ['', added.replace('0.5449', '0.545'), added.replace('0.1 50', '0.1 25')])
    assert.equal(matchesPracticeStep(second, run(output)), false);
  assert.equal(matchesPracticeStep(second, run(added, { truncated:true })), false);
});

test('関数の補足は5-2と5-3の例題に出てくる呼び出しだけに対応する', () => {
  for (const unit of ['py52', 'py53']) {
    const item = exampleActivities[unit][0];
    const tips = practiceTips[item.id];
    assert.deepEqual(tips.map(t => t.phrase), unit === 'py52' ? ['math.exp()', 'round()', 'abs()'] : ['round()']);
    for (const tip of tips) assert.ok(item.code.includes(tip.phrase.slice(0, -1)));
    const round = tips.find(t => t.phrase === 'round()');
    assert.match(round.text, /第4位/);
    assert.ok(round.text.includes('5 / dt') === (unit === 'py52'));
  }
});

test('条件に合う出力と入力でだけ手順を確認し、途中停止や近い値は受け入れない', () => {
  const exercise = exampleActivities.py43[0];
  const [initial, changed] = practiceSteps(exercise);
  const base = run('[1, 2, 3, 4, 5, 6, 7, 8] 7 0\n', {code:exercise.code});
  const then = run('[1, 2, 3, 4, 5, 6, 7, 8] 28 0\n', {code:exercise.code.replace('early = True', 'early = False')});
  assert.equal(matchesPracticeStep(initial, base), true);
  assert.equal(matchesPracticeStep(changed, base), false);
  assert.equal(matchesPracticeStep(changed, then), true);
  for (const wrong of [{...then,programStdout:then.programStdout.replace('28','27')},
    {...then,outcome:'error'}, {...then,outcome:'stopped'}, {...then,truncated:true}]) {
    assert.equal(matchesPracticeStep(changed, wrong), false);
  }
  const plain = {inputs:['blue'], output:'[blue]\nはい'};
  assert.equal(matchesPracticeStep(plain, run('[blue]\nはい\n',{inputs:[{value:'blue'}]})), true);
  assert.equal(matchesPracticeStep(plain, run('[blue]\nはい\n',{inputs:[{value:'blue '}]})), false);
  assert.equal(matchesPracticeStep(plain, run('[blue]\nはい\n',{inputs:[{value:'blue',eof:true}]})), false);
});

test('2-1の文字列比較は、各チェックの値・条件・出力を区別し、実行前はスキップしない', () => {
  assert.equal(allowCheckPreview, false);
  const example = exampleActivities.py21.find(x => x.id === 'py21-1');
  assert.doesNotMatch(example.code, /input\(/);
  const steps = practiceSteps(example);
  assert.equal(steps.length, 6);
  const words = ['blue','Blue','blue ','','blue','Blue'];
  const expected = ['はい','いいえ','いいえ','いいえ','いいえ','はい'];
  steps.forEach((test, i) => {
    const op = i < 4 ? '==' : '!=';
    const source = example.code.replace('word = "blue"', "word='" + words[i] + "' # 代入").replace(' == ', op);
    const result = run('[' + words[i] + ']\n' + expected[i] + '\n', {code:source});
    assert.deepEqual(steps.filter(s => matchesPracticeStep(s, result)), [test]);
    assert.equal(matchesPracticeStep(test, {...result, code: source.replace(op, i < 4 ? '!=' : '==')}), false);
    assert.equal(matchesPracticeStep(test, {...result, inputs:[{value:words[i]}]}), false);
    assert.equal(matchesPracticeStep(test, {...result, programStdout:result.programStdout + '追加'}), false);
    assert.equal(matchesPracticeStep(test, {...result, code: 'print("表示だけ")'}), false);
  });
  const extra = run('[blue  ]\nいいえ\n',{code:example.code.replace('blue','blue  ')});
  assert.equal(matchesPracticeStep(steps[2], extra), false);
});

test('2-1の年齢は確認済みの保存単位と選択肢を保ち、4つの年齢に対応する', () => {
  const example = exampleActivities.py21.find(x => x.id === 'py21-4');
  assert.equal(example.version ?? '1', '1');
  const [bounds, strict] = practiceQuestions(example);
  const ages = [12,13,19,20];
  assert.deepEqual(bounds.columns, ages.map(age => 'age = ' + age));
  assert.ok(bounds.choices.every(choice => choice.split('、').length === ages.length));
  assert.equal(bounds.answer, ages.map(age => age >= 13 && age < 20 ? 'True' : 'False').join('、'));
  assert.equal(strict.answer, 'False');
});

test('4-3の早期終了は配列・フラグ・実行結果がそろった1手順だけを確認する', () => {
  const item = exampleActivities.py43[0];
  const steps = practiceSteps(item);
  assert.equal(steps.length, 6);
  const arrays = ['1,2,3,4,5,6,7,8', '1,2,4,3,5,6,7,8', '8,7,6,5,4,3,2,1'];
  const results = ['7 0', '28 0', '13 1', '28 1', '28 28', '28 28'];
  steps.forEach((step, i) => {
    const values = arrays[Math.floor(i / 2)];
    const code = item.code.replace(/^a = .*\nearly = True/, 'a=[' + values + '] # 試行\nearly=' + (i % 2 ? 'False' : 'True'));
    const output = '[1, 2, 3, 4, 5, 6, 7, 8] ' + results[i];
    assert.deepEqual(steps.filter(candidate => matchesPracticeStep(candidate, run(output, {code}))), [step]);
    assert.equal(matchesPracticeStep(step, run(output, {code:code.replace(values,'2,1,3,4,5,6,7,8')})), false);
    assert.equal(matchesPracticeStep(step, run(output, {code:code.replace('a=[','#a=[')})), false);
    assert.equal(matchesPracticeStep(step, run(output, {code:code.replace('early=', 'a=[2,1,3,4,5,6,7,8]\nearly=')})), false);
    assert.equal(matchesPracticeStep(step, run(output + ' 1', {code})), false);
  });
});

test('公開例題は通常の代入で更新し、交換は一時変数を使う', () => {
  for (const item of Object.values(exampleActivities).flat()) {
    assert.doesNotMatch(item.code, /(?:[-+*%]|\/{1,2})=/);
    assert.doesNotMatch(item.code, /\], a\[.+?\] = a\[/);
  }
  for (const unit of ['py43', 'py44', 'py46']) assert.match(exampleActivities[unit][0].code, /tmp = a\[/);
});

test('乱数の確認は個数、推定値の範囲と実際の差を使う', () => {
  const [step] = practiceSteps(exampleActivities.py53[0]);
  const valid = '100 [3.2, 3.0, 3.4] 0.4\n1000 [3.12, 3.14, 3.16] 0.04\n10000 [3.1404, 3.14, 3.1408] 0.0008';
  assert.equal(matchesPracticeStep(step,run(valid)), true);
  assert.equal(matchesPracticeStep(step,run(valid.replace(' 0.0008',' 0.001'))), false);
  assert.equal(matchesPracticeStep(step,run(valid.replace('3.2', '4.2'))), false);
  assert.equal(matchesPracticeStep(step,run(valid.replace('3.2', '3.201'))), false);
});

test('円周率の2回の確認で同じ結果や差の増加も受け入れ、比較には出力どおりの値を使う', () => {
  const steps = practiceSteps(exampleActivities.py53[0]);
  assert.equal(steps.length, 2);
  const output = '100 [3.2, 3.2, 3.2] 0.0\n1000 [3.12, 3.14, 3.16] 0.04\n10000 [3.1404, 3.14, 3.1408] 0.0008';
  for (const step of steps) {
    assert.ok(matchesPracticeStep(step, run(output)));
    assert.ok(!matchesPracticeStep(step, run(output, {truncated:true})));
    assert.ok(!matchesPracticeStep(step, run('')));
  }
  const rows = piEstimateRows(output);
  assert.deepEqual(rows.map(r => r.spread), ['0.0', '0.04', '0.0008']);
  assert.deepEqual(rows[2].estimates, ['3.1404', '3.14', '3.1408']);
  assert.equal(piEstimateRows(output.replace('1000 ', '500 ')), undefined);
});

test('無配点の復習は学校接続の単元を照合し、既存テストの採点後に案内する', () => {
  const unit = productionTestUnits.find(u=>u.id==='py11');
  const a = {kind:'review',id:'py11-extra',code:'print(1)',choices:['1','0']};
  const list = quiz => unitPractice(unit,[a,{...a,id:'py12-extra'}],quiz).filter(x=>x.kind==='review');
  assert.deepEqual(list([]),[{...a,locked:true}]);
  assert.deepEqual(list([{score:{score:0,maxScore:1}}]),[{...a,locked:false}]);
  assert.ok(!unitPractice(unit,[],[]).some(x=>x.kind==='review'));
});

test('解説からの復習は配付された単元の例題に一度だけ挿入する', () => {
  const review = { kind:'review', access:'lesson', code:'print(8)', task:'例', question:'表示は？',
    choices:['8','9'], answer:0, why:'説明' };
  const course = id => {
    const unit = productionTestUnits.find(u => u.id === id);
    const authorized = [{...review,id:id + '-3'}];
    const items = unitPractice(unit, [...authorized,...authorized], []);
    const list = Object.assign(Object.create(ProductionCourse.prototype), {
      unit, lessonId:'demo-' + id, activities:{items:() => items}
    });
    return { items, steps:ids => list.steps({ setId:list.lessonId, questions:ids.map(questionId => ({questionId})) }).map(q => q.questionId) };
  };
  const intro = course('py13');
  assert.equal(intro.items.some(x => x.kind === 'review'),false);
  const after = 'demo-py13-step-91bb05a0';
  assert.deepEqual(intro.steps(['demo-py13-step-def03745',after]),[after,'practice-py13-1']);
  const sort = course('py46');
  const key = 'demo-py46-step-4b157297';
  assert.deepEqual(sort.steps(['a','b','c','d',key]),['a','b','c','d',key,'practice-py46-3','practice-py46-1']);
  const item = sort.items.find(x => x.id === 'py46-3');
  assert.equal(item.optional,true);
  assert.equal(practiceQuestions(item)[0].answer,review.choices[review.answer]);
  const unit = productionTestUnits.find(u => u.id === 'py46');
  for (const input of [[],[{...review,id:'py46-3',access:'review'}],[{...review,id:'py46-3',answer:5}]]) {
    assert.equal(unitPractice(unit,input,[]).some(x => x.id === 'py46-3'),false);
  }
});

test('配付された辞書の比較は入力コードと出力の両方を照合し、末尾の試行を妨げない', () => {
  const unit = productionTestUnits.find(u => u.id === 'py34');
  const code = 'd = {1: 7}\nprint(d.get(2, 42))\nprint(2 in d)\nprint(d.setdefault(2, 42))\nprint(2 in d)\nprint(d[1])';
  const review = {id:'py34-3',kind:'review',access:'lesson',code,choices:['yes','False・True・7'],answer:1,why:'説明'};
  const item = unitPractice(unit,[review],[]).find(x=>x.id===review.id);
  assert.equal(item.afterId,'demo-py34-step-f7db356c');
  const [check] = practiceSteps(item);
  const stdout = '42\nFalse\n42\nTrue\n7\n';
  assert.ok(matchesPracticeStep(check,run(stdout,{code})));
  assert.ok(matchesPracticeStep(check,run(stdout+'8\n',{code:code+'\nprint(8)'})));
  assert.ok(!matchesPracticeStep(check,run(stdout,{code:'print(42)'})));
  assert.ok(!matchesPracticeStep(check,run(stdout.replace('True','False'),{code})));
  assert.ok(!matchesPracticeStep(check,run(stdout,{code,truncated:true})));
});

test('実行型例題は保存済みの手順だけを復元し、配付分は本人の領域で確認する', () => {
  let scope = 'first';
  const room = new CourseActivities({ host: {
    readingCheck: (item, index) => item.access === 'lesson' ? scope === 'first' : index === 0
  } });
  for (const unit of ['py21', 'py43', 'py51', 'py52', 'py53']) {
    const item = exampleActivities[unit].find(x => x.id === unit + '-1');
    assert.deepEqual([...room.practiceChecks(item)], [0]);
    assert.match(room.status(item), /未確認/);
    for (const i of practiceSteps(item).keys()) room.practiceChecks(item).add(i);
    assert.match(room.status(item), /確認済み/);
  }
  const practice = { id: 'py46-2', kind: 'exercise', access: 'lesson', steps: [{label:'test', output:'1'}] };
  room.useWorkspace(scope);
  assert.match(room.status(practice), /確認済み/);
  room.useWorkspace(scope = 'second');
  assert.match(room.status(practice), /未確認/);
  room.useWorkspace(scope = 'first');
  assert.match(room.status(practice), /確認済み/);
});
