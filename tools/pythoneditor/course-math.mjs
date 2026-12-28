// 教材の数式だけを個別に組版する。文書全体の走査、外部拡張、入力コードの解釈はしない。
let loading;
function renderer() {
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      globalThis.MathJax = {
        startup: { typeset: false },
        options: { enableMenu: false, enableAssistiveMml: false },
        tex: { packages: ['base'] },
        svg: { fontCache: 'none' }
      };
      const script = document.createElement('script');
      script.src = new URL('./vendor/mathjax-tex-svg.js?v=3.2.2', import.meta.url).href;
      script.onload = () => resolve(globalThis.MathJax.startup?.promise);
      script.onerror = reject;
      document.head.append(script);
    });
  }
  return loading;
}

// 原文は代替テキストと読み込み失敗時の表示にも使う。教材から任意のTeX命令を受け取らない。
const words = new Map([
  ['√n', '\\sqrt{n}'],
  ['O(n log n)', 'O(n\\log n)'],
  ['割られる数 ＝ 割る数 × 商 ＋ 余り', '\\text{割られる数}=\\text{割る数}\\times\\text{商}+\\text{余り}'],
  ['利息 = 前年の残高 × 年利', '\\text{利息}=\\text{前年の残高}\\times\\text{年利}'],
  ['新しい残高 = 前年の残高 + 利息', '\\text{新しい残高}=\\text{前年の残高}+\\text{利息}']
]);

export function courseFormulaTeX(source) {
  if (words.has(source)) return words.get(source);
  if (typeof source !== 'string' || !source || source.length > 120) return '';
  source = source.replaceAll('＋', '+').replaceAll('＝', '=').replaceAll('（', '(').replaceAll('）', ')');
  if (/[^a-zA-Z0-9 +−=/,.()!<>≤≥≈×÷√πβγδΔ…⌊⌋₂²³°-]/.test(source)) return '';
  const text = source.replaceAll('−', '-').replaceAll('log₂', '\\log_2 ')
    .replaceAll('⌊', '\\lfloor ').replaceAll('⌋', '\\rfloor ')
    .replaceAll('²', '^2').replaceAll('³', '^3').replaceAll('°', '^\\circ ')
    .replaceAll('≥', '\\ge ').replaceAll('≤', '\\le ').replaceAll('≈', '\\approx ')
    .replaceAll('…', '\\cdots ').replaceAll('×', '\\times ')
    .replaceAll('Δ', '\\Delta ').replaceAll('π', '\\pi ').replaceAll('β', '\\beta ')
    .replaceAll('γ', '\\gamma ').replaceAll('δ', '\\delta ')
    .replace(/\b(sin|cos)\b/g, '\\$1 ').replace(/√\((.+)\)$/, '\\sqrt{$1}');
  // 割り算は式の左右を分けて処理。括弧内の単純な比も分数で表す。
  return text.split('=').map(side => {
    const part = side.trim()
      .replace(/\(\(([\w +\-]+)\) \/ (\d+)\)/g, '\\frac{$1}{$2}')
      .replace(/\((\d+) \/ (\d+)\)/g, '\\frac{$1}{$2}')
      .replace(/([a-zA-Z0-9]+)\/([a-zA-Z0-9]+)/g, '\\frac{$1}{$2}');
    const fraction = /^(.+?)\s*(?:÷|\/)\s*(.+)$/.exec(part);
    if (!fraction) return part;
    const ungroup = value => value.replace(/^\((.*)\)$/, '$1');
    return '\\frac{' + ungroup(fraction[1]) + '}{' + ungroup(fraction[2]) + '}';
  }).join('=');
}

function typeset(node) {
  const text = node.textContent;
  const tex = courseFormulaTeX(text);
  if (!tex) return;
  renderer().then(() => {
    if (!node.isConnected || node.textContent !== text) return;
    const math = globalThis.MathJax.tex2svg('\\displaystyle ' + tex, {display: false});
    if (math.querySelector('[data-mjx-error], [data-mml-node="merror"]')) return;
    // 単独で組版したコンテナには読み上げ用のMathMLが付くこともある。
    // 表示はSVGだけに限定し、読み上げとコピーには原文を1回だけ残す。
    const svg = math.querySelector('svg');
    if (!svg) return;
    math.replaceChildren(svg);
    math.setAttribute('aria-hidden', 'true');
    const original = document.createElement('span');
    original.className = 'course-formula-text';
    original.textContent = text;
    node.replaceChildren(original, math);
  }).catch(() => { /* 通信障害でも元の式を読めるようにする。 */ });
}

export function typesetLessonMath(root) {
  for (const node of root.querySelectorAll('.course-formula')) {
    if (!node.closest('pre, code, .lesson-example, .katex') && !node.childElementCount) typeset(node);
  }
}

// 配付された問題文・解説のうち、数学の記号を含む式だけを対象にする。
// コードブロック、解答欄、選択肢、既に組版された箇所は走査しない。
function formulaSpan(source) {
  const span = document.createElement('span');
  span.className = 'course-formula';
  span.textContent = source;
  typeset(span);
  return span;
}

export function typesetProblemMath(root) {
  if (!document.body.hasAttribute('data-production-course')) return;
  for (const block of root.querySelectorAll('p, li')) {
    if (block.closest('pre, .katex, .lesson-example')) continue;
    for (const node of [...block.childNodes]) {
      if (node.nodeName === 'CODE' && !node.childElementCount) {
        const source = node.textContent;
        if (/[√²×÷⌊≤≥]/.test(source) || /^[a-z] = \([a-z](?: \+ [a-z])+\) \/ \d+$/i.test(source)) {
          if (courseFormulaTeX(source)) node.replaceWith(formulaSpan(source));
        }
      } else if (node.nodeType === Node.TEXT_NODE) {
        const text = node.data;
        const pieces = [];
        let start = 0;
        for (const match of text.matchAll(/[a-zA-Z0-9π−…+＋×÷=＝/!≤≥²()（）. ]+/g)) {
          const value = match[0].trim();
          if (!/[×÷≤≥²]|! *\/|^−?π$/.test(value)) continue;
          // 「9行×9列」の後半や単位の「m²」を独立した数式にしない。
          if (/^[×÷≤≥]|[×÷≤≥]$|m²/.test(value) || !courseFormulaTeX(value)) continue;
          const index = match.index + match[0].indexOf(value);
          pieces.push(text.slice(start, index), formulaSpan(value));
          start = index + value.length;
        }
        if (pieces.length) node.replaceWith(...pieces, text.slice(start));
      }
    }
  }
}
