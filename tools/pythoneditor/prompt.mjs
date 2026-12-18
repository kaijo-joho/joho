import { normalizePromptMarkdown } from './question-structure.mjs?v=20261016-prompt-structure1';
import { highlightPythonExample } from './python-syntax.mjs?v=20261218-lesson-code1';

export function joinExampleOutput(code, output) {
  const group = document.createElement('div');
  const result = document.createElement('div');
  const label = document.createElement('p');
  const error = code?.classList.contains('error');
  group.className = 'lesson-example';
  if (error) group.dataset.tone = 'error';
  result.className = 'lesson-example-output';
  label.className = 'lesson-output-label';
  label.textContent = error ? 'エラーの表示例' : '出力例';
  output.tabIndex = 0;
  output.setAttribute('aria-label', label.textContent);
  (code || output).before(group);
  if (code) {
    code.tabIndex = 0;
    group.append(code);
  }
  result.append(label, output);
  group.append(result);
}

export function renderPrompt(container, source, { showExampleOutput = false } = {}) {
  // Markdown/HTMLの本文はデータとして扱い、スクリプト・属性・外部画像を通さない。
  if (!globalThis.marked || !globalThis.DOMPurify) { container.textContent = source; return; }
  const normalized = normalizePromptMarkdown(source);
  const fragment = DOMPurify.sanitize(marked.parse(normalized), {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['p','br','strong','em','b','i','s','code','pre','h1','h2','h3','h4','h5','h6','blockquote','ul','ol','li','table','thead','tbody','tr','th','td','details','summary','span','div','a','hr','font','sub','sup'],
    ALLOWED_ATTR: ['href','colspan','rowspan','open','class'],
    ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false
  });
  for (const a of fragment.querySelectorAll('a')) {
    const href = a.getAttribute('href');
    if (!href || !/^https:\/\//.test(href)) a.removeAttribute('href');
    else { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  }
  const example = showExampleOutput ? fragment.querySelector('pre > code.language-python')?.parentElement : undefined;
  for (const node of fragment.querySelectorAll('[class]')) {
    const python = node.matches('pre > code.language-python');
    node.removeAttribute('class');
    if (python) highlightPythonExample(node);
  }
  const heading = example?.nextElementSibling;
  const output = heading?.nextElementSibling;
  if (heading?.matches('h4') && heading.textContent === '出力例' && output?.matches('pre')) {
    heading.remove();
    joinExampleOutput(example, output);
  }
  container.replaceChildren(fragment);
  // KaTeXはこのアプリが同梱するレンダラー。trusted HTMLや外部URLのTeX命令を許可しない。
  if (globalThis.renderMathInElement) renderMathInElement(container, {
    delimiters: [{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},{left:'\\(',right:'\\)',display:false},{left:'\\[',right:'\\]',display:true}],
    throwOnError: false, trust: false, strict: 'ignore'
  });
}
