import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { LOCAL_ASSESSMENT_ENGINE, compileAssessment, fixedExercisePolicy, refineAssessmentPolicy, compileAnswerWork, validateAssessmentPolicy, evaluateAssessment, assessmentCodeHash, assessmentEvidenceHash,
  assessmentCanonical, studyOutputHash, studyResults, studyStarterHash, isStudyStarter } from '../local-assessment.mjs';
const plain=value=>JSON.parse(JSON.stringify(value));
const ctx=vm.createContext({console});
for(const file of ['06_python_editor_contract.js','13_python_editor_grader.js'])vm.runInContext(readFileSync(new URL('../../../scripts/pythoneditor-gas/'+file,import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../../scripts/pythoneditor-trial-gas/08_local_assessment.js',import.meta.url),'utf8'),ctx);
function snapshot(keywords,{target='code',points=1,minLines=1,range={startMarker:null,endMarker:null}}={}){
  const rules=keywords.map((keyword,index)=>({ruleId:'check'+(index+1),target,ruleType:'match',stepNo:1,stepMode:'single',keyword,points,enabled:true}));
  return {schema:1,question:{questionId:'q1',setId:'test',version:'v1',kind:'code'},gradingVersion:'grade-v1',engineVersion:ctx.PythonEditorGraderV1.engineVersion,graded:true,
    ranges:[{regionId:'whole',scoringId:'q1',...range}],rules:{q1:{schemaVersion:2,minLines,title:'PRIVATE_TITLE',rules}}};
}
function input(code,outputText='',extra={}){return {code,stdin:'',run:{codeHash:assessmentCodeHash(code),outcome:'success',truncated:false,outputText},...extra};}
function compare(body,data){const legacy=ctx.PythonEditorGraderV1.grade(plain(body),plain(data)),policy=compileAssessment(body),local=evaluateAssessment(policy,data);
  assert.equal(local.score,legacy.score,'legacy/new score mismatch');
  assert.deepEqual(local.checks.map(c=>[c.passed,c.points,c.eligible]),plain(legacy.checks).map(c=>[c.passed,c.points,true]),'legacy/new checks mismatch');return local;}

test('指定した2変数を直接比較する分岐を見分け、配列の値と比較する書き方を保持する', () => {
  const body=snapshot(['arr[left:right+1] & exclude-comparison: mid target']);
  const policy=compileAssessment(body);
  const shown='print(arr[left:right+1])\n';
  for (const [branch,passed] of [
    ['if arr[mid] == target:\n    break',true],
    ['value = arr[mid]\nif target < value:\n    right = mid - 1',true],
    ['if (mid == target):\n    break',false],
    ['elif target > mid:\n    left = mid + 1',false],
    ['# if mid == target:\nif arr[mid] == target:\n    break',true]
  ]) {
    const sample=input(shown+branch);
    const result=evaluateAssessment(policy,sample);
    assert.equal(result.checks[1].passed,passed,branch);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,sample)),result);
  }
  assert.equal(evaluateAssessment(policy,input('if arr[mid] == target:\n    break')).checks[1].passed,false);
});

test('決まった入力の確認で末尾2行の両方を照合できる', () => {
  const code='print("結果")';
  const policy=compileAssessment(snapshot(['結果'],{target:'output'}));
  const lines=['位置は3','探索は2回'];
  policy.study={cases:[{id:'check-position-count',value:6,label:'6を探す',lines:lines.map(line=>[studyOutputHash(line)])}],credit:[]};
  delete policy.policyHash;
  policy.policyHash=assessmentCodeHash(assessmentCanonical(policy));
  validateAssessmentPolicy(policy);
  ctx.PythonEditorLocalAssessment.validatePolicy(policy);
  const trial=stdout=>({code,outcome:'success',truncated:false,inputs:[{value:'6'}],stdout});
  for (const [output,passed] of [['表示\n位置は3\n探索は2回',true],['位置は9\n探索は2回',false],['位置は3\n探索は7回',false]]) {
    assert.equal(studyResults(policy.study,[trial(output)],code).cases[0].passed,passed);
  }
});

test('同じコードの試行だけを使って別解を認め、配点を保つ', () => {
  const code = 'print("実行例")';
  const policy = compileAssessment(snapshot(['使われていない条件'], {points:2, minLines:3}));
  const cases = [1,2].map(value => ({id:'case-' + value,value,label:String(value),lines:[[studyOutputHash('結果' + value)]]}));
  policy.study = {cases,credit:policy.checks.map(check=>({id:check.id,mode:'all-alternative',cases:cases.map(item=>item.id)}))};
  delete policy.policyHash;
  policy.policyHash = assessmentCodeHash(assessmentCanonical(policy));
  const trial = (value, stdout, source = code) =>
    ({code:source,outcome:'success',truncated:false,inputs:[{value:String(value)}],stdout});
  const wrong = studyResults(policy.study,[trial(1,'結果1'),trial(2,'結果1'),trial(2,'結果2',code+'\n')],code);
  assert.deepEqual(wrong.cases.map(item=>[item.attempted,item.passed]),[[true,true],[true,false]]);
  assert.equal(evaluateAssessment(policy,input(code,'',{evidence:wrong.evidence})).earned,0);
  const correct = studyResults(policy.study,[trial(1,'結果1'),trial(2,'結果２。')],code);
  const submitted = input(code,'',{evidence:correct.evidence});
  const evaluated = evaluateAssessment(policy,submitted);
  assert.equal(evaluated.earned,3);
  assert.equal(evaluated.total,3);
  assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,submitted)),evaluated);
});

test('SHA256はUTF-8とUnicode・単独surrogateを含めNode/WebCrypto相当と一致する',()=>{
  for(const value of ['', 'abc', '日本語🙂', '\ud800', 'a'.repeat(200000)])assert.equal(assessmentCodeHash(value),createHash('sha256').update(value).digest('hex'));
});
test('公開policyは原文・模範解答・解説・メモを含めず、配点と版を保持する',()=>{
  const body=snapshot(['private_variable = 123456789','print("PRIVATE_EXPECTED_TEXT")'],{points:2});body.question.answerCode='PRIVATE_MODEL_CODE';body.note='PRIVATE_NOTE';
  const policy=compileAssessment(body),text=JSON.stringify(policy);
  for(const secret of ['private_variable','123456789','PRIVATE_EXPECTED_TEXT','PRIVATE_MODEL_CODE','PRIVATE_NOTE','PRIVATE_TITLE'])assert.ok(!text.includes(secret));
  assert.equal(policy.engineVersion,LOCAL_ASSESSMENT_ENGINE);assert.equal(policy.rubricVersion,'grade-v1');assert.equal(policy.checks.reduce((s,c)=>s+c.points,0),5);
  const changed=structuredClone(policy);changed.checks[1].points=3;assert.throws(()=>validateAssessmentPolicy(changed),/hash/);
});
test('literal/代入の境界・文字列引用符・空白・全角正規化を旧判定どおり扱う',()=>{
  const cases=[['x=1','xx=1',false],['x=1','x=10',false],['x=1','x=(1)',true],['name="hello"',"name='hello'",true],
    ['print("a b")',"print('a b')",true],['print("a b")','print("ab")',false],['for i in range(3)','for  i  in range (3)',true],['x=2','ｘ＝２',true],
    ['print(x)','print(xx)',false],['print(x)','print(x, end="")',true],['print("a",end="")','print("a")',false],['print("a",end="")',"print('a',end='')",true]];
  for(const [keyword,code] of cases)compare(snapshot([keyword]),input(code));
});
test('+=・比較左右交換・可換式・分配・累乗・DeMorgan・関数引数の主要同値を継承する',()=>{
  const cases=[['total=total+1','total += 1'],['total+=1','total=1+total'],['a+b>c','c<b+a'],['if a>20:','if 20<a:'],
    ['x=a+b','x=b+a'],['x=a*b','x=b*a'],['x=a*(b+c)','x=a*b+a*c'],['x=a**2','x=a*a'],['x=pow(a,2)','x=a**2'],
    ['if not(a>1 and b<3):','if b>=3 or a<=1:'],['int(a+b)','int(b+a)'],['round(a*b,2)','round(b*a,2)'],['items.append(a+b)','items.append(b+a)'],
    ['print(a*b)','print(b*a)'],['print("x"*3)','print(3*"x")']];
  for(const [keyword,code] of cases)compare(snapshot([keyword]),input(code));
});
test('OR/ANDとstep any/all・重みを旧ルールから保持し、独自実行点は加えない',()=>{
  const body=snapshot(['x=1||x=2&print(x)','for|while']);body.rules.q1.rules.push({ruleId:'group',target:'code',ruleType:'match',stepNo:1,stepMode:'any',keyword:'if',points:3,enabled:true},
    {ruleId:'group',target:'code',ruleType:'match',stepNo:1,stepMode:'any',keyword:'else',points:2,enabled:true});
  for(const code of ['','x=1','x=2\nprint(x)','while True:\n    break','if True:\n    pass'])compare(body,input(code));
});
test('複数の正解・非同値・断片を交差させたコーパスで旧判定との取り違えを防ぐ',()=>{
  const keywords=['x=1','x+=1','x=x+1','x=a+b','x=a*b','x=a-b','x=a*(b+c)','x=(a+b)*(c+d)','x=a**2','x=a**3',
    'a+b>c','if a>20:','if a%2==0:','if not(a>1 and b<3):','if a>1 or b<3:','for i in range(5):','while n>0:',
    'print(x)','print("a b")','print("a",end="")','print("a"*3)','print(a*b)','print(a+b)','print(x,y)','print(end="")',
    'int(a+b)','round(a*b,2)','items.append(a+b)','items[0]','else','elif','import random','x="日本語"'];
  const cases=new Set(['','pass','xx=10','x=1.0','x+=2','a=1\nb=2','x=c+a+b','x=a+b-c','x=a*b+a*c','x=c*a+b*a','x=a*a*a','x=a+a+a',
    'if c<b+a:\n    pass','if a%2!=0:\n    pass','if b>=3 or a<=1:\n    pass','int(b+a)','round(b*a,3)','other.append(b+a)',
    'print("ab")','print("a",end=" ")','print(3*"a")','print(y,x)','print(x,end="")','print(xy)','x="日本"']);
  for(const keyword of keywords){cases.add(keyword);cases.add(keyword+'0');cases.add(keyword.replaceAll('"',"'"));cases.add(keyword.replace(/\ba\b/g,'b'));}
  const body=snapshot(keywords);for(const code of cases)compare(body,input(code));
});
test('出力は数値ラベル境界と空白の旧規則を保持し、停止・打切り・旧コードの結果を流用しない',()=>{
  const body=snapshot(['a=7','hello world'],{target:'output'});
  for(const output of ['a=7\nhello world','aa=7 hello world','a=70 hello world','a=7.0 helloworld','a = 7\nhello\nworld'])compare(body,input('print(1)',output));
  for(const outcome of ['error','stopped','not_run'])compare(body,input('print(1)','a=7 hello world',{run:{...input('print(1)').run,outcome}}));
  const data=input('print(2)','a=7 hello world');data.run.codeHash=assessmentCodeHash('print(1)');const local=evaluateAssessment(compileAssessment(body),data);
  assert.equal(local.checks.filter(c=>c.passed).length,1);assert.ok(local.diagnostics.includes('stale_output'));
});
test('改訂基準ではコメントと乱数の記述で出力点の分母を変えず、旧基準も再現する', () => {
  const old = compileAssessment(snapshot(['hello'], {target:'output'}));
  const policy = fixedExercisePolicy(old);
  assert.equal(policy.codeRules.previousHash,old.policyHash);
  assert.notEqual(old.policyHash,policy.policyHash);
  assert.throws(() => validateAssessmentPolicy({...policy, codeRules:{version:2,previousHash:'0'.repeat(64)}}));
  for (const code of ['print(1)', 'print(1) # import random', '# random.\nprint(1)',
    'text = "import random"\nprint(1)', 'import random\nprint(1)']) {
    const data = input(code,'1');
    const result = evaluateAssessment(policy,data);
    assert.equal(result.earned,1);
    assert.equal(result.total,2);
    assert.equal(result.checks[1].eligible,true);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(plain(policy),plain(data))),result);
  }
  const comment = input('print(1) # import random','1');
  assert.equal(evaluateAssessment(old,comment).total,1);
  assert.equal(evaluateAssessment(policy,input('print("hello")','hello')).earned,2);
  assert.equal(evaluateAssessment(policy,input('# import random','hello')).earned,0);
});
test('採点区間内のコメントは行数・コード条件に数えず、文字列の # は評価する', () => {
  const policy = fixedExercisePolicy(compileAssessment(snapshot(['print'], {
    minLines:2, range:{startMarker:'# start',endMarker:'# end'}
  })));
  const grade = code => evaluateAssessment(policy, input('# start\n'+code+'\n# end'));
  for (const code of ['# print(1)\n # 説明', 'x = 1 # print(1)\n # 2行目', '  \n# print']) {
    assert.equal(grade(code).earned,0);
  }
  for (const code of ['x = "#"\nprint(x)', 'x = "\\\"#"\nprint(x)', "x = '''#\n#'''\nprint(x)"]) {
    assert.equal(grade(code).score,1);
  }
  const hash = fixedExercisePolicy(compileAssessment(snapshot(['"#"'])));
  assert.equal(evaluateAssessment(hash, input('x = "#" # メモ')).score,1);
});
test('文字列や変数名に含まれる or は論理演算子として数えない', () => {
  const policy = fixedExercisePolicy(compileAssessment(snapshot(['or'])));
  for (const code of ['import random', 'word = "or"', 's = "import random"', 'for i in a:', 'x = 1 # or']) {
    assert.equal(evaluateAssessment(policy,input(code)).starEarned,0);
  }
  assert.equal(evaluateAssessment(policy,input('if n == 3 or n == 6:')).starEarned,1);
});
test('random使用時は旧エンジンと同じく出力点を分母から除外する',()=>{
  const body=snapshot(['hello'],{target:'output'}),data=input('import random\nprint(random.random())','hello'),legacy=ctx.PythonEditorGraderV1.grade(body,data),local=evaluateAssessment(compileAssessment(body),data);
  assert.equal(local.score,legacy.score);assert.equal(local.total,1);assert.equal(local.checks[1].eligible,false);assert.equal(local.checks[1].passed,null);assert.equal(local.starTotal,0);
});
test('採点区間マーカーを消した場合は全文へ迂回せず0点にする',()=>{
  const body=snapshot(['print'],{range:{startMarker:'# start',endMarker:'# end'}}),policy=compileAssessment(body);
  const before=evaluateAssessment(policy,input('# start\nprint(1)\n# end'));assert.equal(before.score,1);
  for(const code of ['print(1)','# start\n# start\nprint(1)\n# end']){const result=evaluateAssessment(policy,input(code));assert.equal(result.score,0);assert.ok(result.diagnostics.includes('markers_invalid'));}
});
test('未採点・v1・得点付き構造・正規表現は別の点へ置換せず未対応として拒否する',()=>{
  const body=snapshot(['x']);for(const alter of [b=>b.graded=false,b=>b.rules.q1.schemaVersion=1,b=>b.rules.q1.rules[0].ruleType='branch',b=>b.rules.q1.rules[0].keyword='re:x']){
    const current=structuredClone(body);alter(current);assert.throws(()=>compileAssessment(current));}
  const current=structuredClone(body);current.rules.q1.rules.push({...current.rules.q1.rules[0],ruleId:'unscored',points:0,ruleType:'branch'});assert.equal(compileAssessment(current).checks.length,2);
});
test('GASとブラウザのpolicy/resultは同一、証拠hashは入力・出力・試行の変更を検出する',()=>{
  const body=snapshot(['x+=1','if a>10:']),policy=compileAssessment(body),data=input('x=x+1\nif 10<a:\n    pass','',{evidence:{trials:['synthetic']}});
  assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.compile(body)),policy);
  assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,data)),evaluateAssessment(policy,data));
  assert.equal(ctx.PythonEditorLocalAssessment.evidenceHash(data),assessmentEvidenceHash(data));
  for(const changed of [{...data,stdin:'2'},{...data,run:{...data.run,outputText:'different'}},{...data,evidence:{trials:[]}}])assert.notEqual(assessmentEvidenceHash(changed),assessmentEvidenceHash(data));
});

test('rangeの引数個数と値の並びを別々に扱い、定数と変数を受理する',()=>{
  const body=snapshot(['for-range:3 3 18 3','for-range:3','print-end-space']);
  const policy=compileAssessment(body);
  const examples=[
    ['for i in range(3,19,3):\n    print(i,end=" ")',[true,true,true]],
    ['初め, 終わり, 幅 = 3, 21, 3\nfor 数 in range(\n    初め, 終わり, 幅,\n):\n    print(数,end=" ")',[true,true,true]],
    ['a=3\nb=22-2\nc=3\nfor n in range(a,b,c):\n    print(n,end=" ")',[true,true,true]],
    ['for n in range(6,22,3):\n    print(n-3,end=" ")',[false,true,true]],
    ['for n in range(3,19):\n    print(n,end=" ")',[false,false,true]],
    ['note = """\nfor n in range(3,20,3):\n    print(n,end=" ")\n"""',[false,false,true]]
  ];
  for (const [code,[range,arity,space]] of examples) {
    const data=input(code),local=evaluateAssessment(policy,data);
    assert.deepEqual(local.checks.slice(1,3).map(check=>check.passed),[range,arity],code);
    if(!code.includes('"""'))assert.equal(local.checks[3].passed,space,code);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,data)),local);
  }
});

test('出力の完全一致は入力欄の表示・桁の連結・失敗時の出力と区別する',()=>{
  const body=snapshot(['exact-output: 3 6 9 12 15 18'],{target:'output'});
  const policy=compileAssessment(body),code='for n in range(3,20,3):\n    print(n)';
  for (const [stdout,outcome,wanted] of [
    ['3\n6\n9\n12\n15\n18\n','success',true],
    ['3 6 9 12 15 18 21','success',false],
    ['369121518','success',false],
    ['3 6 9 12 15 18','error',false]
  ]) {
    const data=input(code,'入力: 123\n'+stdout);
    Object.assign(data.run,{stdout,outcome});
    const local=evaluateAssessment(policy,data);
    assert.equal(local.checks[1].passed,wanted);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,data)),local);
  }
});

test('行、タブ区切り、順不同の座標をそれぞれ照合する',()=>{
  const code = 'pass';
  for (const [keyword, correct, wrong] of [
    ['output-rows: 1 2⏎3 4', ['1  2 \n 3 4\n'], ['1 2 3 4\n', '1 2\n\n3 4\n']],
    ['output-tabs: 1␉2 ★⏎3␉4', ['1\t2 ★\n3\t4\n','1\t2 ★\t\n3\t4\t\n'], ['1 2 ★\n3 4\n', '1\t2★\t3\t4\n']],
    ['output-coordinates: (-1, 0)⏎(0, 1)', ['(0,1)\n(-1, 0)\n'], ['(0,1)\n(0,1)\n', '(0,1)\n(-1,0)\n(1,1)\n']]
  ]) {
    const body=snapshot([keyword],{target:'output'}), policy=compileAssessment(body);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.compile(body)),policy);
    for (const [passed, examples] of [[true,correct],[false,wrong]]) {
      for (const stdout of examples) {
        const data=input(code,'入力: 123\n'+stdout);
        data.run.stdout=stdout;
        const local=evaluateAssessment(policy,data);
        assert.equal(local.checks[1].passed,passed,stdout);
        assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,data)),local);
      }
    }
  }
});

test('指定した出力行を練習で確認し、提出の配点に混ぜない',()=>{
  const body=snapshot(['output-rows: a⏎b⏎c'],{target:'output'}), policy=compileAssessment(body);
  const item={id:'second-row',value:4,label:'2行目',stdoutLine:2,lines:[[studyOutputHash('b')]]};
  const code='pass';
  const trial=stdout=>({code,outcome:'success',truncated:false,inputs:[{value:'4'}],stdout});
  const expected=studyResults({cases:[item],credit:[]},[trial('a\nb\nc\n')],code);
  assert.equal(expected.cases[0].passed,true);
  assert.deepEqual(expected.evidence,{runs:[]});
  for (const stdout of ['a\nx\nb\n','a\n']) {
    const result=studyResults({cases:[item],credit:[]},[trial(stdout)],code);
    assert.deepEqual(result.cases.map(({attempted,passed})=>[attempted,passed]),[[true,false]]);
  }
  function policyWith(study) {
    const candidate={...policy,study};
    delete candidate.policyHash;
    candidate.policyHash=assessmentCodeHash(assessmentCanonical(candidate));
    return candidate;
  }
  assert.doesNotThrow(()=>validateAssessmentPolicy(policyWith({cases:[item],credit:[]})));
  assert.throws(()=>validateAssessmentPolicy(policyWith({cases:[item,item],credit:[]})),/動作確認/);
  assert.throws(()=>validateAssessmentPolicy(policyWith({cases:[item],credit:[
    {id:policy.checks[1].id,mode:'any-output',cases:[item.id]}
  ]})),/配点/);
});

test('採点用入力の照合では、同じ出力でも別の入力を受理しない',()=>{
  const body=snapshot(['output-after-input: 4⏎a⏎b'],{target:'output'});
  const policy=compileAssessment(body);
  for(const [value,stdout,passed] of [['4','a\nb\n',true],['14','a\nb\n',false],['4','a\nc\n',false]]){
    const prompt='数を入力してください: ';
    const data=input('pass',prompt+value+'\n'+stdout);
    Object.assign(data.run,{stdout:prompt+stdout,inputEcho:value+'\n'});
    const local=evaluateAssessment(policy,data);
    assert.equal(local.checks[1].passed,passed);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,data)),local);
  }
});

test('2つの入力を順に照合し、小数点のある異なる出力を区別する',()=>{
  const body=snapshot(['exact-output: r = 20'],{target:'output'}), policy=compileAssessment(body);
  const code='pass';
  const expected={id:'two-inputs',values:[6,3],label:'2つの値',preservePunctuation:true,
    lines:[[studyOutputHash('r = 20',{preservePunctuation:true})]]};
  policy.study={cases:[expected],credit:[{id:policy.checks[1].id,mode:'any-output',cases:[expected.id]}]};
  delete policy.policyHash;
  policy.policyHash=assessmentCodeHash(assessmentCanonical(policy));
  assert.doesNotThrow(()=>validateAssessmentPolicy(policy));
  const trial=(values,stdout,source=code)=>({code:source,outcome:'success',truncated:false,
    inputs:values.map(value=>({value:String(value)})),stdout});
  for(const [sample,attempted,passed] of [
    [trial([6,3],'r = 20'),true,true],
    [trial([6,3],'r = 2.0'),true,false],
    [trial([3,6],'r = 20'),false,false],
    [trial([6],'r = 20'),false,false],
    [trial([6,3,1],'r = 20'),false,false],
    [trial([6,3],'r = 20',code+'\n'),false,false]
  ]){
    const {cases,evidence}=studyResults(policy.study,[sample],code);
    assert.deepEqual(cases.map(item=>[item.attempted,item.passed]),[[attempted,passed]]);
    const request=input(code,sample.stdout,{evidence});
    const result=evaluateAssessment(policy,request);
    assert.equal(result.checks[1].passed,passed);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,request)),result);
  }
});

test('交換の処理を一時変数の保存方向やPythonの同時代入にかかわらず照合する', () => {
  const cases = [
    ['swap: left right', [
      ['left, right = right, left', true],
      ['(right, left) = (left, right)', true],
      ['temp = left\nleft = right\nright = temp', true],
      ['temp = right; right = left; left = temp', true],
      ['left = 7\nright = 5', false],
      ['left = right\ntemp = left\nright = temp', false],
      ['# left, right = right, left\npass', false],
      ['s = """\nleft, right = right, left\n"""', false]
    ]],
    ['swap: arr[j] arr[j+1] saved', [
      ['saved = arr[j + 1]  # 一時保存\narr[j + 1] = arr[j]\narr[j] = saved', true],
      ['saved = arr[j]\narr[j] = arr[j + 1]\narr[j + 1] = saved', true],
      ['saved = arr[j]\narr[j] = arr[j + 2]\narr[j + 1] = saved', false],
      ['arr[j], arr[j + 1] = arr[j + 1], arr[j]', false]
    ]]
  ];
  for (const [keyword, programs] of cases) {
    const body = snapshot([keyword]), policy = compileAssessment(body);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.compile(body)), policy);
    for (const [source, wanted] of programs) {
      const sample = input(source), result = evaluateAssessment(policy, sample);
      assert.equal(result.checks[1].passed, wanted, source);
      assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy, sample)), result);
    }
  }
});

test('配列の途中経過は行順と回数を照合し、配列内の空白や別行の見出しを許容する', () => {
  const body = snapshot(['output-list-rows: [3, 2, 1]⏎[3, 1, 2]⏎[1, 3, 2]⏎[1, 2, 3]'], {target:'output'});
  const policy = compileAssessment(body);
  for (const [stdout, wanted] of [
    ['[3,2,1]\n----\n[3, 1, 2]\n[1,3,2]\n [1, 2, 3] \n交換回数: 3', true],
    ['[3,2,1]\n[1,3,2]\n[3,1,2]\n[1,2,3]', false],
    ['[3,2,1]\n[1,3,2]\n[1,2,3]', false],
    ['[3,2,1]\n[3,1,2]\n[3,1,2]\n[1,3,2]\n[1,2,3]', false]
  ]) {
    const sample = input('pass', stdout);
    sample.run.stdout = stdout;
    const result = evaluateAssessment(policy, sample);
    assert.equal(result.checks[1].passed, wanted, stdout);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy, sample)), result);
  }
});

test('NumPyの配列生成を、始点・末尾・刻み幅と端点の指定で照合する', () => {
  const specs = [
    ['numpy-series: samples arange 0 4 1', [
      ['samples = np.arange(5)', true],
      ['stop = 4 + 1\nsamples = np.arange(\n    start=0, stop=stop, step=1,\n)', true],
      ['samples = np.arange(0, 4)', false],
      ['samples = np.arange(0, 5, 2)', false],
      ['# samples = np.arange(5)\nsamples = np.arange(4)', false],
      ['samples = np.arange(5)\nsamples = samples[:4]', false]
    ]],
    ['numpy-series: samples linspace 0 4', [
      ['steps = 40 + 1\nsamples = np.linspace(0, 4, num=steps)', true],
      ['samples = np.linspace(start=0, stop=4, endpoint=True, num=9)', true],
      ['samples = np.linspace(0, 4, 9, False)', false],
      ['samples = np.linspace(0, 4, 1)', false]
    ]]
  ];
  for (const [keyword, cases] of specs) {
    const policy = compileAssessment(snapshot([keyword]));
    assert.ok(!JSON.stringify(policy).includes('samples'));
    for (const [code, passed] of cases) {
      const sample = input(code);
      const result = evaluateAssessment(policy, sample);
      assert.equal(result.checks[1].passed, passed, code);
      assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy, sample)), result);
    }
  }
});

function workPolicy(keywords, template, requires) {
  const policy = compileAssessment(snapshot(keywords, { minLines: 4 }));
  const range = policy.ranges[0];
  range.work = compileAnswerWork(template, range, ['条件式', '式'], requires);
  delete policy.policyHash;
  policy.policyHash = assessmentCodeHash(assessmentCanonical(policy));
  return validateAssessmentPolicy(policy);
}

test('整数の比較では条件式全体を照合し、旧版には新しい規則を適用しない', () => {
  const template = 'if 条件式:\n    print("ok")';
  const policy = workPolicy(['integer-test:if size < 37: || integer-test:if size <= 36:'], template, ['r1-c1']);
  for (const [expression, expected] of [
    ['size < 37', true], ['37 > size', true], ['(size <= 36)', true], ['not (size >= 37)', true],
    ['size < 370', false], ['size < 37.5', false], ['size < 37 and size > 2', false],
    ['size < 38  # size < 37', false], ['sample_size < 37', false], ['size <= 37', false]
  ]) {
    const sample = input(template.replace('条件式',expression));
    const result = evaluateAssessment(policy, sample);
    assert.equal(result.starEarned, Number(expected), expression);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy, sample)), result);
  }
  const old = compileAssessment(snapshot(['print("ok")'], { minLines:4 }));
  assert.equal(evaluateAssessment(old, input(template)).earned, 1);
  assert.equal(evaluateAssessment(old, input(template + '\n# a\n# b')).earned, 2);
});

test('未編集・空欄・コメントは加点せず、書きかけの処理は独立して判定する', () => {
  const template = 'while 条件式:\n    print("#")\n    x = 式';
  const policy = workPolicy(['print("#")','x = x + 2'], template, ['r1-c1','r1-c2']);
  for (const code of [template, '', '# note', template + '\n# x = x + 2', template.replace('条件式','').replace('式',''),
    template.replace('x = 式','x=式').replaceAll('\n','\r\n')]) {
    const result = evaluateAssessment(policy, input(code));
    assert.ok(result.diagnostics.includes('answer_empty'));
    assert.equal(result.earned, 0);
    assert.equal(result.starEarned, 0);
  }
  const partial = template.replace('x = 式','x = x + 2');
  const result = evaluateAssessment(policy, input(partial));
  assert.equal(result.starEarned, 1);
  assert.ok(!result.diagnostics.includes('answer_empty'));
  const code = partial.replace('条件式','x < 8');
  for (const sample of [code, code+'\n# note', code+'\n\n']) {
    assert.equal(evaluateAssessment(policy, input(sample)).earned, 3);
  }
  const invalid = plain(policy);
  invalid.ranges[0].work.requires = ['invalid'];
  assert.throws(() => validateAssessmentPolicy(invalid), /解答欄/);
});

test('整数比較と添字の判定はコメントや古い代入を正解にしない', () => {
  for (const [keyword, cases] of [
    ['nonnegative-test:if height <= 90:', [
      ['if 90 >= height: # 境界を含む\n    pass', true],
      ['if not (height > 90):\n    pass', true],
      ['if 0 <= height <= 90: pass', true],
      ['if height >= 0 and height <= 90.0: pass', true],
      ['if height >= 2 and height <= 90: pass', false],
      ['if height <= 900:\n    pass', false],
      ['# if height <= 90:\npass', false],
    ]],
    ['print-index:items -3', [
      ['print(items[-3])', true],
      ['print((items[-3]), end="")', true],
      ['print(items[-3], items[1])', false],
      ['位置 = -3\nprint(items[位置])', true],
      ['j = -3\nj += 1\nprint(items[j])', false],
      ['j = -3\nj = -2\nprint(items[j])', false],
      ['x = "j = -3"\nprint(items[j])', false],
      ['j = -3\nprint(other[j])', false],
    ]],
    ['statement:z=abs(v/3)', [
      ['k = v / 3\nz = abs(k)', true],
      ['k = v / 3\nk = 0\nz = abs(k)', false],
      ['# z = abs(v/3)\nz = v', false],
    ]],
    ['statement:range(2,9):data.append(@)', [
      ['for number in range(2,9):\n    data.append(number)', true],
      ['for number in range(2,9):\n    data.append(number+1)', false],
      ['for number in range(2,9):\n    pass\ndata.append(number)', false],
    ]]
  ]) {
    const policy = compileAssessment(snapshot([keyword]));
    for (const [code, passed] of cases) {
      const data = input(code);
      const result = evaluateAssessment(policy, data);
      assert.equal(result.checks[1].passed, passed, code);
      assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy, data)), result);
    }
  }
});

test('空白区切りを指定した確認だけ、数列の値・項数・順序と行数を照合する', () => {
  const code = 'print("出力")';
  for (const spacing of ['spaces', 'single-space']) {
    const policy = compileAssessment(snapshot(['結果'], {target:'output'}));
    const expected = studyOutputHash('2 4 16', {spacing});
    policy.study = {
      cases:[{id:'series', value:8, label:'数列', spacing, lines:[[expected]]}],
      credit:[{id:'r1-c1', mode:'any-output', cases:['series']}]
    };
    delete policy.policyHash;
    policy.policyHash = assessmentCodeHash(assessmentCanonical(policy));
    validateAssessmentPolicy(policy);
    for (const [stdout, pass] of [
      ['2 4 16 \n', true], ['2  4 16', spacing === 'spaces'],
      ['2416', false], ['2.4.16.', false], ['2 4 1 6', false], ['2 16 4', false],
      ['2 4 -16', false], ['2 4\n16', false], ['0\n2 4 16', false], ['', false]
    ]) {
      const run = {code, outcome:'success', truncated:false, inputs:[{value:'8'}], stdout};
      const {cases} = studyResults(policy.study, [run], code);
      assert.equal(cases[0].passed, pass, stdout);
      const data = input(code, stdout, {evidence:{runs:[{value:8, lines:stdout.trim().split('\n')}]}});
      const result = evaluateAssessment(policy, data);
      assert.equal(result.checks[1].passed, pass, stdout);
      assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy, data)), result);
    }
  }
  assert.equal(studyOutputHash('2 4 16'), studyOutputHash('2416'));
});

test('独立した演習は指定入力の結果で3項目を評価し、元の雛形は提出対象にしない', () => {
  const starter = 'value = 0';
  const code = 'value = 7';
  const cases = [
    { id:'main', label:'小数', inputs:['2.5'], lines:[[studyOutputHash('2.5',{preservePunctuation:true})]], preservePunctuation:true },
    { id:'edge', label:'複数の入力', inputs:['5','-2','0'], lines:[[studyOutputHash('2 3',{spacing:'spaces'})]], spacing:'spaces' }
  ];
  const checks = ['basic','edge','compare'].map(id=>({id,kind:'code',points:1}));
  const policy = {schema:1, engineVersion:LOCAL_ASSESSMENT_ENGINE, rubricVersion:'exercise-c',
    version:'exercise-c', questionId:'qc', kind:'code', ranges:[], checks,
    study:{cases, starter:studyStarterHash(starter), credit:checks.map(({id}, index)=>({
      id, label:id, mode:'all-results', cases:index === 0 ? ['main'] : index === 1 ? ['edge'] : ['main','edge']
    }))}};
  policy.policyHash = assessmentCodeHash(assessmentCanonical(policy));
  const completed = (inputs, stdout, source = code) => ({inputs:inputs.map(value=>({value})),stdout,code:source,outcome:'success',truncated:false});
  const first = completed(['2.5'], '2.5\n');
  const second = completed(['5','-2','0'], '2 3\n');
  const wrong = completed(['5','-2','0'], '23\n');
  const wrongInput = completed(['5','-2','1'], '2 3\n');
  const report = (trials, source=code) => evaluateAssessment(policy, input(source,'',{
    evidence:studyResults(policy.study,trials,source).evidence
  }));
  assert.deepEqual([report([first,wrong,wrongInput]).starEarned,report([first,second]).starEarned],[1,3]);
  assert.equal(report([first,second]).total,3);
  const unchanged = report([completed(['2.5'],'2.5\n',starter)],starter);
  assert.equal(unchanged.earned,0);
  assert.ok(unchanged.diagnostics.includes('answer_empty'));
  assert.ok(report([],starter+' # コメント').diagnostics.includes('answer_empty'));
  assert.equal(report([first,second],code+'\n').earned,0);
  const revised = { ...policy, questionId:'py45c_1-01', study:{ ...policy.study, starter:studyStarterHash('n -= 1') } };
  delete revised.policyHash;
  revised.policyHash = assessmentCodeHash(assessmentCanonical(revised));
  for (const source of ['n -= 1', 'n = n - 1']) {
    const request = input(source,'',{ evidence:studyResults(revised.study,[],source).evidence });
    const result = evaluateAssessment(revised,request);
    assert.ok(result.diagnostics.includes('answer_empty'));
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(revised,request)),result);
  }
});

test('整数式は対象の数、各演算子と実際の出力を照合し、代入や出力の直書きを除外する', () => {
  const policy = {
    schema:1, engineVersion:LOCAL_ASSESSMENT_ENGINE, rubricVersion:'sample', version:'sample',
    questionId:'expression', kind:'code', ranges:[],
    checks:['quotient','remainder','value'].map(id => ({id,kind:'code',points:1})),
    integerExpression:{operand:'135',operators:['//','%'],resultHash:assessmentCodeHash('3')}
  };
  policy.policyHash = assessmentCodeHash(assessmentCanonical(policy));
  function grade(code, result='3', extra={}) {
    const data = input(code, result);
    Object.assign(data.run, {stdout:''}, extra);
    const local = evaluateAssessment(policy, data);
    assert.deepEqual(local, plain(ctx.PythonEditorLocalAssessment.evaluate(policy, data)));
    assert.equal(local.total,3);
    assert.equal(local.starTotal,3);
    assert.equal(local.starEarned,local.earned);
    return local;
  }
  for (const code of ['135 // 10 % 10','(1_35 % 100) // 10', '135%(10**2)//10 # note', '(135 %\n (10 * 10)) // 10']) {
    assert.equal(grade(code).earned,3);
  }
  assert.equal(grade('135 // 10 % 10','4').earned,2);
  assert.equal(grade('135 % 4 # // 10').earned,2);
  for (const code of ['3', 'print(135 // 10 % 10)', '135 // 10\n135 % 4', 'x = 135 // 10 % 10', '135 / 10 % 10', '35 // 10 % 10', '"135//10%10"']) {
    assert.equal(grade(code).earned,0);
  }
  for (const extra of [{codeHash:assessmentCodeHash('other')},{outcome:'error'},{truncated:true}]) {
    assert.equal(grade('135//10%10','3',extra).earned,0);
  }
  assert.deepEqual(grade('# 135 // 10 % 10').diagnostics,['answer_empty']);
  assert.throws(()=>validateAssessmentPolicy({...policy,study:{}}));
  assert.throws(()=>validateAssessmentPolicy({...policy,integerExpression:{...policy.integerExpression,operators:['//','//']}}));
});

test('複数行の動作確認は先頭から最終行までを照合し、同じコードの各入力を1回ずつ評価する', () => {
  const code = 'print(input())';
  const samples = [['a','b','c','d','e','end'], ['e','end'], ['end']];
  const cases = samples.map((lines,i) => ({
    id:'case'+i, label:'条件'+i, inputs:[String(i)], spacing:'lines',
    lines:lines.map(t=>[studyOutputHash(t,{spacing:'lines'})])
  }));
  const checks = cases.map(({id})=>({id,kind:'code',points:1}));
  const credit = checks.map(({id})=>({id,label:id,mode:'all-results',cases:[id]}));
  const policy = {schema:1,engineVersion:LOCAL_ASSESSMENT_ENGINE,rubricVersion:'sample',
    version:'sample',questionId:'multi',kind:'code',ranges:[],checks,study:{cases,credit}};
  policy.policyHash = assessmentCodeHash(assessmentCanonical(policy));
  const trial = (i,stdout=samples[i].join('\r\n')+'\r\n') =>
    ({inputs:[{value:String(i)}],stdout,code,outcome:'success',truncated:false});
  function score(trials) {
    const {evidence} = studyResults(policy.study,trials,code);
    const data = input(code,'',{evidence});
    const result = evaluateAssessment(policy,data);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(plain(policy),plain(data))),result);
    return [result.starEarned,result.earned];
  }
  for (const wrong of ['e\nend', 'a\nb\nd\nc\ne\nend', 'a\nb\n\nd\ne\nend',
    'x\na\nb\nc\nd\ne\nend', 'a\nb\nc\nd\ne\nend\n\n', 'a\nb\nc\nd\ne\nend!']) {
    assert.deepEqual(score([trial(0,wrong)]),[0,0]);
  }
  assert.deepEqual(score([trial(0),trial(0),{...trial(1),code:'old'},trial(2,'end\nend')]),[1,1]);
  assert.deepEqual(score([trial(1),trial(2),{...trial(0),truncated:true}]),[2,2]);
  assert.deepEqual(score([trial(0),trial(1),trial(2)]),[3,3]);
  const excess = {runs:[{inputs:['0'],lines:['x',...samples[0]]}]};
  assert.throws(()=>evaluateAssessment(policy,input(code,'',{evidence:excess})));
});

test('all-output は同じコードで全入力が正しいときだけ出力点を付ける', () => {
  const policy = compileAssessment(snapshot(['exact-output: 10'], {target:'output'}));
  const code = 'print(int(input()) * 2)';
  const cases = [5,2,3,4].map(value => ({id:'n'+value, value, label:String(value),
    lines:[[studyOutputHash(String(2*value))]]}));
  const credit = [{id:policy.checks[1].id,mode:'all-output',cases:cases.map(c=>c.id)}];
  const seal = p => {
    delete p.policyHash;
    p.policyHash = assessmentCodeHash(assessmentCanonical(p));
    return validateAssessmentPolicy(p);
  };
  policy.study = {cases,credit,compatiblePolicyHashes:[policy.policyHash]};
  seal(policy);
  const runs = cases.map(({value}) => ({code, outcome:'success', truncated:false,
    inputs:[{value:String(value)}], stdout:String(2*value)}));
  for (const [trials, expected] of [[[],false], [runs.slice(0,1),false],
    [[...runs.slice(0,3),runs[0]],false], [[...runs.slice(0,3),{...runs[3],code:code+' '}],false],
    [[...runs.slice(0,3),{...runs[3],stdout:'10'}],false], [runs.toReversed(),true]]) {
    const {evidence} = studyResults(policy.study,trials,code);
    const request = input(code,'10',{evidence});
    const result = evaluateAssessment(policy,request);
    assert.equal(result.checks[1].passed,expected);
    assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(policy,request)),result);
  }
  assert.throws(()=>seal({...policy, study:{...policy.study,compatiblePolicyHashes:['invalid']}}));
  assert.throws(()=>seal({...policy, study:{...policy.study,credit:[{...credit[0],id:policy.checks[0].id}]}}));
});

test('既存の判定設定で新旧の雛形を未記入とし、編集した答案や他設問まで除外しない', () => {
  for (const id of ['py23c_1-01', 'py45c_1-01']) {
    const before = 'while n > 0:\n    count += 1\n    n -= 1\n';
    const after = 'while n > 0:\n    count = count + 1 # 加算\n    n = n - 1\n';
    const study = {starter:studyStarterHash(before)};
    assert.ok(isStudyStarter(study, before, id));
    assert.ok(isStudyStarter(study, after, id));
    assert.ok(!isStudyStarter(study, after + 'print(count)', id));
    assert.ok(!isStudyStarter(study, after, 'other'));
    assert.notEqual(studyStarterHash(before), studyStarterHash(after));
  }
});

test('更新した配付条件だけで束縛の別名を照合し、元の答案・旧基準は維持する', () => {
  const previous = fixedExercisePolicy(compileAssessment(snapshot(['total = total + i'])));
  const policy = refineAssessmentPolicy(previous, {rule:'iteration'});
  const answer = input('for term in range(8):\n    total = total + term');
  const before = plain(answer);
  assert.equal(policy.review.previousHash, previous.policyHash);
  assert.deepEqual(policy.checks, previous.checks);
  assert.ok(evaluateAssessment(previous, answer).score < 1);
  assert.equal(evaluateAssessment(policy, answer).score, 1);
  assert.deepEqual(plain(ctx.PythonEditorLocalAssessment.evaluate(plain(policy),plain(answer))), evaluateAssessment(policy,answer));
  assert.deepEqual(answer, before);
  for (const wrong of ['total = total + x', 'total = total + terms', 'total = total + obj.term']) {
    assert.ok(evaluateAssessment(policy, input('for term in range(8):\n    '+wrong)).score < 1);
  }
  assert.throws(() => validateAssessmentPolicy({...policy,review:{...policy.review,rule:'unknown'}}));
});

test('値と添字を分ける動作確認は配列の切替のみ許す', () => {
  const study={cases:[{id:'boundary',value:7,lines:[[studyOutputHash('ok')]]}],credit:[]};
  const code='arr = list(range(64))\nprint(answer)';
  const trial={code:code.replace('range(64)','range(0,128,2)'),inputs:[{value:'7'}],outcome:'success',stdout:'ok\n'};
  const check=(s,r)=>studyResults(study,[trial],s,r).cases[0].passed;
  assert.equal(check(code),false);
  assert.equal(check(code,{rule:'index'}),true);
  assert.equal(check(code.replace('answer','other'),{rule:'index'}),false);
  assert.equal(check(trial.code,{rule:'index'}),true);
});

test('戻り値の型も検査する版では、表示が一致しても型不一致や記録なしの試行に加点しない', () => {
  const study={cases:[{id:'demo',inputs:['7'],spacing:'lines',lines:[[studyOutputHash('True',{spacing:'lines'})]]}],credit:[]};
  const trial={code:'print(check())',inputs:[{value:'7'}],outcome:'success',stdout:'True\n'};
  for (const observed of [undefined,false,true]) {
    const {cases,evidence}=studyResults(study,[{...trial,observed}],trial.code,{rule:'predicate'});
    assert.equal(cases[0].passed,observed===true);
    assert.equal(evidence.runs.length,observed===true?1:0);
  }
  assert.equal(studyResults(study,[trial],trial.code).cases[0].passed,true);
});
