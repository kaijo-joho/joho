// 見本にだけ付ける補足。ステップと行、語句が一致したときだけ、その行の最初の1か所を使う。
// keys は別々に入力する記号。Shift・Option との組み合わせは記号の教材から取得する。
const endSpace = 'print() の end は、表示の最後に付ける文字を決めるよ。ふつうは改行（\\n）だよ。end=" " を指定すると、改行の代わりに半角スペースを1つ入れるので、次の値も同じ行に並ぶよ。';

function tip(line, phrase, text, keys = []) {
  return { lines: Array.isArray(line) ? line : [line], phrase, text, keys };
}

const roundDigits = 'round(値, 桁数) は、小数点以下を指定した桁数に丸めた値を返すよ。';

// 例題の編集欄にはボタンを埋め込まず、用意したコードに対応する補足を設問の近くに置く。
export const practiceTips = {
  'py52-1': [
    { phrase: 'math.exp()', text: 'math.exp(x) は、自然対数の底 e（約2.718）を x 乗する math モジュールの関数だよ。ここでは時刻5の量を式から直接求めて、繰り返し計算の結果と比べる基準にしているよ。' },
    { phrase: 'round()', text: 'round(5 / dt) は、5 ÷ dt に最も近い整数を返すよ。これを繰り返す回数に使うんだ。' + roundDigits + ' ここでは表示するときだけ小数第4位まで丸めるよ。途中の amount はそのままだよ。' },
    { phrase: 'abs()', text: 'abs() は絶対値を返すよ。基準値より大きくても小さくても、abs(amount - reference) で差の大きさを比べられるよ。' }
  ],
  'py53-1': [
    { phrase: 'round()', text: roundDigits + ' ここでは3つの推定値の最大値と最小値の差を、小数第4位まで丸めて表示するよ。リスト内の推定値は変わらないよ。' }
  ]
};

export const lessonTips = {
  'demo-py11-step-8ffcd4f8': tip(1, '#',
    '英数で Shift を押しながら数字の 3 を押すと # が打てるよ。この行では、そこから行末までがコメントだよ。', ['#']),
  'demo-py12-step-11db69c8': tip(1, '\\n',
    '英数にして、Option を押しながら delete のすぐ左の ¥ キーを押そう。両方を離して小文字の n を打つと、改行を表す \\n になるよ。Shift は使わないよ。', ['\\']),
  'demo-py12-step-caf7c7fb': tip(1, 'sep="\\t"',
    '\\n の n を t に替えるとタブだよ。sep に指定すると、二つの値の間が次のタブ位置まで空くよ。', ['\\']),
  'demo-py12-step-cefa0cde': tip(1, 'sep="\\n"',
    'sep は値と値の間、end は最後に付くよ。どちらに \\n を指定すると、途中で行が変わるかな。', ['\\']),
  'demo-py13-step-92b9d48f': tip(2, 'print("\\n")',
    '文字列の \\n で1回、print が最後にもう1回改行するよ。入力した行の下から数えてみよう。', ['\\']),

  'demo-py21-lottery': tip(2, 'random.randint(0, 9)',
    '1-3で使った randint は、両端の整数も候補に入るよ。どの値からどの値までを条件式と比べているかな。'),
  'demo-py22-loop-counter': tip(3, 'end=" "',
    '繰り返すたびに print は動くよ。1-2で試したように、末尾に改行の代わりに空白を出すので、数字が同じ行に並ぶよ。', ['"']),
  'demo-py22-loop-condition-2': tip(4, '%',
    '1-1で使った % は余り、// は整数の商を求めるよ。今表示する値と、次に使う値を分けて見よう。', ['%', '/']),
  'demo-py23-step-9d126764': tip(6, 'end=" "', endSpace, ['"']),
  'demo-py23-step-3c7ff495': tip([4, 9], 'end=" "', endSpace, ['"']),
  'demo-py24-step-6edc8bc5': tip(2, 'end=" "',
    'range が決めるのは順に取り出す数だよ。2-2の while 文と同じように、print の末尾を空白にすると横に並ぶよ。', ['"']),
  'demo-py24-step-28191021': tip(4, 'total = total + i',
    '1-2の変数の上書きを思い出そう。右辺を先に計算して、結果を左辺に入れ直すよ。前の合計はどこで使われているかな。', ['=', '+']),
  'demo-py24-step-d094f799': tip(4, 's = s + "*"',
    '1-2で学んだ文字列の結合を思い出そう。文字列どうしの + は、文字列をつなげるよ。繰り返すたびに、今の s の末尾に * が1つずつ増えていくね。', ['+', '*', '"']),
  'demo-py25-step-24b86247': [
    tip(4, 'print(" ", end="")',
      '積が1桁のときだけ、十の位に空白を1つ入れて桁をそろえるよ。end="" なので、空白のすぐあとに積が続くよ。', ['"']),
    tip(5, 'end=" "',
      '積を表示したあと、改行の代わりに空白を1つ入れるよ。この行は if の外側にあるから、2桁の積のあとにも空白が入るね。', ['"']),
    tip(6, 'print()',
      '引数がない print() は改行だけをするよ。内側の for 文の外にあるから、9個の積を並べ終えたところで1回だけ改行するんだ。', ['(', ')'])
  ],
  'demo-py25-step-6e29f483': {
    phrase: 'フラグを立てる', prose: true, keys: [],
    text: '物語で「この戦いが終わったら結婚するんだ」と聞くと、その後が心配にならない？　こんなときに「死亡フラグが立った」と言うことがあるね。物語では先の展開を予想する手がかりだけど、プログラムでは条件を満たしたことを値で記録しておくよ。'
  },

  'demo-py31-step-0435b9d8': tip(3, 'range(len(fruits))',
    'len で個数を調べて、range で0から順に添字を作るよ。2-4で学んだとおり、終了値は含まないよ。', ['(', ')']),
  'demo-py32-step-3f3f124a': tip(6, 'float(input("セ氏温度 = "))',
    '1-3の input と型変換を思い出そう。かっこの内側で受け取った文字列を、float で小数も扱える数値に変えてから換算するよ。', ['(', ')']),
  'demo-py33-step-2181de84': tip(9, 'end="\\t"',
    '同じ行の値は \\t でタブ区切りにするよ。次の行に移る print() はどのループの外にあるかな。', ['\\']),
  'demo-py33-step-7436b7d4': tip(9, 'end="\\t"',
    '今度は行から値を直接取り出しているね。列をそろえるために \\t でタブを入れるのは、添字を使う見本と同じだよ。', ['\\']),
  'demo-py34-step-950709b0': tip(2, 'for key in prices',
    '3-1ではリストから値を取り出したね。辞書をそのまま for で回すとキーが出てくるよ。値を読む行と見比べよう。'),

  'demo-py41-step-66e7909a': tip(5, 'x = -1',
    '最初は x = -1 としておくよ。見つかったら、x にその位置を表す0以上の整数が入るよ。先頭なら 0 だね。for 文が終わっても x が -1 のままなら、探していた値はリストになかったんだ。', ['-']),
  'demo-py42-step-bebfc663': tip(12, '(left + right) // 2',
    '中央の位置をリストの添字にするよ。両端の添字の和が奇数のとき、1-1で使った // で左右のどちらが選ばれるかな。', ['/']),
  'demo-py43-step-c996dee4': tip(6, 'range(n - 2, i - 1, -1)',
    '2-4の減っていくループだね。末尾の -1 は一つずつ戻る指定。真ん中の i - 1 は範囲に含まない終了値だよ。', ['-']),
  'demo-py44-step-cf89bd88': tip(10, 'arr[min_index]',
    '4-1の最小値探索を思い出そう。min_index が覚えているのは場所だよ。arr[min_index] と書くと、その場所の値を読めるよ。', ['[', ']']),
  'demo-py45-step-2a7fb17f': tip(9, 'j >= 0 and arr[j] > tmp',
    '2-1で使った and は、左側が偽なら右側を調べないよ。j が負になったとき、arr[-1] で末尾を読まずに済むね。', ['>', '=']),
  'demo-py46-step-b765cb89': tip(23, 'quick_sort(left) + middle + quick_sort(right)',
    'ここでは + でリストを順につないでいるよ。3-2の戻り値を思い出して、左右の呼び出しから何が返るか考えよう。', ['+']),
  'demo-py47-merge-code': tip(12, 'arr[i:mid]',
    'コロンの左右で取り出す範囲を指定しているよ。2-4の range と同じく、終わりの位置は含まないよ。', [':']),

  'demo-py51-step-65983157': tip(2, 'np.arange(0, 361, 15)',
    'ここでは整数の刻みが15だよ。2-4の range と同じように終了値の手前で止まるね。360を含めるのに、なぜ361を指定したのかな。'),
  'demo-py52-step-eaf6d0a1': tip(21, '\\t',
    '1-2で使った \\t は、年と金額の表示をそろえるためのタブだよ。利息の計算とは分けて追ってみよう。', ['\\']),
  'demo-py53-step-bbcc25b6': tip(57, 'round',
    roundDigits + ' ここでは天気ごとの日数の割合を百分率に直して、小数第1位まで丸めているよ。日数は変わらないよ。'),
  'demo-py53-step-a73aad20': tip(15, 'counts[roll - 1]',
    '出目は1から、3-1で学んだリストの添字は0からだよ。出目と記録する場所を一つずつ対応させてみよう。', ['[', ']'])
};

// 例文が改訂されて語句が移動したら、別の行や後続のコメントへ補足を付けない。
export function lessonTipOffsets(text, { lines, phrase }) {
  const offsets = [];
  let start = 0;
  for (const [index, line] of text.split('\n').entries()) {
    if (lines.includes(index + 1)) {
      const column = line.indexOf(phrase);
      if (column >= 0) offsets.push(start + column);
    }
    start += line.length + 1;
  }
  return offsets;
}
