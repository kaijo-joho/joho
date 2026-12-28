import test from 'node:test';
import assert from 'node:assert/strict';
import { binaryMaximum, searchPath } from '../algorithm-study.mjs';
import { courseStepId } from '../course-lesson.mjs';
import { guidedInputs } from '../exercise-guide.mjs';
import { hasPreviousExerciseSet, previousExerciseSet, productionTestUnits } from '../production-test.mjs';

test('4-2の表は両端を含む探索範囲を示し、グラフの段差は実際の最大回数と一致する', () => {
  for (let n = 0; n <= 32; n++) {
    let longest = 0;
    for (let target = 0; target < n; target++) {
      const path = searchPath(n, target);
      let left = 0, right = n - 1;
      for (const row of path) {
        const mid = Math.floor((left + right) / 2);
        assert.deepEqual([row.left, row.right, row.mid, row['arr[mid]']], [left, right, mid, mid]);
        if (mid < target) left = mid + 1;
        else if (mid > target) right = mid - 1;
        else assert.equal(row, path.at(-1));
      }
      assert.equal(path.at(-1).mid, target);
      longest = Math.max(longest, path.length);
    }
    assert.equal(binaryMaximum(n), longest);
  }
  assert.deepEqual([0, 1, 8, 15, 16, 32].map(binaryMaximum), [0, 1, 4, 4, 5, 6]);
  assert.deepEqual(searchPath(16, 15).map(row => row.mid), [7, 11, 13, 14, 15]);
});

test('統合前のデモ・練習・手順のリンクは導入・問1・フローチャートの各ステップを開く', () => {
  for (const [unit, old, current] of [
    [41, 'e248582a', '0a4b91da'], [42, 'a83b0d6b', 'fcfbccd1'], [42, 'a01cda1e', '70d66c0c'],
    [43, '5c426f39', 'd8b433e9'], [44, '68e65620', '79f76620'], [45, 'c4cd70a4', '923a37b8'], [46, '8feddf2f', 'dc4e1fd3'],
    [42, '4d3d427d', '1a3d3073'], [43, 'd0a07263', '882720b1'], [44, 'd5593bfe', 'f3b0f600'],
    [45, 'dac508a2', 'c3234404'], [46, '8bd227a1', '6c51db87']
  ]) {
    const id = suffix => 'demo-py' + unit + '-step-' + suffix;
    assert.equal(courseStepId(id(old)), id(current));
    assert.equal(courseStepId(id(current)), id(current));
  }
});

test('4-2では指定した5問だけ旧Aの記録を引き継ぎ、入力付きのBとCだけ確認タブを使う', () => {
  const unit = productionTestUnits.find(item => item.id === 'py42');
  assert.deepEqual(unit.exercises, ['py42a', 'py42b', 'py42c']);
  assert.equal(hasPreviousExerciseSet('py42b'), false);
  const b = { setId: 'py42b', version: 'py42-review-20261219-v1' };
  const cases = (ids, values) => ({ cases: ids.split(',').map((id, i) => ({ id, inputs: [String(values[i])] })) });
  for (const key of ['3-01', '3-02', '3-03', '4-01', '4-02']) {
    const q = { ...b, questionId: 'py42a_' + key };
    assert.equal(previousExerciseSet(q), 'py42a');
    assert.equal(previousExerciseSet({ ...q, version: 'older' }), undefined);
    assert.equal(guidedInputs(q, cases('first,second,third', [31, 63, 64])), key === '3-01');
    assert.equal(guidedInputs(q, cases('first,second,third', [0, 31, 63])), key === '4-01');
  }
  assert.equal(previousExerciseSet({ ...b, questionId: 'py42a_2-01' }), undefined);
  const c = { setId: 'py42c', questionId: 'py42c_1-01', version: 'py42c-1-20261221-v1' };
  assert.equal(guidedInputs(c, cases('repeated,all,absent,empty', [1, 2, 3, 4])), true);
  assert.equal(guidedInputs(c, cases('repeated,all,absent,empty', [1, 2, 4, 3])), false);
});
