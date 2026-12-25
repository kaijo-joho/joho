const databaseName = 'joho.pythoneditor.consultations.v1';
const storeName = 'conversations';
const tabKey = databaseName + '.tab';
const tabOwnerKey = tabKey + '.owner';
const tabNameMarker = '\njoho-pythoneditor-consultation:';
const week = 7 * 24 * 60 * 60 * 1000;
const speakers = new Set(['senpai', 'desk', 'student']);
const uuid = /^[0-9a-f-]{36}$/;
const receiptPattern = /^[0-9]{13}-[0-9a-f]{32}$/;
const ownerKey = /^(?:[0-9a-f]{32}\.[0-9a-f]{64})?$/;

function claimTabHistory() {
  const storage = window.sessionStorage;
  const marker = window.name.lastIndexOf(tabNameMarker);
  const nameOwner = marker < 0 ? '' : window.name.slice(marker + tabNameMarker.length);
  const storedOwner = storage.getItem(tabOwnerKey);
  if (uuid.test(nameOwner) && nameOwner === storedOwner) return storage;

  // 同じオリジンへの再読み込みや単元移動では、タブの名前を引き継ぐ。
  // openerのある新規タブにはsessionStorageが複製されるので、そのコピーを取り除く。
  const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  if (storedOwner || window.opener && !reload) storage.removeItem(tabKey);
  const owner = crypto.randomUUID();
  const name = uuid.test(nameOwner) ? window.name.slice(0, marker) : window.name;
  window.name = name + tabNameMarker + owner;
  storage.setItem(tabOwnerKey, owner);
  return storage;
}

function strings(record, ...keys) {
  return keys.every(key => typeof record[key] === 'string');
}

function validBlock(block) {
  if (!block || typeof block !== 'object') return false;
  switch (block.kind) {
    case 'text':
    case 'heading':
    case 'code': return strings(block, 'text');
    case 'list': return typeof block.numbered === 'boolean' && Array.isArray(block.items) && block.items.every(item => typeof item === 'string');
    case 'snapshot': return strings(block, 'label', 'code', 'resultLabel', 'evidence');
    default: return false;
  }
}

function validKeyboardSelection(selection) {
  return selection === undefined || selection && (
    typeof selection.symbol === 'string' && Array.from(selection.symbol).length === 1 ||
    typeof selection.key === 'string' && /^key(?:[0-9]|_[a-z_]+)$/.test(selection.key)
  );
}

function validConversation(conversation, owner, now) {
  const removed = conversation?.removedMessageIds;
  return conversation?.owner === owner && strings(conversation, 'id', 'unit', 'title', 'label') && uuid.test(conversation.id) &&
    Number.isSafeInteger(conversation.startedAt) && conversation.startedAt > now - week && conversation.startedAt <= now + 60000 &&
    (removed === undefined || Array.isArray(removed) && removed.every(id => typeof id === 'string' && uuid.test(id))) &&
    Array.isArray(conversation.messages) && (conversation.messages.length > 0 || removed?.length > 0) &&
    conversation.messages.every(message => message && uuid.test(message.id) && speakers.has(message.speaker) &&
      (message.receipt === undefined || receiptPattern.test(message.receipt)) &&
      validKeyboardSelection(message.keyboard) &&
      Array.isArray(message.blocks) && message.blocks.length > 0 && message.blocks.every(validBlock));
}

export function mergeConversation(saved, opened) {
  if (!saved) return opened;
  const removed = new Set([...(saved.removedMessageIds ?? []), ...(opened.removedMessageIds ?? [])]);
  const messages = new Map(saved.messages.map(message => [message.id, message]));
  for (const message of opened.messages) {
    const previous = messages.get(message.id);
    // 照会で確定した回答が、別タブの受付待ちに戻らないようにする。
    if (message.receipt && previous && !previous.receipt) continue;
    messages.set(message.id, message);
  }
  for (const id of removed) messages.delete(id);
  const merged = { ...opened, messages: [...messages.values()] };
  if (removed.size) merged.removedMessageIds = [...removed];
  return merged;
}

export class CourseChatArchive {
  constructor({ now = Date.now } = {}) {
    this.now = now;
    this.missing = new Map();
    try { this.tabStorage = claimTabHistory(); } catch {}
  }

  open() {
    if (!this.database) {
      const forget = () => { if (this.database === opening) this.database = null; };
      const opening = new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => {
          const store = request.result.createObjectStore(storeName, { keyPath: ['owner', 'id'] });
          store.createIndex('owner', 'owner');
          store.createIndex('startedAt', 'startedAt');
        };
        request.onerror = request.onblocked = () => reject(new Error('相談履歴のブラウザ保存領域を開けません。'));
        request.onsuccess = () => {
          const database = request.result;
          if (this.database !== opening) { database.close(); return; }
          database.onclose = forget;
          database.onversionchange = () => { database.close(); forget(); };
          resolve(database);
        };
      }).catch(error => { forget(); throw error; });
      this.database = opening;
    }
    return this.database;
  }

  async transact(apply) {
    const opening = this.open();
    const database = await opening;
    let tx;
    try {
      tx = database.transaction(storeName, 'readwrite');
    } catch (error) {
      if (error.name === 'InvalidStateError' && this.database === opening) this.database = null;
      throw error;
    }
    return new Promise((resolve, reject) => {
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('相談履歴のブラウザ保存を確認できません。'));
      try {
        const store = tx.objectStore(storeName);
        store.index('startedAt').openKeyCursor(IDBKeyRange.upperBound(this.now() - week)).onsuccess = ({ target }) => {
          const cursor = target.result;
          if (cursor) { store.delete(cursor.primaryKey); cursor.continue(); }
        };
        apply(store, value => { result = value; });
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  }

  tabConversations() {
    this.tabStorage ??= claimTabHistory();
    const value = JSON.parse(this.tabStorage.getItem(tabKey) || '[]');
    if (!Array.isArray(value)) throw new Error('このタブの相談履歴を読み取れません。');
    return value.filter(entry => validConversation(entry, '', this.now()));
  }

  async save(conversation) {
    const owner = conversation.owner;
    if (!ownerKey.test(owner) || !validConversation(conversation, owner, this.now())) return;
    const snapshot = structuredClone(conversation);
    this.missing.set(snapshot.id, snapshot);
    if (owner) {
      await this.transact(store => {
        store.get([owner, snapshot.id]).onsuccess = ({ target }) => {
          const previous = target.result;
          store.put(validConversation(previous, owner, this.now()) ? mergeConversation(previous, snapshot) : snapshot);
        };
      });
    } else {
      const records = new Map(this.tabConversations().map(entry => [entry.id, entry]));
      records.set(snapshot.id, mergeConversation(records.get(snapshot.id), snapshot));
      this.tabStorage.setItem(tabKey, JSON.stringify([...records.values()]));
    }
    if (this.missing.get(snapshot.id) === snapshot) this.missing.delete(snapshot.id);
  }

  async list(owner) {
    if (!ownerKey.test(owner)) return { conversations: [], failed: false };
    let saved = [], failed = false;
    try {
      saved = owner
        ? await this.transact((store, done) => {
          store.index('owner').getAll(owner).onsuccess = ({ target }) => done(target.result);
        })
        : this.tabConversations();
    } catch {
      failed = true;
    }
    const now = this.now();
    const records = new Map(saved.filter(entry => validConversation(entry, owner, now)).map(entry => [entry.id, entry]));
    for (const [id, entry] of this.missing) {
      if (entry.startedAt <= now - week) this.missing.delete(id);
      else if (entry.owner === owner) records.set(id, mergeConversation(records.get(id), entry));
    }
    return {
      failed,
      conversations: [...records.values()].filter(entry => entry.messages.length).sort((a, b) => b.startedAt - a.startedAt)
    };
  }

  async resolveReceipts(owner, updates) {
    if (!owner || !ownerKey.test(owner) || !updates.size) return [];
    return this.transact((store, done) => {
      store.index('owner').getAll(owner).onsuccess = ({ target }) => {
        const changes = [];
        for (const entry of target.result) {
          if (!validConversation(entry, owner, this.now())) continue;
          const replies = [];
          entry.messages = entry.messages.map(message => {
            const blocks = updates.get(message.receipt);
            if (!blocks) return message;
            const reply = { id: message.id, speaker: message.speaker, blocks };
            replies.push(reply);
            return reply;
          });
          if (!replies.length) continue;
          store.put(entry);
          changes.push({ id: entry.id, replies });
        }
        done(changes);
      };
    });
  }

  unsaved(owner) {
    return [...this.missing.values()].filter(conversation => conversation.owner === owner);
  }
}
