const test = require('node:test');
const assert = require('node:assert/strict');
const review = require('../grading-review.js');

const proof = {targetId:'html16-01',fileKey:'1'.repeat(32)};
const saved = {targetId:proof.targetId,sourceSha256:'a'.repeat(64),result:{state:'graded',rubricVersion:'2026-09-normal-gss-draft-1'}};
const position = {group:{title:'個人情報保護法の義務'},row:{label:'大項目'},check:{passed:false,label:'第1階層'},groupIndex:2,rowIndex:0,checkIndex:0};
const item = review.checkpoint(position,saved);
function memory() {
  const items = new Map();
  return {getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value),key:index=>[...items.keys()][index],
    removeItem:key=>items.delete(key),get length(){return items.size;}};
}

test('確定した☆だけに実際の確認条件に基づく理由を用意する', () => {
  assert.match(item.label,/個人情報保護法の義務／大項目／第1階層/);
  assert.match(item.reason,/同じ最上位リスト/);
  for (const passed of [true,null]) assert.equal(review.checkpoint({...position,check:{...position.check,passed}},saved),null);
  assert.equal(review.checkpoint(position,{...saved,sourceSha256:''}),null);
});

test('HTML14の表示用チェックで確定した☆には、凍結採点が確認待ちでも理由を出す', () => {
  const image = review.checkpoint({...position,row:{label:'写真02'},check:{label:'画像',passed:false}},
    {...saved,targetId:'html14-01',result:{...saved.result,state:'needs_review'}});
  assert.match(image.reason,/srcに指定したフォルダ名とファイル名/);
});

test('同じ配付ファイルの編集前後の閲覧を残し、選択した対象だけを送る', () => {
  const storage = memory();
  let now = 1000;
  const initial = review.create(storage,{...proof,now:()=>now++});
  const secondTab = review.create(storage,{...proof,now:()=>now++});
  assert.equal(initial.snapshot(),null);
  const first = initial.record(item);
  const revised = secondTab.record({...item,sourceSha256:'b'.repeat(64)});
  const reopened = review.create(storage,proof);
  assert.deepEqual(reopened.snapshot(),{v:1,events:[first,revised]});
  assert.deepEqual(reopened.snapshot(revised),{v:1,events:[first,revised],selectedCheckId:item.checkId});
  assert.equal(review.create(storage,{...proof,fileKey:'2'.repeat(32)}).snapshot(),null);
  assert.equal(review.create(storage,{...proof,targetId:'html15-01'}).snapshot(),null);
});

test('保存領域が使えなくても表示済みの履歴と選択項目を提出時に渡せる', () => {
  const storage = {getItem(){throw Error();},setItem(){throw Error();}};
  let now = 1000;
  const journal = review.create(storage,{...proof,now:()=>now++});
  const selected = journal.record(item);
  for (let i=0; i<42; i++) journal.record({...item,checkId:item.checkId + '.' + i});
  const snapshot = journal.snapshot(selected);
  assert.equal(snapshot.events.length,40);
  assert.deepEqual(snapshot.events[0],selected);
  assert.equal(snapshot.selectedCheckId,selected.checkId);
  assert.equal(journal.record({...item,reason:''}),null);
});
