/* 保存済みの固定テキストを端末内で確認する。受領・本人確認の代替にはしない。 */
(function (root, factory) {
  'use strict';
  const api = factory(typeof module === 'object' && module.exports ? require('./feedback.js') : root.HtmlGradingFeedback);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HtmlEditorLocalGrading = api;
})(typeof window === 'undefined' ? globalThis : window, function (feedback) {
  'use strict';
  const MAX_BYTES = 2 * 1024 * 1024;
  const DISPLAY_WAIT_MS = 5000;
  const canonical = value => value === null || typeof value !== 'object' ? JSON.stringify(value) : Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' : '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
  async function hash(text, crypto = globalThis.crypto) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }
  function select(catalog, proof) {
    if (!catalog || catalog.schema !== 1 || catalog.kind !== 'html-local-catalog-v1' || !Array.isArray(catalog.bindings) || !catalog.snapshots || !proof) throw Error('catalog_invalid');
    const bindings = catalog.bindings.filter(b => b.targetId === proof.assignmentId && b.templateVersion === proof.templateVersion && b.templateSha256 === proof.templateSha256);
    if (!bindings.length) throw Error('version_unavailable');
    if (bindings.some(b => canonical(b) !== canonical(bindings[0]))) throw Error('binding_ambiguous');
    const binding = bindings[0], snapshot = catalog.snapshots[binding.rubricSha256];
    if (!snapshot || snapshot.hash !== binding.rubricSha256 || snapshot.body.engineVersion !== binding.engineVersion || snapshot.body.engineSourceHash !== binding.engineSourceHash || snapshot.body.rubric.targetId !== binding.targetId || snapshot.body.rubric.version !== binding.rubricVersion) throw Error('binding_invalid');
    return {binding, snapshot};
  }
  // この関数だけをWorkerへ渡す。DOMもネットワークも使わず、HTMLを実行しない。
  function workerMain() {
    self.onmessage = event => {
      try {
        const input = event.data;
        if (input.engineVersion !== HtmlNormalConfiguredGrader.engineVersion || input.engineSourceHash !== HtmlNormalConfiguredGrader.engineSourceHash) throw Error('engine_mismatch');
        // gradeConfigured自身が凍結基準の構造を検査する（既存GASと同じ入口）。
        const result = HtmlNormalConfiguredGrader.gradeConfigured(input.source, input.compiled);
        const feedback = typeof HtmlImageCheckpoints === 'object' ? HtmlImageCheckpoints.inspect(input.source,input.compiled,result) : null;
        self.postMessage({ok:true,result,feedback});
      } catch { self.postMessage({ok:false}); }
    };
  }
  function create(options = {}) {
    const env = options.env || globalThis, assets = options.assets || env.HtmlLocalGradingAssets;
    const base = options.base || new URL('.', env.location.href).href;
    let loading, imageLoading;
    async function read(path, expected, limit) {
      const url = new URL(path, base);
      if (url.origin !== new URL(base).origin) throw Error('asset_origin');
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 12000);
      try {
        const r = await env.fetch(url.href, {signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if (!r.ok || r.url !== url.href) throw Error('asset_unavailable');
        const text = await r.text();
        if (new TextEncoder().encode(text).length > limit || await hash(text, env.crypto) !== expected) throw Error('asset_changed');
        return text;
      } finally { clearTimeout(timer); }
    }
    async function load() {
      if (!assets || assets.schema !== 1) throw Error('assets_unavailable');
      if (!loading) loading = (async () => {
        const [json, engine] = await Promise.all([read(assets.catalog,assets.catalogSha256,300000),read(assets.engine,assets.engineSha256,1500000)]);
        return {catalog:JSON.parse(json),engine};
      })().catch(error => { loading = null; throw error; });
      return loading;
    }
    async function grade({source,fileName,proof,signal}) {
      if (typeof source !== 'string' || !source.length || new TextEncoder().encode(source).length > MAX_BYTES || fileName !== proof?.assignmentId + '.html') throw Error('source_invalid');
      if (signal?.aborted) throw Error('cancelled');
      const {catalog,engine} = await load();
      if (signal?.aborted) throw Error('cancelled');
      const {binding,snapshot} = select(catalog,proof);
      if (await hash(canonical(snapshot.body),env.crypto) !== snapshot.hash) throw Error('rubric_changed');
      const sourceSha256 = await hash(source,env.crypto);
      // 導入課題の★は「受領」の項目。ブラウザで先に合格させない。
      if (binding.targetId === 'html11-01') return {status:'receipt-only',sourceSha256};
      if (binding.engineVersion !== assets.engineVersion || binding.engineSourceHash !== assets.engineSourceHash) throw Error('engine_unavailable');
      // 表示用の独立確認はHTML14だけ。失敗時は従来の凍結採点・確認待ちへ戻す。
      let imageEngine = '';
      if (binding.targetId === 'html14-01' && assets.imageCheckpoints && assets.imageCheckpointsSha256) {
        if (!imageLoading) imageLoading = read(assets.imageCheckpoints,assets.imageCheckpointsSha256,400000).catch(() => { imageLoading=null; return ''; });
        imageEngine = await imageLoading;
      }
      if (signal?.aborted) throw Error('cancelled');
      const checked = await new Promise((resolve,reject) => {
        let worker, url, timer, done = false;
        const finish = (error, value) => {
          if (done) return; done = true; clearTimeout(timer); worker?.terminate();
          if (url) env.URL.revokeObjectURL(url); signal?.removeEventListener('abort',cancel);
          if (error) reject(error); else resolve(value);
        };
        const cancel = () => finish(Error('cancelled'));
        try {
          url = env.URL.createObjectURL(new env.Blob([engine,'\n;',imageEngine,'\n;(',workerMain.toString(),')();'],{type:'text/javascript'}));
          worker = new env.Worker(url);
          signal?.addEventListener('abort',cancel,{once:true});
          if (signal?.aborted) { cancel(); return; }
          timer = setTimeout(() => finish(Error('grading_timeout')), options.timeoutMs || 10000);
          worker.onmessage = e => e.data?.ok ? finish(null,e.data) : finish(Error('grading_failed'));
          worker.onerror = () => finish(Error('grading_failed'));
          worker.postMessage({source,compiled:snapshot.body.rubric,engineVersion:binding.engineVersion,engineSourceHash:binding.engineSourceHash});
        } catch (error) { finish(error); }
      });
      const result = checked.result;
      if (!result || !['graded','needs_review'].includes(result.state) || result.rubricId !== binding.targetId || result.rubricVersion !== binding.rubricVersion || result.engineVersion !== binding.engineVersion || !Array.isArray(result.rules) || result.rules.some(r => !snapshot.body.rubric.rules.some(rule => rule.ruleId === r.ruleId))) throw Error('result_invalid');
      // 旧得点・旧採点版はそのまま。表示用の表を受領用assessmentへ混ぜない。
      const view = binding.targetId === 'html14-01' && feedback?.publicView(checked.feedback,binding.targetId);
      return {status:'checked',receipt:{kind:'html-local-result-v1',...binding,sourceSha256,result},...(view ? {feedback:view} : {})};
    }
    return Object.freeze({grade});
  }
  function panel(container, {grader,input,isCurrent,onReason,reasonNote,document = globalThis.document,timers = globalThis}) {
    const controller = new AbortController(); let disposed = false, finishDelay, gradingReady = false, displayedTable = null, completeResult = false, presentedResult = false;
    // 採点・GASフォームの準備はすぐ始め、結果の表示だけを最低5秒待つ。
    const delay = new Promise(resolve => { finishDelay = resolve; });
    const section = document.createElement('section'); section.className = 'local-grade-feedback';
    section.setAttribute('aria-busy','true');
    const heading = document.createElement('h3'); heading.textContent = 'このファイルの確認結果（端末内）';
    const status = document.createElement('div'); status.setAttribute('role','status'); status.className = 'local-grade-status';
    const message = document.createElement('span'); message.textContent = '保存した内容を採点しています…';
    const progress = document.createElement('span'); progress.className = 'local-grade-progress';
    progress.setAttribute('role','progressbar'); progress.setAttribute('aria-label','採点結果の表示準備');
    progress.setAttribute('aria-valuetext','結果を表示する準備をしています。');
    progress.setAttribute('style','--local-grade-wait:'+DISPLAY_WAIT_MS+'ms');
    const fill = document.createElement('span'); fill.className = 'local-grade-progress-fill'; fill.setAttribute('aria-hidden','true');
    progress.append(fill); status.append(message,progress);
    const timer = timers.setTimeout(() => {
      finishDelay();
      if (!gradingReady && !disposed) {
        message.textContent = '採点が続いています。このままお待ちください。';
        progress.setAttribute('aria-valuetext','採点が完了するまでお待ちください。');
      }
    }, DISPLAY_WAIT_MS);
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = 'この表示だけでは提出完了になりません。提出の完了はフォーム内の受領表示で確認してください。';
    section.append(heading,status,note); container.append(section);
    const targetId=input?.proof?.assignmentId || String(input?.fileName || '').replace(/\.html$/,'');
    function showTable(view, result, waiting, receipt) {
      const reason = !waiting && receipt && onReason ? (checkpoint,button) => onReason(checkpoint,receipt,button) : undefined;
      let table=view && feedback?.render(view,document,reason);
      if(!table) {
        // 任意の表部品が使えなくても、旧リストへ戻さず最小限の表を残す。
        table=document.createElement('table'); table.className='html-grade-table';
        table.setAttribute('aria-label','提出前の採点結果');
        const head=document.createElement('thead'), tr=document.createElement('tr');
        for(const text of ['対象','採点結果']) { const cell=document.createElement('th'); cell.setAttribute('scope','col'); cell.textContent=text; tr.append(cell); }
        head.append(tr);table.append(head);
        const body=document.createElement('tbody'), rows=Array.isArray(result?.rules) && result.rules.length ? result.rules.slice(0,40) : [{label:'この実習ファイル'}];
        for(const rule of rows) {
          const row=document.createElement('tr'), name=document.createElement('th'), cell=document.createElement('td');
          name.setAttribute('scope','row');name.textContent=String(rule.label || '確認項目').slice(0,160);
          const known=!waiting && typeof rule.passed === 'boolean';
          cell.textContent=known ? rule.passed ? '★' : '☆' : '確認待ち';
          if(known && rule.passed)cell.className='local-grade-star correct';
          row.append(name,cell);body.append(row);
        }
        table.append(body);
      }
      section.insertBefore(table,note);
      if (reason && reasonNote) section.insertBefore(reasonNote,note);
      displayedTable=table;presentedResult=true;
    }
    const completed = Promise.resolve().then(() => grader.grade({...input,signal:controller.signal})).then(async value => {
      gradingReady = true;
      if(value.status === 'unavailable')finishDelay();
      await delay;
      if (disposed) return null;
      if (!isCurrent()) { status.textContent = '内容が変わりました。保存して提出を準備し直してください。'; return null; }
      if (value.status === 'receipt-only' || value.status === 'unavailable') {
        showTable(feedback?.pending(null,targetId),null,true);
        status.textContent = value.status === 'receipt-only' ? '提出の受領は、受付が完了したときに確認されます。' : '提出フォームで選ぶファイルは、この画面では確認待ちとして表示します。';
        return value;
      }
      const result = value.receipt.result;
      const checked = feedback?.publicView(value.feedback,value.receipt.targetId) || feedback?.build(result) || feedback?.summary(result,targetId,false);
      const waiting=!checked && result.state !== 'graded';
      showTable(checked || feedback?.pending(result,targetId),result,waiting,value.receipt);
      status.textContent = waiting ? '自動確認できない項目は確認待ちとして表示しています。このまま提出できます。' : '保存した内容の確認が終わりました。';
      completeResult = !waiting; return value;
    }).catch(() => {
      completeResult = false;
      if (!disposed && isCurrent()) {
        status.textContent = '端末内での確認を利用できません。確認待ちのまま、下の提出フォームはそのまま使えます。';
        try { showTable(feedback?.pending(null,targetId),null,true); } catch { /* 表示の失敗で提出フォームを止めない。 */ }
      }
      return null;
    }).finally(() => {
      timers.clearTimeout(timer); finishDelay();
      if (!disposed) section.setAttribute('aria-busy','false');
    });
    return {completed,hasCompleteResult() { return !disposed && completeResult; },hasPresentedResult() { return !disposed && presentedResult; },dispose() { disposed = true; timers.clearTimeout(timer); finishDelay(); controller.abort(); feedback?.dispose(displayedTable); section.remove(); }};
  }
  return Object.freeze({create,panel,select,canonical,hash,MAX_BYTES});
});
