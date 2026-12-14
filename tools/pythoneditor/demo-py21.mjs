export const PY21_DEMO_SET = 'demo-py21';
export const PY21_DEMO_VERSION = 'demo-py21-v1';
const exampleRunLabel = '上記の例文を入力・実行';

// 公開教材の例文を使った動作確認。見本コードと出力例は py21.html から表示する。
const examples = [
  {
    id: 'if', title: '年齢で処理を分ける', operator: 'if',
    instruction: '`age` に14と15を代入してそれぞれ実行し、15歳を境に表示が切り替わることを確かめましょう。',
    exampleRun: { variables: { age: '16' }, output: '15歳以上です' },
    cases: [
      { label: 'age=14に変えて実行', variables: { age: '14' }, output: '15歳未満です' },
      { label: 'age=15に変えて実行', variables: { age: '15' }, output: '15歳以上です' }
    ]
  },
  {
    id: 'less', title: '比較演算子1', operator: '<',
    instruction: '1が2より小さいかを比較し、実行結果を確かめましょう。',
    cases: [{ label: exampleRunLabel, output: 'True' }]
  },
  {
    id: 'greater', title: '比較演算子2', operator: '>',
    instruction: '1が2より大きいかを比較し、実行結果を確かめましょう。',
    cases: [{ label: exampleRunLabel, output: 'False' }]
  },
  {
    id: 'lottery', title: 'くじびき', operator: 'if',
    instruction: 'まず乱数を使った動きを確かめましょう。条件の確認では2行目を丸ごと `n = 5` に書き換えて実行し、次に `n = 6` に変えて実行します。',
    exampleRun: {
      code: /^n[\t ]*=[\t ]*random\.randint[\t ]*\([\t ]*0[\t ]*,[\t ]*9[\t ]*\)[\t ]*\r?$/m,
      output: ['あたり', 'はずれ']
    },
    cases: [
      { label: 'n=5に変えて実行', variables: { n: '5' }, output: 'はずれ' },
      { label: 'n=6に変えて実行', variables: { n: '6' }, output: 'あたり' }
    ]
  },
  {
    id: 'multiple', title: '計算結果の比較', operator: '%',
    instruction: '`num` が9の場合と10の場合を実行し、3の倍数かどうかを確かめましょう。',
    cases: [
      { label: exampleRunLabel, variables: { num: '9' }, output: '３の倍数です。' },
      { label: 'num=10に変えて実行', variables: { num: '10' }, output: '３の倍数ではありません。' }
    ]
  },
  {
    id: 'or', title: '論理式の値（or）', operator: 'or',
    instruction: '`age` が15、40、65の場合を実行し、どちらかの条件を満たしたときの表示を確かめましょう。',
    cases: [
      { label: exampleRunLabel, variables: { age: '15' }, output: 'True' },
      { label: 'age=40に変えて実行', variables: { age: '40' }, output: 'False' },
      { label: 'age=65に変えて実行', variables: { age: '65' }, output: 'True' }
    ]
  },
  {
    id: 'not', title: '論理式の値（not）', operator: 'not',
    instruction: '`age` を65と66に変え、否定した条件の値を確かめましょう。',
    exampleRun: { variables: { age: '15' }, output: 'False' },
    cases: [
      { label: 'age=65に変えて実行', variables: { age: '65' }, output: 'False' },
      { label: 'age=66に変えて実行', variables: { age: '66' }, output: 'True' }
    ]
  },
  {
    id: 'and', title: '論理式の値（and）', operator: 'and',
    instruction: '`age` が15、12、20の場合を実行し、両方の条件を満たす年齢の範囲を確かめましょう。',
    cases: [
      { label: exampleRunLabel, variables: { age: '15' }, output: 'Teenagerです。' },
      { label: 'age=12に変えて実行', variables: { age: '12' }, output: 'Teenagerではありません。' },
      { label: 'age=20に変えて実行', variables: { age: '20' }, output: 'Teenagerではありません。' }
    ]
  },
  {
    id: 'elif', title: '正・負・ゼロの判定', operator: 'elif',
    instruction: '実行して `-3`、`0`、`3` を1つずつ入力し、負・ゼロ・正の3つの分岐を確かめましょう。',
    cases: [
      { label: exampleRunLabel + '（-3を入力）', input: '-3', output: '入力された値は、負の数です。' },
      { label: '0を入力して実行', input: '0', output: '入力された値は、0(ゼロ)です。' },
      { label: '3を入力して実行', input: '3', output: '入力された値は、正の数です。' }
    ]
  },
  {
    id: 'nested', title: '子ども運賃の判定', operator: 'if',
    instruction: '`age` と `is_on_lap` を変え、1歳の膝上・座席、3歳、12歳の運賃を確かめましょう。膝上は `True`、座席は `False` です。',
    cases: [
      { label: exampleRunLabel, variables: { age: '1', is_on_lap: 'True' }, output: '子どもは無料' },
      { label: 'age=1、is_on_lap=Falseで実行', variables: { age: '1', is_on_lap: 'False' }, output: '子どもは小児運賃' },
      { label: 'age=3に変えて実行', variables: { age: '3' }, output: '子どもは小児運賃' },
      { label: 'age=12に変えて実行', variables: { age: '12' }, output: '通常運賃' }
    ]
  }
];

const idOf = example => `${PY21_DEMO_SET}-${example.id}`;
const rules = new Map(examples.map(example => {
  const names = new Set(example.cases.flatMap(test => Object.keys(test.variables || {})));
  const assignments = [...names].map(name => [name,
    new RegExp(`^(${name}[\\t ]*=[\\t ]*)([+-]?\\d+|True|False)(?=[\\t ]*(?:[;#]|\\r?$))`, 'm')]);
  return [idOf(example), { ...example, assignments }];
}));

export const py21ExampleQuestions = examples.map(example => ({
  questionId: idOf(example), version: PY21_DEMO_VERSION, title: example.title,
  prompt: '見本を見ながらコード欄に入力して実行しましょう。' + example.instruction,
  templateCode: '', setupCode: ''
}));

function ruleFor(q) {
  return q?.version === PY21_DEMO_VERSION ? rules.get(q.questionId) : undefined;
}

export function isPy21DemoQuestion(q) {
  return !!ruleFor(q);
}

function programVariant(code, rule) {
  const values = {};
  let variant = code;
  // 指定した変数の値だけを除き、異なる処理の実行結果を合算しない。
  for (const [name, pattern] of rule.assignments) {
    values[name] = pattern.exec(code)?.[2];
    variant = variant.replace(pattern, '$1<値>');
  }
  return { variant, values };
}

const comparableOutput = value => value.normalize('NFKC').replace(/[\s,、。．]/gu, '');

function checkMatches(test, { number, values, operands }) {
  return (test.input === undefined || number === Number(test.input)) &&
    (!test.code || test.code.test(operands)) &&
    Object.entries(test.variables || {}).every(([name, value]) => values[name] === value);
}

function outputMatches(test, output) {
  const expected = Array.isArray(test.output) ? test.output : [test.output];
  return expected.some(value => output === comparableOutput(value));
}

export function summarizePy21Demo(trials) {
  const progress = new Map();
  for (const trial of trials) {
    const rule = ruleFor(trial.source);
    if (!rule || trial.outcome !== 'success' || trial.truncated) continue;
    const { variant, values } = programVariant(trial.code, rule);
    const output = comparableOutput(trial.stdout.trimEnd().split(/\r?\n/).at(-1));
    const input = trial.inputs[0];
    const entered = input?.value?.normalize('NFKC').trim();
    const number = !input?.eof && /^[+-]?\d+$/.test(entered || '') ? Number(entered) : null;
    const operands = trial.code.replace(/#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '');
    const usesOperator = /^[<>%]$/.test(rule.operator) ? operands.includes(rule.operator)
      : new RegExp(`\\b${rule.operator}\\b`).test(operands);

    if (!progress.has(trial.source.questionId))
      progress.set(trial.source.questionId, { variants: new Map(), cleared: false, exampleAttempted: false, examplePassed: false });
    const example = progress.get(trial.source.questionId);
    const run = { number, values, operands };
    // 見本どおりの実行は、値を変えて試す前の取組として記録する。
    if (rule.exampleRun && checkMatches(rule.exampleRun, run)) {
      example.exampleAttempted = true;
      if (usesOperator && outputMatches(rule.exampleRun, output)) example.examplePassed = true;
    }
    if (!example.variants.has(variant)) example.variants.set(variant, { attempted: new Set(), passed: new Set() });
    const { attempted, passed } = example.variants.get(variant);
    for (const [index, test] of rule.cases.entries()) {
      if (!checkMatches(test, run)) continue;
      attempted.add(index);
      if (usesOperator && outputMatches(test, output)) passed.add(index);
    }
    if (passed.size === rule.cases.length) example.cleared = true;
  }
  return progress;
}

export function py21DemoChecks(q, progress, code) {
  const rule = ruleFor(q);
  const { variant } = programVariant(code, rule);
  const example = progress.get(q.questionId);
  const result = example?.variants.get(variant);
  const cases = rule.cases.map(({ label }, index) => ({
    label, passed: !!result?.passed.has(index), attempted: !!result?.attempted.has(index)
  }));
  if (rule.exampleRun) cases.unshift({ label: exampleRunLabel, passed: !!example?.examplePassed, attempted: !!example?.exampleAttempted });
  return cases;
}
