import { caseView } from './py47-case-view.mjs?v=py47-access-1229';
import { overview } from './py47-overview.mjs?v=py47-access-1229';
import { el, button, choice } from './py47-elements.mjs?v=py47-lab3-1228';
import { condition, distributions, generate, numbers, resultFor, searchInput, setup, shuffle } from './py47-experiments.mjs?v=py47-access-1229';
import { totals, summary, historyView } from './py47-report.mjs?v=py47-access-1229';
import { allowCheckPreview, bindCheckKeys } from './course-practice-checks.mjs?v=ranges-1228';
import { createFlow, frameProcedure } from './py47-flow.mjs?v=py47-access-1229';
import { highlightProcedure } from './course-procedure.mjs?v=py47-stage1-1228';
import { trace, searchNames, sortNames } from './py47-traces.mjs?v=py47-1';
import { examples } from './py47-content.mjs?v=py47-study-1229';

const samples = {
  jump: searchInput,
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
// シャッフル後も「ランダム」を選んで 1〜要素数 の新しい配列を作れるようにする。
function addShuffle(form, inputs, update) {
  const status = new Option('シャッフル済み', 'shuffled');
  status.disabled = true;
  inputs.type.add(status);
  form.append(button('シャッフル', () => {
    inputs.type.value = status.value;
    update();
  }));
  form.after(el('p', 'hint', '「シャッフル」は今の値の順序だけを変えます。「ランダム」は 1 から要素数までの値で作り直します。'));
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
  if (name === 'merge' && !compact) {
    const label = s.node === 'done' ? '整列後の配列' : '配列 arr';
    body.append(title(s.mid == null ? label : label + '　左右の組の境目の添字 ' + s.mid));
  }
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
    paint(index === end ? 0 : index, true);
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
  function paint(n, operated = false) {
    index = Math.max(0, Math.min(n, end));
    progress.value = index;
    position.textContent = (index + 1) + ' / ' + (end + 1) + ' コマ';
    progress.setAttribute('aria-valuetext', position.textContent);
    restart.disabled = back.disabled = index === 0;
    finish.disabled = next.disabled = index === end;
    draw(index, operated);
  }
  function move(n) { pause(); paint(n, true); }
  progress.oninput = () => move(Number(progress.value));
  const line = el('div', 'line');
  line.append(progress, position);
  controls.append(line, restart, back, play, next, finish);
  root.append(controls);
  return { controls, move, pause, redraw: () => paint(index),
    reset(length, at = 0) { pause(); end = length - 1; progress.max = end; paint(at); } };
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
      if (fixed() || inputs.type.value === 'shuffled') inputs.type.value = 'random';
      update();
    };
    addShuffle(form, inputs, update);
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
  const control = player(screen, (n, operated) => {
    const s = frames[n];
    visual.replaceChildren(stats(name, s), diagram(name, s, input, false));
    note.textContent = s.message;
    if (procedure) {
      highlightProcedure(procedure, label, frameProcedure(name, frames, n));
      flow.show(s, frames[n + 1], operated);
    }
    root.dispatchEvent(new CustomEvent('py47-frame', { bubbles: true }));
  });
  screen.querySelector('.p47-controls').prepend(label);
  screen.append(visual, note);
  const read = settings(form, name, refresh);
  if (name === 'hash') form.append(button('登録後へ', () => control.move(frames.findIndex(s => s.node === 'lookup'))));
  function refresh() {
    const choices = read();
    input = !choices.type || choices.type === 'sample' ? samples[name]
      : choices.type === 'initial' ? initialSort[name]
      : choices.type === 'shuffled' ? shuffle(input) : generate(choices.size, choices.type);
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
        flow ??= createFlow(name, control.controls);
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

// 自由実験と課題で同じコマ列・集計・再生操作を使う。復元の描画は新しい実行に数えない。
function race(root, completed) {
  const origin = el('div', 'origin'), charts = el('div', 'charts'), results = el('div', 'results');
  const status = el('div', 'run-status');
  status.setAttribute('role', 'status');
  root.append(origin);
  let series, run, frame, restoring;
  const control = player(root, index => {
    const { input, mode } = run.config;
    const names = mode === 'search' ? searchNames : sortNames;
    const wasDone = frame != null && !results.hidden;
    frame = index;
    charts.replaceChildren();
    for (const [name, frames] of series) {
      const s = frames[Math.min(index, frames.length - 1)];
      const row = el('div', 'race');
      row.dataset.method = name;
      const top = el('div', 'row');
      top.append(el('strong', '', names[name]), stats(name, s));
      if (index >= frames.length - 1) top.append(el('strong', 'finished', '完了'));
      const detail = series.length === 1 && (name === 'hash' || name === 'jump');
      row.append(top, diagram(name, s, input, !detail));
      if (detail) row.append(el('p', 'hint', s.message));
      charts.append(row);
    }
    results.hidden = series.some(([, frames]) => index < frames.length - 1);
    if (results.hidden) status.replaceChildren();
    else if (!restoring && !wasDone) completed(run, index);
    root.dispatchEvent(new CustomEvent('py47-frame', { bubbles: true }));
  });
  root.append(charts, status, results);
  function load(config, position = 0) {
    const { input, mode, methods, target } = config;
    series = methods.map(name => [name, trace(name, input, config)]);
    run = resultFor(config, series);
    origin.textContent = '入力　[' + input.join(', ') + ']' + (mode === 'search' ? '　探索値 ' + target : '');
    results.replaceChildren(totals([{ run }], true));
    restoring = true;
    control.reset(Math.max(...series.map(([, frames]) => frames.length)), position);
    restoring = false;
  }
  return { load, status, pause: control.pause, position: () => frame, finished: () => !results.hidden };
}

function help(mode) {
  const guide = el('details', 'guide');
  guide.append(el('summary', '', '回数の数え方'), el('p', '', mode === 'search'
    ? searchGuide + registration + ' L・M・R は探索範囲の左端・中央・右端です。'
    : countGuide + ' クイックソートは4-6のデモと同じく、左右が交差したら走査を止めます。'));
  return guide;
}

function storageNotice(book, host) {
  const notice = el('div', 'storage-error');
  notice.setAttribute('role', 'status');
  function update() {
    const message = book.warning();
    notice.hidden = !message;
    if (message) {
      const pending = book.unsaved();
      notice.replaceChildren((pending ? '未保存　' : '') + message);
      if (book.conflict()) {
        for (const item of book.conflict()) {
          notice.append(el('p', '', item.title + '　この画面「' + item.local + '」／別のタブ「' + item.other + '」'));
        }
        notice.append(button('この画面の回答を使う', () => book.resolve(true)),
          button('別のタブの回答を使う', () => book.resolve(false)));
      } else if (book.retryable()) {
        notice.append(button('保存を再試行', () => book.retry()));
      }
      // 長いグラフの上端に警告を置くと、解答を確認する位置から見えなくなる。
      const anchor = host.querySelector('.p47-reflection-question, .p47-run-status');
      if (anchor) anchor.after(notice);
      else host.prepend(notice);
    }
    if (host.isConnected) host.dispatchEvent(new CustomEvent('py47-progress', { bubbles: true }));
  }
  book.subscribe(() => { if (host.isConnected) update(); });
  update();
  return update;
}

function experiment(root, book) {
  const mode = el('div', 'mode');
  const sortTab = button('ソート', () => select('sort'));
  const searchTab = button('サーチ', () => select('search'));
  mode.append(sortTab, searchTab);
  root.append(mode);
  const panels = new Map();
  let active;
  function select(key, config, initial = false) {
    const panel = panels.get(key) ?? comparison(key, book);
    panels.set(key, panel);
    active?.pause();
    active?.root.remove();
    active = panel;
    searchTab.setAttribute('aria-pressed', String(key === 'search'));
    sortTab.setAttribute('aria-pressed', String(key === 'sort'));
    root.append(active.root);
    active.show(config, initial);
  }
  select(book.lastMode(), undefined, true);
  return { pause: () => active.pause(), show(_, config) {
    if (config) select(config.mode, config);
    else active.show();
  } };
}

function comparison(mode, book) {
  const search = mode === 'search', root = el('div', 'experiment');
  const form = el('div', 'form'), list = el('div', 'methods');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', '比べる手法');
  root.append(form, list, el('p', 'hint', '同じ入力で各手法を1コマずつ進めます。コマ数は処理時間ではありません。「最後へ」で集計し、自動記録します。'));
  const notify = storageNotice(book, root);
  const player = race(root, run => {
    book.experiment(run.config, run);
    notify();
    player.status.textContent = book.unsaved() ? '実験が完了しました。' : '実験の記録をブラウザに保存しました。';
    history.refresh();
  });
  book.subscribe(() => {
    if (!root.isConnected) return;
    if (!book.unsaved() && player.finished()) player.status.textContent = '実験の記録をブラウザに保存しました。';
    history.refresh();
  });
  const history = historyView(mode, book, restore, notify);
  root.append(help(mode), history.details);
  const checks = [];
  for (const [key, title] of Object.entries(search ? searchNames : sortNames)) {
    const label = el('label'), box = el('input');
    box.type = 'checkbox';
    box.value = key;
    box.onchange = () => update(false);
    label.append(box, title);
    list.append(label);
    checks.push(box);
  }
  const selects = {};
  const select = (key, title, choices) => {
    selects[key] = choice(form, key, title, choices, '', () => update(!search));
  };
  if (search) {
    select('target', '探索値', rangeOptions(0, 36));
    select('step', '間隔', rangeOptions(1, 12));
    select('boxes', '箱の個数', rangeOptions(1, 9));
  } else {
    select('type', '配列', distributions);
    select('size', '要素数', rangeOptions(2, maxSize));
    selects.size.onchange = () => {
      if (selects.type.value === 'shuffled') selects.type.value = 'random';
      update(true);
    };
    addShuffle(form, selects, () => update(true));
  }
  let config;
  function update(regenerate, initial = false) {
    const methods = checks.filter(box => box.checked).map(box => box.value);
    for (const box of checks) box.disabled = box.checked && methods.length === 1;
    if (search) {
      config = { mode, methods, input: searchInput, target: Number(selects.target.value),
        step: Number(selects.step.value), boxes: Number(selects.boxes.value) };
    } else {
      const shuffled = selects.type.value === 'shuffled';
      // 保存する配列と既存の種別は旧版でも読める形を保ち、表示用の情報だけを補う。
      const type = shuffled ? 'random' : selects.type.value;
      const input = !regenerate ? config.input : shuffled ? shuffle(config.input) : generate(Number(selects.size.value), type);
      config = { mode, methods, type, input };
      if (shuffled) config.shuffled = true;
    }
    player.load(config);
    if (initial) return;
    book.experiment(config);
    notify();
  }
  function restore(saved, initial = false) {
    config = saved;
    for (const [key, select] of Object.entries(selects)) select.value = key === 'size' ? saved.input.length : saved[key];
    if (!search && saved.shuffled === true) selects.type.value = 'shuffled';
    for (const box of checks) box.checked = saved.methods.includes(box.value);
    if (initial) update(false, true);
    else {
      update(false);
      history.details.open = false;
      root.querySelector('.p47-form select').focus({ preventScroll: true });
      form.scrollIntoView({ block: 'start' });
    }
  }
  restore(book.free(mode) ?? (search ? { methods: Object.keys(searchNames), target: 21, step: 3, boxes: 5 }
    : { methods: ['insertion', 'shell'], type: 'reversed', input: samples.shell }), true);
  return { root, pause: player.pause, show(saved, initial = true) {
    if (saved) restore(saved);
    else if (!initial) book.experiment(config);
    history.refresh();
    notify();
  } };
}

function guided(root, task, book, replay) {
  const { mode, field, values } = task;
  const tabs = el('div', 'checks'), workspace = el('div', 'experiment'), panel = el('div');
  const uid = 'p47-' + task.id;
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', '実験の条件とまとめ');
  panel.setAttribute('role', 'tabpanel');
  panel.id = uid + '-panel';
  const prompt = el('p', 'task'), form = el('div', 'form');
  workspace.append(prompt, form);
  const labels = { target: '探索値', boxes: '箱の個数', step: '間隔', size: '要素数', type: '配列' };
  const choices = Object.fromEntries(values.map(v => [v, field === 'type' ? distributions[v] : v]));
  const select = choice(form, field, labels[field], choices, values[0], change);
  const names = mode === 'search' ? searchNames : sortNames;
  form.append(el('span', 'hint', task.methods.map(m => names[m]).join('・')));
  const fixed = task.id === 'find' ? 'ジャンプの間隔は3、箱は5個です。' :
    mode === 'search' ? '探索値は21です。' : '';
  workspace.append(el('p', 'hint', fixed + '「最後へ」で集計します。コマ数は処理時間ではありません。'));
  root.append(tabs);
  const notify = storageNotice(book, root);
  root.append(panel);
  let index = book.page(task).index;
  const initialChecks = book.page(task).checks;
  if (!allowCheckPreview && index > 0 && index < values.length &&
      !initialChecks[index]?.result && !initialChecks[index - 1]?.result) {
    index = values.findIndex((_, i) => !initialChecks[i]?.result);
  }
  const history = historyView(mode, book, replay, notify);
  const player = race(workspace, (run, frame) => {
    book.attempt(task, index, value(), frame, run);
    update();
  });
  const next = button('', () => open(index + 1), 'next');
  const footer = el('div', 'proceed');
  footer.append(next);
  workspace.append(footer);
  const resources = [help(mode), history.details];
  function value() { return field === 'type' ? select.value : Number(select.value); }
  function change() {
    player.load(setup(task, value()));
    book.attempt(task, index, value(), 0);
    update();
  }
  function verdict(done) {
    const target = condition(task, values[index]), current = condition(task, value());
    const ok = done && value() === values[index];
    player.status.dataset.match = ok ? 'true' : done ? 'other' : 'false';
    player.status.textContent = ok ? '✓ ' + target + ' を確認しました。' :
      done ? '✓ ' + target + ' は確認済みです。今回は「' + current + '」の結果です。' :
      '今回の条件は「' + current + '」です。「' + target + '」で試しましょう。';
  }
  function pause() {
    player.pause();
    if (index < values.length && (book.page(task).checks[index]?.frame ?? 0) !== player.position())
      book.attempt(task, index, value(), player.position());
  }
  function update() {
    const checks = book.page(task).checks;
    for (const [i, tab] of [...tabs.children].entries()) {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      if (i === values.length) continue;
      const done = !!checks[i]?.result;
      tab.textContent = numbers[i] + (done ? ' ✓' : ' ○');
      tab.dataset.done = String(done);
      tab.disabled = !allowCheckPreview && i > 0 && !checks[i - 1]?.result && !done;
      tab.setAttribute('aria-label', numbers[i] + ' ' + condition(task, values[i]) + (done ? ' 確認済み' : ' 未確認'));
    }
    panel.setAttribute('aria-labelledby', tabs.children[index].id);
    if (index < values.length) {
      next.textContent = index === values.length - 1 ? 'まとめへ' : numbers[index + 1] + ' の実験へ';
      next.disabled = !allowCheckPreview && !checks[index]?.result;
      prompt.textContent = numbers[index] + '　' + condition(task, values[index]) +
        (checks[index]?.result ? ' は確認済みです。ほかの条件も試せます。' :
          (index ? 'に変更して' : 'を確かめて') + '、最後まで進めましょう。');
      form.classList.toggle('p47-edit', !checks[index]?.result && (index > 0 || value() !== values[index]));
      if (player.finished()) verdict(!!checks[index]?.result);
    }
    notify();
    history.refresh();
  }
  function open(i, initial = false) {
    if (!initial) {
      pause();
      book.select(task, i);
    }
    index = i;
    if (i === values.length) {
      panel.replaceChildren(summary(task, book, notify, open, resources));
    } else {
      const checks = book.page(task).checks;
      const slot = checks[i];
      select.value = slot?.value ?? values[Math.max(0, i - 1)];
      panel.replaceChildren(workspace);
      panel.after(...resources);
      player.load(setup(task, value()), slot?.frame ?? 0);
    }
    update();
    if (!initial) {
      tabs.children[i].focus({ preventScroll: true });
      tabs.scrollIntoView({ block: 'start' });
    }
  }
  for (let i = 0; i <= values.length; i++) {
    const tab = button(i === values.length ? 'まとめ' : '', () => open(i));
    tab.id = uid + '-' + i;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    tabs.append(tab);
  }
  bindCheckKeys(tabs);
  book.subscribe(merged => {
    if (!merged) return;
    if (index === values.length) open(index, true);
    else update();
  });
  open(index, true);
  return { pause, show: update };
}

export function createLab({ name, task, study, record, lab }, book, replay, reference) {
  const root = el('div', 'lab');
  root.setAttribute('role', 'region');
  if (study) return { root, ...caseView(root, study, record, replay, storageNotice(record, root)) };
  if (lab === 'overview') return { root, ...overview(root, reference) };
  if (task) {
    root.dataset.lab = 'guided';
    root.setAttribute('aria-label', task.title);
    return { root, ...guided(root, task, book, replay) };
  }
  if (!name) {
    root.dataset.lab = 'experiment';
    root.setAttribute('aria-label', '自由実験');
    return { root, ...experiment(root, book) };
  }
  const controls = demonstration(name, root);
  root.append(el('p', 'hint', name in searchNames ? searchGuide + (name === 'hash' ? registration : '') : countGuide));
  return { root, ...controls };
}
