import { LIMITS } from './core.mjs';
import { loopPolicy } from './loop-guard.mjs?v=loops-1227';

// Workerを捨てればSharedArrayBufferがない環境でも確実に停止できる。
export class PythonRunner {
  constructor(onEvent, options = {}) {
    this.onEvent = onEvent;
    this.makeWorker = options.makeWorker || (() => new Worker(new URL('./worker.mjs?v=course-checks-1231', import.meta.url), { type: 'module' }));
    this.runMs = options.runMs || LIMITS.runMs;
    this.generation = 0;
    this.worker = null;
    this.active = false;
  }
  preloadGraphs() {
    if (this.active || this.worker) return;
    try {
      const worker = this.worker = this.makeWorker();
      // 先読みだけの失敗なら、次の実行で通常どおり作り直す。
      worker.onerror = () => {
        if (worker === this.worker && !this.active) this.dispose();
      };
      worker.postMessage({ type: 'preload-graphs' });
    } catch { this.dispose(); }
  }
  run(request) {
    if (this.active) throw new Error('実行中です。停止してから再実行してください。');
    this.active = true;
    this.autoStop = null;
    this.deferredOutput = false;
    const generation = ++this.generation;
    try {
      this.worker ||= this.makeWorker();
      this.inputBuffer = typeof WebAssembly.Suspending !== 'function' && globalThis.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' ? new SharedArrayBuffer(65536) : null;
      this.worker.onmessage = ({ data }) => {
        if (!this.active || generation !== this.generation || data.generation !== generation) return;
        if (data.type === 'execution-start') {
          this.pauseClock();
          const { loopLine } = data;
          const { ms } = loopPolicy(loopLine);
          if (ms < this.remainingMs) {
            this.autoStop = loopLine
              ? loopLine + '行目で無限ループを検出したため、約' + ms / 1000 + '秒で自動停止しました。'
              : '実行が約' + ms / 1000 + '秒続いたため、自動停止しました。無限ループになっていないか確認しましょう。';
            this.remainingMs = ms;
          }
          this.resumeClock();
          return;
        }
        if (data.type === 'deferred-output') { this.deferredOutput = data.pending; return; }
        if (['done', 'error'].includes(data.type)) {
          this.active = false;
          clearTimeout(this.timer);
          this.waiting = false;
        }
        if (data.type === 'input') { this.waiting = true; this.inputId = data.inputId; this.pauseClock(); }
        this.onEvent(data);
      };
      this.worker.onerror = () => this.fail('Pythonの実行環境を読み込めませんでした。通信を確認して再実行してください。', generation);
      this.remainingMs = this.runMs;
      this.resumeClock();
      this.worker.postMessage({ ...request, type: 'run', generation, inputBuffer: this.inputBuffer });
      this.onEvent({ type: 'status', generation, text: 'Pythonを準備しています…' });
    } catch (e) { this.fail(String(e.message || e), generation); }
    return generation;
  }
  pauseClock() {
    clearTimeout(this.timer);
    this.remainingMs = Math.max(0, this.remainingMs - (performance.now() - this.startedAt));
  }
  resumeClock() {
    this.startedAt = performance.now();
    const generation = this.generation;
    this.timer = setTimeout(() => {
      if (!this.active || this.waiting || generation !== this.generation) return;
      if (!this.autoStop) return this.stop('実行時間の上限で停止しました。');
      const note = this.deferredOutput ? '出力は先頭の一部だけを表示しています。' : '';
      this.stop(this.autoStop + note, true);
    }, this.remainingMs);
  }
  fail(message, generation) {
    this.dispose();
    this.onEvent({ type: 'error', generation, error: message, outcome: 'environment_error' });
  }
  input(value, eof = false) {
    if (!this.active || !this.waiting) return false;
    if (typeof value !== 'string' || value.length > LIMITS.code) throw new Error('入力が長すぎます。');
    if (!this.inputBuffer) {
      this.worker.postMessage({ type: 'input', generation: this.generation, inputId: this.inputId, value, eof });
      this.waiting = false;
      this.resumeClock();
      return true;
    }
    const bytes = new TextEncoder().encode(value);
    if (bytes.length > this.inputBuffer.byteLength - 8) throw new Error('入力が長すぎます。');
    const control = new Int32Array(this.inputBuffer, 0, 2);
    new Uint8Array(this.inputBuffer, 8).set(bytes);
    Atomics.store(control, 1, bytes.length);
    Atomics.store(control, 0, eof ? 2 : 1);
    Atomics.notify(control, 0);
    this.waiting = false;
    this.resumeClock();
    return true;
  }
  stop(reason = '実行を停止しました。', automatic = false) {
    const generation = this.generation;
    this.dispose();
    ++this.generation;
    this.onEvent({ type: 'stopped', generation, text: reason, automatic, truncated: this.deferredOutput });
  }
  dispose() {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.active = false;
    this.waiting = false;
    this.inputBuffer = null;
    this.inputId = null;
  }
}
