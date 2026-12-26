// 文字列・コメントの中の記号には触れない。** や >= は分割せず、別の演算子と区別する。
const tokens = /"""(?:\\[\s\S]|(?!""")[^\\])*"""|'''(?:\\[\s\S]|(?!''')[^\\])*'''|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|#[^\r\n]*|\r?\n|(->|:=|!=|==?|(?:\*\*|\/\/|<<|>>|[+\-*/%@&|^<>])=?)/g;

// 見本との比較では空行・コメント・行末の空白を除く。py21 の試行の照合では従来どおり残す。
// 比較にだけ使い、実行するコードや下書き、出力には書き戻さない。
export function exampleLayout(code, { ignoreComments = false } = {}) {
  const operators = [];
  const commentPositions = new Set();
  let key = '', line = '', cursor = 0;
  for (const token of code.matchAll(tokens)) {
    const [text, operator] = token;
    let start = token.index, end = start + text.length;
    if (operator) {
      while (start > cursor && code[start - 1] === ' ') start--;
      // 行頭の演算子（複数行の式など）でも、字下げは比較対象に残す。
      if (!line && !code.slice(cursor, start).trim()) start = token.index;
      const spaced = code[token.index - 1] === ' ' && code[end] === ' ';
      operators.push({ symbol: operator, spaced, index: token.index });
      while (code[end] === ' ') end++;
      line += code.slice(cursor, start) + ' ' + operator + ' ';
    } else {
      line += code.slice(cursor, start);
      if (text === '\n' || text === '\r\n') {
        if (!ignoreComments) key += line + text;
        else if (line.trim()) key += line.trimEnd() + '\n';
        line = '';
      } else if (!ignoreComments || !text.startsWith('#')) line += text;
      else if (/[^#\s]/u.test(text)) {
        // コメント自体が練習対象の場合に使う。文字列内の # や記号だけの # は数えない。
        if (line.trim()) commentPositions.add('inline');
        else if (!key) commentPositions.add('before');
      }
    }
    cursor = end;
  }
  key += line + code.slice(cursor);
  return { key: ignoreComments ? key.trimEnd() : key, operators, commentPositions };
}

export function operatorSpacingTip(code, model) {
  if (!model) return '';
  const reference = exampleLayout(model).operators;
  const missing = exampleLayout(code).operators.find(({ symbol, spaced }, i) =>
    !spaced && reference[i]?.symbol === symbol && reference[i].spaced);
  if (!missing) return '';
  const line = code.slice(0, missing.index).split('\n').length;
  return '正解です。' + line + '行目の「' + missing.symbol + '」の前後に半角スペースを入れると、式が読みやすくなります。';
}
