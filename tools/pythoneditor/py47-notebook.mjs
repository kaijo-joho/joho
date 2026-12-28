import { activityStore, mergeAnswer, same } from './py47-storage.mjs?v=py47-protect-1228';
import { measure, experiments, setup, searchInput, distributions, signature } from './py47-experiments.mjs?v=py47-protect-1228';
import { searchNames, sortNames } from './py47-traces.mjs?v=py47-1';

export const notebookKey = 'production-test.py47.experiments.v1';
const integer = (x, lo, hi) => Number.isInteger(x) && lo <= x && x <= hi;
const dict = obj => obj && typeof obj === 'object' && !Array.isArray(obj);
const taskOf = id => experiments.find(task => task.id === id);
function validConfig(config, mode) {
  if (!dict(config) || config.mode !== mode) return false;
  const { methods, input, type, target, step, boxes } = config;
  const names = mode === 'search' ? searchNames : sortNames;
  if (!Array.isArray(methods) || !methods.length || !same(methods, Object.keys(names).filter(m => methods.includes(m)))) return false;
  if (mode === 'search') return same(input, searchInput) && integer(target, 0, 36) && integer(step, 1, 12) && integer(boxes, 1, 9);
  return typeof type === 'string' && Object.hasOwn(distributions, type) && Array.isArray(input) && integer(input.length, 2, 16)
    && input.every(n => integer(n, 0, 16));
}

// 入力を検証してから、見本・デモと同じ手順で集計値を照合する。
// 1件の不整合で別の課題や比較履歴まで無効にしない。
function readBook(raw) {
  const value = { version: 1, search: [], sort: [], pages: {}, free: {} };
  if (raw === null) return { value };
  const data = JSON.parse(raw);
  if (data?.version !== 1 || !(dict(data.pages) || dict(data.free) ||
      Array.isArray(data.search) || Array.isArray(data.sort))) throw Error('invalid notebook');
  let skipped = 0, fixed = 0;
  const measured = new Map();
  function restore(run, mode, expected) {
    if (!validConfig(run?.config, mode) || !dict(run.rows) ||
        !run.config.methods.every(m => dict(run.rows[m]) && Number.isInteger(run.rows[m].compare)) ||
        (expected && !same(run.config, expected))) {
      skipped++;
      return;
    }
    const config = run.config, key = signature(config);
    if (!measured.has(key)) measured.set(key, measure(config).rows);
    const rows = measured.get(key);
    if (!same(run.rows, rows)) fixed++;
    return { config, rows };
  }
  for (const mode of ['search', 'sort']) {
    if (!Array.isArray(data[mode])) skipped++;
    else {
      for (const run of data[mode].slice(0, 20)) {
        const result = restore(run, mode);
        if (result) value[mode].push(result);
      }
      skipped += Math.max(0, data[mode].length - 20);
    }
    const free = data.free?.[mode];
    if (validConfig(free, mode)) value.free[mode] = free;
    else if (free != null) skipped++;
  }
  if (data.mode === 'sort' || data.mode === 'search') value.mode = data.mode;
  if (!dict(data.free)) skipped++;
  if (!dict(data.pages)) skipped++;
  else for (const [id, page] of Object.entries(data.pages)) {
    const task = taskOf(id);
    if (!task || !dict(page)) { skipped++; continue; }
    const clean = { index: 0, checks: {} };
    if (integer(page.index, 0, task.values.length)) clean.index = page.index;
    else skipped++;
    if (page.answer != null) {
      if (integer(page.answer.choice, 0, task.choices.length - 1) && typeof page.answer.checked === 'boolean')
        clean.answer = { choice: page.answer.choice, checked: page.answer.checked };
      else skipped++;
    }
    if (!dict(page.checks)) skipped++;
    else for (const [key, slot] of Object.entries(page.checks)) {
      const i = Number(key);
      if (!integer(i, 0, task.values.length - 1) || String(i) !== key || !dict(slot)) { skipped++; continue; }
      const expected = task.values[i];
      const result = slot.result == null ? undefined : restore(slot.result, task.mode, setup(task, expected));
      const valid = task.values.includes(slot.value) && integer(slot.frame, 0, 10000);
      if (!valid) skipped++;
      clean.checks[i] = {
        value: valid ? slot.value : expected,
        frame: valid && (!slot.result || result) ? slot.frame : 0, result
      };
    }
    value.pages[id] = clean;
  }
  const repair = (skipped ? '読み込めない項目' + skipped + '件を除いて実験記録を復元しました。' : '') +
    (fixed ? '保存した条件から実験結果' + fixed + '件を再計算しました。' : '');
  return { value, repair: repair && repair + '次の保存時に元の記録を控えます。' };
}

const emptyPage = () => ({ index: 0, checks: {} });
function prepend(history, run) {
  const key = signature(run.config);
  return [run, ...history.filter(r => signature(r.config) !== key)].slice(0, 20);
}

function mergeHistory(base, local, remote) {
  const keys = list => list.map(run => signature(run.config));
  const before = keys(base), now = keys(local);
  // 今回追加・先頭に移動した分だけを重ねる。他タブで新規に保存した行を全消去に巻き込まない。
  let prefix = now.length;
  for (let i = before.length - 1; i >= 0 && prefix; i--) {
    if (before[i] === now[prefix - 1]) prefix--;
  }
  let history = remote.filter(run => {
    const k = signature(run.config);
    return !before.includes(k) || now.includes(k);
  });
  for (const run of local.slice(0, prefix).reverse()) history = prepend(history, run);
  return history;
}

function mergeBook(base, local, remote, resolve) {
  const next = { ...remote, pages: { ...remote.pages }, free: { ...remote.free } };
  for (const task of experiments) {
    const id = task.id, prior = base.pages[id] ?? emptyPage(), mine = local.pages[id];
    if (!mine || same(mine, prior)) continue;
    const theirs = remote.pages[id] ?? emptyPage();
    const checks = { ...theirs.checks };
    for (const [i, slot] of Object.entries(mine.checks)) {
      if (!same(slot, prior.checks[i])) checks[i] = { ...slot, result: slot.result ?? checks[i]?.result };
    }
    const answer = mergeAnswer(prior.answer, mine.answer, theirs.answer, task.title + 'の考察', task.choices, resolve);
    next.pages[id] = { index: mine.index, checks, answer };
  }
  for (const mode of ['search', 'sort']) {
    next[mode] = mergeHistory(base[mode], local[mode], remote[mode]);
    if (!same(base.free[mode], local.free[mode])) next.free[mode] = local.free[mode];
  }
  if (local.mode !== base.mode) next.mode = local.mode;
  return next;
}

export function createNotebook(getStorage, options) {
  const saved = activityStore({ key: notebookKey, name: '実験記録', read: readBook, merge: mergeBook, getStorage, ...options });
  const state = saved.get;
  const page = task => state().pages[task.id] ?? emptyPage();
  function update(task, fields, run) {
    const next = { ...state(), pages: { ...state().pages, [task.id]: { ...page(task), ...fields } } };
    if (run) next[task.mode] = prepend(next[task.mode], run);
    saved.change(next);
  }
  return {
    ...saved, page, history: mode => state()[mode], free: mode => state().free[mode],
    changed(task) {
      const prior = saved.previous();
      if (task) return !same(prior.pages[task.id], state().pages[task.id]);
      return !same(prior.free, state().free) || prior.mode !== state().mode ||
        (same(prior.pages, state().pages) && (!same(prior.search, state().search) || !same(prior.sort, state().sort)));
    },
    status(task) {
      if (saved.warning()) return 'warning';
      if (saved.unsaved()) return 'saving';
      return (task ? state().pages[task.id] : state().free.search || state().free.sort) ? 'saved' : 'new';
    },
    progress(task) { return task.values.filter((_, i) => page(task).checks[i]?.result).length; },
    select(task, index) { update(task, { index }); },
    attempt(task, index, value, frame, result) {
      const checks = page(task).checks;
      const correct = result && value === task.values[index] && same(result.config, setup(task, value));
      const slot = { value, frame, result: correct ? result : checks[index]?.result };
      update(task, { index, checks: { ...checks, [index]: slot } }, result);
      return !!correct;
    },
    answer(task, choice, checked) { update(task, { answer: { choice, checked } }); },
    experiment(config, result) {
      const { mode } = config;
      const next = { ...state(), free: { ...state().free, [mode]: config }, mode };
      if (result) next[mode] = prepend(next[mode], result);
      saved.change(next);
    },
    lastMode: () => state().mode === 'search' ? 'search' : 'sort',
    remove(mode, run) {
      const keep = run ? state()[mode].filter(row => signature(row.config) !== signature(run.config)) : [];
      saved.change({ ...state(), [mode]: keep });
    }
  };
}
