import { previousExerciseSet } from './production-test.mjs?v=search-1227';
import { questionKey } from './core.mjs';
import { codeHash } from './cloud.mjs?v=20261215-py21-live1';

const id = () => crypto.randomUUID().replaceAll('-', '');
const isId = value => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
const byTime = (a,b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id);
const byScore = (a,b) => b.score - a.score || byTime(a,b);
const invalid = () => new Error('採点履歴を照合できません。控えを残しているので、再接続してください。');
// 同じ設問・教材版で明示された旧採点だけ、未送信の再試行と履歴の照会に使える。
const matchesPolicy = (policy, hash) => typeof hash === 'string' &&
  (policy?.policyHash === hash || policy?.codeRules?.previousHash === hash || policy?.study?.compatiblePolicyHashes?.includes(hash));
const hasPoints = policy => policy?.checks.some(check => check.points > 0);
export const gradedQuestions = (set, client) => set.questions.filter(q => q.kind !== 'observation' && hasPoints(client.policy(q)));

export function gradeSummary(rows, q, policy) {
  const attempts = rows.filter(row => questionKey(row) === questionKey(q)).sort(byTime);
  // 旧基準の得点率は分母が変わり得る。新基準の答案があればその中で最高点を選ぶ。
  // 旧採点だけの設問は従来どおり提出できる。★と未提出の履歴は両方を保持する。
  const current = attempts.filter(row => !policy?.codeRules || row.policyHash === policy.policyHash);
  const previousBest = policy?.codeRules && attempts.filter(row => row.policyHash !== policy.policyHash).sort(byScore)[0];
  const best = current.sort(byScore)[0] ?? previousBest;
  const pending = attempts.filter(row => !row.submitted).map(row => row.id).sort();
  return { attempts, best, previousBest, pending, stars: attempts.reduce((n, row) => Math.max(n, row.starEarned), 0) };
}

export function planSubmission(set, client, rows) {
  const items = gradedQuestions(set, client).map(q => ({ q, ...gradeSummary(rows, q, client.policy(q)) }));
  return { setId:set.setId, items, targets:items.filter(item => item.pending.length),
    earned:items.reduce((sum, {best}) => sum + (best?.earned ?? 0), 0),
    total:items.reduce((sum, {best,q}) => sum + (best && !client.policy(q).codeRules
      ? best.total : client.policy(q).checks.reduce((n,c) => n+c.points,0)), 0) };
}

// One immutable key per press. Remove the local retry copy only after the same account's
// signed personal journal has acknowledged it. No submit is triggered by a reconnect.
export class ExerciseGrades {
  constructor(client, active) {
    this.client = client;
    this.active = active;
    this.sets = new Map(client.session.catalog.sets.map(set => [set.setId, set]));
    this.rows = new Map();
    this.loading = new Map();
    this.issues = new Map();
    this.prefix = 'exercise-grade.v1.' + client.session.stage.subject + '.';
  }
  check() {
    if (!this.active()) throw new Error('接続先が変わりました。元の学校アカウントで確認してください。');
  }
  summary(q) { return gradeSummary(this.rows.get(q.setId) ?? [], q, this.client.policy(q)); }
  async rpc(setId, op, fields = {}) {
    this.check();
    const { scopeId, actorKey } = this.client.session;
    const edition = this.client.session.stage.legacyExercises ? {legacy:true} : {};
    // 更新前から開いている画面の旧版Cと、新版Cの採点履歴を区別する。
    if (setId === 'py11c' && !edition.legacy && this.client.policy(this.sets.get(setId).questions[0])?.integerExpression) {
      edition.expressionC = true;
    }
    const result = await this.client.call('exerciseGrades', {scopeId, setId, op, ...edition, ...fields});
    this.check();
    if (op !== 'submit' && (result?.scopeId !== scopeId || result.actorKey !== actorKey || result.setId !== setId)) throw invalid();
    return result;
  }
  async record(q, ref, raw) {
    const answer = await this.client.payload(raw);
    this.check();
    const storage = this.client.storage;
    const key = this.prefix + q.setId + '.' + answer.requestId;
    const body = JSON.stringify({answer, workVersion:ref.version});
    try {
      storage.setItem(key, body);
      if (storage.getItem(key) !== body) throw invalid();
    } catch {
      throw new Error('採点の控えを保存できません。ブラウザの空き容量を確認してください。');
    }
    return this.sync(q.setId);
  }
  async flush(setId) {
    const {storage} = this.client;
    const questions = this.sets.get(setId).questions;
    const sources = [...new Set([setId, ...questions.map(previousExerciseSet).filter(Boolean)])];
    for (const key of storage.keys()) {
      const source = sources.find(id => key.startsWith(this.prefix + id + '.'));
      if (!source) continue;
      const body = storage.getItem(key);
      const {answer, workVersion} = JSON.parse(body);
      if (!isId(answer?.requestId) || key !== this.prefix + source + '.' + answer.requestId ||
          answer.scopeId !== this.client.session.scopeId) throw invalid();
      const q = questions.find(q => questionKey(q) === questionKey(answer));
      if (source !== setId && (!q || previousExerciseSet(q) !== source)) continue;
      // Keep other editions' unsent attempts in their original workspace.
      if (!q || !matchesPolicy(this.client.policy(q), answer.policyHash)) continue;
      const result = await this.rpc(setId, 'grade', {answer, workVersion});
      if (result.id !== answer.requestId || storage.getItem(key) !== body) throw invalid();
      storage.removeItem(key);
    }
  }
  async load(setId) {
    await this.flush(setId);
    const {rows} = await this.rpc(setId, 'list');
    const seen = new Set();
    if (!Array.isArray(rows)) throw invalid();
    for (const row of rows) {
      const q = this.sets.get(setId).questions.find(q => questionKey(q) === questionKey(row));
      if (!q || !isId(row.id) || seen.has(row.id) || !matchesPolicy(this.client.policy(q), row.policyHash) ||
          !Number.isFinite(row.score) || row.score < 0 || row.score > 1 || !Number.isFinite(row.earned) ||
          !Number.isFinite(row.total) || row.earned < 0 || row.total < row.earned || typeof row.submitted !== 'boolean' ||
          !Number.isInteger(row.starEarned) || row.starEarned < 0 || row.starEarned > row.starTotal ||
          !Array.isArray(row.checks) || !Number.isFinite(Date.parse(row.at))) throw invalid();
      seen.add(row.id);
    }
    this.issues.delete(setId);
    this.rows.set(setId,rows);
    return planSubmission(this.sets.get(setId),this.client,rows);
  }
  sync(setId, reuse = false) {
    if (reuse && this.loading.has(setId)) return this.loading.get(setId);
    const task = this.client.locked(() => this.load(setId)).catch(error => {
      this.issues.set(setId, '採点履歴の同期を確認できません。セットの提出前に再取得します。');
      throw error;
    }).finally(() => {
      if (this.loading.get(setId) === task) this.loading.delete(setId);
    });
    this.loading.set(setId,task);
    return task;
  }
  async submit(plan, accepted) {
    return this.client.locked(async () => {
      const batchId = id(), failed = [];
      for (const {q,best,pending} of plan.targets) {
        this.check();
        try {
          const raw = await this.rpc(plan.setId, 'submit', {batchId, ids:pending, bestId:best.id,
            questionId:q.questionId, version:q.version});
          const result = await this.client.accept(raw,q);
          const batch = raw.receipt?.gradeBatch;
          if (!result.receipt || batch?.bestId !== best.id || JSON.stringify(batch.ids) !== JSON.stringify(pending)) throw invalid();
          this.check();
          for (const row of this.rows.get(plan.setId)) if (pending.includes(row.id)) row.submitted = true;
          accepted(q,result);
        } catch (error) {
          failed.push({q,error});
          if (['account_mismatch','binding_expired','disconnected','permission_denied'].includes(error.code)) throw error;
        }
      }
      return failed;
    });
  }
}

export async function matchesGrade(row, entry) {
  return !!row && row.inputHash === await codeHash(JSON.stringify([entry.code,entry.stdin]));
}
