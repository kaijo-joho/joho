import { exampleActivities } from './course-activities-data.mjs?v=ranges-1228';
import { addPracticeTips } from './course-lesson-display.mjs?v=models-1228';
import { createSandbox } from './course-sandbox.mjs?v=graphs-1227';
import { allowCheckPreview, bindCheckKeys, matchesPracticeStep, piEstimateRows, piSampleCounts, practiceQuestions, practiceSteps } from './course-practice-checks.mjs?v=ranges-1228';
import { highlightPythonExample } from './python-syntax.mjs?v=20261218-lesson-code1';

const $ = id => document.getElementById(id);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(label, click) {
  const action = el('button', label);
  action.type = 'button';
  action.addEventListener('click', click);
  return action;
}

const reviewPlacement = new Map([
  ['py34-3', 'demo-py34-step-f7db356c'],
  ['py46-3', 'demo-py46-step-4b157297']
]);
export function lessonReviewParent(unitId, questionId) {
  const id = unitId + '-3';
  if (questionId === 'practice-' + id) return reviewPlacement.get(id);
}

// 教材・選択肢・判定の根拠は本人に配付されたものだけを使う。
function lessonReview(item) {
  const { id, code, question, choices, answer, why } = item;
  if (!Number.isInteger(answer) || typeof choices[answer] !== 'string' || !code.trim() || !why) return;
  const example = { ...item, kind: 'example', optional: true, afterId: reviewPlacement.get(id) };
  if (id === 'py46-3') {
    const questions = [{ prompt: question, choices, answer: choices[answer], explanation: why }];
    if (practiceQuestions({ questions }).length) {
      return { ...example, questions };
    }
  }
  if (id === 'py34-3') {
    const [get, set, retained] = choices[answer].split('・').map(part => part.trim());
    const fallback = code.match(/\.get\([^,\n]+,\s*(-?\d+)\s*\)/)?.[1];
    if (!fallback || !retained || !get || !set) return;
    const step = { label: '用意されたコードを実行し、戻り値とキーの有無を比較する',
      codeLines: code.split('\n').filter(line => line.trim()),
      output: [fallback, get, fallback, set, retained].join('\n'), head: true };
    return { ...example, steps: [step] };
  }
}

export function unitPractice(unit, authorized, quizzes) {
  const items = [...(exampleActivities[unit.id] ?? [])];
  for (const x of authorized ?? []) {
    if (!x?.id?.startsWith(unit.id + '-') || !['exercise', 'review'].includes(x.kind) ||
        typeof x.code !== 'string') continue;
    const valid = x.kind === 'exercise' && x.questions !== undefined
      ? practiceQuestions(x).length > 0 : Array.isArray(x.choices);
    if (!valid) continue;
    if (x.kind === 'review' && x.id === 'py13-3') continue;
    // 旧例題の保存領域は残して、一覧と前後移動から外す。
    if (x.kind === 'exercise' && x.id === 'py41-2') continue;
    if (x.kind === 'review' && reviewPlacement.has(x.id)) {
      if (x.access !== 'lesson' || unit.quizzes.length) continue;
      const review = lessonReview(x);
      if (review && !items.some(item => item.id === x.id)) items.push(review);
      continue;
    }
    const locked = x.kind === 'review' && unit.quizzes.length > 0 && !quizzes.some(q => q.score);
    items.push({ ...x, locked });
  }
  // 同じ位置に並ぶ例題では、最初の分割を読んでから比較回数を調べる。
  return items.sort((a, b) => Number(b.id === 'py46-3') - Number(a.id === 'py46-3') ||
    Number(!!a.optional) - Number(!!b.optional));
}

function appendTrial(history, result, number) {
  const row = el('details');
  const out = result.text.trim() || '文字出力なし';
  row.append(el('summary', '試行 ' + number + '　' + out.slice(0, 50)),
    el('pre', result.code), el('pre', out.slice(0, 2000) + (out.length > 2000 ? '…' : '')));
  history.prepend(row);
  if (history.childElementCount > 12) history.lastElementChild.remove();
}

function practiceNote(item, retention) {
  return [item.optional === true ? '任意' : '', '提出不要', item.minutes ? '約' + item.minutes + '分' : '', retention]
    .filter(Boolean).join(' ／ ');
}

function buildOutputQuestion(question, id, index, confirmed, onCorrect) {
  const questionLabel = '問' + (index + 1);
  const field = el('fieldset', '', 'practice-output-question');
  const feedback = el('p', '', 'status-text practice-output-feedback');
  feedback.setAttribute('role', 'status');
  field.append(el('legend', questionLabel + '　' + question.prompt));
  for (const choice of question.choices) {
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'practice-output-' + id + '-' + index;
    radio.value = choice;
    const label = el('label');
    const values = choice.split('、');
    if (question.columns?.length === values.length) {
      radio.setAttribute('aria-label', question.columns.map((name, i) => name + ' のとき ' + values[i]).join('、'));
      const grid = el('span', '', 'practice-output-grid');
      question.columns.forEach((name, column) => {
        const cell = el('span');
        cell.append(el('span', name, 'muted'), el('strong', values[column]));
        grid.append(cell);
      });
      label.append(radio, grid);
    } else label.append(radio, el('span', choice, 'practice-output-choice'));
    field.append(label);
  }
  function showCorrect(selected) {
    feedback.dataset.tone = 'success';
    feedback.textContent = '✓ 確認済み。' + question.explanation;
    for (const option of field.querySelectorAll('input:not(:checked)')) option.disabled = true;
    if (document.activeElement === check) selected.focus();
    check.disabled = true;
  }
  const check = button('解答を確認', () => {
    const selected = field.querySelector('input:checked');
    if (!selected) {
      feedback.dataset.tone = 'warning';
      feedback.textContent = '選択肢を一つ選んでください。';
      return;
    }
    if (selected.value === question.answer) {
      showCorrect(selected);
      onCorrect();
    } else {
      feedback.dataset.tone = 'warning';
      feedback.textContent = '不正解です。コードを読み直して、選び直しましょう。';
    }
  });
  check.setAttribute('aria-label', questionLabel + 'の解答を確認');
  field.append(check, feedback);
  if (confirmed) {
    const selected = [...field.querySelectorAll('input')].find(radio => radio.value === question.answer);
    selected.checked = true;
    showCorrect(selected);
  }
  field.addEventListener('change', () => {
    feedback.textContent = '';
  });
  return field;
}

function buildReadingPractice(item, completed, confirmed = new Set(), saveCheck) {
  const root = el('div', '', 'practice-body');
  const sample = el('div', '', 'prompt');
  const block = el('pre', '', 'python');
  const code = el('code', item.code);
  highlightPythonExample(code);
  block.append(code);
  sample.append(block);

  const questions = practiceQuestions(item);
  const progress = el('p', '', 'status-text');
  progress.setAttribute('role', 'status');
  const note = el('p', practiceNote(item, saveCheck ? '確認状況はこのブラウザに保存します。'
    : '確認状況はページを開いている間だけ保持します。'), 'muted');
  const showCount = () => {
    progress.textContent = questions.length ? '確認済み ' + confirmed.size + ' / ' + questions.length
      : '設問を取得できませんでした。ページを読み込み直してください。';
  };
  const fields = questions.map((question, index) =>
    buildOutputQuestion(question, item.id, index, confirmed.has(index), () => {
      confirmed.add(index);
      if (saveCheck && !saveCheck(index)) {
        note.textContent = practiceNote(item, '今回の確認状況をブラウザに保存できませんでした。ページを開いている間は保持されます。');
      }
      showCount();
      if (confirmed.size === questions.length) completed();
    }));
  showCount();
  root.append(note, el('p', item.task), sample, ...fields, progress);
  return { root };
}

function showKeyComparison(results, result, item) {
  const [getValue, afterGet, setValue, afterSet] = result.programStdout.trim().split(/\r?\n/);
  const comparison = el('div', '', 'prompt');
  const table = el('table');
  for (const [i, row] of [['操作', '戻り値', '直後の in の結果'],
    ['get', getValue, afterGet], ['setdefault', setValue, afterSet]].entries()) {
    const tr = table.insertRow();
    row.forEach((value, j) => {
      const cell = el(!i || !j ? 'th' : 'td', value);
      if (!i || !j) cell.scope = i ? 'row' : 'col';
      tr.append(cell);
    });
  }
  const explanation = el('details');
  explanation.append(el('summary', '解説を見る'), el('p', item.why));
  comparison.append(el('h4', '確認したときの実行結果'), table, el('h4', 'さらに試す（任意）'), el('p', item.compare), explanation);
  results.append(comparison);
}

// 実行型は読解型と同じ確認印だけを保存する。以前の出力を推測して表に埋めない。
const guidedIds = new Set(['py21-1', 'py43-1', 'py46-2', 'py51-1', 'py52-1', 'py53-1']);
const missingOutput = (confirmed, index) => confirmed.has(index) ? '出力未保存' : '未確認';

function bubbleComparison(checked, confirmed) {
  const table = el('table', '', 'practice-bubble-comparison');
  const head = table.createTHead().insertRow();
  for (const label of ['最初の並び', '早期終了あり', '早期終了なし']) {
    const th = el('th', label);
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  ['整列済み', '3と4だけ逆', '逆順'].forEach((label, pair) => {
    const row = body.insertRow();
    const th = el('th', label);
    th.scope = 'row';
    row.append(th);
    for (const i of [pair * 2, pair * 2 + 1]) {
      const cell = row.insertCell();
      if (!checked.has(i)) {
        cell.textContent = missingOutput(confirmed, i);
        continue;
      }
      const [checks, swaps] = checked.get(i).trim().split(/\s+/).slice(-2);
      cell.append(el('span', '比較 ' + checks + '回'), el('span', '交換 ' + swaps + '回'));
    }
  });
  return table;
}

// 確認できた実行だけを読み取る。分割時の4個の要素数を、最後に表示したリストごとにまとめる。
function recursionComparison(checked, confirmed) {
  const table = el('table', '', 'practice-recursion-comparison');
  const head = table.createTHead().insertRow();
  for (const label of ['確認', '分割前 → 小・同値・大', '実際の出力（リスト）']) {
    const th = el('th', label);
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  ['① 修正前', '② 分割を修正', '③ 両側を再帰'].forEach((label, index) => {
    const parts = [];
    const add = result => {
      const row = body.insertRow();
      const th = el('th', label);
      th.scope = 'row';
      row.append(th);
      const sizes = row.insertCell();
      if (index === 2 && result) {
        if (!parts.length) th.textContent = result === '[]' ? '③ 空リスト' : '③ 1個';
        else {
          const [, small, equal, large] = parts[0];
          if (!small && !large && equal) th.textContent = '③ すべて同値';
          else if (small > 1 && large <= 1) th.textContent = '③ 小さい側を再分割';
          else if (large > 1 && small <= 1) th.textContent = '③ 大きい側を再分割';
        }
      }
      if (parts.length) {
        for (const [total, ...groups] of parts) sizes.append(el('div', total + ' → ' + groups.join('・')));
      } else sizes.textContent = result ? '分割せずに終了' : missingOutput(confirmed, index);
      row.insertCell().append(el('code', result ?? '—'));
      parts.length = 0;
    };
    if (!checked.has(index)) return add();
    for (const line of checked.get(index).split(/\r?\n/)) {
      const counts = /^(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/.exec(line.trim());
      if (counts) parts.push(counts.slice(1).map(Number));
      else if (line.trim().startsWith('[')) add(line.trim());
    }
  });
  return table;
}

const checkNumber = i => String.fromCodePoint(0x2460 + i);
// NumPyが途中で折り返した配列からも、実行時の個数と末尾を取り出す。
function pointComparison(checked, confirmed) {
  const table = el('table');
  const header = table.createTHead().insertRow();
  for (const label of ['確認', '配列', '点の数', '区間の数', '最後の値']) {
    const th = el('th', label);
    th.scope = 'col';
    header.append(th);
  }
  const body = table.createTBody();
  for (const index of [0, 1]) {
    const lines = [...(checked.get(index) ?? '').matchAll(/^(\d+)\s+(\S+)\s+\[/gm)];
    for (const [i, label] of ['a（arange）', 'b（linspace）', 'c（arange）'].entries()) {
      const row = body.insertRow();
      const th = el('th', checkNumber(index));
      th.scope = 'row';
      row.append(th);
      const values = lines[i];
      for (const value of [label, values?.[1] ?? missingOutput(confirmed, index), values ? String(Number(values[1]) - 1) : '—', values?.[2] ?? '—'])
        row.insertCell().textContent = value;
    }
  }
  return table;
}

// 先頭は基準値。②の出力には①の3通りも含まれるので、追加した条件だけを②から取る。
function timeStepComparison(checked, confirmed) {
  const table = el('table', '', 'practice-time-comparison');
  const header = table.createTHead().insertRow();
  for (const label of ['刻み幅 dt', '計算回数', '時刻5の量', '絶対誤差']) {
    const th = el('th', label);
    th.scope = 'col';
    header.append(th);
  }
  const body = table.createTBody();
  const first = checked.get(0)?.trim().split(/\r?\n/).slice(1);
  const added = checked.get(1)?.trim().split(/\r?\n/).at(-1);
  for (const [index, dt] of ['1', '0.5', '0.2', '0.1'].entries()) {
    const line = index < 3 ? first?.[index] : added;
    const row = body.insertRow();
    const th = el('th', dt);
    th.scope = 'row';
    row.append(th);
    if (!line) {
      const pending = row.insertCell();
      pending.colSpan = 3;
      pending.textContent = missingOutput(confirmed, index < 3 ? 0 : 1);
      continue;
    }
    for (const value of line.trim().split(/\s+/).slice(1)) row.insertCell().textContent = value;
  }
  return table;
}

function piComparison(checked, confirmed) {
  const runs = [0, 1].map(i => checked.has(i) ? piEstimateRows(checked.get(i)) : undefined);
  const table = el('table', '', 'practice-pi-comparison');
  table.createCaption().textContent = '推定値の最大値と最小値の差';
  const header = table.createTHead().insertRow();
  for (const label of ['点の数', '①の差', '②の差']) {
    const th = el('th', label);
    th.scope = 'col';
    header.append(th);
  }
  const body = table.createTBody();
  const details = el('details');
  details.append(el('summary', '各回の推定値を見る'));
  for (const [index, count] of piSampleCounts.entries()) {
    const row = body.insertRow();
    const th = el('th', String(count));
    th.scope = 'row';
    row.append(th);
    const values = el('p');
    values.append(el('strong', count + '点'));
    runs.forEach((run, i) => {
      const sample = run?.[index];
      row.insertCell().textContent = sample?.spread ?? missingOutput(confirmed, i);
      if (sample) values.append(el('br'), checkNumber(i) + ' ', el('code', sample.estimates.join(', ')));
    });
    details.append(values);
  }
  const fragment = document.createDocumentFragment();
  fragment.append(table);
  if (checked.size) fragment.append(details);
  return fragment;
}

// 通常の例文練習と同じ順序で進める。例題では★を増やさず確認印を使う。
function buildGuidedChecks(item, steps, completed, pastRuns, history, notes, memo, intro, confirmed, saveCheck, note) {
  const bubble = item.id === 'py43-1';
  const recursion = item.id === 'py46-2';
  const points = item.id === 'py51-1';
  const timeSteps = item.id === 'py52-1';
  const pi = item.id === 'py53-1';
  const terms = pi ? /\b(100|1000|10000)\b/
    : recursion ? /(\[[\d, ]*\]|\b(?:small|large|equal|sort_three|return)\b)/
    : timeSteps ? /\b(dt|0\.[12])\b/
    : points ? /\b(arange|linspace|11|10)\b/
    : bubble ? /(\[[\d, ]+\]|early = (?:True|False))/ : /(word = "[^"]*"|==|!=)/;
  const root = el('div', '', 'practice-body');
  const group = el('div', '', 'practice-check-tabs');
  group.setAttribute('role', 'tablist');
  group.setAttribute('aria-label', pi ? '円周率の推定値のばらつきの確認' : timeSteps ? '刻み幅と誤差の確認' : points ? '点の数と区間の確認'
    : recursion ? '分割と再帰の確認' : bubble ? '比較回数と交換回数の確認' : '文字列の一致の確認');
  const panel = el('div', '', 'practice-check-panel');
  panel.id = 'practice-panel-' + item.id;
  panel.setAttribute('role', 'tabpanel');
  const instruction = el('p', '', 'practice-instruction');
  instruction.tabIndex = -1;
  const area = el('div');
  const status = el('p', '', 'status-text');
  status.setAttribute('role', 'status');
  const next = button('', () => select(index + 1, true));
  const summary = el('div', '', 'prompt');
  const outputs = new Map(), drafts = new Map();
  let index = 0, runs = 0, running = false;
  const tabs = [...steps, null].map((step, i) => {
    const tab = button(step ? checkNumber(i) : 'まとめ', () => select(i));
    tab.id = panel.id + '-' + i;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    group.append(tab);
    return tab;
  });
  bindCheckKeys(group);
  const sandbox = createSandbox(area, {
    code: item.code, inline: true,
    onRunning(active) { running = active; renderTabs(); },
    onFinish(result) {
      if (result.outcome !== 'success' || result.truncated) return;
      appendTrial(history, result, ++runs);
      pastRuns.hidden = false;
      if (result.code !== sandbox.getCode()) return;
      if (matchesPracticeStep(steps[index], result)) {
        outputs.set(index, result.programStdout.trimEnd());
        confirmed.add(index);
        if (!saveCheck(index)) {
          note.textContent = practiceNote(item, '確認印を保存できませんでした。今回の作業はページを開いている間だけ保持します。');
        }
        status.textContent = '✓ 確認済み';
        status.dataset.tone = 'success';
        if (confirmed.size === steps.length) completed();
      } else {
        status.textContent = pi
          ? '100点、1000点、10000点の順に、3つの推定値とその最大値・最小値の差を1行ずつ表示しましょう。'
          : timeSteps
          ? (index ? '元の3つの値を残し、リストの最後に 0.1 を加えましょう。基準値の下に4行表示されます。'
            : '刻み幅のリストを [1, 0.5, 0.2] にして、基準値と3通りの計算結果を表示しましょう。')
          : points ? (index ? 'b の点数だけを11から10に変え、3つの配列を表示しましょう。' : '見本の3つの配列の個数、最後の値、配列全体を順に表示しましょう。')
          : recursion ? [
          'まず修正前のコードをそのまま実行し、2つのリストの分割を確かめましょう。',
          '同じ値を振り分ける条件を見直しましょう。呼び出しは①と同じ2件のままです。',
          '指定の順に5件を表示しましたか。最後の2件は、小さい側と大きい側のそれぞれで、分割した要素数と並びを確認しましょう。'
        ][index] : bubble
          ? '最初の配列 a と early の値が設問どおりか、最後に比較回数と交換回数が表示されるかを確かめましょう。'
          : 'まだ確認条件を満たしていません。word の文字と、3行目の比較演算子を確かめましょう。';
        status.dataset.tone = 'warning';
      }
      renderTabs();
    }
  });
  function renderTabs() {
    tabs.forEach((tab, i) => {
      const done = confirmed.has(i);
      tab.disabled = running || (!allowCheckPreview && i > 0 && !confirmed.has(i - 1));
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      if (i === steps.length) return;
      tab.dataset.complete = String(done);
      tab.textContent = checkNumber(i) + (done ? ' ✓' : '');
      tab.setAttribute('aria-label', '確認' + (i + 1) + (done ? ' 確認済み' : ' 未確認'));
    });
    next.disabled = !tabs[index + 1] || tabs[index + 1].disabled;
    next.textContent = index + 1 < steps.length ? checkNumber(index + 1) + 'の確認へ' : 'まとめへ';
    next.classList.toggle('primary', confirmed.has(index));
  }
  function select(i, focus = false) {
    if (running || !tabs[i] || tabs[i].disabled) return;
    if (index < steps.length) drafts.set(index, sandbox.getCode());
    index = i;
    render();
    if (focus) instruction.focus();
  }
  function render() {
    const step = steps[index];
    panel.setAttribute('aria-labelledby', tabs[index].id);
    renderTabs();
    area.hidden = status.hidden = next.hidden = !step;
    summary.hidden = !!step;
    notes.hidden = !!step || outputs.size !== steps.length;
    if (step) {
      sandbox.switchCheck(index, drafts.get(index - 1) ?? item.code);
      instruction.replaceChildren(checkNumber(index) + ' ');
      const parts = step.label.split(terms);
      parts.forEach((part, i) => instruction.append(i % 2 ? el('code', part) : part));
      status.textContent = confirmed.has(index) ? '✓ 確認済み' : '';
      status.dataset.tone = 'success';
    } else if (pi) {
      instruction.textContent = '点の数を増やすと、差はどう変わりましたか？ 同じ行の①と②も見比べましょう。';
      summary.replaceChildren(piComparison(outputs, confirmed));
      if (confirmed.size === steps.length) summary.append(el('p', item.why));
    } else if (timeSteps) {
      instruction.textContent = '同じ時刻5の量を比べます。刻み幅を0.2から0.1にすると、計算回数は何倍になり、誤差はどれくらいになりましたか？';
      summary.replaceChildren(timeStepComparison(outputs, confirmed));
      if (confirmed.size === steps.length) summary.append(el('p', item.why));
    } else if (points) {
      instruction.textContent = 'a と b が同じ点の数のとき、最後の値はどう違いますか。c にも注目しましょう。';
      summary.replaceChildren(pointComparison(outputs, confirmed));
      if (confirmed.size === steps.length) summary.append(el('p', item.why));
    } else if (recursion) {
      instruction.textContent = '①と②で同じ値をどこに分けたかを比べましょう。③の最後の2件では、それぞれどちらの側でもう一度分割しましたか。';
      summary.replaceChildren(recursionComparison(outputs, confirmed));
      if (confirmed.size === steps.length) summary.append(el('p', item.why));
    } else if (bubble) {
      instruction.textContent = '早期終了で比較回数が減ったのはどの並びですか。交換回数にも違いがあるか比べましょう。';
      summary.replaceChildren(bubbleComparison(outputs, confirmed));
    } else {
      instruction.textContent = '確認した文字列と出力を見比べましょう。';
      const table = el('table');
      const head = table.insertRow();
      for (const label of ['確認', '条件式', '実際の出力']) head.append(el('th', label));
      steps.forEach((entry, i) => {
        const row = table.insertRow();
        row.append(el('th', checkNumber(i)));
        row.insertCell().append(el('code', 'word ' + entry.operator + ' "blue"'));
        row.insertCell().append(el('code', outputs.get(i) ?? missingOutput(confirmed, i)));
      });
      summary.replaceChildren(table);
    }
    if (!step && outputs.size < confirmed.size) {
      summary.prepend(el('p', '確認済みの印を復元しました。出力未保存の手順は、もう一度実行すると結果を見比べられます。', 'muted'));
    }
  }
  panel.append(instruction, area, status, next, summary);
  root.append(intro, group, panel, notes, pastRuns);
  render();
  const edited = () => sandbox.getCode() !== item.code || [...drafts.values()].some(code => code !== item.code);
  return { root, edited: () => edited() || runs > 0 || !!memo.value.trim(),
    dirty: () => (outputs.size < steps.length && edited()) || !!memo.value.trim(),
    refresh: sandbox.refresh, stop: sandbox.stop, dispose: sandbox.dispose };
}

function buildInlinePractice(item, completed, explain, confirmed, saveCheck) {
  const intro = document.createDocumentFragment();
  const note = el('p', practiceNote(item, confirmed
    ? '確認済みの印はこのブラウザに保存します。コード・出力・メモはページを開いている間だけ保持します。'
    : '作業はページを開いている間だけ保持します。'), 'muted');
  intro.append(note, el('p', item.task));
  addPracticeTips(intro, item, explain);
  const root = el('div', '', 'practice-body');
  const steps = practiceSteps(item);
  const pastRuns = el('details', '', 'practice-history');
  const history = el('div', '', 'practice-log');
  pastRuns.append(el('summary', '実行履歴'), history);
  pastRuns.hidden = true;
  const notes = el('details', '', 'practice-notes');
  const reflection = el('label', '振り返りメモ（任意）');
  const memo = el('textarea');
  memo.rows = 2;
  reflection.append(memo);
  const compareRuns = ['py46-2', 'py51-1', 'py52-1', 'py53-1'].includes(item.id);
  if (compareRuns) notes.append(el('summary', '振り返りメモ'), reflection);
  else notes.append(el('summary', '解説・振り返り'), el('p', item.why), reflection);
  notes.hidden = true;

  if (confirmed && steps.length)
    return buildGuidedChecks(item, steps, completed, pastRuns, history, notes, memo, intro, confirmed, saveCheck, note);

  const checks = el('ol', '', 'practice-steps');
  const states = steps.map(step => {
    const row = el('li');
    const state = el('strong', '未確認', 'status-text');
    row.append(el('span', step.label), state);
    checks.append(row);
    return state;
  });
  const results = el('section', '', 'practice-results');
  const progress = el('p', '', 'status-text');
  progress.setAttribute('role', 'status');
  results.append(el('h3', '手順と確認状況'), progress, checks);
  if (!steps.length) progress.textContent = '確認条件を取得できませんでした。ページを読み込み直してください。';
  else progress.textContent = '確認済み 0 / ' + steps.length;

  const area = el('div');
  const passed = new Set();
  let runs = 0;
  const sandbox = createSandbox(area, { code: item.code, inline: true, onFinish: result => {
    if (result.outcome !== 'success' || result.truncated) return;
    appendTrial(history, result, ++runs);
    pastRuns.hidden = false;
    if (!steps.length || result.code !== sandbox.getCode()) return;
    const matching = steps.filter(step => matchesPracticeStep(step, result));
    const step = matching.find(candidate => !passed.has(candidate));
    if (step) {
      passed.add(step);
      const state = states[steps.indexOf(step)];
      state.textContent = '✓ 確認済み';
      state.dataset.tone = 'success';
      if (passed.size === steps.length) {
        if (item.id === 'py34-3') showKeyComparison(results, result, item);
        else notes.hidden = false;
        completed();
      }
    }
    progress.textContent = '確認済み ' + passed.size + ' / ' + steps.length +
      (matching.length ? '' : '　手順の入力や出力を確かめましょう。');
  } });
  root.append(intro, ...(!steps.length && item.compare ? [el('p', item.compare)] : []), area, results, pastRuns, notes);
  return {
    root,
    edited: () => sandbox.getCode() !== item.code || runs > 0 || !!memo.value.trim(),
    dirty: () => ((steps.length === 0 || passed.size < steps.length) && sandbox.getCode() !== item.code) || !!memo.value.trim(),
    refresh: sandbox.refresh,
    stop: sandbox.stop,
    dispose: sandbox.dispose
  };
}

function buildReviewPractice(item, completed) {
  const root = el('div', '', 'practice-body');
  const intro = el('p', '約' + item.minutes + '分　／　提出なし・閉じると入力内容は消えます。', 'muted');
  const first = el('label', item.predict);
  const guess = el('textarea');
  guess.rows = 2;
  guess.placeholder = '予想を書こう。外れても大丈夫です。';
  first.append(guess);

  const play = el('section');
  const area = el('div');
  const history = el('div', '', 'practice-log');
  const reference = el('pre', item.code, 'practice-sample');
  let sandbox, runs = 0, done = false;
  const start = button('予想を残して試す', () => {
    if (!guess.value.trim()) { guess.focus(); return; }
    guess.readOnly = true;
    reference.remove();
    start.remove();
    play.hidden = false;
    sandbox = createSandbox(area, { code: item.code, onFinish: result => {
      if (result.outcome !== 'success') return;
      appendTrial(history, result, ++runs);
      check.hidden = false;
    } });
    sandbox.focus();
  });
  start.className = 'primary';
  play.hidden = true;
  play.append(el('h3', '② 実行して比較しよう'), el('p', item.compare), area, history);

  const check = el('section');
  check.hidden = true;
  const field = el('fieldset');
  field.append(el('legend', item.question));
  const feedback = el('p');
  feedback.setAttribute('role', 'status');
  const reflection = el('label', '④ 予想と比べて、どこで違いが生まれましたか？');
  const reason = el('textarea');
  reason.rows = 2;
  reason.placeholder = '根拠になった行や値を一つ挙げよう。';
  reflection.append(reason);
  reflection.hidden = true;
  for (const [index, text] of item.choices.entries()) {
    const label = el('label');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'practice-' + item.id;
    radio.value = String(index);
    label.append(radio, document.createTextNode(text));
    field.append(label);
  }
  const status = el('p');
  status.setAttribute('role', 'status');
  const finish = button('振り返りを終える', () => {
    if (!reason.value.trim()) { reason.focus(); return; }
    done = true;
    reason.readOnly = true;
    finish.hidden = true;
    status.textContent = '確認済み';
    completed();
  });
  finish.hidden = true;
  const reveal = button('答え合わせ', () => {
    const choice = field.querySelector('input:checked');
    if (!choice) {
      feedback.textContent = '選択肢を一つ選んでください。';
      return;
    }
    feedback.textContent = (Number(choice.value) === item.answer ? '正解です。' : 'もう一度比べてみましょう。') +
      '　答えは「' + item.choices[item.answer] + '」。' + item.why;
    reveal.hidden = true;
    for (const option of field.querySelectorAll('input')) option.disabled = true;
    reflection.hidden = finish.hidden = false;
    reason.focus();
  });
  check.append(el('h3', '③ 結果を確かめよう'), field, reveal, feedback, reflection, finish, status);
  root.append(intro, el('p', item.task), el('h3', '① 結果を予想しよう'), reference, first, start, play, check);
  return {
    root,
    dirty: () => !done && !!guess.value.trim(),
    refresh: () => sandbox?.refresh(),
    stop: () => sandbox?.stop(),
    dispose: () => sandbox?.dispose()
  };
}

export class CourseActivities {
  constructor(course) {
    this.course = course;
    this.workspaces = new Map();
    this.useWorkspace(null);
    this.publicReading = new Map();
  }

  items() {
    return unitPractice(this.course.unit, this.course.host.practice(), this.course.host.quizzes());
  }

  status(item) {
    const checked = this.practiceChecks(item);
    const total = item.questions?.length ?? item.steps?.length;
    const complete = this.finished.has(item.id) || (checked?.size > 0 && checked.size === total);
    return ['例題', item.optional === true ? '任意' : '', complete ? '確認済み' : '未確認'].filter(Boolean).join('・');
  }

  practiceChecks(item) {
    const guided = guidedIds.has(item.id) && item.questions === undefined;
    if (!guided && (item.kind !== 'example' || !Array.isArray(item.questions))) return undefined;
    const records = item.access === 'lesson' ? this.workspaces.get(this.scope).reading : this.publicReading;
    if (!records.has(item.id)) {
      const checked = new Set();
      const steps = guided ? practiceSteps(item) : practiceQuestions(item);
      for (const [index] of steps.entries()) {
        if (this.course.host.readingCheck(item, index)) checked.add(index);
      }
      records.set(item.id, checked);
    }
    return records.get(item.id);
  }

  hasUnsaved() {
    return [...this.workspaces.values()].some(({ inline }) => [...inline.values()].some(work => work.dirty?.())) ||
      !!this.review?.work.dirty();
  }

  useWorkspace(scope) {
    this.leaveInline();
    if (!this.workspaces.has(scope)) this.workspaces.set(scope, { inline: new Map(), finished: new Set(), reading: new Map() });
    this.scope = scope;
    const { inline, finished } = this.workspaces.get(scope);
    this.inline = inline;
    this.finished = finished;
  }

  suspend() {
    this.leaveInline();
    const review = this.review;
    this.review = null;
    review?.dialog.close();
    const reviews = $('course-quiz-reviews');
    reviews.hidden = true;
    reviews.replaceChildren();
  }

  dispose() {
    this.suspend();
    for (const { inline } of this.workspaces.values()) {
      for (const work of inline.values()) work.dispose?.();
    }
    this.workspaces.clear();
  }

  showInline(item) {
    this.leaveInline();
    if (!this.inline.has(item.id)) {
      const completed = () => {
        this.finished.add(item.id);
        for (const button of $('question-list').querySelectorAll('[data-practice]')) {
          if (button.dataset.practice === item.id) button.querySelector('.question-item-state').textContent = this.status(item);
        }
      };
      const checked = this.practiceChecks(item);
      const saveCheck = checked ? index => this.course.host.readingCheck(item, index, true) : undefined;
      const work = item.questions === undefined ? buildInlinePractice(item, completed, this.course.host.explainCode, checked, saveCheck)
        : buildReadingPractice(item, completed, checked, saveCheck);
      this.inline.set(item.id, work);
    }
    const work = this.current = this.inline.get(item.id);
    $('course-practice-title').textContent = item.title;
    const content = $('course-practice-content');
    content.replaceChildren(work.root);
    const previous = this.scope === null ? null : this.workspaces.get(null);
    const saved = previous?.inline?.get(item.id);
    if (saved?.edited?.()) {
      const restore = button('接続前の作業を引き継ぐ', () => {
        if (this.current !== work) return;
        if (work.edited?.() && !confirm('このアカウントで開いている例題の作業を、接続前の作業に置き換えますか？')) return;
        this.leaveInline();
        work.dispose?.();
        previous.inline.delete(item.id);
        if (previous.finished.delete(item.id)) this.finished.add(item.id);
        else this.finished.delete(item.id);
        this.inline.set(item.id, saved);
        this.showInline(item);
        $('course-practice-title').focus();
      });
      const actions = el('div', '', 'practice-restore');
      actions.append(el('p', 'このタブに学校アカウントへ接続する前の作業が残っています。'), restore);
      content.prepend(actions);
    }
    $('course-practice').hidden = false;
    work.refresh?.();
    for (const action of $('question-list').querySelectorAll('[data-practice]')) {
      if (action.dataset.practice === item.id) action.querySelector('.question-item-state').textContent = this.status(item);
    }
  }

  leaveInline() {
    if (!this.current) return;
    this.current.stop?.();
    this.current = null;
    $('course-practice').hidden = true;
    $('course-practice-title').textContent = '';
    $('course-practice-content').replaceChildren();
  }

  renderReviews(tab, view) {
    const reviewList = $('course-quiz-reviews');
    const afterQuiz = view === 'quiz';
    const extraReview = !this.course.unit.quizzes.length && tab === 'lesson' && view === 'question';
    const items = afterQuiz || extraReview ? this.items().filter(item => item.kind === 'review' && !item.locked) : [];
    const actions = items.map(item => {
      const label = (afterQuiz ? '確認テストの復習' : '復習') + '　' + item.title;
      const action = button((this.finished.has(item.id) ? '確認済み　' : '') + label,
        event => this.openReview(item, event.currentTarget, label));
      action.setAttribute('aria-haspopup', 'dialog');
      return action;
    });
    reviewList.replaceChildren(...actions);
    reviewList.hidden = !actions.length;
  }

  openReview(item, opener, label) {
    const dialog = el('dialog', '', 'practice-dialog');
    const heading = el('h2', item.title);
    heading.id = 'practice-heading';
    dialog.setAttribute('aria-labelledby', heading.id);
    const head = el('div', '', 'practice-heading');
    const dismiss = () => {
      if (!work.dirty() || confirm('練習用のコードやメモは閉じると消えます。閉じますか？')) dialog.close();
    };
    const work = buildReviewPractice(item, () => {
      this.finished.add(item.id);
      opener.textContent = '確認済み　' + label;
      dialog.close();
    });
    head.append(heading, button('閉じる', dismiss));
    dialog.append(head, work.root);
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('close', () => {
      work.dispose();
      dialog.remove();
      if (this.review?.dialog === dialog) this.review = null;
    }, { once: true });
    this.review = { dialog, work };
    document.body.append(dialog);
    this.course.host.openDialog(dialog);
  }
}
