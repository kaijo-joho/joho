import { caseStudies, createCaseRecord } from './py47-cases.mjs?v=py47-access-1229';
import { experiments, experimentStatus } from './py47-experiments.mjs?v=py47-access-1229';
import { createNotebook } from './py47-notebook.mjs?v=py47-access-1229';
import { typesetLessonMath } from './course-math.mjs?v=py47-stage1-1228';
import { createProcedure } from './course-procedure.mjs?v=py47-stage1-1228';
import { questionKey } from './core.mjs';
import { py47Practice } from './py47-practice.mjs?v=py47-checks-1228';
import { builtins, examples } from './py47-content.mjs?v=py47-study-1229';

// 説明・手順・比較表にある教材の式だけを組版する。見本と標準出力は文字列のまま。
function prose(tag, text) {
  const node = element(tag);
  const expressions = /O\(n(?:²| log n| \+ k)\)|log₂ n|√n|n ÷ s|s − 1|m − 1/g;
  let offset = 0;
  for (const match of text.matchAll(expressions)) {
    const formula = element('span', match[0]);
    formula.className = 'course-formula';
    node.append(text.slice(offset, match.index), formula);
    offset = match.index + match[0].length;
  }
  node.append(text.slice(offset));
  return node;
}
const paragraphs = (...lines) => lines.map(text => prose('p', text));

function element(tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function table(headings, rows) {
  const grid = element('table');
  const head = grid.createTHead().insertRow(), body = grid.createTBody();
  for (const label of headings) {
    const th = element('th', label);
    th.scope = 'col';
    head.append(th);
  }
  for (const cells of rows) {
    const row = body.insertRow();
    cells.forEach((cell, i) => {
      const td = prose(i ? 'td' : 'th', cell);
      if (!i) td.scope = 'row';
      row.append(td);
    });
  }
  return grid;
}

function program(item) {
  const code = element('pre'), output = element('pre');
  code.className = 'python';
  code.append(element('code', item.code));
  output.className = 'result';
  output.append(element('code', item.output));
  return [element('p', item.before), code, output];
}

const searches = [
  ['リニア', 'そのまま使える', '先頭から順に比べる', '並びが自由で、少数の値を探す'],
  ['バイナリ', '昇順に整列', '中央を調べて候補をほぼ半分にする', '整列済みの配列を繰り返し調べる'],
  ['ジャンプ', '昇順に整列', '区間の末尾を調べ、区間内は順に探す', '一定間隔の目印を利用できる'],
  ['ハッシュ', '表に登録', '箱を計算して箱の中を探す', '同じデータを何度も検索する']
];
const sorts = [
  ['バブル', '隣り合う値を交換', 'O(n²)', 'O(n²)'],
  ['選択', '最小値の位置を探して交換', 'O(n²)', 'O(n²)'],
  ['挿入', '整列済みの部分に挿入', 'O(n²)', 'O(n²)'],
  ['クイック', '値を基準に分割', 'O(n log n)', 'O(n²)'],
  ['シェル', '間隔を変えて挿入', '間隔による', '間隔による'],
  ['マージ', '整列した左右を結合', 'O(n log n)', 'O(n log n)'],
  ['カウント', '個数を数えて書き出す', 'O(n + k)', 'O(n + k)']
];

let labAssets;
function loadLab() {
  return labAssets ??= Promise.all([
    import('./py47-lab.mjs?v=py47-access-1229'),
    new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = new URL('./py47-lab.css?v=py47-access-1229', import.meta.url).href;
      link.onload = resolve;
      link.onerror = reject;
      document.head.append(link);
    })
  ]);
}

export function createPy47Lesson(unit, renderBlocks) {
  const setId = 'demo-py47', version = setId + '-v1';
  const questions = [], groups = [], steps = new Map(), priorReadings = [];
  const panels = new Map(), book = createNotebook();
  const records = [book];
  let activityNotice;
  let pendingReplay;
  let currentPanel;
  // 1手法につき1つの再生状態を持ち、導入とフローチャートで同じ配列・コマを使う。
  function attachLab(step, fragment) {
    const { lab, name } = step;
    if (lab === 'flow') {
      if (!step.procedure) {
        const list = element('ol');
        for (const action of examples[name].steps) list.append(prose('li', action));
        step.procedure = createProcedure(list);
      }
      fragment.prepend(step.procedure, element('h4', 'フローチャート'));
    }
    const host = element('div', '図を準備しています…');
    fragment.append(host);
    loadLab().then(([module]) => {
      if (!host.isConnected) return;
      const key = step.study ? step.question.questionId : step.task?.id ?? name ?? lab;
      const panel = panels.get(key) ?? module.createLab(step, book, config => {
        pendingReplay = config;
        panels.get(key).root.dispatchEvent(new CustomEvent('py47-replay', { bubbles: true }));
      }, { prose, costs: sorts });
      panels.set(key, panel);
      currentPanel = panel;
      host.replaceChildren(panel.root);
      if (lab === 'overview') typesetLessonMath(panel.root);
      panel.show(step.procedure, lab === 'experiment' ? pendingReplay : undefined);
      if (lab === 'experiment') pendingReplay = undefined;
    }).catch(() => {
      host.textContent = '図を読み込めませんでした。通信を確認して、このステップを開き直してください。';
      host.setAttribute('role', 'status');
      labAssets = undefined;
    });
  }

  function add(id, title, blocks, { item, lab, name, previous, task, study } = {}) {
    const record = study && createCaseRecord(study);
    if (record) records.push(record);
    const practice = item && py47Practice(name ?? id, item);
    const question = {
      questionId: setId + '-' + id, version, title, kind: item ? 'code' : 'explanation',
      templateCode: item?.code ?? '', setupCode: '',
      prompt: practice?.instructions[0] ?? ''
    };
    questions.push(question);
    groups.at(-1).ids.push(question.questionId);
    const previousReadingKeys = [];
    if (previous) {
      const prior = { ...question, questionId: setId + '-' + name + '-' + previous,
        title: previous === 'demo' ? 'デモンストレーション' : '手順' };
      priorReadings.push(prior);
      previousReadingKeys.push(questionKey(prior));
      steps.set(questionKey(prior), { question: prior, localAlias: true });
    }
    steps.set(questionKey(question), { question, previousReadingKeys, difficulty: unit.difficulty, blocks, name, lab, task, prefilled: !!item,
      study, record, activityLabel: study ? 'ケース' : task ? '実験' : undefined,
      checkCount: study ? study.trials.length + 1 : task?.values.length,
      get pendingSave() {
        return record ? record.unsaved() && record.warning() :
          (task || lab === 'experiment') && book.unsaved() && book.warning() && book.changed(task);
      },
      get activityStatus() { return record ? record.status() : task || lab === 'experiment' ? book.status(task) : undefined; },
      get activityProgress() { return record ? record.progress() : task ? book.progress(task) : undefined; },
      get activityText() {
        if (task) return experimentStatus(task, book);
        if (!record) return;
        const reason = record.answer(study.trials.length);
        const count = record.progress() + ' / ' + this.checkCount;
        if (reason.done && (!reason.checked || reason.choice !== study.reason.answer))
          return count + ' 達成済み　今回の理由 ' + (reason.checked ? '再挑戦' : '選択中');
        return count + ' 確認済み';
      },
      practice, modelCode: item?.code, expectedStdout: item?.output,
      // 配付済みの書き方でも見本の実行として扱う。保存コード自体は変更しない。
      previousModelCode: practice?.previousModelCode });
  }

  for (const [name, item] of Object.entries(examples)) {
    groups.push({ title: '(' + (groups.length + 1) + ') ' + item.title, ids: [] });
    const intro = paragraphs(item.intro, item.example, item.demo);
    if (name === 'jump') {
      intro.unshift(element('p', 'この単元はすべて発展です。興味のある手法から選べます。第6節では、同じデータで既習の手法とも比べられます。第7節では条件に合う手法を選びます。実験課題とケースの✓は★に含めません。例文練習は①で見本を実行すると★が付きます。②で条件を変えると、まとめで結果を比べられます。下書きと記録はこのブラウザに保存します。'));
    }
    add(name + '-intro', item.title + 'とは', intro, { lab: 'demo', name, previous: 'demo' });
    const flow = paragraphs('「次へ」で進むと、今の手順と図の処理が一緒に強調されます。「倍率」で図を拡大できます。' +
      (name === 'jump'
        ? '区間の「始」と「末」が表示されたら、「次へ」を押す前に末尾の値と探索値を比べましょう。次の区間へ進むか、今の区間の先頭から探すか、予想してみましょう。'
        : '次がひし形のときは、「次へ」を押す前に、どちらに進むか予想してみましょう。'));
    if (name === 'merge') flow.push(element('p', '左・右の整列では、同じ図の「要素が 2 個以上？」へ移ります。呼び出し元に戻ると、呼び出した処理の次から再開します。結合は下の図で追えます。'));
    add(name + '-flow', '手順とフローチャート', flow, { lab: 'flow', name, previous: 'steps' });
    add(name + '-code', item.title + 'のプログラム', program(item), { item, name });
    add(name + '-feature', '特徴と考察', paragraphs(item.feature, item.contrast, item.after));
  }
  groups.push({ title: '(6) アルゴリズムの比較', ids: [] });
  add('searches', 'サーチの比較', [
    element('p', '1回だけ調べる場合と、同じ名簿から何度も調べる場合で、先に準備に時間をかける価値はどう変わるでしょうか。'),
    element('p', '実験①〜③では、指定された条件を一つずつ試します。最後まで進むと○が✓に変わり、「まとめ」で結果を比較できます。記録と考察の解答はこのブラウザに残り、提出や採点はありません。'),
    table(['手法', '準備', '探索の仕組み', '利用場面の例'], searches),
    element('p', '同じ値が複数あるとき、通常の二分探索で最初に見つかった位置は、最も左の位置とは限りません。比較実験では、値が重複しない昇順の配列を使います。')
  ]);
  function addTasks(mode) {
    experiments.forEach((task, i) => {
      if (task.mode === mode) add('experiment-' + task.id, '実験' + '①②③④⑤⑥'[i] + ' ' + task.title,
        paragraphs(task.prompt), { lab: 'guided', task });
    });
  }
  addTasks('search');
  add('sorts', 'ソートの比較', [
    element('p', '値の並び、値の範囲、追加で使える記憶領域に注目して比べます。n は要素数です。カウントソートで使う箱の個数 k は、空でない配列では最大値 ＋ 1 です。'),
    table(['手法', '着目する操作', '平均', '最悪'], sorts),
    element('p', 'O は要素数が増えたときの処理時間の増え方の目安です。平均は異なる値の並び方が等確率の場合を考えています。バブルソートは途中で打ち切らない版です。'),
    element('p', '計算量が同じでも、どのデータで何回比較し、何回書き込むかは違います。次の実験で、整列済みと逆順を比べましょう。')
  ]);
  addTasks('sort');
  add('experiment', '自由実験', paragraphs('手法と条件を選び、同じデータで比べましょう。最後まで進めると、実験の記録に残ります。記録を選ぶとグラフで比較でき、「再実験」で同じ配列を使えます。'), { lab: 'experiment' });
  add('builtins', builtins.title, program(builtins), { item: builtins });
  groups.push({ title: '(7) アルゴリズムの選び方', ids: [] });
  caseStudies.forEach((study, i) => {
    add('case-' + study.id, 'ケース' + '①②③'[i] + ' ' + study.title,
      paragraphs(study.prompt), { lab: 'case', study });
  });
  add('overview', 'サーチとソートの使い分け', paragraphs(
    '手法名からデモ、「手順と図」からフローチャートを開けます。探す回数、減らしたい操作、使える記憶領域に注目しましょう。'
  ), { lab: 'overview' });
  for (const store of records) store.subscribe(() => activityNotice?.());
  return {
    set: { setId, title: unit.title, questions }, groups, priorReadings,
    step: q => q && steps.get(questionKey(q)),
    hasUnsaved: () => records.some(store => store.unsaved()),
    material(q) {
      const step = steps.get(questionKey(q));
      const fragment = renderBlocks(step.blocks, new URL(import.meta.url));
      currentPanel?.pause();
      currentPanel = undefined;
      const pending = element('p');
      pending.className = 'p47-storage-error';
      pending.setAttribute('role', 'status');
      fragment.prepend(pending);
      function showPending() {
        const names = questions.filter(q => q !== step.question && steps.get(questionKey(q)).pendingSave)
          .map(q => q.title);
        pending.hidden = !names.length;
        pending.textContent = names.length ? '未保存の操作があります。「' + names.join('」「') +
          '」に戻り、ページを閉じる前に保存してください。' : '';
      }
      showPending();
      activityNotice = showPending;
      if (step.lab) attachLab(step, fragment);
      typesetLessonMath(fragment);
      return fragment;
    }
  };
}
