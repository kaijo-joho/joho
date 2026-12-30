import { questionKey } from './core.mjs';
import { ExerciseGrades, gradedQuestions, matchesGrade } from './exercise-grades.mjs?v=course-checks-1231';

const $ = id => document.getElementById(id);
const points = row => row.earned + ' / ' + row.total + '点';
const setName = setId => '演習問題' + setId.slice(-1).toUpperCase();
function stars(container, earned, total) {
  const state = earned + '/' + total;
  if (container.dataset.stars === state) return;
  container.dataset.stars = state;
  container.replaceChildren();
  container.hidden = !total;
  container.setAttribute('aria-label', 'コード条件を' + total + '個中' + earned + '個達成');
  for (const [count,filled] of [[earned,true],[total-earned,false]]) {
    const span = document.createElement('span');
    span.className = 'py21-check-star';
    span.dataset.complete = String(filled);
    span.textContent = (filled ? '★' : '☆').repeat(count);
    container.append(span);
  }
}
export class ExerciseSetPanel {
  constructor(panel,client) {
    this.panel = panel;
    this.client = client;
    this.host = panel.host;
    this.book = new ExerciseGrades(client, () => this.active());
    this.changed = new Map();
    this.messages = new Map();
    this.lastRead = new Map();
    this.previewRequest = null;
  }
  active() {
    return this.panel.client === this.client && this.panel.connected && this.panel.drafts?.connected;
  }
  set(q) { return q && this.book.sets.get(q.setId); }
  async restoreSets() {
    // 解説や確認テストから再開したときも、未提出分の★をタブと進捗一覧に反映する。
    for (const set of this.book.sets.values()) {
      if (!this.active()) return;
      if (this.book.rows.has(set.setId) || this.book.loading.has(set.setId)) continue;
      await this.refresh(gradedQuestions(set,this.client)[0]);
    }
  }
  async refresh(q) {
    if (!this.active() || !this.set(q)) return;
    if (!this.book.issues.has(q.setId) && Date.now() - this.lastRead.get(q.setId) < 30000) return;
    try {
      const retrying = this.book.issues.has(q.setId);
      await this.book.sync(q.setId,true);
      if (retrying) this.messages.delete(q.setId);
      this.lastRead.set(q.setId,Date.now());
    }
    catch (error) { if (this.active()) this.panel.privateAdviceFailure(this.client,error); }
    if (this.active()) this.panel.render();
  }
  status(q) {
    if (!this.set(q)) return null;
    const {attempts,pending} = this.book.summary(q);
    const ref = this.panel.draftQuestion(q);
    const last = attempts.find(a => a.workVersion === ref.version && !a.legacy);
    if (last && q.kind === 'code') {
      const entry = this.host.entry(ref), key = questionKey(q);
      let item = this.changed.get(key);
      if (!item || item.last !== last.id || item.code !== entry.code || item.stdin !== entry.stdin) {
        item = {code:entry.code,stdin:entry.stdin,last:last.id};
        this.changed.set(key,item);
        matchesGrade(last,entry).then(matches => {
          if (this.active() && this.changed.get(key) === item) {
            item.edited = !matches;
            this.panel.render();
          }
        }).catch(() => {});
      }
      if (item.edited) return [pending.length ? '未提出・変更後未採点' : '提出済み・変更後未採点','warning'];
    }
    if (!last && attempts.length && (ref.version !== q.version || attempts.some(a => !a.legacy))) return ['この版は未採点','info'];
    if (pending.length) return [attempts.length === pending.length ? '採点済み・未提出' : '再採点済み・未提出','info'];
    if (last) return ['提出済み','success'];
    return null;
  }
  cancelPreview() {
    if (!this.previewRequest) return;
    this.previewRequest = null;
    const feedback = $('exercise-set-feedback');
    feedback.textContent = '';
    feedback.hidden = true;
  }
  render(q, busy) {
    const set = this.active() && this.set(q);
    const questions = set && gradedQuestions(set,this.client);
    const available = !!questions?.length;
    // 別セットへ移動した時点で無効にする。取得中に元のセットへ戻っても再開しない。
    if (!available || this.previewRequest?.setId !== set.setId) this.cancelPreview();
    for (const key of ['exercise-set-open','exercise-set-end']) {
      const button = $(key);
      button.hidden = !available || key === 'exercise-set-end' && questionKey(q) !== questionKey(questions.at(-1));
      button.disabled = busy;
      if (available) {
        const label = setName(set.setId) + 'をまとめて提出';
        if (button.textContent !== label) button.textContent = label;
      }
    }
    if (!available) {
      if ($('exercise-set-dialog').open) $('exercise-set-dialog').close();
      return;
    }
    const policy = this.client.policy(q);
    const {best,previousBest,attempts} = this.book.summary(q);
    const rating = this.panel.rating(q);
    stars($('exercise-grade-stars'), rating?.earned ?? 0, rating?.total ?? 0);
    const latest = attempts.find(a => !a.legacy);
    const unmet = latest?.checks.some(check => check.eligible !== false && !check.passed);
    const notes = [];
    if (best && best !== previousBest) notes.push('最高 ' + points(best));
    if (previousBest) notes.push('旧基準の最高 ' + points(previousBest));
    if (best) notes.push('記録 ' + attempts.length + '回');
    if (unmet) notes.push('今回は未達成の条件があります。');
    if (unmet && policy.review && latest.policyHash === policy.policyHash && !latest.checks.at(-1)?.passed) {
      const guidance = {
        bounds: '先頭・末尾・未発見を同じコードで確認し、最後に指定の探索値で実行してください。',
        index: '偶数列での探索結果と、元の配列に戻した後の探索結果を確認してください。',
        exchange: '表示順、枚数の区切り、交換後の変数の値を確認してください。',
        predicate: '表示だけでなく、関数が返す値の型も確認してください。',
        count: '判定関数の使い方と、2つの関数が返す値の型を確認してください。',
        interest: '年利、各年の残高、最後の金額の表示を確認してください。',
        firstYear: '逆転した年の表示回数と、両市の記録が最後の年まであるかを確認してください。',
        growth: '初期値と増加量、時刻の刻み、記録した点の数を確認してください。',
        means: 'それぞれの平均に何回分の出目が含まれるかを確認してください。',
        volume: '点の数と、最後に表示した推定値を見比べてください。',
        walk: '出目による移動の向きと、各回の位置を確認してください。',
        endpoints: '開始位置、移動の向き、1回の試行で記録する点の数を確認してください。'
      }[policy.review.rule];
      if (guidance) notes.push(guidance);
    }
    const label = notes.join('　');
    const result = $('exercise-grade-result');
    if (result.textContent !== label) result.textContent = label;
    const detail = $('exercise-grade-detail');
    detail.hidden = !latest;
    if (latest && detail.dataset.id !== latest.id) {
      detail.dataset.id = latest.id;
      detail.open = unmet;
      const list = detail.querySelector('ul');
      list.replaceChildren();
      const counts = {line:0,code:0,output:0};
      for (const check of latest.checks) {
        const kind = policy.checks.find(rule => rule.id === check.id)?.kind;
        if (!kind) continue;
        const li = document.createElement('li');
        const text = {line:'解答欄',code:'コード条件',output:'出力条件'}[kind] + (++counts[kind]);
        if (kind === 'code') {
          const mark = document.createElement('span');
          mark.className = 'py21-check-star';
          mark.dataset.complete = String(!!check.passed);
          mark.textContent = check.passed ? '★ ' : '☆ ';
          li.append(mark);
        }
        li.append(text + '　' + (check.eligible === false ? '対象外' : check.passed ? '達成' : '未達成'));
        list.append(li);
      }
    }
    const feedback = $('exercise-set-feedback');
    const message = this.previewRequest ? '提出できる採点記録を確認しています。'
      : this.book.issues.get(set.setId) || this.messages.get(set.setId) || '';
    if (!this.previewRequest && this.book.issues.has(set.setId)) feedback.dataset.tone = 'warning';
    else delete feedback.dataset.tone;
    if (feedback.textContent !== message) feedback.textContent = message;
    feedback.hidden = !message;
  }
  async grade(q, ref, input) {
    this.messages.set(q.setId,'採点記録を保存中です。');
    this.render(q,true);
    try {
      await this.book.record(q,ref,input);
      this.messages.set(q.setId,'「' + q.title + '」の採点結果を保存しました。提出はセットごとに行います。');
    } catch (error) {
      this.messages.set(q.setId,error.message);
      throw error;
    }
  }
  async preview(opener) {
    const q = this.host.question(), set = this.set(q);
    if (!this.active() || !set) return;
    this.host.closeMenus();
    const request = { setId: set.setId };
    this.previewRequest = request;
    const current = () => this.previewRequest === request && this.active() && this.host.question()?.setId === set.setId;
    this.messages.delete(set.setId);
    try {
      this.render(q,true);
      await this.host.pendingRecords?.();
      if (!current()) return;
      const plan = await this.book.sync(set.setId);
      if (!current()) return;
      const changed = new Set();
      await Promise.all(plan.items.map(async ({q,attempts}) => {
        if (!attempts.length || q.kind !== 'code') return;
        const ref = this.panel.draftQuestion(q);
        const last = attempts.find(a => !a.legacy && a.workVersion === ref.version);
        if (last ? !await matchesGrade(last,this.host.entry(ref)) : ref.version !== q.version || attempts.some(a => !a.legacy)) {
          changed.add(questionKey(q));
        }
      }));
      if (!current()) return;
      this.opener = opener;
      const list = $('exercise-set-items');
      list.replaceChildren();
      let missing = 0, edited = 0, count = 0;
      for (const {q,best,previousBest,attempts,pending} of plan.items) {
        const li = document.createElement('li');
        const label = document.createElement('strong');
        label.textContent = q.title;
        const info = document.createElement('span');
        let state = pending.length ? '提出対象' : best ? '提出済み' : '未採点';
        if (!best) missing++;
        if (this.client.pending(q)) throw new Error('「' + q.title + '」に以前の提出の控えがあります。この設問で受付を確認してください。');
        if (changed.has(questionKey(q))) {
          state += '（変更分は対象外）';
          edited++;
        }
        if (best) state += (best === previousBest ? '　旧基準の最高 ' : '　最高 ') + points(best) + '　記録 ' + attempts.length + '回';
        count += pending.length;
        info.textContent = state;
        li.append(label,info);
        list.append(li);
      }
      $('exercise-set-title').textContent = setName(plan.setId) + 'の提出';
      $('exercise-set-total').textContent = '最高点の合計 ' + plan.earned + ' / ' + plan.total + '点　未採点 ' + missing + '問';
      const warnings = [];
      if (missing || edited) warnings.push('未採点の内容は提出に含みません。下書きは残ります。');
      if (plan.items.some(item => item.previousBest)) {
        warnings.push('合計の満点は現在の配点です。新基準の採点がある設問はその中の最高点を使い、旧基準のみの設問は当時の得点を引き継ぎます。');
      }
      $('exercise-set-warning').textContent = warnings.join(' ');
      $('exercise-set-summary').textContent = count
        ? '今回の対象は' + plan.targets.length + '問です。各問の最高点の答案と、不正解を含む未提出の採点履歴' + count + '件（コード・入力・実行結果・判定）を先生に送ります。'
        : '新しく提出できる採点記録はありません。';
      $('exercise-set-confirm').disabled = !count;
      this.plan = plan;
      $('exercise-set-dialog').showModal();
      $('exercise-set-title').focus();
    } catch (error) {
      if (!current()) return;
      this.messages.set(q.setId,error.message);
      throw error;
    } finally {
      if (this.previewRequest === request) this.cancelPreview();
    }
  }
  async submit() {
    const plan = this.plan;
    if (!plan || !this.active() || !plan.targets.length || this.host.question()?.setId !== plan.setId) return;
    this.plan = null;
    $('exercise-set-dialog').close();
    this.messages.set(plan.setId,'セットの提出を確認中です。');
    this.render(this.host.question(),true);
    let received = 0;
    let failed;
    try {
      failed = await this.book.submit(plan,(q,result) => {
        const key = questionKey(q);
        this.panel.readEpochs.set(key,(this.panel.readEpochs.get(key) || 0) + 1);
        this.panel.acceptState(q,result);
        this.messages.set(plan.setId,'受付済み ' + (++received) + ' / ' + plan.targets.length + '問');
        this.panel.render();
      });
    } catch (error) {
      this.messages.set(plan.setId,this.book.issues.get(plan.setId) || '受付状況を確認できません。再接続して「まとめて提出」で確認してください。');
      throw error;
    }
    const message = failed.length
      ? '受付済み ' + received + '問。' + failed.map(({q}) => q.title).join('、') + 'の受付は未確認です。「まとめて提出」で状況を確認して再試行してください。'
      : setName(plan.setId) + 'の' + received + '問を提出しました。';
    this.messages.set(plan.setId,message);
    this.host.notice(message,failed.length ? 'warning' : 'success',false);
  }
}
