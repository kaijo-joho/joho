import assert from 'node:assert/strict';
import { test } from 'node:test';
import { binaryFrames, insertionFrames, linearFrames, quickFrames, selectionFrames } from '../course-algorithm-frames.mjs';

test('探索デモは最初の一致、範囲の変化、未発見を表す', () => {
  const linear = [10, 23, 45, 67, 89, 12, 3];
  const binary = Array.from({ length: 12 }, (_, index) => index);
  assert.equal(linearFrames([7, 1, 7], 7).at(-1).found, 0);
  const found = linearFrames(linear, 45).at(-1);
  assert.equal(found.found, 2);
  assert.equal(found.compare, 3);
  const linearMiss = linearFrames(linear, 13).at(-1);
  assert.equal(linearMiss.compare, 7);
  assert.equal(linearMiss.found, -1);
  const narrowed = binaryFrames(binary, 6);
  assert.deepEqual(narrowed.filter(frame => frame.active?.length).map(frame => frame.marks.mid), [5, 8, 6]);
  assert.equal(narrowed.at(-1).found, 6);
  assert.equal(narrowed.at(-1).compare, 3);
  assert.match(narrowed[2].message, /中央の値 5 は探索値 6 より小さいので、left = mid \+ 1 = 6/);
  const lower = binaryFrames(binary, 4)[2];
  assert.equal(lower.compare, 1);
  assert.match(lower.message, /中央の値 5 は探索値 4 より大きいので、right = mid - 1 = 4/);
  const missing = binaryFrames(binary, 12).at(-1);
  assert.equal(missing.found, -1);
  assert.equal(missing.compare, 4);
  assert.deepEqual(missing.range, [12, 11]);
});

test('選択ソートは最小値をたどり、異なる位置だけを交換する', () => {
  const values = [3, 7, 9, 5, 1];
  const frames = selectionFrames(values);
  assert.ok(frames.some(frame => frame.marks?.min === 4 && frame.marks.i === 0));
  const swap = frames.find(frame => frame.phase === 'swap');
  assert.deepEqual(swap.active, [0, 4]);
  assert.deepEqual(swap.order.map(id => values[id]), [1, 7, 9, 5, 3]);
  assert.equal(frames.at(-1).compare, 10);
  assert.equal(frames.at(-1).swap, 4);
  assert.equal(selectionFrames([1, 2]).at(-1).swap, 0);
});

test('挿入ソートは tmp と空き枠を保持し、同値の順序を保つ', () => {
  const frames = insertionFrames([5, 3, 0, 1, 4, 2]);
  assert.deepEqual(frames[1].order, [0, null, 2, 3, 4, 5]);
  assert.deepEqual(frames[3].order, [null, 0, 2, 3, 4, 5]);
  for (const { held, order } of frames) {
    assert.equal(order.filter(id => id === null).length, Number(Number.isInteger(held)));
    assert.deepEqual(order.filter(id => id !== null).concat(held ?? []).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
  }
  assert.equal(frames.at(-1).compare, 12);
  assert.equal(frames.at(-1).move, 9);
  assert.deepEqual(insertionFrames([3, 2, 1, 2]).at(-1).order, [2, 1, 3, 0]);
});

test('クイックソートの配列デモは交差したら止め、同じ位置の交換は数えない', () => {
  const values = [3, 4, 0, 1, 2];
  const frames = quickFrames(values);
  const swap = frames.find(frame => frame.phase === 'swap');
  assert.equal(swap.pivot, 0);
  assert.deepEqual(swap.marks, { left: 0, right: 2, pivot: 0 });
  assert.deepEqual(swap.order.map(id => values[id]), [0, 4, 3, 1, 2]);
  const split = frames.find(frame => frame.groups);
  assert.deepEqual(split.groups, { left: [0, 0], right: [1, 4] });
  assert.equal(frames.at(-1).compare, 15);
  assert.equal(frames.at(-1).swap, 4);
  assert.equal(quickFrames([0, 1]).at(-1).swap, 0);
});

test('いずれの整列デモも少数要素と重複のあるリストを整列できる', () => {
  for (const build of [selectionFrames, insertionFrames, quickFrames]) {
    for (const values of [[0, 0], [2, 1], [1, 0, 1, 0], [8, 0, 1, 2, 2, 7, 6, 6, 5, 3, 0, 4]]) {
      const result = build(values).at(-1).order.map(id => values[id]);
      assert.deepEqual(result, values.slice().sort((a, b) => a - b));
    }
  }
});
