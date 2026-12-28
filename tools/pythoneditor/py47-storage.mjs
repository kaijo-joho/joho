// 実験とケース専用。学習記録・作業版とは別の既存キーを使い、外部には送らない。
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 別の設問なら両方を残す。同じ設問で両者が異なる回答に変えたときだけ選択を求める。
export function mergeAnswer(base, local, other, title, labels, resolve) {
  if (same(local, base)) return other;
  if (same(other, base) || same(local, other)) return local;
  if (!local || !other) return local ?? other;
  if (local.choice === other.choice) return { ...local, checked: local.checked || other.checked };
  return resolve({ title, local: labels[local.choice], other: labels[other.choice] }) ? local : other;
}

// 書き替える前に控えを読み戻す。容量不足なら正本には触れない。
function backup(storage, key, raw) {
  const prefix = key + '.backup.';
  let n = 1;
  for (;;) {
    const slot = prefix + n++;
    const old = storage.getItem(slot);
    if (old === raw) return;
    if (old !== null) continue;
    storage.setItem(slot, raw);
    if (storage.getItem(slot) !== raw) throw Error('backup failed');
    return;
  }
}

export function activityStore({ key, name, read, merge, getStorage = () => window.localStorage,
  session = () => window.sessionStorage, locks = globalThis.window?.navigator?.locks }) {
  const pendingKey = key + '.pending';
  let raw, base = read(null).value, value = base;
  let dirty = false, writing = false, error = '', repair = '', conflict = null;
  const listeners = new Set();
  const unreadable = name + 'を読み込めません。保存済みの記録は上書きしません。';
  const failed = name + 'を保存できませんでした。空き容量やブラウザの設定を確認してください。';
  function cache() {
    try {
      if (dirty) session?.().setItem(pendingKey, JSON.stringify({ base, value }));
      else session?.().removeItem(pendingKey);
    } catch { /* タブの控えも使えない場合はメモリに保持し、離脱を警告する。 */ }
  }
  try {
    raw = getStorage().getItem(key);
    const loaded = read(raw);
    base = value = loaded.value;
    repair = loaded.repair;
  } catch { raw = undefined; error = unreadable; }
  // 同じタブで再読み込みしても、保存未完了分は明示的な再試行まで確定しない。
  try {
    const pending = session?.().getItem(pendingKey);
    if (pending) {
      const draft = JSON.parse(pending);
      const prior = read(JSON.stringify(draft.base)), current = read(JSON.stringify(draft.value));
      if (!same(current.value, value)) {
        base = prior.value;
        value = current.value;
        raw = undefined;
        dirty = true;
        error = '前回の未保存の操作を復元しました。保存を再試行してください。';
      } else cache();
    }
  } catch { /* ブラウザに保存済みの記録はそのまま利用できる。 */ }

  function commit(decision) {
    let storage, latest;
    try {
      storage = getStorage();
      latest = storage.getItem(key);
    } catch { error = unreadable; return; }
    let candidate = value, needsBackup = repair;
    if (latest !== raw) {
      let saved;
      try { saved = read(latest); } catch { error = unreadable; return; }
      needsBackup = saved.repair;
      const conflicts = [];
      candidate = merge(base, value, saved.value, detail => {
        conflicts.push(detail);
        return decision?.local;
      });
      if (conflicts.length && (!decision || decision.latest !== latest || decision.value !== value)) {
        conflict = { latest, value, conflicts };
        error = '別のタブで同じ設問の回答が変わりました。両方の控えを残して、使う回答を選んでください。';
        return;
      }
      if (conflicts.length) {
        backup(storage, key, JSON.stringify(value));
        needsBackup = true;
      }
    }
    const next = JSON.stringify(candidate);
    if (needsBackup && latest !== null && next !== latest) backup(storage, key, latest);
    if (storage.getItem(key) !== latest) throw Error('changed before write');
    if (next !== latest) storage.setItem(key, next);
    if (storage.getItem(key) !== next) throw Error('save not verified');
    base = value = candidate;
    raw = next;
    dirty = false;
    error = repair = '';
    conflict = null;
    cache();
  }
  function save(decision) {
    if (writing || !dirty) return;
    writing = true;
    let handled, merged = false;
    function write() {
      handled = value;
      commit(decision);
      merged = !dirty && handled !== value;
    }
    const finish = () => {
      writing = false;
      // ロック解放通知の直前にも次の操作が届くことがある。
      if (dirty && handled && handled !== value) save();
      else if (dirty) cache();
      for (const notify of listeners) notify(merged);
    };
    const failure = () => { error = failed; };
    // ロック取得までの間に入力が増えた場合も、最後の状態を1回だけ書き込む。
    try {
      if (locks?.request) {
        cache();
        locks.request(key, write).catch(failure).finally(finish);
        return;
      }
      write();
    } catch { failure(); }
    finish();
  }
  return {
    key, get: () => value, previous: () => base, exists: () => raw != null,
    change(next) {
      value = next;
      dirty = true;
      conflict = null;
      if (writing) cache();
      else save();
    },
    unsaved: () => dirty,
    warning: () => error || repair || '',
    conflict: () => conflict?.conflicts,
    retryable: () => dirty && !writing && !conflict,
    retry: () => save(),
    resolve: local => { if (conflict) save({ ...conflict, local }); },
    subscribe: listener => listeners.add(listener)
  };
}
