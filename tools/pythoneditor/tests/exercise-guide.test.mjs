import test from 'node:test';
import assert from 'node:assert/strict';
import { guidedInputs, templateBlanks } from '../exercise-guide.mjs';

const templateCode = 'a = 初期値\nwhile 条件式:\n    a = 式';
const question = {setId: 'py22a', version: 'py22-review-20261219-v1', questionId: 'py22a_1-02', templateCode};

test('書き換えの案内は現行の対象5問に限定し、空白や追記したコメントは選択しない', () => {
  for (const key of ['1-01','1-02','2-01','2-02','2-03']) {
    const q = {...question, questionId: 'py22a_' + key};
    const lines = ['# a = 初期値', 'a=初期値', 'while 条件式 : # 条件式', '    a= 式  # 式'];
    const slots = templateBlanks(q, lines.join('\n'));
    assert.deepEqual(slots.map(s => s.word), ['初期値','条件式','式']);
    for (const {word, from, to} of slots) {
      assert.equal(from.line, to.line);
      assert.equal(lines[from.line].slice(from.ch, to.ch), word);
    }
  }
  for (const difference of [{setId: 'py22b'}, {questionId: 'py22a_4-01'}, {version: 'old'}]) {
    assert.deepEqual(templateBlanks({...question,...difference}, templateCode), []);
  }
});

test('書き換え済みの行、別の式や識別子、コメント、文字列を空欄に戻さない', () => {
  const text = 'a = 0 # 初期値\nwhile 条件式:\n  a = 式 + 1\n  print("条件式")\na=式名\nn=式';
  assert.deepEqual(templateBlanks(question, text).map(s => s.word), ['条件式']);
  assert.deepEqual(templateBlanks(question, text.replace('条件式', 'a < 2')), []);
});

test('同じコードの入力切り替えを他の演習、旧版、異なるケースには適用しない', () => {
  const q = {setId: 'py22c', questionId: 'py22c_1-01', version: 'py22c-1-20261221-v1'};
  const cases = ['mixed','empty','cancel'].map(id => ({id, inputs: ['0']}));
  assert.ok(guidedInputs(q,{cases}));
  assert.ok(!guidedInputs(q));
  assert.ok(!guidedInputs(q,{cases: cases.toReversed()}));
  assert.ok(!guidedInputs({...q,version:'old'},{cases}));
  assert.ok(!guidedInputs({...q,setId:'another'},{cases}));
});

test('2-4の演習Cは指定の3入力を同じコード欄で切り替える', () => {
  const q = {setId:'py24c', questionId:'py24c_1-01', version:'py24c-1-20261227-v1'};
  const cases = ['five','one','zero'].map((id, i) => ({id, inputs:[['5','1','0'][i]]}));
  assert.ok(guidedInputs(q, {cases}));
  assert.ok(!guidedInputs(q, {cases:cases.toReversed()}));
  assert.ok(!guidedInputs({...q,version:'old'}, {cases}));
  assert.ok(!guidedInputs({...q,setId:'py24a'}, {cases}));
  assert.ok(!guidedInputs(q, {cases:[cases[0], cases[1], {id:'zero'}]}));
});

test('2-5 問3の4問は新旧の条件欄だけを選択し、解答後には解除する', () => {
  for (let i = 1; i <= 4; i++) {
    const q = {setId:'py25a', questionId:'py25a_3-0'+i, version:'py25-review-20261219-v1', templateCode:'    if 条件式:'};
    for (const word of ['__条件式__', '条件式']) {
      const code = '    if ' + word + ': # 条件式';
      const [slot] = templateBlanks(q, code);
      assert.equal(code.slice(slot.from.ch, slot.to.ch), word);
      assert.deepEqual(templateBlanks(q, code.replace(word, 'i == j')), []);
      assert.deepEqual(templateBlanks({...q, questionId:'py25a_2-01'}, code), []);
    }
  }
});

test('2-5 の修正後の採点は3件。雛形の確認を含む評価設定は対象外', () => {
  const q = {setId:'py25c', questionId:'py25c_1-01', version:'py25c-1-20261227-v1'};
  const cases = ['square','multiple','prime'].map((id, i) => ({id, inputs: [String(25 + 2 * i)]}));
  assert.ok(guidedInputs(q, {cases}));
  assert.ok(!guidedInputs(q, {cases: [{id:'before',inputs:['27']}, ...cases]}));
  assert.ok(!guidedInputs(q, {cases: cases.toReversed()}));
  assert.ok(!guidedInputs({...q, version:'v0'}, {cases}));
});

test('3-1は出力を4件で採点する探索と、3件の集計だけを入力タブにする', () => {
  const search = {setId:'py31a', questionId:'py31a_2-03', version:'py31-review-20261219-v1'};
  const cases = [55,58,87,99].map(value => ({value}));
  const credit = [{mode:'all-output'}];
  assert.ok(guidedInputs(search, {cases, credit}));
  assert.ok(!guidedInputs(search, {cases, credit:[]}));
  assert.ok(!guidedInputs(search, {cases:cases.slice(0,3), credit}));
  const count = {setId:'py31b', questionId:'py31b_3-count', version:'py31b-count-20261227-v1'};
  const lists = ['mixed','empty','repeated'].map((id, i) => ({id, inputs:[String(i+1)]}));
  assert.ok(guidedInputs(count, {cases:lists}));
  assert.ok(!guidedInputs({...count,questionId:'py31b_3-01'}, {cases:lists}));
});

test('3-2 groups each function and all three shopping input triples in order', () => {
  for (const [questionId,values] of [['py32a_2-double',[5,0,-3]],['py32a_3-even',[8,7,0]],['py32a_4-count',[1,2,3]]]) {
    const q = {setId:'py32a',questionId,version:'py32a-functions-20261227-v1'};
    const cases = ['first','second','third'].map((id,i)=>({id,inputs:[String(values[i])]}));
    assert.ok(guidedInputs(q,{cases}));
    assert.ok(!guidedInputs({...q,version:'colab-import-20261014-v1'},{cases}));
    assert.ok(!guidedInputs(q,{cases:cases.slice(1)}));
  }
  const q = {setId:'py32c',questionId:'py32c_1-01',version:'py32c-1-20261221-v1'};
  const cases = [{id:'standard',inputs:['3','2','80']},{id:'none',inputs:['0','2','80']},{id:'price',inputs:['3','2','50']}];
  assert.ok(guidedInputs(q,{cases}));
  assert.ok(!guidedInputs(q,{cases:cases.slice().reverse()}));
});

test('3-3・3-4・4-5は対応する版で確認番号と順序がそろった場合だけチェックタブを使う', () => {
  const numbered = ids => ids.map((id, index) => ({id, inputs: [String(index + 1)]}));
  for (const [questionId, version, cases] of [
    ['py33a_4-02', 'py33a-matrix-20261227-v1', numbered(['first', 'second', 'third'])],
    ['py33b_3-02', 'py33b-matrix-20261227-v1', [
      {id:'grid',inputs:['9','5']}, {id:'small',inputs:['4','3']},
      {id:'column',inputs:['1','4']}, {id:'row',inputs:['4','1']}
    ]],
    ['py33c_1-01', 'py33c-1-20261221-v1', numbered(['transpose', 'isolated', 'shared'])],
    ['py34c_1-01', 'py34c-1-20261221-v1', numbered(['ordinary', 'empty', 'same', 'new'])],
    ['py45c_1-01', 'py45c-1-20261221-v1', numbered(['equal', 'start', 'end', 'middle', 'empty'])]
  ]) {
    const q = {setId: questionId.split('_')[0], questionId, version};
    assert.ok(guidedInputs(q, {cases}));
    assert.ok(!guidedInputs({...q, version:'old'}, {cases}));
    assert.ok(!guidedInputs(q, {cases:cases.toReversed()}));
    assert.ok(!guidedInputs(q, {cases:[{...cases[0], inputs:['0']}, ...cases.slice(1)]}));
    assert.ok(!guidedInputs(q, {cases:cases.slice(1)}));
  }
});
