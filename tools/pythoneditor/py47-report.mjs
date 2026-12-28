import { condition, distributions, experimentStatus, numbers, signature } from './py47-experiments.mjs?v=py47-access-1229';
import { searchNames, sortNames } from './py47-traces.mjs?v=py47-1';
import { el, button, choice } from './py47-elements.mjs?v=py47-lab3-1228';

const measures = {
  search: { compare: '探索', register: '登録' },
  sort: { compare: '比較', swap: '交換', move: '移動', write: '書込' }
};
const names = { ...searchNames, ...sortNames };
const heading = (row, text, scope) => {
  const cell = el('th', '', text);
  cell.scope = scope;
  row.append(cell);
};

function describe(config) {
  const { mode, methods, type, input, target, step, boxes } = config;
  if (mode === 'sort') return input.length + '個・' + (config.shuffled === true ? 'シャッフル済み' : distributions[type]);
  const parts = ['探索値 ' + target];
  if (methods.includes('jump')) parts.push('間隔 ' + step);
  if (methods.includes('hash')) parts.push('箱 ' + boxes + '個');
  return parts.join('・');
}

export function totals(records, single = false) {
  const mode = records[0].run.config.mode;
  const metrics = mode === 'search' ? { register: '登録', compare: '探索', found: '添字' } : measures.sort;
  const table = el('table', single ? 'totals' : 'summary-table');
  table.createCaption().textContent = single ? '最後まで進めたときの記録' : '実験結果の一覧';
  const head = table.createTHead().insertRow(), body = table.createTBody();
  if (!single) heading(head, '条件', 'col');
  for (const title of ['手法', ...Object.values(metrics)]) heading(head, title, 'col');
  for (const { label, run } of records) {
    for (const method of run.config.methods) {
      const row = body.insertRow(), result = run.rows[method];
      if (!single) heading(row, label, 'row');
      heading(row, names[method], 'row');
      for (const metric of Object.keys(metrics)) {
        const value = result[metric];
        row.insertCell().textContent = value === -1 ? '未発見' : value ?? '―';
      }
    }
  }
  return table;
}

export function barGroup(label, methods, counts, max = Math.max(1, ...counts), unit = '回') {
  const group = el('div', 'bar-group');
  group.append(el('strong', '', label));
  methods.forEach((method, i) => {
    const count = counts[i];
    const line = el('div', 'bar-line'), rail = el('span', 'rail'), bar = el('span', 'fill');
    line.dataset.method = method;
    bar.style.width = (100 * (count ?? 0) / max) + '%';
    rail.setAttribute('aria-hidden', 'true');
    rail.append(bar);
    line.append(el('span', '', names[method]), rail, el('span', '', count == null ? '―' : count + unit));
    group.append(line);
  });
  return group;
}

// 全条件に同じ目盛りを使う。登録対象外の「―」はゼロと区別する。
function comparison(records) {
  const mode = records[0].run.config.mode;
  const block = el('section', 'report'), top = el('div', 'report-head'), body = el('div', 'bars');
  top.append(el('h4', '', '結果を比べる'));
  const measure = choice(top, 'metric', '指標', measures[mode], 'compare', draw);
  const note = el('p', 'hint');
  function draw() {
    const key = measure.value;
    const max = Math.max(1, ...records.flatMap(({ run }) => run.config.methods.map(m => run.rows[m][key] ?? 0)));
    body.replaceChildren();
    for (const { run, label } of records) {
      body.append(barGroup(label, run.config.methods, run.config.methods.map(m => run.rows[m][key]), max,
        key === 'register' ? '件' : '回'));
    }
    note.textContent = mode === 'search'
      ? '探索は調べた要素の数です。登録は表を作る準備で、「―」は登録が不要な手法です。'
      : '棒の長さは選んだ操作の回数です。異なる操作や実行時間は比べていません。';
  }
  draw();
  const scroll = el('div', 'results');
  scroll.tabIndex = 0;
  scroll.append(totals(records));
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', '実験結果の一覧');
  block.append(top, body, note, scroll);
  return block;
}

export function explain(feedback, correct, verdict, text) {
  const avatar = el('img');
  avatar.alt = '';
  avatar.src = new URL('./senpai/' + (correct ? 'resolved' : 'hint') + '.png', import.meta.url);
  const comment = el('div');
  comment.append(el('strong', '', 'パイソン先輩'), el('p', '', text));
  feedback.dataset.correct = String(correct);
  feedback.replaceChildren(el('strong', 'verdict', verdict), avatar, comment);
  return comment;
}

function reflection(task, book, notify, rows) {
  const box = el('fieldset', 'reflection-question');
  const feedback = el('div', 'discussion');
  feedback.setAttribute('role', 'status');
  const submit = button('解答を確認', () => {
    const selected = inputs.findIndex(node => node.checked);
    if (selected < 0) return;
    book.answer(task, selected, true);
    show(selected);
    notify();
    // 復元時は移動せず、本人が確認した時だけ判定の冒頭を読み上げる。
    const verdict = feedback.querySelector('.p47-verdict');
    verdict.tabIndex = -1;
    verdict.focus({ preventScroll: true });
    feedback.scrollIntoView({ block: 'nearest' });
    verdict.scrollIntoView({ block: 'nearest' });
  }, 'next');
  // WebKitで標準のTab移動がフォーム部品を飛ばす設定でも、考察内は順にたどれるようにする。
  submit.tabIndex = 0;
  function show(index) {
    const correct = index === task.answer;
    const comment = explain(feedback, correct, correct ? '正解です。' : 'もう一度考えてみましょう。',
      correct ? task.explain(rows) : task.hint);
    if (!correct) {
      const retry = button('選択肢に戻る', () => {
        inputs[index].focus({ preventScroll: true });
        inputs[index].closest('label').scrollIntoView({ block: 'center' });
      });
      retry.tabIndex = 0;
      const more = el('details', 'guide');
      more.append(el('summary', '', '詳しい解説を読む'));
      more.ontoggle = () => {
        if (more.open && !more.querySelector('p')) more.append(el('p', '', task.explain(rows)));
      };
      comment.append(retry, more);
    }
    submit.disabled = true;
  }
  const saved = book.page(task).answer;
  const inputs = task.choices.map((text, i) => {
    const option = el('label'), input = el('input');
    input.type = 'radio';
    input.name = 'py47-' + task.id;
    input.tabIndex = 0;
    input.value = i;
    input.checked = saved?.choice === i;
    // 矢印・空白キーの標準動作も残す。端のTabはブラウザに任せて群の外へ出られるようにする。
    input.onkeydown = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      if (event.key === 'Tab') {
        const next = inputs[i + (event.shiftKey ? -1 : 1)];
        if (!next) return;
        event.preventDefault();
        next.focus();
      } else if (event.key === 'Enter' && !event.repeat) {
        event.preventDefault();
        input.click();
        if (!submit.disabled) submit.focus();
      }
    };
    input.onchange = () => {
      feedback.replaceChildren();
      delete feedback.dataset.correct;
      submit.disabled = false;
      book.answer(task, i, false);
      notify();
    };
    option.append(input, el('span', '', text));
    box.append(option);
    return input;
  });
  submit.disabled = !saved;
  box.prepend(el('legend', '', task.question));
  box.append(submit, feedback);
  if (saved?.checked) show(saved.choice);
  return box;
}

export function summary(task, book, notify, resume, resources) {
  const panel = el('div', 'recap'), checks = book.page(task).checks;
  const progress = el('strong', 'experiment-status', experimentStatus(task, book));
  panel.append(progress);
  const records = task.values.flatMap((value, i) => {
    const run = checks[i]?.result;
    return run ? [{ label: numbers[i] + ' ' + condition(task, value), run }] : [];
  });
  const next = task.values.findIndex((_, i) => !checks[i]?.result);
  if (next !== -1) {
    panel.append(el('p', 'task', 'すべての条件を確認すると考察問題に進めます。'),
      button(numbers[next] + ' の実験へ', () => resume(next), 'next'));
  }
  if (records.length) panel.append(comparison(records));
  // 正解時の次のTabが、画面末尾の「次のステップへ」に続く順序にする。
  panel.append(...resources);
  if (next === -1) panel.append(el('h4', '', '考えてみよう'), reflection(task, book, () => {
    progress.textContent = experimentStatus(task, book);
    notify();
  }, records.map(r => r.run.rows)));
  return panel;
}

export function historyView(mode, book, replay, notify) {
  const details = el('details', 'history'), title = el('summary');
  const content = el('div', 'history-content');
  details.append(title, content);
  const kind = mode === 'search' ? 'サーチ' : 'ソート';
  const selected = new Set();
  let lastKeys;
  function refresh() {
    const saved = book.history(mode);
    title.textContent = '実験の記録　' + kind + ' ' + saved.length + ' / 20件';
    if (!details.open || lastKeys === saved) return;
    lastKeys = saved;
    content.replaceChildren(el('p', 'hint', '最後まで進めた実験を新しい順に20件、このブラウザに保存します。同じ条件・配列は1件にまとめます。'));
    if (!saved.length) return;
    const report = el('div'), list = el('ol', 'records');
    const keys = saved.map(r => signature(r.config));
    for (const key of selected) if (!keys.includes(key)) selected.delete(key);
    if (!selected.size) keys.slice(0, 2).forEach(key => selected.add(key));
    function compare() {
      const picked = saved.flatMap((run, i) => selected.has(keys[i]) ? [{ run, label: 'No.' + (i + 1) + '　' + describe(run.config) }] : []);
      report.replaceChildren(picked.length ? comparison(picked) : el('p', 'hint', '見比べる記録にチェックを入れましょう。'));
    }
    function removal(row, run, text) {
      const trigger = button(text, () => {
        trigger.hidden = true;
        ask.hidden = false;
        cancel.focus();
      });
      const ask = el('div', 'confirm');
      const cancel = button('キャンセル', () => {
        ask.hidden = true;
        trigger.hidden = false;
        trigger.focus();
      });
      const remove = button('削除する', () => {
        book.remove(mode, run);
        notify();
        refresh();
        title.focus();
      });
      ask.hidden = true;
      ask.append(el('span', '', (run ? 'この記録' : kind + 'の全記録') + 'を削除しますか。実験課題の確認状況は残ります。'), cancel, remove);
      row.append(trigger, ask);
    }
    for (const [i, run] of saved.entries()) {
      const row = el('li'), label = el('label'), check = el('input'), meta = el('span');
      const no = 'No.' + (i + 1);
      check.type = 'checkbox';
      check.checked = selected.has(keys[i]);
      check.onchange = () => {
        if (check.checked) selected.add(keys[i]);
        else selected.delete(keys[i]);
        compare();
      };
      meta.append(el('strong', '', no + '　' + describe(run.config)), el('span', '', run.config.methods.map(m => names[m]).join('・')),
        el('span', 'record-values', '[' + run.config.input.join(', ') + ']'));
      label.append(check, meta);
      const again = button('再実験', () => replay(run.config));
      again.setAttribute('aria-label', no + ' を自由実験で再実験');
      row.append(label, again);
      removal(row, run, '削除');
      list.append(row);
    }
    const tools = el('div', 'row');
    removal(tools, null, kind + 'の記録を全消去');
    content.append(el('p', '', 'チェックした記録を下のグラフで比べます。「再実験」で同じ条件を自由実験に呼び出せます。'), list, tools, report);
    compare();
  }
  details.ontoggle = refresh;
  refresh();
  return { details, refresh };
}
