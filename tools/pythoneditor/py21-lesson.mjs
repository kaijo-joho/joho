import { PY21_DEMO_SET, PY21_DEMO_VERSION, py21ExampleQuestions } from './demo-py21.mjs?v=20261214-py21-substeps1';
import { highlightPythonExample } from './python-syntax.mjs?v=20261218-lesson-code1';
import { joinExampleOutput } from './prompt.mjs?v=20261218-lesson-flow1';

const sourceURL = new URL('../../py21.html', import.meta.url);
const range = (start, end) => Array.from({ length: end - start }, (_, index) => start + index);
const explain = (id, title, blocks) => ({ id, title, blocks, kind: 'explanation' });
const practice = (id, blocks) => ({ id, blocks, kind: 'code' });

// 節ごとの h2 に続く本文要素を、表示するステップに割り当てる。
// 比較式の真偽値を説明する段落は、2つの比較例より先に読む。
const sections = [
  { anchor: 'headline_1', title: '(1) if文の基本', steps: [
    explain('flow', '条件分岐の流れ', range(0, 3)),
    explain('syntax', 'if・elseとインデント', range(3, 13)),
    practice('if', range(13, 17)),
    explain('errors', 'コロンやインデントのエラー', range(17, 27))
  ] },
  { anchor: 'headline_2', title: '(2) 比較式と比較演算子', steps: [
    explain('operators', '比較演算子と真偽値', [...range(0, 5), 9]),
    practice('less', range(5, 7)),
    practice('greater', range(7, 9)),
    practice('lottery', range(10, 16)),
    practice('multiple', range(16, 20))
  ] },
  { anchor: 'headline_3', title: '(3) 複雑な条件', steps: [
    explain('logic', '論理演算子とベン図', range(0, 5)),
    practice('or', range(5, 7)),
    practice('not', range(7, 9)),
    practice('and', range(9, 12))
  ] },
  { anchor: 'headline_4', title: '(4) if文のいろいろな書き方', steps: [
    explain('forms', 'ifだけの場合とelseがある場合', range(0, 7)),
    explain('elif-form', 'elifで条件を増やす', range(7, 10)),
    practice('elif', range(10, 13)),
    explain('nested-form', 'if文のネスト', range(13, 16)),
    practice('nested', range(16, 19))
  ] }
];

const stepId = id => `${PY21_DEMO_SET}-${id}`;
const steps = new Map(sections.flatMap(({ anchor, steps }) => steps.map(step => [stepId(step.id), { ...step, anchor }])));
const examples = new Map(py21ExampleQuestions.map(q => [q.questionId, q]));

export const py21LessonSet = {
  setId: PY21_DEMO_SET,
  title: '2-1. 条件分岐（if文）',
  questions: [...steps].map(([questionId, step]) => step.kind === 'code' ? examples.get(questionId) : {
    questionId, version: PY21_DEMO_VERSION, kind: 'explanation', title: step.title,
    prompt: '', templateCode: '', setupCode: ''
  })
};

export function py21LessonStep(q) {
  return q?.version === PY21_DEMO_VERSION ? steps.get(q.questionId) : undefined;
}

export function py21LessonGroups(questions, referenceId = q => q.questionId) {
  const byId = new Map(questions.map(q => [referenceId(q), q]));
  return sections.map(section => ({
    title: section.title,
    items: section.steps.map(({ id }) => byId.get(stepId(id))).map(question => ({ question, title: question.title }))
  }));
}

export function isPy21ReadRecord(key, response) {
  const [version, questionId] = key.split('/');
  return py21LessonStep({ version, questionId })?.kind === 'explanation' &&
    response.answer === 'read' && !Object.hasOwn(response, 'selections');
}

export function py21SourceLink(q) {
  const url = new URL(sourceURL);
  url.hash = py21LessonStep(q).anchor;
  return url.href;
}

const markup = {
  RETURN_DOM_FRAGMENT: true,
  ALLOWED_TAGS: [
    'h3', 'h4', 'p', 'strong', 'b', 'em', 'tt', 'code', 'pre', 'a', 'br',
    'div', 'span', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'sup', 'sub', 'details', 'summary',
    'figure', 'figcaption', 'img', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'svg', 'title', 'desc', 'defs', 'marker', 'path', 'rect', 'circle', 'text', 'clippath'
  ],
  ALLOWED_ATTR: [
    'class', 'id', 'src', 'href', 'alt', 'width', 'height', 'scope', 'colspan', 'rowspan',
    'role', 'aria-labelledby', 'aria-describedby', 'viewBox', 'x', 'y', 'rx', 'cx', 'cy', 'r', 'd',
    'marker-end', 'markerWidth', 'markerHeight', 'markerUnits', 'refX', 'refY', 'orient', 'clip-path', 'data-no-wrap'
  ],
  ALLOW_DATA_ATTR: false,
  FORBID_CONTENTS: ['script', 'style', 'iframe', 'form', 'button', 'select']
};

function adjustLinks(fragment, pageURL) {
  for (const link of fragment.querySelectorAll('a[href]')) {
    const url = new URL(link.getAttribute('href'), pageURL);
    if (url.origin !== pageURL.origin || !url.pathname.endsWith('.html')) {
      link.removeAttribute('href');
      continue;
    }
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  for (const img of fragment.querySelectorAll('img[src]')) {
    const url = new URL(img.getAttribute('src'), pageURL);
    const images = new URL('./img/', pageURL);
    if (url.origin !== images.origin || !url.pathname.startsWith(images.pathname)) img.remove();
    else img.src = url.href;
  }
  // SVG内の参照は、同じ図のマーカー・クリップだけに限定する。
  for (const element of fragment.querySelectorAll('[marker-end], [clip-path]')) {
    for (const name of ['marker-end', 'clip-path']) {
      if (element.hasAttribute(name) && !/^url\(#[a-z0-9_-]+\)$/i.test(element.getAttribute(name))) element.removeAttribute(name);
    }
  }
}

export function lessonCode(code) {
  if (!code) return '';
  const lines = code.textContent.replace(/^\s*\n|\n\s*$/g, '').split('\n');
  const indents = lines.filter(line => line.trim()).map(line => line.match(/^ */)[0].length);
  if (!indents.length) return '';
  const indent = Math.min(...indents);
  return lines.map(line => line.slice(indent).trimEnd()).join('\n');
}

export function renderLessonBlocks(blocks, pageURL) {
  const template = document.createElement('template');
  template.content.append(...blocks.map(node => node.cloneNode(true)));
  const fragment = DOMPurify.sanitize(template.innerHTML, markup);
  adjustLinks(fragment, pageURL);
  for (const pre of fragment.querySelectorAll('pre')) {
    const code = pre.querySelector('code');
    if (code) {
      if (!pre.matches('.result.course-verbatim-output')) code.textContent = lessonCode(code);
      if (pre.classList.contains('python')) highlightPythonExample(code);
    }
    pre.tabIndex = 0;
  }
  for (const result of fragment.querySelectorAll('pre.result, div.result')) {
    const code = result.previousElementSibling;
    if (result.matches('pre')) joinExampleOutput(code?.matches('pre.python') ? code : null, result);
    else if (code?.matches('pre.python')) joinExampleOutput(code, result);
  }
  for (const node of fragment.querySelectorAll('table, figure')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'py21-material-scroll';
    wrapper.tabIndex = 0;
    wrapper.setAttribute('aria-label', node.tagName === 'TABLE' ? '教材の表' : '教材の図');
    node.before(wrapper);
    wrapper.append(node);
  }
  return fragment;
}

function materialForStep(blocks, step, heading, validation) {
  const fragment = renderLessonBlocks(step.blocks.map(index => blocks[index]), sourceURL);
  if (fragment.firstElementChild?.tagName === 'H3' && fragment.firstElementChild.textContent.trim() === heading)
    fragment.firstElementChild.remove();
  if (step.id === 'syntax') {
    const colab = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Colabで実習する場合';
    const image = fragment.lastElementChild;
    colab.append(summary, image.previousElementSibling, image);
    const guide = document.createElement('p');
    guide.textContent = 'Pythonエディタでは、Tabで半角スペース4個分のインデントを入力できます。';
    fragment.append(guide, colab);
  }
  if (validation && step.id === 'lottery') {
    const note = document.createElement('p');
    note.textContent = '出力例は実行結果の一例です。乱数によって「あたり」または「はずれ」が表示されます。';
    fragment.append(note);
  }
  return fragment;
}

export async function loadPy21Material({ validation = false } = {}) {
  const response = await fetch(sourceURL, { cache: 'no-cache', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok || !globalThis.DOMPurify) throw new Error('条件分岐の教材を読み込めませんでした。');
  const source = document.createElement('template');
  source.innerHTML = await response.text();
  const material = new Map();
  for (const section of sections) {
    const title = source.content.querySelector(`article > h2#${section.anchor}`);
    const blocks = [...(title?.parentElement.children || [])].filter(node => node !== title);
    const indices = section.steps.flatMap(step => step.blocks).sort((a, b) => a - b);
    if (title?.textContent.trim() !== section.title || indices.length !== blocks.length || !indices.every((value, index) => value === index))
      throw new Error('教材ページの構成を確認できませんでした。');
    for (const step of section.steps) {
      const id = stepId(step.id);
      material.set(id, materialForStep(blocks, step, step.title || examples.get(id).title, validation));
    }
  }
  return material;
}
