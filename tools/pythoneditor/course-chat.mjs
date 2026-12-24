const names = { senpai: 'パイソン先輩', desk: '情報科ヘルプデスク', student: 'あなた' };
const portraits = { senpai: 'hint', desk: 'help-desk-robot' };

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
  const bubble = chatElement('div', 'senpai-message');
  bubble.append(chatElement('strong', 'senpai-name', names[speaker]));
  const body = chatElement('div', 'senpai-message-body');
  if (text) body.append(chatElement('p', '', text));
  bubble.append(body);
  if (portraits[speaker]) row.append(chatAvatar(portraits[speaker]));
  row.append(bubble);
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
  return new Promise(resolve => setTimeout(resolve, 2000));
}
