import { allowTabFocusWithEscape, preventCodePaste } from './code-keyboard.mjs?v=practice-input1';
import { PythonRunner } from './runner.mjs?v=graphs-1227';
import { LIMITS } from './core.mjs';

let hintNumber = 0;

// 復習・追加練習専用。通常の下書き・実行履歴・提出の処理は呼び出さない。
export function createSandbox(container, { code, setupCode = '', onFinish, onChange, onRunning, inline = false }) {
  const root = document.createElement('div');
  root.className = 'course-sandbox';
  root.innerHTML = `
    <textarea aria-label="練習用のコード" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea>
    <div class="sandbox-actions"><button type="button" class="primary">実行</button><span class="status-text" role="status"></span></div>
    <pre class="sandbox-output" aria-label="実行結果" tabindex="0" hidden></pre>
    <form hidden><input type="text" aria-label="プログラムへの入力" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="値を入力してEnter"><button>入力</button></form>
    <div class="sandbox-graphs"></div>`;
  container.append(root);
  const field = root.querySelector('textarea'), start = root.querySelector('button');
  const status = root.querySelector('[role=status]'), output = root.querySelector('pre');
  const form = root.querySelector('form'), input = form.querySelector('input'), graphs = root.lastElementChild;
  if (inline) {
    root.classList.add('practice-sandbox');
    start.classList.add('practice-run');
    start.innerHTML = `
      <svg class="tool-icon play-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><use href="../shared/ui-icons.svg?v=20261113#play"/></svg>
      <svg class="tool-icon stop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><use href="../shared/ui-icons.svg?v=20261113#stop"/></svg>`;
  }
  function setRunning(active) {
    if (inline) {
      start.dataset.state = active ? 'stop' : 'run';
      start.title = active ? '実行を停止' : 'コードを実行（⌘Enter）';
      start.setAttribute('aria-label', start.title);
    } else start.textContent = active ? '停止' : '実行';
  }
  setRunning(false);
  let ended = false, result;
  const runner = new PythonRunner(handle);
  field.value = code;
  const enter = () => { if (!runner.active) run(); };
  const editor = globalThis.CodeMirror?.fromTextArea(field, {
    mode: 'python', lineNumbers: true, indentUnit: 4, tabSize: 4, lineWrapping: true,
    extraKeys: { 'Cmd-Enter': enter, 'Ctrl-Enter': enter, 'Shift-Enter': enter,
      Tab: cm => cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection('    ', 'end') }
  });
  if (inline) preventCodePaste(field, editor);
  if (editor) {
    allowTabFocusWithEscape(editor);
    const hint = document.createElement('p');
    hint.className = 'sandbox-keyboard-hint';
    hint.id = 'sandbox-keyboard-hint-' + ++hintNumber;
    hint.textContent = 'Tabで字下げ。EscのあとTabまたはShift+Tabでコード欄を出られます。';
    root.querySelector('.sandbox-actions').after(hint);
    editor.getInputField().setAttribute('aria-describedby', hint.id);
  }
  const keyboard = editor?.getInputField() ?? field;
  keyboard.setAttribute('aria-label', field.getAttribute('aria-label'));
  keyboard.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (!editor && event.key === 'Enter' && (event.metaKey || event.ctrlKey || event.shiftKey)) {
      event.preventDefault();
      enter();
    }
    if (!event.altKey && !event.ctrlKey && !event.metaKey && event.cancelable &&
        (event.key === '"' || event.key === "'")) {
      event.preventDefault();
      if (editor) editor.replaceSelections(editor.listSelections().map(() => event.key), 'end', '+input');
      else {
        field.setRangeText(event.key, field.selectionStart, field.selectionEnd, 'end');
        field.dispatchEvent(new Event('input'));
      }
    }
  });
  const getCode = () => editor?.getValue() ?? field.value;
  const changed = () => {
    if (!runner.active && result) {
      delete status.dataset.tone;
      status.textContent = '変更後のコードは未実行です。';
    }
    onChange?.(getCode());
  };
  editor?.on('change', changed);
  field.addEventListener('input', changed);
  requestAnimationFrame(() => { if (!ended) editor?.refresh(); });
  function handle(e) {
    if (ended) return;
    if (e.type === 'status') status.textContent = e.text;
    if (e.type === 'text') {
      output.hidden = false;
      output.append(e.text);
      output.scrollTop = output.scrollHeight;
      if (e.stream === 'stderr') result.stderr += e.text;
      else {
        result.text += e.text;
        if (e.stream !== 'input') {
          result.stdout += e.text;
          if (!e.inputPrompt) result.programStdout += e.text;
        }
      }
    }
    if (e.type === 'input') {
      form.hidden = false;
      input.value = '';
      input.focus();
    }
    if (e.type === 'consumed-input') result.inputs.push({prompt:e.prompt, value:e.value, ...(e.eof ? {eof:true} : {})});
    if (e.type === 'figure') {
      const img = document.createElement('img');
      img.src = 'data:image/png;base64,' + e.data;
      img.alt = '練習結果のグラフ ' + (graphs.childElementCount + 1);
      graphs.append(img);
    }
    if (!['done', 'error', 'stopped'].includes(e.type)) return;
    form.hidden = true;
    input.value = '';
    setRunning(false);
    onRunning?.(false);
    result.outcome = e.type === 'done' ? 'success' : e.outcome || e.type;
    if (e.type === 'stopped') {
      result.truncated = e.truncated;
      if (e.automatic) status.dataset.tone = 'warning';
    }
    if (e.type === 'error') {
      output.hidden = false;
      result.error = String(e.error);
      result.diagnostics = e.diagnostics;
      result.truncated = result.error.includes('出力が上限');
      const error = document.createElement('span');
      error.className = 'sandbox-error';
      error.textContent = result.error;
      output.append(error);
      output.scrollTop = output.scrollHeight;
    }
    status.textContent = e.type === 'stopped' ? e.text : e.type === 'error' ? 'エラー' :
      result.code === getCode() ? '実行しました' : '変更前の結果です';
    onFinish?.(result);
  }
  function run({stdin = [], seed} = {}) {
    if (ended || runner.active) return;
    const current = getCode();
    if (!current.trim() || current.length > LIMITS.code) {
      status.textContent = !current.trim() ? 'コードを入力してください。' : 'コードが長すぎます。';
      return;
    }
    result = { code:current, setupCode, inputs:[], text:'', stdout:'', programStdout:'', stderr:'', error:'', truncated:false };
    delete status.dataset.tone;
    graphs.replaceChildren();
    output.replaceChildren();
    output.hidden = true;
    setRunning(true);
    onRunning?.(true);
    runner.run({ code:current, setupCode, guardLoops: true, stdin:stdin.map(String), seed });
  }
  // 同じ実行環境を使い、チェックごとに入力・Undo履歴・表示中の結果を分ける。
  const drafts = new Map();
  let currentCheck = 0;
  function switchCheck(index, seed) {
    if (ended || runner.active || currentCheck === index) return;
    drafts.set(currentCheck, { code: getCode(), doc: editor?.getDoc(), result,
      status: status.textContent, tone: status.dataset.tone, output: [...output.childNodes], graphs: [...graphs.childNodes] });
    currentCheck = index;
    const saved = drafts.get(index);
    if (editor) editor.swapDoc(saved?.doc ?? new globalThis.CodeMirror.Doc(seed, 'python'));
    else field.value = saved?.code ?? seed;
    result = saved?.result;
    status.textContent = saved?.status ?? '';
    if (saved?.tone) status.dataset.tone = saved.tone;
    else delete status.dataset.tone;
    output.replaceChildren(...(saved?.output ?? []));
    output.hidden = !output.hasChildNodes();
    graphs.replaceChildren(...(saved?.graphs ?? []));
    editor?.refresh();
  }
  function stop() {
    if (runner.active) runner.stop();
    else runner.dispose();
  }
  start.addEventListener('click', () => runner.active ? stop() : run());
  form.addEventListener('submit', event => {
    event.preventDefault();
    try { if (runner.input(input.value)) form.hidden = true; }
    catch (error) { status.textContent = error.message; }
  });
  return {
    run, stop, getCode, switchCheck, get active() { return runner.active; },
    refresh() { editor?.refresh(); },
    focus() { if (editor) { editor.refresh(); editor.focus(); } else field.focus(); },
    dispose() {
      ended = true;
      runner.dispose();
      editor?.toTextArea();
      root.remove();
    }
  };
}
