import { courseExampleSources } from './course-example-sources.mjs?v=20261219-content-review1';

function element(tag, ...contents) {
  const node = document.createElement(tag);
  node.append(...contents);
  return node;
}

const isElement = node => node.nodeType === 1;
const text = node => node.textContent.trim();
const blockMatching = (step, selector, predicate = () => true) =>
  step?.blocks.find(node => isElement(node) && node.matches(selector) && predicate(node));
const inline = value => element('code', value);

function moveIntroduction(previous, next, label) {
  const heading = blockMatching(previous, 'h4', node => text(node) === label);
  if (heading && next) next.blocks.unshift(...previous.blocks.splice(previous.blocks.indexOf(heading)));
}

function prependColabNote(step, message) {
  if (!step) return;
  const colab = element('details', element('summary', 'Colabで実習する場合'), ...step.blocks);
  step.blocks = [element('p', message), colab];
}

function amendText(step, before, after) {
  for (const block of (step?.blocks ?? []).filter(isElement)) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement.closest('pre')) node.data = node.data.replaceAll(before, after);
    }
  }
}

const reviseUnit = {
  py11(step) {
    const subtraction = step('e3ca52df');
    const directions = blockMatching(subtraction, 'p', node => text(node).startsWith('Colaboratoryノートブック左上の'));
    directions?.replaceChildren('下の見本をコード欄に入力して実行すると、引き算の結果が出力欄に表示されます。');
  },
  py12(step, entries) {
    const assignment = blockMatching(step('586b82d8'), 'p', node => /Google\s+Colaboratoryでは/.test(text(node)));
    assignment?.replaceChildren('Python講座では、コードの最後が式の場合は、その値が出力欄に表示されます。',
      '途中の値も表示するときは ', inline('print()'), ' を使います。');
    const print = blockMatching(step('5173656a'), 'p', node => /Google\s+Colaboratoryでは/.test(text(node)));
    print?.replaceChildren(inline('print()'), ' は、括弧内に指定した値や文字列を出力する関数です。');
    for (const entry of entries) amendText(entry,
      'Colaboratoryでは半角8文字で区切られるので、8文字以上の文字列と8文字未満の文字列が混在するときには注意が必要です。',
      'タブで揃う位置は表示環境や文字列の長さによって変わります。');
  },
  py13(step) {
    amendText(step('6b846db0'), '数値を整数値にする', '数値や整数を表す文字列を整数にする');
    const format = step('43e03884');
    amendText(format, '小数第2桁位まで', '小数第2位まで');
    amendText(format, '00000101', "'00000101'");
  },
  py24(_step, entries) {
    for (const entry of entries) {
      const intro = blockMatching(entry, 'p', node => text(node).startsWith('range関数は、range(n)と書くと'));
      intro?.replaceChildren(inline('range(n)'), ' は、0から n - 1 までの n 個の整数を表します。',
        'たとえば ', inline('range(5)'), ' を for 文で使うと、ループ変数に0、1、2、3、4が順に入り、処理を5回繰り返します。',
        'ループ変数の名前には ', inline('i'), ' がよく使われます。');
      const returned = blockMatching(entry, 'p', node => text(node).includes('range(5)は、[0, 1, 2, 3, 4]を返します。'));
      returned?.replaceChildren(inline('range(5)'), ' を繰り返しに使うと、0から4までの整数が順に取り出されます。',
        'リストで表示するには ', inline('list(range(5))'), ' と書きます。');
      amendText(entry, 'range(5)は0、1、2、3、4という5個の整数を作り、', 'range(5)は0、1、2、3、4という5個の整数を表し、');
    }
  },
  py25(step) {
    const result = blockMatching(step('24b86247'), 'pre.result');
    const code = result?.querySelector('code');
    if (code) {
      code.textContent = code.textContent.trim().split('\n').map(line => ' ' + line.trim() + ' ').join('\n');
      result.classList.add('course-verbatim-output');
    }
  },
  py32(step) {
    const quadratic = step('39e2bbfa');
    if (!quadratic) return;
    const index = quadratic.blocks.indexOf(quadratic.sample);
    quadratic.blocks.splice(index, 0, element('p', '小数の計算では丸め誤差が生じます。', inline('b ** 2'), ' と ',
      inline('4 * a * c'), ' がごく近いときは、', inline('math.isclose()'), ' を使って重解と判定します。',
      '係数を 0.1、0.6、0.9 に変えて実行すると、約 −3 の重解を確認できます。'));
  },
  py34(_step, entries) {
    for (const entry of entries) {
      for (const result of entry.blocks.filter(node => isElement(node) && node.matches('pre.result'))) {
        const code = result.querySelector('code');
        if (code?.textContent.trimStart().startsWith('{')) {
          code.textContent = code.textContent.replace(/"([^"\r\n]+)"(?=\s*:)/g, "'$1'");
        }
      }
    }
  },
  py43(step) {
    const trace = step('b5634390');
    const history = step('71513605');
    moveIntroduction(step('c996dee4'), trace, '手順');
    moveIntroduction(trace, history, 'バブルソートの途中経過');
    const directions = blockMatching(history, 'p', node => text(node).startsWith('さきほどのプログラムを'));
    directions?.replaceChildren('基本のバブルソートに ', inline('print(arr)'),
      ' を加え、外側の繰り返しが1回終わるごとにリスト全体を出力します。');
  },
  py45(step) {
    const forLoop = step('ee8191a2'), whileLoop = step('2a7fb17f');
    moveIntroduction(forLoop, whileLoop, 'while文を使った挿入ソートのプログラム');
    if (forLoop) forLoop.question.title = '挿入ソート（for文）';
    if (whileLoop) whileLoop.question.title = '挿入ソート（while文）';
  },
  py46(step) {
    const example = step('0e6bf431');
    if (example) example.blocks.splice(example.blocks.indexOf(example.sample), 0,
      element('p', inline('[x for x in arr if x < pivot]'),
        ' は、条件を満たす要素を集めたリストを作る内包表記です。分けたリストに対して同じ関数を呼び直すことを再帰といいます。',
        '要素が0個か1個になったら呼び出しを終えます。'));
    const features = step('4671260b');
    amendText(features, 'ほぼソートされている配列に対しては、挿入ソートの方が速いです',
      'ほぼ整列済みで要素の移動が少ないときは、挿入ソートが有利な場合があります');
    const caveat = blockMatching(features, 'p', node => text(node).startsWith('しかしながら、ピボットの選び方'));
    if (caveat) features.blocks.splice(features.blocks.indexOf(caveat) + 1, 0,
      element('p', '見本と同じく中央の値を基準にしても、', inline('[3, 4, 0, 1, 2]'),
        ' では基準値が0になり、0より小さい側は空になります。基準値が小さい値と大きい値をどう分けるかで、処理回数が変わります。'));
  },
  py51(step) {
    moveIntroduction(step('95a77fa8'), step('6b822679'), '実習5 リサジュー曲線');
    const install = step('c7109666');
    if (install) install.question.title = 'グラフで日本語を使う';
    prependColabNote(install,
      'Python講座ではグラフの実行時に日本語表示用ライブラリも読み込みます。見本の import 文を書いて実行してください。');
    prependColabNote(step('173ea24e'), 'グラフを表示したら、出力欄のグラフの下にある「ファイルに保存」を押すと、画像をPNGで保存できます。');
  }
};

export function reviseCourseLesson(unitId, steps) {
  const entries = [...steps.values()];
  for (const step of entries) {
    const revised = courseExampleSources.get(step.question.questionId);
    if (revised && step.sample) {
      step.legacyModelCode = step.modelCode;
      step.modelCode = revised;
      step.sample.querySelector('code').textContent = revised;
    }
    // 見本を入力する手順は、検証ページのコード欄の直前に表示する。
    step.blocks = step.blocks.filter(node => !isElement(node) || !node.matches('p') ||
      text(node) !== 'Colaboratoryのノートブックに書き写しながら、理解しましょう。');
  }
  const byId = new Map(entries.map(step => [step.question.questionId, step]));
  reviseUnit[unitId]?.(suffix => byId.get('demo-' + unitId + '-step-' + suffix), entries);
}
