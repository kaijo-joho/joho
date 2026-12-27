import { LIMITS, PYODIDE_URL } from './core.mjs';
import { adaptColab, PYTHON_BRIDGE } from './runtime.mjs?v=20261220-stage2';
import { PYTHON_DIAGNOSTICS } from './diagnostics.mjs?v=20261217-quote-input1';
import { LOOP_CHECK, loopPolicy, previewLength } from './loop-guard.mjs?v=loops-1227';
let preview, deferred, overflow;
const outputLimitMessage = '出力が上限を超えたため停止しました。';
let pyodide, generation, count, figures, current;
let inputSequence = 0, pendingInput, inputPrompt = '', inputPromptActive = false;
globalThis._pythonEditorInputPrompt = (value, active) => { finishOutput(); inputPrompt = String(value); inputPromptActive = !!active; };
function consumedInput(value) {
  flush(); send('consumed-input', { prompt: inputPrompt, value: value ?? '', eof: value === null });
  inputPromptActive = false;
}
let pending = { stdout: '', stderr: '' };
function send(type, details = {}) { postMessage({ type, generation, ...details }); }
function flush() {
  for (const stream of ['stdout', 'stderr']) if (pending[stream]) {
    send('text', { stream, text: pending[stream], ...(stream === 'stdout' && inputPromptActive ? { inputPrompt: true } : {}) });
    pending[stream] = '';
  }
  if (deferred && !overflow) { deferred = false; send('deferred-output', { pending: false }); }
}
function finishOutput() {
  if (overflow) {
    pending = { stdout: '', stderr: '' };
    throw new Error(outputLimitMessage);
  }
  flush();
}
globalThis._pythonEditorText = (stream, value) => {
  if (!value || overflow) return;
  count += value.length;
  if (!preview) {
    if (count > LIMITS.output) { flush(); throw new Error(outputLimitMessage); }
    pending[stream] += value;
    if (pending[stream].length >= 1000 || value.includes('\n')) flush();
    return;
  }
  const end = previewLength(value, preview);
  if (end) {
    pending[stream] += value.slice(0, end);
    if (!preview.lines || !preview.chars || pending[stream].length >= 1000 || value.includes('\n')) flush();
  }
  if (end < value.length) {
    if (!deferred) { deferred = true; send('deferred-output', { pending: true }); }
    // 出力が速くても途中で例外にせず、停止時刻まで実行する。保持量は従来の上限内。
    if (count > LIMITS.output) {
      overflow = true;
      pending = { stdout: '', stderr: '' };
    } else pending[stream] += value.slice(end);
  }
};
globalThis._pythonEditorFigure = data => {
  if (++figures > LIMITS.figures || data.length > LIMITS.figureBytes * 1.4) throw new Error('グラフの数または大きさが上限を超えました。');
  flush(); send('figure', { data });
};
globalThis._pythonEditorFile = (name, data) => {
  if (++figures > LIMITS.figures) throw new Error('出力ファイルの数が上限を超えました。');
  flush(); send('file', { name, data });
};
let warming, stage;
function progress(text) {
  stage = text;
  if (current) send('status', { text });
}
async function loadResources(code) {
  if (!pyodide) {
    const { loadPyodide } = await import(PYODIDE_URL + 'pyodide.mjs');
    pyodide = await loadPyodide({ indexURL: PYODIDE_URL });
  }
  pyodide.runPython("import sys; sys.path.insert(0, '/home/pyodide') if '/home/pyodide' not in sys.path else None");
  const plot = /\b(matplotlib|japanize_matplotlib|japanize-matplotlib)\b/.test(code);
  if (plot) {
    progress('グラフのライブラリを準備しています…');
    await pyodide.loadPackage(['numpy', 'matplotlib']);
  } else if (/\bnumpy\b/.test(code)) await pyodide.loadPackage('numpy');
  if (/\bjapanize_matplotlib\b|japanize-matplotlib/.test(code)) {
    if (!pyodide.runPython("import importlib.util; importlib.util.find_spec('japanize_matplotlib') is not None")) {
      progress('日本語フォントを準備しています…');
      const directory = '/home/pyodide/japanize_matplotlib';
      pyodide.FS.mkdirTree(directory + '/fonts');
      for (const path of ['__init__.py', 'japanize_matplotlib.py', 'fonts/ipaexg.ttf']) {
        // GitHub Pages omits underscore-prefixed assets; keep the Python package name in the virtual filesystem.
        const assetPath = path === '__init__.py' ? 'init.py' : path;
        const response = await fetch(new URL('./vendor/japanize_matplotlib/' + assetPath, import.meta.url));
        if (!response.ok) throw new Error('日本語フォントを取得できませんでした。通信を確認して再実行してください。');
        let bytes = new Uint8Array(await response.arrayBuffer());
        // 原版のdistutilsはPython 3.12以降にない。matplotlib同梱のpackagingへ接続する。
        if (path === 'japanize_matplotlib.py') bytes = new TextEncoder().encode(new TextDecoder().decode(bytes)
          .replace('from distutils.version import LooseVersion', 'from packaging.version import Version as LooseVersion')
          .replace("LooseVersion(matplotlib.__version__) < '3.2'", "LooseVersion(matplotlib.__version__) < LooseVersion('3.2')"));
        pyodide.FS.writeFile(directory + '/' + path, bytes);
      }
    }
  }
  return plot;
}
async function prepare(code) {
  const plot = await loadResources(code);
  pyodide.runPython(PYTHON_DIAGNOSTICS, { filename: '<エディタ内部>' });
  pyodide.runPython(PYTHON_BRIDGE, { filename: '<エディタ内部>' });
  pyodide.runPython('_editor_reset_files()');
  if (plot) pyodide.runPython('_editor_plot_setup()');
  return plot;
}
self.onmessage = async ({ data }) => {
  if (data.type === 'preload-graphs') {
    if (warming || current || pyodide) return;
    stage = 'Pythonを準備しています…';
    // 教材や下書きは実行しない。初回実行が途中で届いたら同じ準備を待つ。
    warming = loadResources('matplotlib japanize_matplotlib').then(() => {
      pyodide.runPython("import matplotlib; matplotlib.use('agg', force=True); import matplotlib.pyplot; import japanize_matplotlib");
    }).catch(() => {
      // フォントが部分的に書かれた環境も破棄する。
      pyodide = null;
      progress('Pythonを準備しています…');
    }).finally(() => { warming = null; });
    return;
  }
  if (data.type === 'input') {
    if (pendingInput && data.generation === generation && data.inputId === pendingInput.id) {
      const { resolve } = pendingInput; pendingInput = null;
      resolve(data.eof ? null : data.value);
    }
    return;
  }
  if (data.type !== 'run' || current) return;
  preview = null; deferred = overflow = false;
  current = true; generation = data.generation; count = 0; figures = 0; inputPrompt = ''; inputPromptActive = false;
  pending = { stdout: '', stderr: '' };
  let globals, prepared = false;
  try {
    const setup = adaptColab(data.setupCode || ''), code = adaptColab(data.code || '');
    if (warming) { progress(stage); await warming; }
    const plot = await prepare(setup + '\n' + code);
    prepared = true;
    const lines = [...(data.stdin || [])];
    const control = data.inputBuffer ? new Int32Array(data.inputBuffer, 0, 2) : null;
    globalThis._pythonEditorInput = async () => {
      flush();
      let value;
      if (lines.length) value = lines.shift();
      else {
        value = await new Promise(resolve => {
          const id = ++inputSequence; pendingInput = { id, resolve };
          send('input', { inputId: id });
        });
        send('status', { text: '実行中' });
      }
      consumedInput(value);
      if (value !== null) send('text', { stream: 'input', text: value + '\n' });
      return { eof: value === null, value: value ?? '' };
    };
    pyodide.setStdin({ stdin: () => {
      if (lines.length) {
        const value = lines.shift();
        flush(); consumedInput(value); send('text', { stream: 'input', text: value + '\n' });
        return value;
      }
      if (!control) { consumedInput(null); return null; }
      Atomics.store(control, 0, 0);
      flush(); send('input');
      while (Atomics.load(control, 0) === 0) Atomics.wait(control, 0, 0);
      if (Atomics.load(control, 0) === 2) { consumedInput(null); return null; }
      // TextDecoderには共有メモリのviewを直接渡せないブラウザがある。
      const value = new TextDecoder().decode(new Uint8Array(data.inputBuffer, 8, Atomics.load(control, 1)).slice());
      consumedInput(value); send('text', { stream: 'input', text: value + '\n' });
      send('status', { text: '実行中' });
      return value;
    } });
    // 前問の変数を次の結果へ混ぜない。必要な前問コードは明示的に渡す。
    globals = pyodide.runPython("{'__name__': '__main__'}");
    pyodide.globals.set('_editor_namespace', globals);
    pyodide.globals.set('_editor_setup', setup);
    pyodide.globals.set('_editor_code', code);
    if (data.guardLoops) {
      const loopLine = code.includes('while') ? pyodide.runPython(LOOP_CHECK, { filename: '<エディタ内部>' }) : 0;
      preview = loopPolicy(loopLine);
      send('execution-start', { loopLine });
    }
    send('status', { text: '実行中' });
    // Catch in Python before the JS bridge logs an uncaught exception to stderr.
    const errorJSON = await pyodide.runPythonAsync(`
from pyodide.code import eval_code_async as _editor_eval
from pyodide.ffi import can_run_sync as _editor_can_run_sync
_editor_error_json = None
_editor_random_state = None
try:
    if ${Number.isSafeInteger(data.seed) ? 'True' : 'False'}:
        import random as _editor_random
        _editor_random_state = _editor_random.getstate()
        _editor_restore_random = _editor_random.setstate
        _editor_random.seed(${Number.isSafeInteger(data.seed) ? data.seed : 0})
    _editor_cache_source('<コード>', _editor_code)
    _editor_cache_source('<準備コード>', _editor_setup)
    if _editor_can_run_sync():
        _sys.stdin = _EditorInputStream()
    exec(compile(_editor_setup, '<準備コード>', 'exec'), _editor_namespace)
    _editor_result = await _editor_eval(_editor_code, globals=_editor_namespace, filename='<コード>', dedent=False)
    if _editor_result is not None:
        print(repr(_editor_result))
    if ${plot ? 'True' : 'False'}:
        import matplotlib.pyplot as _plt
        _plt.show()
except BaseException as _editor_exception:
    _editor_error_json = _editor_exception_json(_editor_exception)
finally:
    if _editor_random_state is not None:
        _editor_restore_random(_editor_random_state)
_editor_error_json
`, { filename: '<エディタ実行>' });
    finishOutput();
    if (errorJSON) send('error', JSON.parse(errorJSON));
    else send('done', { figures });
  } catch (e) {
    flush();
    let error = String(e.message || e), diagnostics;
    if (pyodide && e.type) {
      try {
        const formatted = JSON.parse(pyodide.runPython('_editor_exception_json(_sys.last_exc)'));
        if (formatted) ({ error, diagnostics } = formatted);
      } catch { /* Keep the original error if the diagnostic formatter itself fails. */ }
    }
    send('error', { error, diagnostics, outcome: prepared ? 'error' : 'environment_error' });
  }
  finally {
    globals?.destroy();
    if (pyodide) {
      for (const name of ['_editor_namespace', '_editor_setup', '_editor_code', '_editor_result', '_editor_error_json',
        '_editor_random', '_editor_random_state', '_editor_restore_random']) if (pyodide.globals.has(name)) pyodide.globals.delete(name);
      pyodide.runPython('import sys; sys.last_exc = None');
    }
    pendingInput = null;
    current = false;
  }
};
