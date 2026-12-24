import { chatElement, chatLink } from './course-chat.mjs?v=2';

export const keyboardQuestion = '記号の入力方法を知りたい';
export const keyboardGroups = [
  ['\\ バックスラッシュ', ['\\']],
  [': コロン', [':']],
  ['( ) 丸括弧', ['(', ')']],
  ['[ ] 角括弧', ['[', ']']],
  ['{ } 波括弧', ['{', '}']],
  ['" \' 引用符', ['"', "'"]],
  ['= < > ! 比較に使う記号', ['=', '<', '>', '!']],
  ['+ - * / % 計算に使う記号', ['+', '-', '*', '/', '%']],
  ['_ アンダースコア', ['_']],
  [', . ; カンマ・ピリオド・セミコロン', [',', '.', ';']],
  ['# シャープ', ['#']]
];

const sourcePage = new URL('../../py03.html#headline_2', import.meta.url);
const viewerHelp = 'https://support.apple.com/ja-jp/guide/mac-help/mchlp1015/mac';
const keyLocations = {
  key_option: ['Option', '左下の command のすぐ左'],
  key_shift: ['Shift', '左右にある上向き矢印のキー'],
  key_yen: ['¥', '数字の段の右端、delete のすぐ左'],
  key_colon: [':／け', 'L の右にある「れ」の、さらに右'],
  key_semicolon: [';／れ', 'L のすぐ右'],
  key_sp1: ['[', 'P の右にある「@」の、さらに右'],
  key_sp2: [']／む', '「け」のすぐ右、return の左'],
  key_ho: ['-／ほ', '0 のすぐ右'],
  key_comma: [',／ね', 'M のすぐ右'],
  key_dot: ['.／る', 'カンマのすぐ右'],
  key_slash: ['/／め', 'ピリオドのすぐ右'],
  key_underscore: ['_／ろ', '右の Shift のすぐ左'],
  key1: ['1', '数字の段の左端'],
  key2: ['2', '数字の段の「ふ」のキー'],
  key3: ['3', '数字の段の「あ」のキー'],
  key5: ['5', '数字の段の「え」のキー'],
  key7: ['7', '数字の段の「や」のキー'],
  key8: ['8', '数字の段の「ゆ」のキー'],
  key9: ['9', '数字の段の「よ」のキー']
};
const supplement = [
  ['[', ['key_sp1']], [']', ['key_sp2']],
  ['%', ['key_shift', 'key5']],
  ['.', ['key_dot']], [';', ['key_semicolon']]
];
const listedSymbols = new Set(keyboardGroups.flatMap(([, symbols]) => symbols));
let keyboardLayout;

async function readKeyboardLayout() {
  const response = await fetch(sourcePage, {
    cache: 'no-cache', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('記号の教材を読み込めませんでした。');
  const template = document.createElement('template');
  template.innerHTML = await response.text();
  const section = template.content.getElementById('headline_2')?.closest('article');
  if (!section) throw new Error('記号の一覧が見つかりませんでした。');

  const layout = new Map(supplement);
  for (const row of section.querySelectorAll('table.python_keyboard tr')) {
    const symbol = row.cells[1]?.textContent.trim();
    if (!listedSymbols.has(symbol)) continue;
    const keys = [...row.cells[0].querySelectorAll('img')].map(image =>
      /^\.\/img\/keyboard\/(key[A-Za-z0-9_]+)\.png$/.exec(image.getAttribute('src'))?.[1]);
    if (keys.length && keys.every(key => Object.hasOwn(keyLocations, key))) layout.set(symbol, keys);
  }
  return layout;
}

export function loadKeyboardLayout() {
  keyboardLayout ??= readKeyboardLayout().catch(() => {
    keyboardLayout = null;
    return null;
  });
  return keyboardLayout;
}

export async function renderKeyboardAnswer(body, label, symbols) {
  const layout = await loadKeyboardLayout();
  body.append(chatElement('h3', 'senpai-hint-title', label));
  if (!layout || symbols.some(symbol => !layout.has(symbol))) {
    body.append(chatElement('p', '', '記号の入力方法を読み込めませんでした。教材のキーボード図か、Macのキーボードビューアで確認できます。'));
  } else {
    for (const symbol of symbols) {
      const keys = layout.get(symbol);
      const combo = chatElement('p', 'senpai-key-combination');
      combo.append(chatElement('code', '', symbol), document.createTextNode('　'));
      for (const [index, key] of keys.entries()) {
        if (index) combo.append(document.createTextNode(' ＋ '));
        combo.append(chatElement('kbd', '', keyLocations[key][0]));
      }
      if (!keys.includes('key_shift')) combo.append(document.createTextNode('（Shiftなし）'));
      const lastKey = keyLocations[keys.at(-1)];
      const location = keys.includes('key_option')
        ? 'Option は' + keyLocations.key_option[1] + '、' + lastKey[0] + 'は' + lastKey[1] + 'です。'
        : '押すキーは' + lastKey[1] + 'です。';
      body.append(combo, chatElement('p', '', location));
    }
    if (symbols.includes('\\')) {
      body.append(chatElement('p', '', 'Python の改行は、半角のバックスラッシュに n を続けて \\n と書きます。円記号 ¥ は別の文字です。'),
        chatElement('pre', '', 'print("A\\nB")'));
    }
  }
  const sources = chatElement('div', 'senpai-actions senpai-desk-links');
  sources.append(chatLink('教材のキーボード図', sourcePage.href), chatLink('Macのキーボードビューア', viewerHelp));
  body.append(sources);
}
