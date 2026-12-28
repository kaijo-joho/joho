import { el, button } from './py47-elements.mjs?v=py47-lab3-1228';
import { explain } from './py47-report.mjs?v=py47-access-1229';

// 既習単元の導入にはデモを、次のステップには手順と図をまとめてある。
const searches = [
  ['リニアサーチ', '41', '0a4b91da', '882687aa', '準備なし。先頭から順に確認。', '最大 n 個', '数件だけ探すとき。先頭からの最初の一致も探せる。'],
  ['バイナリサーチ', '42', 'fcfbccd1', '1a3d3073', '昇順に整列し、中央で候補を絞る。', '最大でも log₂ n 程度', '整列済みで、中央に直接移れるとき。未整列なら整列の手間も考える。'],
  ['ジャンプサーチ', '47', 'jump', '', '昇順に整列し、区間の末尾から調べる。', '間隔が √n 程度なら最大でも √n 程度', '目印で区間を絞ってから、その中を順に調べたいとき。'],
  ['ハッシュサーチ', '47', 'hash', '', '先に箱に登録し、探す値から箱を決める。', '箱の数を n に応じて増やし、均等に散れば平均の個数はほぼ一定。偏ると最大 n 個', '同じ名簿を繰り返し調べるとき。登録と表を置く場所も必要。']
];
const sorts = [
  ['バブルソート', '43', 'd8b433e9', '882720b1', '隣を比較し、逆なら2か所に書く。', '交換用の変数', '隣同士の交換を追うとき。見本は整列済みでも最後まで比較する。'],
  ['選択ソート', '44', '79f76620', 'f3b0f600', '残りをすべて比較。交換は各周で最大1回。', '添字と交換用の変数', '配列への書き込みを少なく抑えたいとき。'],
  ['挿入ソート', '45', '923a37b8', 'c3234404', '大きい値を右に移して書き戻す。', '退避用の変数', 'ほぼ整列済みのとき。逆順では比較も移動も多い。'],
  ['クイックソート', '46', 'dc4e1fd3', '6c51db87', 'ピボットと比較し、左右の値を交換。', '再帰の深さに応じた領域', '平均的な効率を重視するとき。分割の偏りが続くと比較が多い。'],
  ['シェルソート', '47', 'shell', '', '間隔を空けて比較・移動し、最後は間隔1で挿入。', '間隔と退避用の変数', '遠くの値を先に動かしたいとき。間隔の決め方で回数が変わる。'],
  ['マージソート', '47', 'merge', '', '左右の先頭を比較し、結合して書き戻す。', 'n に応じた作業領域と再帰', '並びに左右されにくい方法がよいとき。同値で左を優先して順序を保てる。'],
  ['カウントソート', '47', 'count', '', '最大値を調べて集計し、個数分だけ順に出力。', 'k 個の箱と出力用リスト', '0以上の整数で範囲が狭いとき。値同士の大小で順番を決めない。']
];

function localLink(root, title, id) {
  return button(title, () => root.dispatchEvent(new CustomEvent('py47-navigate', {
    bubbles: true, detail: 'demo-py47-' + id
  })), 'jump-link');
}

function methodLink(root, [name, unit, intro, flow], chart) {
  const caption = chart ? '手順と図' : name;
  let link;
  if (unit === '47') {
    link = localLink(root, caption, intro + (chart ? '-flow' : '-intro'));
  } else {
    link = el('a', 'jump-link', caption);
    const path = '-py' + unit + '.html?tab=lesson&question=demo-py' + unit + '-step-' + (chart ? flow : intro);
    link.dataset.lessonPage = 'lesson-test' + path;
    link.dataset.editorPage = 'production-test' + path;
  }
  link.setAttribute('aria-label', name + (chart ? 'の手順とフローチャート' : 'のデモを見る'));
  return link;
}

export function overview(root, { prose, costs }) {
  root.classList.add('p47-overview');
  root.dataset.lab = 'overview';
  root.setAttribute('aria-label', 'サーチとソートの使い分け');
  function reference(title, note, rows, headers) {
    const section = el('section', 'reference');
    section.append(el('h4', '', title), el('p', 'hint', note));
    const grid = el('div', 'matrix');
    const heading = el('div', 'matrix-head');
    for (const label of ['手法', ...headers]) heading.append(el('span', '', label));
    grid.append(heading);
    rows.forEach((row, i) => {
      const card = el('article', 'matrix-row'), links = el('div', 'method');
      links.append(methodLink(root, row, false), methodLink(root, row, true));
      card.append(links);
      const fields = row.slice(4);
      if (rows === sorts) fields.push(costs[i].slice(2).join(' ／ '));
      fields.forEach((text, j) => {
        const field = prose('div', text);
        field.prepend(el('strong', 'field-title', headers[j]));
        card.append(field);
      });
      grid.append(card);
    });
    section.append(grid);
    root.append(section);
  }
  reference('探すときに見るところ', 'n は要素数です。探索で調べる個数には、整列や表への登録を含めません。空の配列で調べる要素は0個です。',
    searches, ['準備と手順', '調べる個数の目安', 'どんなときに使う？']);
  reference('並べるときに見るところ', 'カウントソートで使う箱の個数 k は、空でない配列では最大値 ＋ 1 です。クイックは位置交換版。計算量は時間の増え方で、平均は異なる値が等確率で並ぶ場合を考えます。',
    sorts, ['比較と書き込み', '追加で使うもの', 'どんなときに使う？', '平均 ／ 最悪']);
  const builtins = el('section', 'reference');
  builtins.append(el('h4', '', 'Pythonで使うとき'), el('p', 'task', '例　arr = [4, 1, 3, 1] から、それぞれ試します。'));
  const list = el('dl', 'builtins');
  for (const [code, detail] of [
    ['1 in arr', '値の有無を調べ、True を返す。'],
    ['arr.index(1)', '最初に一致した添字 1 を返す。ない場合は ValueError になるので、先に in で確認できる。'],
    ['sorted(arr)', '新しいリスト [1, 1, 3, 4] を返す。元の arr はそのまま。'],
    ['arr.sort()', '元の arr を [1, 1, 3, 4] に変える。戻り値は None。']
  ]) {
    const term = el('dt');
    term.append(el('code', '', code));
    list.append(term, el('dd', '', detail));
  }
  builtins.append(list, localLink(root, '組み込み機能の例文で試す', 'builtins'));
  const hint = el('div', 'discussion');
  explain(hint, true, '選ぶときのポイント', '「何回探す？」「比較と書き込みのどちらを減らす？」「どれだけ場所を使える？」の順に考えてみよう。迷ったら、自由実験で条件を一つだけ変えて比べてみてね。');
  root.append(builtins, hint, localLink(root, '自由実験へ', 'experiment'));
  return { pause() {}, show() {
    const mode = document.body.hasAttribute('data-course-unit-page') ? 'lessonPage' : 'editorPage';
    for (const link of root.querySelectorAll('a[data-lesson-page]')) link.href = link.dataset[mode];
  } };
}
