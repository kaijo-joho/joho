import { experiments, searchInput, setup, resultFor } from './py47-experiments.mjs?v=py47-lab3-1228';
import { trace } from './py47-traces.mjs?v=py47-1';

// 第6節と同じ手法・数え方を使う。実験ノートの再生位置や履歴には触れない。
function measure(config) {
  return resultFor(config, config.methods.map(method => [method, trace(method, config.input, config)]));
}

function roster(targets) {
  const runs = targets.map(target => measure({ ...setup(experiments[0], target), methods: ['linear', 'hash'] }));
  const register = runs[0].rows.hash.register;
  const counts = method => runs.map(run => run.rows[method].compare);
  const sum = method => counts(method).reduce((a, b) => a + b);
  const totals = [sum('linear'), register + sum('hash')];
  return {
    title: targets.length + '人を探す',
    question: '番号 ' + targets.join('、') + ' を' + (targets.length > 1 ? '順に' : '') + '探します。登録と探索の合計が少ないのはどちらでしょう？',
    runs, counts: totals, answer: totals[0] < totals[1] ? 0 : 1, metric: '登録と探索の合計',
    detail: 'リニアは ' + counts('linear').join(' ＋ ') + ' 回。ハッシュは登録 ' + register + ' 件に、探索 ' +
      counts('hash').join(' ＋ ') + ' 回を足します。',
    explain: targets.length === 1
      ? '先頭から8個目で見つかるね。ハッシュで調べるのは2個でも、その前に名簿全員を箱に登録するよ。'
      : '箱を一度作れば、次の人を探すときにも使えるね。この3人では、探索で減った回数が準備の12回を上回るよ。'
  };
}
const almostSorted = measure({ ...setup(experiments[3], 'almost'), methods: ['selection', 'insertion'] });
function almost(metric, label) {
  const run = almostSorted;
  const counts = run.config.methods.map(method => run.rows[method][metric]);
  return {
    title: label + 'を減らす', metric: label + 'の回数',
    question: 'この配列で、' + label + 'の回数を少なくしたいとき、どちらを選びますか？',
    runs: [run], counts, answer: counts[0] < counts[1] ? 0 : 1,
    detail: metric === 'compare'
      ? '選択は 7 ＋ 6 ＋ … ＋ 1 回。挿入は各周の最初の比較7回と、4の挿入位置を探す追加の1回です。'
      : '選択は5と4の交換1回で2か所。挿入は5の移動1回と、各周で退避した値を書き戻す7回です。',
    explain: metric === 'compare'
      ? '挿入ソートは、左隣が小さければそこで止まれるよ。選択ソートは、残りを最後まで調べて最小値を決めるんだ。'
      : '見本の挿入ソートでは、移動がない周も元の位置に書き戻すよ。比較が少なくても、書き込みまで少ないとは限らないね。'
  };
}
const boxLimit = 200;
function scores(max) {
  const boxes = max + 1;
  return {
    title: '0〜' + max.toLocaleString('ja-JP') + '点', max, boxes, limit: boxLimit, answer: boxes <= boxLimit ? 1 : 0,
    question: '最高点が ' + max.toLocaleString('ja-JP') + ' 点のとき、条件に合う並べ方はどちらでしょう？',
    explain: boxes <= boxLimit
      ? '0点の箱も必要だよ。人数分の箱を作るのではなく、0点から最高点まで1点につき1箱用意するよ。'
      : '実際に点数がまばらでも、見本のカウントソートは間の箱を省かないよ。マージソートは得点の幅が広がっても作業用の配列の長さは変わらないね。'
  };
}
export const caseStudies = [
  {
    id: 'search', title: '名簿から何人探す？',
    prompt: '12人の名簿です。先頭から毎回探すか、番号を5で割った余りごとに5個の箱へ登録して探すかを考えましょう。',
    input: searchInput, caption: '名簿の番号',
    rule: '各条件とも登録前から始めます。同じ名簿は一度だけ登録します。ここでは1件の登録と1個の確認を各1回と数えます。実行時間の比較ではありません。',
    methods: ['リニアサーチ', 'ハッシュサーチ'],
    trials: [roster([21]), roster([21, 25, 28])],
    reason: {
      question: '人数を変えると、選ぶ手法が変わった理由は何でしょう？',
      choices: ['ハッシュは必ず1個調べれば見つかるから', '登録は一度で済み、何人も探すと探索で減らせる回数が増えるから', 'リニアは見つけた後も毎回12個すべて調べるから'],
      answer: 1, explain: '名簿が変わらないことがポイント。毎回登録し直すならどうなるかな？　探す位置や同じ箱に入る人数にも注目しよう。'
    }
  },
  {
    id: 'writes', title: '書き込み回数を減らしたい',
    prompt: '記録装置の8個の値を小さい順に整列します。5と4だけが逆になっています。どの操作を減らしたいかに注目しましょう。',
    caption: '整列前', input: almostSorted.config.input,
    rule: '比較は値と値を比べた回数です。書き込みは配列の1か所への代入を1回と数え、同じ値の書き戻しも含めます。作業変数への代入は含めません。',
    methods: ['選択ソート', '挿入ソート'],
    trials: [almost('compare', '比較'), almost('write', '書き込み')],
    reason: {
      question: 'この配列で、書き込み回数に差が出た理由は何でしょう？',
      choices: ['選択ソートの交換は5と4の1回だけで、最小値が先頭にある周は書き込まないから', '比較を1回するたびに1か所へ書き込むから', '挿入ソートはどの周でも必ずすべての値を移動するから'],
      answer: 0, explain: 'この配列と見本の手順で比べた結果だよ。書き込みを減らしたいときは交換や移動に注目しよう。並びを逆順にするとどう変わるかな？'
    }
  },
  {
    id: 'scores', title: '得点を小さい順に並べたい',
    prompt: '200人の整数の得点を並べます。得点ごとの人数も数えたいので、箱が足りればカウントソートを優先し、足りなければマージソートを使います。',
    rule: '個数を数える箱は最大200個。0点から実際の最高点まで、1点ごとに箱を用意します。マージ用の作業領域は別に確保済みです。',
    methods: ['マージソート', 'カウントソート'],
    trials: [scores(9), scores(1000000)], example: scores(100),
    reason: {
      question: '同じ200人でも、必要な箱の数が変わるのはなぜでしょう？',
      choices: ['1人につき1個の箱が必要だから', '得点した人がいる点数だけに箱を作るから', '0点から最高点まで、誰も取らなかった点数にも箱を作るから'],
      answer: 2, explain: '0〜100点なら101個で収まるね。一般に最小値を0とするこの方法では k ＝ 最高点 ＋ 1。データの個数 n と、値の範囲に必要な箱の数 k を分けて考えよう。'
    }
  }
];

// ケース単位で保存する。選択中の解答と、いったん達成した確認を区別する。
export function createCaseRecord(study, getStorage = () => window.localStorage) {
  const key = 'production-test.py47.cases.v1.' + study.id;
  const parts = [...study.trials, study.reason];
  const valid = (i, choice) => Number.isInteger(choice) && choice >= 0 &&
    choice < (parts[i].choices ?? study.methods).length;
  let current = 0, last = null, warning = '', retryable = false;
  let answers = parts.map(() => ({ choice: null, checked: false, done: false }));
  function load() {
    try {
      last = getStorage().getItem(key);
      if (last === null) return;
      const data = JSON.parse(last);
      if (!Number.isInteger(data.current) || !parts[data.current] || !Array.isArray(data.answers) ||
          data.answers.length !== parts.length || !data.answers.every(({ choice, checked, done }, i) =>
            (choice === null ? !checked && !done : valid(i, choice)) && typeof checked === 'boolean' &&
            typeof done === 'boolean' && (!checked || done || (i === study.trials.length && choice !== study.reason.answer)))) throw Error();
      answers = data.answers.map(({ choice, checked, done }) => ({ choice, checked, done }));
      current = data.current;
    } catch {
      warning = '保存済みのケースを読み込めません。元の記録は上書きせず、この画面だけで続けます。';
    }
  }
  load();
  function save() {
    if (warning && !retryable) return;
    try {
      const storage = getStorage();
      if (storage.getItem(key) !== last) {
        warning = '別の画面でケースの解答が変わりました。上書きせず、この画面だけで続けます。';
        retryable = false;
        return;
      }
      const value = JSON.stringify({ current, answers });
      storage.setItem(key, value);
      last = value;
      warning = '';
      retryable = false;
    } catch {
      warning = 'ケースの解答を保存できません。この画面では続けられます。';
      retryable = true;
    }
  }
  return {
    key, warning: () => warning, retryable: () => retryable, retry: save,
    status: () => warning ? 'warning' : last === null ? 'new' : 'saved',
    progress: () => answers.filter(a => a.done).length,
    selected: () => current, answer: i => ({ ...answers[i] }),
    available: i => answers.slice(0, i).every(a => a.done),
    select(i) {
      if (!parts[i] || current === i) return;
      current = i;
      save();
    },
    choose(i, choice) {
      if (!valid(i, choice)) return;
      answers[i] = { choice, checked: false, done: answers[i].done };
      save();
    },
    confirm(i) {
      const answer = answers[i];
      if (answer.choice === null) return;
      answer.checked = true;
      // 予想は結果との比較で確認。最後の理由は正解で完了。
      if (i < study.trials.length || answer.choice === study.reason.answer) answer.done = true;
      save();
    }
  };
}
