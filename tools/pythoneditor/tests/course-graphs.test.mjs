import test from 'node:test';
import assert from 'node:assert/strict';
import { graphStarter } from '../course-lesson-revisions.mjs';
import { matchesCourseExample, courseStepId } from '../course-lesson.mjs';
import { PythonRunner } from '../runner.mjs';

const imports = 'import matplotlib.pyplot as plt\nimport japanize_matplotlib';
const drawing = 'plt.plot(x, y)\nplt.show()';
const model = imports + '\n\nx = [1, 2]\ny = [3, 4]\n' + drawing;

function checkRegions(id, source) {
  const starter = graphStarter(id, source);
  const { code, line, ranges } = starter;
  assert.equal(code.split('\n')[line], '');
  assert.match(code.split('\n')[line - 1], /続きのプログラムを書きなさい ####$/);
  assert.equal(code.match(/ここまで ####/g).length, ranges.length);
  let index = 0;
  const filled = code.replace(/(#### [^\n]*書きなさい ####\n)\n/g, (_, start) => {
    const { from, to } = ranges[index++];
    return start + source.split('\n').slice(from - 1, to).join('\n') + '\n';
  });
  assert.equal(index, ranges.length);
  assert.equal(filled.split('\n').filter(l => !l.startsWith('#### ')).join('\n'), source);
  const step = { modelCode: source };
  assert.ok(!matchesCourseExample(step, code));
  assert.ok(matchesCourseExample(step, source));
  assert.ok(matchesCourseExample(step, filled));
  return starter;
}

test('グラフの導入2件は準備だけ、以降は描画も入力済みで計算は生徒が入力する', () => {
  for (const suffix of ['afc1f2ea', '5ac641db']) {
    const starter = checkRegions('demo-py51-step-' + suffix, model);
    assert.ok(starter.code.startsWith(imports));
    assert.ok(!starter.code.includes('plt.plot'));
    assert.deepEqual(starter.ranges, [{ from: 4, to: 7, label: '' }]);
    assert.equal(starter.code.split('\n')[starter.line], '');
  }
  for (const id of ['demo-py51-step-6e53e98a', 'demo-py52-step-eaf6d0a1', 'demo-py53-step-23470b8c']) {
    const starter = checkRegions(id, 'import numpy as np\n' + model);
    assert.ok(starter.code.startsWith('import numpy as np\n' + imports));
    assert.ok(starter.code.endsWith(drawing));
    assert.ok(!starter.code.includes('x ='));
    assert.equal(starter.code.split('\n')[starter.line], '');
  }
  assert.equal(graphStarter('demo-py51-step-9e1dc0fd', 'import numpy as np\nprint(np.arange(3))'), undefined);
});

test('天気の2枚のグラフの間にある集計も生徒が入力する', () => {
  const counting = 'for i in range(len(weather_labels)):\n    weather_counts[i] = weather_list.count(i)';
  const starter = checkRegions('demo-py53-step-bbcc25b6', [model, counting, 'plt.bar(x, weather_counts)', 'plt.show()'].join('\n'));
  assert.match(starter.code, /①[\s\S]*plt\.plot[\s\S]*②[\s\S]*plt\.bar/);
  assert.equal(starter.code.split('plt.show()').length, 3);
  assert.deepEqual(starter.ranges, [{ from: 4, to: 5, label: '①' }, { from: 8, to: 9, label: '②' }]);
  assert.ok(!starter.code.includes('.count(i)'));
});

test('入力範囲の前後のコメントは空欄に含めず、元の場所に残す', () => {
  const source = imports + '\n\n# データ\nx = [1]\ny = [3]\n\n# 描画\n' + drawing;
  const starter = checkRegions('demo-py53-step-23470b8c', source);
  assert.deepEqual(starter.ranges, [{ from: 5, to: 6, label: '' }]);
  assert.match(starter.prompt, /5〜6行目/);
  assert.match(starter.draftPrompt, /5〜6行目.*そのまま編集/);
  assert.match(starter.code, /# データ\n#### 続きのプログラムを書きなさい ####\n\n#### ここまで ####\n\n# 描画/);
});

test('統合前の解説から準備と折れ線グラフに移動できる', () => {
  for (const suffix of ['4301ec02', 'c7109666', 'ec2d256a'])
    assert.equal(courseStepId('demo-py51-step-' + suffix), 'demo-py51-step-8a6f185c');
  assert.equal(courseStepId('demo-py51-step-173ea24e'), 'demo-py51-step-afc1f2ea');
});

test('先読みで下書きを送らず、実行時に同じWorkerを使い、停止後には破棄する', () => {
  const events = [], messages = [], workers = [];
  const runner = new PythonRunner(event => events.push(event), {
    makeWorker() {
      const worker = { postMessage(data) { messages.push(data); }, terminate() { this.ended = true; } };
      workers.push(worker);
      return worker;
    }
  });
  runner.preloadGraphs();
  runner.preloadGraphs();
  assert.deepEqual(events, []);
  assert.deepEqual(messages, [{ type: 'preload-graphs' }]);
  assert.equal(runner.active, false);
  runner.run({ code: 'print(1)' });
  runner.preloadGraphs();
  assert.equal(workers.length, 1);
  assert.equal(messages.length, 2);
  assert.equal(messages[1].type, 'run');
  runner.stop();
  assert.ok(workers[0].ended);
  runner.preloadGraphs();
  workers[1].onerror();
  assert.ok(workers[1].ended);
  runner.run({ code: 'print(2)' });
  assert.equal(workers.length, 3);
  runner.dispose();
});
