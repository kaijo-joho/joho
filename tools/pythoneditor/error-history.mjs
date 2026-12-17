// 実行時のコードと分類だけを、本人・単元別のブラウザ領域に保持する。
const DATABASE = 'joho.pythoneditor.error-history.v1';
const STORES = 'runs';
const WAITING = 'waiting', SAVED = 'saved', LOCAL = 'local';
const BATCH_SIZE = 12, MAX_BATCH_BYTES = 1350000;
const SYNC_INTERVAL = 600000;

export class ErrorHistoryStore {
  async open() {
    if (!this.database) {
      this.database = new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => {
          const store = request.result.createObjectStore(STORES, { keyPath: ['workspace', 'runId'] });
          store.createIndex(WAITING, ['workspace', 'state']);
        };
        request.onerror = request.onblocked = () => reject(new Error('エラー記録のブラウザ保存領域を開けません。'));
        request.onsuccess = () => {
          const database = request.result;
          database.onversionchange = () => { database.close(); this.database = null; };
          resolve(database);
        };
      }).catch(error => { this.database = null; throw error; });
    }
    return this.database;
  }

  async transact(mode, apply) {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(STORES, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('エラー記録をブラウザに保存できません。'));
      try { apply(tx.objectStore(STORES), value => { result = value; }); }
      catch (error) { tx.abort(); reject(error); }
    });
  }

  record(workspace, run, school) {
    return this.transact('readwrite', table => {
      table.add({ workspace, runId: run.runId, state: school ? WAITING : LOCAL, run });
    });
  }

  review(workspace, runId) {
    return this.transact('readwrite', table => {
      table.get([workspace, runId]).onsuccess = ({ target }) => {
        const entry = target.result;
        if (!entry || entry.run.reviewed) return;
        entry.run.reviewed = true;
        if (entry.state === SAVED) entry.state = WAITING;
        table.put(entry);
      };
    });
  }

  async batch(workspace) {
    const rows = await this.transact('readonly', (table, done) => {
      table.index(WAITING).getAll([workspace, WAITING], BATCH_SIZE).onsuccess = ({ target }) => done(target.result);
    });
    const encoder = new TextEncoder(), runs = [];
    let bytes = 0;
    for (const { run } of rows) {
      bytes += encoder.encode(JSON.stringify(run)).length + 1;
      if (bytes > MAX_BATCH_BYTES && runs.length) break;
      runs.push(run);
    }
    return runs;
  }

  confirm(workspace, runs) {
    return this.transact('readwrite', table => {
      for (const sent of runs) {
        table.get([workspace, sent.runId]).onsuccess = ({ target }) => {
          const entry = target.result;
          // 送信中に開いたヒントは、古い応答で保存済みにしない。
          if (entry?.state === WAITING && entry.run.reviewed === sent.reviewed) {
            entry.state = SAVED;
            table.put(entry);
          }
        };
      }
    });
  }
}

export class ErrorHistorySync {
  constructor(store, workspace, endpoint, notify, failed) {
    Object.assign(this, { store, workspace, endpoint, notify, failed });
    this.active = null;
    this.timer = null;
    this.closed = false;
  }

  schedule() {
    if (this.closed || this.timer !== null) return;
    this.timer = setTimeout(() => { void this.flush(); }, SYNC_INTERVAL);
  }

  async sendPending() {
    let saved = 0;
    while (!this.closed) {
      const runs = await this.store.batch(this.workspace);
      if (this.closed) break;
      if (!runs.length) {
        if (saved) this.notify('エラー記録を個人のクラウド保存先に保存しました。');
        return true;
      }
      this.notify('エラー記録を個人のクラウド保存先に保存しています…');
      const { scopeId } = this.endpoint.session;
      const receipt = await this.endpoint.call('saveErrorHistory', { scopeId, runs });
      if (receipt?.scopeId !== scopeId || !Array.isArray(receipt.runIds) ||
          receipt.runIds.length !== runs.length || runs.some((run, index) => receipt.runIds[index] !== run.runId))
        throw new Error('エラー記録の保存結果を照合できません。');
      await this.store.confirm(this.workspace, runs);
      saved += runs.length;
    }
    return false;
  }

  flush() {
    if (this.closed) return Promise.resolve(false);
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.active) this.active = this.sendPending().catch(error => {
      if (!this.closed) {
        this.notify('エラー記録のクラウド保存を確認できません。再接続または手動保存で再試行できます。');
        this.failed(error);
        this.schedule();
      }
      return false;
    }).finally(() => { this.active = null; });
    return this.active;
  }

  dispose() {
    this.closed = true;
    clearTimeout(this.timer);
    this.timer = null;
  }
}
