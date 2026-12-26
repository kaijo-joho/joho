import { CloudError, GoogleBridge, bridgeURL } from './cloud.mjs?v=20261215-py21-live1';
import { validateConnection } from './tools-store.mjs?v=20261215-py21-live1';

const protocol = 'pythoneditor-production-test-rpc-v1';
const distKind = 'python-test-dist';
const storeKind = 'python-test-store';
const channel = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
const resumeKey = 'joho.pythoneditor.production-test.connection.v1';
const connectionLifetime = 60 * 60 * 1000;
export const productionTestExpiryMessage = '接続から60分が経過しました。学校アカウントへ再接続してください。';

export function productionTestLoginLinks(config, origin) {
  return [bridgeURL(config, origin, channel(), { kind: distKind }),
    bridgeURL({enabled:config.enabled, bridgeURL:config.storeURL}, origin, channel(), { kind: storeKind })];
}

export class ProductionTestBridge {
  constructor(config, unit, makeBridge = (configuration, options) => new GoogleBridge(configuration, options)) {
    const options = { protocol, title: '本番前検証の学校アカウント接続' };
    this.unit = unit;
    this.storeURL = config.storeURL;
    this.distribution = makeBridge(config, { ...options, kind: distKind });
    this.store = makeBridge({ enabled:config.enabled, bridgeURL:config.storeURL }, { ...options, kind: storeKind });
    this.generation = 0;
  }
  get confirmedGrade() {
    // 配付先と保存先で本人確認が完了した接続の学年だけを参照する。
    return Date.now() < this.expiresAt ? this.authorization?.grade : undefined;
  }
  readResume(onExpired) {
    let expired = false;
    try {
      const value = JSON.parse(sessionStorage.getItem(resumeKey));
      const now = Date.now();
      if (typeof value?.actorKey === 'string' && /^[a-f0-9]{64}$/.test(value.actorKey) &&
          typeof value.scopeId === 'string' && /^[a-f0-9]{32}$/.test(value.scopeId) &&
          Number.isSafeInteger(value.expiresAt) && value.expiresAt > 0 && value.expiresAt <= now + connectionLifetime) {
        if (now < value.expiresAt) return value;
        expired = true;
      }
    } catch {}
    this.forgetResume();
    if (expired) onExpired?.();
    return null;
  }
  remember(session) {
    // 同じタブで本人確認を再開するための情報だけを残す。
    try {
      sessionStorage.setItem(resumeKey, JSON.stringify({
        actorKey:session.actorKey, scopeId:session.scopeId, expiresAt:this.expiresAt
      }));
    } catch {}
  }
  forgetResume() {
    try { sessionStorage.removeItem(resumeKey); } catch {}
  }
  checkExpiry() {
    if (Date.now() >= this.expiresAt)
      throw new CloudError('binding_expired', productionTestExpiryMessage);
  }
  async connect({ resume } = {}) {
    this.dispose();
    const generation = this.generation;
    this.expiresAt = resume?.expiresAt ?? Date.now() + connectionLifetime;
    const checkCurrent = () => {
      if (generation !== this.generation) throw new CloudError('disconnected', '検証接続を終了しました。');
      this.checkExpiry();
    };
    try {
      checkCurrent();
      const grant = await this.distribution.connect({ subject:this.unit.id });
      checkCurrent();
      const connection = validateConnection(grant?.connection);
      if (grant.subject !== this.unit.id || !/^[a-f0-9]{32}$/.test(grant.scopeId || '') ||
          !Number.isInteger(grant.grade) || grant.grade < 0 || grant.grade > 6 || connection.storeURL !== this.storeURL)
        throw new CloudError('account_mismatch', '配付用と保存用の検証接続を確認できません。');
      if (resume && (connection.actorKey !== resume.actorKey || grant.scopeId !== resume.scopeId))
        throw new CloudError('account_mismatch', 'このタブの接続を引き継げませんでした。使用する学校アカウントへ接続してください。');
      this.distribution.dispose();
      const authorization = { subject:this.unit.id, grade:grant.grade, binding:connection.binding };
      const body = {};
      if (this.legacyExercises) body.legacyExercises = true;
      else if (this.unit.exercises?.includes(this.unit.id + 'c')) {
        body.exerciseC = true;
        if (/^py1[123]$/.test(this.unit.id) && this.unit.exercises.includes(this.unit.id + 'a')) body.introExerciseAB = true;
      }
      if (this.unit.id === 'py11' && (body.introExerciseAB || body.legacyExercises)) {
        body.exerciseArchive = true;
        body.expressionC = true;
      }
      const session = await this.store.connect({ authorization, body });
      checkCurrent();
      if (session?.actorKey !== connection.actorKey || session.scopeId !== grant.scopeId || session.stage?.subject !== this.unit.id ||
          session.store?.connection?.spreadsheetId !== connection.spreadsheetId ||
          session.store?.connection?.binding !== connection.binding || session.store?.connection?.storeURL !== this.storeURL)
        throw new CloudError('account_mismatch', '配付用と保存用で、同じ学校アカウントと保存先を確認できません。');
      this.authorization = authorization;
      return session;
    } catch (error) {
      if (generation === this.generation) this.dispose();
      throw error;
    }
  }
  async call(action, input, actorKey) {
    if (!this.authorization) throw new CloudError('disconnected', '学校アカウントへ接続してください。');
    this.checkExpiry();
    return this.store.call(action, { authorization:this.authorization, body:input }, actorKey);
  }
  dispose() {
    this.generation++;
    this.authorization = null;
    this.expiresAt = 0;
    this.distribution.dispose();
    this.store.dispose();
  }
}
