// サーチ・ソートの手順は、図を閉じたり見直したりしても同じリストを使う。
export function createProcedure(content) {
  const details = document.createElement('details');
  details.className = 'flow-procedure';
  details.open = true;
  const summary = document.createElement('summary');
  const label = document.createElement('strong');
  label.textContent = '手順';
  summary.append(label);
  details.append(summary, content);
  return details;
}

export function procedureLabel(numbers, title) {
  return '手順' + numbers.map(n => '①②③④⑤⑥'[n - 1]).join('〜') + '　' + title;
}

export function highlightProcedure(procedure, label, active) {
  for (const item of procedure.querySelectorAll('[data-flow-active]')) {
    item.removeAttribute('data-flow-active');
    item.removeAttribute('aria-current');
  }
  const items = procedure.querySelectorAll(':scope > ol > li');
  const current = active && items[active.numbers[0] - 1];
  label.hidden = !current;
  label.textContent = current ? active.label : '';
  if (!current) return;
  current.setAttribute('aria-current', 'step');
  for (const n of active.numbers) items[n - 1]?.setAttribute('data-flow-active', '');
  if (active.part) {
    const part = current.querySelectorAll(':scope > ol > li')[active.part - 1];
    part?.setAttribute('data-flow-active', '');
    part?.setAttribute('aria-current', 'step');
  }
}
