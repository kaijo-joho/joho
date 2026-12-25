import '../../js/flowchart_demo.js?v=course-array-demos1';
import '../../js/sort_flowchart_demo.js?v=py43-bars1';

const { buildLinearSteps, buildBinarySteps } = globalThis.FlowchartDemo;
const { buildBubbleSteps, buildSelectionSteps, buildInsertionSteps } = globalThis.SortFlowchartDemo;

function history(length) {
  const indices = Array.from({ length }, (_, index) => index);
  const order = indices.slice();
  const frames = [];
  // 値ではなく元の添字を保持すると、値が同じでも別々の棒として動かせる。
  const show = (message, state = {}) => frames.push({ ...state, message, order: order.slice() });
  return { indices, order, frames, show };
}

export function linearFrames(values, target) {
  const { frames, show } = history(values.length);
  const last = values.length - 1;
  let compare = 0;
  for (const { node, description, state: { i, x } } of buildLinearSteps(values, target)) {
    switch (node) {
      case 'prepare':
        show('「次へ」で先頭から調べます。i は調べる位置です。', { range: [0, last] });
        break;
      case 'loop':
        show(`インデックス番号 ${i} の値 ${values[i]} を調べます。`, { compare, range: [i, last], marks: { i }, active: [i] });
        break;
      case 'compare':
        compare += 1;
        break;
      case 'next':
        show(description, { compare, range: [i + 1, last], marks: { i } });
        break;
      case 'found':
        show(description, { compare, range: [i, last], marks: { i }, found: x });
        break;
      case 'missing':
        show(description, { compare, range: [last + 1, last], found: -1 });
        break;
    }
  }
  return frames;
}

export function binaryFrames(values, target) {
  const { frames, show } = history(values.length);
  let compare = 0;
  for (const { node, description, state: { left, right, mid, x, 'arr[mid]': value } } of buildBinarySteps(values, target)) {
    const marks = { left, mid, right };
    const range = [left, right];
    switch (node) {
      case 'init':
        show('「次へ」で中央の値を調べます。left と right は探索範囲の両端、mid は中央の位置です。', { marks, range });
        break;
      case 'mid':
        show(description, { compare, marks, range, active: [mid] });
        break;
      case 'equal':
        compare += 1;
        break;
      case 'left':
        show(`中央の値 ${value} は探索値 ${target} より小さいので、left = mid + 1 = ${left} として中央と左側を探索範囲から外します。`,
          { compare, marks, range });
        break;
      case 'right':
        show(`中央の値 ${value} は探索値 ${target} より大きいので、right = mid - 1 = ${right} として中央と右側を探索範囲から外します。`,
          { compare, marks, range });
        break;
      case 'found':
      case 'missing':
        show(description, { compare, marks, range, found: x });
        break;
    }
  }
  return frames;
}

export function bubbleFrames(values) {
  const { indices, order, frames, show } = history(values.length);
  show('「次へ」で右端の2本から比較します。i は未整列範囲の先頭、j と j + 1 は比較する2つの位置です。');

  for (const { node, state: { i, j, 比較: compare, 交換: swap } } of buildBubbleSteps(values)) {
    if (node === 'swap') {
      [order[j], order[j + 1]] = [order[j + 1], order[j]];
      continue;
    }
    if (node !== 'compare' && node !== 'next') continue;

    const previous = frames.at(-1);
    const comparing = node === 'compare';
    const exchanged = swap > previous.swap;
    const finishedPass = !comparing && j === i;
    const finishedSort = finishedPass && i === values.length - 2;
    const [left, right] = previous.order.slice(j, j + 2).map(index => values[index]);
    let message = `${left} と ${right} を比較します。`;
    if (!comparing) {
      message = exchanged ? `${left} ＞ ${right} なので交換します。` : `${left} ≦ ${right} なので交換しません。`;
      if (finishedSort) message += ' すべて昇順に並びました。';
      else if (finishedPass) message += ` インデックス ${i} の位置が確定しました。`;
    }
    const marks = { i, j, 'j+1': j + 1 };
    const sorted = finishedSort ? indices : indices.slice(0, i + Number(finishedPass));
    show(`i = ${i}、j = ${j}、j + 1 = ${j + 1}。${message}`, {
      compare, swap, marks, sorted, active: [j, j + 1], phase: exchanged ? 'swap' : 'compare'
    });
  }
  return frames;
}

export function selectionFrames(values) {
  const { indices, order, frames, show } = history(values.length);
  const shown = new Set(['init-min', 'compare', 'update-min', 'check-swap', 'swap', 'commit', 'done']);
  show('「次へ」で最小値を探します。i は未整列範囲の先頭、j は調べる位置、min は暫定最小値の添字（min_index）です。');
  for (const { node, description, state: { i, j, min_index: min, 比較: compare, 交換: swap } } of buildSelectionSteps(values)) {
    if (!shown.has(node)) continue;

    const exchanging = node === 'swap';
    if (exchanging) [order[i], order[min]] = [order[min], order[i]];
    const finishedPass = node === 'commit';
    const finishedSort = node === 'done';
    const marks = finishedSort ? {} : { i, j, min: finishedPass || exchanging ? null : min };
    const sorted = finishedSort ? indices : indices.slice(0, i + Number(finishedPass));
    const active = exchanging ? [i, min] : node === 'compare' ? [j, min] : [];
    const message = node === 'check-swap'
      ? (i === min ? '未整列範囲の先頭が最小値なので、交換しません。' : `最小値の位置 ${min} と、未整列範囲の先頭 ${i} を交換します。`)
      : description;
    show(message, { compare, swap, marks, sorted, active, keyIndex: marks.min, phase: exchanging ? 'swap' : 'compare' });
  }
  return frames;
}

export function insertionFrames(values) {
  const { indices, order, frames, show } = history(values.length);
  const shown = new Set(['pick', 'compare', 'shift', 'insert', 'commit', 'done']);
  let held = null;
  show('先頭の1本は整列済みです。「次へ」で i の値を tmp に取り出し、j を左へ動かして挿入先を探します。', {
    sorted: indices.slice(0, 1)
  });

  for (const { node, description, state: { i, j, 挿入位置: insert, 比較: compare, 移動: move } } of buildInsertionSteps(values)) {
    if (!shown.has(node)) continue;
    if (node === 'pick') {
      held = order[i];
      order[i] = null;
    } else if (node === 'shift') {
      [order[j], order[j + 1]] = [null, order[j]];
    } else if (node === 'insert') {
      order[insert] = held;
      held = null;
    }

    const shifting = node === 'shift';
    const finishedSort = node === 'done';
    const marks = finishedSort ? {} : { i, j, 'j+1': insert };
    const sorted = finishedSort ? indices : indices.slice(0, i + 1);
    let active = [];
    if (node === 'compare') active = [j];
    if (shifting) active = [j, j + 1];
    if (node === 'insert') active = [insert];
    // while版の左端を越えた添字 -1 は、配列上の位置を指す目印にはしない。
    const message = node === 'insert' && j === -1 ? `j = -1 なので、挿入先は j + 1 = 0 です。${description}` : description;
    show(message, { compare, move, held, marks, sorted, active, phase: shifting || node === 'insert' ? 'move' : 'compare' });
  }
  return frames;
}

export function quickFrames(values) {
  const { indices, order, frames, show } = history(values.length);
  const pending = [[0, values.length - 1]];
  let compare = 0, swap = 0;
  const settled = ranges => indices.filter(index => ranges.every(([start, end]) => index < start || index > end));
  show('「次へ」で調べる範囲と pivot を選びます。left と right を内側へ進め、交換する値を探します。');

  // 旧教材の配列デモと同じく、左右が交差したら走査を終え、異なる位置の交換だけを数える。
  while (pending.length) {
    const range = pending.pop();
    const [start, end] = range;
    const pivotId = order[Math.floor((start + end) / 2)];
    const pivot = values[pivotId];
    let left = start, right = end;
    const sorted = settled([...pending, range]);

    function showPartitionStep(message, active = [], phase = 'compare') {
      const pivotIndex = order.indexOf(pivotId);
      show(message, {
        compare, swap, marks: { left, right, pivot: pivotIndex },
        range, pivot, sorted, active, phase, keyIndex: pivotIndex
      });
    }

    showPartitionStep(`添字 ${start}〜${end} を調べます。中央の値 ${pivot} を pivot とし、この範囲の処理中は固定します。`,
      [order.indexOf(pivotId)]);

    while (left <= right) {
      while (left <= right) {
        const value = values[order[left]];
        compare += 1;
        const move = value < pivot;
        showPartitionStep(`left = ${left} の ${value} は pivot の ${pivot} ${move ? 'より小さいので、left を右へ進めます。' : '以上なので、left を止めます。'}`, [left]);
        if (!move) break;
        left += 1;
      }

      while (left <= right) {
        const value = values[order[right]];
        compare += 1;
        const move = value > pivot;
        showPartitionStep(`right = ${right} の ${value} は pivot の ${pivot} ${move ? 'より大きいので、right を左へ進めます。' : '以下なので、right を止めます。'}`, [right]);
        if (!move) break;
        right -= 1;
      }

      if (left >= right) break;
      const first = values[order[left]], second = values[order[right]];
      [order[left], order[right]] = [order[right], order[left]];
      swap += 1;
      showPartitionStep(`添字 ${left} の ${first} と添字 ${right} の ${second} を交換します。`, [left, right], 'swap');
      left += 1;
      right -= 1;
    }

    const leftRange = [start, left - 1], rightRange = [right + 1, end];
    const groups = [leftRange, rightRange].filter(([first, last]) => first <= last);
    for (const [first, last] of groups.slice().reverse()) {
      if (first < last) pending.push([first, last]);
    }
    const describe = ([first, last]) => {
      if (first > last) return 'なし';
      return first === last ? `添字 ${first}` : `添字 ${first}〜${last}`;
    };
    const reason = left === right ? '左右が同じ位置を指したので、交換せず分割します。' : '左右が交差したので分割します。';
    show(`${reason} 左側は${describe(leftRange)}、右側は${describe(rightRange)}です。`, {
      compare, swap, pivot, range, sorted: settled(pending), groups: { left: leftRange, right: rightRange }
    });
  }

  show('すべての範囲の処理が終わり、値が昇順に並びました。', { compare, swap, sorted: indices });
  return frames;
}
