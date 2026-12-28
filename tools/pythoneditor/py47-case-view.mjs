import { bindCheckKeys, allowCheckPreview } from './course-practice-checks.mjs?v=ranges-1228';
import { el, button } from './py47-elements.mjs?v=py47-lab3-1228';
import { barGroup, explain } from './py47-report.mjs?v=py47-access-1229';
import { numbers } from './py47-experiments.mjs?v=py47-access-1229';

const format = n => n.toLocaleString('ja-JP');

// 必要な個数だけを計算する。範囲が大きい場合も代表の箱だけで示す。
function boxDiagram(part, prefix = '') {
  const group = el('div', 'bar-group');
  group.append(el('strong', '', prefix + '0点から最高点までに必要な箱'));
  const row = el('div', 'case-values');
  row.setAttribute('aria-hidden', 'true');
  const ticks = part.max === 9 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 1, 2, '…', part.max - 1, part.max];
  for (const n of ticks) row.append(el('span', n === '…' ? 'ellipsis' : '', n === '…' ? n : format(n) + '点'));
  group.append(row, el('p', 'task', format(part.max) + ' ＋ 1 ＝ ' + format(part.boxes) +
    ' 個。' + (part.boxes <= part.limit ? '上限の200個に収まります。' : '上限の200個を超えます。')));
  return group;
}
function evidence(part, max, prefix = '') {
  if (part.boxes) return boxDiagram(part, prefix);
  const result = barGroup(prefix + part.metric, part.runs[0].config.methods, part.counts, max);
  result.append(el('p', 'hint', part.detail));
  return result;
}

export function caseView(root, study, record, replay, notify) {
  const uid = 'py47-case-' + study.id;
  root.classList.add('p47-case');
  root.dataset.lab = 'case';
  root.setAttribute('aria-label', study.title);
  const tabs = el('div', 'checks'), panel = el('div', 'case-panel');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', '条件と理由');
  panel.setAttribute('role', 'tabpanel');
  panel.id = uid;
  if (study.input) {
    const input = el('div', 'case-values');
    input.append(el('strong', '', study.caption));
    for (const n of study.input) input.append(el('span', '', n));
    root.append(input);
  }
  root.append(el('p', 'task', study.rule), tabs, panel);
  const titles = [...study.trials.map(t => t.title), '理由を考える'];
  let index = record.selected();
  if (!allowCheckPreview && !record.available(index)) index = titles.findIndex((_, i) => !record.answer(i).done);
  function update() {
    [...tabs.children].forEach((tab, i) => {
      const done = record.answer(i).done;
      tab.textContent = numbers[i] + ' ' + titles[i] + (done ? ' ✓' : ' ○');
      tab.dataset.done = String(done);
      tab.setAttribute('aria-selected', String(i === index));
      tab.setAttribute('aria-label', numbers[i] + titles[i] + (done ? ' 確認済み' : ' 未確認'));
      tab.disabled = !allowCheckPreview && !record.available(i);
      tab.tabIndex = i === index ? 0 : -1;
    });
    notify();
  }
  function open(i, initial = false) {
    if (!allowCheckPreview && !record.available(i)) return;
    index = i;
    if (!initial) record.select(i);
    const trial = study.trials[i], part = trial ?? study.reason;
    const box = el('fieldset', 'reflection-question');
    const feedback = el('div', 'discussion'), results = el('div', 'case-results'), actions = el('div', 'case-actions');
    feedback.setAttribute('role', 'status');
    const example = el('div', 'case-sample');
    const submit = button('解答を確認', () => {
      record.confirm(i);
      display();
      update();
      results.focus({ preventScroll: true });
      results.scrollIntoView({ block: 'nearest' });
    }, 'next');
    function display() {
      const { choice, checked, done } = record.answer(i);
      submit.disabled = choice === null || checked;
      results.hidden = !checked;
      feedback.replaceChildren();
      actions.replaceChildren();
      example.replaceChildren();
      if (!checked) return;
      const correct = choice === part.answer;
      const verdict = trial
        ? (correct ? '予想どおりです。' : '予想と比べてみよう。') + ' この条件では' + study.methods[part.answer] + 'です。'
        : correct ? '正解です。'
        : done ? '前に正解済みです。今回は、2つの条件をもう一度見比べてみましょう。'
        : '2つの条件を見直して、もう一度選んでみましょう。';
      explain(feedback, correct, verdict, part.explain);
      if (trial) {
        actions.append(button(numbers[i + 1] + ' ' + titles[i + 1] + 'へ', () => open(i + 1), 'next'));
        for (const { config } of trial.runs ?? []) {
          const label = config.mode === 'search' ? '番号' + config.target : '同じ配列';
          actions.append(button(label + 'で自由実験', () => replay(config)));
        }
      } else if (correct) {
        if (study.example) example.append(boxDiagram(study.example));
        if (record.progress() === titles.length) actions.append(el('strong', 'case-done', 'このケースは確認済みです。'));
      }
    }
    box.append(el('legend', '', part.question));
    for (const [k, text] of (part.choices ?? study.methods).entries()) {
      const label = el('label'), input = el('input');
      input.type = 'radio';
      input.name = uid + '-' + i;
      input.value = k;
      input.checked = record.answer(i).choice === k;
      input.onchange = () => {
        record.choose(i, k);
        display();
        update();
      };
      label.append(input, el('span', '', text));
      box.append(label);
    }
    box.append(submit);
    panel.replaceChildren();
    panel.setAttribute('aria-labelledby', tabs.children[i].id);
    if (trial) panel.append(el('p', 'hint', 'まず予想を選び、「解答を確認」で結果と比べます。予想が外れても次へ進めます。'));
    else {
      const recap = el('div', 'case-recap');
      // 同時に示すグラフは、上下で同じ回数が同じ長さになるようにする。
      const visible = study.trials.filter((_, j) => record.answer(j).done);
      const max = Math.max(1, ...visible.flatMap(t => t.counts ?? []));
      for (const [j, t] of study.trials.entries()) {
        if (!record.answer(j).done) continue;
        const prefix = numbers[j] + ' ' + (study.id === 'search' ? t.title + 'ときの' : '');
        recap.append(evidence(t, max, prefix));
      }
      panel.append(recap, el('p', 'hint', '最後に理由を選びます。一度正解すると、別の理由を試しても③の✓は残ります。'));
    }
    results.tabIndex = -1;
    results.setAttribute('role', 'group');
    results.setAttribute('aria-label', '確認結果');
    if (trial) results.append(evidence(trial));
    results.append(feedback, example, actions);
    panel.append(box, results);
    display();
    update();
    if (!initial) {
      tabs.children[i].focus({ preventScroll: true });
      tabs.scrollIntoView({ block: 'start' });
    }
  }
  titles.forEach((title, i) => {
    const tab = button(title, () => open(i));
    tab.id = uid + '-' + i;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', uid);
    tabs.append(tab);
  });
  bindCheckKeys(tabs);
  root.append(el('p', 'hint', '解答と確認状況はこのブラウザに保存します。★や提出・採点の対象にはなりません。'));
  record.subscribe(merged => { if (merged) open(index, true); });
  open(index, true);
  return { pause() {}, show: update };
}
