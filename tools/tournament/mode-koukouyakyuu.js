// 高校野球モードの設定。ここには値と言葉だけを書く（機能は汎用のまま、本体の tournament.js・tournament-core.js に置く）。
// 使い方：index.html?mode=koukouyakyuu で開くか、画面の「設定」→「使い方」で選ぶ。
// 別の競技のモードを足すときは、このファイルを写して名前（koukouyakyuu）と中身を変え、index.html で読み込む
(window.TournamentModes = window.TournamentModes || {}).koukouyakyuu = {
  name: '高校野球',
  // 言いかえ：[もとの言葉（正規表現）, 置きかえ]。上から順に使う。「」の中（学校名など）には使わない
  words: [
    [/人（団体）/g, '校'], [/人数/g, '校数'], [/(\d ?)人/g, '$1校'], [/^(\s*)人(は|を|に)/, '$1校$2'],
    [/(引いた|引く|シードの|でない|上の|その|次の|残りの|ほかの|番の|勝った|シードにする)人/g, '$1学校'],
    [/参加者|出場者/g, '出場校'], [/全員/g, '全校'], [/だれ/g, 'どの学校']
  ],
  // 3 つの段階の名前と、②で最初にすすめる作り方（lot：抽選会）。書かなければ、ふつうの名前で、作り方は横ならびに出す
  phases: {setup: '大会と出場校', draw: '抽選', result: '試合結果'}, main: 'lot',
  examples: {inTitle: '例：春季高校野球大会 本大会', inDate: '例：4月1日〜4月20日', inPlace: '例：市民球場 ほか'},
  dummy: 'ダミー#高校',   // まとめて入力の［ダミーを入れる］で使う名前。# が番号になる
  // 日程：試合ごとの項目。labels：画面での名前、examples：書き方の例。
  // ならびを変えるときは order: ['date', 'place', 'time']、表での行の組み方を変えるときは lines: [['date'], ['place', 'time']] のように書き足す
  sched: {labels: {place: '球場'}, examples: {date: '例：7/5(日)', time: '例：8:30', place: '例：市民'}},
  // 連盟の Excel：この 3 つの見出しがならぶシートから出場校を読み、place の列に番号を書く。label：画面での呼び名
  excel: {no: '抽選順', name: '学校名', place: 'トーナメント番地', label: '番地',
    tag: /^\d{1,2}[A-Z]$/, tagName: '予選の代表'},   // 表のシートで、番号のとなりに「1A」などと書いてある枠は、代表のために先に取っておく
  // 大会ごとの、抽選会の最初の値（はじめる前に画面で変えられる）
  // seeds：シードの数、enter：シードが出る回戦（0 そろえない・'auto' 自動・1〜3）、field：シードが出るときに残っている学校の数、
  // known：学校の数ごとの、分かっている置き方（seeds・enter・spots：シードの枠・first）。シードがこれより少ないときは、spots の後ろから順に、1 回戦のないふつうの枠にする
  // mirror：強い方を山の外側へ寄せる（第 1 シードが一番上の枠、第 2 シードが一番下の枠）、draw：シードどうしでくじを引くか、sep：シードのくじの番号を別に付けるか
  cups: [
    {key: 'summer', name: '夏の大会（東東京・西東京）', seeds: 8, enter: 'auto', field: 64, mirror: true, draw: true, sep: false},
    {key: 'spring', name: '春の本大会', seeds: 16, enter: 'auto', field: 64, mirror: true, draw: true, sep: false,
      known: {111: {seeds: 15, enter: 2, spots: [1, 111, 56, 55, 28, 84, 83, 27, 14, 98, 70, 42, 41, 69, 97, 13], first: [6]}}},   // 2026 年の表
    {key: 'autumn', name: '秋の本大会', seeds: 0, enter: 0, field: 64, mirror: true, draw: true, sep: false}
  ]
};
