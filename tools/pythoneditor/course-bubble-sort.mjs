// 配列デモ共通。公開済みのバブルソート用URLと入口を引き継ぐ。
import '../../js/algorithm_demo.js?v=py43-bars1';
import { linearFrames, binaryFrames, bubbleFrames, selectionFrames, insertionFrames, quickFrames } from './course-algorithm-frames.mjs?v=course-array-demos2';

const { range, readInteger, shuffledRange, updateActionButtons, updateStats } = globalThis.AlgorithmDemo;

// 従来ページの入力上限や例を変更せず、講座の実験だけ16個まで扱う。
const maxLength = 16;
const sortExample = [6, 3, 2, 0, 7, 1, 4, 5];
const algorithms = {
  'linear-search': {
    name: '線形探索', values: [10, 23, 45, 67, 89, 12, 3, 56], sample: [10, 23, 45, 67, 89, 12, 3], target: 45, build: linearFrames,
    markerRows: [['i']]
  },
  'binary-search': {
    name: '二分探索', values: range(12), target: 6, build: binaryFrames,
    markerRows: [['mid'], ['left'], ['right']]
  },
  'bubble-sort': {
    name: 'バブルソート', values: sortExample, sample: [4, 1, 3, 2], build: bubbleFrames,
    markerRows: [['j', 'j+1'], ['i']], countLabel: '交換', countKey: 'swap'
  },
  'selection-sort': {
    name: '選択ソート', values: sortExample, sample: [3, 7, 9, 5, 1], build: selectionFrames,
    markerRows: [['j'], ['min'], ['i']], countLabel: '交換', countKey: 'swap'
  },
  'insertion-sort': {
    name: '挿入ソート', values: sortExample, sample: [5, 3, 0, 1, 4, 2], build: insertionFrames,
    markerRows: [['j', 'j+1'], ['i']], countLabel: '右へ移動', countKey: 'move', extraLabel: 'tmp', extraKey: 'held'
  },
  'quick-sort': {
    name: 'クイックソート', values: sortExample, sample: [3, 4, 0, 1, 2], build: quickFrames,
    markerRows: [['left'], ['right'], ['pivot']], countLabel: '交換', countKey: 'swap', extraLabel: 'pivot', extraKey: 'pivot'
  }
};

const phaseLabels = { compare: '比較対象', swap: '交換直後', move: '移動・挿入の位置' };

let stylesheet;
function loadStyle() {
  stylesheet ??= new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('course-bubble-sort.css?v=course-array-demos4', import.meta.url).href;
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', reject, { once: true });
    document.head.append(link);
  });
  return stylesheet;
}

function makeBar(value, max, empty = false) {
  const bar = document.createElement('li');
  bar.className = 'bubble-demo__bar';
  bar.style.setProperty('--bar-height', `${value / max * 100}%`);
  const fill = document.createElement('span');
  fill.className = 'bubble-demo__fill';
  fill.setAttribute('aria-hidden', 'true');

  if (empty) {
    bar.classList.add('bubble-demo__bar--empty');
  } else {
    bar.dataset.value = value;
    const number = document.createElement('span');
    number.className = 'bubble-demo__value';
    number.textContent = value;
    fill.append(number);
  }
  bar.append(fill);
  return bar;
}

export function createBubbleSortDemo() {
  return createCourseAlgorithmDemo('bubble-sort');
}

export async function createCourseAlgorithmDemo(type) {
  const config = algorithms[type];
  await loadStyle();
  const search = config.target !== undefined;
  const moving = config.countKey === 'move';
  const root = document.createElement('section');
  root.className = 'bubble-demo';
  root.dataset.algorithm = type;
  root.style.setProperty('--marker-rows', config.markerRows.length);
  root.setAttribute('aria-label', config.name + 'の配列デモ');
  root.innerHTML = `
    <form class="bubble-demo__setup" data-array-form novalidate>
      <label>配列の長さ（2〜${maxLength}） <input type="number" min="2" max="${maxLength}" step="1"></label>
      <button type="submit">新しい配列</button>
      <button type="button" data-initial>初期配列に戻す</button>
      ${config.sample ? `<button type="button" data-sample>別の見本（${config.sample.length}個）</button>` : ''}
    </form>
    ${search ? `<form class="bubble-demo__setup" data-target-form novalidate>
      <label>探索値 <input type="number" step="1"></label>
      <button type="submit">この値で開始</button>
    </form>` : ''}
    <div class="bubble-demo__metrics" aria-label="実行状況">
      <span>ステップ <strong data-stat="step"></strong></span>
      <span>比較 <strong data-stat="compare"></strong> 回</span>
      ${config.countKey ? `<span>${config.countLabel} <strong data-stat="${config.countKey}"></strong> 回</span>` : ''}
      ${search ? '<span>探索中の値 <strong data-stat="target"></strong></span>' : ''}
      ${config.extraKey ? `<span class="bubble-demo__extra"><code>${config.extraLabel}</code> <strong data-stat="${config.extraKey}"></strong></span>` : ''}
    </div>
    <div class="bubble-demo__viewport" role="group" tabindex="0" aria-label="配列の棒グラフ">
      <div class="bubble-demo__board">
        <ol class="bubble-demo__plot" role="list" aria-label="値とインデックス"></ol>
        <div class="bubble-demo__indices" aria-hidden="true"></div>
      </div>
    </div>
    <ul class="bubble-demo__legend" aria-label="棒の状態">
      <li><span data-phase="compare" aria-hidden="true"></span>比較中</li>
      ${config.countKey ? `<li><span data-phase="${moving ? 'move' : 'swap'}" aria-hidden="true"></span>${moving ? '移動・挿入' : '交換直後'}</li>` : ''}
      <li><span data-sorted="true" aria-hidden="true">✓</span>${search ? '見つかった値' : '整列済み'}</li>
    </ul>
    <div class="bubble-demo__actions">
      <button type="button" data-restart>最初から</button>
      <button type="button" data-back>戻る</button>
      <button type="button" class="primary" data-next>次へ</button>
    </div>
    <p class="bubble-demo__message" role="status"></p>`;

  const form = root.querySelector('[data-array-form]');
  const input = form.querySelector('input');
  const targetForm = root.querySelector('[data-target-form]');
  const targetInput = targetForm?.querySelector('input');
  const viewport = root.querySelector('.bubble-demo__viewport');
  const board = root.querySelector('.bubble-demo__board');
  const plot = root.querySelector('.bubble-demo__plot');
  const axis = root.querySelector('.bubble-demo__indices');
  const back = root.querySelector('[data-back]');
  const next = root.querySelector('[data-next]');
  const message = root.querySelector('.bubble-demo__message');
  const markers = config.markerRows.flatMap((labels, row) => labels.map(label => {
    const marker = document.createElement('span');
    marker.className = 'bubble-demo__marker';
    marker.dataset.marker = label;
    const text = document.createElement('span');
    text.textContent = label;
    marker.append(text);
    marker.style.gridRowStart = row + 2;
    marker.hidden = true;
    return marker;
  }));
  const groups = type === 'quick-sort' ? ['left', 'right'].map((side, index) => {
    const label = document.createElement('span');
    label.className = 'bubble-demo__partition';
    label.dataset.side = side;
    label.textContent = index === 0 ? '左側' : '右側';
    label.hidden = true;
    return label;
  }) : [];
  let values, target, frames, bars, indices, gaps;
  let position = 0;

  function reset(array, searchValue = target) {
    values = array;
    target = searchValue;
    frames = config.build(values, target);
    position = 0;
    input.value = values.length;
    if (targetInput) {
      targetInput.value = target;
      targetInput.removeAttribute('aria-invalid');
    }

    const max = Math.max(1, ...values);
    board.style.setProperty('--bar-count', values.length);
    bars = values.map(value => makeBar(value, max));
    gaps = moving ? values.map(value => makeBar(value, max, true)) : [];
    indices = values.map((_, index) => {
      const label = document.createElement('span');
      label.className = 'bubble-demo__index';
      label.textContent = index;
      return label;
    });
    axis.replaceChildren(...indices, ...markers, ...groups);
    render();
  }

  function keepPositionsVisible(positions) {
    if (position === 0) {
      viewport.scrollLeft = 0;
      return;
    }
    if (viewport.scrollWidth <= viewport.clientWidth) return;
    const columns = positions.filter(index => Number.isInteger(index) && indices[index]);
    if (!columns.length) return;
    // 文字拡大時には、対象の列より幅のある変数名も含めて表示する。
    function extent(targets) {
      const boxes = targets.map(index => indices[index].getBoundingClientRect());
      for (const marker of markers) {
        if (!marker.hidden && targets.includes(frames[position].marks[marker.dataset.marker])) {
          boxes.push(marker.firstElementChild.getBoundingClientRect());
        }
      }
      return { left: Math.min(...boxes.map(box => box.left)), right: Math.max(...boxes.map(box => box.right)) };
    }
    const bounds = viewport.getBoundingClientRect();
    let { left, right } = extent(columns);
    // 離れた2本を同時に表示できないときは、先に調べる位置に合わせる。
    if (right - left > viewport.clientWidth) {
      ({ left, right } = extent([columns[0]]));
    }
    if (left < bounds.left) viewport.scrollLeft += left - bounds.left;
    else if (right > bounds.right) viewport.scrollLeft += right - bounds.right;
  }

  function placeBars(ordered, animate) {
    // 次の手順では、直前の動きを終えて添字と棒をそろえる。
    const current = [...plot.children];
    for (const bar of current) {
      for (const animation of bar.getAnimations()) animation.cancel();
    }
    if (ordered.length === current.length && ordered.every((bar, index) => bar === current[index])) return;

    const offsets = new Map();
    const motionAllowed = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const bar of ordered) {
      if (motionAllowed && bar.dataset.value !== undefined && bar.parentElement === plot) {
        offsets.set(bar, bar.getBoundingClientRect().left);
      }
    }
    plot.replaceChildren(...ordered);
    for (const [bar, left] of offsets) {
      const distance = left - bar.getBoundingClientRect().left;
      if (Math.abs(distance) < 1) continue;
      bar.animate([{ transform: `translateX(${distance}px)` }, { transform: 'translateX(0)' }],
        { duration: 270, easing: 'ease-out' });
    }
  }

  function render(animate = false) {
    const frame = frames[position];
    const { active = [], marks = {}, range, found } = frame;
    // 空き位置が左へ移っても、tmp に退避した棒と同じ高さの点線を使う。
    const ordered = frame.order.map(id => id === null ? gaps[frame.held] : bars[id]);
    placeBars(ordered, animate);

    ordered.forEach((bar, index) => {
      const sorted = frame.sorted?.includes(index) || found === index;
      const empty = frame.order[index] === null;
      const names = Object.keys(marks).filter(name => marks[name] === index);
      const outside = range && (index < range[0] || index > range[1]);
      const phase = active.includes(index) ? (frame.phase ?? 'compare') : '';
      bar.dataset.phase = phase;
      bar.dataset.sorted = String(!empty && Boolean(sorted));
      bar.dataset.found = String(found === index);
      bar.dataset.outside = String(Boolean(outside));
      bar.dataset.key = String(frame.keyIndex === index);
      bar.setAttribute('aria-label', `インデックス ${index}`
        + (empty ? '、空き' : `、値 ${bar.dataset.value}`)
        + (names.length ? '、' + names.join('、') : '')
        + (phase ? '、' + phaseLabels[phase] : '')
        + (found === index ? '、見つかった値' : !empty && sorted ? '、整列済み' : '')
        + (outside && !sorted ? '、対象範囲の外' : ''));
    });
    for (const marker of markers) {
      const index = marks[marker.dataset.marker];
      marker.hidden = !Number.isInteger(index) || !indices[index];
      if (!marker.hidden) {
        marker.style.gridColumnStart = index + 1;
        marker.dataset.edge = index === 0 ? 'start' : index === indices.length - 1 ? 'end' : '';
      }
    }
    for (const group of groups) {
      const [start, end] = frame.groups?.[group.dataset.side] ?? [0, -1];
      group.hidden = start > end;
      if (!group.hidden) group.style.gridColumn = `${start + 1} / ${end + 2}`;
    }
    const highlighted = found >= 0 ? [found] : active;
    keepPositionsVisible(highlighted.length ? highlighted : Object.values(marks));
    updateStats(root, {
      step: position, compare: frame.compare ?? 0, swap: frame.swap ?? 0, move: frame.move ?? 0,
      target, held: values[frame.held] ?? '—', pivot: frame.pivot ?? '—'
    });

    const completed = position === frames.length - 1;
    root.dataset.result = !completed ? '' : search ? (found < 0 ? 'missing' : 'found') : 'sorted';
    updateActionButtons({ backButton: back, nextButton: next, historyLength: position, completed });
    message.textContent = frame.message;
  }

  function readTarget() {
    const number = readInteger(targetInput);
    if (Number.isSafeInteger(number)) return number;
    targetInput.setAttribute('aria-invalid', 'true');
    targetInput.focus();
    message.textContent = '探索値には整数を入力してください。';
    return null;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const searchValue = search ? readTarget() : null;
    if (search && searchValue === null) return;
    const length = Math.max(2, Math.min(maxLength, readInteger(input) ?? values.length));
    input.removeAttribute('aria-invalid');
    reset(type === 'binary-search' ? range(length) : shuffledRange(length), searchValue);
  });
  targetForm?.addEventListener('submit', event => {
    event.preventDefault();
    const number = readTarget();
    if (number !== null) reset(values, number);
  });
  form.querySelector('[data-initial]').addEventListener('click', () => reset(config.values, config.target));
  form.querySelector('[data-sample]')?.addEventListener('click', () => reset(config.sample, config.target));
  root.querySelector('[data-restart]').addEventListener('click', () => reset(values));
  back.addEventListener('click', () => { position -= 1; render(true); });
  next.addEventListener('click', () => { position += 1; render(true); });
  reset(config.values, config.target);
  return root;
}
