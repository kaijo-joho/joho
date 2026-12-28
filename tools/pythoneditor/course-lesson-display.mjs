import { lessonTips, lessonTipOffsets, practiceTips } from './course-lesson-tips.mjs?v=py47-checks-1228';
import { lessonKeyboardControls } from './course-keyboard.mjs?v=lesson-tips2';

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

// ハイライトの色の境目をまたいでも、コードの文字や改行は変えずにボタンにする。
function markPhrase(code, tip, makeButton) {
  const targets = lessonTipOffsets(code.textContent, tip);
  if (!targets.length) return 0;
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const ranges = [];
  let offset = 0, range;
  for (let node = walker.nextNode(); node && ranges.length < targets.length; node = walker.nextNode()) {
    const end = offset + node.length;
    while (targets[ranges.length] < end) {
      const start = targets[ranges.length];
      if (!range) {
        range = document.createRange();
        range.setStart(node, start - offset);
      }
      if (start + tip.phrase.length > end) break;
      range.setEnd(node, start + tip.phrase.length - offset);
      ranges.push(range);
      range = null;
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

function tipButtons(explain) {
  let note;
  return tip => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lesson-code-tip';
    button.dataset.tip = 'パイソン先輩に ' + tip.phrase + ' の意味を聞く';
    button.setAttribute('aria-label', button.dataset.tip);
    button.addEventListener('click', () => {
      const keyboard = lessonKeyboardControls(tip.keys ?? []);
      note?.remove();
      if (explain?.(button, tip.text, keyboard)) return;
      // 小窓が開いている間も、対象の見本や段落の直後で説明を読める。
      note = document.createElement('p');
      note.className = 'lesson-code-note';
      note.setAttribute('role', 'status');
      (button.closest('.lesson-example') ?? button.closest('p, pre') ?? button).after(note);
      note.append('パイソン先輩　' + tip.text);
      if (keyboard) note.append(keyboard);
    });
    return button;
  };
}

export function addPracticeTips(intro, item, explain) {
  const tips = practiceTips[item.id];
  if (!tips || item.kind !== 'example') return;
  const row = document.createElement('p');
  row.className = 'practice-function-tips';
  const label = document.createElement('span');
  label.textContent = 'パイソン先輩に聞く';
  row.append(label);
  const makeButton = tipButtons(explain);
  for (const tip of tips) {
    const button = makeButton(tip);
    button.textContent = tip.phrase;
    row.append(button);
  }
  intro.append(row);
}

function addLessonTip(content, questionId, explain) {
  const tips = lessonTips[questionId];
  if (!tips) return;
  const code = content.querySelector('pre.python:not(.example,.error) > code');
  const makeButton = tipButtons(explain);
  let count = 0;
  for (const tip of [tips].flat()) {
    if (tip.prose) {
      const word = [...content.querySelectorAll('p strong')].find(node => node.textContent === tip.phrase);
      if (!word) continue;
      const button = makeButton(tip);
      button.textContent = tip.phrase;
      word.replaceChildren(button);
      count++;
    } else if (code) {
      count += markPhrase(code, tip, () => makeButton(tip));
    }
  }
  if (!count) return;
  if (questionId === 'demo-py23-step-9d126764') {
    for (const item of content.querySelectorAll('ol.notes > li:only-child')) {
      if (item.querySelector('tt')?.textContent === 'print("...", end=" ")') item.parentElement.remove();
    }
  }
}

export function prepareLessonDisplay(content, questionId, explain) {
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
  addLessonTip(content, questionId, explain);
}
