export function highlightPythonExample(code) {
  const mirror = globalThis.CodeMirror;
  if (!mirror?.modes?.python) return;
  const mode = mirror.getMode({ tabSize: 4, indentUnit: 4 }, 'python');
  const state = mirror.startState(mode);
  const highlighted = document.createDocumentFragment();
  for (const [index, line] of code.textContent.split('\n').entries()) {
    if (index) highlighted.append('\n');
    if (!line) mode.blankLine?.(state);
    const stream = new mirror.StringStream(line, 4);
    while (!stream.eol()) {
      const style = mode.token(stream, state);
      if (stream.pos <= stream.start) return;
      const text = stream.current();
      if (style) {
        const token = document.createElement('span');
        token.classList.add(...style.split(/\s+/).map(name => `cm-${name}`));
        token.textContent = text;
        highlighted.append(token);
      } else highlighted.append(text);
      stream.start = stream.pos;
    }
  }
  code.replaceChildren(highlighted);
  code.classList.add('cm-s-default');
}
