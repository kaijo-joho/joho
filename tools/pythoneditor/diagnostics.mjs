// Format with Python's own traceback module; filter only the editor execution bridge.
export const PYTHON_DIAGNOSTICS = String.raw`
import traceback as _editor_traceback, json as _editor_json, linecache as _editor_linecache
import ast as _editor_ast, io as _editor_io, tokenize as _editor_tokenize

def _editor_cache_source(filename, source):
    _editor_linecache.cache[filename] = (len(source), None, source.splitlines(True), filename)

_editor_quote_ascii = {mark: '"' for mark in '“”„‟＂'} | {mark: "'" for mark in '‘’‚‛＇'}

def _editor_quote_delimiters(error):
    if not isinstance(error, SyntaxError) or error.filename not in ('<コード>', '<準備コード>'):
        return []
    lines = _editor_linecache.getlines(error.filename)
    row = (error.lineno or 0) - 1
    pivot = (error.offset or 0) - 1
    line = (error.text or '').rstrip('\r\n')
    if not (0 <= row < len(lines) and 0 <= pivot < len(line)) or lines[row].rstrip('\r\n') != line:
        return []

    quote = _editor_quote_ascii.get(line[pivot])
    if quote and error.msg.startswith('invalid character'):
        pairs = [(pivot, index) for index in range(pivot + 1, len(line))
                 if _editor_quote_ascii.get(line[index], line[index]) == quote]
    elif error.msg.startswith(('unterminated string literal', 'unterminated f-string literal', 'unterminated t-string literal')):
        while pivot < len(line) and line[pivot] in 'rRfFbBuUtT':
            pivot += 1
        if pivot >= len(line) or line[pivot] not in ('"', "'"):
            return []
        quote = line[pivot]
        pairs = [(min(pivot, index), max(pivot, index)) for index, char in enumerate(line)
                 if _editor_quote_ascii.get(char) == quote]
    else:
        return []

    # エラー位置に近い組から確認する。多数の候補を試し続けない。
    if len(pairs) > 32:
        return []
    for left, right in sorted(pairs, key=lambda pair: pair[1] - pair[0]):
        repaired = line[:left] + quote + line[left + 1:right] + quote + line[right + 1:]
        if not _editor_is_quote_pair(repaired, left, right):
            continue
        if not _editor_parses_repaired_line(repaired, lines, row, right):
            continue
        return [{'column': index + 1, 'character': line[index], 'replacement': quote}
                for index in (left, right) if line[index] != quote]
    return []

def _editor_is_quote_pair(line, left, right):
    # 内容やコメント内の引用符を、候補の文字列の両端として数えない。
    templates = []
    try:
        for token in _editor_tokenize.generate_tokens(_editor_io.StringIO(line).readline):
            kind = _editor_tokenize.tok_name[token.type]
            first = token.start[1] + len(token.string) - len(token.string.lstrip('rRfFbBuUtT'))
            if kind == 'STRING' and first == left and token.end[1] == right + 1:
                return True
            if kind in ('FSTRING_START', 'TSTRING_START'):
                templates.append(first)
            elif kind in ('FSTRING_END', 'TSTRING_END') and templates:
                if templates.pop() == left and token.end[1] == right + 1:
                    return True
    except (SyntaxError, _editor_tokenize.TokenError):
        pass
    return False

def _editor_parses_repaired_line(line, lines, row, right):
    standalone = line.lstrip(' \t')
    try:
        _editor_ast.parse(standalone)
        return True
    except SyntaxError as remaining:
        next_column = len(line) - len(standalone) + (remaining.offset or 0) - 1
        # 同じ行に次の文字列が続くときは、先に見つけた組を案内する。
        if right < next_column < len(line) and line[right + 1:next_column].strip() in ('', ',', '+', ':', ';'):
            if remaining.msg.startswith('invalid character') and line[next_column] in _editor_quote_ascii:
                return True
    try:
        _editor_ast.parse(''.join(lines[:row] + [line + '\n'] + lines[row + 1:]))
        return True
    except SyntaxError:
        return False

def _editor_exception_json(error):
    if error is None: return 'null'
    rendered = _editor_traceback.TracebackException.from_exception(error, capture_locals=False)
    seen = set()
    def clean(item):
        if item is None or id(item) in seen: return
        seen.add(id(item))
        item.stack = _editor_traceback.StackSummary.from_list([
            frame for frame in item.stack
            if frame.filename not in ('<エディタ実行>', '<エディタ内部>')
            and not frame.filename.endswith('/_pyodide/_base.py')
        ])
        clean(item.__cause__)
        clean(item.__context__)
        for child in getattr(item, 'exceptions', None) or []: clean(child)
    clean(rendered)
    locations = []
    def locate(exception):
        filename, line = None, None
        if isinstance(exception, SyntaxError):
            filename, line = exception.filename, exception.lineno
        if filename not in ('<コード>', '<準備コード>'):
            for frame in _editor_traceback.extract_tb(exception.__traceback__):
                if frame.filename in ('<コード>', '<準備コード>'):
                    filename, line = frame.filename, frame.lineno
        if filename in ('<コード>', '<準備コード>') and line and len(locations) < 20:
            location = {'source': 'code' if filename == '<コード>' else 'setup',
                        'line': line, 'name': type(exception).__name__, 'message': str(exception)}
            quotes = _editor_quote_delimiters(exception)
            if quotes:
                location['quoteDelimiters'] = quotes
            locations.append(location)
        for child in getattr(exception, 'exceptions', ()):
            locate(child)
    locate(error)
    return _editor_json.dumps({'error': ''.join(rendered.format()),
        'diagnostics': {'name': type(error).__name__, 'message': str(error), 'locations': locations}}, ensure_ascii=False)
`;

const errorCategories = {
  IndentationError: 'indentation', TabError: 'indentation', NameError: 'undefined-name',
  UnboundLocalError: 'undefined-name', TypeError: 'type', ValueError: 'value',
  IndexError: 'index', KeyError: 'key', ZeroDivisionError: 'division-zero',
  ModuleNotFoundError: 'import', ImportError: 'import', EOFError: 'input-ended'
};
export function classifyPythonError(diagnostics) {
  const { name, message = '', locations = [] } = diagnostics;
  const errorType = /^[A-Za-z_][A-Za-z0-9_]{0,79}$/.test(name) ? name : 'PythonError';
  let category = Object.hasOwn(errorCategories, errorType) ? errorCategories[errorType] : 'other';
  if (name === 'SyntaxError') {
    if (locations.some(location => location.quoteDelimiters?.length) ||
        /^unterminated (?:triple-quoted |f-|t-)?string literal\b/.test(message)) category = 'quote';
    else category = message.startsWith("expected ':'") ? 'colon' : 'syntax';
  }
  if (name === 'ValueError' && /invalid literal for int\(\)/.test(message)) category = 'int-value';
  return { errorType, category };
}

// Hints stay local and are shown only after the learner opens a line's warning.
export function errorHints({name, message = '', quoteDelimiters = []}) {
  if (name === 'SyntaxError') {
    if (quoteDelimiters.length || /^unterminated (?:triple-quoted |f-|t-)?string literal\b/.test(message)) {
      return {
        summary: '文字列を囲む引用符を確認しましょう。',
        steps: [
          quoteDelimiters.length
            ? `区切りの引用符 ${quoteDelimiters.map(({column, character}) => `${column}文字目の ${character}`).join('、')} を、半角の ${quoteDelimiters[0].replacement} と見比べましょう。`
            : '文字列の始めと終わりで、引用符の種類と個数がそろっているか確認しましょう。',
          '引用符を見直したら、もう一度実行しましょう。'
        ],
        example: quoteDelimiters.length ? '半角の引用符    "  \'\n全角・曲がった引用符  ＂ ＇  “ ”  ‘ ’' : ''
      };
    }
    if (message.startsWith("expected ':'")) return {
      summary: '行末のコロンを確認しましょう。',
      steps: ['if や else など、字下げした処理が続く行の末尾を見本と見比べ、半角のコロン（:）を確認しましょう。'],
      example: ''
    };
  }
  if (name === 'ValueError' && /invalid literal for int\(\)/.test(message)) return {
    summary: 'int()に渡した文字列を、整数として読み取れませんでした。',
    steps: ['input()は文字列（str）を返します。文字列であること自体は正常です。',
      '下のように入力と変換を分け、一度実行して値の中身と型を確認します。repr()では引用符や空白も見えます。',
      '型がstrでも、整数として読める中身とは限りません。エラー末尾の値や出力を、入力するつもりだった値と比べてみましょう。'],
    example: 'value = input("整数: ")\nprint(repr(value), type(value))\nn = int(value)'
  };
  const hints = {
    ValueError: ['値の内容が、この処理の受け付ける範囲や形式に合っていません。', 'この行で使う値をprint()で表示し、エラー末尾の説明や問題の条件と比べてみましょう。'],
    TypeError: ['演算や関数に渡した値の型を確認してみましょう。', 'エラー末尾にある型や引数の説明を読み、処理の直前に値とtype()を表示します。下のvalueは、調べたい変数名に置き換えてください。'],
    NameError: ['名前が使われる前に定義されているか確認しましょう。', '大文字・小文字、綴り、代入の順序、importの有無を見比べてください。'],
    UnboundLocalError: ['関数内の変数に、使う前に値が入るか確認しましょう。', '条件分岐によって代入を通らない場合や、関数の外の同名変数と混同している場合があります。'],
    SyntaxError: ['この行付近の書き方を確認しましょう。', 'エラーの矢印と末尾の説明を読み、括弧・引用符・コロンを確認します。前の行の閉じ忘れが原因の場合もあります。'],
    IndentationError: ['字下げとブロックの対応を確認しましょう。', 'if、for、defなどの行末のコロンと、その内側の字下げを見比べます。半角スペース4個ずつにそろえると確認しやすくなります。'],
    TabError: ['タブとスペースが混ざっていないか確認しましょう。', '同じブロックの字下げを、半角スペース4個ずつにそろえてみてください。'],
    IndexError: ['添字がリストなどの範囲内か確認しましょう。', '使った添字とlen()で調べた要素数を比べます。先頭の添字は0です。'],
    KeyError: ['指定したキーが辞書にあるか確認しましょう。', 'キーの値・型・綴りを、辞書に登録したものと見比べてください。'],
    ZeroDivisionError: ['割る数が0になる場合を調べましょう。', 'この行の直前で割る数をprint()し、どの入力や計算で0になるか確認します。'],
    ModuleNotFoundError: ['importしたライブラリの名前を確認しましょう。', '綴りを確認し、授業で指定されたライブラリか調べてください。ブラウザの実行環境で使えないものもあります。'],
    EOFError: ['input()が、入力の終了（EOF）を受け取りました。', 'もう一度実行して入力してください。確認用の入力値を使う場合は、input()の回数分を1回につき1行で指定します。']
  };
  const [summary, step] = hints[name] || ['エラー末尾の種類と説明を読み、この行で何が起きたか調べましょう。', '必要な値を処理の直前でprint()し、予想と実際の値を比べてみてください。'];
  return {summary, steps: [step], example: name === 'TypeError' ? 'print(repr(value), type(value))' : ''};
}

const followUpTopics = {
  colon: [
    {
      question: 'コロンはどこに付ける？',
      reply: 'if や elif では条件式の直後、else では else の直後に半角のコロン（:）を付けます。行末にコメントがあるときは、コメントの手前です。',
      example: 'if 3 > 0:\n    print("正の数")'
    },
    {
      question: 'コロンは何のため？',
      reply: 'この後にひとまとまりの処理が続くことを示す記号です。次の行から字下げすることで、どの処理がそのまとまりに入るかを Python に伝えます。'
    }
  ],
  quote: [
    {
      question: 'どの引用符を確認すればいい？',
      reply: '文字列の中身を囲む、いちばん外側の2つを見比べましょう。始めが半角のダブルクォートなら終わりも同じ記号にそろえます。シングルクォートでも同じです。'
    },
    {
      question: '引用符が合わないとどうなる？',
      reply: 'Python は最初の引用符から文字列を読み始めます。対応する閉じの引用符を見つけられないと、文字列がどこで終わるか分からず、実行前に止まります。'
    }
  ],
  indentation: [
    {
      question: 'どの行の字下げを見ればいい？',
      reply: 'エラーが示す行と、その直前の行を見比べましょう。コロンの次にひとまとまりの処理が始まるときは1段深くします。同じまとまりの行頭はそろえます。'
    },
    {
      question: '字下げは何文字分？',
      reply: 'この講座では半角スペース4個で1段です。そろって見えてもエラーになるときは、行頭のタブや全角スペースを半角スペースに直して確かめましょう。'
    }
  ]
};

export function errorFollowUps({ location, diagnostics, environmentError }) {
  if (environmentError) return [
    {
      question: '実行する前に何を確認すればいい？',
      reply: '通信につながっているか確かめて、▶を押して実行環境の準備をやり直しましょう。続けて同じ表示が出るときは、出力欄の末尾に出る案内を確認してください。'
    }
  ];
  const info = location ? { ...location, locations: [location] } : diagnostics ?? {};
  const { category } = classifyPythonError(info);
  const readLocation = {
    question: 'エラーの表示はどう読めばいい？',
    reply: 'まず最後の行でエラー名とその右の説明を読みます。行番号や矢印は Python が止まった場所の手がかりです。括弧の閉じ忘れなどは、その前の行も確認しましょう。'
  };
  const checkAgain = {
    question: '直ったかどうやって確かめる？',
    reply: '同じ入力値で▶を押してもう一度実行しましょう。最後まで動いたら見本と出力を比べます。新しいエラーが出たら「エラーを探す」で次の場所を確認できます。'
  };
  const topics = followUpTopics[category] ?? [readLocation];
  if (location?.source === 'setup') return [...topics, {
    question: '準備コードはどう確認する？',
    reply: '相談文の「実行時のコードとエラー」を開くと、エラー発生時の準備コードを読めます。もう一度実行して同じエラーが出るときは、教材の準備手順を確認してください。'
  }];
  return [...topics, checkAgain];
}
