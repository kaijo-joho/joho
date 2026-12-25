import '../../js/algorithm_demo.js?v=py43-bars1';
import '../../js/sort_flowchart_demo.js?v=py43-bars1';

const { buildBubbleSteps } = globalThis.SortFlowchartDemo;
const { clampArrayLength, shuffledRange, updateActionButtons, updateStats } = globalThis.AlgorithmDemo;
const firstArray = [4, 1, 3, 2];
let stylesheet;

// 比較と交換の判定は旧教材のトレースを使い、配列デモは「比較→判定」を1手ずつ見せる。
function buildFrames(values) {
  const order = values.map((_, index) => index);
  const frames = [{ order: order.slice(), i: null, j: null, compare: 0, swap: 0, sorted: 0,
    message: '「次へ」で右端の2本から比較します。i は未整列範囲の先頭、j と j + 1 は比較する2つの位置です。' }];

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
    const sorted = finishedSort ? values.length : i + Number(finishedPass);
    frames.push({ order: order.slice(), i, j, compare, swap, sorted,
      phase: exchanged ? 'swap' : 'compare', message });
  }
  return frames;
}

function loadStyle() {
  stylesheet ??= new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('course-bubble-sort.css?v=py43-index-markers1', import.meta.url).href;
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', reject, { once: true });
    document.head.append(link);
  });
  return stylesheet;
}

export async function createBubbleSortDemo() {
  await loadStyle();
  const root = document.createElement('section');
  root.className = 'bubble-demo';
  root.setAttribute('aria-label', 'バブルソートの配列デモ');
  root.innerHTML = `
    <form class="bubble-demo__setup" novalidate>
      <label>配列の長さ（2〜12） <input type="number" min="2" max="12" step="1"></label>
      <button type="submit">新しい配列</button>
    </form>
    <div class="bubble-demo__metrics" aria-label="実行状況">
      <span>ステップ <strong data-stat="step"></strong></span>
      <span>比較 <strong data-stat="compare"></strong> 回</span>
      <span>交換 <strong data-stat="swap"></strong> 回</span>
    </div>
    <div class="bubble-demo__viewport" role="group" tabindex="0" aria-label="配列の棒グラフ">
      <div class="bubble-demo__board">
        <ol class="bubble-demo__plot" role="list" aria-label="値とインデックス"></ol>
        <div class="bubble-demo__indices" aria-hidden="true">
          <span class="bubble-demo__marker" data-marker="i" hidden>i</span>
          <span class="bubble-demo__marker" data-marker="j" hidden>j</span>
          <span class="bubble-demo__marker" data-marker="j+1" hidden>j+1</span>
        </div>
      </div>
    </div>
    <ul class="bubble-demo__legend" aria-label="棒の状態">
      <li><span data-phase="compare" aria-hidden="true"></span>比較中</li>
      <li><span data-phase="swap" aria-hidden="true"></span>交換直後</li>
      <li><span data-sorted="true" aria-hidden="true">✓</span>整列済み</li>
    </ul>
    <div class="bubble-demo__actions">
      <button type="button" data-restart>最初から</button>
      <button type="button" data-back>戻る</button>
      <button type="button" class="primary" data-next>次へ</button>
    </div>
    <p class="bubble-demo__message" role="status"></p>`;

  const form = root.querySelector('form');
  const input = form.querySelector('input');
  const viewport = root.querySelector('.bubble-demo__viewport');
  const board = root.querySelector('.bubble-demo__board');
  const plot = root.querySelector('.bubble-demo__plot');
  const axis = root.querySelector('.bubble-demo__indices');
  const markers = [...axis.querySelectorAll('[data-marker]')];
  const back = root.querySelector('[data-back]');
  const next = root.querySelector('[data-next]');
  const message = root.querySelector('.bubble-demo__message');
  let values = [], bars = [], indices = [], frames = [], position = 0;

  function reset(array) {
    values = array;
    frames = buildFrames(values);
    position = 0;
    input.value = values.length;
    const max = Math.max(1, ...values);
    board.style.setProperty('--bar-count', values.length);

    bars = values.map(value => {
      const bar = document.createElement('li');
      bar.className = 'bubble-demo__bar';
      bar.dataset.value = value;
      bar.style.setProperty('--bar-height', `${value / max * 100}%`);
      const fill = document.createElement('span');
      fill.className = 'bubble-demo__fill';
      fill.setAttribute('aria-hidden', 'true');
      const number = document.createElement('span');
      number.className = 'bubble-demo__value';
      number.textContent = value;
      fill.append(number);
      bar.append(fill);
      return bar;
    });
    indices = values.map((_, index) => {
      const label = document.createElement('span');
      label.className = 'bubble-demo__index';
      label.textContent = index;
      return label;
    });
    axis.replaceChildren(...indices, ...markers);
    render();
  }

  function keepPairVisible(index) {
    if (index === null) {
      viewport.scrollLeft = 0;
      return;
    }
    const bounds = viewport.getBoundingClientRect();
    const left = indices[index].getBoundingClientRect().left;
    const right = indices[index + 1].getBoundingClientRect().right;
    if (left < bounds.left) viewport.scrollLeft += left - bounds.left;
    else if (right > bounds.right) viewport.scrollLeft += right - bounds.right;
  }

  function render(animate = false) {
    const frame = frames[position];
    const { i, j } = frame;
    const rightIndex = j === null ? null : j + 1;
    const ordered = frame.order.map(index => bars[index]);
    const reordered = ordered.some((bar, index) => bar !== plot.children[index]);
    if (reordered) {
      const motionAllowed = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const offsets = motionAllowed ? ordered.map(bar => bar.getBoundingClientRect().left) : null;
      for (const bar of ordered) {
        for (const animation of bar.getAnimations()) animation.cancel();
      }
      plot.replaceChildren(...ordered);
      offsets?.forEach((left, index) => {
        const bar = ordered[index];
        const distance = left - bar.getBoundingClientRect().left;
        if (Math.abs(distance) < 1) return;
        bar.animate([{ transform: `translateX(${distance}px)` }, { transform: 'translateX(0)' }],
          { duration: 270, easing: 'ease-out' });
      });
    }

    ordered.forEach((bar, index) => {
      const sorted = index < frame.sorted;
      const active = index === j || index === rightIndex;
      bar.dataset.phase = active ? frame.phase : '';
      bar.dataset.sorted = String(sorted);
      bar.setAttribute('aria-label', `インデックス ${index}、値 ${bar.dataset.value}`
        + (active ? (frame.phase === 'swap' ? '、交換直後' : '、比較した組') : '')
        + (sorted ? '、整列済み' : ''));
    });
    [i, j, rightIndex].forEach((index, markerIndex) => {
      const marker = markers[markerIndex];
      marker.hidden = index === null;
      if (index !== null) marker.style.gridColumnStart = index + 1;
    });
    keepPairVisible(j);
    updateStats(root, { step: position, compare: frame.compare, swap: frame.swap });
    updateActionButtons({ backButton: back, nextButton: next,
      historyLength: position, completed: position === frames.length - 1 });
    message.textContent = i === null ? frame.message
      : `i = ${i}、j = ${j}、j + 1 = ${rightIndex}。${frame.message}`;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const length = clampArrayLength(input, values.length);
    reset(shuffledRange(length));
  });
  root.querySelector('[data-restart]').addEventListener('click', () => reset(values));
  back.addEventListener('click', () => { position -= 1; render(true); });
  next.addEventListener('click', () => { position += 1; render(true); });
  reset(firstArray);
  return root;
}
