const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../editor.js'), 'utf8');
const ids = [...new Set([...source.matchAll(/\$\('([^']+)'\)/g)].map(match => match[1]))];
const htmlIds = new Set([...fs.readFileSync(require.resolve('../index.html'), 'utf8').matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
for (const id of ids) assert.ok(htmlIds.has(id), `editor.js が index.html にない #${id} を参照しています`);
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

class Node {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.listeners = new Map();
    this.style = {display:'', setProperty(key, value) { this[key] = value; }}; this.dataset = {}; this.hidden = false;
    this.disabled = false; this.open = false; this.value = ''; this.textContent = '';
    this.className = ''; this.files = []; this.isConnected = true; this.attributes = {};
    this.classList = {toggle() {}, add() {}, remove() {}};
  }
  append(...nodes) { this.children.push(...nodes); }
  after(node) { this.afterNode=node; }
  appendChild(node) { this.children.push(node); return node; }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(name, fn) { (this.listeners.get(name) || this.listeners.set(name, []).get(name)).push(fn); }
  removeEventListener(name, fn) { this.listeners.set(name, (this.listeners.get(name) || []).filter(listener => listener !== fn)); }
  dispatch(name, extra = {}) { for (const fn of this.listeners.get(name) || []) fn({currentTarget:this, target:this, preventDefault() {}, ...extra}); }
  click() { this.clicked = (this.clicked || 0) + 1; this.dispatch('click'); }
  focus() { this.focused = true; }
  remove() { this.removed = true; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
  cloneNode() { return new Node(this.tagName); }
  getBoundingClientRect() { return {top:100, bottom:144, left:0, width:640, height:44}; }
  setPointerCapture() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

function makeHarness({permission = 'granted', remembered = true, readOnly = false, recoveryItems = [], memoryFails = false, v3=false, localDownloads=null, failWrite=false, failReadAfterWrite=false, nativePicker=true, recoveryFaults={}, sharedDisplay=null, hintProof=null, hintStorage=null} = {}) {
  const nodes = Object.fromEntries([...htmlIds].map(id => [id, new Node()]));
  nodes.app = new Node(); nodes.actionDialog = new Node('dialog');
  nodes.recoveryWarning.hidden = true; nodes.recoveryState.hidden = true;
  const documentEvents = new Map();
  const document = {
    body:new Node('body'), documentElement:new Node('html'), activeElement:null,
    getElementById:id => {
      if (!nodes[id]) throw Error(`index.html にない #${id} が参照されました`);
      return nodes[id];
    },
    createElement:tag => new Node(tag), createTextNode:text => ({textContent:text}),
    addEventListener:(name, fn) => { (documentEvents.get(name) || documentEvents.set(name, []).get(name)).push(fn); },
    dispatch(name) { for (const fn of documentEvents.get(name) || []) fn({target:null}); },
    querySelector:() => null, querySelectorAll:() => []
  };
  const windowEvents = new Map();
  const picker = {mode:'inside', file:{kind:'file', name:'sample.html'}};
  const handle = {kind:'directory', name:'HTML実習', async entries() {}, async queryPermission() { return permission; }, async requestPermission() { this.requests = (this.requests || 0) + 1; return 'granted'; }, async resolve(file) { return picker.mode === 'outside' || file !== picker.file ? null : ['sample.html']; }};
  const calls = {reconnect:[], scan:0, openDirectory:0, disconnect:0, forget:0, downloads:0, writes:0, pickers:[]};
  const disk=new Map([['sample.html','old saved content']]);
  class FakeFs {
    constructor() { this.dirHandle = null; this.readOnly = readOnly; this.files = readOnly ? ['sample.html'] : []; this.fileEntries=disk; }
    isSupported() { return true; }
    isConnected() { return Boolean(this.dirHandle) && !this.readOnly; }
    getDirectoryName() { return this.dirHandle ? this.dirHandle.name : ''; }
    getFileList() { return this.files; }
    async reconnectDirectory(folder, options = {}) {
      calls.reconnect.push(options);
      if (permission !== 'granted' && !options.requestPermission) return false;
      if (options.requestPermission) await folder.requestPermission();
      this.dirHandle = folder; this.readOnly = false; this.files = ['sample.html']; return true;
    }
    async openDirectory() { calls.openDirectory++; this.dirHandle = handle; this.readOnly = false; this.files = ['sample.html']; return handle.name; }
    async scanDirectory() { calls.scan++; return this.files; }
    async importFiles(files) {
      const first = [...files][0];
      this.files = [...files].map(file => file.name); this.imported = first;
      this.readOnly = true; this.dirHandle = null; return this.files;
    }
    async readFile(path) { if(failReadAfterWrite&&calls.writes)throw Error('synthetic read failure');return this.imported ? Buffer.from(await this.imported.arrayBuffer()).toString('utf8') : disk.get(path); }
    async withWriteLock(action) { return action(); }
    async hasFile(path) { return disk.has(path); }
    async writeNewFile(path,value) { return this.writeFile(path,value); }
    async writeFile(path,value) { if(failWrite)throw Error('synthetic write failure');disk.set(path,value);calls.writes++; }
    disconnect() { calls.disconnect++; this.dirHandle = null; this.files = []; this.readOnly = false; }
    onChange() { return () => {}; }
  }
  const wrapper = new Node();
  const cm = {value:'', listeners:{}, gutterMarkers:new Map(), setOption() {}, getWrapperElement:() => wrapper, setValue(value) { this.value = value; }, getValue() { return this.value; }, clearHistory() {}, on(name, fn) { this.listeners[name] = fn; }, refresh() {}, markText() {}, posFromIndex() { return {}; }, replaceSelection() {},
    clearGutter(gutter) { for (const key of this.gutterMarkers.keys()) if (key.startsWith(gutter + ':')) this.gutterMarkers.delete(key); },
    setGutterMarker(line, gutter, marker) { this.gutterMarkers.set(gutter + ':' + line, marker); }};
  const memory = {async load() { return remembered ? handle : null; }, async save() {}, async forget() { calls.forget++; }};
  const testTimeout = (fn, delay) => {
    const timer = setTimeout(fn, delay);
    if (delay >= 1000) timer.unref();
    calls.timers ||= []; calls.timers.push({fn, delay, timer});
    return timer;
  };
  const context = {
    window:null, document, console, location:{href:'https://joho.kaijo.ed.jp/tools/htmleditor/index.html?lesson=html11'}, HtmlEditorModes:require('../modes.js'), confirm:()=>true, setTimeout:testTimeout, clearTimeout, requestAnimationFrame:fn => fn(),
    crypto:{randomUUID:() => 'test-document'}, indexedDB:{}, localStorage:hintStorage || {}, Blob:class {}, URL:{createObjectURL() { calls.downloads++; return 'blob:test'; }, revokeObjectURL() {}},
    CodeMirror:{fromTextArea:(node, options) => { calls.cmOptions = options; return cm; }}, HtmlFileSystem:FakeFs,
    HtmlEditorFolderMemory:{create:() => { if (memoryFails) throw Error('IndexedDB unavailable'); return memory; }},
    HtmlEditorRecovery:{create:() => {
      if (recoveryFaults.unavailable) throw Error('synthetic recovery unavailable');
      return {save() {
        calls.recoverySaves = (calls.recoverySaves || 0) + 1;
        if (recoveryFaults.fail) throw Object.assign(Error('synthetic quota exceeded'), {name:'QuotaExceededError'});
      }, list:() => ({items:recoveryItems.map(item=>({mode:'lesson',...item})), errors:[]})};
    }},
    HtmlPreview:class extends require('../preview.js') {
      constructor(options) { super(options); calls.preview = this; calls.previewOptions = options; calls.previewUpdates = []; this.transform = value => value; }
      update(...args) { calls.previewUpdates.push(args); super.update(...args); }
    },
    HtmlEditorDiagnostics:require('../diagnostics.js'), HtmlEditorHintUsage:require('../hint-usage.js'), HtmlEditorClipboard:require('../clipboard.js'), CSS:{supports:() => true},
    HtmlPracticeEditor:{lessons:() => [{id:'html11', title:'HTML', files:[]}], taskForFile:() => null, inspect:() => hintProof, submission() {}},
    HtmlEditorWorkflow:{distribution:() => ({message:'', kind:'ready'}), submission:() => ({ready:false, message:''})},
    HtmlEditorOnboarding:{assess:() => ({active:false, ready:false, steps:[], message:''})},
    HtmlEditorStartup:{ready:() => true, catalogState:() => 'ready', fail() { throw Error('startup failed'); }},
    HtmlEditorNavigationMount:options => {
      calls.navigationOptions = options;
      options.onSelect({lessonId:'html11', taskId:'', hash:''});
      return {selection:{lessonId:'html11', taskId:''}, navigate(value) { options.onSelect(value); }, request:async () => {}};
    },
    HtmlLessons:{LESSONS:[]}, pages:{}, htmlPracticeLinks:{},
    JohoUI:{theme() {}, tooltip() {}}, JohoToolHelp:{create() {}},
    HtmlEditorLayout:{mount:() => ({refresh() {}, toggle() {}, setCollapsed() {}, reset() {}})},
    addEventListener:(name, fn) => { (windowEvents.get(name) || windowEvents.set(name, []).get(name)).push(fn); }
  };
  context.window = context;
  if (sharedDisplay) {
    const data = new Map(sharedDisplay.legacy ? [['joho.htmleditor.ui.v1', JSON.stringify(sharedDisplay.legacy)]] : []);
    data.set('unrelated','keep');
    context.localStorage = {getItem:key => data.get(key) ?? null, setItem:(key,value) => data.set(key,value)};
    const state = {version:1,textScale:117,textSize:'large',codeWrap:false,codeWrapExplicit:false,lineSpacing:'standard',theme:'dark',resolvedTheme:'dark',...sharedDisplay.state};
    const api = {
      version:1,getState:() => ({...state}),hasStoredPreferences:() => sharedDisplay.stored !== false,
      setContext() { if (!state.codeWrapExplicit) state.codeWrap = true; },
      setPreferences(patch) {
        Object.assign(state,patch);
        state.textSize = state.textScale >= 115 ? 'xlarge' : state.textScale > 105 ? 'large' : 'standard';
        for (const listener of documentEvents.get('joho:display-settings-change') || []) listener({detail:{state:{...state}}});
      },
      reset() { this.setPreferences({textScale:100,lineSpacing:'standard',theme:'system',codeWrap:true,codeWrapExplicit:false}); }
    };
    context.siteDisplaySettings = api;
    context.siteDisplaySettingsUI = {createPanel:() => sharedDisplay.noPanel ? null : {element:new Node()}};
    calls.sharedDisplay = {api,data,root:document.documentElement};
  }
  if (nativePicker) context.showOpenFilePicker = async options => {
    calls.pickers.push(options);
    if (picker.mode === 'cancel') throw Object.assign(Error('picker canceled'), {name:'AbortError'});
    return [picker.file];
  };
  context.HTML_LOCAL_V3_CONFIG={enabled:v3,identityUrl:'https://script.google.com/macros/s/SYNTHETIC/exec'};
  context.HtmlEditorLocalDownloads=localDownloads;
  vm.runInNewContext(source, context, {filename:'editor.js'});
  for (const fn of windowEvents.get('DOMContentLoaded') || []) fn();
  return {nodes, handle, calls, cm, tick, disk, windowEvents, picker, context};
}

async function hintHarness() {
  const values = new Map();
  const storage = {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value),
    removeItem:key => values.delete(key), key:index => [...values.keys()][index], get length() { return values.size; }};
  const app = makeHarness({remembered:false, hintStorage:storage, hintProof:{assignmentId:'html12-01',
    fileName:'html12-01.html', localFileId:'a'.repeat(32), marker:'<!-- synthetic -->'}});
  await app.tick();
  app.nodes.fileInput.files = [{name:'html12-01.html', size:40, async arrayBuffer() { return Buffer.from('<html>\n<body>\n<imgg>\n</body>\n</html>'); }}];
  app.nodes.fileInput.dispatch('change'); await app.tick();
  app.calls.previewOptions.onDiagnostics({valid:false,errors:[{line:3,code:'tag-unknown',message:'検証用のエラー'},
    {line:3,code:'tag-unclosed',message:'同じ行の別のエラー'}]});
  const usage = () => [...values].filter(([key]) => key.startsWith('joho.htmleditor.hints.v1:'))
    .map(([, raw]) => JSON.parse(raw))[0];
  const choose = async value => { app.nodes.actionButtons.children.find(node => node.dataset.choice === value).click(); await app.tick(); };
  return {...app,usage,choose};
}

test('ヒントの同意前・取消では行番号ボタンも利用記録も出さず、確認文と選択肢を保持する', async () => {
  const app = await hintHarness(), source = app.cm.value;
  assert.deepEqual(Array.from(app.calls.cmOptions.gutters), ['CodeMirror-linenumbers']);
  assert.equal(app.cm.gutterMarkers.size,0); assert.equal(app.usage(),undefined);
  app.nodes.findErrorsBtn.click(); await app.tick();
  assert.equal(app.nodes.actionTitle.textContent,'ヒントを使う前に');
  assert.deepEqual(app.nodes.actionBody.children.map(node=>node.textContent),[
    'まずは自分でコードを見直してみましょう。',
    'ヒントを使うと、その利用履歴が提出時に授業担当者へ送られます。']);
  assert.deepEqual(app.nodes.actionButtons.children.map(node=>node.textContent),['ヒントを使う','自分で見直す']);
  await app.choose('cancel');
  assert.equal(app.cm.gutterMarkers.size,0); assert.equal(app.usage(),undefined); assert.equal(app.cm.value,source);
});

test('同意後の行番号ボタンで従来どおり場所1回・詳細1回を記録し、編集で通常番号へ戻す', async () => {
  const app = await hintHarness(), source = app.cm.value;
  app.nodes.findErrorsBtn.click(); await app.tick(); await app.choose('use');
  assert.equal(app.cm.gutterMarkers.size,1,'同じ行の複数エラーは1つのボタン');
  const marker = app.cm.gutterMarkers.get('CodeMirror-linenumbers:2');
  assert.equal(marker.textContent,'3'); assert.equal(marker.attributes['cm-ignore-events'],'true');
  assert.equal(marker.attributes['aria-label'],'3行目のエラーのヒントを表示');
  assert.equal(app.usage().consent,true); assert.equal(app.usage().usage.locationRequests,1);
  assert.equal(app.usage().usage.detailRequests,0); assert.equal(app.cm.value,source);
  marker.focus(); marker.dispatch('mouseenter');
  assert.equal(app.usage().usage.detailRequests,0,'フォーカス・ホバーは詳細利用に数えない');
  marker.click(); await app.tick();
  assert.equal(app.nodes.actionTitle.textContent,'3行目のヒント');
  assert.deepEqual(app.nodes.actionBody.children.slice(0,2).map(node=>node.textContent),['検証用のエラー','同じ行の別のエラー']);
  assert.equal(app.usage().usage.locationRequests,1); assert.equal(app.usage().usage.detailRequests,1);
  assert.deepEqual(app.usage().usage.events.map(({kind,line,code})=>({kind,line,code})),[
    {kind:'locations',line:undefined,code:undefined},{kind:'detail',line:3,code:'tag-unknown'}]);
  await app.choose('close');
  app.nodes.findErrorsBtn.click(); await app.tick();
  assert.equal(app.nodes.actionDialog.open,false,'同意済みの確認は再表示しない');
  assert.equal(app.usage().usage.locationRequests,2); assert.equal(app.usage().usage.detailRequests,1);
  app.cm.value += '\n'; app.cm.listeners.change();
  assert.equal(app.cm.gutterMarkers.size,0); assert.equal(app.nodes.findErrorsBtn.hidden,true);
  marker.click(); await app.tick();
  assert.equal(app.nodes.actionDialog.open,false); assert.equal(app.usage().usage.detailRequests,1);
});

test('プレビューのtitleはテキスト表示し、未設定・構造不足・CSS切替で古い題名を残さない', async () => {
  const app = makeHarness({remembered:false});
  await app.tick();
  assert.equal(app.calls.previewOptions.onNavigate, undefined, 'リンク移動を編集対象・教材変更へ接続しない');
  app.calls.previewOptions.onTitle('海城 & <img src=x>');
  assert.equal(app.nodes.previewTitle.textContent, '海城 & <img src=x>');
  assert.equal(app.nodes.previewTitle.hidden, false);
  assert.equal(app.nodes.previewTitle.dataset.tip, 'HTMLのtitleタグ：海城 & <img src=x>');
  app.calls.previewOptions.onTitle('');
  assert.equal(app.nodes.previewTitle.textContent, 'タイトル未設定');
  app.calls.previewOptions.onTitle(null);
  assert.equal(app.nodes.previewTitle.textContent, '');
  assert.equal(app.nodes.previewTitle.hidden, true);
  app.nodes.fileInput.files = [{name:'style.css', size:0, async arrayBuffer() { return Buffer.from(''); }}];
  app.nodes.fileInput.dispatch('change'); await app.tick();
  app.calls.previewOptions.onTitle('');
  assert.equal(app.nodes.previewTitle.textContent, '');
  assert.equal(app.nodes.previewTitle.hidden, true);
});

test('共通表示パネルを再利用し、微調整値・行間を編集表示だけに適用する', async () => {
  const app = makeHarness({remembered:false,sharedDisplay:{}}); await app.tick();
  assert.equal(app.nodes.editorDisplaySettings.hidden,false);
  assert.equal(app.nodes.legacyDisplaySettings.hidden,true);
  assert.equal(app.calls.sharedDisplay.root.dataset.editorDisplay,'shared');
  assert.equal(app.calls.sharedDisplay.root.style['--ui-size'],'17.4px');
  app.calls.sharedDisplay.api.setPreferences({textScale:137,lineSpacing:'relaxed'});
  assert.equal(app.calls.sharedDisplay.root.style['--ui-size'],'21.4px');
  assert.equal(app.calls.sharedDisplay.root.style['--editor-code-line-height'],'1.9');
  assert.equal(app.calls.writes,0); assert.equal(app.cm.value,'');
});
test('共通表示の保存値がない初回だけ旧設定を引継ぎ、初期値復帰後は古い表示を復活させない', async () => {
  const app = makeHarness({remembered:false,sharedDisplay:{stored:false,legacy:{theme:'light',textSize:'largest'}}}); await app.tick();
  assert.equal(app.calls.sharedDisplay.api.getState().textScale,120);
  assert.equal(app.calls.sharedDisplay.api.getState().theme,'light');
  app.calls.sharedDisplay.api.reset();
  assert.deepEqual(JSON.parse(app.calls.sharedDisplay.data.get('joho.htmleditor.ui.v1')),{theme:'auto',textSize:'standard'});
  assert.equal(app.calls.sharedDisplay.data.get('unrelated'),'keep');
  assert.equal(app.calls.forget,0); assert.equal(app.calls.writes,0);
  const existing = makeHarness({remembered:false,sharedDisplay:{legacy:{theme:'light',textSize:'largest'}}}); await existing.tick();
  assert.equal(existing.calls.sharedDisplay.api.getState().textScale,117,'共通の微調整値を旧プリセットで上書きしない');
});
test('共通パネルだけが欠けても既存の表示選択と編集・保存の入口を残す', async () => {
  const app = makeHarness({remembered:false,sharedDisplay:{noPanel:true}}); await app.tick();
  assert.equal(app.nodes.legacyDisplaySettings.hidden,false);
  assert.equal(app.nodes.displayNotice.hidden,false);
  app.nodes.sizeSelect.value='large'; app.nodes.sizeSelect.dispatch('change');
  assert.equal(app.calls.sharedDisplay.api.getState().textScale,110);
  assert.equal(app.nodes.openFilesBtn.disabled,false);
});
test('例文の一時拡大は外側操作だけをinertにし、閉じると元の状態と読書位置へ戻す', async () => {
  const app=makeHarness({remembered:false}); await app.tick();
  const scroll=[];
  app.nodes.lessonIframe.contentDocument={}; app.nodes.lessonIframe.contentWindow={scrollTo:(...args) => scroll.push(args)};
  app.nodes.workspace.inert=false; app.nodes.paneNav.inert=true; app.nodes.splitLeft.inert=false;
  app.calls.navigationOptions.onExampleExpanded({open:true,scrollX:0,scrollY:240});
  assert.equal(app.nodes.workspace.inert,true); assert.equal(app.nodes.splitLeft.inert,true);
  app.calls.navigationOptions.onExampleExpanded({open:false,scrollX:0,scrollY:240});
  assert.equal(app.nodes.workspace.inert,false); assert.equal(app.nodes.paneNav.inert,true); assert.equal(app.nodes.splitLeft.inert,false);
  assert.deepEqual(scroll,[[0,240]]); assert.equal(app.calls.writes,0); assert.equal(app.cm.value,'');
});

test('起動時は許可済みフォルダだけを再接続し、文書・復旧候補は自動で開かない', async () => {
  const app = makeHarness({permission:'granted', recoveryItems:[{fileName:'old.html', content:'old'}]});
  await app.tick(); await app.tick();
  assert.equal(app.calls.reconnect.length, 1);
  assert.equal(Object.keys(app.calls.reconnect[0]).length, 0);
  assert.equal(app.nodes.emptyState.hidden, false);
  assert.equal(app.nodes.folderAlert.hidden, true);
  assert.equal(app.nodes.currentFileLabel.textContent, '');
  assert.equal(app.nodes.actionDialog.open, false);
  assert.equal(app.nodes.restoreBtn.clicked, undefined);
});

test('prompt の起動時は要求せず、明示的な再接続だけが requestPermission を行う', async () => {
  const app = makeHarness({permission:'prompt'});
  await app.tick();
  assert.equal(app.calls.reconnect.length, 1);
  assert.equal(Object.keys(app.calls.reconnect[0]).length, 0);
  assert.equal(app.handle.requests, undefined);
  app.nodes.reconnectFolderBtn.dispatch('click');
  await app.tick();
  assert.equal(app.calls.reconnect.length, 2);
  assert.equal(app.calls.reconnect[1].requestPermission, true);
  assert.equal(app.handle.requests, 1);
});

test('開くはOSのファイル選択を使い、接続済みフォルダ内の保存先を保つ', async () => {
  const app = makeHarness();
  await app.tick(); await app.tick();
  app.nodes.openFilesBtn.dispatch('click');
  await app.tick();
  assert.equal(app.calls.pickers.length, 1);
  assert.equal(app.calls.pickers[0].startIn, app.handle);
  assert.equal(app.calls.pickers[0].multiple, false);
  assert.equal(app.calls.scan, 1);
  assert.equal(app.nodes.currentFileLabel.textContent, 'sample.html');
  assert.equal(app.nodes.actionDialog.open, false, 'エディタ内のファイル一覧は開かない');
  app.cm.setValue('saved via native selection');
  app.nodes.saveBtn.click(); await app.tick();
  assert.equal(app.disk.get('sample.html'), 'saved via native selection');
  assert.equal(app.calls.previewUpdates.at(-1)[0], 'saved via native selection');
});

test('接続解除は記憶を忘れる', async () => {
  const separate = makeHarness();
  await separate.tick(); await separate.tick();
  separate.nodes.disconnectBtn.dispatch('click');
  await separate.tick();
  assert.equal(separate.calls.forget, 1);
  assert.equal(separate.calls.disconnect, 1);
});

for (const mode of ['cancel', 'outside']) test('OSのファイル選択の '+mode+' では編集中の文書・保存先を変えない', async () => {
  const app = makeHarness(); await app.tick(); await chooseSample(app);
  app.cm.setValue('unsaved edits'); app.picker.mode = mode;
  const scans = app.calls.scan;
  app.nodes.openFilesBtn.click(); await app.tick();
  assert.equal(app.cm.getValue(), 'unsaved edits');
  assert.equal(app.disk.get('sample.html'), 'old saved content');
  assert.equal(app.calls.scan, scans, '中止・フォルダ外の選択では再走査しない');
  assert.equal(app.nodes.actionDialog.open, false);
  if (mode === 'outside') assert.match(app.nodes.toast.textContent, /実習フォルダの外/);
  else assert.doesNotMatch(app.nodes.toast.textContent, /picker canceled/);
  app.nodes.saveBtn.click(); await app.tick();
  assert.equal(app.disk.get('sample.html'), 'unsaved edits', '元の文書は引き続き上書き保存できる');
});

for (const options of [{remembered:false}, {nativePicker:false}]) test('未接続・OS選択API非対応でも標準のファイル選択を開く '+JSON.stringify(options), async () => {
  const app = makeHarness(options); await app.tick();
  app.nodes.openFilesBtn.click(); await app.tick();
  assert.equal(app.nodes.fileInput.clicked, 1);
  assert.equal(app.calls.pickers.length, 0);
  assert.equal(app.nodes.actionDialog.open, false);
});

test('フォルダ記憶が使えない環境でも、今回だけの接続を解除できる', async () => {
  const app = makeHarness({remembered:false, memoryFails:true});
  await app.tick();
  app.nodes.settingsFolderBtn.dispatch('click');
  await app.tick();
  assert.equal(app.calls.openDirectory, 1);
  app.nodes.actionButtons.children.at(-1).click(); // ファイル一覧の「閉じる」
  await app.tick();
  app.nodes.disconnectBtn.dispatch('click');
  await app.tick();
  assert.equal(app.calls.disconnect, 1);
  assert.match(app.nodes.folderMemoryNotice.textContent, /今回の接続だけを解除/);
});

test('読取専用の保存と復旧候補はMacへ書込・自動ダウンロードを行わない', async () => {
  const app = makeHarness({remembered:false, readOnly:true});
  await app.tick();
  app.nodes.fileInput.files = [{name:'sample.html', size:9, async arrayBuffer() { return Buffer.from('<p>ok</p>'); }}];
  app.nodes.fileInput.dispatch('change');
  await app.tick(); await app.tick();
  assert.equal(app.nodes.currentFileLabel.textContent, 'sample.html');
  app.nodes.saveBtn.dispatch('click');
  await app.tick();
  assert.equal(app.calls.downloads, 0);
  assert.equal(app.calls.writes, 0);
  assert.equal(app.nodes.actionDialog.open, true, '保存方法を選ぶまでコピーをダウンロードしない');

  const recovery = makeHarness({remembered:false, recoveryItems:[{fileName:'old.html', content:'old', kind:'auto', savedAt:0}]});
  await recovery.tick();
  recovery.nodes.restoreBtn.dispatch('click');
  await recovery.tick();
  assert.equal(recovery.calls.writes, 0);
  assert.equal(recovery.calls.downloads, 0);
  assert.equal(recovery.nodes.currentFileLabel.textContent, '', '候補を表示するだけでは復旧しない');
  const list = recovery.nodes.actionBody.children.find(node => node.className === 'recovery-list');
  assert.ok(list, '復旧候補を表示する');
  list.children[0].click();
  await recovery.tick(); await recovery.tick();
  assert.equal(recovery.cm.getValue(), 'old');
  assert.equal(recovery.nodes.currentFileLabel.textContent, 'old.html');
  assert.equal(recovery.calls.writes, 0, '復旧はMacへ書き込まない');
});
test('v3実エディタ起動は既存proofを読むだけ。確認・切替・最新取得は明示操作のみ',async()=>{
 const calls={load:0,register:0,panel:0};let state={status:'missing',label:''};
 const localDownloads={create:()=>({load:async()=>{calls.load++;return state;},register:async()=>{calls.register++;state={status:'ready',label:'synthetic'};},
  createPanel(){calls.panel++;return {canClose:()=>true,dispose(){}};}})};
 const h=makeHarness({v3:true,localDownloads});await h.tick();await h.tick();
 const box=h.nodes.toolbar.children.find(n=>n.className==='identity-toolbar'),confirm=box.children[1].children[1].children.find(n=>n.textContent==='学校アカウントを確認する');
 assert(box);assert.equal(calls.load,1);assert.equal(calls.register,0);assert.equal(calls.panel,0);
 assert.equal(box.children[1].children[0].textContent,'⚠️未接続','未確認時はユーザーIDを表示しない');
 const warning=h.nodes.toolbar.afterNode;assert.equal(warning.className,'identity-alert');assert.equal(warning.hidden,false);assert.match(warning.children[0].textContent,/未確認/);
 assert.equal(h.nodes.currentFileLabel.textContent,'');assert.equal(h.calls.downloads,0);assert.equal(h.calls.writes,0);
 confirm.click();await h.tick();assert.equal(calls.register,1);assert.equal(confirm.hidden,true);
 assert.equal(box.children[1].children[0].textContent,'synthetic');
 assert.equal(box.children[0].textContent,'');assert.equal(box.children[0].hidden,true,'氏名/IDボタンと警告の消去で確認状態を示す');
 assert.equal(warning.hidden,true,'本人確認済みなら赤い警告を消す');
 const second=makeHarness({v3:true,localDownloads});await second.tick();assert.equal(calls.register,1);
 assert.equal(second.nodes.currentFileLabel.textContent,'');
 assert.equal(second.nodes.toolbar.afterNode.hidden,true,'再読み込みでも有効な本人確認は警告しない');
 assert.equal(second.nodes.toolbar.children.find(n=>n.className==='identity-toolbar').children[1].children[0].textContent,'synthetic','氏名のない旧キャッシュはIDへフォールバック');
});
test('学校アカウントのユーザーIDは文字列として表示し、切替成功時だけ更新する',async()=>{
 let state={status:'ready',label:'synthetic_3'},fail=false,requested;
 const h=makeHarness({v3:true,localDownloads:{create:()=>({load:async()=>state,register:async options=>{
  requested=options;if(fail)throw Error('identity_confirmation_canceled');state={status:'ready',label:'synthetic_4'};
 }})}});await h.tick();
 const box=h.nodes.toolbar.children.find(n=>n.className==='identity-toolbar'),summary=box.children[1].children[0],change=box.children[1].children[1].children.find(n=>n.textContent==='利用するアカウントを変更');
 assert.equal(summary.textContent,'synthetic_3');assert.match(summary.dataset.tip,/確認済み/);
 fail=true;change.click();await h.tick();assert.equal(summary.textContent,'synthetic_3','中止では登録済みIDを失わない');
 fail=false;change.click();await h.tick();assert.equal(summary.textContent,'synthetic_4');assert.equal(requested.switchAccount,true);
 assert.equal(h.calls.downloads,0);assert.equal(h.calls.writes,0,'アカウント表示でファイルを変更しない');
 const literal=makeHarness({v3:true,localDownloads:{create:()=>({load:async()=>({status:'ready',label:'<img src=x onerror=alert(1)>'})})}});await literal.tick();
 const label=literal.nodes.toolbar.children.find(n=>n.className==='identity-toolbar').children[1].children[0];
 assert.equal(label.textContent,'<img src=x onerror=alert(1)>');assert.equal(label.children.length,0,'表示層でもHTMLとして解釈しない');
});
for(const status of ['missing','expired'])test(status+' の学校アカウントは保存済みのユーザーIDを確認済みとして表示しない',async()=>{
 const h=makeHarness({v3:true,localDownloads:{create:()=>({load:async()=>({status,label:'old_synthetic_user'})})}});await h.tick();
 const box=h.nodes.toolbar.children.find(n=>n.className==='identity-toolbar');
 assert.equal(box.children[1].children[0].textContent,'⚠️未接続');assert.doesNotMatch(box.children[0].textContent,/確認済み/);
 assert.equal(h.nodes.toolbar.afterNode.hidden,false);assert.match(box.children[1].children[0].dataset.tip,/本人確認/);
});
test('本人確認の期限切れは赤い警告から明示確認でき、失敗時も警告を残す',async()=>{
 let registrations=0;const h=makeHarness({v3:true,localDownloads:{create:()=>({load:async()=>({status:'expired'}),register:async()=>{registrations++;throw Error('synthetic');}})}});await h.tick();
 const warning=h.nodes.toolbar.afterNode;assert.match(warning.children[0].textContent,/期限/);assert.equal(warning.hidden,false);assert.equal(registrations,0);
 warning.children[1].click();await h.tick();assert.equal(registrations,1);assert.equal(warning.hidden,false);assert.equal(warning.children[1].disabled,false);
});
test('v3モジュール準備失敗でも実エディタと既存ファイルを保持し旧配付の入口を維持',async()=>{
 const h=makeHarness({v3:true,localDownloads:{create(){throw Error('synthetic_storage_error');}}});await h.tick();
 assert.match(h.nodes.toolbar.children.find(n=>n.className==='identity-toolbar').children[0].textContent,/既存の配付/);
 assert.equal(h.nodes.emptyState.hidden,false);assert.equal(h.calls.writes,0);
});
async function chooseSample(app){app.nodes.openFilesBtn.dispatch('click');await app.tick();await app.tick();}
test('読込済みのv3先頭行や区切り改行が欠けた場合はMacに上書きせず、本文修正は保存できる', async () => {
  const marker='<!-- synthetic -->', original=marker+'\n原文';
  const h=makeHarness({hintProof:{marker,protocolVersion:3}});
  h.cm.setCursor=()=>{};
  h.disk.set('sample.html',original);await h.tick();await chooseSample(h);
  for (const damaged of ['前置き'+original, marker+'本文', '本文だけ']) {
    h.cm.setValue(damaged);h.nodes.saveBtn.click();await h.tick();
    assert.equal(h.calls.writes,0);assert.equal(h.disk.get('sample.html'),original);
    assert.equal(h.cm.getValue(),damaged);assert.equal(h.nodes.dirtyMark.hidden,false);
    assert.match(h.nodes.toast.textContent,/配付情報.*上書き保存を中止/);
  }
  h.cm.setValue(marker+'\n編集後');h.nodes.saveBtn.click();await h.tick();
  assert.equal(h.disk.get('sample.html'),marker+'\n編集後');
});

test('子フォルダの実習HTMLは相対パスに保存し、提出・ヒントには照合済みファイル名だけを渡す', async () => {
  const fileName='html12-01.html', path='work/'+fileName;
  const proof={fileName,assignmentId:'html12-01',localFileId:'b'.repeat(32),marker:'<!-- synthetic -->'};
  const h=makeHarness({hintProof:proof});
  h.handle.resolve=async()=>path.split('/');
  h.disk.set(path,proof.marker+'\n本文');
  h.context.HtmlEditorOnboarding.assess=require('../onboarding.js').assess;
  h.context.HtmlEditorWorkflow.submission=()=>({ready:true});
  h.context.HtmlPracticeEditor.submission=()=>({proof,fileName,url:'https://example.invalid/'});
  let form;
  h.context.HtmlEditorSubmission={create:options=>{ form=options;return {canClose:()=>true,dispose(){}}; }};
  await h.tick();await chooseSample(h);
  h.calls.previewOptions.onDiagnostics({valid:false,errors:[{line:2,code:'tag-unknown',message:'例'}]});
  h.nodes.findErrorsBtn.click();await h.tick();
  h.nodes.actionButtons.children.find(n=>n.dataset.choice==='use').click();await h.tick();
  h.nodes.submitBtn.click();await h.tick();
  assert.equal(form.isCurrent(),true);assert.equal(h.nodes.currentFileLabel.textContent,path);
  assert.equal(form.savedFile.fileName,fileName);assert.equal(form.savedFile.text,h.disk.get(path));
  assert.equal(form.savedFile.hintUsage.fileName,fileName);assert.equal(form.savedFile.hintUsage.locationRequests,1);
  assert.equal(h.disk.has(fileName),false);assert.equal(h.calls.writes,1);
  form.requestClose();await h.tick();
  h.handle.resolve=async()=>['work','html11-01.html'];h.disk.set('work/html11-01.html','導入課題');
  await chooseSample(h);h.nodes.submitBtn.click();await h.tick();
  assert.equal(h.calls.writes,1);assert.match(h.nodes.toast.textContent,/フォルダ直下/);
});

function triggerAutoSave(app, value) {
  app.cm.setValue(value); app.cm.listeners.change();
  const timer = app.calls.timers.filter(item => item.delay === 500).at(-1);
  clearTimeout(timer.timer); timer.fn();
}
test('復旧の自動保存失敗は可視の警告にし、同じ失敗は連続通知せず、成功時に解除する', async () => {
  const faults = {fail:true}, h = makeHarness({recoveryFaults:faults});
  await h.tick(); await chooseSample(h);
  const saved = h.disk.get('sample.html');
  triggerAutoSave(h, 'unsaved recovery content');
  assert.equal(h.nodes.recoveryWarning.hidden, false);
  assert.match(h.nodes.recoveryWarning.textContent, /自動保存に失敗.*Macのファイルへ保存/);
  assert.equal(h.nodes.toast.dataset.kind, 'warning');
  assert.match(h.nodes.recoveryState.textContent, /synthetic quota/);
  const notices = h.calls.timers.filter(item => item.delay === 5000).length;
  triggerAutoSave(h, 'continued unsaved edits');
  assert.equal(h.calls.timers.filter(item => item.delay === 5000).length, notices, '同じ障害でトーストを繰り返さない');
  assert.equal(h.disk.get('sample.html'), saved);
  assert.equal(h.cm.getValue(), 'continued unsaved edits');
  assert.equal(h.nodes.dirtyMark.hidden, false);
  faults.fail = false;
  triggerAutoSave(h, 'continued unsaved edits');
  assert.equal(h.nodes.recoveryWarning.hidden, true);
  assert.equal(h.nodes.recoveryWarning.textContent, '');
  assert.equal(h.nodes.toast.style.display, 'none', '復旧できたら直前の失敗トーストも残さない');
  assert.match(h.nodes.recoveryState.textContent, /復旧用の控え/);
  assert.equal(h.disk.get('sample.html'), saved, '復旧保存の成功でMacの保存済み状態を変えない');
  assert.equal(h.nodes.dirtyMark.hidden, false);
});
test('復旧保存領域を使えない場合も編集内容を保持して警告する', async () => {
  const h = makeHarness({recoveryFaults:{unavailable:true}});
  await h.tick(); await chooseSample(h);
  triggerAutoSave(h, 'kept without recovery storage');
  assert.equal(h.nodes.recoveryWarning.hidden, false);
  assert.match(h.nodes.recoveryState.textContent, /保存領域/);
  assert.equal(h.cm.getValue(), 'kept without recovery storage');
});
test('Mac保存成功と控え保存失敗を区別し、Mac成功の通知で警告を隠さない', async () => {
  const faults = {fail:true}, h = makeHarness({recoveryFaults:faults});
  await h.tick(); await chooseSample(h);
  h.cm.setValue('saved only on Mac'); h.nodes.saveBtn.click(); await h.tick();
  assert.equal(h.disk.get('sample.html'), 'saved only on Mac');
  assert.equal(h.nodes.dirtyMark.hidden, true);
  assert.equal(h.nodes.recoveryWarning.hidden, false);
  assert.match(h.nodes.recoveryWarning.textContent, /Macへ保存できましたが/);
  assert.equal(h.nodes.toast.dataset.kind, 'warning');
  faults.fail = false; h.nodes.saveBtn.click(); await h.tick();
  assert.equal(h.nodes.recoveryWarning.hidden, true);
  assert.equal(h.nodes.toast.dataset.kind, 'success');
});
function memorySaveRace() {
  const state = {disk:'old saved content', writes:[], reads:0};
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const handle = {async getFile() { state.reads++; return new Blob([state.disk]); }, async createWritable() {
    let pending;
    return {async write(text) { pending = text; state.writes.push(text); if (text === 'edit A') await gate; },
      async close() { if (state.fail) throw Error('synthetic close failed'); state.disk = pending; }, async abort() {}};
  }};
  return {state, release, attach(app) {
    const real = require('../filesystem.js').prototype, f = app.calls.preview.fs;
    f.fileEntries = new Map([['sample.html', {handle, kind:'file'}]]); f.blobUrlMap = new Map(); f._notify = () => {};
    for (const method of ['readFile','writeFile','_verifyWrittenFile','withWriteLock']) f[method] = real[method];
  }};
}
async function withMemoryWebLocks(run) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), names = [];
  let tail = Promise.resolve();
  Object.defineProperty(globalThis, 'navigator', {configurable:true, value:{locks:{request(name, action) {
    names.push(name); const result = tail.then(action); tail = result.catch(() => {}); return result;
  }}}});
  try { await run(names); } finally {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous); else delete globalThis.navigator;
  }
}
test('実editor/filesystemの同時保存は読取から読戻しまで排他し、後続の編集を成功扱いしない', async () => {
  await withMemoryWebLocks(async names => {
    const a = makeHarness(), b = makeHarness(), race = memorySaveRace();
    for (const h of [a,b]) { await h.tick(); await chooseSample(h); race.attach(h); }
    a.cm.setValue('edit A'); b.cm.setValue('edit B');
    a.nodes.saveBtn.click(); b.nodes.saveBtn.click(); await a.tick();
    assert.deepEqual(race.state.writes, ['edit A']); assert.equal(race.state.reads, 1, '後続の競合確認もロックの取得後に行う');
    race.release(); await a.tick(); await b.tick();
    assert.equal(race.state.disk, 'edit A'); assert.deepEqual(race.state.writes, ['edit A']);
    assert.match(a.nodes.toast.textContent, /保存しました/); assert.equal(a.nodes.dirtyMark.hidden, true);
    assert.match(b.nodes.toast.textContent, /別の操作で変更/); assert.equal(b.nodes.toast.dataset.kind, 'error');
    assert.equal(b.cm.getValue(), 'edit B'); assert.equal(b.nodes.dirtyMark.hidden, false);
    assert.deepEqual(names, ['joho.htmleditor.new-file','joho.htmleditor.new-file']);
    b.nodes.saveBtn.click(); await b.tick();
    assert.equal(race.state.disk, 'edit A'); assert.deepEqual(race.state.writes, ['edit A'], '競合後の再保存も無断で上書きしない');
  });
});
test('ロック待機中に編集内容が変わったら旧内容を書かず、先行失敗後もロックを解放する', async () => {
  await withMemoryWebLocks(async () => {
    const a = makeHarness(), b = makeHarness(), race = memorySaveRace();
    for (const h of [a,b]) { await h.tick(); await chooseSample(h); race.attach(h); }
    a.cm.setValue('edit A'); b.cm.setValue('edit B'); race.state.fail = true;
    a.nodes.saveBtn.click(); b.nodes.saveBtn.click(); await a.tick();
    b.cm.setValue('edit B changed while waiting'); race.release(); await a.tick(); await b.tick();
    assert.equal(race.state.disk, 'old saved content'); assert.deepEqual(race.state.writes, ['edit A']);
    assert.match(a.nodes.toast.textContent, /synthetic close failed/); assert.match(b.nodes.toast.textContent, /内容または保存先が変わり/);
    assert.equal(a.nodes.dirtyMark.hidden, false); assert.equal(b.nodes.dirtyMark.hidden, false);
    race.state.fail = false; b.nodes.saveBtn.click(); await b.tick();
    assert.equal(race.state.disk, 'edit B changed while waiting'); assert.equal(b.nodes.dirtyMark.hidden, true);
  });
});
test('タブ間ロック非対応ならMacへ書かず、コピー保存を案内して編集内容を保つ', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable:true, value:{}});
  try {
    const h = makeHarness(), race = memorySaveRace(); await h.tick(); await chooseSample(h); race.attach(h);
    h.cm.setValue('kept without locks'); h.nodes.saveBtn.click(); await h.tick();
    assert.equal(race.state.disk, 'old saved content'); assert.equal(race.state.writes.length, 0);
    assert.equal(h.cm.getValue(), 'kept without locks'); assert.equal(h.nodes.dirtyMark.hidden, false);
    assert.match(h.nodes.toast.textContent, /保存競合.*コピーをダウンロード/);
  } finally { if (previous) Object.defineProperty(globalThis, 'navigator', previous); else delete globalThis.navigator; }
});
for (const existing of [true,false]) test('保存先確認中はロックせず、確認後の'+(existing?'外部変更':'同名作成')+'を上書きしない', async () => {
  const h = makeHarness({recoveryItems:[{fileName:'sample.html',content:'recovered content',kind:'auto',savedAt:0}]});
  await h.tick(); h.nodes.restoreBtn.click(); await h.tick();
  h.nodes.actionBody.children.find(node => node.className === 'recovery-list').children[0].click(); await h.tick();
  if (!existing) h.disk.delete('sample.html');
  let lockCalls = 0;
  h.calls.preview.fs.withWriteLock = async action => { lockCalls++; return action(); };
  h.nodes.folderSaveBtn.click(); await h.tick();
  assert.equal(h.nodes.actionDialog.open, true); assert.equal(lockCalls, 0);
  h.disk.set('sample.html', 'changed in another tab');
  h.nodes.actionButtons.children.find(node => node.dataset.choice === 'save').click(); await h.tick();
  assert.equal(lockCalls, 1); assert.equal(h.calls.writes, 0); assert.equal(h.disk.get('sample.html'), 'changed in another tab');
  assert.equal(h.cm.getValue(), 'recovered content'); assert.equal(h.nodes.dirtyMark.hidden, false);
  assert.match(h.nodes.toast.textContent, existing ? /別の操作で変更/ : /同名ファイルが作成/);
});
test('同じファイルを保存して開くと、Mac上とエディタの双方が新しい内容になる',async()=>{
 const h=makeHarness();await h.tick();await chooseSample(h);h.cm.setValue('edited content');await chooseSample(h);
 h.nodes.actionButtons.children.find(n=>n.dataset.choice==='save').click();await h.tick();await h.tick();
 assert.equal(h.disk.get('sample.html'),'edited content');assert.equal(h.cm.getValue(),'edited content');assert.equal(h.nodes.dirtyMark.hidden,true);
 h.nodes.saveBtn.click();await h.tick();assert.equal(h.calls.writes,2,'直後の保存で不要な外部変更エラーにしない');
});
for(const mode of ['cancel','discard','writeFailure','readFailure'])test('同じファイルを開く際の '+mode+' でも編集内容・保存失敗を取り違えない',async()=>{
 const h=makeHarness({failWrite:mode==='writeFailure',failReadAfterWrite:mode==='readFailure'});await h.tick();await chooseSample(h);h.cm.setValue('edited content');await chooseSample(h);
 h.nodes.actionButtons.children.find(n=>n.dataset.choice===(mode==='cancel'?'cancel':mode==='discard'?'discard':'save')).click();await h.tick();await h.tick();
 assert.equal(h.cm.getValue(),mode==='discard'?'old saved content':'edited content');
 assert.equal(h.disk.get('sample.html'),mode==='readFailure'?'edited content':'old saved content');
});
for (const mode of ['save','other','cancel','discard','failure']) test('別の場所から開く際の '+mode+' で保存前の同一ファイルに巻き戻さない', async () => {
  const h=makeHarness({failWrite:mode==='failure'});await h.tick();await chooseSample(h);
  const old=h.disk.get('sample.html'), name=mode==='other'?'other.html':'sample.html';
  const open=async value=>{
    h.nodes.openOtherFileBtn.click();
    h.nodes.fileInput.files=[{name,async arrayBuffer(){return Buffer.from(value);}}];
    h.nodes.fileInput.dispatch('change');await h.tick();
  };
  h.cm.setValue('編集後');await open(mode==='other'?'別ファイル':old);
  const choice=['cancel','discard'].includes(mode)?mode:'save';
  h.nodes.actionButtons.children.find(n=>n.dataset.choice===choice).click();await h.tick();
  assert.equal(h.disk.get('sample.html'),mode==='save'||mode==='other'?'編集後':old);
  assert.equal(h.cm.getValue(),mode==='discard'?old:mode==='other'?'別ファイル':'編集後');
  assert.equal(h.nodes.dirtyMark.hidden,!['cancel','failure'].includes(mode));
  if (mode==='save') {
    assert.match(h.nodes.toast.textContent,/もう一度選んで/);
    h.cm.setValue('再保存');h.nodes.saveBtn.click();await h.tick();
    assert.equal(h.disk.get(name),'再保存');
    await open('同名の別ファイル');assert.equal(h.cm.getValue(),'同名の別ファイル');
  }
});

test('開く・保存・失敗を上部の一時通知へ表示し、固定の保存状況欄を置かない', async () => {
  assert.equal(htmlIds.has('documentStatus'), false); assert.equal(htmlIds.has('saveState'), false);
  const h = makeHarness(); await h.tick(); await chooseSample(h);
  assert.equal(h.nodes.toast.textContent, 'ファイルを開きました。'); assert.equal(h.nodes.toast.dataset.kind, 'success');
  assert.equal(h.nodes.toast.style.top, '108px');
  h.cm.setValue('saved revision'); h.nodes.saveBtn.click(); await h.tick();
  assert.match(h.nodes.toast.textContent, /Macのファイルに保存しました/); assert.equal(h.nodes.toast.dataset.kind, 'success');
  const timer = h.calls.timers.filter(timer => timer.delay === 5000).at(-1); timer.fn(); clearTimeout(timer.timer);
  assert.equal(h.nodes.toast.style.display, 'none');
  const failed = makeHarness({failWrite:true}); await failed.tick(); await chooseSample(failed);
  failed.cm.setValue('unsaved revision'); failed.nodes.saveBtn.click(); await failed.tick();
  assert.equal(failed.nodes.toast.dataset.kind, 'error'); assert.match(failed.nodes.toast.textContent, /synthetic write failure/);
  assert.equal(failed.cm.getValue(), 'unsaved revision');
});
test('⌘Enterはプレビューのみ、⌘Sは保存後のプレビュー更新。両者を混同しない', async () => {
  const h = makeHarness(); await h.tick(); await chooseSample(h);
  h.cm.setValue('new preview'); const previews = h.calls.previewUpdates.length;
  const scans = h.calls.scan;
  await h.calls.cmOptions.extraKeys['Cmd-Enter']();
  assert.equal(h.calls.scan, scans + 1);
  assert.equal(h.calls.writes, 0); assert.equal(h.disk.get('sample.html'), 'old saved content');
  assert.equal(h.calls.previewUpdates.length, previews + 1);
  await h.calls.cmOptions.extraKeys['Cmd-S']();
  assert.equal(h.calls.writes, 1); assert.equal(h.disk.get('sample.html'), 'new preview');
  assert.equal(h.calls.previewUpdates.length, previews + 2);
});

test('期限切れでも別アカウントへの明示切替を選べる。通常の再確認と区別',async()=>{
 const calls=[];const h=makeHarness({v3:true,localDownloads:{create:()=>({load:async()=>({status:'expired'}),register:async r=>calls.push(r)})}});await h.tick();
 const box=h.nodes.toolbar.children.find(n=>n.className==='identity-toolbar'),button=box.children[1].children[1].children.find(n=>n.textContent==='利用するアカウントを変更');
 assert.equal(button.hidden,false);button.click();await h.tick();assert.equal(calls[0].switchAccount,true);assert.equal(calls[0].safeToSwitch,true);
});
test('氏名だけをボタンへ、氏名とIDをメニューへ表示。再読込・再確認・切替中止を保持',async()=>{
 let state={status:'ready',label:'synthetic',displayName:''},cancel=false,registrations=0;
 const localDownloads={create:()=>({load:async()=>state,register:async()=>{registrations++;if(cancel)throw Error('identity_confirmation_canceled');state={...state,displayName:'検証 太郎'};}})};
 const h=makeHarness({v3:true,localDownloads});await h.tick();
 const menu=h.nodes.toolbar.children.find(n=>n.className==='identity-toolbar').children[1],actions=menu.children[1],profile=actions.children[0];
 const recheck=actions.children.find(n=>n.textContent==='氏名を取得して再確認');
 assert.equal(menu.children[0].textContent,'synthetic');assert.equal(recheck.hidden,false);assert.equal(registrations,0);
 recheck.click();await h.tick();assert.equal(menu.children[0].textContent,'検証 太郎');assert.equal(recheck.hidden,true);
 assert.equal(profile.children[0].textContent,'氏名：検証 太郎');assert.equal(profile.children[1].textContent,'ユーザーID：synthetic');
 cancel=true;actions.children.find(n=>n.textContent==='利用するアカウントを変更').click();await h.tick();assert.equal(menu.children[0].textContent,'検証 太郎');
 const h2=makeHarness({v3:true,localDownloads});await h2.tick();assert.equal(h2.nodes.toolbar.children.find(n=>n.className==='identity-toolbar').children[1].children[0].textContent,'検証 太郎');
 assert.equal(h.calls.downloads,0);assert.equal(h.calls.writes,0);
 state={status:'expired',label:'synthetic',displayName:'検証 太郎'};h.windowEvents.get('focus')[0]();await h.tick();
 assert.equal(menu.children[0].textContent,'⚠️未接続');assert.equal(profile.hidden,true);
});
test('本人情報の不一致は編集中に警告するだけ。キャッシュ切替と不明状態を反映しファイルは変えない',async()=>{
 let state={status:'ready',label:'synthetic',displayName:'検証 太郎'},verdict='mismatch';
 const h=makeHarness({v3:true,localDownloads:{create:()=>({load:async()=>state,compareFileIdentity:(s,source)=>s?.status==='ready'&&source?verdict:'unknown'})}});await h.tick();
 assert.equal(h.nodes.fileIdentityWarning.hidden,true);await chooseSample(h);assert.equal(h.nodes.fileIdentityWarning.hidden,false);
 verdict='match';h.windowEvents.get('focus')[0]();await h.tick();assert.equal(h.nodes.fileIdentityWarning.hidden,true);
 verdict='unknown';h.windowEvents.get('focus')[0]();await h.tick();assert.equal(h.nodes.fileIdentityWarning.hidden,true);
 assert.equal(h.cm.getValue(),'old saved content');assert.equal(h.calls.writes,0);assert.equal(h.calls.downloads,0);
});


for (const fragment of ['#topic-c', '#%E6%9C%AA%E6%9D%A5', '#topic#c', '']) {
  test('別ファイルへのリンクは編集対象を変えずプレビュー内で位置を引き継ぐ: ' + (fragment || '位置指定なし'), async () => {
    const h = makeHarness(); await h.tick(); await chooseSample(h);
    h.disk.set('second.html', '<html><body><h2 id="topic-c">未来</h2></body></html>');
    await h.calls.preview.navigate('./second.html' + fragment);
    assert.equal(h.nodes.currentFileLabel.textContent, 'sample.html');
    assert.equal(h.cm.getValue(), 'old saved content');
    assert.equal(h.calls.previewUpdates.at(-1)[1], 'second.html');
    assert.equal(h.calls.previewUpdates.at(-1)[2], fragment);
    assert.equal(h.calls.writes, 0);
  });
}

test('位置指定付きのリンクもフォルダ外・外部URL・クエリ指定を開かない', async () => {
  const h = makeHarness(); await h.tick(); await chooseSample(h);
  h.disk.set('second.html', 'destination');
  const updates = h.calls.previewUpdates.length;
  for (const href of ['../second.html#topic-c', '%2e%2e/second.html#topic-c', '/second.html#topic-c',
    'https://example.com/second.html#topic-c', 'second.html?query=1#topic-c', '%2fsecond.html#topic-c']) {
    await h.calls.preview.navigate(href);
    assert.equal(h.nodes.currentFileLabel.textContent, 'sample.html');
    assert.equal(h.cm.getValue(), 'old saved content');
  }
  assert.equal(h.calls.previewUpdates.length, updates);
});

for (const mode of ['saved', 'unsaved', 'readFailure']) {
  test('プレビューだけの移動では保存確認を出さず、編集内容・保存先・教材を維持する: ' + mode, async () => {
    const h = makeHarness();
    await h.tick(); await chooseSample(h);
    h.disk.set('second.html', 'destination');
    if (mode !== 'saved') h.cm.setValue('edited content');
    if (mode === 'readFailure') h.calls.preview.fs.readFile = async () => { throw Error('preview read failed'); };
    const updates = h.calls.previewUpdates.length;
    const lesson = h.nodes.lessonSelect.value;
    await h.calls.preview.navigate('second.html#topic-c');
    assert.equal(h.nodes.actionDialog.open, false);
    assert.equal(h.nodes.currentFileLabel.textContent, 'sample.html');
    assert.equal(h.cm.getValue(), mode === 'saved' ? 'old saved content' : 'edited content');
    assert.equal(h.nodes.lessonSelect.value, lesson); assert.equal(h.calls.writes, 0);
    assert.equal(h.calls.previewUpdates.length, updates + Number(mode !== 'readFailure'));
    if (mode !== 'readFailure') assert.equal(h.calls.previewUpdates.at(-1)[2], '#topic-c');
    assert.equal(h.disk.get('sample.html'), 'old saved content');
  });
}
