import assert from 'node:assert/strict';
import test from 'node:test';
import { trace, searchNames, sortNames } from '../py47-traces.mjs';
import { productionTestUnit } from '../production-test.mjs';
import { productionTestConfig } from '../production-test-config.mjs';
import { examples, builtins } from '../py47-content.mjs';
import { frameProcedure } from '../py47-flow.mjs';
import { courseStepId, matchesCourseExampleRun } from '../course-lesson.mjs';

test('py47は発展のみ。学校向け配付や公式教材へのリンクを増やさない', () => {
  const unit = productionTestUnit('py47');
  assert.equal(unit.difficulty, 'extension');
  assert.equal(unit.lesson, null);
  assert.deepEqual(unit.exercises, []);
  assert.deepEqual(unit.quizzes, []);
  assert.equal(productionTestConfig.units.includes('py47'), false);
  for (const { code, output } of [...Object.values(examples), builtins]) {
    const step = { modelCode: code, expectedStdout: output };
    const run = { outcome: 'success', programStdout: output + '\n' };
    assert.ok(matchesCourseExampleRun(step, code, run));
    assert.ok(!matchesCourseExampleRun(step, '', run));
    assert.ok(!matchesCourseExampleRun(step, code, { ...run, programStdout: '別の出力' }));
  }
});

test('ジャンプは短い最終区間、重複、間隔1や配列より大きい間隔にも対応し、末尾を数え直さない', () => {
  for (const input of [[], [2], [1, 1, 1, 3, 4, 4, 5], [0, 1, 2, 3, 4, 5]]) {
    for (let step = 1; step <= 12; step++) {
      for (let target = 0; target <= 6; target++) {
        const last = trace('jump', input, { step, target }).at(-1);
        assert.equal(last.found, input.indexOf(target));
        assert.ok(last.compare <= Math.min(input.length, Math.ceil(input.length / step) + step - 1));
      }
    }
  }
  assert.equal(trace('jump', [1, 2, 3, 4, 5], { step: 3, target: 5 }).at(-1).compare, 3);
  assert.throws(() => trace('jump', [1], { step: 0, target: 1 }), RangeError);
});

test('ハッシュの衝突・空の箱・同値の最初の添字・1箱への集中と、途中の表を保存する', () => {
  const input = [10, 16, 7, 25, 12, 23, 9, 32, 7];
  const frames = trace('hash', input, { target: 32, boxes: 5 });
  assert.deepEqual(frames[0].table[2], []);
  assert.deepEqual(frames.at(-1).table[2], [2, 4, 7, 8]);
  assert.equal(frames.at(-1).found, 7);
  assert.equal(frames.at(-1).compare, 3);
  assert.equal(trace('hash', [1, 2], { target: 0, boxes: 3 }).at(-1).compare, 0);
  assert.equal(trace('hash', input, { target: 37, boxes: 1 }).at(-1).compare, 9);
  for (let boxes = 1; boxes <= 9; boxes++) {
    for (let target = 0; target <= 37; target++) {
      assert.equal(trace('hash', input, { target, boxes }).at(-1).found, input.indexOf(target));
    }
  }
  assert.throws(() => trace('hash', input, { boxes: 0, target: 1 }), RangeError);
});

test('サーチ4種類は同じ入力で同じ位置を返す。登録と探索の回数を分ける', () => {
  const input = Object.freeze([2, 4, 7, 9, 11, 14, 18, 21, 25, 28, 31, 35]);
  for (let target = 0; target <= 36; target++) {
    const last = Object.keys(searchNames).map(key => trace(key, input, { target, step: 3, boxes: 5 }).at(-1));
    assert.ok(last.every(frame => frame.found === input.indexOf(target)));
    if (target === 21) assert.deepEqual(last.map(frame => frame.compare), [8, 4, 5, 2]);
  }
});

test('7手法とも比較実験の元の配列を保ち、同値・逆順・奇数個を含め昇順になる', () => {
  const cases = [[0, 0], [3, 1, 3, 0, 1, 3]];
  for (let n = 2; n <= 12; n++) {
    const ordered = Array.from({ length: n }, (_, i) => i + 1);
    cases.push(ordered, ordered.slice().reverse(), ordered.map(i => (i * i + 2 * i) % 7));
  }
  for (const input of cases) {
    Object.freeze(input);
    const expected = [...input].sort((a, b) => a - b);
    for (const key of Object.keys(sortNames)) {
      const frames = trace(key, input);
      assert.deepEqual(frames[0].values, input);
      assert.deepEqual(frames.at(-1).values, expected, key);
      for (const metric of ['compare', 'write', 'move', 'swap']) {
        assert.ok(frames.every((frame, i) => (frame[metric] ?? 0) >= (frames[i - 1]?.[metric] ?? 0)), key + metric);
      }
      if (key === 'shell') {
        for (const frame of frames.filter(f => f.hole != null)) {
          const values = [...frame.values];
          values[frame.hole] = frame.tmp;
          assert.deepEqual(values.sort((a, b) => a - b), expected);
        }
      }
    }
  }
});

test('比較・交換・移動・書込を個別に数え、結合の同値は左を優先する', () => {
  const reversed = [8, 7, 6, 5, 4, 3, 2, 1];
  function metrics(key) {
    const last = trace(key, reversed).at(-1);
    return [last.compare, last.swap ?? 0, last.move ?? 0, last.write];
  }
  assert.deepEqual(metrics('bubble'), [28, 28, 0, 56]);
  assert.deepEqual(metrics('selection'), [28, 4, 0, 8]);
  assert.deepEqual(metrics('insertion'), [28, 0, 28, 35]);
  assert.deepEqual(metrics('shell'), [22, 0, 12, 29]);
  assert.deepEqual(metrics('merge'), [12, 0, 0, 48]);
  assert.deepEqual(metrics('count'), [0, 0, 0, 16]);
  assert.ok(trace('merge', [1, 1]).some(frame => frame.node === 'takeLeft'));
  assert.deepEqual(trace('count', [3, 1, 3, 0, 1, 3]).at(-1).counts, [1, 2, 0, 3]);
  for (const key of ['shell', 'merge', 'count']) {
    assert.deepEqual(trace(key, []).at(-1).values, []);
    assert.deepEqual(trace(key, [0]).at(-1).values, [0]);
  }
});

test('4-7の旧デモと手順は統合先に移り、例文と他の単元のIDは変わらない', () => {
  for (const name of Object.keys(examples)) {
    const prefix = 'demo-py47-' + name + '-';
    assert.equal(courseStepId(prefix + 'steps'), prefix + 'flow');
    assert.equal(courseStepId(prefix + 'demo'), prefix + 'intro');
    for (const suffix of ['intro', 'flow', 'code', 'feature']) {
      assert.equal(courseStepId(prefix + suffix), prefix + suffix);
    }
  }
  assert.equal(courseStepId('demo-py47-builtins'), 'demo-py47-builtins');
  assert.equal(courseStepId('demo-py46-jump-demo'), 'demo-py46-jump-demo');
});

test('4-7の手順番号は成功・未発見、再帰の戻り先、個数が0の箱にも対応する', () => {
  for (const [name, item] of Object.entries(examples)) {
    const seen = new Set();
    for (const target of [0, 2, 3, 8]) {
      const input = name === 'jump' ? [1, 2, 3, 5, 7] : [3, 1, 0, 3, 1];
      const frames = trace(name, input, { step: 2, target, boxes: 5 });
      frames.forEach((f, i) => {
        const { numbers: [n], label } = frameProcedure(name, frames, i);
        assert.ok(item.steps[n - 1], name + ' ' + f.node);
        assert.ok(label.startsWith('手順' + '①②③④⑤'[n - 1]));
        seen.add(n);
        if (f.node === 'hit' || f.node === 'miss') assert.equal(n, 5);
        if (name === 'merge' && f.node === 'return') assert.equal(n, frames[i - 1].node === 'base' ? 1 : 5);
        if (name === 'count' && f.node === 'next' && f.box != null) assert.equal(n, f.box === 2 ? 4 : 3);
      });
    }
    assert.equal(seen.size, item.steps.length, name);
  }
});
