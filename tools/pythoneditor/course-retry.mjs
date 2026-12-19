// 復習の判定は、通常の提出用の記録と独立させる。
import { matchesCourseExampleRun } from './course-lesson.mjs?v=20261220-stage2';
import { isPy21DemoQuestion, py21DemoChecks, summarizePy21Demo } from './demo-py21.mjs?v=20261214-py21-substeps1';
import { assessmentCodeHash, evaluateAssessment, studyResults } from './local-assessment.mjs?v=20261220-stage3';

function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function button(label, action) {
  const control = element('button', label);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

// 確認結果は、今回の復習で実行した内容から求める。
export function reviewRun(question, { step, policy }, run, trials) {
  if (step) {
    const passed = matchesCourseExampleRun(step, run.code, run);
    return { passed, summary: passed ? '見本の動作を確認しました。' : '見本とコード・実行結果を見比べましょう。' };
  }
  if (isPy21DemoQuestion(question)) {
    return { checks: py21DemoChecks(question, summarizePy21Demo(trials), run.code) };
  }
  if (!policy || run.outcome !== 'success' || run.truncated) return {};
  const study = policy.study && studyResults(policy.study, trials, run.code);
  const assessment = evaluateAssessment(policy, {
    code: run.code,
    run: {
      outcome: run.outcome, codeHash: assessmentCodeHash(run.code), truncated: false,
      outputText: run.text, stdout: run.stdout, stderr: run.stderr || ''
    },
    ...(study && { evidence: study.evidence })
  });
  const summary = assessment.diagnostics.includes('markers_invalid')
    ? '雛形の採点範囲を示すコメントを確認しましょう。'
    : assessment.diagnostics.includes('answer_empty')
      ? '雛形の空欄を埋めてから実行しましょう。'
      : '復習での目安　' + assessment.earned + ' / ' + assessment.total + ' 点';
  return { checks: study?.cases, summary };
}

export function courseRetry(openDialog) {
  let active;
  function close() {
    if (!active) return;
    const { dialog, workspace } = active;
    active = null;
    workspace.dispose?.();
    dialog.close();
    dialog.remove();
  }
  function open(title, start) {
    if (active) return;
    const dialog = element('dialog', '', 'course-retry');
    dialog.setAttribute('aria-labelledby', 'course-retry-title');
    const heading = element('h2', '復習　' + title);
    heading.id = 'course-retry-title';
    heading.tabIndex = -1;
    heading.autofocus = true;
    const bar = element('div', '', 'course-retry-bar');
    const back = button('元の画面に戻る', leave);
    bar.append(heading, back);
    const warning = element('div', '', 'course-retry-return');
    const keep = button('復習を続ける', () => {
      warning.hidden = true;
      back.focus();
    });
    warning.append(element('p', 'この復習で入力した内容を消して、元の画面に戻りますか？'), keep, button('消して戻る', close));
    warning.hidden = true;
    const header = element('header');
    header.append(bar, warning);
    const content = element('div', '', 'course-retry-content');
    dialog.append(header, element('p', '元の下書き・★・提出結果はそのままです。復習の内容は保存・提出されません。', 'muted'), content);
    function leave() {
      if (!active?.workspace.dirty()) return close();
      warning.hidden = false;
      keep.focus();
    }
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (warning.hidden) leave();
      else keep.click();
    });
    dialog.addEventListener('close', () => { if (active?.dialog === dialog) close(); }, { once: true });
    document.body.append(dialog);
    openDialog(dialog);
    try {
      active = { dialog, workspace: start(content) };
    } catch (error) {
      dialog.close();
      dialog.remove();
      throw error;
    }
  }
  return { open, close, unsaved: () => !!active?.workspace.dirty() };
}
