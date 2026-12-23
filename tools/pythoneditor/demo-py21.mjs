export const PY21_DEMO_SET = 'demo-py21';
export const PY21_DEMO_VERSION = 'demo-py21-v1';
const exampleRunLabel = '上記の例文を入力・実行';

// 公開教材の例文を使った動作確認。見本コードと出力例は py21.html から表示する。
const examples = [
  {
    id: 'if', title: '年齢で処理を分ける', operator: 'if',
    exampleRun: {
      instruction: '見本をコード欄に入力し、`age = 16` のまま実行しましょう。',
      variables: { age: '16' }, output: '15歳以上です'
    },
    cases: [
      {
        label: 'age=14に変えて実行', instruction: '`age = 14` に変えて実行しましょう。',
        variables: { age: '14' }, output: '15歳未満です'
      },
      {
        label: 'age=15に変えて実行', instruction: '`age = 15` に変えて実行し、15歳を境に表示が切り替わることを確かめましょう。',
        variables: { age: '15' }, output: '15歳以上です'
      }
    ]
  },
  {
    id: 'less', title: '比較演算子1', operator: '<',
    cases: [{
      label: exampleRunLabel, instruction: '見本を入力して実行し、1が2より小さいかを確かめましょう。',
      output: 'True'
    }]
  },
  {
    id: 'greater', title: '比較演算子2', operator: '>',
    cases: [{
      label: exampleRunLabel, instruction: '見本を入力して実行し、1が2より大きいかを確かめましょう。',
      output: 'False'
    }]
  },
  {
    id: 'lottery', title: 'くじびき', operator: 'if',
    exampleRun: {
      instruction: '見本どおり乱数を使った動きを確かめましょう。',
      code: /^n[\t ]*=[\t ]*random\.randint[\t ]*\([\t ]*0[\t ]*,[\t ]*9[\t ]*\)[\t ]*\r?$/m,
      output: ['あたり', 'はずれ']
    },
    cases: [
      {
        label: 'n=5に変えて実行',
        instruction: '条件の確認では2行目を丸ごと `n = 5` に書き換えて実行しましょう。出力はどのように変わりましたか？',
        variables: { n: '5' }, output: 'はずれ'
      },
      {
        label: 'n=6に変えて実行',
        instruction: '条件の確認では2行目を丸ごと `n = 6` に書き換えて実行しましょう。出力はどのように変わりましたか？',
        variables: { n: '6' }, output: 'あたり'
      }
    ]
  },
  {
    id: 'multiple', title: '計算結果の比較', operator: '%',
    cases: [
      {
        label: exampleRunLabel, instruction: '見本を入力し、`num = 9` のまま実行しましょう。',
        variables: { num: '9' }, output: '３の倍数です。'
      },
      {
        label: 'num=10に変えて実行', instruction: '`num = 10` に変えて実行し、3の倍数かどうかを確かめましょう。',
        variables: { num: '10' }, output: '３の倍数ではありません。'
      }
    ]
  },
  {
    id: 'or', title: '論理式の値（or）', operator: 'or',
    cases: [
      {
        label: exampleRunLabel, instruction: '見本を入力し、`age = 15` のまま実行しましょう。',
        variables: { age: '15' }, output: 'True'
      },
      {
        label: 'age=40に変えて実行', instruction: '`age = 40` に変えて実行しましょう。',
        variables: { age: '40' }, output: 'False'
      },
      {
        label: 'age=65に変えて実行', instruction: '`age = 65` に変えて実行し、どちらかの条件を満たしたときの出力を確かめましょう。',
        variables: { age: '65' }, output: 'True'
      }
    ]
  },
  {
    id: 'not', title: '論理式の値（not）', operator: 'not',
    exampleRun: {
      instruction: '見本を入力し、`age = 15` のまま実行しましょう。',
      variables: { age: '15' }, output: 'False'
    },
    cases: [
      {
        label: 'age=65に変えて実行', instruction: '`age = 65` に変えて実行しましょう。',
        variables: { age: '65' }, output: 'False'
      },
      {
        label: 'age=66に変えて実行', instruction: '`age = 66` に変えて実行し、否定した条件の値がどう変わるかを確かめましょう。',
        variables: { age: '66' }, output: 'True'
      }
    ]
  },
  {
    id: 'and', title: '論理式の値（and）', operator: 'and',
    cases: [
      {
        label: exampleRunLabel, instruction: '見本を入力し、`age = 15` のまま実行しましょう。',
        variables: { age: '15' }, output: 'Teenagerです。'
      },
      {
        label: 'age=12に変えて実行', instruction: '`age = 12` に変えて実行しましょう。',
        variables: { age: '12' }, output: 'Teenagerではありません。'
      },
      {
        label: 'age=20に変えて実行', instruction: '`age = 20` に変えて実行し、ここまでの結果から両方の条件を満たす年齢の範囲を確かめましょう。',
        variables: { age: '20' }, output: 'Teenagerではありません。'
      }
    ]
  },
  {
    id: 'elif', title: '正・負・ゼロの判定', operator: 'elif',
    cases: [
      {
        label: exampleRunLabel + '（-3を入力）', instruction: '見本をコード欄に入力して実行し、入力欄に `-3` を入力しましょう。',
        input: '-3', output: '入力された値は、負の数です。'
      },
      {
        label: '0を入力して実行', instruction: 'もう一度実行し、`0` を入力しましょう。',
        input: '0', output: '入力された値は、0(ゼロ)です。'
      },
      {
        label: '3を入力して実行', instruction: 'もう一度実行し、`3` を入力しましょう。3つの出力を比べましょう。',
        input: '3', output: '入力された値は、正の数です。'
      }
    ]
  },
  {
    id: 'nested', title: '子ども運賃の判定', operator: 'if',
    cases: [
      {
        label: exampleRunLabel, instruction: '見本を入力して実行し、1歳で膝の上に座る場合の運賃を確かめましょう。',
        variables: { age: '1', is_on_lap: 'True' }, output: '子どもは無料'
      },
      {
        label: 'age=1、is_on_lap=Falseで実行',
        instruction: '`is_on_lap = False` に変えて実行し、1歳で座席を使う場合の運賃を確かめましょう。',
        variables: { age: '1', is_on_lap: 'False' }, output: '子どもは小児運賃'
      },
      {
        label: 'age=3に変えて実行', instruction: '`age = 3` に変えて実行し、運賃を確かめましょう。',
        variables: { age: '3' }, output: '子どもは小児運賃'
      },
      {
        label: 'age=12に変えて実行', instruction: '`age = 12` に変えて実行し、運賃を確かめましょう。',
        variables: { age: '12' }, output: '通常運賃'
      }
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
  prompt: [example.exampleRun, ...example.cases].filter(Boolean)
    .map(({ instruction }, index) => `${index + 1}. ${instruction}`).join('\n'),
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

function operandsOf(code) {
  return code.replace(/#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '');
}

function latestTrial(previous, trial) {
  return previous && Date.parse(previous.at) > Date.parse(trial.at) ? previous : trial;
}

function recordComparison(previous, trial, passed) {
  return { attempted: latestTrial(previous?.attempted, trial),
    passed: passed ? latestTrial(previous?.passed, trial) : previous?.passed };
}

export function summarizePy21Demo(trials, { includeRuns = false } = {}) {
  const progress = new Map();
  for (const trial of trials) {
    const rule = ruleFor(trial.source);
    if (!rule || trial.outcome !== 'success' || trial.truncated) continue;
    const { variant, values } = programVariant(trial.code, rule);
    const output = comparableOutput(trial.stdout.trimEnd().split(/\r?\n/).at(-1));
    const input = trial.inputs[0];
    const entered = input?.value?.normalize('NFKC').trim();
    const number = !input?.eof && /^[+-]?\d+$/.test(entered || '') ? Number(entered) : null;
    const operands = operandsOf(trial.code);
    const usesOperator = /^[<>%]$/.test(rule.operator) ? operands.includes(rule.operator)
      : new RegExp(`\\b${rule.operator}\\b`).test(operands);

    if (!progress.has(trial.source.questionId))
      progress.set(trial.source.questionId, { variants: new Map(), cleared: false, exampleAttempted: false, examplePassed: false });
    const example = progress.get(trial.source.questionId);
    const run = { number, values, operands };
    // 見本どおりの実行は、値を変えて試す前の取組として記録する。
    if (rule.exampleRun && checkMatches(rule.exampleRun, run)) {
      const passed = usesOperator && outputMatches(rule.exampleRun, output);
      example.exampleAttempted = true;
      if (passed) example.examplePassed = true;
      if (includeRuns) example.comparison = recordComparison(example.comparison, trial, passed);
    }
    if (!example.variants.has(variant)) example.variants.set(variant, { attempted: new Set(), passed: new Set() });
    const result = example.variants.get(variant);
    for (const [index, test] of rule.cases.entries()) {
      if (!checkMatches(test, run)) continue;
      const passed = usesOperator && outputMatches(test, output);
      result.attempted.add(index);
      if (passed) result.passed.add(index);
      if (includeRuns) {
        const comparisons = result.comparisons ??= new Map();
        comparisons.set(index, recordComparison(comparisons.get(index), trial, passed));
      }
    }
    // 一覧には、値だけを変えて試した組のうち最も確認が進んだ記録を使う。
    if (result.passed.size > (example.best?.passed.size ?? 0)) example.best = result;
    if (result.passed.size === rule.cases.length) example.cleared = true;
  }
  return progress;
}

function comparisonValues(test, trial, rule) {
  if (test.input !== undefined) return { title: '入力した値', values: [trial.inputs[0].value] };
  if (test.code) return { title: '実行した式', values: [test.code.exec(operandsOf(trial.code))[0].trim()] };
  const values = Object.entries(programVariant(trial.code, rule).values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => name + ' = ' + value);
  return { title: '代入した値', values };
}

export function py21DemoChecks(q, progress, code) {
  const rule = ruleFor(q);
  const example = progress.get(q.questionId);
  const result = code === undefined ? example?.best : example?.variants.get(programVariant(code, rule).variant);
  const check = (test, label, attempted, passed, comparison) => {
    const evaluation = { label, passed: !!passed, attempted: !!attempted };
    if (comparison) {
      const trial = comparison.passed ?? comparison.attempted;
      evaluation.comparison = { ...comparisonValues(test, trial, rule), output: trial.stdout,
        latestMismatch: !!comparison.passed && comparison.attempted !== comparison.passed };
    }
    return evaluation;
  };
  const cases = rule.cases.map((test, index) =>
    check(test, test.label, result?.attempted.has(index), result?.passed.has(index), result?.comparisons?.get(index)));
  if (rule.exampleRun)
    cases.unshift(check(rule.exampleRun, exampleRunLabel, example?.exampleAttempted, example?.examplePassed, example?.comparison));
  return cases;
}
