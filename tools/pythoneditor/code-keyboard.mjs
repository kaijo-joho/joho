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
