import { trace } from './py47-traces.mjs?v=py47-1';

// 4-7だけの実験条件。比較する列以外は固定し、同じ条件なら毎回同じ配列を使う。
export const searchInput = [2, 4, 7, 9, 11, 14, 18, 21, 25, 28, 31, 35];
export const distributions = {
  random: 'ランダム', ordered: '整列済み', reversed: '逆順',
  almost: 'ほぼ整列済み', repeated: '同じ値が多い'
};
export const numbers = '①②③④⑤';
export const experiments = [
  {
    id: 'find', title: '探す場所による違い', field: 'target', values: [21, 2, 36],
    mode: 'search', methods: ['linear', 'binary', 'jump', 'hash'],
    prompt: '同じ12個の値から探します。途中・先頭・見つからない場合で、調べる要素が少ない手法を予想しましょう。',
    question: '先頭の2を探すとき、調べた要素が最も少ない手法はどれですか。',
    choices: ['バイナリだけ', 'リニアとハッシュ', 'ジャンプとバイナリ'], answer: 1,
    explain: ([middle, first, missing]) => 'リニアで調べた数は、21なら' + middle.linear.compare + '個、先頭の2なら' +
      first.linear.compare + '個、見つからない36なら' + missing.linear.compare + '個だよ。2はハッシュでも' +
      first.hash.compare + '個。表を作るための' + first.hash.register + '件の登録は、探索とは別に数えよう。'
  },
  {
    id: 'stride', title: 'ジャンプの間隔', field: 'step', values: [1, 3, 6, 12],
    mode: 'search', methods: ['jump'],
    prompt: '21を探します。区間の末尾を調べる回数と、区間内で順に調べる回数は、間隔を広げるとどう変わるでしょうか。',
    question: 'この4通りで、21を探すのに調べた要素が最も少ないのはどの間隔ですか。',
    choices: ['1', '3', '6', '12'], answer: 2,
    explain: rows => '間隔1・3・6・12の順に、探索回数は' + rows.map(row => row.jump.compare).join('、') +
      '回だね。間隔12では末尾の35を見たあと、先頭から21まで8個を調べるよ。間隔が広いと、区間内を探す手間が増えることもあるね。'
  },
  {
    id: 'buckets', title: 'ハッシュ表の箱の個数', field: 'boxes', values: [1, 3, 5, 7, 9],
    mode: 'search', methods: ['hash'],
    prompt: '同じ表の作り方で21を探します。箱を増やすと、21と同じ箱に入る値は必ず減るでしょうか。',
    question: '箱を5個から7個に増やすと、21を探すために調べる要素の数はどうなりましたか。',
    choices: ['増えた', '変わらなかった', '減った'], answer: 0,
    explain: rows => '5で割った余りが1の箱では11、21の順で' + rows[2].hash.compare +
      '個を確認。7で割った余りが0の箱では7、14、21の順で' + rows[3].hash.compare +
      '個を確認したね。箱の数と値の組み合わせで、同じ箱に入る値も変わるよ。'
  },
  {
    id: 'order', title: '配列の並び方', field: 'type', values: ['reversed', 'almost', 'ordered'],
    mode: 'sort', methods: ['insertion', 'shell'],
    prompt: '8個の値を整列します。並び方を変えても、比較回数の少ない手法は同じでしょうか。',
    question: '整列済みのとき、挿入ソートの比較回数が少なくなるのはなぜですか。',
    choices: ['要素数が減るため', '比較をまったくしないため', '直前の値との比較だけで挿入位置が決まるため'], answer: 2,
    explain: ([reverse, almost, ordered]) => '挿入の比較は逆順で' + reverse.insertion.compare + '回、中央の2個を入れ替えたときは' +
      almost.insertion.compare + '回、整列済みで' + ordered.insertion.compare +
      '回。整列済みなら2番目から8番目まで直前と1回ずつ比べれば済むよ。シェルは間隔を変えて繰り返すので' +
      ordered.shell.compare + '回だね。'
  },
  {
    id: 'size', title: '要素数による違い', field: 'size', values: [4, 8, 16],
    mode: 'sort', methods: ['bubble', 'quick', 'merge'],
    prompt: 'すべて逆順の配列を使います。要素数を2倍にしたとき、比較回数も2倍になるでしょうか。',
    question: '8個から16個に増やしたとき、バブルソートの比較回数はどう変わりましたか。',
    choices: ['ちょうど2倍', '4倍より大きい', '2倍未満'], answer: 1,
    explain: ([small, medium, large]) => 'バブルの比較は' + [small, medium, large].map(row => row.bubble.compare).join('、') +
      '回。8個のときの4倍は' + 4 * medium.bubble.compare + '回だから、それより多いね。今回はマージが' +
      medium.merge.compare + '回から' + large.merge.compare + '回。クイックの回数はピボットの選び方や並びにもよるよ。'
  },
  {
    id: 'duplicates', title: '同じ値が多い場合', field: 'type', values: ['ordered', 'repeated'],
    mode: 'sort', methods: ['merge', 'count'],
    prompt: '8個の値を使います。マージとカウントの比較回数と書込回数を見比べましょう。値の範囲にも注目してください。',
    question: 'カウントソートで比較回数が0回と表示されるのはなぜですか。',
    choices: ['値の大小を比べて順番を決めず、値ごとの個数を使うため', '同じ値をすべて捨てるため', '書き込みも0回だから'], answer: 0,
    explain: ([first, second]) => '同じ値が多いとき、マージは' + second.merge.compare +
      '回の大小比較をしたね。カウントは個数を8回更新し、結果に8回書くから書込は' + second.count.write +
      '回。今回は最大値の確認や箱の初期化は数えていないよ。箱は9個から4個に変わったね。値の範囲が広いと多くの箱が必要になるよ。'
  }
];

export function condition(task, value) {
  if (task.field === 'type') return distributions[value];
  return ({ target: '探索値 ', step: '間隔 ', boxes: '箱の個数 ', size: '要素数 ' })[task.field] + value;
}

export function setup(task, value) {
  const { mode, methods, field } = task;
  if (mode === 'search') return { mode, methods, input: searchInput, target: 21, step: 3, boxes: 5, [field]: value };
  const type = field === 'size' ? 'reversed' : value;
  const input = Array.from({ length: field === 'size' ? value : 8 }, (_, i) => i + 1);
  if (type === 'reversed') input.reverse();
  if (type === 'almost') [input[3], input[4]] = [input[4], input[3]];
  return { mode, methods, type, input: type === 'repeated' ? [3, 1, 3, 0, 1, 3, 0, 1] : input };
}

// 結果にはコマ列や入力コードを含めず、再生に必要な条件と最終コマの数値を保存する。
export function resultFor(config, series) {
  const rows = {};
  for (const [method, frames] of series) {
    const last = frames.at(-1);
    rows[method] = config.mode === 'search'
      ? { register: method === 'hash' ? config.input.length : null, compare: last.compare, found: last.found }
      : { compare: last.compare, swap: last.swap ?? 0, move: last.move ?? 0, write: last.write };
  }
  return { config, rows };
}

// ケースの比較と、保存済みの回数の照合に共通の手順を使う。
export function measure(config) {
  return resultFor(config, config.methods.map(method => [method, trace(method, config.input, config)]));
}

export function signature({ mode, methods, input, target, step, boxes }) {
  // 同じ実配列なら「ランダム」と「逆順」のように作り方が違っても同一条件。
  return JSON.stringify([mode, methods, input, target, methods.includes('jump') ? step : null, methods.includes('hash') ? boxes : null]);
}
