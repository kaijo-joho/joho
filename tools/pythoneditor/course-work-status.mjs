const cloudLabels = {
  loading: ['確認中', 'info'],
  waiting: ['保存待ち', 'info'],
  saving: ['保存中', 'info'],
  saved: ['保存済み', 'success'],
  retry: ['通信確認・再試行', 'warning'],
  conflict: ['続きの選択が必要', 'warning'],
  auth: ['再接続が必要', 'warning'],
  error: ['保存を確認', 'error'],
  disconnected: ['接続が必要', 'info'],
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

export function renderWorkStatus(row, states) {
  for (const value of row.querySelectorAll('[data-work-state]')) {
    const [text, tone = ''] = states[value.dataset.workState] ?? [];
    value.parentElement.hidden = !text;
    if (text && value.textContent !== text) value.textContent = text;
    if (value.parentElement.dataset.tone !== tone) value.parentElement.dataset.tone = tone;
  }
  row.hidden = !Object.values(states).some(Boolean);
}
