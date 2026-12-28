import { createFlow, frameProcedure } from './py47-flow.mjs?v=py47-stage1-1228';
import { highlightProcedure } from './course-procedure.mjs?v=py47-stage1-1228';
import { trace, searchNames, sortNames } from './py47-traces.mjs?v=py47-1';
import { examples } from './py47-content.mjs?v=py47-checks-1228';

const samples = {
  jump: [2, 4, 7, 9, 11, 14, 18, 21, 25, 28, 31, 35],
  hash: [10, 16, 7, 25, 12, 23, 9, 32],
  shell: [8, 7, 6, 5, 4, 3, 2, 1],
  merge: [8, 3, 6, 1],
  count: [3, 1, 3, 0, 1, 3]
};
// 最初は例文と同じ配列。従来の8要素の配列も選べる。
const initialSort = {
  merge: [8, 3, 6, 1, 7, 4, 2, 5],
  count: [3, 1, 3, 0, 1, 3, 0, 1]
};
const maxSize = 16;
const distributions = {
  random: 'ランダム', ordered: '整列済み', reversed: '逆順',
  almost: 'ほぼ整列済み', repeated: '同じ値が多い'
};
function generate(size, type) {
  const a = Array.from({ length: size }, (_, i) => type === 'repeated' ? i % 3 : i + 1);
  if (type === 'reversed') return a.reverse();
  if (type === 'almost') {
    const mid = Math.floor(size / 2);
    [a[mid - 1], a[mid]] = [a[mid], a[mid - 1]];
  }
  if (type === 'random' || type === 'repeated') {
    for (let i = size - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }
  return a;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = 'p47-' + cls;
  if (text != null) node.textContent = text;
  return node;
}
function button(text, handler, cls) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = handler;
  return b;
}
function choice(parent, name, label, values, value, onchange) {
  const field = el('label', 'choice', label);
  const select = el('select');
  select.name = name;
  for (const [key, text] of Object.entries(values)) select.add(new Option(text, key));
  select.value = value;
  select.onchange = onchange;
  field.append(select);
  parent.append(field);
  return select;
}
const rangeOptions = (min, max) => Object.fromEntries(Array.from({ length: max - min + 1 }, (_, i) => [min + i, min + i]));

function plot(values, max, frame = {}, label = '配列', total = values.length) {
  const row = el('div', 'track');
  row.setAttribute('role', 'img');
  const { active = [], marks = {}, range, hole, pair, mid, group, gap } = frame;
  const desc = Array.from({ length: total }, (_, i) => i === hole ? '挿入候補' : values[i] ?? '空');
  const focus = active.filter(i => Number.isInteger(i) && i >= 0 && i < total);
  row.setAttribute('aria-label', label + ' ' + desc.join('、') + (focus.length ? '。注目する添字 ' + focus.join('、') : ''));
  row.style.setProperty('--n', total);
  const markerNames = Object.entries(marks).filter(([, i]) => Number.isInteger(i) && i >= 0 && i < total);
  if (pair) {
    const line = el('div', 'pair');
    line.style.left = ((pair[0] + .5) / total * 100) + '%';
    line.style.width = ((pair[1] - pair[0]) / total * 100) + '%';
    row.append(line);
  }
  for (let i = 0; i < total; i++) {
    const slot = el('div', 'slot');
    const x = i === hole ? frame.tmp : values[i];
    if (active.includes(i)) slot.classList.add('is-active');
    if (i === hole) slot.classList.add('is-hole');
    if (i === frame.found) slot.classList.add('is-found');
    if (range && (i < range[0] || i > range[1])) slot.classList.add('is-out');
    else if (mid != null) slot.classList.add(i < mid ? 'is-left' : 'is-right');
    else if (group != null && i % gap === group) slot.classList.add('is-member');
    const stack = el('div', 'stack');
    if (x != null) {
      const fill = el('div', 'fill');
      fill.style.height = (x === 0 ? 2 : Math.max(5, 68 * x / Math.max(1, max))) + '%';
      stack.append(el('span', 'value', i === hole ? '' : x), fill);
    }
    const tag = markerNames.filter(([, index]) => index === i).map(([key]) => ({
      start: '始', end: '末', mid: 'M', left: 'L', right: 'R', pivot: 'P', min: '小', 'j+1': '+1'
    })[key] ?? key).join('');
    slot.append(stack, el('span', 'index', i));
    if (markerNames.length) slot.append(el('span', 'marker', tag));
    row.append(slot);
  }
  return row;
}

function stats(name, frame) {
  const text = (label, v) => el('span', 'metric', label + ' ' + (v ?? 0));
  const metrics = el('div', 'metrics');
  if (name in searchNames) {
    if (name === 'hash') metrics.append(text('登録', frame.table.reduce((n, list) => n + list.length, 0)));
    metrics.append(text('探索', frame.compare));
    if (frame.found != null) metrics.append(el('strong', 'answer', frame.found === -1 ? '未発見' : '添字 ' + frame.found));
  } else {
    metrics.append(text('比較', frame.compare), text('交換', frame.swap), text('移動', frame.move), text('書込', frame.write));
  }
  return metrics;
}

function diagram(name, s, input, compact) {
  const body = el('div', 'diagram');
  const max = Math.max(...input);
  const title = (text) => el('strong', 'caption', text);
  if (name === 'count' && !compact) body.append(title('入力'));
  if (name === 'merge' && !compact) body.append(title(s.mid != null ? '左右の組　境目の添字 ' + s.mid : '元の配列'));
  if (name === 'count' && compact && s.output.length) {
    body.append(plot(s.output, max, {}, '整列結果', input.length));
  } else {
    body.append(plot(name === 'count' ? input : s.values, max, s));
  }
  if (name === 'hash' && !compact) {
    const boxes = el('div', 'boxes');
    s.table.forEach((bucket, i) => {
      const box = el('div', 'bucket');
      if (i === s.box) box.classList.add('is-active');
      box.append(el('b', '', '箱 ' + i), el('span', '', bucket.map(index => input[index]).join(' → ') || '空'));
      boxes.append(box);
    });
    body.append(boxes);
  }
  if (name === 'count' && !compact) {
    body.classList.add('is-count');
    body.append(title('出現回数　下の数字は値'), plot(s.counts, s.maxCount, { active: [s.box] }, '出現回数'),
      title('整列結果'), plot(s.output, max, { active: [s.output.length - 1] }, '整列結果', input.length));
  }
  if (name === 'merge' && !compact) {
    const size = s.range ? s.range[1] - s.range[0] + 1 : input.length;
    body.append(title('作業用リスト'), plot(s.buf ?? [], max, {}, '作業用リスト', size));
  }
  const labels = [];
  if (s.gap != null) labels.push('gap = ' + s.gap);
  if (s.tmp != null) labels.push('tmp = ' + s.tmp);
  if (s.pivot != null) labels.push('pivot = ' + s.pivot);
  if (s.depth != null) labels.push('再帰の深さ ' + s.depth);
  for (const [key, value] of Object.entries(s.marks ?? {})) {
    if (value != null) labels.push(key + ' = ' + value);
  }
  if (!compact && name !== 'count') body.append(el('div', 'vars', labels.join('　')));
  if (compact && s.tmp != null) body.append(el('div', 'vars', 'tmp = ' + s.tmp));
  return body;
}

function player(root, draw) {
  let index = 0, end = 0, timer;
  const controls = el('div', 'controls');
  const progress = el('input');
  progress.type = 'range';
  progress.min = 0;
  progress.setAttribute('aria-label', '処理の位置');
  const position = el('span', 'position');
  const restart = button('最初から', () => move(0));
  const back = button('戻る', () => move(index - 1));
  const next = button('次へ', () => move(index + 1), 'next');
  const finish = button('最後へ', () => move(end));
  const play = button('自動再生', () => {
    if (timer) return pause();
    if (index === end) paint(0);
    play.textContent = '一時停止';
    timer = setInterval(() => {
      if (!root.isConnected || document.hidden) return pause();
      paint(index + 1);
      if (index >= end) pause();
    }, 720);
  });
  function pause() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = '自動再生';
  }
  function paint(n) {
    index = Math.max(0, Math.min(n, end));
    progress.value = index;
    position.textContent = (index + 1) + ' / ' + (end + 1) + ' コマ';
    progress.setAttribute('aria-valuetext', position.textContent);
    restart.disabled = back.disabled = index === 0;
    finish.disabled = next.disabled = index === end;
    draw(index);
  }
  function move(n) { pause(); paint(n); }
  progress.oninput = () => move(Number(progress.value));
  const line = el('div', 'line');
  line.append(progress, position);
  controls.append(line, restart, back, play, next, finish);
  root.append(controls);
  return { move, pause, redraw: () => paint(index), reset(length) { end = length - 1; progress.max = end; move(0); } };
}

function settings(form, name, update) {
  const searching = name in searchNames;
  const select = (key, title, min, max, value) => choice(form, key, title, rangeOptions(min, max), value, update);
  const inputs = {};
  if (searching) {
    inputs.target = select('target', '探索値', 0, name === 'hash' ? 37 : 36, name === 'hash' ? 32 : 21);
    if (name === 'jump') inputs.step = select('step', '間隔', 1, 12, 3);
    if (name === 'hash') inputs.boxes = select('boxes', '箱の個数', 1, 9, 5);
  } else {
    const presets = initialSort[name] ? { sample: '見本（' + samples[name].length + '個）', initial: '8個の配列' } : { sample: '見本' };
    const fixed = () => ({ initial: initialSort[name], sample: samples[name] })[inputs.type.value];
    inputs.type = choice(form, 'type', '配列', { ...presets, ...distributions }, 'sample', update);
    inputs.size = select('size', '要素数', 2, maxSize, fixed().length);
    inputs.size.onchange = () => {
      if (fixed()) inputs.type.value = 'random';
      update();
    };
    inputs.type.onchange = () => {
      if (fixed()) inputs.size.value = fixed().length;
      update();
    };
  }
  return () => Object.fromEntries(Object.entries(inputs).map(([key, node]) => [key, key === 'type' ? node.value : Number(node.value)]));
}

function demonstration(name, root) {
  const form = el('div', 'form');
  const content = el('div', 'layout');
  const screen = el('div', 'screen');
  const visual = el('div', 'visual');
  const note = el('div', 'message');
  note.setAttribute('role', 'status');
  const label = document.createElement('strong');
  label.className = 'flow-procedure-label';
  label.hidden = true;
  label.setAttribute('role', 'status');
  let flow, procedure;
  content.append(screen);
  root.append(form, content);
  let input, frames;
  const control = player(screen, n => {
    const s = frames[n];
    visual.replaceChildren(stats(name, s), diagram(name, s, input, false));
    note.textContent = s.message;
    if (procedure) {
      highlightProcedure(procedure, label, frameProcedure(name, frames, n));
      flow.show(s, frames[n + 1]);
    }
  });
  screen.querySelector('.p47-controls').prepend(label);
  screen.append(visual, note);
  const read = settings(form, name, refresh);
  if (name === 'hash') form.append(button('登録後へ', () => control.move(frames.findIndex(s => s.node === 'lookup'))));
  if (!(name in searchNames)) form.append(button('シャッフル', () => {
    form.querySelector('[name=type]').value = 'random';
    refresh();
  }));
  function refresh() {
    const choices = read();
    input = !choices.type || choices.type === 'sample' ? samples[name]
      : choices.type === 'initial' ? initialSort[name] : generate(choices.size, choices.type);
    frames = trace(name, input, choices);
    control.reset(frames.length);
  }
  refresh();
  return {
    pause: control.pause,
    show(details) {
      procedure = details;
      root.dataset.lab = details ? 'flow' : 'demo';
      root.setAttribute('aria-label', examples[name].title + (details ? 'のフローチャートと配列デモ' : 'の配列デモ'));
      if (details) {
        flow ??= createFlow(name);
        content.append(flow.pane);
        control.redraw();
      } else {
        flow?.pane.remove();
        label.hidden = true;
      }
    }
  };
}

const countGuide = '比較は整列のために値の大小を比べた回数、交換は異なる位置を入れ替えた回数、移動は挿入のために値をずらした回数です。書込は、交換の2か所、移動・挿入、結合用リストへの追加と書き戻し、個数の更新と結果への追加を数えます。初期化、最大値の確認、一時変数への代入は除きます。';
const searchGuide = '探索は調べた要素の数です。同じ要素について一致と大小を続けて判定しても1回です。';
const registration = ' ハッシュ表への登録は探索と分けて数えます。';

function totals(names, series, search) {
  const table = el('table', 'totals');
  table.createCaption().textContent = '最後まで進めたときの記録';
  const head = table.createTHead().insertRow();
  const labels = search ? ['手法', '登録', '探索', '添字'] : ['手法', '比較', '交換', '移動', '書込'];
  for (const title of labels) {
    const th = el('th', '', title);
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  for (const [key, frames] of series) {
    const last = frames.at(-1);
    const row = body.insertRow(), title = el('th', '', names[key]);
    title.scope = 'row';
    row.append(title);
    const values = search ? [key === 'hash' ? last.values.length : '―', last.compare, last.found < 0 ? '未発見' : last.found]
      : [last.compare, last.swap, last.move, last.write];
    for (const value of values) row.insertCell().textContent = value ?? 0;
  }
  return table;
}

function experiment(root) {
  const mode = el('div', 'mode');
  const sortTab = button('ソート', () => select(false));
  const searchTab = button('サーチ', () => select(true));
  mode.append(sortTab, searchTab);
  root.append(mode);
  const panels = new Map();
  let active;
  function select(search) {
    const panel = panels.get(search) ?? comparison(search);
    if (panel === active) return;
    panels.set(search, panel);
    active?.pause();
    active?.root.remove();
    active = panel;
    searchTab.setAttribute('aria-pressed', String(search));
    sortTab.setAttribute('aria-pressed', String(!search));
    root.append(active.root);
  }
  select(false);
  return { pause: () => active.pause(), show() {} };
}

function comparison(search) {
  const root = el('div', 'experiment');
  const form = el('div', 'form');
  const list = el('div', 'methods');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', '比べる手法');
  const guide = el('p', 'hint');
  const task = el('p', 'task');
  const origin = el('div', 'origin');
  const charts = el('div', 'charts');
  const results = el('div', 'results');
  root.append(task, form, list, origin);
  const names = search ? searchNames : sortNames;
  let input, series, options;
  const control = player(root, index => {
    charts.replaceChildren();
    for (const [name, frames] of series) {
      const s = frames[Math.min(index, frames.length - 1)];
      const row = el('div', 'race');
      row.dataset.method = name;
      const top = el('div', 'row');
      top.append(el('strong', '', names[name]), stats(name, s));
      if (index >= frames.length - 1) top.append(el('strong', 'finished', '完了'));
      row.append(top, diagram(name, s, input, true));
      charts.append(row);
    }
    results.hidden = series.some(([, frames]) => index < frames.length - 1);
  });
  root.append(charts, results, el('p', 'hint', '各手法の説明を1コマずつ進めます。コマ数は処理時間とは異なります。「最後へ」で集計表を表示します。'), guide);
  function refresh() {
    const checks = [...list.querySelectorAll('input')];
    const chosen = checks.filter(check => check.checked);
    for (const check of checks) check.disabled = check.checked && chosen.length === 1;
    series = chosen.map(box => [box.value, trace(box.value, input, options)]);
    results.replaceChildren(totals(names, series, search));
    origin.textContent = '入力　[' + input.join(', ') + ']' + (search ? '　探索値 ' + options.target : '');
    control.reset(Math.max(...series.map(([, frames]) => frames.length)));
  }
  for (const [key, title] of Object.entries(names)) {
    const label = el('label'), box = el('input');
    box.type = 'checkbox';
    box.value = key;
    box.checked = search || ['insertion', 'shell'].includes(key);
    box.onchange = refresh;
    label.append(box, title);
    list.append(label);
  }
  if (search) {
    const target = choice(form, 'target', '探索値', rangeOptions(0, 36), 21, update);
    const step = choice(form, 'step', '間隔', rangeOptions(1, 12), 3, update);
    const boxes = choice(form, 'boxes', '箱の個数', rangeOptions(1, 9), 5, update);
    function update() {
      options = { target: Number(target.value), step: Number(step.value), boxes: Number(boxes.value) };
      input = samples.jump;
      refresh();
    }
    update();
  } else {
    const type = choice(form, 'type', '配列', distributions, 'reversed', update);
    const size = choice(form, 'size', '要素数', rangeOptions(2, maxSize), 8, update);
    form.append(button('シャッフル', () => { type.value = 'random'; update(); }));
    function update() {
      options = {};
      input = generate(Number(size.value), type.value);
      refresh();
    }
    update();
  }
  task.textContent = search
    ? '21 を探した後、先頭の 2 と、配列にない 36 を探します。調べる回数が最も少ない手法は毎回同じですか。'
    : '「挿入」と「シェル」を選んで「最後へ」を押し、比較と移動の回数を見比べましょう。「逆順」から「整列済み」に変えると、比較が少ないのはどちらですか。';
  guide.textContent = search ? searchGuide + registration + ' L・M・R は探索範囲の左端・中央・右端です。'
    : countGuide + ' クイックソートは 4-6 のデモと同じく、左右が交差したら走査を止めます。';
  return { root, pause: control.pause };
}

export function createLab(name) {
  const root = el('div', 'lab');
  root.setAttribute('role', 'region');
  if (!name) {
    root.dataset.lab = 'experiment';
    root.setAttribute('aria-label', '処理回数の比較実験');
    return { root, ...experiment(root) };
  }
  const controls = demonstration(name, root);
  root.append(el('p', 'hint', name in searchNames ? searchGuide + (name === 'hash' ? registration : '') : countGuide));
  return { root, ...controls };
}
