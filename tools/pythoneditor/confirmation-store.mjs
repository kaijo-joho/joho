import { normalizeTrial, refKey } from './confirmation.mjs?v=course-checks-1231';

// 学習用の試行記録。正式得点・提出状態・認証情報は保存しない。
export const LEGACY_CONFIRMATION_STORAGE_KEY = 'joho.pythoneditor.confirmations.v1';
export const CONFIRMATION_STORAGE_KEY = 'joho.pythoneditor.confirmations.v2';
const BACKUP_PREFIX = 'joho.pythoneditor.confirmations.backup.v1.';
export const JOURNAL_LIMITS = Object.freeze({ trials: 1000, responses: 2000, bytes: 4 * 1024 * 1024 });
const idPattern = /^[A-Za-z][A-Za-z0-9_.-]{0,119}$/;
const trialIdPattern = /^[A-Za-z0-9_.-]{1,120}$/;
const workIdPattern = /^(?:first|[a-f0-9]{32})$/;
const workTrialPrefix = 'trial-work-';
function trialForWork(trial, workId) {
  return workId === undefined || trial.id.startsWith(workTrialPrefix + workId + '-') ||
    workId === 'first' && !trial.id.startsWith(workTrialPrefix);
}
const clone = value => JSON.parse(JSON.stringify(value));
const empty = () => ({ schema: 1, trials: [], responses: {} });
const fail = (code, message) => Object.assign(new Error(message), { code });
async function codeHash(code) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function object(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some(key => !keys.includes(key)))
    throw fail('journal_invalid', `${label}の形式を確認してください。元の記録は保持しています。`);
}
function key(value) {
  if (typeof value !== 'string' || value.split('/').length !== 2 || !value.split('/').every(part => idPattern.test(part)))
    throw fail('journal_invalid', '確認問題のID・版を確認してください。');
  return value;
}
function response(value) {
  object(value, ['answer', 'selections'], '確認問題の回答');
  const result = {};
  if (Object.hasOwn(value, 'answer')) {
    if (!(typeof value.answer === 'string' && value.answer.length <= 20000 || typeof value.answer === 'number' && Number.isFinite(value.answer)))
      throw fail('journal_invalid', '確認問題の回答が長すぎるか、形式が対応していません。');
    result.answer = value.answer;
  }
  if (Object.hasOwn(value, 'selections')) {
    object(value.selections, Object.keys(value.selections || {}), '比較する試行');
    const entries = Object.entries(value.selections);
    if (entries.length > 100 || entries.some(([condition, trialId]) => !idPattern.test(condition) || typeof trialId !== 'string' || !trialIdPattern.test(trialId)))
      throw fail('journal_invalid', '比較する条件・試行のIDを確認してください。');
    result.selections = Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
  }
  return result;
}
function withinLimits(journal) {
  if (journal.trials.length > JOURNAL_LIMITS.trials || Object.keys(journal.responses).length > JOURNAL_LIMITS.responses ||
      new TextEncoder().encode(JSON.stringify(journal)).byteLength > JOURNAL_LIMITS.bytes)
    throw fail('journal_limit', '試行記録の保存上限に達しました。以前の記録は削除していません。ファイルへ保存してから教員へ相談してください。');
  return journal;
}

// ローカルファイルの取込みにも使う、公開形式の厳格な検査。
export function validateJournal(raw) {
  object(raw, ['schema', 'trials', 'responses'], '試行記録');
  if (raw.schema !== 1 || !Array.isArray(raw.trials)) throw fail('journal_invalid', 'この試行記録の形式は対応していません。');
  object(raw.responses, Object.keys(raw.responses || {}), '確認問題の回答一覧');
  withinLimits(raw);
  const ids = new Set();
  const trials = raw.trials.map(value => {
    const trial = normalizeTrial(value);
    if (!trialIdPattern.test(trial.id) || ids.has(trial.id)) throw fail('journal_invalid', '試行のIDが不正、または重複しています。');
    ids.add(trial.id);
    return trial;
  });
  const responses = Object.fromEntries(Object.entries(raw.responses).map(([questionKey, value]) => [key(questionKey), response(value)]));
  for (const value of Object.values(responses)) {
    if (Object.values(value.selections || {}).some(id => !ids.has(id)))
      throw fail('journal_invalid', '比較に指定した試行が記録内にありません。元の記録は保持しています。');
  }
  return withinLimits({ schema: 1, trials, responses });
}

export function mergeJournals(current, incoming) {
  const trials = new Map(current.trials.map(trial => [trial.id, trial]));
  for (const trial of incoming.trials) {
    if (trials.has(trial.id) && JSON.stringify(trials.get(trial.id)) !== JSON.stringify(trial))
      throw fail('journal_conflict', '同じ試行IDに異なる内容があります。両方の記録を保持し、取り込みを中止しました。');
    if (!trials.has(trial.id)) trials.set(trial.id, trial);
  }
  const responses = { ...current.responses };
  for (const [questionKey, value] of Object.entries(incoming.responses)) {
    if (Object.hasOwn(responses, questionKey) && JSON.stringify(responses[questionKey]) !== JSON.stringify(value))
      throw fail('journal_conflict', '同じ確認問題に異なる回答があります。両方の記録を保持し、取り込みを中止しました。');
    responses[questionKey] = value;
  }
  return withinLimits({ schema: 1, trials: [...trials.values()], responses });
}

export function py21TrialVersion(version) {
  return /^py21-pilot-v[0-9]+$/.test(version);
}

export function selectJournalVersions(journal, includesVersion) {
  return {
    schema: journal.schema,
    trials: journal.trials.filter(trial => includesVersion(trial.source.version)),
    responses: Object.fromEntries(Object.entries(journal.responses).filter(([key]) => includesVersion(key.split('/', 1)[0])))
  };
}

// Nodeでの合成試験用。ブラウザでは同一originのWeb Locksで別タブも排他する。
const testQueues = new WeakMap();
function nodeLocks(storage) {
  return { request: async (_name, fn) => {
    const previous = testQueues.get(storage) || Promise.resolve(); let release;
    const next = new Promise(resolve => { release = resolve; }); testQueues.set(storage, next);
    await previous.catch(() => {});
    try { return await fn(); } finally { release(); }
  } };
}

export class ConfirmationStore {
  constructor(storage, options = {}) {
    const prefix = options.keyPrefix || '';
    this.storageKey = prefix + CONFIRMATION_STORAGE_KEY;
    this.legacyKey = prefix + LEGACY_CONFIRMATION_STORAGE_KEY;
    this.backupPrefix = prefix + BACKUP_PREFIX;
    this.lastError = null;
    this.includesVersion = options.includesVersion;
    this.pending = new Set(); this.listeners = new Set();
    this.journal = empty();
    this.baseline = empty();
    try { this.storage = storage === undefined ? globalThis.localStorage : storage; }
    catch { this.storage = null; this.lastError = fail('storage', 'ブラウザ保存を使用できません。試行記録はこの画面内に保持します。'); }
    this.locks = Object.hasOwn(options, 'locks') ? options.locks : typeof window === 'undefined' && this.storage
      ? nodeLocks(this.storage) : globalThis.navigator?.locks;
    try {
      const { journal } = this.readStored();
      this.journal = journal;
      this.baseline = clone(journal);
    } catch (error) { this.lastError = error; }
  }
  snapshot() { return clone(this.journal); }
  hasUnpersistedChanges() {
    const { trials, responses } = this.journal;
    const saved = this.baseline;
    if (trials.length !== saved.trials.length || Object.keys(responses).length !== Object.keys(saved.responses).length) return true;
    const savedTrials = new Map(saved.trials.map(trial => [trial.id, trial]));
    const differs = (current, before) => JSON.stringify(current) !== JSON.stringify(before);
    return trials.some(trial => differs(trial, savedTrials.get(trial.id))) ||
      Object.entries(responses).some(([key, answer]) => differs(answer, saved.responses[key]));
  }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  notify() { for (const listener of this.listeners) listener(); }
  track(task) {
    this.pending.add(task);
    task.then(() => { this.pending.delete(task); this.notify(); }, () => { this.pending.delete(task); this.notify(); });
    return task;
  }
  async idle() { while (this.pending.size) await Promise.allSettled([...this.pending]); }
  trials(refs, { workId } = {}) {
    if (!Array.isArray(refs)) throw fail('journal_invalid', '参照するコードの問題ID・版を確認してください。');
    const keys = new Set(refs.map(ref => key(refKey(ref))));
    return clone(this.journal.trials.filter(trial => keys.has(refKey(trial.source)) && trialForWork(trial, workId)));
  }
  response(questionKey) { return clone(this.journal.responses[key(questionKey)] ?? null); }
  savedAnswer(questionKey) { return this.baseline.responses[key(questionKey)]?.answer; }
  recordState(keys, refs, saved = this.baseline) {
    const sourceKeys = new Set(refs.map(refKey));
    const trials = this.journal.trials.filter(trial => sourceKeys.has(refKey(trial.source)));
    const responses = keys.map(key => this.journal.responses[key]);
    if (!trials.length && !responses.some(Boolean)) return 'new';
    const previousTrials = new Map(saved.trials.filter(trial => sourceKeys.has(refKey(trial.source))).map(trial => [trial.id, trial]));
    return trials.length === previousTrials.size &&
      trials.every(trial => JSON.stringify(trial) === JSON.stringify(previousTrials.get(trial.id))) &&
      responses.every((response, index) => JSON.stringify(response) === JSON.stringify(saved.responses[keys[index]]))
      ? 'saved' : 'waiting';
  }
  legacySnapshot() {
    const raw = this.storage?.getItem(this.legacyKey);
    return raw == null ? null : this.scopedJournal(JSON.parse(raw));
  }
  scopedJournal(raw) {
    const journal = validateJournal(raw);
    return this.includesVersion ? validateJournal(selectJournalVersions(journal, this.includesVersion)) : journal;
  }
  readStored() {
    if (!this.storage || typeof this.storage.getItem !== 'function' || typeof this.storage.setItem !== 'function')
      throw fail('storage', 'ブラウザ保存を使用できません。試行記録はこの画面内に保持します。');
    let raw;
    try {
      raw = this.storage.getItem(this.storageKey);
      if (raw === null) raw = this.storage.getItem(this.legacyKey);
    }
    catch { throw fail('storage', 'ブラウザ保存を読み取れません。試行記録はこの画面内に保持しています。'); }
    if (raw === null) return { journal: empty(), raw };
    try {
      const full = validateJournal(JSON.parse(raw));
      if (!this.includesVersion) return { journal: full, raw };
      const journal = validateJournal(selectJournalVersions(full, this.includesVersion));
      return { journal, raw, otherVersions: selectJournalVersions(full, version => !this.includesVersion(version)) };
    }
    catch { throw fail('storage_invalid', 'ブラウザ内の試行記録を確認できません。元の記録を上書きせず、この画面内に保持します。'); }
  }
  // 別タブで増えた試行を取り込み、回答の変更だけは共通の読込時点から比較する。
  reconcile(candidate, stored) {
    const responses = {};
    for (const questionKey of new Set([...Object.keys(candidate.responses), ...Object.keys(stored.responses)])) {
      const local = candidate.responses[questionKey], remote = stored.responses[questionKey], base = this.baseline.responses[questionKey];
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      if (local === undefined) responses[questionKey] = remote;
      else if (remote === undefined) responses[questionKey] = local;
      else if (same(local, remote)) responses[questionKey] = local;
      else if (same(local, base)) responses[questionKey] = remote;
      else if (same(remote, base)) responses[questionKey] = local;
      else throw fail('journal_conflict', '別のタブで確認問題の回答が変更されました。両方の内容を保持し、保存を止めました。');
    }
    // 回答は上で解決済み。試行自体は同IDの内容が異なれば拒否する。
    const merged = mergeJournals({ ...candidate, responses: {} }, { ...stored, responses: {} });
    merged.responses = Object.fromEntries(Object.entries(responses).filter(([, value]) => value !== undefined));
    return withinLimits(merged);
  }
  commit(candidate, options = {}) { return this.track(this.commitAsync(candidate, options)); }
  async commitAsync(candidate, options = {}) {
    candidate = this.scopedJournal(candidate);
    if (!this.storage) return this.commitLocked(candidate, options);
    if (!this.locks?.request) {
      this.journal = candidate;
      this.lastError = fail('storage_lock', 'ブラウザの排他保存を使用できません。確認記録はこの画面内に保持しています。クラウドまたはファイルへ保存してください。');
      return this.snapshot();
    }
    return this.locks.request(this.storageKey, () => this.commitLocked(candidate, options));
  }
  // storageイベントで別タブの追加を反映する。イベントを往復させないよう再保存しない。
  refresh() {
    return this.track((async () => {
      const read = () => {
        try {
          const { journal } = this.readStored();
          this.journal = this.reconcile(this.journal, journal); this.baseline = clone(journal);
          if (JSON.stringify(this.journal) === JSON.stringify(journal)) this.lastError = null;
          else this.lastError ||= fail('storage_pending', 'この画面内にブラウザ未保存の確認記録があります。クラウドまたはファイルへ保存してください。');
        } catch (error) { this.lastError = error; }
        return this.snapshot();
      };
      return this.locks?.request ? this.locks.request(this.storageKey, read) : read();
    })());
  }
  backups({ onError } = {}) {
    if (!this.storage) return [];
    const values = [];
    for (let index = 0; index < this.storage.length; index++) {
      const name = this.storage.key(index); if (!name?.startsWith(this.backupPrefix)) continue;
      try {
        const value = JSON.parse(this.storage.getItem(name));
        if (typeof value.reason !== 'string' || !Number.isFinite(Date.parse(value.at))) throw fail('storage_invalid', '確認記録の控えを読み取れません。元の控えは保持しています。');
        values.push({ id: name, ...value, journal: this.scopedJournal(value.journal) });
      } catch (error) {
        if (!onError) throw error;
        onError(error);
      }
    }
    return values.sort((a, b) => b.at.localeCompare(a.at));
  }
  backup(reason, raw = this.snapshot()) {
    const value = { reason, at: new Date().toISOString(), journal: this.scopedJournal(raw) };
    const name = this.backupPrefix + crypto.randomUUID();
    try {
      const serialized = JSON.stringify(value); this.storage.setItem(name, serialized);
      if (this.storage.getItem(name) !== serialized) throw new Error();
    } catch { throw fail('storage_backup', '確認記録の控えを保存できません。現在の内容は変更していません。ファイルへ保存してから教員へ相談してください。'); }
    return name;
  }
  // クラウド読込開始後の編集は置換しない。変更する回答の元内容を先に控える。
  adoptRemote(raw, { expectedLocal, isCurrent = () => true } = {}) {
    const incoming = this.scopedJournal(raw), expected = this.scopedJournal(expectedLocal);
    return this.track((async () => {
      if (!this.locks?.request) throw fail('storage_lock', '安全に取り込むための排他保存を使用できません。元の内容は保持しています。');
      return this.locks.request(this.storageKey, () => {
        if (!isCurrent()) throw fail('journal_changed', '接続先が変更されたため取り込みを中止しました。現在の記録は保持しています。');
        const stored = this.readStored(), current = this.reconcile(this.journal, stored.journal);
        const responses = { ...current.responses }; let replacing = false;
        for (const [name, value] of Object.entries(incoming.responses)) {
          if (JSON.stringify(expected.responses[name]) === JSON.stringify(value)) continue;
          if (JSON.stringify(current.responses[name]) !== JSON.stringify(expected.responses[name]) && JSON.stringify(current.responses[name]) !== JSON.stringify(value))
            throw fail('journal_changed', '取得中に回答が変更されました。現在の回答を保持しています。もう一度同期してください。');
          replacing ||= current.responses[name] !== undefined && JSON.stringify(current.responses[name]) !== JSON.stringify(value);
          responses[name] = value;
        }
        const merged = mergeJournals({ ...current, responses: {} }, { ...incoming, responses: {} }); merged.responses = responses;
        validateJournal(merged);
        if (replacing) this.backup('クラウドの回答を取り込む前', current);
        if (!isCurrent()) throw fail('journal_changed', '接続先が変更されたため取り込みを中止しました。現在の記録は保持しています。');
        this.journal = current; this.baseline = clone(stored.journal);
        const result = this.commitLocked(merged);
        if (this.lastError) throw this.lastError;
        return result;
      });
    })());
  }
  commitLocked(candidate, { keepOnConflict = false } = {}) {
    candidate = validateJournal(candidate);
    let stored;
    try { stored = this.readStored(); }
    catch (error) { this.journal = candidate; this.lastError = error; return this.snapshot(); }
    // 競合なら、この操作前のメモリ内容と別タブの保存をどちらも変えない。
    try { candidate = this.reconcile(candidate, stored.journal); }
    catch (error) {
      if (!keepOnConflict) throw error;
      this.journal = candidate;
      this.lastError = error;
      return this.snapshot();
    }
    this.journal = candidate;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const latest = this.readStored();
        if (latest.raw !== stored.raw) {
          candidate = this.reconcile(candidate, latest.journal);
          this.journal = candidate;
          stored = latest;
          continue;
        }
        const serialized = JSON.stringify(stored.otherVersions ? mergeJournals(stored.otherVersions, candidate) : candidate);
        this.storage.setItem(this.storageKey, serialized);
        const readback = this.readStored();
        if (readback.raw !== serialized) {
          candidate = this.reconcile(candidate, readback.journal);
          this.journal = candidate;
          stored = readback;
          continue;
        }
        this.baseline = clone(candidate);
        this.lastError = null;
        return this.snapshot();
      } catch (error) {
        this.lastError = error.code ? error : fail('storage', 'ブラウザへ試行記録を保存できません。この画面内には保持しています。ファイルへ保存してください。');
        return this.snapshot();
      }
    }
    this.lastError = fail('storage_changed', '別のタブによる更新が続いています。記録をこの画面内に保持し、保存を止めました。');
    return this.snapshot();
  }
  record(input, options) { return this.track(this.recordAsync(input, options)); }
  async recordAsync(input, { workId } = {}) {
    try {
      object(input, ['schema', 'source', 'code', 'inputs', 'stdout', 'stderr', 'outcome', 'truncated', 'at', 'observed'], '実行記録');
      // 呼出し後の問題切替・コード編集に影響されない実行開始時の写しを使う。
      const captured = clone(input);
      if (captured.schema !== undefined && captured.schema !== 1) throw fail('journal_invalid', 'この実行記録の形式は対応していません。');
      if (typeof captured.code !== 'string' || captured.code.length > 200000) throw fail('journal_invalid', '記録するコードの形式・長さを確認してください。');
      if (workId !== undefined && !workIdPattern.test(workId))
        throw fail('journal_invalid', '試行を記録する作業版を確認してください。');
      // 試行の参照先には教材版を残す。作業版は既存形式の試行IDで識別する。
      const prefix = workId === undefined ? 'trial-' : workTrialPrefix + workId + '-';
      const trial = normalizeTrial({ ...captured, schema: 1, id: prefix + globalThis.crypto.randomUUID(),
        codeHash: await codeHash(captured.code), at: captured.at ?? new Date().toISOString() });
      await this.commit({ ...this.journal, trials: [...this.journal.trials, trial] }, { keepOnConflict: true });
      return clone(trial);
    } catch (error) { this.lastError = error; throw error; }
  }
  async setResponse(questionKey, value) {
    try {
      const responses = { ...this.journal.responses, [key(questionKey)]: response(value) };
      return await this.commit({ ...this.journal, responses });
    } catch (error) { this.lastError = error; throw error; }
  }
  updateResponse(questionKey, update) {
    const name = key(questionKey);
    return this.track((async () => {
      if (!this.locks?.request) throw fail('storage_lock', 'ブラウザで安全に保存できません。回答はこの画面に残しています。');
      return this.locks.request(this.storageKey, () => {
        const stored = this.readStored().journal;
        const current = this.reconcile(this.journal, stored);
        const before = stored.responses[name] ?? null;
        const next = update(clone(before));
        const value = next === null ? null : response(next);
        this.baseline = clone(stored);
        if (JSON.stringify(value) === JSON.stringify(before)) {
          this.journal = current;
          return clone(value);
        }
        const responses = { ...current.responses };
        if (value === null) delete responses[name];
        else responses[name] = value;
        try {
          this.commitLocked(this.scopedJournal({ ...current, responses }));
          if (this.lastError) throw this.lastError;
        } catch (error) {
          this.journal = current;
          throw error;
        }
        return clone(this.journal.responses[name] ?? null);
      });
    })());
  }
  async restore(raw, { merge = true } = {}) {
    try {
      if (merge !== true) throw fail('journal_restore', '既存の試行記録を破棄する取込みには対応していません。');
      return await this.commit(mergeJournals(this.journal, this.scopedJournal(raw)));
    } catch (error) { this.lastError = error; throw error; }
  }
}
