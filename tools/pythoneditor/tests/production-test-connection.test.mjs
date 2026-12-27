import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductionTestBridge } from '../production-test-connection.mjs';
import { TrialPanel } from '../trial-ui.mjs';
import { productionTestEditorURL, productionTestLessonPage, productionTestLocation, productionTestStoragePrefix,
  productionTestUnit, productionTestUnits, restoreProductionTestLocation } from '../production-test.mjs';

const hour = 60 * 60 * 1000;
const config = {
  enabled: true,
  bridgeURL: 'https://script.google.com/macros/s/SYNTHETIC_DIST/exec',
  storeURL: 'https://script.google.com/macros/s/SYNTHETIC_STORE/exec'
};
const actorA = 'a'.repeat(64);
const scope = 'f'.repeat(32);

function clockAndStorage(t) {
  let now = 1_800_000_000_000;
  t.mock.method(Date, 'now', () => now);
  const data = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous);
    else delete globalThis.sessionStorage;
  });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable:true, value:{
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  } });
  return { data, setTime: value => { now = value; } };
}

function network(id, actorKey = actorA, scopeId = scope) {
  const calls = [];
  const connection = {
    account: 'user@example.test', actorKey, spreadsheetId: 'synthetic_personal_book',
    storeURL: config.storeURL, binding: 'synthetic_signature', schemaVersion: 1
  };
  const makeBridge = (_options, { kind }) => ({
    async connect(input) {
      calls.push({ kind, input });
      if (kind === 'python-test-dist') return { subject: input.subject, scopeId, grade:4, connection };
      return { scopeId, actorKey, stage:{ subject:id }, store:{ connection } };
    },
    async call(action) { calls.push({ kind, action }); return action; },
    dispose() {}
  });
  return { calls, bridge: new ProductionTestBridge(config, { id }, makeBridge) };
}

test('reviewed exercise editions reuse the authorized store route', async t => {
  clockAndStorage(t);
  const start = 'https://example.test/tools/pythoneditor/production-test-';
  assert.equal(productionTestEditorURL(start + 'py21.html?legacy=1&set=py21b').searchParams.get('legacy'), '1');
  assert.equal(productionTestEditorURL(start + 'py22.html?legacy=1&set=py22b').searchParams.get('legacy'), '1');
  const oldLink = productionTestEditorURL(start + 'py22.html?set=py22b&question=py22b_1-04&version=colab-import-20261014-v1');
  assert.equal(oldLink.searchParams.get('legacy'), '1');
  assert.equal(oldLink.searchParams.get('version'), 'colab-import-20261014-v1');
  assert.equal(productionTestEditorURL(start + 'py23.html?legacy=1&set=py23b').searchParams.get('legacy'), '1');
  const oldPy23 = productionTestEditorURL(start + 'py23.html?set=py23b&question=py23b_1-01&version=colab-import-20261014-v1');
  assert.equal(oldPy23.searchParams.get('legacy'), '1');
  assert.equal(oldPy23.searchParams.get('version'), 'colab-import-20261014-v1');
  const oldPy24 = productionTestEditorURL(start + 'py24.html?set=py24a&question=py24a_1-01&version=colab-import-20261014-v1');
  assert.equal(oldPy24.searchParams.get('legacy'), '1');
  assert.equal(oldPy24.searchParams.get('version'), 'colab-import-20261014-v1');
  const oldPy25 = productionTestEditorURL(start + 'py25.html?set=py25a&question=py25a_3-01&version=colab-import-20261014-v1');
  assert.equal(oldPy25.searchParams.get('legacy'), '1');
  assert.equal(oldPy25.searchParams.get('version'), 'colab-import-20261014-v1');
  const oldPy31 = productionTestEditorURL(start + 'py31.html?set=py31b&question=py31b_1-01&version=colab-import-20261014-v1');
  assert.equal(oldPy31.searchParams.get('legacy'), '1');
  assert.equal(oldPy31.searchParams.get('version'), 'colab-import-20261014-v1');
  const oldPy32 = productionTestEditorURL(start + 'py32.html?set=py32a&question=py32a_2-03&version=colab-import-20261014-v1');
  assert.equal(oldPy32.searchParams.get('legacy'), '1');
  assert.equal(oldPy32.searchParams.get('version'), 'colab-import-20261014-v1');
  assert.equal(productionTestEditorURL(start + 'py33.html?legacy=1&set=py33a').searchParams.has('legacy'), false);
  for (const subject of ['py21', 'py22', 'py23', 'py24', 'py25', 'py31', 'py32']) {
    const earlier = network(subject);
    earlier.bridge.legacyExercises = true;
    await earlier.bridge.connect();
    assert.deepEqual(earlier.calls[0].input, {subject});
    assert.deepEqual(earlier.calls[1].input.body, {legacyExercises:true});
  }
});

test('比較用の単元ページはエディタ形式と同じ単元・教材版・保存キーを開く', () => {
  const base = 'https://example.test/tools/pythoneditor/';
  for (const unit of productionTestUnits) {
    const search = unit.id === 'py22' ?
      '?tab=exercises&set=py22b&question=py22b_1-04&version=colab-import-20261014-v1' :
      unit.quizzes.length ? '?tab=quiz&quiz=' + unit.quizzes[0] : '?tab=lesson';
    const previewPage = productionTestLessonPage(unit);
    assert.equal(previewPage, 'lesson-test-' + unit.id + '.html');
    const preview = productionTestEditorURL(base + previewPage + search + '&mode=teacher-preview&unit=py99');
    const editor = productionTestEditorURL(base + 'production-test-' + unit.id + '.html' + search);
    assert.equal(preview.href, editor.href);
    assert.equal(productionTestStoragePrefix(productionTestUnit(preview.searchParams.get('unit'))), 'production-test.' + unit.id + '.');
  }
  assert.throws(() => productionTestEditorURL(base + 'lesson-test-py99.html'), /単元が登録されていません/);
});

test('単元ページは短いURLを表示し、同じ履歴の設問・版と明示指定を復元する', () => {
  const root = 'https://example.test/tools/pythoneditor/';
  const unitPage = root + 'lesson-test-py22.html';
  const editorPage = root + 'production-test-py22.html';
  const selection = '?tab=exercises&set=py22b&question=py22b_1-04&version=colab-import-20261014-v1&legacy=1';
  const initialState = { other: '保持' };
  const { address, state } = productionTestLocation(unitPage + selection, initialState, true);
  assert.equal(address.href, unitPage);
  const saved = restoreProductionTestLocation(address, state);
  assert.equal(saved.href, unitPage + selection);
  assert.equal(productionTestEditorURL(saved).searchParams.get('legacy'), '1');
  const explicit = unitPage + '?tab=quiz&quiz=py22a';
  assert.equal(restoreProductionTestLocation(explicit, state).href, explicit);
  const another = root + 'lesson-test-py21.html';
  assert.equal(restoreProductionTestLocation(another, state).href, another);
  const editor = productionTestLocation(editorPage + selection, state, false);
  assert.equal(editor.address.href, editorPage + selection);
  assert.deepEqual(editor.state, initialState);
});

test('a new unit rechecks authorization and keeps the original one-hour expiry', async t => {
  const { data, setTime } = clockAndStorage(t);
  const startedAt = Date.now();
  const initial = network('py21');
  assert.equal(initial.bridge.confirmedGrade, undefined);
  initial.bridge.remember(await initial.bridge.connect());
  assert.equal(initial.bridge.confirmedGrade, 4);
  assert.deepEqual(JSON.parse([...data.values()][0]), { actorKey:actorA, scopeId:scope, expiresAt:startedAt + hour });

  setTime(startedAt + 45 * 60 * 1000);
  const destination = network('py22');
  const resume = destination.bridge.readResume();
  destination.bridge.remember(await destination.bridge.connect({ resume }));
  assert.equal(destination.calls[0].input.subject, 'py22');
  assert.equal(destination.calls[1].input.authorization.subject, 'py22');
  assert.equal(destination.bridge.readResume().expiresAt, startedAt + hour);
  assert.equal(destination.bridge.confirmedGrade, 4);

  setTime(startedAt + hour - 1);
  assert.equal(await destination.bridge.call('getStatus', {}, actorA), 'getStatus');
  setTime(startedAt + hour);
  assert.equal(destination.bridge.confirmedGrade, undefined);
  await assert.rejects(destination.bridge.call('getStatus', {}, actorA), { code:'binding_expired' });
  assert.equal(destination.bridge.readResume(), null);
  assert.equal(data.size, 0);
});

test('returning during a save rechecks the connection after that save finishes', async () => {
  let finishSave;
  const pendingSave = new Promise(resolve => { finishSave = resolve; });
  const grant = { actorKey: actorA, scopeId: scope, expiresAt: Date.now() + hour };
  const calls = [];
  const panel = Object.assign(Object.create(TrialPanel.prototype), {
    stageUnit: { id: 'py21' }, config,
    bridge: { readResume: () => grant },
    render() {},
    connect(resume) {
      return this.withWork(() => calls.push(resume), { connecting: true });
    }
  });
  const saving = panel.withWork(() => pendingSave);
  await panel.resume();
  assert.deepEqual(calls, []);
  finishSave();
  await saving;
  assert.deepEqual(calls, [grant]);
});

test('introductory exercise A and B are requested by the updated catalog only', async () => {
  const requests = {
    py11: {exerciseC:true,introExerciseAB:true,exerciseArchive:true,expressionC:true},
    py12: {exerciseC:true,introExerciseAB:true},
    py13: {exerciseC:true,introExerciseAB:true},
    py21: {exerciseC:true},
    py24: {exerciseC:true},
    py25: {exerciseC:true}
  };
  for (const [id, body] of Object.entries(requests)) {
    const unit = productionTestUnit(id);
    const current = network(id);
    current.bridge.unit = unit;
    await current.bridge.connect();
    assert.deepEqual(current.calls[1].input.body, body);
  }
  const previous = network('py11');
  previous.bridge.unit = {id:'py11',exercises:['py11c']};
  await previous.bridge.connect();
  assert.deepEqual(previous.calls[1].input.body, {exerciseC:true});
});

test('py11 links to the previous A, B or C edition use the archive route', async () => {
  const entry = 'https://example.test/tools/pythoneditor/production-test-py11.html?tab=exercises&';
  assert.equal(productionTestEditorURL(entry + 'set=py11a&version=py11a-20261222-v1').searchParams.get('legacy'), '1');
  assert.equal(productionTestEditorURL(entry + 'set=py11b&version=py11b-20261222-v1').searchParams.get('legacy'), '1');
  assert.equal(productionTestEditorURL(entry + 'set=py11a&version=py11a-20261222-v2').searchParams.has('legacy'), false);
  assert.equal(productionTestEditorURL(entry + 'set=py11c&legacy=1').searchParams.get('legacy'), '1');
  assert.equal(productionTestEditorURL(entry + 'set=py11c&version=py11c-1-20261221-v1').searchParams.get('legacy'), '1');
  assert.equal(productionTestEditorURL(entry + 'set=py11c&version=py11c-1-20261226-v2').searchParams.has('legacy'), false);
  assert.equal(productionTestEditorURL(entry.replace('py11','py12') + 'set=py12c&legacy=1').searchParams.has('legacy'), false);
  const earlier = network('py11');
  earlier.bridge.unit = productionTestUnit('py11');
  earlier.bridge.legacyExercises = true;
  await earlier.bridge.connect();
  assert.deepEqual(earlier.calls[1].input.body, {legacyExercises:true,exerciseArchive:true,expressionC:true});
});

test('an automatic connection rejects a different account or scope before requesting the saved work', async t => {
  clockAndStorage(t);
  const initial = network('py21');
  initial.bridge.remember(await initial.bridge.connect());
  for (const other of [network('py22', 'b'.repeat(64)), network('py22', actorA, 'e'.repeat(32))]) {
    await assert.rejects(other.bridge.connect({ resume:other.bridge.readResume() }), { code:'account_mismatch' });
    assert.deepEqual(other.calls.map(call => call.kind), ['python-test-dist']);
    assert.equal(other.bridge.confirmedGrade, undefined);
    await assert.rejects(other.bridge.call('getStatus', {}, actorA), { code:'disconnected' });
  }
});

test('expired or malformed tab data does not enable automatic connection', async t => {
  const { data, setTime } = clockAndStorage(t);
  const initial = network('py21');
  initial.bridge.remember(await initial.bridge.connect());
  const key = [...data.keys()][0], resume = initial.bridge.readResume();
  let expirations = 0;
  const onExpired = () => expirations++;
  for (const value of ['{', JSON.stringify({ ...resume, expiresAt:Date.now() + hour + 1 })]) {
    data.set(key, value);
    assert.equal(initial.bridge.readResume(onExpired), null);
    assert.equal(data.size, 0);
  }
  assert.equal(expirations, 0);
  setTime(resume.expiresAt);
  data.set(key, JSON.stringify(resume));
  assert.equal(initial.bridge.readResume(onExpired), null);
  assert.equal(expirations, 1);
  assert.equal(initial.bridge.readResume(onExpired), null);
  assert.equal(expirations, 1);
});

test('3-2 restores old A links and the previous position in B, but respects an explicit A tab and the Colab edition', async () => {
  const {ProductionCourse} = await import('../production-course.mjs');
  const version = 'py32-review-20261219-v1', question = 'py32a_2-01';
  const prior = {set:'py32a',question,version};
  const moved = {setId:'py32b',questionId:question,version};
  const first = {...moved,setId:'py32a',questionId:'py32a_1-01'};
  const original = {...first,questionId:question,version:'colab-import-20261014-v1'};
  let shown;
  const view = {
    unit:productionTestUnit('py32'), tabs:[{dataset:{tab:'exercises'}}], closeNarrowList() {},
    host:{position:()=>prior,openQuestion:(_,q)=>{shown=q;}},
    exerciseLists:[{setId:'py32a',questions:[first]},{setId:'py32b',questions:[moved]}],
    steps:set=>set.questions
  };
  const open = target => { shown=undefined; ProductionCourse.prototype.open.call(view,'exercises',target); return shown; };
  assert.equal(open(prior),moved);
  assert.equal(open({set:'py32a',question}),moved);
  assert.equal(open({}),moved);
  assert.equal(open({set:'py32a'}),first);
  view.exerciseLists=[{setId:'py32a',questions:[first,original]}];
  assert.equal(open({...prior,version:original.version}),original);
});
