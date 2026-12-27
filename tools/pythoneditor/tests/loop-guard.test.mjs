import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { PythonRunner } from '../runner.mjs';
import { LOOP_CHECK, loopPolicy, previewLength } from '../loop-guard.mjs';

test('実行せずに条件の更新漏れ・向き・飛び越しを検出し、不確かな場合は通常の時間制限に任せる', t => {
  const examples = [
    ['i=1\nwhile i<=5:\n    print(i, end=" ")\ni+=1', 2],
    ['i=1\nwhile i<=5:\n    i -= 1', 2],
    ['i=0\nwhile i!=5:\n    i += 2', 2],
    ['i=-1\nwhile i<0:\n    i=i', 2],
    ['while True:\n    pass', 1],
    ['while 1: print(42)', 1],
    ['i=1\nwhile i<=5:\n    i+=1', 0],
    ['i=10\nwhile i<=5:\n    print(i)', 0],
    ['i=0\nwhile i!=6:\n    i += 2', 0],
    ['i=1\nwhile i==1:\n    i -= 1', 0],
    ['while True:\n    if input()=="exit": break', 0],
    ['i=int(input())\nwhile i<5: print(i)', 0],
    ['while True: break', 0],
    ['def f():\n    while True: pass', 0],
    ['# while True: pass\nprint("while True: pass")', 0],
    ['while True\n    print(1)', 0]
  ];
  const script = '_editor_code=""\n' + LOOP_CHECK +
    '\nimport json,sys\nprint(json.dumps([_editor_loop_line(s) for s in json.load(sys.stdin)]))';
  const run = spawnSync('python3', ['-I', '-c', script], {
    input: JSON.stringify(examples.map(([src]) => src)), encoding: 'utf8', timeout: 5000
  });
  if (run.error?.code === 'ENOENT') return t.skip('Python 3 がありません');
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), examples.map(([, line]) => line));
});

test('繰り返しの出力は改行・文字数で制限し、複数行の一括出力や絵文字も扱う', () => {
  for (const [line, count] of [[2,10],[0,30]]) {
    const budget = loopPolicy(line);
    const src = 'a\nb\n'.repeat(25);
    assert.equal(previewLength(src, budget), 2*count);
    assert.equal(previewLength('more', budget), 0);
    const long = loopPolicy(line);
    const n = long.chars;
    assert.equal(previewLength('a'.repeat(n-1) + '🐍', long), n-1);
    assert.equal(previewLength('extra', long), 0);
  }
});

test('事前に検出しても即停止しない。実行開始後に停止、入力待ちを除外、古い実行を破棄', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const events = [], workers = [];
  const runner = new PythonRunner(e => events.push(e), { makeWorker() {
    const w = { postMessage(){}, terminate(){ this.killed = true; } };
    workers.push(w);
    return w;
  }});
  const tick = ms => t.mock.timers.tick(ms);
  function begin(loopLine) {
    const generation = runner.run({guardLoops:true});
    const w = workers.at(-1);
    const emit = (type, details) => w.onmessage({data:{generation,type,...details}});
    tick(7000);
    assert.ok(runner.active);
    emit('execution-start',{loopLine});
    return emit;
  }
  const old = begin(2);
  old('deferred-output',{pending:true});
  tick(1999);
  assert.ok(runner.active);
  tick(1);
  assert.equal(workers[0].killed,true);
  assert.match(events.at(-1).text,/2行目で無限ループを検出/);
  assert.ok(events.at(-1).automatic && events.at(-1).truncated);
  const emit = begin(0);
  old('done');
  emit('input',{inputId:1});
  tick(8000);
  assert.ok(runner.input('1'));
  tick(4900);
  assert.ok(runner.active);
  tick(100);
  assert.equal(events.at(-1).type,'stopped');
  assert.match(events.at(-1).text,/約5秒/);
  assert.doesNotMatch(events.at(-1).text,/を検出/);
  assert.equal(events.at(-1).truncated,false);
  begin(0)('done');
  tick(6000);
  assert.equal(events.at(-1).type,'done');
  begin(1);
  runner.stop();
  tick(3000);
  assert.equal(events.at(-1).automatic,false);
  assert.equal(events.at(-1).text,'実行を停止しました。');
  runner.dispose();
});
