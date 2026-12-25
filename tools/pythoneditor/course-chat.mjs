import { helpChatReplyTime } from '../shared/help-chat.mjs?v=1';

const names = { senpai: 'パイソン先輩', desk: '情報科ヘルプデスク', student: 'あなた' };
const portraits = { senpai: 'hint', desk: 'help-desk-robot' };
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;

export function chatElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function chatButton(label, onClick) {
  const button = chatElement('button', '', label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

export function chatLink(label, url) {
  const link = chatElement('a', '', label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

export function chatAvatar(face) {
  const circle = chatElement('span', 'senpai-face');
  const image = chatElement('img');
  image.alt = '';
  image.width = image.height = 32;
  setChatFace(image, face);
  circle.append(image);
  return circle;
}

export function setChatFace(image, face) {
  const src = new URL('./senpai/' + face + '.png', import.meta.url).href;
  if (image.src !== src) image.src = src;
}

export function chatMessage(speaker, text) {
  const row = chatElement('div', 'senpai-reply');
  row.dataset.speaker = speaker;
  row.dataset.chatMessage = crypto.randomUUID();
  const bubble = chatElement('div', 'senpai-message');
  const body = chatElement('div', 'senpai-message-body');
  if (text) body.append(chatElement('p', '', text));
  bubble.append(body);
  if (portraits[speaker]) row.append(chatAvatar(portraits[speaker]));
  row.append(chatElement('span', 'senpai-name', names[speaker]), bubble);
  return { row, body };
}

export function codeSnapshot(label, code, resultLabel, evidence) {
  const detail = chatElement('details', 'senpai-run-details');
  const source = chatElement('pre', '', code);
  const result = chatElement('pre', '', evidence || '出力はありません。');
  source.setAttribute('aria-label', 'コード');
  result.setAttribute('aria-label', resultLabel);
  source.tabIndex = result.tabIndex = 0;
  detail.append(chatElement('summary', '', label), chatElement('span', 'senpai-snapshot-label', 'コード'), source,
    chatElement('span', 'senpai-snapshot-label', resultLabel), result);
  return detail;
}

export function replyDelay() {
  return new Promise(resolve => setTimeout(resolve, helpChatReplyTime));
}

export function typeChatReply(body, active, onFrame) {
  if (!active()) return;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const parts = [];
  let length = 0;
  // コード例や、拡大図にも表示するキーの組み合わせは一まとまりで表示する。
  const fixedContent = 'pre, code, kbd, .senpai-key-combination, details, svg, button, a, [hidden], [role="status"]';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.data;
    if (!text.trim() || node.parentElement.closest(fixedContent)) continue;
    const characters = segmenter ? Array.from(segmenter.segment(text), item => item.segment) : Array.from(text);
    parts.push({ node, characters, start: length, visible: characters.length });
    length += characters.length;
  }
  if (length < 2) return;

  const duration = Math.min(1450, length * 16);
  const started = performance.now();
  function draw(count) {
    for (const part of parts) {
      const visible = Math.max(0, Math.min(part.characters.length, count - part.start));
      if (visible === part.visible) continue;
      part.node.data = part.characters.slice(0, visible).join('');
      part.visible = visible;
    }
  }

  body.setAttribute('aria-busy', 'true');
  draw(1);
  onFrame();
  return new Promise(resolve => {
    let frame;
    const backstop = setTimeout(finish, duration + 120);
    function finish() {
      cancelAnimationFrame(frame);
      clearTimeout(backstop);
      draw(length);
      body.removeAttribute('aria-busy');
      resolve();
    }
    function step(now) {
      if (!active() || now - started >= duration) return finish();
      draw(Math.max(1, Math.floor(length * (now - started) / duration)));
      onFrame();
      frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  });
}

export function archivedBlocks(body) {
  const blocks = [];
  for (const node of body.children) {
    if (node.hidden || node.hasAttribute('data-chat-temporary')) continue;
    const text = node.textContent;
    if (node.matches('h3, h4')) blocks.push({ kind: 'heading', text });
    else if (node.matches('.help-chat-typing')) blocks.push({ kind: 'text', text: '回答の受付結果は、AI相談の履歴から確認できます。' });
    else if (node.matches('p') && text) blocks.push({ kind: 'text', text });
    else if (node.matches('ul, ol')) {
      blocks.push({ kind: 'list', numbered: node.tagName === 'OL', items: [...node.children].map(item => item.textContent) });
    } else if (node.matches('pre')) blocks.push({ kind: 'code', text });
    else if (node.matches('details.senpai-run-details')) {
      const [code, result] = node.querySelectorAll('pre');
      blocks.push({ kind: 'snapshot', label: node.querySelector('summary').textContent, code: code.textContent,
        resultLabel: result.getAttribute('aria-label'), evidence: result.textContent });
    } else if (node.matches('.senpai-private-answer')) blocks.push(...archivedBlocks(node));
  }
  return blocks;
}

export function archiveChatMessage(row) {
  const body = row.querySelector('.senpai-message-body');
  const blocks = archivedBlocks(body);
  const message = { id: row.dataset.chatMessage, speaker: row.dataset.speaker, blocks };
  if (body.dataset.keyboardSymbol) message.keyboard = { symbol: body.dataset.keyboardSymbol };
  if (body.dataset.keyboardKey) message.keyboard = { key: body.dataset.keyboardKey };
  if (row.dataset.adviceReceipt) message.receipt = row.dataset.adviceReceipt;
  return message;
}

export function showArchivedChatMessage(message) {
  const { row, body } = chatMessage(message.speaker);
  row.dataset.chatMessage = message.id;
  for (const block of message.blocks) {
    switch (block.kind) {
      case 'snapshot':
        body.append(codeSnapshot(block.label, block.code, block.resultLabel, block.evidence));
        break;
      case 'list': {
        const list = chatElement(block.numbered ? 'ol' : 'ul');
        list.append(...block.items.map(item => chatElement('li', '', item)));
        body.append(list);
        break;
      }
      case 'heading':
        body.append(chatElement('h4', 'senpai-hint-title', block.text));
        break;
      case 'code':
        body.append(chatElement('pre', '', block.text));
        break;
      case 'text':
        body.append(chatElement('p', 'senpai-advice-supplement', block.text));
        break;
    }
  }
  return row;
}
