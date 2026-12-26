export function allowTabFocusWithEscape(editor) {
  let tabMovesFocus = false;
  const reset = () => { tabMovesFocus = false; };
  editor.on('blur', reset);
  editor.on('change', reset);
  editor.on('keydown', (_editor, event) => {
    if (event.key === 'Shift') return;
    const plainKey = !event.isComposing && event.keyCode !== 229 && !event.altKey && !event.ctrlKey && !event.metaKey;
    // Escの直後のTabまたはShift+Tabはブラウザのフォーカス移動へ渡す。
    if (tabMovesFocus && plainKey && event.key === 'Tab') event.codemirrorIgnore = true;
    tabMovesFocus = plainKey && event.key === 'Escape' && !event.shiftKey;
  });
}

// コード欄だけを対象に、CodeMirror がクリップボードを読む前に止める。
// 下書きの復元・雛形の読込・IME入力・取り消しは通常どおり通す。
export function preventCodePaste(field, editor, enabled = () => true) {
  const target = editor?.getWrapperElement() ?? field;
  const notice = document.createElement('div');
  notice.className = 'notice code-paste-notice';
  notice.setAttribute('role', 'status');
  notice.textContent = 'このコード欄には貼り付けできません。キーボードで入力しましょう。';
  let timer;
  function clear() {
    clearTimeout(timer);
    notice.remove();
  }
  function explain() {
    clearTimeout(timer);
    if (!notice.isConnected) target.after(notice);
    timer = setTimeout(clear, 4000);
  }
  function block(event) {
    if (!enabled()) return;
    event.preventDefault();
    event.stopPropagation();
    explain();
  }
  target.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (((event.metaKey || event.ctrlKey) && !event.altKey && (event.key === 'v' || event.key === 'V')) ||
        (event.shiftKey && event.key === 'Insert')) block(event);
  }, true);
  target.addEventListener('paste', block, true);
  target.addEventListener('drop', block, true);
  target.addEventListener('beforeinput', event => {
    if (event.inputType?.startsWith('insertFromPaste') || event.inputType === 'insertFromDrop') block(event);
  }, true);
  if (editor) {
    editor.on('beforeChange', (_, change) => {
      if (change.origin !== 'paste' || !enabled()) return;
      change.cancel();
      queueMicrotask(explain);
    });
    editor.on('change', clear);
    editor.on('swapDoc', clear);
  } else field.addEventListener('input', clear);
}
