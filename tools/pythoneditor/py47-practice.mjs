import { exampleLayout } from './example-spacing.mjs?v=practice-input1';

// ①の実行だけが★の対象。②では変更箇所と実際の出力の両方を照合する。
const settings = {
  jump: {
    first: '間隔は3のまま、21が見つかる位置を確認しましょう。',
    pattern: /^print\s*\(\s*jump_search\s*\(\s*arr\s*,\s*(\d+)/,
    change: ['arr, 21, 3', 'arr, 20, 3'], output: '-1', values: ['21', '20'],
    ask: '20を探しているとき、21を見たところで探索を終えられるのはなぜでしょうか。',
    explain: '配列は昇順だよ。21より後ろには21以上の値しかないから、20はもう出てこないね。'
  },
  hash: {
    first: '箱を5個用意して32を探します。返される値は何を表すでしょうか。',
    pattern: /^print\s*\(\s*hash_search\s*\(\s*arr\s*,\s*table\s*,\s*32\s*\)\s*\)/,
    append: 'print(hash_search(arr, table, 37))', output: '7\n-1', values: ['32', '32、37'],
    ask: '32と37は同じ箱を調べます。結果が異なるのはなぜでしょうか。',
    explain: 'どちらも5で割ると余りは2。箱2にある添字は 2、4、7 だよ。元の配列の値 7、12、32 の中に37はないね。'
  },
  shell: {
    first: '逆順の8個の値を整列します。結果と、値を右へずらした回数を確かめましょう。',
    array: [1, 2, 3, 4, 5, 6, 7, 8], output: '[1, 2, 3, 4, 5, 6, 7, 8]\n移動回数 0',
    ask: '同じ並びに整列できても、移動回数が違うのはなぜでしょうか。移動が0回でも比較はしているでしょうか。',
    explain: '昇順なら、左の値が tmp より大きいことはないね。間隔4、2、1でそれぞれ4回、6回、7回の比較をするけれど、右にずらす必要はないよ。'
  },
  merge: {
    first: '4個の値を左右に分け、結合した結果を確かめましょう。',
    array: [5, 1, 3, 1, 2], output: '[1, 1, 2, 3, 5]',
    ask: '5個の値は最初に何個と何個に分かれますか。2つの1はどうなりましたか。',
    explain: '最初は mid = (0 + 5) // 2 で2だよ。添字2は右側に入るので左は2個、右は3個。別々の側にある1も両方とも結果に残るね。'
  },
  count: {
    first: '出現しない値に注目して、整列結果を確かめましょう。',
    output: '[0, 1, 1, 2, 3, 3]',
    ask: '3を1つだけ2に変えると、どの値の出現回数が変わりますか。合計はどうでしょうか。',
    explain: '2が1個増えて、3が1個減るね。値を置き換えただけだから、合計は6個のままだよ。'
  },
  builtins: {
    first: '1は2か所にあります。最初に表示される添字と、続く3行のリストに注目しましょう。',
    pattern: /^target\s*=\s*(\d+)/,
    change: ['target = 1', 'target = 2'], output: '-1\n[1, 1, 3, 4]\n[4, 1, 3, 1]\n[1, 1, 3, 4]', values: ['1', '2'],
    ask: '探索値を変えると、どの行だけが変わりますか。sorted(arr) と arr.sort() の後で、元のリストはどうなりますか。',
    explain: '変わるのは探索結果の1行目だけだよ。2行目の sorted は新しいリストを返すので、3行目は元の並び。sort は元のリストを並べ替えるから、4行目は昇順だよ。'
  }
};

const arrayPattern = /^arr\s*=\s*(\[[^\]\n]*\])/;
const layout = code => exampleLayout(code, { ignoreComments: true }).key.replace(/, */g, ',');
const previous = code => code.replace('j = j - gap', 'j -= gap').replace('gap = gap // 2', 'gap //= 2')
  .replace('i = i + 1', 'i += 1').replace('j = j + 1', 'j += 1').replace('counts[x] = counts[x] + 1', 'counts[x] += 1');

// 旧版のシェルソートは移動回数を出力していない。①の保存コードと当時の出力をそのまま受理する。
function oldShell(code) {
  return code.replace(/^ +(?:moves = .+|return moves)\n/gm, '').replace('moves = shell_sort(arr)', 'shell_sort(arr)')
    .replace('\nprint("移動回数", moves)', '');
}

function changeLine(code, pattern) {
  const lines = code.split('\n');
  for (const [line, text] of lines.entries()) {
    const match = pattern.exec(text);
    if (match) {
      const end = match[0].length;
      return { line, from: end - (match[1] ?? match[0]).length, to: end };
    }
  }
}

function arrayText(arr) { return '[' + arr.join(', ') + ']'; }

export function py47Practice(name, item) {
  const config = settings[name], pattern = config.pattern ?? arrayPattern;
  const initial = config.values?.[0] ?? arrayPattern.exec(item.code.split('\n').find(line => arrayPattern.test(line)))[1];
  const variants = [];
  function accept(index, value, code, output) {
    for (const key of new Set([layout(code), layout(previous(code))])) variants.push({ index, value, key, output });
  }
  accept(0, initial, item.code, item.output);
  const old = name === 'shell' ? oldShell(item.code) : null;
  if (old) accept(0, initial, old, item.output.split('\n')[0]);
  if (name === 'count' || config.array) {
    const arr = JSON.parse(initial);
    const cases = config.array ? [config.array] : arr.flatMap((value, i) =>
      value === 3 ? [arr.map((n, j) => i === j ? 2 : n)] : []);
    for (const values of cases) accept(1, arrayText(values), item.code.replace(initial, arrayText(values)), config.output);
  } else {
    const code = config.append ? item.code + '\n' + config.append : item.code.replace(...config.change);
    accept(1, config.values[1], code, config.output);
  }
  return {
    name, previousModelCode: previous(item.code),
    instructions: ['入力済みの見本を実行しましょう。' + config.first, item.change],
    target: code => changeLine(code, pattern),
    inherit(code) {
      if (!old || ![layout(old), layout(previous(old))].includes(layout(code))) return code;
      // 初めて②へ進むときだけ、旧見本のコピーにカウンタを足す。コメントや①の下書きは保持。
      return code.replace(/^( +)gap\s*=\s*len/m, '$1moves = 0\n$&')
        .replace(/^( +)arr\[j\]\s*=\s*arr\[j\s*-\s*gap\].*$/m, '$&\n$1moves = moves + 1')
        .replace(/^        gap\s*(?:=|\/\/=).*$/m, '$&\n    return moves')
        .replace(/^shell_sort\(arr\)/m, 'moves = shell_sort(arr)')
        .replace(/^print\(arr\).*$/m, '$&\nprint("移動回数", moves)');
    },
    confirm(index, code, result) {
      if (result.outcome !== 'success' || result.truncated) return;
      const key = layout(code), output = result.programStdout?.trimEnd();
      const match = variants.find(row => row.index === index && row.key === key && row.output === output);
      if (match) return JSON.stringify([match.value, output]);
    },
    comparison(index, answer) {
      const row = variants.find(v => v.index === index && JSON.stringify([v.value, v.output]) === answer);
      if (!row) return;
      const [, output] = JSON.parse(answer);
      return { title: config.values ? '探索値' : '入力した配列', values: [row.value], output };
    },
    summarize: rows => summarize(name, config, rows)
  };
}

function frequencyTable(rows) {
  const table = document.createElement('table');
  table.className = 'p47-frequency';
  table.createCaption().textContent = '値ごとの出現回数';
  const head = table.createTHead().insertRow(), body = table.createTBody();
  function label(row, text, scope) {
    const cell = document.createElement('th');
    cell.scope = scope;
    cell.textContent = text;
    row.append(cell);
  }
  ['値', '①', '②'].forEach(text => label(head, text, 'col'));
  const arrays = rows.map(([, comparison]) => JSON.parse(comparison.values[0]));
  for (let x = 0; x <= 3; x++) {
    const row = body.insertRow();
    label(row, x, 'row');
    for (const arr of arrays) row.insertCell().textContent = arr.filter(n => n === x).length + '個';
    row.classList.toggle('changed', row.cells[1].textContent !== row.cells[2].textContent);
  }
  return table;
}

function summarize(name, config, rows) {
  const section = document.createElement('div');
  section.className = 'p47-reflection';
  if (rows.length !== 2) {
    section.textContent = (rows.some(([i]) => i === 0) ? '②' : '①') + 'を実行して確認すると、2つの結果を見比べられます。';
    return section;
  }
  if (name === 'count') section.append(frequencyTable(rows));
  if (name === 'shell' && !rows[0][1].output.includes('移動回数')) {
    section.append('①は以前の見本で実行したため、移動回数の記録がありません。新しい作業版で回数も比べられます。');
  }
  const ask = document.createElement('p'), details = document.createElement('details');
  const title = document.createElement('summary'), answer = document.createElement('p');
  ask.textContent = config.ask;
  title.textContent = 'パイソン先輩の解説';
  answer.textContent = config.explain;
  details.append(title, answer);
  section.append(ask, details);
  return section;
}
