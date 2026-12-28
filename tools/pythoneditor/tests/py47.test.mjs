import { caseStudies, createCaseRecord } from '../py47-cases.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { experiments, setup, resultFor, generate, shuffle, experimentStatus } from '../py47-experiments.mjs';
import { createNotebook, notebookKey } from '../py47-notebook.mjs';
import { trace, searchNames, sortNames } from '../py47-traces.mjs';
import { productionTestUnit } from '../production-test.mjs';
import { productionTestConfig } from '../production-test-config.mjs';
import { examples, builtins } from '../py47-content.mjs';
import { py47Practice } from '../py47-practice.mjs';
import { lessonTips, lessonTipOffsets } from '../course-lesson-tips.mjs';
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

test('4-7の6例文は①の実行と②を区別し、実行結果のない過去の★だけでは出力を作らない', () => {
  let total = 0;
  for (const [name, item] of Object.entries({ ...examples, builtins })) {
    const key = 'demo-py47-' + name + (name === 'builtins' ? '' : '-code');
    const checks = py47Practice(name, item);
    const run = { outcome: 'success', programStdout: item.output + '\n' };
    const answer = checks.confirm(0, item.code, run);
    assert.equal(checks.comparison(0, answer).output, item.output);
    assert.equal(checks.comparison(1, answer), undefined);
    assert.equal(checks.comparison(0, 'passed'), undefined);
    assert.equal(checks.confirm(0, checks.previousModelCode, run), answer);
    assert.equal(checks.confirm(1, item.code, run), undefined);
    assert.equal(checks.confirm(0, 'print(7)', run), undefined);
    for (const bad of [{ outcome: 'error' }, { truncated: true }, { programStdout: '' }])
      assert.equal(checks.confirm(0, item.code, { ...run, ...bad }), undefined);
    assert.equal(checks.target('# memo\n' + item.code).line, checks.target(item.code).line + 1);
    for (const tip of [lessonTips[key]].flat()) {
      assert.equal(lessonTipOffsets(item.code, tip).length, 1);
      total++;
    }
  }
  assert.equal(total, 12);
});

test('カウントソートは3個の3のうち任意の1個だけを変更し、実際に試した配列を復元する', () => {
  const checks = py47Practice('count', examples.count);
  const result = { outcome: 'success', programStdout: '[0, 1, 1, 2, 3, 3]\n' };
  const change = arr => checks.previousModelCode.replace('arr = [3, 1, 3, 0, 1, 3]', 'arr=' + JSON.stringify(arr));
  for (const i of [0, 2, 5]) {
    const values = [3, 1, 3, 0, 1, 3];
    values[i] = 2;
    const answer = checks.confirm(1, change(values), result);
    assert.deepEqual(JSON.parse(checks.comparison(1, answer).values[0]), values);
  }
  assert.equal(checks.confirm(1, change([2, 1, 2, 0, 1, 3]), result), undefined);
  assert.equal(checks.confirm(1, change([0, 1, 1, 2, 3, 3]), result), undefined);
});

test('旧シェルソート①は実際の1行出力を受理し、②へのコピーだけが移動回数を数えて返す', () => {
  const item = examples.shell;
  const checks = py47Practice('shell', item);
  const sorted = '[1, 2, 3, 4, 5, 6, 7, 8]';
  const reverse = '[8, 7, 6, 5, 4, 3, 2, 1]';
  const run = { outcome: 'success', programStdout: sorted };
  for (const code of [item.code, checks.previousModelCode]) {
    const old = code.split('\n').filter(line => !line.startsWith('    moves') && !line.includes('moves + 1')
      && !line.includes('return moves') && !line.includes('移動回数')).join('\n')
      .replace('moves = shell_sort(arr)', 'shell_sort(arr)') + '\n# 保存済み';
    assert.equal(checks.comparison(0, checks.confirm(0, old, run)).output, sorted);
    assert.equal(checks.inherit(old), code + '\n# 保存済み');
    assert.equal(checks.inherit(code), code);
    assert.ok(checks.confirm(1, checks.inherit(old).replace(reverse, sorted), {
      ...run, programStdout: sorted + '\n移動回数 0'
    }));
  }
});

function experimentResult(config) {
  const traces = config.methods.map(name => [name, trace(name, config.input, config)]);
  return resultFor(config, traces);
}

function labStorage() {
  const data = new Map([['lesson', '既存の記録']]);
  const store = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  return { data, store, load: () => createNotebook(() => store) };
}

test('シャッフルは元の値と個数を保持し、同じ値が多い配列には2〜16個のどの長さでも重複がある', () => {
  const sorted = a => [...a].sort((x, y) => x - y);
  for (let size = 2; size <= 16; size++) {
    const ordered = Array.from({ length: size }, (_, i) => i + 1);
    const repeated = generate(size, 'repeated');
    assert.equal(repeated.length, size);
    assert.ok(new Set(repeated).size < size);
    assert.deepEqual(sorted(generate(size, 'random')), ordered);
    for (const a of [ordered, repeated, [3,1,3,0,1,3], [8,3,6,1]]) {
      const copy = shuffle(Object.freeze(a));
      assert.notEqual(copy, a);
      assert.deepEqual(sorted(copy), sorted(a));
    }
  }
});

test('ケース①の参考値、シェルの添字の組、カウントの箱の個数がデモと一致する', () => {
  const roster = caseStudies[0];
  const probes = [21, 25, 28].map(target => trace('binary', roster.input, { target }).at(-1).compare);
  assert.deepEqual(probes, [4, 2, 4]);
  assert.match(roster.reason.explain, /合計 10 回/);
  const gaps = trace('shell', [8,7,6,5,4,3,2,1]).filter(s => s.node === 'half');
  assert.deepEqual(gaps[0].values, [4,3,2,1,8,7,6,5]);
  assert.deepEqual(gaps[1].values, [2,1,4,3,6,5,8,7]);
  assert.deepEqual(trace('count', [3,1,3,0,1,3]).at(-1).counts, [1,2,0,3]);
  assert.equal(trace('count', Array(100).fill(1)).at(-1).counts.length, 2);
  assert.equal(trace('count', [0,9]).at(-1).counts.length, 10);
});

test('実験⑥は重複と並び順を区別する。同じ比較回数でも重複の有無が違う', () => {
  const task = experiments.find(t => t.id === 'duplicates');
  const samples = task.values.map(v => setup(task, v).input);
  assert.deepEqual(samples[1], [3,1,3,0,1,3,0,1]);
  const inputs = [...samples, [...samples[1]].sort((x,y) => x-y), [6,3,7,1,4,8,2,5]];
  assert.deepEqual(inputs.map(a => trace('merge', a).at(-1).compare), [12,17,12,17]);
  assert.equal(new Set(experiments.map(t => t.hint)).size, experiments.length);
});

test('実験6課題の20条件は最終コマの実測値を比較し、考察の選択と確認を別に復元する', () => {
  const { load, data } = labStorage();
  const expected = [
    [[8,4,5,2],[1,3,2,1],[12,4,4,3]], [[8],[5],[4],[9]], [[8],[3],[2],[3],[1]],
    [[28,22],[8,18],[7,17]], [[6,10,4],[28,24,12],[120,58,32]], [[12,0],[17,0]]
  ];
  assert.equal(experiments.length, 6);
  const book = load();
  for (const [index, task] of experiments.entries()) {
    assert.equal(book.progress(task), 0);
    const rows = task.values.map((value, i) => {
      const run = experimentResult(setup(task, value));
      assert.deepEqual(task.methods.map(k => run.rows[k].compare), expected[index][i]);
      if (run.rows.hash) assert.equal(run.rows.hash.register, 12);
      if (run.rows.count) assert.equal(run.rows.count.write, 16);
      assert.ok(book.attempt(task, i, value, 10, run));
      assert.equal(load().progress(task), i + 1);
      return run.rows;
    });
    assert.ok(task.hint.length > 0 && task.hint !== task.explain(rows));
    assert.doesNotMatch(task.explain(rows), /undefined|NaN/);
    assert.equal(task.answer, [1,2,0,2,1,0][index]);
    book.select(task, task.values.length);
    for (const checked of [false, true]) {
      book.answer(task, task.answer, checked);
      assert.deepEqual(load().page(task).answer, { choice: task.answer, checked });
      assert.equal(load().page(task).index, task.values.length);
    }
  }
  assert.equal(data.get('lesson'), '既存の記録');
});

test('実験条件と考察の現在の回答は別々に表示し、再回答は条件の達成数を変えない', () => {
  const { load } = labStorage(), book = load();
  for (const task of experiments) {
    const size = task.values.length;
    assert.equal(experimentStatus(task, book), '実験条件 0 / ' + size + '　考察 未回答');
    task.values.forEach((value, i) => book.attempt(task, i, value, 8, experimentResult(setup(task, value))));
    const done = '実験条件 ' + size + ' / ' + size + '　考察 ';
    assert.equal(experimentStatus(task, load()), done + '未回答');
    const wrong = (task.answer + 1) % task.choices.length;
    for (const [choice, checked, status] of [[wrong, false, '選択中'], [wrong, true, '再挑戦'],
      [task.answer, true, '正解'], [wrong, true, '再挑戦']]) {
      book.answer(task, choice, checked);
      assert.equal(experimentStatus(task, load()), done + status);
    }
  }
});

test('課題の未完了・条件違いは確認に数えず、再試行でも確認済みの実測値を保持する', () => {
  const { load } = labStorage(), book = load(), task = experiments[1];
  const run = experimentResult(setup(task, 3));
  assert.equal(book.attempt(task, 1, 3, 8), false);
  assert.equal(book.history('search').length, 0);
  assert.equal(load().page(task).checks[1].frame, 8);
  assert.equal(book.attempt(task, 0, 3, 10, run), false);
  assert.equal(book.attempt(task, 0, 1, 10, run), false);
  assert.equal(book.progress(task), 0);
  assert.ok(book.attempt(task, 1, 3, 10, run));
  book.attempt(task, 1, 6, 0);
  assert.equal(load().page(task).checks[1].value, 6);
  assert.deepEqual(load().page(task).checks[1].result, run);
  book.remove('search');
  assert.equal(load().history('search').length, 0);
  assert.equal(load().progress(task), 1);
});

test('サーチとソート各20件。配列を含めて重複を除き、再実験の登録・個別削除・全消去は種別ごと', () => {
  const { load } = labStorage(), book = load();
  for (let i = 0; i < 23; i++) {
    const search = setup(experiments[0], i);
    const sort = { ...setup(experiments[3], 'ordered'), type: 'random', input: [1 + i % 8, 1 + Math.floor(i / 8), 4] };
    for (const config of [search, sort]) {
      book.experiment(config, experimentResult(config));
      book.experiment(config, experimentResult(config));
    }
  }
  for (const mode of ['search', 'sort']) assert.equal(load().history(mode).length, 20);
  assert.equal(book.history('search').at(-1).config.target, 3);
  const old = book.history('sort').at(-1);
  book.experiment(old.config);
  assert.deepEqual(load().free('sort'), old.config);
  assert.notDeepEqual(load().history('sort')[0], old);
  book.experiment(old.config, old);
  assert.deepEqual(load().history('sort')[0], old);
  book.remove('sort', old);
  assert.equal(load().history('sort').length, 19);
  book.remove('search');
  assert.equal(load().history('sort').length, 19);
  assert.equal(load().history('search').length, 0);
});

test('別タブの別課題・同一課題内の別条件は統合し、削除は見えていた履歴に限る', () => {
  const { load } = labStorage();
  const a = load(), b = load(), c = load();
  const finish = (book, task, i) => {
    const v = task.values[i];
    book.attempt(task, i, v, 9, experimentResult(setup(task, v)));
  };
  finish(a, experiments[0], 0);
  finish(b, experiments[3], 0);
  finish(c, experiments[0], 1);
  assert.equal(c.warning(), '');
  assert.deepEqual(experiments.map(task => load().progress(task)), [2,0,0,1,0,0]);
  assert.deepEqual(load().history('search').map(run => run.config.target), [2,21]);
  a.remove('search');
  assert.deepEqual(load().history('search').map(run => run.config.target), [2]);
  assert.equal(load().progress(experiments[0]), 2);
  assert.equal(load().history('sort').length, 1);
});

test('実験の容量不足・未対応版・壊れたJSONでも既存の記録を上書きしない', () => {
  const { load, data, store } = labStorage();
  const a = load(), task = experiments[0], run = experimentResult(setup(task, 21));
  a.attempt(task, 0, 21, 9, run);
  const previous = data.get(notebookKey);
  const write = store.setItem;
  store.setItem = () => { throw Error('full'); };
  a.select(task, 1);
  assert.equal(a.retryable(), true);
  assert.equal(a.unsaved(), true);
  assert.equal(data.get(notebookKey), previous);
  store.setItem = write;
  a.retry();
  assert.equal(a.warning(), '');
  assert.equal(a.unsaved(), false);
  assert.equal(load().page(task).index, 1);
  for (const invalid of ['{', previous.replace('"version":1', '"version":2')]) {
    data.set(notebookKey, invalid);
    const broken = load();
    assert.match(broken.warning(), /読み込めません/);
    broken.select(task, 1);
    broken.retry();
    assert.equal(broken.unsaved(), true);
    assert.equal(data.get(notebookKey), invalid);
  }
  assert.equal(data.get('lesson'), '既存の記録');
});

test('旧条件の1枠を除いて復元し、回数は再計算する。元データの退避に失敗したら置換しない', () => {
  const { load, data, store } = labStorage(), book = load();
  for (const task of experiments) {
    task.values.forEach((v, i) => book.attempt(task, i, v, 12, experimentResult(setup(task, v))));
    book.answer(task, task.answer, true);
  }
  book.experiment(setup(experiments[1], 6));
  const old = JSON.parse(data.get(notebookKey));
  old.pages.duplicates.checks[1].result.config.input[0] = 7;
  old.pages.stride.checks[0].result.rows.jump.compare = 1;
  old.sort[0].rows.merge.write = -1;
  const raw = JSON.stringify(old);
  data.set(notebookKey, raw);
  const restored = load();
  assert.deepEqual(experiments.map(task => restored.progress(task)), [3,4,5,3,3,1]);
  assert.match(restored.warning(), /再計算/);
  assert.equal(restored.unsaved(), false);
  assert.equal(restored.page(experiments[1]).checks[0].result.rows.jump.compare, 8);
  assert.deepEqual(restored.page(experiments[5]).answer, { choice: 0, checked: true });
  assert.equal(restored.free('search').step, 6);
  assert.equal(restored.history('search').length, 12);
  assert.equal(restored.history('sort').length, 8);
  assert.equal(restored.history('sort')[0].rows.merge.write, 48);
  assert.equal(data.get(notebookKey), raw);
  const write = store.setItem;
  store.setItem = (key, v) => { if (key.includes('.backup.')) throw Error('full'); write(key, v); };
  restored.select(experiments[5], 1);
  assert.equal(data.get(notebookKey), raw);
  assert.equal(restored.unsaved(), true);
  store.setItem = write;
  restored.retry();
  assert.equal(data.get(notebookKey + '.backup.1'), raw);
  assert.equal(load().warning(), '');
  assert.deepEqual(experiments.map(task => load().progress(task)), [3,4,5,3,3,1]);
  const v = experiments[5].values[1];
  restored.attempt(experiments[5], 1, v, 10, experimentResult(setup(experiments[5], v)));
  assert.equal(load().progress(experiments[5]), 2);
  assert.equal(data.get(notebookKey + '.backup.1'), raw);
});

test('考察とケースの同一欄の競合は選択時まで保護し、両方の控えと達成を残す', () => {
  for (const own of [true, false]) {
    const { load, store, data } = labStorage();
    const task = experiments[0];
    const a = load(), b = load();
    a.answer(task, 0, true);
    const raw = data.get(notebookKey);
    b.answer(task, 1, true);
    assert.equal(data.get(notebookKey), raw);
    assert.ok(b.conflict());
    assert.equal(b.unsaved(), true);
    b.resolve(own);
    assert.equal(b.unsaved(), false);
    assert.equal(load().page(task).answer.choice, own ? 1 : 0);
    assert.ok([...data.values()].includes(raw));
    assert.equal(JSON.parse(data.get(notebookKey + '.backup.1')).pages.find.answer.choice, 1);
    const read = () => createCaseRecord(caseStudies[0], () => store);
    const first = read(), second = read();
    first.choose(0, 0);
    first.confirm(0);
    second.choose(0, 1);
    assert.equal(second.conflict().length, 1);
    first.choose(1, 1);
    second.resolve(own); // 選んでいる間に別タブで更新された。
    assert.ok(second.conflict());
    assert.equal(read().answer(0).choice, 0);
    second.resolve(own);
    assert.equal(read().answer(0).choice, own ? 1 : 0);
    assert.equal(read().answer(1).choice, 1);
    assert.equal(read().progress(), 1);
  }
});

test('同じタブの未保存分を復元し、別タブの達成を保ちながら再試行する', () => {
  const { store, load } = labStorage(), tab = labStorage();
  const options = { session: () => tab.store };
  tab.store.removeItem = key => tab.data.delete(key);
  const read = () => createNotebook(() => store, options);
  const study = () => createCaseRecord(caseStudies[0], () => store, options);
  const book = read(), record = study(), write = store.setItem;
  store.setItem = () => {};
  const task = experiments[0], v = task.values[0];
  book.attempt(task, 0, v, 1, experimentResult(setup(task,v)));
  record.choose(0, 1);
  record.confirm(0);
  assert.ok(book.unsaved() && record.unsaved());
  store.setItem = write;
  load().answer(experiments[2], 1, false);
  const b = read(), c = study();
  assert.ok(b.unsaved() && c.unsaved());
  assert.equal(b.progress(task), 1);
  assert.equal(c.progress(), 1);
  b.retry();
  c.retry();
  assert.equal(load().progress(task), 1);
  assert.equal(load().page(experiments[2]).answer.choice, 1);
  assert.equal(study().progress(), 1);
  assert.equal(tab.data.size, 1);
});

test('ケースは第6節と同じ実測値を使い、登録は名簿ごとに一度だけ数える', () => {
  const [search, writes, scores] = caseStudies;
  assert.deepEqual(caseStudies.map(s => s.id), ['search', 'writes', 'scores']);
  assert.deepEqual(search.trials.map(t => t.counts), [[8, 14], [27, 17]]);
  assert.deepEqual(search.trials[1].runs.map(r => r.rows.hash.compare), [2, 1, 2]);
  assert.deepEqual(writes.trials.map(t => t.counts), [[28, 8], [2, 8]]);
  assert.deepEqual(writes.input, [1, 2, 3, 5, 4, 6, 7, 8]);
  for (const c of [search, writes]) {
    for (const t of c.trials) {
      assert.equal(t.answer, t.counts.indexOf(Math.min(...t.counts)));
      for (const run of t.runs) {
        assert.deepEqual(run, experimentResult(run.config));
        assert.deepEqual(run.config.input, c.input);
      }
    }
  }
  assert.deepEqual([...scores.trials, scores.example].map(t => [t.boxes, t.answer]), [[10, 1], [1000001, 0], [101, 1]]);
  assert.ok(scores.trials.every(t => !t.runs && t.max + 1 === t.boxes));
});

test('ケースの解答・確認・選択位置を独立に復元し、既存の実験と学習状態を変更しない', () => {
  const { store, load, data } = labStorage();
  const run = experimentResult(setup(experiments[0], 21));
  load().experiment(run.config, run);
  const saved = data.get(notebookKey);
  for (const study of caseStudies) {
    const read = () => createCaseRecord(study, () => store);
    assert.equal(read().progress(), 0);
    assert.equal(read().available(1), false);
    read().confirm(0);
    assert.equal(read().status(), 'new');
    study.trials.forEach((trial, i) => {
      read().choose(i, 1 - trial.answer);
      assert.equal(read().answer(i).checked, false);
      assert.equal(read().progress(), i);
      read().confirm(i);
      assert.equal(read().available(i + 1), true);
      read().select(i + 1);
      assert.equal(read().selected(), i + 1);
    });
    read().choose(2, (study.reason.answer + 1) % 3);
    read().confirm(2);
    assert.equal(read().progress(), 2);
    read().choose(2, study.reason.answer);
    assert.equal(read().progress(), 2);
    read().confirm(2);
    assert.equal(read().progress(), 3);
    read().choose(0, study.trials[0].answer);
    assert.equal(read().progress(), 3);
    assert.equal(read().answer(0).checked, false);
    assert.equal(data.get(notebookKey), saved);
    assert.equal(data.get('lesson'), '既存の記録');
  }
});

test('別タブの更新と読取失敗を上書きせず、容量不足からケースだけ再保存できる', () => {
  const { store, data } = labStorage();
  const read = () => createCaseRecord(caseStudies[0], () => store);
  const a = read(), b = read(), setItem = store.setItem;
  store.setItem = () => { throw Error('quota'); };
  a.choose(0, 1);
  a.confirm(0);
  assert.ok(a.retryable());
  store.setItem = setItem;
  a.retry();
  assert.equal(read().progress(), 1);
  b.choose(0, 0);
  assert.equal(b.status(), 'warning');
  assert.equal(read().answer(0).choice, 1);
  assert.ok(!b.retryable());
  for (const broken of ['{', '{"current":8}', data.get(a.key).replace('"choice":1', '"choice":4')]) {
    data.set(a.key, broken);
    const record = read();
    assert.equal(record.status(), 'warning');
    record.choose(0, 0);
    record.retry();
    assert.equal(data.get(a.key), broken);
  }
  assert.equal(data.get('lesson'), '既存の記録');
});
