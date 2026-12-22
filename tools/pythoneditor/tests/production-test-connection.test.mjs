import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductionTestBridge } from '../production-test-connection.mjs';
import { productionTestEditorURL, productionTestUnit } from '../production-test.mjs';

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

test('introductory exercise A and B are requested by the updated catalog only', async () => {
  for (const id of ['py11', 'py12', 'py13', 'py21']) {
    const unit = productionTestUnit(id);
    const current = network(id);
    current.bridge.unit = unit;
    await current.bridge.connect();
    assert.deepEqual(current.calls[1].input.body, id === 'py21' ? {exerciseC:true} : {exerciseC:true,introExerciseAB:true});
  }
  const previous = network('py11');
  previous.bridge.unit = {id:'py11',exercises:['py11c']};
  await previous.bridge.connect();
  assert.deepEqual(previous.calls[1].input.body, {exerciseC:true});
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
  for (const value of ['{', JSON.stringify({ ...resume, expiresAt:Date.now() + hour + 1 })]) {
    data.set(key, value);
    assert.equal(initial.bridge.readResume(), null);
    assert.equal(data.size, 0);
  }
  setTime(resume.expiresAt);
  data.set(key, JSON.stringify(resume));
  assert.equal(initial.bridge.readResume(), null);
});
