// 目次とパイソン先輩で共用する。表示するのは教材の例だけで、生徒のコードは受け取らない。
const groups = [
  ['書き方と字下げ', [
    {
      name: 'SyntaxError', meaning: 'Pythonの書き方に合わない',
      check: '矢印の位置とその手前を見よう。前の行で括弧や引用符を閉じ忘れていることもあるよ。',
      keywords: '構文 文法 かっこ カッコ クォート ダブルクォート 全角文字 バッククォート invalid syntax incomplete input',
      examples: [
        {
          label: '行末のコロン', message: "expected ':'", code: 'if x > 0\n    print(x)',
          tip: 'if、elif、else、for、while、def など、字下げした処理が続く行の末尾には半角の : が必要です。'
        },
        {
          label: '引用符の閉じ忘れ', quote: true, message: 'unterminated string literal', code: 'print("海城”)',
          match: /unterminated .*string|invalid character ['‘][“”„‟＂‘’‚‛＇]/,
          tip: '文字列の両端を見比べます。半角の " で始めたら " で閉じます。曲がった ” や全角の ＂ は区切りに使えません。'
        },
        {
          label: '括弧の閉じ忘れ', message: "'(' was never closed", code: 'print(3 + 5',
          match: /was never closed|incomplete input|unexpected EOF|unmatched|does not match opening/,
          tip: '開いた括弧と閉じた括弧を一組ずつたどります。丸括弧・角括弧・波括弧の種類にも注意しましょう。'
        },
        {
          label: '全角スペース', message: 'invalid non-printable character U+3000', code: 'n　= 5',
          match: /U\+3000/,
          hint: ['行の中に全角スペースがあるようです。', '空白をいったん消して、英数に切り替えてから半角スペースで入力し直してみよう。'],
          tip: 'この例では n と = の間に全角スペースがあります。いったん空白を消し、半角スペースで入力し直しましょう。'
        },
        {
          label: '全角の記号', message: "invalid character '）' (U+FF09)", code: 'print(5）',
          match: /^invalid character [^\n]*\(U\+FF[0-9A-F]{2}\)/,
          tip: 'この例では最後の ） が全角です。英数に切り替えて、記号を半角で入力します。文字列の中やコメントには全角の記号も書けます。'
        },
        {
          label: '代入と比較', message: "invalid syntax. Maybe you meant '==' or ':=' instead of '='?", code: 'if x = 3:\n    print(x)',
          match: /meant ['"]==|instead of ['"]=['"]/,
          tip: '値を代入する記号は = です。二つの値が等しいかを調べたいときは == を使います。'
        },
        {
          label: '数字で始まる変数名', message: 'invalid decimal literal', code: '2nd = 10',
          tip: '変数名は数字から始められません。文字で始めた名前なら、途中や末尾に数字を使えます。数値のすぐ後ろに文字が続く場合も確認します。'
        },
        {
          label: 'print の括弧', message: "Missing parentheses in call to 'print'", code: 'print 5',
          tip: 'print は関数です。表示したい値を半角の丸括弧で囲みます。'
        }
      ]
    },
    {
      name: 'IndentationError', meaning: '字下げの位置が合わない',
      check: '同じまとまりの行は行頭をそろえよう。この講座では1段に半角スペースを4個使うよ。',
      keywords: 'インデント TabError タブ unindent',
      examples: [
        {
          label: '字下げがない', message: 'expected an indented block', code: 'if x > 0:\nprint(x)',
          tip: 'if、for、while、def などのすぐ内側の処理は1段深くします。エラーの行と、その前の行を見比べましょう。'
        },
        {
          label: '余分な字下げ', message: 'unexpected indent', code: 'x = 5\n    print(x)',
          tip: 'この例で2行目は1行目と同じ深さです。行頭の空白を確認しましょう。タブとスペースの混在で TabError が出ることもあります。'
        }
      ]
    }
  ]],
  ['名前と値・計算', [
    {
      name: 'NameError', meaning: '使おうとした名前が見つからない',
      check: 'エラーの行で使った名前を、それより前に値を入れた行までさかのぼってみよう。',
      keywords: '変数名 スペル つづり 未定義 定義していない UnboundLocalError',
      examples: [{
        label: '大文字と小文字', message: "name 'age' is not defined", code: 'Age = 15\nprint(age)',
        tip: '2行目で止まりますが、1行目で付けた名前にも注目です。Age と age は別の名前です。つづりのほか、代入や import の行が先に実行されたかも確認します。'
      }]
    },
    {
      name: 'TypeError', meaning: '値の種類と操作が合わない',
      check: '使った値の型や、関数に渡した引数の数を調べてみよう。',
      keywords: '整数 文字列 足し算 str 引数 unsupported operand',
      examples: [
        {
          lessonId: 'demo-py12-step-2db9c2a6', label: '文字列と数値', message: 'can only concatenate str (not "int") to str', code: 'year = 1891\nprint("創立" + year + "年")',
          tip: '文字列をつなぐ + の両側には文字列が必要です。この例で年を文字列として扱うには str(year) を使います。'
        },
        {
          lessonId: 'demo-py12-step-b5ffb3a2', label: '関数名への代入', message: "'int' object is not callable", code: 'print = 5\nprint(5)',
          match: /object is not callable/,
          hint: ['関数のように呼び出したものが、呼び出せない値になっています。', '丸括弧の直前の名前を見てみよう。それより前に同じ名前を変数として使っていませんか？'],
          tip: 'この例の print は1行目で整数に変わっています。関数と変数の名前が重なっていないかを確認し、代入を見直してから再実行しましょう。'
        }
      ]
    },
    {
      name: 'ValueError', meaning: '値の中身や形式が合わない',
      check: '処理に渡した値を、受け取れる形式と比べよう。',
      keywords: '入力 型変換 整数 小数 float input 空文字',
      examples: [{
        label: '整数に変換できない文字列', message: "invalid literal for int() with base 10: '3.5'", code: 'n = int("3.5")',
        tip: 'int() は "3" を整数に変換できますが、小数点を含む "3.5" はそのまま変換できません。入力に単位が付いていないか、空欄になっていないかも確認します。'
      }]
    },
    {
      name: 'ZeroDivisionError', meaning: '0で割ろうとした',
      check: '割り算の右側の値を確認しよう。計算の途中で0になる場合もあるよ。',
      keywords: 'ゼロ除算 0除算 割り算 余り modulo // %',
      examples: [{
        label: '割る数が0', message: 'division by zero', code: 'n = 3\nprint(12 / (n - 3))',
        tip: 'この例では n は3ですが、割る数は n - 3 です。/ だけでなく // や % でも右側が0にならないか調べます。'
      }]
    }
  ]],
  ['リスト・辞書・属性', [
    {
      name: 'IndexError', meaning: '指定した位置が範囲を外れている',
      check: '要素の個数と添字を比べよう。先頭の添字は0だよ。',
      keywords: 'インデックス リスト 文字列 タプル 範囲外 len',
      examples: [{
        label: '末尾より一つ先の添字', message: 'list index out of range', code: 'a = [10, 20, 30]\nprint(a[3])',
        tip: '3個の要素の添字は先頭から 0、1、2 です。末尾から数えるなら -1 が最後の要素です。'
      }]
    },
    {
      name: 'KeyError', meaning: '辞書に指定したキーがない',
      check: 'キーのつづりだけでなく、文字列と整数の違いにも注目しよう。',
      keywords: '辞書 キー 見つからない dict',
      examples: [{
        label: '似ているキー', message: "'1'", code: 'scores = {1: 80}\nprint(scores["1"])',
        tip: '整数の 1 と文字列の "1" は別のキーです。scores.keys() が返すビューで、登録されているキーを確認できます。'
      }]
    },
    {
      name: 'AttributeError', meaning: 'ドットの後の名前が見つからない',
      check: 'ドットの左にあるものと、右の属性名やメソッド名を見比べよう。',
      keywords: 'モジュール 関数 属性 メソッド つづり スペル',
      examples: [{
        label: '関数名の打ち間違い', message: "module 'random' has no attribute 'randit'", code: 'import random\nprint(random.randit(1, 6))',
        tip: 'この例ではモジュール random の読み込みはできています。ドットの後の randit と、関数名 randint を一文字ずつ見比べましょう。'
      }]
    }
  ]],
  ['読み込み', [
    {
      name: 'ModuleNotFoundError', meaning: 'モジュールが見つからない',
      check: 'import の後の名前と、この講座で使えるライブラリを確かめよう。',
      keywords: 'モジュール ライブラリ 読み込み import',
      examples: [{
        label: 'モジュール名の打ち間違い', message: "No module named 'randam'", code: 'import randam',
        tip: 'この例では randam と random の違いに注目です。名前が正しくても、ブラウザの実行環境にそのライブラリがない場合があります。'
      }]
    },
    {
      name: 'FileNotFoundError', meaning: 'ファイルやフォルダが見つからない',
      check: 'ファイル名、拡張子、読み込む場所を順に確かめよう。',
      keywords: 'フォルダ ディレクトリ パス ファイル 読み込み open',
      examples: [{
        label: '読み込む場所', message: "[Errno 44] No such file or directory: 'memo.txt'", code: 'open("memo.txt")',
        match: /No such file or directory/,
        tip: '実行環境の中に memo.txt がない例です。Macに保存したファイルが、そのままブラウザ内のPythonから読めるとは限りません。Errno の番号は実行環境によって変わります。'
      }]
    }
  ]]
];

export const courseErrors = groups.flatMap(([, entries]) => entries);
const related = new Map([['TabError', 'IndentationError'], ['UnboundLocalError', 'NameError']]);

export function guideForError(name, message = '', quoteDelimiters = []) {
  const entry = courseErrors.find(item => item.name === (related.get(name) || name));
  if (!entry) return null;
  const preferred = entry.examples.find(item => (item.quote && quoteDelimiters.length) ||
    item.match?.test(message) || message.startsWith(item.message));
  return { entry, preferred };
}

// 従来の具体的な行ヒントを保ち、共通の案内しかなかった場合に確認箇所を補う。
export function guideHint(guide, fallback) {
  const hint = guide?.preferred?.hint;
  if (hint) return { summary: hint[0], steps: [hint[1]] };
  if (guide && ['AttributeError', 'FileNotFoundError'].includes(guide.entry.name)) {
    return { summary: guide.entry.meaning + '。', steps: [guide.entry.check] };
  }
  return fallback;
}

// 記号単体の検索では全角・半角を区別し、エラー名は大文字と小文字を区別しない。
function normalized(text) {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findCourseErrors(query) {
  const phrase = normalized(query);
  const named = phrase.match(/\b[a-z]+error\b/g)?.at(-1);
  const relatedName = named && [...related].find(([name]) => name.toLowerCase() === named)?.[1];
  const exact = courseErrors.find(entry => entry.name.toLowerCase() === named || entry.name === relatedName);
  if (exact) return [exact];
  const terms = phrase.split(' ');
  return courseErrors.filter(entry => {
    const words = normalized([entry.name, entry.meaning, entry.check, entry.keywords,
      ...entry.examples.flatMap(example => [example.label, example.code, example.message, example.tip])].join(' '));
    return terms.every(term => words.includes(term));
  });
}

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

// 教材の表示用コピーだけを加工し、見本や実行ログ、採点に使う文字列は変えない。
export function linkLessonErrors(content, questionId, open) {
  function control(selected, name = selected?.entry.name) {
    const link = node('button', 'lesson-error-link', name || 'エラー早見表');
    link.type = 'button';
    link.dataset.tip = name ? name + ' をエラー早見表で見る' : 'エラー早見表を開く';
    link.setAttribute('aria-label', link.dataset.tip);
    link.setAttribute('aria-controls', 'senpai-error-guide');
    link.addEventListener('click', () => open(selected, link));
    return link;
  }

  const examples = new Map();
  for (const group of content.querySelectorAll('.lesson-example[data-tone="error"]')) {
    const output = group.querySelector('.lesson-example-output pre.result > code');
    const text = output?.textContent;
    const match = text?.match(/([A-Za-z]+Error):[ \t]*(.*)\s*$/);
    if (!match) continue;
    const selected = guideForError(match[1], match[2]);
    if (!selected) continue;
    examples.set(match[1], selected);
    const link = control(selected, match[1]);
    output.replaceChildren(text.slice(0, match.index), link, text.slice(match.index + match[1].length));
    group.classList.add('lesson-error-example');
    group.addEventListener('click', event => {
      if (event.target.closest('button, a, input, summary') || event.defaultPrevented) return;
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.containsNode(group, true)) return;
      open(selected, event.target.closest('pre') || link);
    });
  }

  // 旧教材の参照と、本文でエラー名だけを示す箇所も同じ小窓で開く。
  for (const word of content.querySelectorAll('h4, p a[href], p code, p tt, p span')) {
    const reference = word.matches('a') && new URL(word.href).pathname === '/py91.html';
    if (word.closest('pre, button') || (!reference && word.closest('a'))) continue;
    const name = word.textContent.trim();
    if (reference && name === 'エラー処理') {
      word.replaceWith(control(null));
      continue;
    }
    const selected = examples.get(name) || guideForError(name);
    if (!selected) continue;
    selected.preferred ??= selected.entry.examples.find(example => example.lessonId === questionId);
    const link = control(selected, name);
    if (reference) {
      link.replaceChildren(...word.childNodes);
      word.replaceWith(link);
    } else word.replaceChildren(link);
  }
}

function renderExample(example, name) {
  const part = node('div', 'error-guide-example');
  const code = node('pre', 'error-guide-code', example.code);
  const message = node('pre', 'error-guide-message', name + ': ' + example.message);
  code.setAttribute('aria-label', 'エラーになるコードの例');
  message.setAttribute('aria-label', 'エラー表示の抜粋');
  part.append(code, message, node('p', '', example.tip));
  return part;
}

function renderEntry(entry, preferred) {
  const details = node('details', 'error-guide-entry');
  const summary = node('summary');
  summary.append(node('code', '', entry.name), node('span', '', entry.meaning));
  const body = node('div', 'error-guide-body');
  body.append(node('p', 'error-guide-check', entry.check));
  const examples = preferred ? [preferred, ...entry.examples.filter(eg => eg !== preferred)] : entry.examples;
  body.append(node('strong', '', examples[0].label), renderExample(examples[0], entry.name));
  for (const eg of examples.slice(1)) {
    const more = node('details', 'error-guide-more');
    more.append(node('summary', '', eg.label), renderExample(eg, entry.name));
    body.append(more);
  }
  details.append(summary, body);
  return details;
}

function readingGuide() {
  const read = node('details', 'error-guide-reading');
  read.append(node('summary', '', 'エラーの読み方'),
    node('pre', 'error-guide-code', '  File "<コード>", line 2\n    print(age)\nNameError: name \'age\' is not defined'));
  const list = node('ol');
  for (const text of [
    '最後の行の先頭がエラー名です。ここでは NameError です。',
    'その右が理由です。ここでは age という名前が見つかりません。',
    'line 2 は2行目で止まったという意味です。直す場所はもっと前の行かもしれません。'
  ]) list.append(node('li', '', text));
  read.append(list, node('p', '', '例文練習では「エラーを探す」を押し、強調された行か ⚠ を選ぶと、パイソン先輩に聞けます。'));
  return read;
}

export function renderErrorGuide(root, selected = null) {
  root.classList.add('course-error-guide');
  const search = node('input', 'error-guide-search');
  search.type = 'search';
  search.placeholder = '例　NameError、コロン、添字';
  search.setAttribute('aria-label', 'エラー名・英文・日本語で検索');
  search.autocomplete = 'off';
  search.spellcheck = false;
  const status = node('p', 'error-guide-status');
  status.setAttribute('role', 'status');
  const list = node('div', 'error-guide-list');
  const read = readingGuide();

  function filter() {
    const matches = findCourseErrors(search.value);
    const phrase = normalized(search.value);
    status.textContent = !matches.length ? '見つかりません。エラー名か短い言葉で探してみましょう。'
      : phrase ? matches.length + '種類が見つかりました。' : '';
    list.replaceChildren();
    for (const [label, entries] of groups) {
      const rows = entries.filter(entry => matches.includes(entry));
      if (!rows.length) continue;
      list.append(node('h3', 'error-guide-group', label));
      for (const entry of rows) {
        const match = phrase && entry.examples.find(eg =>
          phrase.includes(normalized(eg.message)) || eg.match?.test(search.value) ||
          [eg.label, eg.message, eg.tip, eg.code].some(text => normalized(text).includes(phrase)));
        const row = renderEntry(entry, match);
        row.open = matches.length === 1;
        list.append(row);
      }
    }
  }

  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || !search.value) return;
    event.stopPropagation();
    event.preventDefault();
    search.value = '';
    filter();
  });
  function showList() {
    root.replaceChildren(node('p', 'error-guide-intro', 'エラー名や気になる言葉で探せます。'),
      search, status, read, list);
    filter();
  }
  if (!selected) {
    showList();
    return search;
  }

  const all = node('button', 'error-guide-all', 'エラーの一覧を見る');
  all.type = 'button';
  all.addEventListener('click', () => {
    showList();
    search.focus({ preventScroll: true });
    root.closest('.tool-help__content')?.scrollTo(0, 0);
  });
  const row = renderEntry(selected.entry, selected.preferred);
  row.open = true;
  root.replaceChildren(all, row);
  return row.querySelector('summary');
}
