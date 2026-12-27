// 教材を表示する時だけ加工する。実行結果・コード判定・演習・テストには適用しない。
export function outputExcerpt(text) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  if (lines.length <= 8) return null;
  return { first: lines.slice(0, 2).join('\n'), last: lines.at(-1), omitted: lines.length - 3 };
}

function foldExampleOutput(full, index) {
  const excerpt = outputExcerpt(full.textContent);
  if (!excerpt) return;
  // 元の pre は展開時にそのまま使い、空白・タブ・最終改行も保持する。
  const first = document.createElement('pre');
  const last = document.createElement('pre');
  first.className = last.className = 'lesson-output-excerpt';
  first.tabIndex = last.tabIndex = 0;
  first.textContent = excerpt.first;
  last.textContent = excerpt.last;
  first.setAttribute('aria-label', '出力例の先頭2行');
  last.setAttribute('aria-label', '出力例の最終行');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'lesson-output-toggle';
  full.id ||= 'lesson-output-full-' + index;
  toggle.setAttribute('aria-controls', full.id);
  function setExpanded(open) {
    full.hidden = !open;
    first.hidden = last.hidden = open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '出力を折りたたむ' : '途中の' + excerpt.omitted + '行を表示';
  }
  toggle.addEventListener('click', () => setExpanded(full.hidden));
  setExpanded(false);
  full.before(first, toggle, last);
}

// 一つの語句が複数の色付きトークンにまたがる場合も、文字を加えずに囲む。
function markPhrase(code, phrase, makeButton) {
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const ranges = [];
  const text = code.textContent;
  let offset = 0, start = text.indexOf(phrase), range;
  for (let node = walker.nextNode(); node && start >= 0; node = walker.nextNode()) {
    const end = offset + node.length;
    while (start >= 0 && start < end) {
      if (!range) {
        range = document.createRange();
        range.setStart(node, start - offset);
      }
      if (start + phrase.length > end) break;
      range.setEnd(node, start + phrase.length - offset);
      ranges.push(range);
      range = null;
      start = text.indexOf(phrase, start + phrase.length);
    }
    offset = end;
  }
  for (const part of ranges.reverse()) {
    const button = makeButton();
    button.append(part.extractContents());
    part.insertNode(button);
  }
  return ranges.length;
}

const endSpace = {
  phrase: 'end=" "',
  label: 'パイソン先輩に end=" " の意味を聞く',
  text: 'print() の end は、表示の最後に付ける文字を決めるよ。ふつうは改行（\\n）だよ。end=" " を指定すると、改行の代わりに半角スペースを1つ入れるので、次の値も同じ行に並ぶよ。'
};

function explainEnd(content, explain) {
  const { phrase, label, text } = endSpace;
  let marked = 0;
  for (const code of content.querySelectorAll('pre.python:not(.example,.error) > code')) {
    const block = code.closest('.lesson-example') ?? code.parentElement;
    const note = document.createElement('p');
    note.hidden = true;
    note.className = 'lesson-code-note';
    note.setAttribute('role', 'status');
    const count = markPhrase(code, phrase, () => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lesson-code-tip';
      button.dataset.tip = label;
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => {
        // 相談中の場合は小窓や入力中の文をそのままにして、見本の下で読めるようにする。
        note.hidden = !!explain(button, text);
        if (!note.hidden) note.textContent = 'パイソン先輩　' + text;
      });
      return button;
    });
    if (count) block.after(note);
    marked += count;
  }
  if (marked) {
    for (const item of content.querySelectorAll('ol.notes > li:only-child')) {
      if (item.querySelector('tt')?.textContent === 'print("...", end=" ")') item.parentElement.remove();
    }
  }
}

export function prepareLessonDisplay(content, unit, explain) {
  for (const label of content.querySelectorAll('.lesson-example-output > .lesson-output-label')) label.remove();
  content.querySelectorAll('.lesson-example-output > pre.result').forEach(foldExampleOutput);
  for (const block of content.querySelectorAll('pre.python.example:not(.error)')) {
    // 入出力が対になっている参考例やエラー例は元の見せ方を保つ。
    if (block.closest('.lesson-example')) continue;
    block.classList.add('lesson-syntax');
    block.setAttribute('aria-label', '書き方');
    if (content.querySelector('pre.python:not(.example,.error)') &&
        !/^(書式|書き方)/.test(block.previousElementSibling?.textContent.trim())) {
      const label = document.createElement('span');
      label.className = 'lesson-syntax-label';
      label.textContent = '書き方';
      block.before(label);
    }
  }
  if (unit === 'py23') explainEnd(content, explain);
}
