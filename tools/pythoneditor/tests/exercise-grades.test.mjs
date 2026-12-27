import {test} from 'node:test';
import assert from 'node:assert/strict';
import {codeHash} from '../cloud.mjs';
import {ExerciseGrades, gradeSummary, matchesGrade, planSubmission} from '../exercise-grades.mjs';

const q = {setId:'samplea',questionId:'first',version:'v1',kind:'code'};
const second = {...q,questionId:'second'};
const set = {setId:q.setId,questions:[q,second,{...q,questionId:'demo',kind:'observation'}]};
const policy = () => ({policyHash:'rules',checks:[{points:1},{points:2}]});
const key = n => String(n).padStart(32,'0');
function grade(id,earned,extra={}) {
  return {...q, id:key(id),policyHash:'rules',at:new Date(1700000000000+id).toISOString(),
    earned,total:3,score:earned/3,checks:[],starEarned:earned ? 1 : 0,starTotal:1,submitted:false,...extra};
}
function client() {
  const data = new Map();
  return {session:{stage:{subject:'sample'},scopeId:'test',actorKey:'one',catalog:{sets:[set]}},
    storage:{keys:()=>[...data.keys()],getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    locked:task=>task(), policy, payload:async input=>({...input,scopeId:'test',policyHash:'rules',requestId:key(9)}),
    accept:async raw=>raw};
}
const response = {setId:q.setId,scopeId:'test',actorKey:'one'};

test('旧採点のみなら引き継ぎ、新採点後は最高点を分けても★と未提出記録をすべて残す', () => {
  const c = client();
  c.policy = () => ({ ...policy(), codeRules:{version:2, previousHash:'old'} });
  const old = grade(1,2,{policyHash:'old',total:2,score:1});
  const plan = rows => planSubmission({ ...set, questions:[q] }, c, rows);
  assert.equal(plan([old]).earned,2);
  assert.equal(plan([old]).total,3);
  const item = plan([old,grade(2,1,{starEarned:0}),grade(3,0)]).items[0];
  assert.equal(item.best.id,key(2));
  assert.equal(item.previousBest.id,key(1));
  assert.equal(item.stars,1);
  assert.deepEqual(item.pending,[key(1),key(2),key(3)]);
});

test('highest answer, newest tie and all mistakes survive work-version changes', () => {
  const rows = [grade(1,0),grade(2,3),grade(3,3,{workVersion:'retry'}),grade(4,0),grade(5,3,{version:'v0'})];
  const result = gradeSummary(rows,q);
  assert.equal(result.best.id,key(3));
  assert.equal(result.stars,1);
  assert.deepEqual(result.pending,[1,2,3,4].map(key));
  assert.equal(result.attempts[0].earned,0);
  const plan = planSubmission(set,client(),rows);
  assert.deepEqual([plan.earned,plan.total,plan.items.length,plan.targets.length],[3,6,2,1]);
});

test('a higher legacy score remains the winner without submitting old history twice', () => {
  const plan = planSubmission(set,client(),[grade(1,3,{legacy:true,submitted:true}),grade(2,0)]);
  assert.equal(plan.targets[0].best.id,key(1));
  assert.deepEqual(plan.targets[0].pending,[key(2)]);
  assert.equal(planSubmission(set,client(),[grade(1,3,{legacy:true,submitted:true})]).targets.length,0);
});

test('grading retries the same request and never submits it implicitly', async () => {
  const c = client(), book = new ExerciseGrades(c,()=>true);
  const calls = [];
  c.call = async (action,body) => {
    assert.equal(action,'exerciseGrades');
    calls.push(body.op);
    if (body.op==='list') return {...response,rows:[grade(9,0)]};
    assert.equal(body.workVersion,'retry');
    assert.equal(body.answer.requestId,key(9));
    if (calls.length===1) throw new Error('offline');
    return {...response,id:key(9)};
  };
  await assert.rejects(book.record(q,{version:'retry'},{...q,code:'x'}),/offline/);
  assert.equal(c.storage.keys().length,1);
  const plan = await book.sync(q.setId);
  assert.deepEqual(calls,['grade','grade','list']);
  assert.equal(c.storage.keys().length,0);
  assert.equal(plan.targets[0].best.earned,0);
  assert.equal(book.issues.size,0);
});

test('mismatched account or a changed session cannot acknowledge a pending grade', async () => {
  const c = client();
  let active = true;
  const book = new ExerciseGrades(c,()=>active);
  c.call = async () => ({...response,actorKey:'two',id:key(9)});
  await assert.rejects(book.record(q,q,q),/照合/);
  c.call = async () => {active = false; return {...response,id:key(9)};};
  await assert.rejects(book.sync(q.setId),/接続先/);
  assert.equal(c.storage.keys().length,1);
  assert.equal(book.rows.size,0);
});

test('only matching receipts consume the batch and retry skips confirmed questions', async () => {
  const c = client(), book = new ExerciseGrades(c,()=>true);
  const rows = [grade(1,2),grade(2,1,{...second})], calls = [], accepted = [];
  book.rows.set(q.setId,rows);
  c.call = async (_,body) => {
    calls.push(body);
    const bestId = calls.length===2 ? key(3) : body.bestId;
    return {receipt:{gradeBatch:{bestId,ids:body.ids}}};
  };
  const submit = () => book.submit(planSubmission(set,c,rows),item=>accepted.push(item.questionId));
  assert.equal((await submit()).length,1);
  assert.equal(calls[0].batchId,calls[1].batchId);
  assert.equal((await submit()).length,0);
  assert.deepEqual(calls.map(entry=>entry.questionId),['first','second','second']);
  assert.deepEqual(accepted,['first','second']);
  assert.equal(planSubmission(set,c,rows).targets.length,0);
});

test('an edited draft or input is not represented as the last graded version', async () => {
  const row = {inputHash:await codeHash(JSON.stringify(['x','a']))};
  assert.equal(await matchesGrade(row,{code:'x',stdin:'a'}),true);
  assert.equal(await matchesGrade(row,{code:'y',stdin:'a'}),false);
  assert.equal(await matchesGrade(row,{code:'x',stdin:'b'}),false);
});

test('単一式に移行したセットでは採点履歴の照会も版別に行う',async()=>{
  for (const [legacy,expression] of [[false,true],[true,false],[false,false]]) {
    const fake=client();
    fake.session.stage={subject:'py11',legacyExercises:legacy};
    const setId='py11c';
    fake.session.catalog.sets=[{setId,questions:[{...q,setId}]}];
    fake.policy=()=>expression?{...policy(),integerExpression:{}}:policy();
    fake.call=async (name,body)=>{
      assert.equal(name,'exerciseGrades');
      assert.deepEqual(body,{scopeId:'test',setId,op:'list',...(legacy?{legacy:true}:expression?{expressionC:true}:{})});
      return {scopeId:'test',actorKey:'one',setId,rows:[]};
    };
    await new ExerciseGrades(fake,()=>true).load(setId);
  }
});

test('carry only the declared prior grading policy through retry and set history', async () => {
  const c = client(), book = new ExerciseGrades(c,()=>true);
  c.call = async () => { throw new Error('offline'); };
  await assert.rejects(book.record(q,{version:'retry'},{...q,code:'x'}),/offline/);
  c.policy = () => ({...policy(),policyHash:'current',study:{compatiblePolicyHashes:['rules']}});
  const old = grade(9,3);
  c.call = async (_,body) => {
    if (body.op === 'list') return {...response,rows:[old,grade(10,2,{policyHash:'current'})]};
    assert.equal(body.answer.policyHash,'rules');
    return {...response,id:key(9)};
  };
  const plan = await book.sync(q.setId);
  assert.equal(plan.targets[0].best.id,old.id);
  assert.equal(c.storage.keys().length,0);
  c.call = async () => ({...response,rows:[grade(11,3,{policyHash:'other'})]});
  await assert.rejects(book.load(q.setId),/照合/);
});

test('3-2 retries a moved grade from A under B without moving other drafts or prior editions', async () => {
  const c = client();
  const moved = {...q,setId:'py32b',questionId:'py32a_2-01',version:'py32-review-20261219-v1'};
  c.session.stage.subject = 'py32';
  c.session.catalog.sets = [{setId:'py32b',questions:[moved]}];
  const book = new ExerciseGrades(c,()=>true);
  for (const [i,item] of [moved,{...moved,questionId:'py32a_1-01'},{...moved,version:'colab-import-20261014-v1'}].entries()) {
    c.storage.setItem(book.prefix+'py32a.'+key(i),JSON.stringify({workVersion:item.version,
      answer:{questionId:item.questionId,version:item.version,scopeId:'test',policyHash:'rules',requestId:key(i)}}));
  }
  const calls = [];
  c.call = async (_,body) => {
    assert.equal(body.setId,'py32b');
    calls.push(body.op);
    if (body.op === 'list') return {...response,setId:'py32b',rows:[]};
    assert.equal(body.answer.requestId,key(0));
    return {...response,setId:'py32b',id:key(0)};
  };
  await book.sync('py32b');
  await book.sync('py32b');
  assert.deepEqual(calls,['grade','list','list']);
  assert.deepEqual(c.storage.keys(),[1,2].map(i=>book.prefix+'py32a.'+key(i)));
});
