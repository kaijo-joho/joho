import { questionKey } from './core.mjs';
import { ExerciseSetPanel } from './exercise-set-ui.mjs?v=course-checks-1231';
import { CloudError, GoogleBridge, bridgeURL, codeHash, submissionText, confirmationSubmission } from './cloud.mjs?v=20261215-py21-live1';
import { ToolsDraftPanel, verifyDraftConnection } from './tools-store-ui.mjs?v=20261220-work-history-fixes';
import { TrialClient, TrialStorage, canRecoverLegacyTrial, validateTrialSession, TRIAL_PROTOCOL, TRIAL_KIND } from './trial.mjs?v=course-checks-1231';
import { authErrors, retryErrors } from './tools-store.mjs?v=20261220-work-history-fixes';
import { trialConfig } from './trial-config.mjs?v=20261017-school-trial1';
import { validateAssessmentPolicy, evaluateAssessment, studyResults } from './local-assessment.mjs?v=course-checks-1231';
import { productionTestExpiryMessage } from './production-test-connection.mjs?v=intro-1226';
import { setWorkTooltip } from './course-work-status.mjs?v=20261221-step-icons';
import { py21TrialVersion } from './confirmation-store.mjs?v=course-checks-1231';
import { PY21_ENGINE, evaluatePy21, py21Evidence } from './py21-assessment.mjs?v=20261215-py21-live1';

const $ = id => document.getElementById(id);
const date = value => new Date(value).toLocaleString('ja-JP');
const score = value => value === null || value === undefined ? 'なし' : `${Math.round(value * 1000) / 10} 点`;

function sameWorkspace(previous, next) {
  return previous.scopeId === next.scopeId && previous.actorKey === next.actorKey &&
    previous.store.connection.spreadsheetId === next.store.connection.spreadsheetId &&
    previous.store.connection.storeURL === next.store.connection.storeURL;
}

// 本番成績と分けた対象者限定の試用。下書き・確認journalは既存保存UIを共用する。
export class TrialPanel {
  constructor(host, { config = trialConfig, validatePolicy = validateAssessmentPolicy, evaluate = evaluateAssessment, stageUnit, bridge, loginLinks } = {}) {
    Object.assign(this, { host, config, validatePolicy, evaluateAssessment: evaluate, stageUnit });
    this.bridge = bridge ?? new GoogleBridge(config, { protocol: TRIAL_PROTOCOL, kind: TRIAL_KIND, title: 'Pythonエディタの限定試用' });
    this.connected = false; this.working = false; this.connecting = false; this.generation = 0; this.keys = new Set(); this.states = new Map(); this.ratings = new Map(); this.readEpochs = new Map(); this.comparisons = new Map();
    const connect = $('cloud-connect');
    connect.addEventListener('click', () => { host.closeMenus(); this.connect(); });
    if (stageUnit) $('course-reconnect').addEventListener('click', () => {
      $('course-reconnect-title').focus({ preventScroll: true });
      connect.click();
    });
    $('save-cloud').addEventListener('click', () => {
      host.closeMenus();
      const q = this.draftQuestion(host.question());
      this.withWork(() => this.flushDrafts(q, q ? host.entry(q) : undefined));
    });
    $('open-cloud').addEventListener('click', () => {
      host.closeMenus();
      this.withWork(() => this.stageUnit && host.courseLesson?.(host.question()) && !this.canSyncDraft(host.question())
        ? this.drafts?.restoreConfirmation() : this.drafts?.restore());
    });
    $('formal-submit').addEventListener('click', () => { host.closeMenus(); this.prepareSubmit(); });
    if (stageUnit) {
      for (const id of ['exercise-set-open','exercise-set-end']) $(id).addEventListener('click', () =>
        this.withWork(() => this.exercise?.preview($(id))));
      $('exercise-set-confirm').addEventListener('click', () => this.withWork(() => this.exercise?.submit()));
      $('exercise-set-dialog').addEventListener('close', () => {
        $('exercise-set-items').replaceChildren();
        if (this.exercise) {
          this.exercise.plan = null;
          if (this.exercise.opener?.disabled) $('course-exercise-submit-status').focus({preventScroll:true});
          else this.exercise.opener?.focus({preventScroll:true});
        }
      });
    }
    $('submit-confirm').addEventListener('click', () => this.submit());
    $('formal-query').addEventListener('click', () => this.query(false));
    $('formal-resume').addEventListener('click', () => this.query(true));
    $('conflict-cloud').addEventListener('click', () => this.withWork(() => this.drafts?.resolveConflict('cloud')));
    $('conflict-local').addEventListener('click', () => this.withWork(() => this.drafts?.resolveConflict('local')));
    $('submit-dialog').addEventListener('close', () => {
      if (this.stageUnit && !$('submit-dialog').open) {
        this.submission = null;
        $('submit-description').textContent = '';
        $('submit-preview').textContent = '';
        $('submit-run-preview').textContent = '';
        $('submit-study-runs').replaceChildren();
      }
      const button = $('formal-submit');
      if (this.stageUnit && button.disabled && button.getClientRects().length) {
        $('course-exercise-submit-status').focus({ preventScroll: true });
      } else button.focus();
    });
    if (config.enabled) {
      $('cloud-login').href = loginLinks?.[0] ?? bridgeURL(config, location.origin, crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', ''), { kind: TRIAL_KIND });
      $('cloud-login').hidden = false;
      if (loginLinks) {
        $('production-test-store-login').href = loginLinks[1];
        $('production-test-store-login').hidden = false;
      }
      $('cloud-login').addEventListener('click', () => { if (!this.working) this.allowOfflineResume = false; });
    }
    $('trial-mode-note').hidden = false; $('formal-title').textContent = '試用評価・提出'; $('submit-title').textContent = '試用提出の確認';
    $('submit-confirm').textContent = 'この内容を試用提出'; $('formal-resume').textContent = '同じ試用提出を再送';
    $('formal-submit').setAttribute('aria-label', '試用提出（取組評価）'); $('formal-submit').title = '試用提出（取組評価）'; $('formal-submit-label').textContent = '試用提出';
    if (stageUnit) $('trial-mode-note').textContent = '本番前検証の提出は検証用のGSSへ記録します。';
    this.render();
    addEventListener('pagehide', event => {
      this.resumeAfterWork = false;
      this.generation++;
      clearTimeout(this.connectionTimer);
      this.bridge.dispose();
      if (this.stageUnit && event.persisted && this.client) {
        this.pauseCloud();
        this.host.suspendTrialWorkspace();
        this.render();
      }
    });
    if (stageUnit) addEventListener('pageshow', event => { if (event.persisted) this.resume(); });
  }
  async withWork(fn, { connecting = false } = {}) {
    if (this.working) return;
    this.working = true; this.connecting = connecting; this.render();
    try {
      return await fn();
    } catch (error) {
      this.fail(error, { connecting });
    } finally {
      this.working = false;
      this.connecting = false;
      this.render();
      if (this.resumeAfterWork) {
        this.resumeAfterWork = false;
        void this.resume();
      }
    }
  }
  fail(error, { connecting = false } = {}) {
    this.drafts?.fail(error);
    if (authErrors.has(error.code)) {
      if (this.stageUnit) {
        clearTimeout(this.connectionTimer);
        this.bridge.forgetResume();
      }
      this.activeSession = null;
      this.pauseCloud();
      if (this.client) this.host.suspendTrialWorkspace();
    } else if (error.code === 'disconnected') this.connected = false;
    const message = error.message || '試用の通信を確認できません。コードと送信控えは保持しています。';
    if (this.stageUnit && error.code === 'binding_expired') this.connectionNotice(message, 'warning');
    else if (connecting && this.stageUnit) this.connectionNotice(message, 'error');
    else this.host.notice(message, 'error', false);
    this.render();
  }
  connectionNotice(message, tone) {
    this.host.notice(message, tone, false, { group: 'connection', preserveAlert: true });
  }
  privateAdviceFailure(client, error) {
    if (this.client === client && (authErrors.has(error.code) || error.code === 'disconnected')) this.fail(error);
  }
  pauseCloud() {
    this.connected = false;
    if (!this.drafts) return;
    this.drafts.connected = false;
    if (this.drafts.auto) this.drafts.auto.connected = false;
    this.drafts.confirmation?.dispose();
  }
  async connect(resume, { reveal = !resume } = {}) {
    if (!this.config.enabled || this.host.canConnect?.() === false) return;
    return this.withWork(async () => {
      const generation = ++this.generation;
      const previous = this.activeSession;
      if (this.stageUnit) {
        $('course-reconnect-issue').hidden = true;
        this.host.clearConnectionNotices();
      }
      const unreadableLegacy = !this.client && ['storage', 'storage_invalid'].includes(this.host.confirmationStore?.lastError?.code);
      clearTimeout(this.connectionTimer);
      this.pauseCloud();
      if (this.client) this.host.suspendTrialWorkspace();
      this.render();
      const pilot = this.host.pilot === 'py21';
      let session;
      try {
        const options = this.stageUnit ? { resume } : pilot ? { pilot: 'py21' } : {};
        session = await validateTrialSession(await this.bridge.connect(options), { validatePolicy: this.validatePolicy, stageUnit: this.stageUnit });
        if (pilot !== (session.pilot === 'py21')) throw new Error('接続先で同じ試用モードを確認できません。');
        if (generation !== this.generation) return;
        if (previous) {
          if (sameWorkspace(previous, session)) this.allowOfflineResume = true;
          else this.activeSession = null;
        }
        if (!await this.attachSession(session, generation)) return;
        if (this.stageUnit) this.bridge.checkExpiry();
      } catch (error) {
        if (generation !== this.generation) return;
        const canResumeOffline = retryErrors.has(error.code) || this.stageUnit && error.code === 'disconnected';
        if (previous && this.activeSession === previous && this.allowOfflineResume && canResumeOffline) {
          this.pauseCloud();
          this.bridge.dispose();
          this.host.onTrialReady(previous, { offline: true });
          const message = '通信を確認できません。このタブの作業を続けるか、「ファイルに保存」で控えを残せます。クラウド保存と提出には再接続が必要です。';
          if (this.stageUnit) this.connectionNotice(message, 'error');
          else this.host.notice(message, true);
          return;
        }
        this.activeSession = null;
        throw error;
      }
      this.activeSession = session;
      this.allowOfflineResume = true;
      this.connected = true;
      if (!this.stageUnit) this.connecting = false;
      if (this.stageUnit) {
        this.bridge.remember(session);
        this.connectionTimer = setTimeout(() => {
          if (generation !== this.generation) return;
          this.bridge.forgetResume();
          this.pauseCloud();
          this.drafts.fail(new CloudError('binding_expired', productionTestExpiryMessage));
          this.connectionNotice(productionTestExpiryMessage, 'warning');
        }, this.bridge.expiresAt - Date.now());
      }
      this.host.onTrialReady(session);
      this.render();
      if (this.stageUnit) {
        if (unreadableLegacy) {
          this.connectionNotice('以前のブラウザの確認記録は読み取れないため、このブラウザに元の記録を残しています。', 'warning');
        }
        await this.refreshCurrent();
        if (generation !== this.generation) return;
        const failure = this.drafts.lastFailure;
        if (!this.drafts.connected) {
          throw failure || new CloudError('disconnected', '保存先との接続を確認できません。');
        }
        if (failure) this.connectionNotice('クラウドの保存内容を確認できませんでした。' + failure.message, 'warning');
        else this.connectionNotice('学校アカウントに接続しました。演習、確認テスト、クラウドの保存と復元を確認できます。', 'success');
        void this.exercise.restoreSets();
      } else {
        this.host.notice(unreadableLegacy
          ? '限定試用に接続しました。以前のブラウザの確認記録は読み取れないため、このブラウザに元の記録を残しています。'
          : '限定試用に接続しました。保存・復元・試用提出を確認できます。試用評価は本番成績へ反映しません。',
          unreadableLegacy ? 'warning' : 'success', reveal);
        await this.refreshCurrent();
      }
    }, { connecting:true });
  }
  async attachSession(session, generation) {
    const pilot = session.pilot === 'py21';
    let storage; try { storage = localStorage; } catch {}
    const workspace = new TrialStorage(storage, session.scopeId, session.actorKey, this.stageUnit ? 'production-test' : pilot ? 'py21' : 'legacy');
    // 本人キーが付いた既存の送信控えと、以前の接続記録を元の場所に保持する。
    const receiptStorage = pilot || this.stageUnit ? workspace : new TrialStorage(storage, session.scopeId);
    const changesWorkspace = workspace.prefix !== this.workspacePrefix;
    if (changesWorkspace && (this.client || this.host.question())) {
      await this.host.pendingRecords?.();
      if (generation !== this.generation) return false;
      if (this.drafts?.unsaved() || this.host.workspaceHasUnsaved()) {
        const message = this.client
          ? '以前の試用に未保存の作業があります。元のアカウントに再接続し、作業を保存してください。'
          : 'このタブに未保存の作業があります。「ファイルに保存」で控えを残してから、新しいタブで試用へ接続してください。';
        throw new CloudError('workspace_unsaved', message);
      }
    }
    const client = new TrialClient((...args) => this.bridge.call(...args), session, receiptStorage);
    const connection = session.store.connection;
    // 保存先の確認に成功するまで、直前に確認した作業領域と配付一覧を使う。
    const verified = this.stageUnit ? await verifyDraftConnection(connection, client.storeBridge(connection)) : undefined;
    if (generation !== this.generation) { verified?.bridge.dispose(); return false; }
    if (this.stageUnit) this.bridge.checkExpiry();
    if (changesWorkspace) {
      if (this.drafts) {
        this.drafts.generation++;
        this.drafts.auto?.dispose();
        this.drafts.bridge?.dispose();
      }
      this.drafts = null;
      this.host.confirmationStore = this.host.useTrialStorage(workspace);
      this.workspacePrefix = workspace.prefix;
    }
    this.client = client; this.states.clear(); this.ratings.clear(); this.readEpochs.clear(); this.comparisons.clear();
    if (this.stageUnit) this.exercise = new ExerciseSetPanel(this,client);
    this.keys = new Set(session.catalog.sets.flatMap(set => set.questions.map(questionKey)));
    this.lessonDrafts = session.stage?.lessonDrafts === true;
    for (const item of session.ratings) this.ratings.set(questionKey(item), item.rating);
    if (!this.drafts) {
      const draftHost = this.stageUnit ? { ...this.host,
        question: () => { const q = this.draftQuestion(this.host.question()); return q && this.canSyncDraft(q) ? q : null; },
        findQuestion: entry => this.canSyncDraft(this.host.findQuestion(entry)) ? this.host.findQuestion(entry) : null,
        draftEntries: () => this.host.draftEntries().filter(({ q }) => this.canSyncDraft(q))
      } : this.host;
      this.drafts = new ToolsDraftPanel(draftHost, () => this.render(), {
        storage: receiptStorage, cacheStorage: workspace, bridgeFactory: connection => this.client.storeBridge(connection),
        ...(this.stageUnit ? { includesVersion: () => true } : pilot ? { includesVersion: py21TrialVersion } : {})
      });
    }
    this.host.addCatalog(session.catalog);
    if (this.stageUnit) this.drafts.retainQuestions(q => this.canSyncDraft(q));
    const attached = await this.drafts.attach(connection, verified);
    if (generation !== this.generation || !attached) return false;
    if (!this.drafts.connected) throw this.drafts.lastFailure || new CloudError('disconnected', '保存先との接続を確認できません。');
    return true;
  }
  legacyRecovery() {
    if (this.stageUnit || !this.connected || this.working || this.client.session.pilot) return null;
    const { session, storage } = this.client;
    return { session, storage: storage.storage, available: canRecoverLegacyTrial(storage, session.store.connection) };
  }
  hasSchoolQuestion(q) { return !!q && this.keys.has(questionKey(q)); }
  draftQuestion(q) { return q && (this.host.draftQuestion?.(q) || q); }
  canSyncDraft(q) {
    const source = this.host.materialQuestion?.(q) ?? q;
    return this.hasSchoolQuestion(source) || this.lessonDrafts && this.host.courseLesson?.(source);
  }
  rating(q) {
    if (!this.connected) return null;
    const known = this.ratings.get(questionKey(q));
    if (this.exercise?.set(q)) {
      const {stars,best} = this.exercise.book.summary(q);
      if (best && stars > (known?.earned ?? -1)) return {earned:stars,total:best.starTotal,version:q.version,trial:true};
    }
    if (known) return known;
    const policy = this.client?.policy(q);
    if (this.hasSchoolQuestion(q) && !policy) return { earned: 0, total: 0, version: q.version, trial: true };
    return policy && policy.checks.every(check => check.kind !== 'code') ? { earned: null, total: 0, version: q.version, trial: true } : null;
  }
  acceptState(q, result) { this.states.set(questionKey(q), result); if (result.rating) this.ratings.set(questionKey(q), result.rating); }
  compareCode(q, receipt) {
    if (q.kind !== 'code' || !receipt?.codeHash) return null;
    const key = questionKey(q), code = this.host.entry(this.draftQuestion(q)).code, prior = this.comparisons.get(key);
    if (prior?.code === code && prior.hash === receipt.codeHash) return prior.changed;
    const item = { code, hash: receipt.codeHash, changed: null }; this.comparisons.set(key, item);
    codeHash(code).then(hash => { if (this.comparisons.get(key) !== item) return; item.changed = hash !== receipt.codeHash; this.render(); }).catch(() => {});
    return null;
  }
  navigationStatus(q) {
    if (!this.connected || !this.client?.policy(q)) return '';
    try { if (this.client.pending(q)) return '試用提出の完了未確認'; } catch { return '試用の送信控えを確認'; }
    const receipt = this.states.get(questionKey(q))?.receipt;
    return receipt && this.compareCode(q, receipt) ? '試用提出後に変更' : '';
  }
  pendingReceipt(q) {
    if (!this.client?.policy(q)) return '';
    try { return this.client.pending(q) ? '受付確認中' : ''; }
    catch { return '送信控えを確認'; }
  }
  courseResult(q) {
    const receipt = this.connected && this.drafts?.connected && this.states.get(questionKey(q))?.receipt;
    return receipt ? score(receipt.score) : '';
  }
  courseSubmissionStatus(q) {
    if (this.connecting) return ['接続を確認中', 'info'];
    if (!this.connected || !this.drafts?.connected) return ['再接続が必要', 'warning'];
    if (!this.client.policy(q) || q.kind === 'observation') return ['対象外'];
    if (this.client.submitting.has(questionKey(q))) return ['送信中', 'info'];
    const pending = this.pendingReceipt(q);
    if (pending) return [pending, 'warning'];
    const graded = this.exercise?.status(q);
    if (graded) return graded;
    const state = this.states.get(questionKey(q));
    if (state?.receipt) {
      return this.compareCode(q, state.receipt) ? ['提出後に変更あり', 'warning'] : ['提出済み', 'success'];
    }
    if (this.ratings.get(questionKey(q))?.earned != null) return ['提出済み', 'success'];
    return state ? ['未提出'] : ['受付未確認', 'info'];
  }
  render() {
    const connected = this.connected && (!this.stageUnit || this.drafts?.connected);
    const q = this.host.question(), policy = q && this.client?.policy(q), enabled = connected && !!policy;
    this.drafts?.render();
    if (this.stageUnit) this.host.renderCourseWork?.();
    const connect = $('cloud-connect');
    connect.disabled = this.working || !this.config.enabled || this.host.canConnect?.() === false;
    if (this.stageUnit) {
      const label = this.connecting ? '学校アカウントを確認中…' : connected ? '学校アカウントに接続済み'
        : this.activeSession ? '学校アカウントで再接続' : '学校アカウントに接続';
      const tone = this.connecting ? 'info' : connected ? 'success' : this.activeSession ? 'warning' : 'info';
      const labelNode = $('cloud-connect-label');
      if (labelNode.textContent !== label) labelNode.textContent = label;
      connect.setAttribute('aria-label', label);
      connect.removeAttribute('title');
      setWorkTooltip(connect, connected ? '学校アカウントに接続済み。押すと接続を更新します。'
        : this.activeSession || this.connecting ? label : '学校アカウントは未接続です。押すと接続します。');
      connect.dataset.tone = tone;
      const mark = $('course-account-mark');
      mark.hidden = false;
      mark.textContent = this.connecting ? '…' : connected ? '✓' : this.activeSession ? '!' : '○';
      const status = $('course-connection-status');
      if (status.textContent !== label) status.textContent = label;
      if (!$('course-reconnect-panel').hidden) {
        const checking = this.connecting || this.resumeAfterWork;
        const recovery = $('course-reconnect-status');
        const message = checking ? '学校アカウントを確認しています。'
          : '作業の続きを開くには、元の学校アカウントで再接続してください。';
        if (recovery.textContent !== message) recovery.textContent = message;
        recovery.dataset.tone = checking ? 'info' : 'warning';
        $('course-reconnect').disabled = connect.disabled;
      }
      $('cloud-account').textContent = connected ? this.client.session.account : this.activeSession ? '本番前検証・オフライン' : '本番前検証・未接続';
    } else {
      $('cloud-connect-label').textContent = this.working ? '試用アカウントを確認中…' : this.connected || this.activeSession ? '試用アカウントに再接続' : '試用アカウントに接続';
      connect.title = this.config.enabled ? '対象者限定の保存・提出試用' : '試用の接続先は設定待ちです';
      $('cloud-account').textContent = this.connected ? `${this.client.session.account}（${this.client.session.viewerRole === 'teacherTrial' ? '教員試用' : '生徒権限試用'}）` : this.activeSession ? '限定試用・オフライン' : '限定試用・未接続';
    }
    const canSync = !this.stageUnit || this.canSyncDraft(q) || this.host.courseLesson?.(q);
    $('save-cloud').disabled = this.working || !this.connected || !this.drafts?.connected || !canSync;
    $('open-cloud').disabled = $('save-cloud').disabled;
    const canSubmit = !!policy && q.kind !== 'observation' && (!this.stageUnit || policy.checks.some(check => check.points > 0));
    $('formal-submit').disabled = this.working || !connected || !canSubmit || this.host.running();
    this.exercise?.render(q,this.working || this.host.running());
    if (this.stageUnit) $('course-exercise-submit').hidden = !canSubmit;
    $('formal-query').disabled = this.working || !enabled; $('formal-resume').disabled = this.working || !enabled;
    const state = connected && q ? this.states.get(questionKey(q)) : null, receipt = state?.receipt; let pending;
    try { pending = enabled && this.client.pending(q); } catch (error) { $('formal-status').textContent = error.message; return; }
    if (this.stageUnit) $('formal-resume').hidden = !pending;
    if (this.stageUnit && canSubmit) {
      const label = pending ? '旧版の提出を再送' : '採点する';
      if (pending) {
        $('formal-submit').setAttribute('aria-haspopup','dialog');
        $('formal-submit').setAttribute('aria-controls','submit-dialog');
      } else {
        $('formal-submit').removeAttribute('aria-haspopup');
        $('formal-submit').removeAttribute('aria-controls');
      }
      if ($('formal-submit-label').textContent !== label) $('formal-submit-label').textContent = label;
      $('formal-submit').setAttribute('aria-label', label);
      $('formal-submit').title = pending ? label : 'この設問を採点して本人用クラウドに記録します。提出はセットごとに行います。';
    }
    $('formal-status').textContent = pending ? '試用提出の完了未確認' : receipt ? '試用提出済み' : enabled ? '試用・未提出' : connected ? '試用・取組評価は未設定' : '試用・接続前';
    $('formal-note').textContent = `${this.connected && q?.kind === 'confirmation' && !policy ? 'この確認問題は配点が未設定です。試行・回答のクラウド保存と復元は確認できます。' : ''}公開された取組条件を端末で判定し、受付結果を試用保存します。正答の証明や本番成績には使いません。`;
    $('formal-score').textContent = receipt ? this.stageUnit ? q.title + 'の提出結果' : `最新の試用評価 ${score(receipt.score)}` : '';
    $('formal-best').textContent = state ? `試用の最高点 ${score(state.bestScore)}` : '';
    $('formal-time').textContent = receipt ? `サーバー受付 ${date(receipt.receivedAt)} ／ ${receipt.dueAt ? '締切 ' + date(receipt.dueAt) : '締切なし（検証）'}` : '';
    $('formal-edited').textContent = receipt && this.compareCode(q, receipt)
      ? this.stageUnit ? '現在のコードと提出した答案は異なります。セットの提出には各設問の最高点の答案が使われます。'
        : '現在のコードは試用提出時から変更されています。再提出まで試用評価は変わりません。'
      : '';
    $('formal-checks').replaceChildren();
    for (const check of receipt?.checks || []) { const li = document.createElement('li'); li.textContent = check.eligible === false ? `— ${check.label}（今回は点数の対象外）` : `${check.passed ? '✓' : '×'} ${check.label}（${check.earned} / ${check.points}）`; $('formal-checks').append(li); }
    $('formal-diagnostics').textContent = receipt ? '受付時の署名は教員側の回収で検証します。ローカル判定の再採点は行っていません。' : '';
    $('formal-history').replaceChildren();
    for (const history of (state?.history || []).slice(0, 20)) { const li = document.createElement('li'); li.textContent = `${date(history.receivedAt)} ／ 試用 ${score(history.score)} ／ ${history.version}`; $('formal-history').append(li); }
    $('formal-history-details').hidden = !state?.history?.length; this.host.renderRatings?.();
  }
  async refreshCurrent() {
    const q = this.host.question(), client = this.client, generation = this.generation;
    if (q && this.exercise?.active()) void this.exercise.refresh(q);
    const draft = this.draftQuestion(q);
    if (draft && (!this.stageUnit || this.canSyncDraft(draft))) await this.drafts?.selected(draft);
    if (client !== this.client || generation !== this.generation || !this.connected || !client?.policy(q)) return;
    const key = questionKey(q), epoch = (this.readEpochs.get(key) || 0) + 1; this.readEpochs.set(key, epoch);
    let result;
    try { result = await client.recover(q); } catch (error) { if (client !== this.client || generation !== this.generation) return; throw error; }
    if (client !== this.client || generation !== this.generation || this.readEpochs.get(key) !== epoch) return;
    this.acceptState(q, result); this.render();
  }
  async prepareSubmit() {
    const q = this.host.question(), policy = q && this.client?.policy(q); if (!this.connected || !policy || q.kind === 'observation') return;
    return this.withWork(async () => {
      const client = this.client, ref = this.draftQuestion(q);
      await this.host.pendingRecords?.();
      if (client !== this.client || q !== this.host.question()) return;
      if (q.kind === 'confirmation' && this.host.unrecordedConfirmation?.(q)) throw new Error('入力中の回答があります。「回答を記録」を押してから試用提出してください。');
      const pending = client.pending(q); let input = pending?.input;
      if (!input) {
        const entry = this.host.entry(ref);
        const currentRun = this.host.run(q);
        const normalized = await submissionText({ ...entry, version: q.version }, { assignmentId: 'trial' }, currentRun);
        if (policy.review && !policy.study && normalized.run.outcome === 'success' && typeof currentRun?.observation === 'string') {
          normalized.run.observation = currentRun.observation;
        }
        input = { questionId: q.questionId, version: q.version, policyHash: policy.policyHash, code: normalized.code, stdin: normalized.stdin, run: normalized.run };
        if (policy.engineVersion === PY21_ENGINE) {
          const journal = this.host.confirmationStore.snapshot();
          const trials = this.host.workTrials?.(q, ref) ?? journal.trials;
          input.evidence = py21Evidence(q, { ...journal, trials }, normalized.code, policy.rule);
          input.assessment = evaluatePy21(policy, input);
        } else if (policy.study) {
          const trials = this.host.workTrials?.(q, ref) ?? this.host.confirmationStore.trials([q]);
          input.evidence = studyResults(policy.study, trials, normalized.code, policy.review).evidence;
        } else if (q.kind === 'confirmation') {
          const questions = q.codeRefs.map(ref => {
            const source = this.host.findQuestion(ref);
            if (!source) throw new Error('参照元の問題・版を読み込んでください。');
            return source;
          });
          const sources = questions.map(source => ({ ...this.host.entry(this.draftQuestion(source)), version:source.version }));
          const journal = this.host.confirmationStore.snapshot();
          if (this.host.workTrials) {
            const trials = questions.flatMap(source => this.host.workTrials(source));
            const ids = new Set(trials.map(trial => trial.id));
            const key = questionKey(q), response = journal.responses[key];
            const responses = response?.selections ? {
              [key]: { ...response, selections: Object.fromEntries(Object.entries(response.selections).filter(([, id]) => ids.has(id))) }
            } : response ? { [key]:response } : {};
            Object.assign(journal, { trials, responses });
          }
          const evidence = await confirmationSubmission(q, { assignmentId: 'trial' }, sources, journal);
          input.evidence = { sources: evidence.sources, journal: evidence.journal };
        }
        if (!input.assessment) {
          if (typeof this.evaluateAssessment !== 'function') throw new Error('試用の取組判定を読み込めません。コードは保持しています。');
          input.assessment = await this.evaluateAssessment(policy, input);
          if (input.assessment.diagnostics?.includes('answer_empty')) {
            // ツールバーのクリックでメニューを閉じる処理の後に案内を開く。
            setTimeout(() => {
              if (client === this.client && this.host.question() === q) {
                this.host.notice(this.stageUnit ? '解答欄が雛形のままです。解答を入力してから採点してください。' :
                  '解答欄が雛形のままです。解答を入力してから提出してください。書きかけの内容は下書きとして保存できます。', 'warning');
              }
            }, 0);
            return;
          }
        }
      }
      if (client !== this.client || this.host.question() !== q || questionKey(this.draftQuestion(q)) !== questionKey(ref)) return;
      if (this.stageUnit && !pending) return this.exercise.grade(q,ref,input);
      this.submission = { q, input, client };
      const evidenceLabel = policy.study ? '・動作確認に使った入力と出力' : input.evidence ? '・確認の試行と回答' : '';
      const draftLabel = pending ? '前回の送信控え' : this.host.draftLabel?.(ref) || q.version;
      if (this.stageUnit) {
        this.showCourseSubmission(input, q, draftLabel, evidenceLabel, pending);
        return;
      }
      $('submit-description').textContent = `${q.title}（${draftLabel}）を試用提出します。コード・実行記録${evidenceLabel}・端末で判定した取組結果を送信します。${pending ? '前回と同じ番号・同じ内容で再送します。' : ''}本番成績へ反映しません。`;
      $('submit-run-note').textContent = policy.engineVersion === PY21_ENGINE
        ? '確認できた条件を★で記録します。提出先で試行記録と評価の対応を照合し、受付時刻と署名を付けます。'
        : this.stageUnit ? '提出先でコード・実行記録と取組判定を照合し、受付時刻と署名を付けて保存します。'
          : 'サーバーは再採点せず、受け取った取組記録へ受付時刻と署名を付けて保存します。';
      $('submit-preview').textContent = JSON.stringify(input, null, 2); $('submit-dialog').showModal();
    });
  }
  showCourseSubmission(input, q, draftLabel, evidenceLabel, pending) {
    $('submit-description').textContent = q.title + '（' + draftLabel + '）';
    $('submit-run-note').textContent = (pending ? '前回と同じ番号・同じ内容で再送します。'
      : 'コード・実行記録' + evidenceLabel + '・取組結果を送信します。') + '本番成績へは反映しません。' +
      (input.run?.outcome === 'not_run' ? 'このコードの実行結果はありません。' : '');
    const sources = input.evidence?.sources;
    const code = sources?.length ? sources.map(source => source.code).join('\n\n') : input.code;
    $('submit-preview-title').hidden = !code;
    $('submit-preview').hidden = !code;
    $('submit-preview').textContent = code || '';
    $('submit-content').tabIndex = 0;
    const runDetails = $('submit-run-details');
    runDetails.hidden = !input.run || input.run.outcome === 'not_run';
    runDetails.open = false;
    $('submit-run-preview').textContent = input.run?.outputText || '（出力なし）';
    const evidence = input.evidence;
    const trials = evidence?.journal?.trials ?? evidence?.trials;
    const runs = evidence?.runs ?? trials?.map(trial => ({
      inputs: trial.inputs.map(item => item.eof ? '入力終了' : item.value),
      lines: [trial.stdout]
    }));
    const list = $('submit-study-runs');
    list.replaceChildren();
    $('submit-study-summary').hidden = !runs;
    $('submit-study-summary').textContent = runs ? '送信する動作確認の記録　' + runs.length + '件' : '';
    const details = $('submit-study-details');
    details.hidden = !runs?.length;
    details.open = false;
    for (const run of runs ?? []) {
      const row = document.createElement('li'), values = document.createElement('dl');
      const inputs = run.inputs ?? run.values ?? (run.value === undefined ? [] : [run.value]);
      for (const [label, value] of [['入力', inputs.join('\n')], ['出力', run.lines.join('\n')]]) {
        const term = document.createElement('dt'), definition = document.createElement('dd'), content = document.createElement('pre');
        term.textContent = label;
        content.textContent = value || '（なし）';
        definition.append(content);
        values.append(term, definition);
      }
      row.append(values);
      list.append(row);
    }
    $('submit-confirm').textContent = pending ? '同じ内容で再送する' : '試用提出する';
    $('submit-dialog').showModal();
    $('submit-content').scrollTop = 0;
    $('submit-title').focus({ preventScroll: true });
  }
  async pilotSummary() {
    const client = this.client;
    if (!this.connected || client?.session.pilot !== 'py21' || !client.session.canSummarize) throw new Error('所有教員の試用アカウントで接続してください。');
    const result = await client.call('py21Summary', { scopeId: client.session.scopeId });
    if (client !== this.client || !this.connected) throw new Error('接続先が変わりました。集計を開き直してください。');
    return result;
  }
  async submit() {
    const prepared = this.submission; if (!prepared || prepared.client !== this.client) return; $('submit-dialog').close();
    return this.withWork(async () => {
      this.flushDrafts().catch(error => this.host.notice(error.message, true));
      const sending = prepared.client.submit(prepared.input);
      if (this.stageUnit) this.host.renderCourseWork?.();
      const result = await sending; if (prepared.client !== this.client) return;
      const key = questionKey(prepared.q);
      this.readEpochs.set(key, (this.readEpochs.get(key) || 0) + 1);
      this.acceptState(prepared.q, result);
      if (!this.stageUnit || this.host.question() !== prepared.q) {
        this.host.notice('本人の試用保存先で、提出結果と履歴の保存を確認しました。本番成績へは反映しません。', 'success');
      }
    });
  }
  async query(resend) {
    const q = this.host.question(), client = this.client; if (!this.connected || !client?.policy(q)) return;
    return this.withWork(async () => {
      const result = await client.recover(q, { resend }); if (client !== this.client) return;
      const key = questionKey(q);
      this.readEpochs.set(key, (this.readEpochs.get(key) || 0) + 1);
      this.acceptState(q, result); this.host.notice(result.unreceived ? 'この番号の受付は見つかりません。控えを保持しています。「同じ試用提出を再送」で再試行できます。' : result.receipt ? '試用提出の結果を確認しました。' : 'この問題の試用提出はありません。',
        result.unreceived ? 'warning' : result.receipt?.state === 'submitted' ? 'success' : 'info');
    });
  }
  edited(entry) { if (this.host.findQuestion(entry)?.kind !== 'confirmation') this.drafts?.edited(entry); }
  confirmationsEdited() { this.drafts?.confirmationsEdited(); }
  draftBadge(q) { return this.drafts?.badge(q); }
  async resume() {
    if (!this.stageUnit || !this.config.enabled) return;
    // ページに戻る直前の処理が終わってから、タブの接続情報を確認する。
    if (this.working) {
      this.resumeAfterWork = true;
      this.render();
      return;
    }
    const resume = this.bridge.readResume(() => this.connectionNotice(productionTestExpiryMessage, 'warning'));
    if (resume) await this.connect(resume);
  }
  unsaved() { return this.drafts?.unsaved() || false; }
  async flushDrafts(q, entry) {
    const saveCode = !this.stageUnit || this.canSyncDraft(q);
    const [draft, errors] = await Promise.all([
      this.drafts?.saveAll(saveCode ? q : undefined, saveCode ? entry : undefined) ?? { connected: false, saved: false },
      this.host.flushErrorHistory?.()
    ]);
    return errors === false ? { ...draft, saved: false } : draft;
  }
}
