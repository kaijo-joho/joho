// 現行の単元と、それぞれの配付・確認テストID。実際の配付可否はGASで判定する。
const units = [
  ["py11","1-1. 数値演算",["py11a","py11b","py11c"],["py11"]],
  ["py12","1-2. 変数と画面出力",["py12a","py12b","py12c"],["py12"]],
  ["py13","1-3. 関数",["py13a","py13b","py13c"],[]],
  ["py21","2-1. 条件分岐（if文）",["py21a","py21b","py21c"],["py21"]],
  ["py22","2-2. 繰り返し処理（while文）①",["py22a","py22b","py22c"],["py22a","py22b"]],
  ["py23","2-3. 繰り返し処理（while文）②",["py23a","py23b","py23c"],["py23a","py23b"]],
  ["py24","2-4. 繰り返し処理（for文）①",["py24a","py24b","py24c"],["py24a","py24b"]],
  ["py25","2-5. 繰り返し処理（for文）②",["py25a","py25b","py25c"],["py25a","py25b"]],
  ["py31","3-1. リスト（list）",["py31a","py31b"],["py31a","py31b"]],
  ["py32","3-2. 関数定義（def文）",["py32a","py32b","py32c"],["py32"]],
  ["py33","3-3. 2次元リスト",["py33a","py33b","py33c"],["py33a","py33b"]],
  ["py34","3-4. 辞書（dictionary）",["py34c"],[]],
  ["py41","4-1. リニアサーチ（線形探索法）",["py41a"],["py41"]],
  ["py42","4-2. バイナリサーチ（二分探索法）",["py42a","py42b","py42c"],["py42"]],
  ["py43","4-3. バブルソート（単純交換法）",["py43a"],["py43"]],
  ["py44","4-4. 選択ソート（単純選択法）",["py44a"],["py44"]],
  ["py45","4-5. 挿入ソート（単純挿入法）",["py45a","py45c"],["py45"]],
  ["py46","4-6. クイックソート",[],[]],
  ["py47","4-7. その他のサーチとソート（発展）",[],[],"extension"],
  ["py51","5-1. グラフの表示",["py51a","py51c"],["py51"]],
  ["py52","5-2. 確定モデル",["py52a"],["py52"]],
  ["py53","5-3. 確率モデル",["py53a","py53c"],["py53"]]
];

export const productionTestUnitGroups = Object.freeze([
  ['py1', '基礎編1　数値・変数・関数'],
  ['py2', '基礎編2　条件分岐と繰り返し'],
  ['py3', '基礎編3　リスト・関数定義・辞書'],
  ['py4', '基本のアルゴリズム'],
  ['py5', 'シミュレーション']
]);

export const productionTestUnits = Object.freeze(units.map(([id, title, exercises, quizzes, difficulty]) => Object.freeze({
  id, title, difficulty, lesson: id === 'py47' ? null : id + '.html',
  exercises: Object.freeze(exercises), quizzes: Object.freeze(quizzes)
})));
