import { linearFrames, binaryFrames, bubbleFrames, selectionFrames, insertionFrames, quickFrames }
  from './course-algorithm-frames.mjs?v=course-array-demos4';

// 1コマごとに配列と補助領域を固定する。デモ、フローチャート、実験で同じ記録を使う。
function recorder(input) {
  const values = input.slice(), frames = [];
  const metrics = { compare: 0, swap: 0, move: 0, write: 0 };
  function show(node, message, detail = {}) {
    frames.push({ node, message, values: values.slice(), ...metrics, ...detail });
  }
  return { frames, values, metrics, show };
}

function jump(input, { target, step }) {
  if (!Number.isInteger(step) || step < 1) throw new RangeError('間隔には正の整数を指定してください。');
  const { frames, metrics, show } = recorder(input);
  const n = input.length;
  let start = 0;
  show('start', '昇順の配列で、間隔 ' + step + ' で ' + target + ' を探します。');
  while (start < n) {
    const end = Math.min(start + step - 1, n - 1);
    const range = [start, end];
    const marks = { start, end };
    show('more', '今回の区間は添字 ' + start + ' から ' + end + ' までです。', { range, marks });
    const last = input[end];
    metrics.compare++;
    const skip = last < target;
    show('edge', '末尾の ' + last + (skip ? ' は ' + target + ' より小さいので、この区間は飛ばせます。'
      : ' は ' + target + ' 以上です。この区間を先頭から調べます。'), { marks, range, active: [end] });
    if (skip) {
      start = end + 1;
      show('skip', '次の区間の start を ' + start + ' にします。', { range: [start, n - 1], marks: { start } });
      continue;
    }
    for (let i = start; i <= end; i++) {
      const reused = i === end;
      if (!reused) metrics.compare++;
      const x = reused ? last : input[i];
      const state = { range, marks: { i, end }, active: [i] };
      show('probe', (reused ? '確認済みの末尾を使います。' : '') + '添字 ' + i + ' の値は ' + x + ' です。', state);
      show('match', x + (x === target ? ' は探索値と一致しました。' : ' は ' + target + ' と一致しません。'), state);
      if (x === target) {
        show('hit', '最初に一致した添字は ' + i + ' です。', { ...state, found: i });
        return frames;
      }
      show('past', x > target ? '探索値を超えたので、これより後ろにはありません。' : '次の添字へ進みます。', state);
      if (x > target) break;
    }
    show('miss', '見つかりません。−1 を返します。', { found: -1 });
    return frames;
  }
  show('more', '最後の区間を調べ終わりました。');
  show('miss', '見つかりません。−1 を返します。', { found: -1 });
  return frames;
}

function hash(input, { target, boxes }) {
  if (!Number.isInteger(boxes) || boxes < 1) throw new RangeError('箱の個数には正の整数を指定してください。');
  const { frames, metrics, show } = recorder(input);
  const table = Array.from({ length: boxes }, () => []);
  function record(node, message, detail) {
    show(node, message, { table: table.map(bucket => bucket.slice()), ...detail });
  }
  record('start', '空の箱を ' + boxes + ' 個用意します。まだ探索は始めません。');
  input.forEach((x, i) => {
    record('more', '添字 ' + i + ' の値 ' + x + ' を登録します。', { active: [i], marks: { i } });
    const box = x % boxes;
    table[box].push(i);
    record('register', x + ' % ' + boxes + ' = ' + box + '。' + (table[box].length > 1 ? '衝突したので同じ箱の末尾に追加します。' : 'この箱に登録します。'),
      { box, active: [i], marks: { i } });
  });
  record('more', input.length + ' 件の登録が完了しました。');
  const box = target % boxes;
  record('lookup', target + ' % ' + boxes + ' = ' + box + '。箱 ' + box + ' だけを調べます。', { box });
  for (const i of table[box]) {
    const state = { box, active: [i], marks: { i } };
    record('probe', '同じ箱の添字 ' + i + ' を取り出します。', state);
    metrics.compare++;
    record('match', input[i] + (input[i] === target ? ' は探索値と一致しました。' : ' は探索値と異なります。'), state);
    if (input[i] === target) {
      record('hit', '最初に一致した元の添字は ' + i + ' です。', { ...state, found: i });
      return frames;
    }
  }
  record('probe', 'この箱に未確認の要素はありません。', { box });
  record('miss', '見つかりません。−1 を返します。', { box, found: -1 });
  return frames;
}

function shell(input) {
  const { values, frames, show, metrics } = recorder(input);
  let gap = Math.floor(values.length / 2);
  show('start', '要素数の半分の整数部分を最初の間隔にします。', { gap });
  while (gap > 0) {
    show('gap', '間隔 ' + gap + ' で挿入ソートを行います。', { gap });
    for (let i = gap; i < values.length; i++) {
      const tmp = values[i];
      let j = i;
      function view(active = []) {
        return { gap, tmp, hole: j, active, marks: { i, j }, group: i % gap };
      }
      show('pick', '添字 ' + i + ' の ' + tmp + ' を tmp に退避します。', view());
      while (true) {
        const left = j - gap;
        if (left < 0) {
          show('check', 'これ以上左に候補がありません。', view());
          break;
        }
        metrics.compare++;
        const x = values[left];
        show('check', x + (x > tmp ? ' > ' : ' ≤ ') + tmp + (x > tmp ? '。右へ ' + gap + ' つずらします。' : '。この位置に挿入できます。'),
          { ...view([left]), pair: [left, j] });
        if (x <= tmp) break;
        values[j] = x;
        metrics.move++;
        metrics.write++;
        j = left;
        show('shift', x + ' を添字 ' + (j + gap) + ' に移し、候補の位置を左に移します。', view([j + gap]));
      }
      values[j] = tmp;
      metrics.write++;
      show('insert', 'tmp の ' + tmp + ' を添字 ' + j + ' に入れます。', { gap, marks: { i, j }, active: [j], group: i % gap });
      show('again', i + 1 < values.length ? '次の要素を取り出します。' : 'この間隔での整列が終わりました。', { gap });
    }
    gap = Math.floor(gap / 2);
    show('half', '間隔を半分にして小数部分を切り捨てます。', { gap });
  }
  show('gap', '間隔が 0 になりました。', { gap });
  show('done', 'すべての値が昇順に並びました。');
  return frames;
}

function merge(input) {
  const { values, frames, show, metrics } = recorder(input);
  show('start', '配列を半分ずつに分け、左側から順に整列します。');
  function sort(lo, hi, depth) {
    const range = [lo, hi - 1], segment = { range, depth };
    const length = hi - lo;
    show('base', '今回の範囲の要素は ' + length + ' 個です。', segment);
    if (length > 1) {
      const mid = Math.floor((lo + hi) / 2);
      const split = { ...segment, mid };
      show('split', '添字 ' + mid + ' から右の組になります。', split);
      show('left', '左の ' + (mid - lo) + ' 個を整列します。', split);
      sort(lo, mid, depth + 1);
      show('right', '左側が整列できました。右の ' + (hi - mid) + ' 個を整列します。', split);
      sort(mid, hi, depth + 1);
      show('join', '整列済みの2組を結合します。', split);
      const buf = [];
      let i = lo, j = mid;
      const state = () => ({ ...split, buf: buf.slice(), marks: { i: i < mid ? i : null, j: j < hi ? j : null } });
      while (i < mid && j < hi) {
        show('both', '左右とも未処理の値があります。', { ...state(), active: [i, j] });
        const takeLeft = values[i] <= values[j];
        metrics.compare++;
        show('compare', values[i] + (takeLeft ? ' ≤ ' : ' > ') + values[j] + '。' +
          (takeLeft ? '左側を先に取ります。' : '右側を先に取ります。'), { ...state(), active: [i, j] });
        const taken = takeLeft ? i++ : j++;
        buf.push(values[taken]);
        metrics.write++;
        show(takeLeft ? 'takeLeft' : 'takeRight', values[taken] + ' を作業用リストに追加しました。', { ...state(), active: [taken] });
      }
      show('both', '片方をすべて取り出しました。', state());
      buf.push(...values.slice(i, mid), ...values.slice(j, hi));
      metrics.write += mid - i + hi - j;
      show('rest', '残った値を順に末尾へ追加します。', { ...split, buf: buf.slice() });
      values.splice(lo, length, ...buf);
      metrics.write += length;
      show('copy', '結合した ' + length + ' 個を元の範囲に書き戻しました。', { ...segment, buf });
    }
    show('return', depth ? 'この範囲の処理を終え、呼び出し元に戻ります。' : '全体の処理を終えます。', segment);
  }
  sort(0, values.length, 0);
  show('done', 'すべての値が昇順に並びました。');
  return frames;
}

function count(input) {
  const { frames, show, metrics } = recorder(input);
  const counts = Array(Math.max(0, ...input) + 1).fill(0), output = [];
  function view(extra) { return { counts: counts.slice(), output: output.slice(), ...extra }; }
  show('start', '値ごとに回数を記録する箱を用意します。', view());
  input.forEach((x, i) => {
    show('more', '添字 ' + i + ' の ' + x + ' に注目します。', view({ marks: { i }, active: [i] }));
    metrics.write++;
    counts[x]++;
    show('add', x + ' の出現回数は ' + counts[x] + ' 回です。', view({ active: [i], box: x }));
  });
  show('more', 'すべての値を集計しました。', view());
  counts.forEach((amount, x) => {
    show('next', x + ' は ' + amount + ' 個あります。', view({ box: x }));
    for (let i = 0; i < amount; i++) {
      show('repeat', x + ' をあと ' + (amount - i) + ' 個書き出します。', view({ box: x }));
      output.push(x);
      metrics.write++;
      show('write', x + ' を ' + (i + 1) + ' 個目まで書き出しました。', view({ box: x }));
    }
    show('repeat', x + ' の書き出しが終わりました。', view({ box: x }));
  });
  show('next', 'すべての箱を確認しました。', view());
  show('done', '出現回数の合計は ' + output.length + '。入力と同じ個数です。', view({ values: output.slice() }));
  // 集計中の棒の目盛りを最後まで同じにする。
  const maxCount = Math.max(...counts);
  for (const frame of frames) frame.maxCount = maxCount;
  return frames;
}

const previous = { linear: linearFrames, binary: binaryFrames, bubble: bubbleFrames,
  selection: selectionFrames, insertion: insertionFrames, quick: quickFrames };
const current = { jump, hash, shell, merge, count };

export const searchNames = { linear: 'リニア', binary: 'バイナリ', jump: 'ジャンプ', hash: 'ハッシュ' };
export const sortNames = { bubble: 'バブル', selection: '選択', insertion: '挿入', quick: 'クイック',
  shell: 'シェル', merge: 'マージ', count: 'カウント' };

export function trace(name, input, options = {}) {
  if (current[name]) return current[name](input, options);
  let inserts = 0;
  return previous[name](input, options.target).map(frame => {
    if (name === 'insertion' && frame.phase === 'move' && frame.held == null) inserts++;
    return {
      ...frame,
      values: frame.order.map(index => index == null ? null : input[index]),
      tmp: frame.held == null ? undefined : input[frame.held],
      hole: frame.order.indexOf(null),
      write: (frame.swap ?? 0) * 2 + (frame.move ?? 0) + inserts
    };
  });
}
