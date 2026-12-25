// 高校野球モードの設定。ここには値と言葉だけを書く（機能は汎用のまま、本体の tournament.js・tournament-core.js に置く）。
// 使い方：index.html?mode=koukouyakyuu で開くか、画面の「設定」→「使い方」で選ぶ。
// 別の競技のモードを足すときは、このファイルを写して名前（koukouyakyuu）と中身を変え、index.html で読み込む
(window.TournamentModes = window.TournamentModes || {}).koukouyakyuu = {
  name: '高校野球',
  // 言いかえ：[もとの言葉（正規表現）, 置きかえ]。上から順に使う。「」の中（学校名など）には使わない
  words: [
    [/人（団体）/g, '校'], [/人数/g, '校数'], [/(\d ?)人/g, '$1校'], [/^(\s*)人(は|を)/, '$1校$2'],
    [/(引いた|引く|シードの|でない|上の|その|次の|残りの|ほかの|番の|勝った|シードにする)人/g, '$1学校'],
    [/参加者|出場者/g, '出場校'], [/全員/g, '全校'], [/だれ/g, 'どの学校']
  ],
  // 大会ごとの、抽選会の最初の値（はじめる前に画面で変えられる）
  // seeds：シードの数、enter：シードが出る回戦（0 そろえない・'auto' 自動・1〜3）、field：シードが出るときに残っている学校の数、
  // mirror：強い方を山の外側へ寄せる（第 1 シードが一番上の枠、第 2 シードが一番下の枠）、draw：シードどうしでくじを引くか、sep：シードのくじの番号を別に付けるか
  cups: [
    {key: 'summer', name: '夏の大会（東東京・西東京）', seeds: 8, enter: 'auto', field: 64, mirror: true, draw: true, sep: false},
    {key: 'spring', name: '春の本大会', seeds: 16, enter: 'auto', field: 64, mirror: true, draw: true, sep: false},
    {key: 'autumn', name: '秋の本大会', seeds: 0, enter: 0, field: 64, mirror: true, draw: true, sep: false}
  ]
};
