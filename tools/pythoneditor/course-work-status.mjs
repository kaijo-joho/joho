const cloudLabels = {
  loading: ['確認中', 'info'],
  waiting: ['保存待ち', 'info'],
  saving: ['保存中', 'info'],
  saved: ['保存済み', 'success'],
  retry: ['通信確認・再試行', 'warning'],
  conflict: ['続きの選択が必要', 'warning'],
  auth: ['再接続が必要', 'warning'],
  error: ['保存を確認', 'error'],
  disconnected: ['接続が必要', 'info', 'offline'],
  new: ['未保存']
};

export function cloudWorkStatus(state) {
  return cloudLabels[state] ?? cloudLabels.new;
}

export function journalCloudState(sync, recorded, matches) {
  if (!sync || ['loading', 'disconnected', 'auth'].includes(sync.status)) return sync?.status ?? 'loading';
  if (sync.status === 'conflict') return 'conflict';
  if (!recorded) return 'new';
  if (matches) return 'saved';
  return ['saving', 'retry', 'error'].includes(sync.status) ? sync.status : 'waiting';
}

export function setWorkTooltip(target, text) {
  if (target.dataset.tip === text) return;
  target.dataset.tip = text;
  // 保存の完了など、ヒントを開いたまま状態が変わったときも表示を更新する。
  const tooltip = document.getElementById(target.getAttribute('aria-describedby'));
  if (!tooltip?.matches('.joho-tip.show')) return;
  tooltip.textContent = text;
  const bounds = tooltip.getBoundingClientRect();
  if (bounds.right > innerWidth - 4) tooltip.style.left = Math.max(4, innerWidth - bounds.width - 4) + 'px';
  if (bounds.bottom > innerHeight - 4) tooltip.style.top = Math.max(4, target.getBoundingClientRect().top - bounds.height - 6) + 'px';
}

export function renderWorkStatus(row, states) {
  for (const value of row.querySelectorAll('[data-work-state]')) {
    const [text, tone = '', mark = tone === 'info' ? 'pending' : tone || 'idle'] = states[value.dataset.workState] ?? [];
    const group = value.parentElement;
    group.hidden = !text;
    if (group.dataset.tone !== tone) group.dataset.tone = tone;
    if (!text) continue;
    const label = value.querySelector('[data-work-label]') ?? value;
    const icon = value.querySelector('.course-state-icon');
    const description = icon ? group.querySelector('dt').textContent + '　' + text : text;
    if (label.textContent !== description) label.textContent = description;
    if (icon) {
      setWorkTooltip(icon, description);
      if (icon.getAttribute('aria-label') !== description) icon.setAttribute('aria-label', description);
      const symbol = icon.querySelector('[data-work-mark]');
      const href = 'step-icons.svg?v=20261221-step-icons#' + mark;
      if (symbol.getAttribute('href') !== href) symbol.setAttribute('href', href);
    }
  }
  row.hidden = !Object.values(states).some(Boolean);
}
