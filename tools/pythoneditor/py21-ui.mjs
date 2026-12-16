import { py21AcquisitionKey, progressForPy21 } from './py21-assessment.mjs?v=20261215-py21-live1';
const $ = id => document.getElementById(id);

function table(root, headers, rows) {
  const wrapper = document.createElement('div');
  wrapper.className = 'py21-table-scroll';
  const table = document.createElement('table'), head = table.createTHead().insertRow();
  for (const name of headers) {
    const cell = document.createElement('th');
    cell.scope = 'col'; cell.textContent = name; head.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const record = body.insertRow();
    for (const value of row) {
      const cell = record.insertCell();
      if (typeof value === 'string') cell.textContent = value;
      else cell.append(value);
    }
  }
  wrapper.append(table);
  root.replaceChildren(wrapper);
}

export class Py21UI {
  constructor(host) {
    this.host = host;
    $('py21-progress-open').addEventListener('click', () => {
      this.renderProgress();
      host.openDialog($('py21-progress-dialog'));
    });
    $('py21-teacher-open').addEventListener('click', () => this.teacherSummary());
    $('py21-teacher-back').addEventListener('click', () => {
      this.resetTeacherDetail();
      this.detailOpener?.focus();
    });
  }
  acquired(setId) { return this.host.journal().responses[py21AcquisitionKey(setId)]?.answer === 'opened'; }
  requirements(sets) {
    return sets.map(set => {
      const required = set.questions.filter(q => this.host.rule(q)?.required);
      const accepted = required.filter(q => this.host.rating(q)?.earned != null).length;
      return `${set.title} 必須提出 ${accepted} / ${required.length}`;
    });
  }
  resetTeacherDetail() {
    $('py21-teacher-rows').hidden = false;
    $('py21-teacher-detail').hidden = true;
    $('py21-teacher-detail-rows').replaceChildren();
  }
  teacherDetail(person, set, catalogSet, opener) {
    this.detailOpener = opener;
    $('py21-teacher-detail-title').textContent = `${person.account}　${catalogSet?.title || set.setId}`;
    const rows = set.questions.map(q => [
      catalogSet?.questions.find(item => item.questionId === q.questionId)?.title || q.questionId,
      `${q.confirmed} / ${q.confirmationTotal}`,
      q.rating ? '提出済み' : q.required ? '要提出' : set.setId === 'py21nb' ? '対象外' : '任意',
      q.rating ? `★${q.rating.earned} / ${q.rating.total}` : '—'
    ]);
    table($('py21-teacher-detail-rows'), ['問題', '確認の到達', '提出', '評価'], rows);
    $('py21-teacher-rows').hidden = true;
    $('py21-teacher-detail').hidden = false;
    $('py21-teacher-back').focus();
  }
  async teacherSummary() {
    const button = $('py21-teacher-open'), root = $('py21-teacher-rows'), status = $('py21-teacher-status');
    this.resetTeacherDetail();
    this.detailOpener = null;
    root.replaceChildren();
    status.textContent = '個人GSSを確認しています…';
    this.host.openDialog($('py21-teacher-dialog'));
    button.disabled = true;
    const session = this.host.session();
    try {
      const result = await this.host.teacherSummary();
      if (session !== this.host.session() || !$('py21-teacher-dialog').open) return;
      const rows = result.students.flatMap(person => person.sets.map(set => {
        const catalogSet = session.catalog.sets.find(item => item.setId === set.setId);
        const name = catalogSet?.title || set.setId;
        const details = document.createElement('button');
        details.type = 'button';
        details.textContent = '見る';
        details.setAttribute('aria-label', `${person.account} ${name}の小問の内訳`);
        details.addEventListener('click', () => this.teacherDetail(person, set, catalogSet, details));
        return [person.account, person.role === 'demo' ? 'デモ生徒' : '試用教員', name,
          set.acquired ? '取得済み' : '記録未確認', `${set.cleared} / ${set.total}`,
          set.required ? `${set.requiredSubmitted} / ${set.required}` : '対象外',
          person.syncedAt ? new Date(person.syncedAt).toLocaleString('ja-JP') : '記録未確認',
          set.starTotal ? `★${set.starEarned} / ${set.starTotal}` : '—', details];
      }));
      status.textContent = '試用の記録を読み取りました。';
      table(root, ['試用アカウント', '区分', 'セット', '取得', 'クリア', '必須提出', '最終同期', '提出分の★', '内訳'], rows);
    } catch (error) {
      if (session === this.host.session()) status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }
  renderProgress() {
    const set = this.host.set();
    if (!set) return;
    $('py21-progress-title').textContent = `${set.title}の進捗`;
    const journal = this.host.journal();
    const rows = set.questions.map(q => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = q.title; button.disabled = !this.host.canOpen(q);
      if (q === this.host.question() && !this.host.quiz?.active) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => { $('py21-progress-dialog').close(); this.host.openQuestion(q); });
      if (q.kind === 'explanation') return ['解説', button, '—', this.host.explanationRead(q) ? '確認済み' : '未確認', '—', '—'];
      const acquired = journal.responses[py21AcquisitionKey(q.setId)]?.answer === 'opened' ? '取得済み' : '未取得';
      if (this.host.isExampleStep(q)) {
        const checks = this.host.exampleChecks(q);
        return ['例文練習', button, acquired, button.disabled ? '開始待ち' : `${checks.filter(test => test.passed).length} / ${checks.length}`, '—', '—'];
      }
      const check = progressForPy21(q, journal, this.host.entry(q).code, this.host.rule(q)), rating = this.host.rating(q);
      const submitted = rating?.earned != null && rating.total > 0;
      return [set.exerciseSets.find(item => item.setId === q.setId)?.title || q.setId, button, acquired,
        `${check.confirmed} / ${check.total}`,
        this.host.pendingReceipt(q) || (submitted ? '提出済み' : check.required ? '要提出' : '任意'),
        submitted ? `★${rating.earned} / ${rating.total}` : '未採点'];
    });
    const quiz = this.host.quiz;
    if (quiz?.available) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = '条件分岐の確認テスト';
      if (quiz.active) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => { $('py21-progress-dialog').close(); quiz.show(); });
      const { acquired, submission, evaluation } = quiz.progress();
      rows.push(['確認テスト', button, acquired, '—', submission, evaluation]);
    }
    $('py21-progress-status').textContent = this.requirements(set.exerciseSets).join('　');
    table($('py21-progress-rows'), ['区分', 'ステップ・問題', '取得', '動作確認', '提出', '評価'], rows);
    const scroll = $('py21-progress-rows').firstElementChild;
    const currentRow = scroll.querySelector('[aria-current="true"]')?.closest('tr');
    if (currentRow) requestAnimationFrame(() => {
      const distance = currentRow.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
      if ($('py21-progress-dialog').open && currentRow.isConnected) scroll.scrollTop += distance - scroll.clientHeight * .25;
    });
  }
  render() {
    const q = this.host.question(), rule = this.host.rule(q), receipt = $('py21-receipt');
    const exercise = !!rule && !this.host.isExampleStep(q);
    $('py21-check-panel').hidden = !exercise;
    receipt.hidden = true;
    if (!exercise) return;
    const journal = this.host.journal(), check = progressForPy21(q, journal, this.host.entry(q).code, rule), rating = this.host.rating(q);
    const pending = this.host.pendingReceipt(q);
    const graded = rating?.earned != null && rating.total > 0 ? `★${rating.earned} / ${rating.total}` : '';
    receipt.textContent = [pending || (graded ? '提出済み' : rule.required ? '要提出・未採点' : '任意提出'), graded].filter(Boolean).join('　');
    receipt.hidden = !receipt.textContent;
    $('py21-check-count').textContent = check.cleared ? `クリア ${check.confirmed} / ${check.total}` : `${check.confirmed} / ${check.total}`;
    $('py21-checks').replaceChildren(...check.cases.map(test => {
      const line = document.createElement('li');
      line.dataset.state = test.passed ? 'done' : test.attempted ? 'review' : 'pending';
      const star = this.host.checkStar(test.passed);
      star.removeAttribute('aria-hidden');
      star.setAttribute('role', 'img');
      star.setAttribute('aria-label', test.passed ? '確認済み' : '未確認');
      line.append(test.label, ' ', star);
      if (!test.passed && test.attempted) line.append(' 見直し');
      return line;
    }));
  }
}
