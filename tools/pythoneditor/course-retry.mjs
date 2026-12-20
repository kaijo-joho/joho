function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function button(label, action) {
  const control = element('button', label);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

export function courseRetry(openDialog) {
  let active;
  function close() {
    if (!active) return;
    const { dialog, workspace } = active;
    active = null;
    workspace.dispose?.();
    dialog.close();
    dialog.remove();
  }
  function open(title, start) {
    if (active) return;
    const dialog = element('dialog', '', 'course-retry');
    dialog.setAttribute('aria-labelledby', 'course-retry-title');
    const heading = element('h2', '復習　' + title);
    heading.id = 'course-retry-title';
    heading.tabIndex = -1;
    heading.autofocus = true;
    const bar = element('div', '', 'course-retry-bar');
    const back = button('元の画面に戻る', leave);
    bar.append(heading, back);
    const warning = element('div', '', 'course-retry-return');
    const keep = button('復習を続ける', () => {
      warning.hidden = true;
      back.focus();
    });
    warning.append(element('p', 'この復習で入力した内容を消して、元の画面に戻りますか？'), keep, button('消して戻る', close));
    warning.hidden = true;
    const header = element('header');
    header.append(bar, warning);
    const content = element('div', '', 'course-retry-content');
    dialog.append(header, element('p', '元の下書き・★・提出結果はそのままです。復習の内容は保存・提出されません。', 'muted'), content);
    function leave() {
      if (!active?.workspace.dirty()) return close();
      warning.hidden = false;
      keep.focus();
    }
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (warning.hidden) leave();
      else keep.click();
    });
    dialog.addEventListener('close', () => { if (active?.dialog === dialog) close(); }, { once: true });
    document.body.append(dialog);
    openDialog(dialog);
    try {
      active = { dialog, workspace: start(content) };
    } catch (error) {
      dialog.close();
      dialog.remove();
      throw error;
    }
  }
  return { open, close, unsaved: () => !!active?.workspace.dirty() };
}
