import { chatButton, chatElement } from './course-chat.mjs?v=senpai-history-fixes1';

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

export const keyboardKeys = [
  ['英数（ABC）', 'key_abc'], ['Shift（左）', 'key_shift'], ['Option（左）', 'key_option'],
  ['Command（左）', 'key_command'], ['Control', 'key_control'], ['Tab', 'key_tab'],
  ['Caps Lock', 'key_caps_lock'], ['Return', 'key_return'], ['Delete', 'key_delete'],
  ['スペース', 'key_space']
];

export const keyboardSymbolNames = {
  '(': '( 丸括弧を開く', ')': ') 丸括弧を閉じる',
  '[': '[ 角括弧を開く', ']': '] 角括弧を閉じる',
  '{': '{ 波括弧を開く', '}': '} 波括弧を閉じる',
  '"': '" ダブルクォート', "'": "' シングルクォート",
  '=': '= イコール', '<': '< 小なり', '>': '> 大なり', '!': '! 感嘆符',
  '+': '+ プラス', '-': '- マイナス', '*': '* アスタリスク', '/': '/ スラッシュ', '%': '% パーセント',
  ',': ', カンマ', '.': '. ピリオド', ';': '; セミコロン'
};

const sourcePage = new URL('../../py03.html#headline_2', import.meta.url);
const keyboardDiagramURL = new URL('./senpai/mba-jis-keyboard.svg?v=1', import.meta.url);
const keyLocations = {
  key_option: ['Option', '左下の command のすぐ左', 'option'],
  key_shift: ['Shift', 'Z のすぐ左にある上向き矢印のキー', 'shift'],
  key_yen: ['¥', '数字の段の delete のすぐ左', 'yen'],
  key_colon: [':／け', 'L の右にある「れ」の、さらに右', 'colon'],
  key_semicolon: [';／れ', 'L のすぐ右', 'semicolon'],
  key_sp1: ['[', 'P の右にある「@」の、さらに右', 'bracketLeft'],
  key_sp2: [']／む', '「け」のすぐ右、return の左', 'bracketRight'],
  key_ho: ['-／ほ', '0 のすぐ右', 'hyphen'],
  key_comma: [',／ね', 'M のすぐ右', 'comma'],
  key_dot: ['.／る', 'カンマのすぐ右', 'period'],
  key_slash: ['/／め', 'ピリオドのすぐ右', 'slash'],
  key_underscore: ['_／ろ', '右の Shift のすぐ左', 'underscore'],
  key1: ['1', '数字の段の左端', 'digit1'],
  key2: ['2', '数字の段の「ふ」のキー', 'digit2'],
  key3: ['3', '数字の段の「あ」のキー', 'digit3'],
  key5: ['5', '数字の段の「え」のキー', 'digit5'],
  key7: ['7', '数字の段の「や」のキー', 'digit7'],
  key8: ['8', '数字の段の「ゆ」のキー', 'digit8'],
  key9: ['9', '数字の段の「よ」のキー', 'digit9'],
  key_abc: ['英数（ABC）', 'スペースキーのすぐ左', 'abc'],
  key_command: ['Command', '左下の option と「英数」の間', 'command'],
  key_control: ['Control', '左の Shift のすぐ上', 'control'],
  key_tab: ['Tab', '左端で、数字の 1 のすぐ下', 'tab'],
  key_caps_lock: ['Caps Lock', '最下段の左端、option のすぐ左', 'capsLock'],
  key_return: ['Return', '右端の縦長のキー', 'return'],
  key_delete: ['Delete', '数字の段の右端', 'delete'],
  key_space: ['スペース', '最下段の横長のキー', 'space']
};
const supplement = [
  ['[', ['key_sp1']], [']', ['key_sp2']],
  ['%', ['key_shift', 'key5']],
  ['.', ['key_dot']], [';', ['key_semicolon']]
];
const listedSymbols = new Set(keyboardGroups.flatMap(([, symbols]) => symbols));
const symbolPriority = ['\\', '<', '>', '!', '%', '{', '}', '[', ']', ':', '"', "'", '#', '_', '+', '-', '*', '/', '=', '(', ')', ',', '.', ';'];

export function studyKeyboardSymbol(code) {
  // 文字列の中の句読点より、コードを書くときの区切りや演算子を優先する。
  const stringsAndComments = /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g;
  const syntax = code.replace(stringsAndComments, token => token.startsWith('#') ? '#' :
    token[0] + (token.includes('\\') ? '\\' : '') + token[0]);
  return symbolPriority.find(symbol => listedSymbols.has(symbol) && syntax.includes(symbol));
}

export function keyboardSymbolLabel(symbol) {
  return keyboardSymbolNames[symbol] ?? keyboardGroups.find(([, symbols]) => symbols.length === 1 && symbols[0] === symbol)?.[0] ?? symbol;
}

export function keyboardTipText(symbol, layout) {
  const keys = layout?.get(symbol)?.map(id => keyLocations[id][0]) ?? [];
  const key = keys.pop();
  if (!key) return 'ここで使う「' + symbol + '」の入力方法を確認しよう。';
  const modifiers = keys.length ? keys.join(' と ') + ' を押しながら ' : '';
  return '「' + symbol + '」は、JISキーボードの英数で ' + modifiers + '「' + key + '」キーを押そう。';
}
let keyboardLayout;
let keyboardDiagram;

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

async function readKeyboardDiagram() {
  const response = await fetch(keyboardDiagramURL, {
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('キーボード図を読み込めませんでした。');
  // 図形と刻印だけを挿入し、色と強調は講座のスタイルで指定する。
  const fragment = globalThis.DOMPurify.sanitize(await response.text(), {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['svg', 'g', 'rect', 'path', 'text', '#text', 'circle', 'ellipse', 'line'],
    ALLOWED_ATTR: ['viewBox', 'width', 'height', 'x', 'y', 'rx', 'ry', 'cx', 'cy', 'r', 'd', 'x1', 'y1', 'x2', 'y2',
      'class', 'data-key', 'text-anchor', 'font-size', 'font-weight'],
    ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, KEEP_CONTENT: false
  });
  const svg = fragment.firstElementChild;
  if (svg?.namespaceURI !== 'http://www.w3.org/2000/svg' || svg.localName !== 'svg' || !svg.hasAttribute('viewBox')) {
    throw new Error('キーボード図の形式を確認できませんでした。');
  }
  svg.classList.add('senpai-keyboard-diagram');
  svg.setAttribute('role', 'img');
  return svg;
}

function loadKeyboardDiagram() {
  keyboardDiagram ??= readKeyboardDiagram().catch(() => {
    keyboardDiagram = null;
    return null;
  });
  return keyboardDiagram;
}

export function prepareKeyboardGuide() {
  loadKeyboardLayout();
  loadKeyboardDiagram();
}

function highlightedDiagram(svg, keys) {
  if (!svg) return null;
  const diagram = svg.cloneNode(true);
  const shapes = new Map([...diagram.querySelectorAll('[data-key]')].map(key => [key.dataset.key, key]));
  if (!keys.every(([, , id]) => shapes.has(id))) return null;
  for (const [index, [, , id]] of keys.entries()) {
    shapes.get(id).dataset.highlight = index === keys.length - 1 ? 'press' : 'hold';
  }
  const names = keys.map(([name]) => name);
  const main = names.pop();
  diagram.setAttribute('aria-label', 'MacBook Airの日本語（JIS）キーボード。' +
    (names.length ? names.join(' と ') + ' を点線で、' : '') + main + ' を実線で強調しています。');
  return diagram;
}

async function openKeyboardZoom(button, presentation) {
  const dialog = document.getElementById('senpai-keyboard-zoom');
  if (dialog.open) return;
  const viewport = dialog.querySelector('.senpai-keyboard-zoom-viewport');
  const caption = dialog.querySelector('.senpai-key-combination');
  const loading = chatElement('span', '', 'キーボード図を読み込んでいます…');
  loading.setAttribute('role', 'status');
  viewport.replaceChildren(loading);
  caption.replaceChildren();
  button.focus({ preventScroll: true });
  dialog.showModal();

  // 図を待つ間に閉じたり、別の記号を開いたりしても古い図を表示しない。
  const result = await presentation;
  if (!dialog.open || !loading.isConnected) return;
  if (result) caption.replaceChildren(...result.combo.cloneNode(true).childNodes);
  if (!result?.diagram) {
    loading.textContent = 'キーボード図を読み込めませんでした。閉じてもう一度試してください。';
    return;
  }
  const enlarged = result.diagram.cloneNode(true);
  viewport.replaceChildren(enlarged);
  const target = enlarged.querySelector('[data-highlight="press"]').getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  viewport.scrollLeft += target.left - view.left + (target.width - viewport.clientWidth) / 2;
}

// 見本の補足からは図だけを表示する。新しい相談や会話履歴を作らない。
export function lessonKeyboardControls(symbols) {
  if (!symbols.length) return null;
  const group = chatElement('span', 'lesson-keyboard-keys', 'キーボード図');
  for (const symbol of symbols) {
    const label = keyboardSymbolLabel(symbol) + ' の入力方法を図で見る';
    const button = chatButton(symbol, () => openKeyboardZoom(button, keyboardPresentation({ symbol })));
    button.dataset.tip = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'senpai-keyboard-zoom');
    group.append(button);
  }
  return group;
}

function keyboardZoomButton(presentation) {
  const button = chatButton('', () => openKeyboardZoom(button, presentation));
  button.className = 'senpai-keyboard-zoom-button';
  button.setAttribute('aria-label', 'キーボード図を拡大');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'senpai-keyboard-zoom');
  button.prepend(presentation.diagram);
  return button;
}

async function keyboardPresentation({ symbol, key }) {
  if (key ? !Object.hasOwn(keyLocations, key) : !listedSymbols.has(symbol)) return null;
  const [layout, svg] = await Promise.all([key ? null : loadKeyboardLayout(), loadKeyboardDiagram()]);
  const keyIds = key ? [key] : layout?.get(symbol);
  if (!keyIds?.length) return null;
  const keys = keyIds.map(id => keyLocations[id]);
  const combo = chatElement('p', 'senpai-key-combination');
  if (symbol) combo.append(chatElement('code', '', symbol), '　');
  for (const [index, [name]] of keys.entries()) {
    const held = index !== keys.length - 1;
    const keycap = chatElement('kbd', '', name);
    keycap.dataset.highlight = held ? 'hold' : 'press';
    combo.append(keycap, held ? ' を押したまま ' : key ? ' の位置' : ' を押す');
  }
  if (!key && !keyIds.includes('key_shift')) combo.append('（Shiftなし）');
  const diagram = highlightedDiagram(svg, keys);
  return { keys, combo, diagram };
}

export async function renderKeyboardAnswer(body, label, { symbol, key }) {
  const presentation = await keyboardPresentation({ symbol, key });
  body.append(chatElement('h3', 'senpai-hint-title senpai-keyboard-title', label));
  if (!presentation) {
    body.append(chatElement('p', '', '記号の入力方法を読み込めませんでした。もう一度記号を選んでください。'));
    return;
  }
  if (symbol) body.dataset.keyboardSymbol = symbol;
  if (key) body.dataset.keyboardKey = key;
  const { keys, combo, diagram } = presentation;
  if (diagram) body.prepend(keyboardZoomButton(presentation));
  else body.append(chatElement('p', '', 'キーボード図を読み込めませんでした。'));
  body.append(combo, chatElement('p', '', keys.map(([name, position]) => name + ' は' + position + 'です。').join('')));
  if (symbol === '\\') {
    body.append(chatElement('p', '', 'Python の改行は、半角のバックスラッシュに n を続けて \\n と書きます。円記号 ¥ は別の文字です。'),
      chatElement('pre', '', 'print("A\\nB")'));
  }
}

export async function restoreArchivedKeyboard(row, { keyboard, blocks }) {
  let selection = keyboard;
  if (!selection) {
    // 旧履歴では図を保存していないため、既知の見出しと操作文から記号・キーを照合する。
    const heading = blocks.find(block => block.kind === 'heading')?.text;
    if (!heading || !blocks.some(block => block.kind === 'text' && / を押す| の位置$/.test(block.text))) return;
    const symbol = [...listedSymbols].find(value => keyboardSymbolLabel(value) === heading);
    const key = keyboardKeys.find(([label]) => heading === label)?.[1];
    if (!symbol && !key) return;
    selection = { symbol, key };
  }
  const presentation = await keyboardPresentation(selection);
  if (presentation?.diagram && row.isConnected) row.querySelector('.senpai-message-body').prepend(keyboardZoomButton(presentation));
}
