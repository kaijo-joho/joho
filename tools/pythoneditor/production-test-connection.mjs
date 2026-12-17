import { CloudError, GoogleBridge, bridgeURL } from './cloud.mjs?v=20261215-py21-live1';
import { validateConnection } from './tools-store.mjs?v=20261215-py21-live1';

const protocol = 'pythoneditor-production-test-rpc-v1';
const distKind = 'python-test-dist';
const storeKind = 'python-test-store';
const channel = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');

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
  async connect() {
    this.dispose();
    const generation = this.generation;
    try {
      const grant = await this.distribution.connect({ subject:this.unit.id });
      const connection = validateConnection(grant?.connection);
      if (grant.subject !== this.unit.id || !/^[a-f0-9]{32}$/.test(grant.scopeId || '') ||
          !Number.isInteger(grant.grade) || grant.grade < 0 || grant.grade > 6 || connection.storeURL !== this.storeURL)
        throw new CloudError('account_mismatch', '配付用と保存用の検証接続を確認できません。');
      if (generation !== this.generation) throw new CloudError('disconnected', '検証接続を終了しました。');
      this.distribution.dispose();
      const authorization = { subject:this.unit.id, grade:grant.grade, binding:connection.binding };
      const session = await this.store.connect({ authorization, body:{} });
      if (generation !== this.generation) throw new CloudError('disconnected', '検証接続を終了しました。');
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
  call(action, input, actorKey) {
    if (!this.authorization) return Promise.reject(new CloudError('disconnected', '学校アカウントへ接続してください。'));
    return this.store.call(action, { authorization:this.authorization, body:input }, actorKey);
  }
  dispose() {
    this.generation++;
    this.authorization = null;
    this.distribution.dispose();
    this.store.dispose();
  }
}
