export const helpChatReplyTime = 2000;

export function helpChatChoices(...content) {
  const group = document.createElement('div');
  group.className = 'help-chat-choices';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '選択肢');
  group.append(...content.flat().filter(Boolean));
  return group;
}

export function helpChatTyping(label = '入力中…') {
  const status = document.createElement('div');
  status.className = 'help-chat-typing';
  status.tabIndex = -1;
  status.setAttribute('role', 'status');
  status.setAttribute('aria-label', label);
  const dots = document.createElement('span');
  dots.className = 'help-chat-typing-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
  const description = document.createElement('span');
  description.className = 'help-chat-status-text';
  description.textContent = label;
  status.append(dots, description);
  return status;
}

export function helpChatComposer(field, sendLabel, onSend, { search = false } = {}) {
  const composer = document.createElement(search ? 'div' : 'form');
  composer.className = 'help-chat-composer';
  if (search) composer.setAttribute('role', 'search');

  const send = document.createElement('button');
  send.type = search ? 'button' : 'submit';
  send.className = 'help-chat-send';
  send.setAttribute('aria-label', sendLabel);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const arrow = document.createElementNS(svg.namespaceURI, 'path');
  arrow.setAttribute('d', 'M12 19V5m-6 6 6-6 6 6');
  svg.append(arrow);
  const tooltip = document.createElement('span');
  tooltip.className = 'help-chat-send-tip';
  tooltip.textContent = sendLabel;
  tooltip.setAttribute('aria-hidden', 'true');
  send.append(svg, tooltip);

  if (field) composer.append(field);
  composer.append(send);
  if (search) {
    send.addEventListener('click', onSend);
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      if (!send.disabled) onSend(event);
    });
  } else {
    composer.addEventListener('submit', event => {
      event.preventDefault();
      if (!send.disabled) onSend(event);
    });
  }
  return { composer, send };
}
