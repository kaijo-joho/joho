import { experiments, setup, searchInput, distributions, signature } from './py47-experiments.mjs?v=py47-lab3-1228';
import { searchNames, sortNames } from './py47-traces.mjs?v=py47-1';

export const notebookKey = 'production-test.py47.experiments.v1';
const integer = (x, lo, hi) => Number.isInteger(x) && lo <= x && x <= hi;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dict = obj => obj && typeof obj === 'object' && !Array.isArray(obj);
const taskOf = id => experiments.find(task => task.id === id);
function validConfig(config, mode) {
  if (!dict(config) || config.mode !== mode) return false;
  const { methods, input, type, target, step, boxes } = config;
  const names = mode === 'search' ? searchNames : sortNames;
  if (!Array.isArray(methods) || !methods.length || !same(methods, Object.keys(names).filter(m => methods.includes(m)))) return false;
  if (mode === 'search') return same(input, searchInput) && integer(target, 0, 36) && integer(step, 1, 12) && integer(boxes, 1, 9);
  return Object.hasOwn(distributions, type) && Array.isArray(input) && integer(input.length, 2, 16)
    && input.every(n => integer(n, 0, 16));
}
function validResult(run, mode) {
  if (!validConfig(run?.config, mode) || !dict(run.rows)) return false;
  const { methods, input, target } = run.config;
  return methods.every(m => {
    const row = run.rows[m];
    return integer(row?.compare, 0, 10000) && (mode === 'search'
      ? row.found === input.indexOf(target) && row.register === (m === 'hash' ? input.length : null)
      : ['swap', 'move', 'write'].every(k => integer(row[k], 0, 10000)));
  });
}
function validPage(task, page) {
  if (!task || !dict(page) || !dict(page.checks) || !integer(page.index, 0, task.values.length)) return false;
  if (page.answer && (!integer(page.answer.choice, 0, task.choices.length - 1) || typeof page.answer.checked !== 'boolean')) return false;
  return Object.entries(page.checks).every(([number, slot]) => {
    const value = task.values[number];
    return integer(Number(number), 0, task.values.length - 1) && dict(slot) && task.values.includes(slot.value) &&
      integer(slot.frame, 0, 10000) && (!slot.result ||
        (validResult(slot.result, task.mode) && same(slot.result.config, setup(task, value))));
  });
}
function parse(raw) {
  if (raw === null) return { version: 1, search: [], sort: [], pages: {}, free: {} };
  const obj = JSON.parse(raw);
  if (obj?.version !== 1 || !dict(obj.pages) || !dict(obj.free) ||
      !Object.entries(obj.pages).every(([id, page]) => validPage(taskOf(id), page)) ||
      !['search', 'sort'].every(mode => Array.isArray(obj[mode]) && obj[mode].length <= 20 &&
        obj[mode].every(record => validResult(record, mode)) &&
        (!obj.free[mode] || validConfig(obj.free[mode], mode)))) throw Error('invalid notebook');
  return obj;
}

// 例文の作業版・既読・★とは別のキーに置く。実験の記録を消しても学習用の各チェックは残す。
export function createNotebook(getStorage = () => window.localStorage) {
  let state = parse(null), raw, unreadable = false, retryable = false, warning = '';
  try {
    raw = getStorage().getItem(notebookKey);
    state = parse(raw);
  } catch {
    unreadable = true;
    warning = '実験記録を読み込めません。以前の記録を保護し、今回の操作はこのページ内だけに保持します。';
  }
  function save() {
    if (unreadable) return;
    retryable = false;
    try {
      const storage = getStorage();
      if (storage.getItem(notebookKey) !== raw) {
        warning = '別のタブで実験記録が変わりました。上書きせず、今回の操作はこのページ内だけに保持します。';
        return;
      }
      const next = JSON.stringify(state);
      if (next !== raw) storage.setItem(notebookKey, next);
      raw = next;
      warning = '';
    } catch {
      retryable = true;
      warning = '実験記録を保存できませんでした。このページを閉じずに空き容量やブラウザの設定を確認してください。';
    }
  }
  function store(run) {
    const { mode } = run.config;
    const key = signature(run.config);
    // 同じ実験の再生は最新に移すだけ。古い記録の表示・再読込では順序を変えない。
    state[mode] = [run, ...state[mode].filter(r => signature(r.config) !== key)].slice(0, 20);
  }
  function page(task) { return state.pages[task.id] ?? { index: 0, checks: {} }; }
  return {
    page, history: mode => state[mode], free: mode => state.free[mode],
    warning: () => warning, retryable: () => retryable, retry: save,
    status(task) {
      if (warning) return 'warning';
      const saved = task ? state.pages[task.id] : state.free.search || state.free.sort;
      return saved ? 'saved' : 'new';
    },
    progress(task) { return task.values.filter((_, i) => page(task).checks[i]?.result).length; },
    select(task, index) {
      state.pages[task.id] = { ...page(task), index };
      save();
    },
    attempt(task, index, value, frame, result) {
      const current = page(task);
      const prior = current.checks[index]?.result;
      const correct = result && value === task.values[index] && same(result.config, setup(task, value));
      const slot = { value, frame, result: correct ? result : prior };
      state.pages[task.id] = { ...current, index, checks: { ...current.checks, [index]: slot } };
      if (result) store(result);
      save();
      return !!correct;
    },
    answer(task, choice, checked) {
      state.pages[task.id] = { ...page(task), answer: { choice, checked } };
      save();
    },
    experiment(config, result) {
      state.free[config.mode] = config;
      state.mode = config.mode;
      if (result) store(result);
      save();
    },
    lastMode: () => state.mode === 'search' ? 'search' : 'sort',
    remove(mode, run) {
      state[mode] = run ? state[mode].filter(row => row !== run) : [];
      save();
    }
  };
}
