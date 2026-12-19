import test from 'node:test';
import assert from 'node:assert/strict';
import { unitPractice } from '../course-activities.mjs';
import { legacyLinks } from '../production-course.mjs';
import { exampleActivities } from '../course-activities-data.mjs';
import { productionTestUnits } from '../production-test.mjs';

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

test('追加例文は提出セットから分け、活動ごとに予想と比較と振り返りを備える', () => {
  const examples = Object.values(exampleActivities).flat();
  assert.equal(new Set(examples.map(a=>a.id)).size,22);
  for (const a of examples) {
    assert.equal(a.kind,'example');
    assert.equal(a.choices.length,new Set(a.choices).size);
    assert.ok(a.code && a.task && a.why && a.compare && a.predict && a.choices[a.answer]);
    const unit = productionTestUnits.find(u=>a.id.startsWith(u.id+'-'));
    assert.ok(unitPractice(unit,undefined,[]).some(item=>item.id===a.id));
  }
});

test('無配点の復習は学校接続の単元を照合し、既存テストの採点後に案内する', () => {
  const unit = productionTestUnits.find(u=>u.id==='py11');
  const a = {kind:'review',id:'py11-extra',code:'print(1)',choices:['1','0']};
  const list = quiz => unitPractice(unit,[a,{...a,id:'py12-extra'}],quiz).filter(x=>x.kind==='review');
  assert.deepEqual(list([]),[{...a,locked:true}]);
  assert.deepEqual(list([{score:{score:0,maxScore:1}}]),[{...a,locked:false}]);
  assert.ok(!unitPractice(unit,[],[]).some(x=>x.kind==='review'));
});
