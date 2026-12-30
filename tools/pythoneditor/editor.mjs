import { gradeSummary } from './exercise-grades.mjs?v=course-checks-1231';
import { allowCheckPreview, bindCheckKeys } from './course-practice-checks.mjs?v=ranges-1228';
import { createBlankGuide, createInputChecks, guidedInputs } from './exercise-guide.mjs?v=math-1227';
import { allowTabFocusWithEscape, preventCodePaste } from './code-keyboard.mjs?v=practice-input1';
import { LIMITS, APP, FORMAT, DRAFT_FILE_LIMITS, questionKey, validId, validateCatalog, validateDraft, stdinLines, readWorkVersion, newWorkVersion } from './core.mjs?v=course-checks-1231';
import { demoCatalog } from './demo.mjs?v=20261218-lesson-code1';
import { PY21_DEMO_SET, isPy21DemoQuestion, summarizePy21Demo, py21DemoChecks,
  py21PracticeSteps, py21PracticeParent, py21PracticeRef, py21PracticeTrialIndex } from './demo-py21.mjs?v=py47-checks-1228';
import { isPy21ReadRecord, loadPy21Material, py21LessonGroups, py21LessonStep, py21SourceLink } from './py21-lesson.mjs?v=checks-1226';
import { DraftStore, draftFileParts } from './storage.mjs?v=astra-max-fixes1';
import { PythonRunner } from './runner.mjs?v=course-checks-1231';
import { createSandbox } from './course-sandbox.mjs?v=graphs-1227';
import { classifyPythonError, errorFollowUps, errorHints } from './diagnostics.mjs?v=senpai-follow-up1';
import { ErrorHistoryStore } from './error-history.mjs?v=20261218-error-history1';
import { typesetProblemMath } from './course-math.mjs?v=math-1227';
import { renderPrompt } from './prompt.mjs?v=20261218-lesson-flow1';
import { CloudPanel } from './cloud-ui.mjs?v=20261218-lesson-flow1';
import { cloudConfig } from './cloud-config.mjs';
import { questionGroups, questionStructure, setRating, renderRating } from './navigation.mjs?v=20261017-school-trial1';
import { demoRatings } from './demo-ratings.mjs';
import { TeacherPreviewPanel } from './teacher-preview.mjs?v=20261016-preview-no-expiry1';
import { ConfirmationStore, CONFIRMATION_STORAGE_KEY, LEGACY_CONFIRMATION_STORAGE_KEY, py21TrialVersion } from './confirmation-store.mjs?v=course-checks-1231';
import { ConfirmationPanel } from './confirmation-ui.mjs?v=20261220-work-history-fixes';
import { AdvicePanel } from './advice-ui.mjs?v=20261217-error-advice1';
import { previousExerciseSet, hasPreviousExerciseSet, productionTestCatalog, productionTestEditorURL, productionTestExerciseRevision, productionTestStoragePrefix,
  productionTestUnit, restoreProductionTestLocation } from './production-test.mjs?v=course-checks-1231';
import { productionTestConfig } from './production-test-config.mjs?v=20261218-school-units1';
import { courseStepId, referenceParent, createCourseStepBadge, loadCourseLesson, matchesCourseExampleRun, missingCommentHint } from './course-lesson.mjs?v=course-checks-1231';
import { operatorSpacingTip } from './example-spacing.mjs?v=practice-input1';
import { cloudWorkStatus, journalCloudState, renderWorkStatus, setWorkTooltip } from './course-work-status.mjs?v=20261222-course-ui';
import { setupDisplaySettings } from './display-settings.mjs?v=20261221-python-display';
import { prepareLessonDisplay } from './course-lesson-display.mjs?v=py47-checks-1228';
import { studyGuidance } from './course-study-guidance.mjs?v=senpai-symbol-tips1';
import { studyKeyboardSymbol } from './course-keyboard.mjs?v=lesson-tips2';
const $ = id => document.getElementById(id);
// Only decoration is shared; the existing handlers retain their actions and labels.
function addOperationIcon(button, id) {
  if (!globalThis.JohoIcons) return;
  button.title ||= button.textContent.trim();
  button.prepend(JohoIcons.create(id, { className: 'tool-icon' }));
  button.classList.add('with-icon');
}
const entries = new Map(), outputs = new Map(), docs = new Map(), questionGroupTitles = new Map(), trialWrites = new Set(), trialRecordFailures = new Set();
let catalog, selectedSet, question, cm, store, runSnapshot, busy = false, pendingImport, pendingLegacySession;
const unpersistedDrafts = new Set(), updatedInAnotherTab = new Set();
const selectedDraftVersions = new Map();
const practicePositions = new Map();
let practiceComparisonRows = '';
let practiceSummaryKey = '';
let historyView;
let cloudPanel, confirmationStore, confirmationPanel, pendingConfirmationJournal, pendingJournalStore, advicePanel;
let demoConfirmationStore, demoProgress = new Map(), sourceLesson;
let demoRead = {}, demoMaterial, demoMaterialPending, demoMaterialFailed = false, markingRead = false;
let markedErrors = false, diagnosticHint, newErrorConversation = false;
const quoteMarks = [], errorLineMarks = [];
const errorHistory = new ErrorHistoryStore();
let pendingRequested=false;
let editGeneration=0;
let runGeneration=0;
let catalogGeneration=0;
let showDemoRatings=false;
let exerciseCheckKey = '';
let showExerciseBlanks, inputChecks, isStudyStarter;
const params = document.body.hasAttribute('data-course-unit-page')
  ? productionTestEditorURL(restoreProductionTestLocation(location.href, history.state)).searchParams
  : new URLSearchParams(location.search);
const productionTestMode = params.get('mode') === 'production-test';
const productionTest = productionTestMode ? productionTestUnit(params.get('unit')) : undefined;
const productionTestSchool = !!productionTest && productionTestConfig.enabled && (productionTestConfig.units?.includes(productionTest.id) ?? true);
const productionTestPrefix = productionTest ? productionTestStoragePrefix(productionTest) : '';
const teacherPreviewMode = params.get('mode') === 'teacher-preview';
const schoolTrialMode = params.get('mode') === 'school-trial';
const py21Mode = schoolTrialMode && params.get('pilot') === 'py21';
let reopenQuiz = py21Mode && params.get('view') === 'quiz';
let productionPanel, productionPublicCatalog, productionCourse, courseRetry, courseSenpai, studyResults;
let py21UI, py21Quiz, py21, py21Course, trialStoragePrefix = '', trialSuspended = false, removeJournalListener;
let restoreTrialCodeFocus = false;
const includesVersion = version => py21Mode === py21TrialVersion(version);
const requested = { set: params.get('set'), question: params.get('question') || params.get('practice'), version: params.get('version') };
const savedNotices = new Map();
let latestNotice;
for (const value of Object.values(requested)) if (value && !validId(value)) {
  showNotice('URLのIDが不正です。問題一覧から選んでください。', 'warning', false, { group: 'course-location' });
}
pendingRequested=(teacherPreviewMode||schoolTrialMode||productionTestSchool||cloudConfig.enabled)&&!!(requested.set||requested.question);
function setStatusText(element, message, tone) {
  element.dataset.tone = tone;
  if (element.textContent !== message) element.textContent = message;
}
function isAlertTone(tone) { return tone === 'error' || tone === 'warning'; }
function renderNotices() {
  const alerts = new Map();
  for (const group of savedNotices.values()) for (const [message, tone] of group) alerts.set(message, tone);
  if (latestNotice && isAlertTone(latestNotice.tone)) alerts.set(latestNotice.message, latestNotice.tone);
  const tone = [...alerts.values()].includes('error') ? 'error' : alerts.size ? 'warning' : latestNotice?.tone ?? 'info';
  const message = alerts.size ? [...alerts.keys()].join('\n') : latestNotice?.message ?? '';
  setStatusText($('notice'), message, tone);
  $('status-menu').dataset.tone = tone;
  $('status-menu').classList.toggle('has-alert', alerts.size > 0);
}
function clearConnectionNotices() {
  savedNotices.delete('connection');
  renderNotices();
}
function showNotice(message, level = 'info', reveal = false, { group, preserveAlert = false } = {}) {
  const tone = level === true ? 'error' : level || 'info';
  const needsAttention = isAlertTone(tone);
  if (productionTestSchool && group && needsAttention) {
    if (!savedNotices.has(group)) savedNotices.set(group, new Map());
    savedNotices.get(group).set(message, tone);
  } else if (!preserveAlert || needsAttention || !isAlertTone(latestNotice?.tone)) latestNotice = { message, tone };
  renderNotices();
  if (needsAttention || reveal) {
    closeMenus();
    const inRecovery = needsAttention && !$('course-reconnect-panel').hidden;
    if (inRecovery) {
      const issue = $('course-reconnect-issue');
      setStatusText(issue, message, tone);
      issue.hidden = false;
    }
    if (!inRecovery || group === 'connection') $('status-menu').open = true;
  }
}
function expandedCourseSaveButton() {
  return $('course-save-controls').querySelector('.course-save-toggle[aria-expanded="true"]');
}
function closeCourseSave(restoreFocus = false) {
  const toggle = expandedCourseSaveButton();
  if (!toggle) return;
  const panel = $(toggle.getAttribute('aria-controls'));
  const focusInside = panel.contains(document.activeElement);
  toggle.setAttribute('aria-expanded', 'false');
  if (panel.hasAttribute('popover') && panel.matches(':popover-open')) panel.hidePopover();
  panel.hidden = true;
  if (restoreFocus && focusInside) toggle.focus({ preventScroll: true });
}
function closeMenus(restoreFocus=false) {
  const focused = document.activeElement?.closest('.topbar .menu[open]');
  const settings = $('settings-menu');
  const opener = focused ?? (settings.open ? settings : null);
  for (const menu of document.querySelectorAll('.topbar .menu[open]')) menu.open = false;
  closeCourseSave(restoreFocus);
  if (restoreFocus) opener?.querySelector(':scope > summary')?.focus();
}
function placeCourseSave() {
  const toggle = expandedCourseSaveButton();
  if (!toggle) return;
  const panel = $(toggle.getAttribute('aria-controls'));
  const anchor = toggle.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const right = left + (viewport?.width ?? document.documentElement.clientWidth);
  const viewportTop = viewport?.offsetTop ?? 0;
  const top = Math.max(viewportTop, $('editor-header').getBoundingClientRect().bottom);
  const bottom = viewportTop + (viewport?.height ?? innerHeight);
  if (!anchor.width || anchor.bottom <= top || anchor.top >= bottom) {
    closeCourseSave(true);
    return;
  }

  const margin = 8, gap = 6;
  const above = Math.max(0, anchor.top - gap - top - margin);
  const below = Math.max(0, bottom - margin - anchor.bottom - gap);
  panel.style.maxWidth = (right - left - 2 * margin) + 'px';
  const opensUp = below < panel.scrollHeight && above > below;
  panel.style.maxHeight = (opensUp ? above : below) + 'px';
  panel.style.left = Math.max(left + margin, Math.min(anchor.right, right - margin) - panel.offsetWidth) + 'px';
  panel.style.top = opensUp ? 'auto' : (anchor.bottom + gap) + 'px';
  panel.style.bottom = opensUp ? (innerHeight - anchor.top + gap) + 'px' : 'auto';
}
function setupCourseSaveMenu(tooltip) {
  const controls = $('course-save-controls'), fileActions = $('course-file-actions');
  $('course-save-browser-actions').append($('save-browser'), $('restore-browser'));
  $('course-save-cloud-actions').append($('save-cloud'), $('open-cloud'));
  fileActions.append($('save-file'), $('open-file'), $('finish-work'));
  fileActions.hidden = false;
  $('file-menu').remove();
  const info = $('status-menu').querySelector('summary');
  info.title = '接続・採点結果とお知らせ、ファイルの保存・読み込み';
  info.setAttribute('aria-label', info.title);
  setWorkTooltip(info, info.title);
  $('save-help-file').textContent = 'このMacに作業の控えを残すには、右上のⓘから「ファイルに保存…」（⌘S）を選びます。';
  $('save-help-browser').textContent = 'コード欄のブラウザとクラウドのアイコンから、保存先ごとに保存したり、下書きを開いたりできます。ブラウザの自動保存と明示保存は別に保持します。';
  $('save-help-finish').textContent = '右上のⓘの「作業を終了…」から、作業の控えをファイルに保存できます。';
  const menus = [...controls.querySelectorAll('.course-save-toggle')].map(toggle =>
    [$(toggle.getAttribute('aria-controls')), toggle]);
  for (const [panel, toggle] of menus) {
    // 小窓と重なっても保存メニューを前面に置く。DOM上の順序と開閉手順は共通。
    if (typeof panel.showPopover === 'function') panel.setAttribute('popover', 'manual');
    toggle.addEventListener('click', () => {
      const open = panel.hidden;
      closeMenus();
      tooltip?.hide();
      if (open) {
        panel.hidden = false;
        if (panel.hasAttribute('popover')) panel.showPopover();
        toggle.setAttribute('aria-expanded', 'true');
        placeCourseSave();
      }
      toggle.focus({ preventScroll: true });
    });
    for (const element of [toggle, panel]) {
      element.addEventListener('focusout', event => {
        const next = event.relatedTarget;
        if (!panel.hidden && next && next !== toggle && !panel.contains(next)) closeCourseSave();
      });
    }
  }
  addEventListener('resize', placeCourseSave);
  addEventListener('scroll', placeCourseSave, true);
  window.visualViewport?.addEventListener('resize', placeCourseSave);
  window.visualViewport?.addEventListener('scroll', placeCourseSave);
  // マウスクリックでボタンにフォーカスしないブラウザでも、閉じた後は入口へ戻す。
  for (const [actions, opener] of [...menus, [fileActions, info]]) {
    actions.addEventListener('click', event => {
      if (event.target.closest('button')) opener.focus({ preventScroll: true });
    }, { capture: true });
  }
  const connect = $('cloud-connect'), panelConnect = $('course-save-connect');
  panelConnect.addEventListener('click', () => connect.click());
  const updateConnectionAction = () => {
    panelConnect.disabled = connect.disabled;
    const label = connect.getAttribute('aria-label');
    if (label && panelConnect.textContent !== label) panelConnect.textContent = label;
  };
  const observer = new MutationObserver(updateConnectionAction);
  observer.observe(connect, { attributes: true, attributeFilter: ['disabled', 'aria-label'] });
  updateConnectionAction();
  addEventListener('pagehide', () => observer.disconnect(), { once: true });
}
function setupSchoolLoginGuide() {
  const login = $('cloud-login'), connect = $('cloud-connect'), guide = $('school-login-guide'), opener = $('school-login-help');
  // 案内の有効範囲は、既存モードが設定したログイン用リンクに合わせる。
  const available = !login.hidden && login.hasAttribute('href');
  guide.hidden = opener.hidden = !available;
  if (!available) return;
  connect.setAttribute('aria-describedby', 'school-login-intro');
  const update = () => login.setAttribute('aria-disabled', String(connect.disabled));
  const observer = new MutationObserver(update);
  observer.observe(connect, { attributes: true, attributeFilter: ['disabled'] }); update();
  addEventListener('pagehide', () => observer.disconnect(), { once: true });
  login.addEventListener('click', event => {
    if (connect.disabled) {
      event.preventDefault();
      $('school-login-action-status').textContent = '学校連携の処理中です。保存・提出の結果を確認してから開き直してください。コードと送信控えは保持しています。';
      return;
    }
    $('school-login-action-status').textContent = '別タブでログインを確認した後、エディタへ戻って上部のアカウント接続ボタンで再接続してください。';
  });
  opener.addEventListener('click', () => {
    closeMenus(); $('status-menu').open = true;
    $('school-login-troubleshooting').open = true;
    $('school-login-troubleshooting-title').focus();
  });
}
function canVersionDraft(q) {
  return !!productionTest && q?.kind === 'code' && !q.useExistingQuestionCode;
}
// 古いブラウザ共通の選択は初回再開に使い、以後の選択はこのタブに記録する。
function draftSelectionKey(q) { return 'work.' + questionKey(q); }
function tabSelectionKey(q) {
  return 'joho.pythoneditor.tab.' + trialStoragePrefix + productionTestPrefix + draftSelectionKey(q);
}
function rememberWorkSelection(q, version) {
  selectedDraftVersions.set(questionKey(q), version);
  sessionStorage.setItem(tabSelectionKey(q), version);
}
// 4-7 は従来の作業版そのものを①として開き、②だけを同じ版の確認用下書きにする。
function practiceParent(ref) {
  const work = readWorkVersion(ref?.version);
  if (!work) return null;
  const practice = sourceLesson?.step({ ...ref, version: work.materialVersion })?.practice;
  return py21PracticeParent(ref, practice?.instructions.length);
}
function practiceRef(work, index) {
  if (index === 0 && productionCourse?.unit.id === 'py47') return work;
  return py21PracticeRef(work, index);
}
function guidedPracticeSteps(q, work = workQuestion(q)) {
  const practice = sourceLesson?.step(q)?.practice;
  if (practice) return practice.instructions;
  return productionCourse?.unit.id === 'py21' && work && practiceRef(work, 0) ? py21PracticeSteps(q) : [];
}
function workQuestion(q = question) {
  if (!canVersionDraft(q) || readWorkVersion(q.version)) return q;
  const key = questionKey(q);
  if (!selectedDraftVersions.has(key)) {
    let selected = q.version;
    try {
      const choice = sessionStorage.getItem(tabSelectionKey(q)) ?? store?.last(undefined, draftSelectionKey(q))?.version;
      if (readWorkVersion(choice)?.materialVersion === q.version && hasWorkDraft(q, { ...q, version: choice }))
        selected = choice;
      rememberWorkSelection(q, selected);
    } catch { selectedDraftVersions.set(key, selected); }
  }
  const version = selectedDraftVersions.get(key);
  return version === q.version ? q : { ...q, version };
}
function practiceReferences(q, work) {
  return guidedPracticeSteps(q, work).map((_, index) => practiceRef(work, index));
}
function workDrafts(q, work) {
  const refs = practiceReferences(q, work);
  return refs[0] === work ? refs : [work, ...refs];
}
function hasWorkDraft(q, work) {
  return workDrafts(q, work).some(ref => localDraftExists(ref));
}
function practicePosition(q, work = workQuestion(q), steps = guidedPracticeSteps(q, work)) {
  const key = questionKey(work);
  if (!practicePositions.has(key)) {
    let saved;
    try { saved = store?.last(undefined, 'checks.' + key); }
    catch (error) { showNotice('確認の再開位置を読み込めませんでした。' + error.message, true); }
    const paired = sourceLesson?.step(q)?.practice;
    const trials = paired ? [] : workTrials(q, work);
    const complete = paired ? [] : py21DemoChecks(q, summarizePy21Demo(trials));
    const firstPending = complete.findIndex(check => !check.passed);
    const resume = paired ? 0 : firstPending === -1 ? steps.length - 1 : firstPending;
    const index = Number.isInteger(saved?.index) && saved.index >= 0 && saved.index < steps.length ? saved.index : resume;
    const reached = Number.isInteger(saved?.reached) && saved.reached >= index && saved.reached < steps.length ? saved.reached : index;
    const existing = practiceReferences(q, work).reduce((last, ref, number) => localDraftExists(ref) ? number : last, -1);
    const legacyReached = saved ? -1 : trials.reduce((last, trial) => Math.max(last, py21PracticeTrialIndex(trial)), -1);
    practicePositions.set(key, { index, reached: Math.max(reached, existing, legacyReached) });
  }
  return practicePositions.get(key);
}
function rememberPracticePosition(work, position) {
  const key = questionKey(work);
  practicePositions.set(key, position);
  try { store?.last(position, 'checks.' + key); }
  catch (error) { showNotice('確認の再開位置を保存できません。コードは保持しています。' + error.message, true); }
}
function draftQuestion(q = question) {
  const work = workQuestion(q), steps = guidedPracticeSteps(q, work);
  return steps.length ? practiceRef(work, practicePosition(q, work, steps).index) : work;
}
function draftKey(q = question) { return questionKey(draftQuestion(q)); }
function materialQuestion(ref) {
  const work = readWorkVersion(ref?.version);
  const check = practiceParent(ref);
  if (!work) return ref;
  return catalog?.sets.flatMap(set => set.questions)
    .find(q => canVersionDraft(q) && q.questionId === ref.questionId && q.version === work.materialVersion &&
      (!check || check.index < guidedPracticeSteps(q, q).length));
}
function findDraftQuestion(ref) {
  const canonical = materialQuestion(ref);
  if (!canonical) return undefined;
  const q = catalog?.sets.flatMap(set => set.questions).find(q => questionKey(q) === questionKey(canonical));
  if (!q) return;
  const check = practiceParent(ref);
  const version = check?.version ?? ref.version;
  const work = q.version === version ? q : { ...q, version };
  return check ? practiceRef(work, check.index) : work;
}
function currentEntry(q = question) { return draftEntry(draftQuestion(q)); }
function draftEntry(q) {
  const key = questionKey(q);
  if (!entries.has(key)) {
    let stored;
    try { stored = store?.read(q); } catch (e) { showNotice(e.message, true); }
    entries.set(key, stored || { questionId: q.questionId, version: q.version, code: q.templateCode, stdin: '', updatedAt: '', practiced: false });
  }
  return entries.get(key);
}
function visibleRun(q) { return outputs.get(draftKey(q)); }
function preparePracticeDraft(q, inherited) {
  const steps = guidedPracticeSteps(q);
  if (!steps.length) return;
  const work = workQuestion(q), { index } = practicePosition(q, work, steps);
  const ref = practiceRef(work, index);
  if (localDraftExists(ref)) return;
  const practice = sourceLesson?.step(q)?.practice;
  if (practice) {
    if (index === 0) return;
    const entry = draftEntry(ref);
    entry.code = practice.inherit((inherited ?? draftEntry(work)).code);
    entry.updatedAt = new Date().toISOString();
    saveAuto(entry);
    return;
  }
  const legacy = draftEntry(work);
  const fromLegacy = legacy.updatedAt && !practiceReferences(q, work).some(localDraftExists);
  const previousTrial = !inherited && !fromLegacy
    ? workTrials(q, work).filter(trial => py21PracticeTrialIndex(trial) === index).sort((a, b) => b.at.localeCompare(a.at))[0]
    : null;
  const seed = inherited ?? (fromLegacy ? legacy : previousTrial);
  if (seed) {
    const entry = draftEntry(ref);
    Object.assign(entry, { code: seed.code, stdin: seed.stdin || '', updatedAt: new Date().toISOString() });
    saveAuto(entry);
  }
}
function codeValue() { return cm ? cm.getValue() : $('code').value; }
function literalQuoteKey(event) {
  return !event.defaultPrevented && event.cancelable && !event.isComposing && event.keyCode !== 229
    && !event.altKey && !event.ctrlKey && !event.metaKey && (event.key === '"' || event.key === "'");
}
function deleteLeadingIndent(editor) {
  if (editor.somethingSelected() || editor.listSelections().length !== 1) return false;
  const cursor = editor.getCursor();
  const leading = editor.getLine(cursor.line).slice(0, cursor.ch);
  if (!/^ +$/.test(leading)) return false;
  const unit = editor.getOption('indentUnit');
  const count = cursor.ch % unit || unit;
  editor.replaceRange('', { line: cursor.line, ch: cursor.ch - count }, cursor, '+delete');
  return true;
}
function isPracticeCodeInput() {
  return question?.kind === 'code' && (!!productionTest || schoolTrialMode || isExampleStep(question));
}
function mountCodeMirror() {
  if (!globalThis.CodeMirror) return;
  const runFromKeyboard = () => run();
  const editor = CodeMirror.fromTextArea($('code'), {
    mode: 'python', readOnly: true, lineNumbers: true, indentUnit: 4, tabSize: 4, viewportMargin: 20, lineWrapping: true,
    extraKeys: { Tab: editor => editor.somethingSelected() ? editor.indentSelection('add') : editor.replaceSelection(' '.repeat(4), 'end'),
      'Cmd-Enter': runFromKeyboard, 'Ctrl-Enter': runFromKeyboard, 'Shift-Enter': runFromKeyboard }
  });
  editor.getWrapperElement().setAttribute('aria-label', 'Pythonコード');
  const input = editor.getInputField();
  input.setAttribute('aria-label', 'Pythonコード');
  input.setAttribute('aria-describedby', 'code-keyboard-hint');
  allowTabFocusWithEscape(editor);
  preventCodePaste($('code'), editor, isPracticeCodeInput);
  editor.on('keydown', (active, event) => {
    const plainKey = !event.isComposing && event.keyCode !== 229 && !event.altKey && !event.ctrlKey && !event.metaKey;
    if (active.isReadOnly()) return;
    if (plainKey && event.key === 'Backspace' && !event.shiftKey && !event.defaultPrevented &&
        event.cancelable && deleteLeadingIndent(active)) {
      event.preventDefault();
      return;
    }
    if (!literalQuoteKey(event)) return;
    event.preventDefault();
    active.replaceSelections(active.listSelections().map(() => event.key), 'end', '+input');
  });
  editor.on('renderLine', renderIndentGuides);
  editor.on('change', dirty);
  editor.on('update', () => {
    // CodeMirrorのガター内にある警告ボタンを読み上げ対象にする。
    for (const marker of editor.getWrapperElement().querySelectorAll('.error-hint-marker')) marker.closest('.CodeMirror-gutter-wrapper')?.removeAttribute('aria-hidden');
  });
  return editor;
}
let practiceMark;
function highlightPracticeChange(q, reveal = false) {
  if (!cm) return;
  const practice = sourceLesson?.step(q)?.practice;
  const doc = cm.getDoc();
  const target = practice && practicePosition(q).index === 1 && practice.target(cm.getValue());
  if (!reveal && practiceMark?.doc === doc && target && practiceMark.handle === doc.getLineHandle(target.line) &&
      practiceMark.span.find()?.from.ch === target.from && practiceMark.span.find()?.to.ch === target.to) return;
  if (practiceMark) {
    const { doc, handle, span } = practiceMark;
    span.clear();
    doc.removeLineClass(handle, 'background', 'p47-change-line');
    practiceMark = null;
  }
  if (!target) return;
  const { line, from, to } = target;
  const handle = doc.addLineClass(line, 'background', 'p47-change-line');
  const span = doc.markText({ line, ch: from }, { line, ch: to }, { className: 'p47-change-value' });
  practiceMark = { doc, handle, span };
  if (reveal) {
    const cursor = { line, ch: practice.name === 'hash' ? doc.getLine(line).length : from };
    doc.setCursor(cursor);
    requestAnimationFrame(() => {
      if (practiceMark?.span === span && cm.getDoc() === doc && !practiceSummaryKey) cm.scrollIntoView(cursor, 48);
    });
  }
}
function setCode(value, q) {
  if (cm) {
    const key = draftKey(q);
    if (!docs.has(key)) {
      const doc = new CodeMirror.Doc(value, 'python');
      if (value === q.templateCode) {
        const step = sourceLesson?.step(q);
        if (Number.isInteger(step?.startLine)) doc.setCursor(step.startLine, 0);
      }
      docs.set(key, doc);
    }
    if (cm.getDoc() !== docs.get(key)) cm.swapDoc(docs.get(key));
    if (cm.getValue() !== value) cm.setValue(value);
    highlightPracticeChange(q, true);
    cm.setOption('readOnly', q.kind === 'observation' || q.kind === 'confirmation');
    cm.refresh();
  } else { $('code').value = value; $('code').readOnly = q.kind === 'observation' || q.kind === 'confirmation'; }
}
function renderIndentGuides(editor, line, element) {
  const whitespace = line.text.match(/^[ \t]+/)?.[0];
  if (!whitespace) return;
  const step = editor.getOption('indentUnit');
  const columns = CodeMirror.countColumn(whitespace, null, editor.getOption('tabSize'));
  const width = Math.floor(columns / step) * step;
  if (!width) return;
  // A decorative layer over leading whitespace keeps code, caret and selection intact.
  element.classList.add('cm-indent-guides');
  element.style.setProperty('--indent-guide-width', `${width}ch`);
  element.style.setProperty('--indent-guide-step', `${step}ch`);
}
function dirty() {
  if (busy || !question || question.kind === 'explanation') return;
  clearErrorMarkers();
  editGeneration++;
  const e = currentEntry();
  if (question.kind !== 'confirmation') e.code = codeValue();
  if (sourceLesson?.step(question)?.practice) highlightPracticeChange(question);
  e.stdin = $('stdin').value;
  e.updatedAt = new Date().toISOString(); e.practiced = false;
  saveAuto(e); updateProgress(); renderOutput();cloudPanel?.render();
}
function saveAuto(e) {
  const key = questionKey(e);
  try {
    if (!store) throw new Error('ブラウザ保存が利用できません。ファイルに保存してください。');
    store.write(e, 'auto');
    unpersistedDrafts.delete(key);
    updatedInAnotherTab.delete(key);
    setStatusText($('save-status'), 'ブラウザに自動保存済み', 'success');
  } catch (error) { unpersistedDrafts.add(key); setStatusText($('save-status'), '自動保存に失敗（コードは保持）', 'error'); showNotice(error.message, true); }
  cloudPanel?.edited(e);
}
function stateLabel(q) {
  if (q.kind === 'explanation') return explanationRead(q) ? '確認済み' : '未確認';
  if (isExampleStep(q) && exampleCleared(q)) return 'クリア';
  const e = currentEntry(q);
  if (q.kind === 'observation') return '確認問題';
  if (q.kind === 'confirmation') return confirmationPanel?.label(q) || '確認問題';
  if (e.practiced) return '実行済み';
  return e.code !== q.templateCode || e.updatedAt ? '編集中' : '未入力';
}
function lessonReference(q) {
  return py21Mode ? py21Course.trialLessonReference(q) : q;
}
function lessonStep(q) {
  return py21LessonStep(lessonReference(q)) || sourceLesson?.step(q);
}
function isOptionalLessonStep(q) {
  return !!referenceParent(q?.questionId) || lessonStep(q)?.difficulty === 'extension';
}
function isExampleStep(q) {
  return isPy21DemoQuestion(lessonReference(q)) || sourceLesson?.step(q)?.question.kind === 'code';
}
function exampleKey(q, index = 1) {
  return questionKey(q) + '-practice-' + index;
}
function draftWorkId(q, ref = draftQuestion(q)) {
  return canVersionDraft(q) ? readWorkVersion(practiceParent(ref)?.version ?? ref.version)?.id ?? 'first' : undefined;
}
function workTrials(q, ref = draftQuestion(q)) {
  return currentJournalStore(q).trials([q], { workId: draftWorkId(q, ref) });
}
function exampleWorkKey(q, workId) {
  return workId === 'first' ? questionKey(q) + '-practice-first'
    : 'work-' + workId + '/' + q.questionId + '-practice-1';
}
function practiceResultKey(q, workId, index) {
  return exampleWorkKey(q, workId) + '-result-' + (index + 1);
}
function versionExampleChecks(q, earned) {
  const workId = draftWorkId(q);
  if (!workId) return null;
  if (!sourceLesson?.step(q)) {
    const includeRuns = productionCourse?.unit.id === 'py21' && earned.length > 1;
    const code = guidedPracticeSteps(q).length ? undefined : effectiveCode(q);
    return py21DemoChecks(q, summarizePy21Demo(workTrials(q), { includeRuns }), code);
  }
  const journal = currentJournalStore(q);
  const passed = journal.response(exampleWorkKey(q, workId))?.answer === 'passed';
  const practice = sourceLesson.step(q).practice;
  if (practice) {
    return practice.instructions.map((_, i) => {
      const answer = journal.response(practiceResultKey(q, workId, i))?.answer;
      const comparison = practice.comparison(i, answer);
      const run = outputs.get(questionKey(practiceRef(workQuestion(q), i)));
      if (comparison && run?.examplePassed === false) comparison.latestMismatch = true;
      return { passed: !!comparison || i === 0 && passed, comparison, attempted: !!run && !runner.active };
    });
  }
  return [{ ...earned[0], passed, attempted: passed || !!visibleRun(q) && !runner.active }];
}
function exampleChecks(q, code) {
  const step = sourceLesson?.step(q);
  if (!step) return py21DemoChecks(lessonReference(q), demoProgress, code);
  return [{
    label: step.prefilled ? '入力済みの見本を実行' : '見本を入力して実行',
    passed: demoRead[exampleKey(q)]?.answer === 'passed',
    attempted: visibleRun(q)?.outcome === 'success'
  }];
}
function exampleCleared(q) {
  const checks = exampleChecks(q);
  return checks.length > 0 && checks.every(check => check.passed);
}
function isLessonSet(set) {
  return py21Mode || set?.setId === PY21_DEMO_SET || !!sourceLesson && set?.setId === sourceLesson.set.setId;
}
function activityLabel(q) { return sourceLesson?.step(q)?.activityLabel; }
function explanationRead(q) {
  const step = sourceLesson?.step(q);
  if (step?.activityLabel) return step.activityProgress === step.checkCount;
  if (demoRead[questionKey(q)]?.answer === 'read') return true;
  // 4-7はブラウザ内の旧「手順」「デモ」も統合後の1項目として表示する。
  return step?.previousReadingKeys?.some(key => demoRead[key]?.answer === 'read') ?? false;
}
function demoProgressLabels(set) {
  const examples = set.questions.filter(isExampleStep);
  const practice = examples.filter(q => !referenceParent(q.questionId));
  const references = examples.filter(q => referenceParent(q.questionId));
  const experiments = set.questions.filter(q => activityLabel(q) === '実験');
  const cases = set.questions.filter(q => activityLabel(q) === 'ケース');
  const explanations = set.questions.filter(q => q.kind === 'explanation' && !activityLabel(q));
  // 統合前の既読記録も保持し、教員集計と同じ単位で数える。
  const prior = (sourceLesson?.priorReadings ?? []).filter(q => !sourceLesson.step(q)?.localAlias);
  const covered = prior.filter(q => {
    const current = set.questions.find(step => step.questionId === courseStepId(q.questionId));
    return current && (explanationRead(q) ||
      (current.kind === 'explanation' ? explanationRead(current) : exampleCleared(current)));
  });
  return {
    practice: `例文練習 ${practice.filter(exampleCleared).length} / ${practice.length} クリア` +
      (references.length ? `　以前の例文 ★${references.filter(exampleCleared).length}/${references.length}` : ''),
    reading: `解説 ${explanations.filter(explanationRead).length + covered.length} / ${explanations.length + prior.length} 確認済み` +
      (experiments.length ? '　全条件を確認した実験 ' + experiments.filter(explanationRead).length + ' / ' + experiments.length : '') +
      (cases.length ? '　ケース ' + cases.filter(explanationRead).length + ' / ' + cases.length + ' 完了' : '')
  };
}
function adjacentQuestion(offset) {
  const steps = productionCourse ? productionCourse.steps(selectedSet) : selectedSet?.questions;
  const active = productionCourse?.activePractice;
  const parent = !active && referenceParent(question?.questionId);
  if (parent) return offset > 0 ? steps?.find(q => q.questionId === parent) : undefined;
  const index = (active ? steps?.findIndex(step => step.questionId === active) : steps?.indexOf(question)) ?? -1;
  return index >= 0 ? steps[index + offset] : undefined;
}
function renderPracticeReminder() {
  const questions = selectedSet.questions;
  const index = questions.indexOf(question);
  const earlierPractice = index > 0 && !referenceParent(question.questionId) && lessonStep(question)
    ? questions.slice(0, index).find(q => isExampleStep(q) && !isOptionalLessonStep(q) && !exampleCleared(q))
    : undefined;
  const reminder = $('py21-practice-warning');
  const message = earlierPractice ? `注意　先に例文練習「${earlierPractice.title}」をクリアしてから進みましょう。` : '';
  reminder.hidden = !earlierPractice;
  if (reminder.textContent !== message) reminder.textContent = message;
}
function checkStar(passed) {
  const star = document.createElement('span');
  star.className = 'py21-check-star';
  star.dataset.complete = String(passed);
  star.textContent = passed ? '★' : '☆';
  star.setAttribute('aria-hidden', 'true');
  return star;
}
function renderStepStatus(element, q) {
  if (activityLabel(q)) {
    const step = sourceLesson.step(q);
    const done = explanationRead(q);
    if (step.study) element.dataset.caseDone = String(done);
    element.textContent = (step.study ? 'ケース ' : '') + (done ? '✓ ' : '○ ') +
      step.activityText + (step.pendingSave ? '・未保存' : '');
    return;
  }
  const explanation = q.kind === 'explanation';
  // 4-7は見本を実行した6件だけを節の★に集計する。旧「手順」「デモ」も既読のまま。
  if (explanation && sourceLesson?.set.setId === 'demo-py47') {
    element.textContent = (explanationRead(q) ? '解説 ✓ 確認済み' : '解説 ○ 未確認') +
      (sourceLesson.step(q)?.pendingSave ? '・未保存' : '');
    return;
  }
  const checks = explanation ? [explanationRead(q)] : exampleChecks(q).map(test => test.passed);
  const count = checks.filter(Boolean).length;
  const stars = document.createElement('span');
  stars.className = 'py21-step-stars';
  stars.setAttribute('role', 'img');
  stars.setAttribute('aria-label', explanation ? (count ? '確認済み' : '未確認') : `${checks.length}件中${count}件を確認済み`);
  stars.append(...checks.map(checkStar));
  element.replaceChildren(explanation ? '解説' : '例文練習', stars);
}
function renderCourseSectionStars() {
  for (const group of $('question-list').querySelectorAll('.course-step-group')) {
    const stars = [...group.querySelectorAll('.py21-step-stars .py21-check-star')];
    const earned = stars.filter(star => star.dataset.complete === 'true').length;
    const score = group.querySelector('.course-step-score');
    if (!stars.length && sourceLesson?.set.setId === 'demo-py47') {
      const cases = [...group.querySelectorAll('[data-case-done]')];
      const done = cases.filter(item => item.dataset.caseDone === 'true').length;
      score.classList.remove('py21-check-star');
      score.textContent = `✓${done}/${cases.length}`;
      score.dataset.complete = String(done > 0);
      score.setAttribute('aria-label', `ケース${cases.length}件中${done}件を確認済み`);
      continue;
    }
    score.textContent = `★${earned}/${stars.length}`;
    score.dataset.complete = String(earned > 0);
    score.setAttribute('aria-label', `獲得した星は${stars.length}個中${earned}個`);
  }
}
function exercisePolicy(q) {
  if (!productionTest || !q) return;
  return (cloudPanel?.client?.policy(q) ??
    cloudPanel?.activeSession?.assessments.find(policy => questionKey(policy) === questionKey(q)));
}
function exerciseStudy(q) {
  return exercisePolicy(q)?.study;
}
function renderExerciseChecks() {
  if (!productionTest) return;
  showExerciseBlanks(question, cm);
  const stage = cloudPanel?.activeSession?.stage;
  const edition = $('course-exercise-edition');
  if (!productionCourse?.legacyExercises) {
    const originalSet = previousExerciseSet(question) || question.setId;
    edition.hidden = !stage?.exerciseArchive || !productionTest.exercises.includes(question.setId) ||
      !hasPreviousExerciseSet(originalSet) || question.version === 'py32a-functions-20261227-v1';
    if (!edition.hidden) {
      $('course-exercise-edition-link').textContent = '旧版の下書き・提出を開く';
      productionCourse?.updateExerciseEditionLink();
    }
  }
  const study = exerciseStudy(question);
  const panel = $('course-exercise-check'), list = $('course-exercise-cases');
  const grouped = guidedInputs(question, study);
  if (!grouped) inputChecks.reset();
  panel.hidden = !study || grouped;
  if (!study) { exerciseCheckKey = ''; list.replaceChildren(); return; }
  const key = questionKey(question);
  if (exerciseCheckKey !== key) {
    exerciseCheckKey = key;
    list.replaceChildren(...(grouped ? [] : study.cases).map(item => {
      const row = document.createElement('li'), button = document.createElement('button'), state = document.createElement('span');
      button.type = 'button';
      const action = item.label.replace(/を入力(?:する)?(?=$|[（(])/, 'で実行');
      button.textContent = action !== item.label || action.includes('実行') ? action : action + '（実行）';
      button.addEventListener('click', () => { if (questionKey(question) === key) run(item); });
      state.className = 'status-text';
      row.append(button, ' ', state);
      return row;
    }));
  }
  for (const button of list.querySelectorAll('button')) button.disabled = runner.active || trialSuspended;
  if (runner.active) { inputChecks.lock(true); return; }
  const code = effectiveCode(question);
  // 旧版の雛形が残っているときも、採点と同じ未記入扱いにする。
  const starter = (grouped || question.setId === 'py23c' || question.setId === 'py45c') &&
    isStudyStarter(study, code, question.questionId);
  const trials = workTrials(question);
  const { cases } = studyResults(study, starter || (grouped && !code.trim()) ? [] : trials, code, exercisePolicy(question)?.review);
  const passed = cases.filter(item => item.passed).length;
  const label = readWorkVersion(draftQuestion(question).version) ? '今回の作業版　' : '';
  setStatusText($('course-exercise-check-count'), `${label}${passed} / ${cases.length} 確認済み`, passed === cases.length ? 'success' : 'info');
  if (grouped) {
    let preparation;
    if (question.setId === 'py25c') {
      const original = trials.findLast(trial => trial.outcome === 'success' && !trial.truncated &&
        trial.inputs.length === 1 && trial.inputs[0].value === '27' && isStudyStarter(study, trial.code, question.questionId));
      preparation = {starter, output:original?.stdout};
    }
    inputChecks.render(draftKey(question), cases, preparation);
    inputChecks.lock(trialSuspended);
    return;
  }
  for (const [index, item] of cases.entries()) {
    const state = list.children[index].lastElementChild;
    const label = item.passed ? '確認済み' : item.attempted ? '出力を確認' : '未確認';
    setStatusText(state, label, item.passed ? 'success' : item.attempted ? 'warning' : 'info');
  }
}
function renderExampleComparison(line, comparison) {
  const fields = document.createElement('dl');
  fields.className = 'course-example-comparison';
  for (const [title, text] of [
    [comparison.title, comparison.values.join('\n')],
    ['実際の出力', comparison.output || '（表示なし）']
  ]) {
    const field = document.createElement('div'), term = document.createElement('dt');
    const value = document.createElement('dd'), content = document.createElement('pre');
    term.textContent = title;
    content.textContent = text;
    if (title === '実際の出力') content.tabIndex = 0;
    value.append(content);
    field.append(term, value);
    fields.append(field);
  }
  line.append(fields);
  if (comparison.latestMismatch) {
    const note = document.createElement('p');
    note.className = 'course-example-comparison-note status-text';
    setStatusText(note, '確認済みの出力を表示中。直近の実行は出力を見直してください。', 'warning');
    line.append(note);
  }
}
const checkNumbers = ['①', '②', '③', '④'];
function practiceNext(q, checks, position) {
  const result = visibleRun(q), next = position.index + 1;
  const complete = checks[position.index]?.passed;
  const attempted = checks[position.index]?.attempted ||
    !!result?.code.trim() && ['success', 'error'].includes(result.outcome);
  return { next, complete, allowed: !runner.active &&
    (allowCheckPreview || complete || attempted || next <= position.reached) };
}
function renderGuidedPractice(steps, checks, work) {
  const q = question, { index, reached } = practicePosition(q, work, steps);
  const position = { index, reached }, key = questionKey(work);
  const group = $('py21-practice-steps'), instruction = $('py21-practice-instruction');
  const practice = sourceLesson?.step(q)?.practice;
  if (group.dataset.work !== key || group.children.length !== steps.length + 1) {
    group.dataset.work = key;
    const tabs = steps.map((_, number) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'py21-practice-tab-' + (number + 1);
      button.dataset.check = number;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', 'py21-practice-editor');
      const mark = checkStar(false);
      if (practice) {
        const title = document.createElement('span');
        title.className = 'p47-tab-label';
        title.textContent = number ? '条件を変更' : '見本の実行';
        button.append(checkNumbers[number], title);
        if (number === 0) {
          const status = $('course-example-check');
          status.replaceChildren(mark);
          button.append(status);
        } else {
          mark.className = 'p47-check-mark';
          button.append(mark);
        }
      } else button.append(checkNumbers[number], mark);
      return button;
    });
    const summary = document.createElement('button');
    summary.type = 'button';
    summary.id = 'py21-practice-summary-tab';
    summary.setAttribute('role', 'tab');
    summary.setAttribute('aria-controls', 'py21-practice-comparison');
    summary.textContent = 'まとめ';
    group.replaceChildren(...tabs, summary);
  }
  const change = practice && index === 1 ? practice.target(currentEntry(q).code) : null;
  const promptKey = key + '/' + index + '/' + (change?.line ?? '');
  if (instruction.dataset.check !== promptKey) {
    instruction.dataset.check = promptKey;
    const where = change ? (change.line + 1) + '行目　' : '';
    renderPrompt(instruction, checkNumbers[index] + ' ' + where + steps[index]);
  }
  const next = practiceNext(q, checks, position), tabs = [...group.children];
  const summaryTab = tabs.pop(), showingSummary = practiceSummaryKey === key;
  const activeTab = showingSummary ? summaryTab : tabs[index];
  const focusedTab = group.contains(document.activeElement) ? document.activeElement : null;
  for (const [number, button] of tabs.entries()) {
    const passed = checks[number]?.passed;
    const star = button.querySelector('.py21-check-star, .p47-check-mark');
    star.dataset.complete = String(!!passed);
    star.textContent = practice && number ? (passed ? '✓' : '○') : (passed ? '★' : '☆');
    button.disabled = runner.active || !allowCheckPreview && number > reached && (number !== next.next || !next.allowed);
    const label = practice ? (number ? '② 条件を変更' : '① 見本の実行') : '確認' + (number + 1);
    button.setAttribute('aria-label', label + '　' + (passed ? '確認済み' : '未確認'));
  }
  summaryTab.disabled = runner.active;
  const tabStop = focusedTab && !focusedTab.disabled ? focusedTab : activeTab;
  for (const button of group.children) {
    button.setAttribute('aria-selected', String(button === activeTab));
    button.tabIndex = button === tabStop ? 0 : -1;
  }
  const editor = $('py21-practice-editor');
  editor.setAttribute('role', 'tabpanel');
  editor.setAttribute('aria-labelledby', tabs[index].id);
  editor.hidden = showingSummary;

  const button = $('py21-practice-next'), last = next.next === steps.length;
  button.textContent = last ? 'まとめへ' : next.allowed && !next.complete && next.next > reached
    ? '未確認のまま' + checkNumbers[next.next] + 'へ' : checkNumbers[next.next] + 'の確認へ';
  button.hidden = showingSummary || last && !next.allowed;
  button.disabled = !next.allowed;
  button.classList.toggle('primary', !!next.complete);

  const panel = $('py21-practice-comparison'), comparisons = $('py21-practice-results');
  const rows = checks.flatMap((item, number) => item.comparison ? [[number, item.comparison]] : []);
  panel.hidden = !showingSummary;
  $('py21-practice-no-results').hidden = !!rows.length || !!practice;
  const serialized = JSON.stringify([key, rows]);
  if (practiceComparisonRows !== serialized) {
    // 実行や保存の通知だけでは、比較欄のキーボードフォーカスを作り直さない。
    practiceComparisonRows = serialized;
    comparisons.replaceChildren(...rows.map(([number, comparison]) => {
      const line = document.createElement('li');
      line.append(checkNumbers[number]);
      renderExampleComparison(line, comparison);
      return line;
    }));
    panel.querySelector('.p47-reflection')?.remove();
    if (practice) panel.append(practice.summarize(rows));
  }
}
function showPracticeSummary(focusPanel = false) {
  const steps = guidedPracticeSteps(question);
  if (!steps.length || runner.active || trialSuspended || !productionCourse.canEdit) return;
  closeCourseSave();
  practiceSummaryKey = questionKey(workQuestion());
  updateProgress();
  if (focusPanel) $('py21-practice-comparison').focus();
}
function selectPracticeCheck(index, focusInstruction = true) {
  const q = question, steps = guidedPracticeSteps(q);
  if (!steps.length || runner.active || trialSuspended || !productionCourse.canEdit) return;
  const work = workQuestion(q), position = practicePosition(q, work, steps);
  if (!Number.isInteger(index) || index < 0 || index >= steps.length) return;
  const checks = versionExampleChecks(q, exampleChecks(q));
  if (!allowCheckPreview && index > position.reached && !(index === position.index + 1 && practiceNext(q, checks, position).allowed)) return;
  if (index === position.index && !practiceSummaryKey) return;
  closeCourseSave();
  practiceSummaryKey = '';
  $('py21-practice-editor').hidden = false;
  if (index !== position.index) {
    const inherited = index > position.reached ? { code: currentEntry(q).code } : undefined;
    const target = practiceRef(work, index);
    try { readLatestBrowserDraft(target); }
    catch (error) { showNotice(error.message, true); }
    rememberPracticePosition(work, { index, reached: Math.max(index, position.reached) });
    busy = true;
    try {
      preparePracticeDraft(q, inherited);
      if (!sourceLesson?.step(q)?.practice) outputs.delete(questionKey(target));
      clearErrorMarkers();
      loadCodeEditor(q);
      $('stderr-section').open = false;
    } finally { busy = false; }
  } else cm?.refresh();
  updateProgress();
  renderOutput();
  renderErrorSearchRecord();
  cloudPanel?.render();
  if (focusInstruction) $('py21-practice-instruction').focus();
  if (sourceLesson?.step(q)?.practice) requestAnimationFrame(() => {
    if (question === q && !practiceSummaryKey) $('py21-practice-steps').scrollIntoView({ block: 'nearest' });
  });
}
function renderExampleFeedback(cases, work, passed) {
  const completed = work ? work.filter(test => test.passed).length : passed;
  const showEarned = work?.some((test, index) => test.passed !== cases[index]?.passed);
  const scope = work && readWorkVersion(draftQuestion(question).version) ? '今回の作業版　'
    : showEarned ? '最初の作業版　' : '';
  setStatusText($('py21-demo-check-count'), `${scope}${completed} / ${cases.length} 確認済み`,
    completed === cases.length ? 'success' : 'info');
  const earnedSummary = $('course-example-earned-count');
  earnedSummary.hidden = !showEarned;
  if (showEarned) setStatusText(earnedSummary, `これまでに獲得した★ ${passed} / ${cases.length}`,
    passed === cases.length ? 'success' : 'info');
  const guide = $('lesson-check-guide');
  guide.hidden = (work ?? cases).some(test => test.attempted || test.passed);
  guide.textContent = work && passed
    ? '上の手順を実行すると、今回の作業版の結果が表示されます。'
    : '上の手順を実行し、条件を満たすと☆が★に変わります。';
  $('py21-demo-cases').replaceChildren(...cases.map((test, index) => {
    const line = document.createElement('li');
    line.dataset.complete = String(test.passed);
    const status = document.createElement('span');
    status.className = !test.passed && test.attempted ? 'py21-check-feedback status-text' : 'sr-only';
    if (!test.passed && test.attempted) status.dataset.tone = 'warning';
    status.textContent = test.passed ? '確認済み' : test.attempted ? 'コード・出力を見直す' : '未確認';
    line.append(test.label, checkStar(test.passed), status);
    const current = work?.[index];
    if (current && (test.passed !== current.passed || !current.passed && current.attempted && !test.attempted)) {
      const detail = document.createElement('span');
      detail.className = 'course-version-result status-text';
      const text = current.passed ? '今回は確認済み' : current.attempted ? '今回のコード・出力を見直す' : '今回は未確認';
      setStatusText(detail, text, current.passed ? 'success' : current.attempted ? 'warning' : 'info');
      line.append(detail);
    }
    if (current?.comparison) renderExampleComparison(line, current.comparison);
    return line;
  }));
}
function renderSingleExampleCheck(earned) {
  const check = $('course-example-check');
  if (check.firstElementChild?.dataset.complete !== String(earned.passed)) {
    const label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = earned.passed ? '確認済み' : '未確認';
    check.replaceChildren(checkStar(earned.passed), label);
  }
}
function renderExampleChecks(next, isLast) {
  const panel = $('py21-demo-check'), example = isExampleStep(question), steps = guidedPracticeSteps(question);
  const cases = example ? exampleChecks(question, productionCourse || sourceLesson ? undefined : currentEntry().code) : [];
  const singleCheck = !!productionCourse && cases.length === 1 && !steps.length;
  const tabs = $('py21-practice-steps');
  panel.hidden = !example || !!steps.length || singleCheck;
  tabs.hidden = !steps.length;
  $('lesson-practice-title').hidden = !!steps.length || singleCheck;
  const paired = sourceLesson?.step(question)?.practice;
  const status = $('course-example-check');
  if (!paired && tabs.contains(status)) {
    $('lesson-practice-heading').prepend(status);
    delete tabs.dataset.work;
  }
  status.hidden = !singleCheck && !paired;
  if (!example) $('course-example-feedback').hidden = true;
  if (!steps.length) {
    $('py21-practice-next').hidden = $('py21-practice-comparison').hidden = true;
    const editor = $('py21-practice-editor');
    editor.hidden = false;
    editor.removeAttribute('role');
    editor.removeAttribute('aria-labelledby');
  }
  if (productionCourse) $('course-example-navigation').hidden = !example || isLast;
  if (!example) return;
  // 作業版を切り替えても、教材として獲得した達成状況を表示する。
  const passed = cases.filter(test => test.passed).length;
  const work = versionExampleChecks(question, cases);
  if (steps.length) renderGuidedPractice(steps, work ?? cases, workQuestion());
  else if (singleCheck) renderSingleExampleCheck(cases[0]);
  else renderExampleFeedback(cases, work, passed);
  const nextButton = $('py21-demo-next');
  nextButton.hidden = isLast;
  nextButton.disabled = !next;
  nextButton.textContent = referenceParent(question.questionId) ? '関連する例文へ戻る'
    : isOptionalLessonStep(question) && passed < cases.length
    ? 'スキップして次へ' : '次のステップへ';
  if (productionCourse) {
    const feedback = $('course-example-feedback');
    const diagnosis = diagnosticRun();
    const exploring = !paired && lessonStep(question)?.prefilled && (work ?? cases)[0]?.passed && diagnosis?.outcome === 'success';
    const review = !exploring && diagnosis?.examplePassed === false && (diagnosis.outcome === 'success' || diagnosis.outcome === 'error');
    let message = '';
    if (paired && practiceSummaryKey) {
      message = '';
    } else if (review) {
      const hint = diagnosis.outcome === 'success' && missingCommentHint(lessonStep(question), diagnosis.code);
      message = hint || (steps.length ? '設問の指示と、実行したコード・入力値・出力を見比べましょう。'
        : '上の見本と見比べて、コードや出力の違いを確かめましょう。');
    } else if (singleCheck && cases[0].passed && work?.[0]?.passed === false) {
      message = '今回の作業版は未確認です。';
    } else if (diagnosis?.examplePassed) {
      const model = lessonStep(question)?.modelCode ?? courseExampleCode()?.querySelector('code')?.textContent;
      message = operatorSpacingTip(diagnosis.code, model);
    }
    setStatusText(feedback, message, review ? 'warning' : 'info');
    feedback.hidden = !message;
    const emphasize = passed === cases.length && (!steps.length || !!practiceSummaryKey);
    nextButton.classList.toggle('primary', emphasize);
    $('course-continue').classList.toggle('primary', isLast && emphasize);
  }
}
function renderExplanationAction(next) {
  const explanation = question?.kind === 'explanation' && !!lessonStep(question);
  $('py21-explanation-actions').hidden = !explanation;
  if (!explanation) return;
  const button = $('py21-mark-read');
  const read = explanationRead(question);
  const skip = $('py21-skip-step');
  const activity = !!activityLabel(question);
  if (sourceLesson?.step(question)?.task) skip.tabIndex = 0;
  else skip.removeAttribute('tabindex');
  button.hidden = activity;
  skip.textContent = activity && read ? '次のステップへ' : 'スキップして次へ';
  if (activity) {
    skip.hidden = !next;
    skip.disabled = false;
    return;
  }
  skip.hidden = read || !next || !isOptionalLessonStep(question);
  skip.disabled = markingRead;
  button.disabled = !(sourceLesson || demoMaterial) || markingRead || (read && !next);
  if (!next) button.textContent = read ? '確認済み' : '確認する';
  else if (isExampleStep(next)) button.textContent = read ? '練習の続きへ' : '確認して練習の続きへ';
  else button.textContent = read ? '次のステップへ' : '確認して次へ';
}
function numberLessonLines(block, step) {
  const code = block.querySelector(':scope > code') ?? block;
  const length = code.textContent.length;
  if (!length) return;
  const text = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const breaks = [];
  let start = 0;
  for (let node = text.nextNode(); node; node = text.nextNode()) {
    for (const match of node.data.matchAll(/\n/g)) {
      const offset = match.index + 1;
      if (start + offset < length) breaks.push({ node, offset });
    }
    start += node.length;
  }
  const number = index => {
    const marker = document.createElement('span');
    marker.className = 'lesson-line-number';
    marker.dataset.lineNumber = String(index);
    marker.setAttribute('aria-hidden', 'true');
    return marker;
  };
  // 行番号は表示専用。空行・字下げ・色付きのトークンを保ったまま挿入する。
  for (let index = breaks.length - 1; index >= 0; index--) {
    const { node, offset } = breaks[index];
    node.splitText(offset).before(number(index + 2));
  }
  code.prepend(number(1));
  if (step?.inputRanges && code.textContent === step.modelCode) {
    // 行番号を境にまとめて囲む。見本の文字列と、補足ボタンのイベントはそのまま。
    const markers = code.querySelectorAll('.lesson-line-number');
    for (const { from, to, label } of step.inputRanges) {
      const range = document.createRange();
      range.setStartBefore(markers[from - 1]);
      if (markers[to]) range.setEndBefore(markers[to]);
      else range.setEnd(code, code.childNodes.length);
      const region = document.createElement('span');
      region.className = 'lesson-input-lines';
      if (label) markers[from - 1].dataset.entry = label;
      region.append(range.extractContents());
      range.insertNode(region);
    }
  }
  block.classList.add('lesson-numbered');
}
// 解説内の試行は設問の答案と区別する。タブ・利用者・単元・版ごとに持ち、送信しない。
let loopPractice;
const pendingLoopDrafts = new Map();
function mountLoopPractice(content, example) {
  const key = tabSelectionKey(question) + '.loop';
  const note = document.createElement('p');
  note.className = 'muted';
  function saved() { note.textContent = 'この練習のコードはこのタブ内だけに保存します。提出は不要です。'; }
  saved();
  let code = pendingLoopDrafts.get(key) ?? example;
  if (!pendingLoopDrafts.has(key)) {
    try { code = sessionStorage.getItem(key) ?? example; }
    catch { note.textContent = 'このタブの下書きを読み込めませんでした。'; }
  }
  loopPractice = createSandbox(content, {
    code, inline: true,
    onChange(value) {
      try {
        sessionStorage.setItem(key, value);
        pendingLoopDrafts.delete(key);
        saved();
      } catch {
        pendingLoopDrafts.set(key, value);
        note.textContent = '保存できませんでした。再読み込みの前にコードを控えてください。';
      }
    }
  });
  content.append(note);
}
function renderLessonMaterial() {
  loopPractice?.dispose();
  loopPractice = null;
  const reference = lessonReference(question), step = lessonStep(question);
  const content = sourceLesson?.step(question) ? sourceLesson.material(question) : demoMaterial?.get(reference?.questionId)?.cloneNode(true);
  if (productionCourse && step && content) {
    prepareLessonDisplay(content, question.questionId, courseSenpai?.explainCode);
    courseSenpai?.prepareLessonErrors(content, question.questionId);
    for (const block of content.querySelectorAll('pre.python:not(.result, .lesson-syntax, .lesson-example-output pre)')) numberLessonLines(block, step);
  }
  $('py21-lesson-material').hidden = !step || !content;
  $('py21-lesson-material').replaceChildren(...(step && content ? [content] : []));
  if (productionCourse && step?.loopExample && content) {
    mountLoopPractice($('py21-lesson-material'), step.loopExample);
  }
  $('py21-lesson-loading').hidden = !step || !!content;
  if (!step || content) return;
  $('py21-lesson-recovery').hidden = !demoMaterialFailed;
  setStatusText($('py21-lesson-status'), demoMaterialFailed ? '教材を読み込めませんでした。' : '教材を読み込んでいます…',
    demoMaterialFailed ? 'error' : 'info');
  $('py21-lesson-source').href = py21SourceLink(reference);
}
function requestLessonMaterial() {
  if (demoMaterialPending || demoMaterial) return;
  demoMaterialFailed = false;
  renderLessonMaterial();
  demoMaterialPending = loadPy21Material({ validation: !!productionTest })
    .then(material => { demoMaterial = material; }, () => { demoMaterialFailed = true; })
    .finally(() => {
      demoMaterialPending = null;
      renderLessonMaterial();
      renderExplanationAction(adjacentQuestion(1));
      courseSenpai?.update();
    });
}
function moveToStep(target) {
  if (!target) return;
  if (target.activity) {
    productionCourse.openPractice(selectedSet, target);
    revealLessonStep();
    return;
  }
  selectQuestion(target);
  productionCourse?.closeNarrowList();
  if (productionCourse || isLessonSet(selectedSet)) {
    const title = $('question-title'), warning = $('py21-practice-warning');
    title.focus({ preventScroll: !warning.hidden });
    if (!warning.hidden) warning.scrollIntoView({ block: 'nearest' });
  }
}
async function markExplanationRead() {
  const step = question;
  if (trialSuspended || markingRead || !(sourceLesson || demoMaterial) || step?.kind !== 'explanation' || activityLabel(step) || !lessonStep(step)) return;
  const journal = currentJournalStore();
  markingRead = true;
  renderExplanationAction(adjacentQuestion(1));
  try {
    // 統合した解説は、統合前の項目単位で集計する保存先にも既読を残す。
    const included = sourceLesson?.priorReadings?.filter(q => courseStepId(q.questionId) === step.questionId) ?? [];
    for (const part of [...included, step]) {
      if (journal.response(questionKey(part))?.answer !== 'read') await journal.setResponse(questionKey(part), { answer: 'read' });
    }
    if (journal.lastError) showNotice(journal.lastError.message, true);
    if (question === step && (!productionCourse || productionCourse.canEdit)) moveToStep(adjacentQuestion(1));
  } catch (error) { showNotice(error.message, true); }
  finally {
    markingRead = false;
    renderExplanationAction(adjacentQuestion(1));
  }
}
function renderLessonProgress(set) {
  const labels = demoProgressLabels(set);
  const exercises = py21Mode ? py21UI.requirements(set.exerciseSets) : [];
  $('progress').textContent = [labels.reading, labels.practice, ...exercises].join('\n');
}
function setupCourseRetry(module) {
  courseRetry = module.courseRetry(openDialog);
  $('course-retry-code').addEventListener('click', startWorkVersion);
  $('course-work-history').addEventListener('click', event => {
    event.currentTarget.focus({ preventScroll: true });
    openWorkHistory();
  });
  $('course-history-dialog').addEventListener('close', () => {
    historyView = null;
    $('course-history-choices').replaceChildren();
    cloudPanel?.drafts?.showConflict();
  });
  addEventListener('storage', onBrowserDraftChange);
}
function workVersionLabel(ref) {
  const work = readWorkVersion(practiceParent(ref)?.version ?? ref.version);
  return work ? 'やり直し ' + new Date(work.createdAt).toLocaleString('ja-JP') : '最初の版';
}
function freshWorkVersion(q) {
  const ref = draftQuestion(q);
  if (!readWorkVersion(workQuestion(q).version)) return false;
  const e = draftEntry(ref);
  return e.code === q.templateCode && !e.stdin && !e.practiced && !outputs.has(questionKey(ref));
}
function startWorkVersion() {
  const q = question, button = $('course-retry-code');
  if (button.disabled || button.hidden || !productionCourse?.canEdit || !canVersionDraft(q) || trialSuspended || runner.active || cloudPanel?.working) return;
  try {
    if (!store) throw new Error('ブラウザ保存を利用できません。');
    const ref = { ...q, version: newWorkVersion(q.version) };
    const first = practiceReferences(q, ref)[0] ?? ref;
    const entry = { questionId: first.questionId, version: first.version, code: q.templateCode, stdin: '',
      updatedAt: new Date().toISOString(), practiced: false };
    store.write(entry, 'auto');
    entries.set(questionKey(first), entry);
    selectWorkVersion(q, ref);
    cloudPanel?.edited(entry);
    focusCodeEditor();
  } catch (error) { showNotice('新しい作業版を保存できません。現在の版は保持しています。' + error.message, true); }
}
function setWorkSelection(q, ref) {
  try { rememberWorkSelection(q, ref.version); }
  catch (error) { showNotice('再開する作業版を記録できませんでした。コードは保持しています。' + error.message, true); }
}
function replaceDraft(ref, entry) {
  const key = questionKey(ref), previous = entries.get(key);
  entries.set(key, entry);
  if (!previous || previous.code !== entry.code || previous.stdin !== entry.stdin) {
    docs.delete(key);
    outputs.delete(key);
  }
}
// 自動保存に失敗した編集は保持する。保存済みの版を開く場合は別タブの更新を取り込む。
function readLatestBrowserDraft(ref) {
  const key = questionKey(ref);
  if (!store || unpersistedDrafts.has(key)) return false;
  const record = store.readRecord(ref);
  if (!record) return false;
  const storageKey = store.key(ref);
  const changed = !entries.has(key) || store.revisions.get(storageKey) !== record.revision;
  if (changed) {
    replaceDraft(ref, record.entry);
    store.revisions.set(storageKey, record.revision);
  }
  updatedInAnotherTab.delete(key);
  return changed;
}
function draftLeaving(ref) {
  if (canVersionDraft(ref)) {
    try { readLatestBrowserDraft(ref); }
    catch (error) { showNotice(error.message, true); }
  }
  if (updatedInAnotherTab.has(questionKey(ref)) && !unpersistedDrafts.has(questionKey(ref))) return;
  return { ...draftEntry(ref) };
}
function selectWorkVersion(q, ref, refreshed = false) {
  const former = draftQuestion(q), changed = workQuestion(q).version !== ref.version;
  if (!changed && !refreshed) return;
  const formerEntry = changed ? draftLeaving(former) : undefined;
  if (changed) setWorkSelection(q, ref);
  practiceSummaryKey = '';
  $('py21-practice-editor').hidden = false;
  editGeneration++;
  busy = true;
  try {
    clearErrorMarkers();
    loadCodeEditor(q);
    $('stderr-section').open = false;
  } finally {
    busy = false;
  }
  updateProgress();
  renderOutput();
  renderErrorSearchRecord();
  cloudPanel?.render();
  if (formerEntry) cloudPanel?.flushDrafts?.(former, formerEntry).catch(error => showNotice(error.message, true));
  cloudPanel?.refreshCurrent().catch(error => cloudPanel.fail(error));
}
function workReferences() {
  const refs = new Map([...entries.values()]
    .filter(e => readWorkVersion(e.version)).map(e => [questionKey(e), e]));
  try {
    for (const ref of store?.workReferences() ?? []) refs.set(questionKey(ref), ref);
  } catch (error) { showNotice('ブラウザの作業版の履歴を確認できません。' + error.message, true); }
  return [...refs.values()];
}
function availableDraftQuestions() {
  const questions = catalog?.sets.flatMap(set => set.questions) ?? [];
  if (!productionTest) return questions;
  const work = workReferences().map(findDraftQuestion).filter(Boolean);
  return questions.concat(work);
}
function localDraftExists(ref) {
  const e = entries.get(questionKey(ref));
  if (e?.updatedAt || e?.practiced) return true;
  try { return !!store?.storage.getItem(store.key(ref)); }
  catch { return false; }
}
function browserDraftStatus(ref, inspect = false) {
  const key = questionKey(ref), e = entries.get(key);
  if (!store || unpersistedDrafts.has(key)) return ['保存を確認', 'error'];
  const expected = store.revisions.get(store.key(ref));
  if (updatedInAnotherTab.has(key)) return ['別タブに更新あり', 'warning'];
  if (inspect) {
    try {
      const record = store.readRecord(ref);
      if (e && expected !== undefined && (record?.revision ?? null) !== expected) return ['別タブに更新あり', 'warning'];
      if (record) return ['保存済み', 'success'];
    } catch { return ['保存を確認', 'error']; }
  } else if (expected) return ['保存済み', 'success'];
  return e?.updatedAt ? ['保存を確認', 'error'] : ['未保存'];
}
function sameHistory(view) {
  return historyView === view && $('course-history-dialog').open && question === view.q &&
    store === view.store && !trialSuspended;
}
function onBrowserDraftChange(event) {
  if (!store || !question || trialSuspended || event.storageArea !== localStorage) return;
  const prefix = trialStoragePrefix + store.prefix + 'auto.';
  if (event.key === null) {
    for (const [key, entry] of entries) if (entry.updatedAt) updatedInAnotherTab.add(key);
  } else if (event.key.startsWith(prefix)) {
    const key = event.key.slice(prefix.length), entry = entries.get(key);
    if (entry) {
      try {
        const revision = store.readRecord(entry)?.revision ?? null;
        if (revision !== store.revisions.get(store.key(entry))) updatedInAnotherTab.add(key);
      } catch { updatedInAnotherTab.add(key); }
    }
  } else return;
  if (event.key === null || event.key.startsWith(prefix + 'work-')) {
    resumeHint?.node?.remove();
    resumeHint = undefined;
  }
  renderCourseQuestionWork();
  updateNavigationRatings();
}
function historyChoices(view) {
  const { q, remote } = view, byVersion = new Map([[q.version, { ref:q }]]);
  for (const entry of [...workReferences(), ...remote]) {
    if (questionKey(materialQuestion(entry) ?? entry) !== questionKey(q) &&
        (entry.questionId !== q.questionId || entry.version !== q.version)) continue;
    const version = practiceParent(entry)?.version ?? entry.version;
    if (!byVersion.has(version)) byVersion.set(version, { ref:{ ...q, version } });
  }
  const remoteKeys = new Set(remote.map(questionKey));
  const root = $('course-history-choices'), active = workQuestion(q);
  const focused = root.contains(document.activeElement) ? document.activeElement.dataset.version : null;
  const choices = [...byVersion.values()].sort((a, b) => (readWorkVersion(a.ref.version)?.createdAt ?? 0) -
    (readWorkVersion(b.ref.version)?.createdAt ?? 0) || a.ref.version.localeCompare(b.ref.version));
  const buttons = choices.map(choice => {
    const button = document.createElement('button');
    const { ref } = choice;
    const drafts = workDrafts(q, ref);
    const known = drafts.filter(localDraftExists);
    const status = known.length ? known.map(item => browserDraftStatus(item, true)) : [browserDraftStatus(ref, true)];
    const [browser, tone] = status.find(([, level]) => level === 'error' || level === 'warning') ?? status[0];
    const cloudRef = drafts.find(item => remoteKeys.has(questionKey(item))) ?? known.at(-1) ?? ref;
    const cloudState = cloudPanel?.drafts?.status(cloudRef)?.status;
    const [cloud, cloudTone] = cloudWorkStatus(cloudState);
    const selected = ref.version === active.version;
    const title = document.createElement('span'), details = document.createElement('span');
    title.textContent = [workVersionLabel(ref), selected ? '表示中' : ''].filter(Boolean).join('　');
    const browserStatus = document.createElement('span');
    browserStatus.className = 'status-text';
    setStatusText(browserStatus, 'ブラウザ ' + browser, tone ?? '');
    details.className = 'course-draft-places';
    details.append(browserStatus);
    if (cloudState && cloudState !== 'new' || remoteKeys.has(questionKey(cloudRef))) {
      const state = document.createElement('span');
      state.className = 'status-text';
      setStatusText(state, cloudState && cloudState !== 'new' ? 'クラウド ' + cloud : 'クラウドに保存あり', cloudTone ?? 'info');
      details.append(state);
    }
    button.append(title, details);
    button.type = 'button';
    button.dataset.version = ref.version;
    const missing = drafts.some(item => remoteKeys.has(questionKey(item)) && !localDraftExists(item));
    button.disabled = selected && browser !== '別タブに更新あり' && !missing || view.opening;
    if (selected) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => openHistoryVersion(view, choice).catch(error => {
      if (sameHistory(view)) setStatusText($('course-history-status'), error.message, 'warning');
    }));
    return button;
  });
  root.replaceChildren(...buttons);
  if (focused) (buttons.find(button => button.dataset.version === focused && !button.disabled) ?? $('course-history-heading')).focus();
}
async function openHistoryVersion(view, { ref }) {
  if (!sameHistory(view) || view.opening || runner.active || cloudPanel?.working) return;
  const { q, client } = view;
  view.opening = true;
  for (const button of $('course-history-choices').querySelectorAll('button')) button.disabled = true;
  try {
    const drafts = workDrafts(q, ref);
    const refreshed = drafts.map(readLatestBrowserDraft).some(Boolean);
    const remoteKeys = new Set(view.remote.map(questionKey));
    const downloads = [];
    for (const target of drafts) {
      if (!remoteKeys.has(questionKey(target)) || localDraftExists(target)) continue;
      if (!client || !cloudPanel.connected || cloudPanel.drafts?.client !== client) throw new Error('学校アカウントに再接続して、クラウドの作業版を開いてください。');
      setStatusText($('course-history-status'), 'クラウドから作業版を読み込んでいます。', 'info');
      const { draft } = await client.call('getDraft', { questionId: target.questionId, version: target.version });
      if (!sameHistory(view) || client !== cloudPanel.drafts?.client || !cloudPanel.connected) return;
      if (!draft || questionKey(draft) !== questionKey(target)) throw new Error('選んだ作業版を取得できませんでした。');
      const entry = validateDraft({ app:APP, version:FORMAT, entries:[draft] }).entries[0];
      downloads.push({ target, entry, draft });
    }
    if (!sameHistory(view)) return;
    for (const { target, entry, draft } of downloads) {
      if (readLatestBrowserDraft(target) || localDraftExists(target)) continue;
      if (!store) throw new Error('ブラウザ保存を利用できません。');
      store.write(entry, 'auto');
      replaceDraft(target, entry);
      client.adopt(target, draft);
    }
    if (downloads.length) practicePositions.delete(questionKey(ref));
    selectWorkVersion(q, ref, refreshed || !!downloads.length);
    $('course-history-dialog').close();
  } finally {
    view.opening = false;
    if (sameHistory(view)) {
      historyChoices(view);
      const button = [...$('course-history-choices').querySelectorAll('button')].find(item => item.dataset.version === ref.version);
      if (!button?.disabled) button?.focus();
    }
  }
}
// 取り下げた演習は進捗一覧で参照だけできる。表示中の作業版や保存先は切り替えない。
function pastExercise(root) {
  const exercise = cloudPanel?.exercise, client = cloudPanel?.drafts?.client;
  const q = exercise?.client.session.stage.pastExercise;
  if (!q || !client || !exercise.active()) return;
  const panel = document.createElement('details');
  const append = (parent, tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  append(panel, 'summary', '以前の演習問題C（記録のみ）');
  root.append(panel);
  $('py21-progress-dialog').addEventListener('close', () => panel.remove(), { once: true });
  const active = () => panel.isConnected && cloudPanel?.connected && cloudPanel.drafts?.client === client && cloudPanel.exercise === exercise;
  const matches = ref => ref.questionId === q.questionId && (readWorkVersion(ref.version)?.materialVersion ?? ref.version) === q.version;
  const code = (parent, draft) => append(parent, 'pre', draft.code);
  panel.addEventListener('toggle', async () => {
    if (!panel.open || !active()) return;
    append(panel, 'p', q.title);
    const scores = append(panel, 'p', '採点履歴を確認しています…');
    const local = [q, ...workReferences().filter(matches)].filter(localDraftExists);
    for (const ref of local) {
      const row = document.createElement('details');
      panel.append(row);
      append(row, 'summary', 'ブラウザ　' + workVersionLabel(ref));
      try { code(row, entries.get(questionKey(ref)) ?? store.readRecord(ref).entry); }
      catch { append(row, 'p', '下書きを読み込めませんでした。'); }
    }
    try {
      const { rows } = await exercise.book.rpc(q.setId, 'list');
      if (!active()) return;
      const { best, previousBest, attempts, stars } = gradeSummary(rows, q, exercise.book.client.policy(q));
      const points = row => row.earned + ' / ' + row.total + '点';
      scores.textContent = best ? '★' + stars +
        (best !== previousBest ? '　最高 ' + points(best) : '') +
        (previousBest ? '　旧基準の最高 ' + points(previousBest) : '') : '採点履歴はありません。';
      for (const row of attempts) append(panel, 'p', new Date(row.at).toLocaleString('ja-JP') + (previousBest && row.policyHash !== exercise.book.client.policy(q).policyHash ? '　旧基準 ' : '　') + points(row) + (row.submitted ? '　提出済み' : '　未提出'));
    } catch { scores.textContent = '採点履歴を確認できませんでした。'; }
    if (!active()) return;
    try {
      const { drafts } = await client.call('listDrafts', {});
      if (!active()) return;
      for (const ref of drafts.filter(matches)) {
        const row = document.createElement('details');
        panel.append(row);
        append(row, 'summary', 'クラウド　' + workVersionLabel(ref));
        row.addEventListener('toggle', async () => {
          if (!row.open || !active()) return;
          const text = append(row, 'pre', '読み込み中…');
          try {
            const { draft } = await client.call('getDraft', { questionId: q.questionId, version: ref.version });
            if (!active()) return;
            if (!draft || questionKey(draft) !== questionKey(ref)) throw new Error();
            text.textContent = validateDraft({ app: APP, version: FORMAT, entries: [draft] }).entries[0].code;
          } catch { text.textContent = '下書きを読み込めませんでした。'; }
        }, { once: true });
      }
    } catch { if (active()) append(panel, 'p', 'クラウドの履歴を確認できませんでした。'); }
  }, { once: true });
}
async function openWorkHistory() {
  const q = question;
  if (!productionCourse?.canEdit || !canVersionDraft(q) || trialSuspended || runner.active || cloudPanel?.working) return;
  const client = cloudPanel?.connected && cloudPanel.drafts?.connected ? cloudPanel.drafts.client : null;
  const view = historyView = { q, store, client, remote: [] };
  const status = $('course-history-status');
  setStatusText(status, client ? 'クラウドの作業版を確認しています。' : 'このブラウザの作業版を選べます。', 'info');
  try {
    historyChoices(view);
    openDialog($('course-history-dialog'), () => {
      const toggle = $('course-step-tools-toggle');
      if (!toggle.offsetWidth || $('course-work-history').offsetWidth) return false;
      toggle.focus({ preventScroll: true });
      return true;
    });
    if (!client) return;
    const { drafts } = await client.call('listDrafts', {});
    if (!sameHistory(view) || client !== cloudPanel.drafts?.client || !cloudPanel.connected) return;
    view.remote = drafts;
    if (!view.opening) {
      historyChoices(view);
      setStatusText(status, '開く作業版を選んでください。', 'info');
    }
  } catch (error) {
    if (sameHistory(view) && !view.opening) setStatusText(status, 'クラウドの履歴を確認できませんでした。このブラウザの作業版を選べます。', 'warning');
    else if (!$('course-history-dialog').open && historyView === view) showNotice(error.message, true);
  }
}
// 選択はタブごとに維持する。別タブで作った版へ勝手に切り替えない。
let resumeHint;
function renderWorkResume(q, available, disabled) {
  const current = available && workQuestion(q);
  const key = current && questionKey(current);
  if (!resumeHint || resumeHint.key !== key || resumeHint.store !== store) {
    resumeHint?.node?.remove();
    resumeHint = { key, store };
    if (!available) return;
    const stamp = readWorkVersion(current.version)?.createdAt ?? 0;
    let latest = stamp;
    try {
      for (const ref of store?.workReferences() ?? []) {
        if (ref.questionId !== q.questionId) continue;
        const version = practiceParent(ref)?.version ?? ref.version;
        const work = readWorkVersion(version);
        if (work?.materialVersion === q.version && work.createdAt > latest && store.readRecord(ref)) latest = work.createdAt;
      }
    } catch { return; } // 保存状態の警告は通常の保存ボタンから確認できる。
    if (latest <= stamp) return;
    const node = document.createElement('div');
    node.id = 'course-resume-hint';
    node.className = 'notice py21-actions';
    node.append('表示中は「' + workVersionLabel(current) + '」です。このブラウザに新しいやり直し版があります。');
    const action = document.createElement('button');
    action.type = 'button';
    action.textContent = '版の履歴から選ぶ';
    action.setAttribute('aria-haspopup', 'dialog');
    action.addEventListener('click', () => { if (question === q) openWorkHistory(); });
    node.append(action);
    $('py21-lesson-material').before(node);
    Object.assign(resumeHint, {node,action});
  }
  if (resumeHint.action) resumeHint.action.disabled = disabled;
}
function renderVersionControls(q) {
  const hasVersions = canVersionDraft(q);
  const button = $('course-retry-code'), history = $('course-work-history');
  history.hidden = !hasVersions;
  button.hidden = !hasVersions || !(
    readWorkVersion(workQuestion(q).version) || currentEntry(q).practiced || visibleRun(q) ||
    (isExampleStep(q) ? exampleChecks(q).some(check => check.passed) : ratingFor(q)?.earned != null)
  );
  history.disabled = runner.active || trialSuspended || !!cloudPanel?.working;
  renderWorkResume(q, hasVersions, history.disabled);
  const fresh = hasVersions && freshWorkVersion(q);
  button.disabled = history.disabled || fresh;
  setWorkTooltip(button, fresh ? 'この版に入力するか実行してから、新しい版を始められます' : 'もう一度練習する…');
  if (hasVersions) setWorkTooltip(history, '版の履歴を開く（現在：' + workVersionLabel(draftQuestion(q)) + '）');
}
function renderCourseSave(q, ref, browser, cloud) {
  const controls = $('course-save-controls');
  const toolbar = $('course-save-toolbar'), explanation = q.kind === 'explanation';
  const header = explanation ? $('py21-explanation-actions')
    : isExampleStep(q) && !guidedPracticeSteps(q).length ? $('lesson-practice-heading') : toolbar;
  if (controls.parentElement !== header) {
    closeCourseSave();
    header.append(controls);
  }
  const context = canVersionDraft(q) ? ref.title + '　' + workVersionLabel(ref) : q.title;
  for (const [place, name, state] of [['browser', 'ブラウザ', browser], ['cloud', 'クラウド', cloud]]) {
    const [text, tone = '', mark = tone === 'info' ? 'pending' : tone || 'idle'] = state ?? [];
    const toggle = $('course-save-' + place + '-toggle');
    toggle.hidden = !text;
    if (!text) {
      if (toggle.getAttribute('aria-expanded') === 'true') closeCourseSave();
      continue;
    }
    toggle.dataset.tone = tone;
    const use = toggle.querySelector('[data-work-mark]');
    const href = 'step-icons.svg?v=20261221-step-icons#' + mark;
    if (use.getAttribute('href') !== href) use.setAttribute('href', href);
    $('course-save-' + place).querySelector('.course-save-context').textContent = context;
    setStatusText($('course-save-' + place + '-status'), text, tone);
    const title = name + 'の保存・読み込み。' + text;
    if (toggle.getAttribute('aria-label') !== title) toggle.setAttribute('aria-label', title);
    setWorkTooltip(toggle, title);
  }
  $('course-save-connect').hidden = !cloud || !!(cloudPanel?.connected && cloudPanel.drafts?.connected);
  controls.hidden = false;
}
function renderCourseQuestionWork() {
  courseSenpai?.update();
  const q = question;
  if (!productionTest || !q || !productionCourse?.canEdit) return;
  renderVersionControls(q);
  $('course-question-work-row').hidden = false;
  const work = $('course-question-work');
  const status = stateLabel(q);
  const activity = [status, ['確認済み', 'クリア', '実行済み'].includes(status) ? 'success' : status === '編集中' ? 'info' : ''];
  const code = q.kind === 'code';
  $('course-code-link').hidden = !code;
  const key = questionKey(q), example = isExampleStep(q);
  const explanation = q.kind === 'explanation';
  const ref = draftQuestion(q);
  const drafts = cloudPanel?.drafts;
  const connected = cloudPanel?.connected && drafts?.connected;
  const canSync = cloudPanel?.canSyncDraft?.(q);
  const journalOnly = (example || explanation) && !canSync;
  let browser = code || q.kind === 'observation' ? browserDraftStatus(ref) : ['未保存'];
  let cloudState = connected ? 'new' : 'disconnected';
  if (code && connected && canSync) cloudState = drafts.status(ref)?.status ?? 'loading';
  if (q.kind === 'confirmation' || example || explanation) {
    const journal = currentJournalStore(q);
    const keys = example ? exampleChecks(q).map((_, i) => exampleKey(q, i + 1)) : [key];
    const workId = example && draftWorkId(q);
    if (workId && sourceLesson?.step(q)) {
      keys.push(exampleWorkKey(q, workId));
      sourceLesson.step(q).practice?.instructions.forEach((_, i) => keys.push(practiceResultKey(q, workId, i)));
    }
    const refs = example ? [q] : q.codeRefs ?? [];
    const record = journal.recordState(keys, refs);
    if (record === 'waiting' || journal.lastError) browser = ['確認記録の保存を確認', 'warning'];
    else if (!code && record === 'saved') browser = ['保存済み', 'success'];
    if (connected && (canSync || journalOnly) && (record !== 'new' || !code)) {
      const sync = drafts.confirmation;
      const matches = sync?.acknowledgedJournal && journal.recordState(keys, refs, sync.acknowledgedJournal) === 'saved';
      const state = journalCloudState(sync, record !== 'new', matches);
      if (!code || journalOnly || (cloudState === 'saved' && state !== 'saved')) cloudState = state;
    }
  }
  const activityStatus = sourceLesson?.step(q)?.activityStatus;
  const recordName = activityLabel(q) === 'ケース' ? 'ケースの解答' : '実験';
  if (activityStatus === 'saving') browser = ['保存中', 'info'];
  else if (activityStatus === 'warning') browser = [recordName + 'の記録を確認', 'warning'];
  else if (activityStatus === 'saved' && browser[1] !== 'warning') browser = [recordName + 'を保存済み', 'success'];
  const needsJournal = explanation || q.kind === 'confirmation' || journalOnly;
  const cloudUnavailable = connected && (!canSync && !journalOnly || needsJournal && drafts.confirmationUnavailable);
  const cloud = !productionTestSchool ? null
    : cloudUnavailable
      ? ['利用できません', 'warning']
      : !connected && cloudPanel?.activeSession ? cloudWorkStatus('auth') : cloudWorkStatus(cloudState);
  const submission = cloudPanel?.hasSchoolQuestion(q) ? cloudPanel.courseSubmissionStatus(q) : null;
  renderWorkStatus(work, { activity, submission });
  renderCourseSave(q, ref, browser, cloud);
  const checksComplete = exerciseCheckKey === key && $('course-exercise-check-count').dataset.tone === 'success';
  const [label = '', tone = ''] = submission ?? [];
  setStatusText($('course-exercise-submit-status'), checksComplete && label === '未提出' ? '動作確認済み・未提出' : label, tone);
  $('course-exercise-results-open').hidden = !cloudPanel?.courseResult?.(q);
  $('course-exercise-star-note').hidden = !cloudPanel?.client?.policy?.(q)?.checks.some(check => check.kind === 'code');
  if (historyView && sameHistory(historyView) && !historyView.opening) historyChoices(historyView);
}
function updateProgress() {
  courseSenpai?.update();
  if (!selectedSet || !question || productionCourse?.view === 'practice') return;
  const lesson = isLessonSet(selectedSet);
  $('progress').classList.toggle('py21-progress', lesson);
  if (lesson) {
    renderLessonProgress(selectedSet);
  }
  else {
    const editable = selectedSet.questions.filter(q => q.kind === 'code');
    $('progress').textContent = `実行済み ${editable.filter(q => currentEntry(q).practiced).length} / ${editable.length} 問`;
  }
  const next = adjacentQuestion(1);
  const isLast = !next;
  $('previous').disabled = !adjacentQuestion(-1);
  $('next').disabled = !next;
  renderExampleChecks(next, isLast);
  renderExerciseChecks();
  renderExplanationAction(next);
  renderPracticeReminder();
  $('py21-lesson-links').hidden = !lesson || !isLast;
  $('work-status').textContent = stateLabel(question);
  renderCourseQuestionWork();
  for (const button of $('question-list').querySelectorAll('button[data-key]')) {
    const q = selectedSet.questions.find(q => questionKey(q) === button.dataset.key);
    const state = button.querySelector('.question-item-state');
    if (q.kind === 'explanation' || isExampleStep(q)) renderStepStatus(state, q);
    else state.textContent = stateLabel(q);
    button.setAttribute('aria-current', String(q === question));
  }
  if (productionCourse && lesson) renderCourseSectionStars();
  if (py21Mode) for (const button of $('py21-course-nav').querySelectorAll('[data-py21-section]')) {
    button.setAttribute('aria-current', String(button.dataset.py21Section === question.setId));
  }
}
function revealLessonStep() {
  const list = $('question-list');
  const current = list.querySelector('button[aria-current="true"]');
  if (!current) return;
  const group = current.closest('.course-step-group');
  if (group) group.open = true;
  if (!$('question-nav').getClientRects().length) return;
  const visible = list.getBoundingClientRect();
  const row = current.getBoundingClientRect();
  if (row.top < visible.top) list.scrollTop += row.top - visible.top;
  else if (row.bottom > visible.bottom) list.scrollTop += row.bottom - visible.bottom;
}
function selectQuestion(q, updateURL = true) {
  if (!q) return;
  closeCourseSave();
  if (py21Quiz?.active) { reopenQuiz = false; py21Quiz.leave(); }
  if (productionPanel?.quiz.active) productionPanel.leaveQuiz();
  const previous = question;
  if (runner.active) runner.stop('問題を切り替えたため停止しました。');
  if (previous && questionKey(previous) !== questionKey(q) && (previous.kind !== 'explanation' || productionTestSchool)) {
    // snapshotを待機前に渡す。問題切替は通信の完了を待たない。
    const ref = draftQuestion(previous), entry = draftLeaving(ref);
    cloudPanel?.flushDrafts?.(ref, entry).catch(error => showNotice(error.message, true));
  }
  clearErrorMarkers();
  practiceSummaryKey = '';
  $('py21-practice-editor').hidden = false;
  busy = true; question = q;
  productionCourse?.questionOpened(selectedSet, q, updateURL);
  renderErrorSearchRecord();
  const lesson = lessonStep(q);
  const explanation = q.kind === 'explanation';
  const practice = isExampleStep(q);
  const view = questionStructure(q, { groupTitle: questionGroupTitles.get(questionKey(q)) });
  $('question-id').textContent = q.questionId;
  const title = $('question-title'), titleText = $('question-title-text');
  titleText.textContent = view.title;
  title.replaceChildren(titleText);
  const badge = createCourseStepBadge(lesson?.difficulty);
  if (badge) {
    badge.tabIndex = 0;
    title.append(' ', badge);
  }
  $('version').textContent = q.version; $('version').hidden = !!lesson || py21Mode || !!productionCourse;
  $('work-status').hidden = py21Mode && !lesson;
  const prompt = $('prompt'), instruction = $('py21-practice-instruction');
  prompt.hidden = explanation || practice;
  $('lesson-practice').hidden = !practice;
  if (practice) {
    prompt.replaceChildren();
    delete instruction.dataset.check;
    if (!guidedPracticeSteps(q).length && !lesson?.inputRanges) renderPrompt(instruction, view.prompt);
  } else {
    renderPrompt(prompt, view.prompt);
    if (productionTest?.exercises.includes(q.setId)) typesetProblemMath(prompt);
    instruction.textContent = '';
  }
  $('execution').hidden = explanation;
  $('save-browser').disabled = explanation;
  $('input-settings').disabled = explanation;
  if (!explanation) loadCodeEditor(q);
  confirmationPanel?.render(q);
  renderLessonMaterial();
  if (lesson && !sourceLesson && !demoMaterialFailed) requestLessonMaterial();
  $('interactive-input').hidden = true;
  updateProgress(); renderOutput();
  if (isLessonSet(selectedSet)) revealLessonStep();
  busy = false;
  if (updateURL && !pendingRequested && !productionCourse) {
    const url = new URL(location.href); url.search = new URLSearchParams({set: q.setId, question: q.questionId, version: q.version}).toString();
    if (teacherPreviewMode) url.searchParams.set('mode', 'teacher-preview');
    if (schoolTrialMode) url.searchParams.set('mode', 'school-trial');
    if (py21Mode) url.searchParams.set('pilot', 'py21');
    history.replaceState(null, '', url);
  }
  try { store?.last({ set: q.setId, question: q.questionId, version: q.version }); } catch (e) { showNotice('再開位置の保存に失敗しました。コードは画面に保持しています。', true); }
  if (py21Mode && !explanation && !py21UI.acquired(q.setId)) {
    confirmationStore.setResponse(py21.py21AcquisitionKey(q.setId), { answer: 'opened' })
      .catch(error => showNotice(error.message, true));
  }
  cloudPanel?.render();
  cloudPanel?.refreshCurrent().catch(e=>cloudPanel.fail(e));
}
function loadCodeEditor(q) {
  preparePracticeDraft(q);
  const e = currentEntry(q);
  const setupCode = effectiveSetupCode(q);
  $('setup').hidden = !setupCode; $('setup-code').textContent = setupCode;
  $('observation-note').hidden = q.kind !== 'observation';
  if (q.kind === 'observation') $('observation-note').textContent = 'この問題は確認用です。前の問題のコードを実行します。';
  const code = effectiveCode(q);
  const lesson = lessonStep(q);
  if (lesson?.inputRanges) {
    const bounded = code.includes('続きのプログラムを書きなさい ####') && code.includes('ここまで ####');
    renderPrompt($('py21-practice-instruction'), bounded ? q.prompt : lesson.draftPrompt);
  }
  setCode(code, q);
  $('stdin').value = e.stdin;
  $('interactive-input').hidden = true;
  $('input-line').value = '';
  if (unpersistedDrafts.has(questionKey(e))) setStatusText($('save-status'), 'ブラウザ保存を確認してください', 'warning');
  else if (canVersionDraft(q) && freshWorkVersion(q)) setStatusText($('save-status'), 'やり直し用の雛形を表示中', 'info');
  else setStatusText($('save-status'), e.updatedAt ? 'ブラウザの下書きから再開' : '雛形を表示中', 'info');
}
function courseExampleCode() {
  if (!productionCourse || $('lesson-practice').hidden) return null;
  const blocks = [...$('py21-lesson-material').querySelectorAll('pre.python:not(.example, .error)')];
  const modelCode = sourceLesson?.step(question)?.modelCode;
  const match = modelCode && blocks.find(block => block.querySelector('code')?.textContent === modelCode);
  return match || blocks.find(block => block.parentElement.classList.contains('lesson-example')) || blocks[0] || null;
}
function focusCodeEditor() {
  if (practiceSummaryKey) selectPracticeCheck(practicePosition(question).index, false);
  const target = $('lesson-practice').hidden ? $('code-cell') : $('lesson-practice');
  (cm?.getInputField() ?? $('code')).focus({ preventScroll: true });
  const model = courseExampleCode();
  if (model) {
    const top = $('editor-header').getBoundingClientRect().bottom + 12;
    const bottom = (window.visualViewport?.height ?? innerHeight) - 12;
    const toShowRun = $('run').getBoundingClientRect().bottom - bottom;
    const toKeepModel = model.getBoundingClientRect().top - top;
    if (toShowRun <= toKeepModel) {
      // 見本と実行ボタンが両方入る場合は、必要な分だけ移動する。
      window.scrollBy(0, Math.min(Math.max(0, toShowRun), toKeepModel));
      return;
    }
  }
  target.scrollIntoView({ block: 'start' });
}
function ratingFor(q) {
  if (q.kind === 'observation') return {earned:0,total:0};
  if (cloudPanel?.hasSchoolQuestion(q)) return cloudPanel.rating(q);
  if (q.kind === 'confirmation') return {earned:0,total:0};
  return showDemoRatings && !schoolTrialMode ? demoRatings.get(questionKey(q)) || null : null;
}
function renderSetStatus(element, set) {
  if (isLessonSet(set)) {
    element.textContent = demoProgressLabels(set).practice;
    element.removeAttribute('aria-label');
    element.classList.remove('rating-example');
  } else renderRating(element, setRating(set, ratingFor), true);
}
function updateNavigationRatings() {
  if (!catalog) return;
  py21UI?.render();
  if (py21Mode && selectedSet) renderLessonProgress(selectedSet);
  const courseKey = key => {
    const [version, questionId] = key.split('/');
    const ref = { version, questionId };
    return questionKey(materialQuestion(ref) ?? ref);
  };
  const draftWarnings = productionTest && cloudPanel?.drafts?.workWarnings();
  const cloudWarnings = new Map([...(draftWarnings || [])].map(([key, warning]) => [courseKey(key), warning]));
  const browserWarnings = new Set();
  if (productionTest) for (const key of [...unpersistedDrafts, ...updatedInAnotherTab]) {
    browserWarnings.add(courseKey(key));
  }
  for (const button of $('question-list').querySelectorAll('button[data-key]')) {
    const q=selectedSet?.questions.find(q=>questionKey(q)===button.dataset.key);
    if (!q) continue;
    const lesson = !!lessonStep(q);
    const courseExercise = !!productionCourse && !lesson;
    const rating=ratingFor(q);
    const ratingNode = button.querySelector('.question-item-rating');
    if (courseExercise && rating?.total > 0) {
      const count = rating.earned ?? 0;
      ratingNode.replaceChildren(...Array.from({length:rating.total}, (_,i) => checkStar(i < count)));
      ratingNode.setAttribute('aria-label','コード条件を' + rating.total + '個中' + count + '個達成');
    } else if (courseExercise) {
      ratingNode.textContent = courseExerciseEvaluation(q, rating);
      ratingNode.classList.remove('rating-example');
      ratingNode.removeAttribute('aria-label');
    } else renderRating(ratingNode, rating);
    ratingNode.hidden = lesson || !ratingNode.textContent || !productionCourse && q.kind === 'confirmation' && !rating?.total;
    button.querySelector('.question-item-state').hidden=!lesson&&q.kind!=='observation'&&rating?.earned!=null&&rating.total>0;
    const hint=button.querySelector('.question-item-formal');
    const status = courseExercise ? courseExerciseSubmission(q) : cloudPanel?.navigationStatus(q);
    hint.textContent = status || '';
    hint.hidden = !status;
    const journal = currentJournalStore(q);
    const browserBadge = browserWarnings.has(questionKey(q)) ? { text:'⚠', label:'作業版のブラウザ保存を確認してください' } : null;
    const journalBadge = journal?.lastError && (lesson || py21Mode || q.kind === 'confirmation' || referencedByConfirmation(q))
      ? { text:'⚠', label:'確認記録のブラウザ保存を確認してください' } : null;
    const badge = browserBadge ?? journalBadge ?? cloudWarnings.get(questionKey(q)) ?? cloudPanel?.draftBadge(q);
    const marker = button.querySelector('.question-item-cloud');
    if(marker){marker.textContent=badge?.text||'';marker.hidden=!badge;marker.setAttribute('aria-label',badge?.label||'');marker.title=badge?.label||'';}
  }
  if (productionCourse) {
    productionCourse.renderTabScores();
    return;
  }
  for (const button of $('set-menu').querySelectorAll('button[data-set]')) {
    const set=catalog.sets.find(set=>set.setId===button.dataset.set);
    button.setAttribute('aria-selected',String(set===selectedSet));
    if(set)renderSetStatus(button.querySelector('.set-rating'),set);
  }
  if(selectedSet) {
    $('set-current-title').textContent=selectedSet.title;
    $('set-trigger').dataset.set=selectedSet.setId;
    $('set-trigger').setAttribute('aria-label',`問題セットを選択：${selectedSet.title}`);
    const lesson = isLessonSet(selectedSet);
    $('set-current-rating').hidden = lesson;
    $('set-trigger').setAttribute('aria-describedby', lesson ? 'progress' : 'set-current-rating');
    const rating=setRating(selectedSet,ratingFor);
    renderSetStatus($('set-current-rating'),selectedSet);
    if (py21Mode) $('py21-course-title').textContent = selectedSet.title;
    $('rating-note').textContent=selectedSet.setId===PY21_DEMO_SET?'進捗はブラウザに自動保存します。別の端末には「ファイルに保存」で持ち運べます。':schoolTrialMode?'★は受理済みの試用評価です。本番成績へ反映しません。':teacherPreviewMode?'問題配布検証です。今回の接続では★評価を取得しません。':rating?.example?'★は表示例です。実行・編集では変わりません。':'★は締切内最高点の提出で満たしたチェック項目数です。';
  }
}
function buildSetPicker() {
  $('set-trigger').disabled = !catalog.sets.length;
  $('set-menu').replaceChildren();
  for(const set of catalog.sets) {
    const button=document.createElement('button'),title=document.createElement('span'),rating=document.createElement('span');
    button.type='button';button.role='option';button.tabIndex=-1;button.dataset.set=set.setId;
    title.className='set-option-title';title.textContent=set.title;rating.className='set-rating';
    button.append(title,rating);button.addEventListener('click',()=>{pendingRequested=false;selectSet(set);closeSetPicker(true);});
    $('set-menu').append(button);
  }
  updateNavigationRatings();
}
function closeSetPicker(focus=false) {
  const open=!$('set-menu').hidden;
  $('set-menu').hidden=true;$('set-trigger').setAttribute('aria-expanded','false');
  if(focus&&open)$('set-trigger').focus();
}
function placeSetPicker() {
  if($('set-menu').hidden)return;
  const box=$('set-trigger').getBoundingClientRect(),menu=$('set-menu');
  const width=Math.min(box.width,innerWidth-24),below=innerHeight-box.bottom-12,above=box.top-12;
  const up=below<150&&above>below,height=Math.min(360,Math.max(80,up?above:below));
  menu.style.width=`${width}px`;menu.style.maxHeight=`${height}px`;
  menu.style.left=`${Math.max(12,Math.min(box.left,innerWidth-width-12))}px`;
  menu.style.top=up?'auto':`${box.bottom+4}px`;menu.style.bottom=up?`${innerHeight-box.top+4}px`:'auto';
}
function openSetPicker() {
  closeMenus();$('set-menu').hidden=false;$('set-trigger').setAttribute('aria-expanded','true');placeSetPicker();
  ($('set-menu').querySelector('[aria-selected="true"]')||$('set-menu').querySelector('button'))?.focus();
}
function selectSet(set, selected, preserveCurrent=false) {
  selectedSet=set;questionGroupTitles.clear();$('question-list').replaceChildren();
  const lesson = isLessonSet(set);
  const steps = lesson || productionCourse?.lessonId === set.setId;
  const listLabel = steps ? 'ステップ一覧' : '問題一覧';
  $('py21-step-list-title').hidden = !lesson;
  $('question-nav').toggleAttribute('data-lesson', lesson);
  $('question-nav-note').hidden = lesson;
  $('question-nav').setAttribute('aria-label', listLabel);
  const toggleLabel = listLabel + 'の表示切替';
  $('list-toggle-label').textContent = toggleLabel;
  $('list-toggle').title = toggleLabel;
  for (const button of [$('previous'), $('next')]) {
    const label = (button.id === 'previous' ? '前' : '次') + (steps ? 'のステップへ' : 'の問題');
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  const groups = py21Mode ? py21Course.py21CourseGroups(set) :
    sourceLesson && lesson ? sourceLesson.groups.map(group => ({
      title: group.title, items: group.ids.map(id => {
        const question = set.questions.find(q => q.questionId === id);
        return { question, title: question.title };
      })
    })) :
      lesson ? py21LessonGroups(set.questions) : questionGroups(set.questions);
  const extras = (productionCourse?.extraSteps(set) ?? []).map(question => ({ question, title: question.title }));
  for (const group of groups) {
    const items = extras.length ? productionCourse.insertExamples(group.items, extras, item => item.question) : group.items;
    $('question-list').append(buildQuestionGroup({ ...group, items }, 3, !!productionCourse && lesson));
  }
  const standalone = extras.filter(item => !item.question.parent);
  if (standalone.length) $('question-list').append(buildQuestionGroup({ title: '例題', items: standalone }));
  if (preserveCurrent) { updateProgress(); cloudPanel?.render(); }
  else {
    const first = lesson ? set.questions.find(q => !isOptionalLessonStep(q) &&
      (q.kind === 'explanation' ? !explanationRead(q) : isExampleStep(q) && !exampleCleared(q))) : undefined;
    const step = selected ?? first ?? set.questions[0] ?? extras[0]?.question;
    if (step?.activity) {
      if (lesson) renderCourseSectionStars();
      moveToStep(step);
    } else selectQuestion(step);
  }
  updateNavigationRatings();
}
function buildQuestionGroup(group, level = 3, collapsible = false) {
  const li=document.createElement('li'),list=document.createElement('ul');
  li.className=group.title?'question-group':'question-group ungrouped';
  let container = li;
  if (collapsible && group.title) {
    container = document.createElement('details');
    container.className = 'course-step-group';
    const summary = document.createElement('summary');
    const caption = document.createElement('span');
    const title = document.createElement('span');
    const score = document.createElement('span');
    caption.className = 'course-step-caption';
    title.className = 'course-step-group-title';
    title.textContent = group.title;
    score.className = 'course-step-score py21-check-star';
    score.setAttribute('role', 'img');
    caption.append(title, score);
    summary.title = group.title;
    summary.append(caption);
    container.append(summary);
    li.append(container);
  } else if (group.title) {
    const heading = document.createElement('h' + level);
    heading.textContent = group.title;
    li.append(heading);
  }
  for (const nested of group.groups || []) list.append(buildQuestionGroup(nested, level + 1));
  for (const item of group.items || []) {
    const q=item.question,row=document.createElement('li'),button=document.createElement('button');
    button.type='button';button.className='question-button';button.dataset.question=q.questionId;
    const labels=document.createElement('span'),title=document.createElement('span'),state=document.createElement('span');
    labels.className='question-labels';title.className='question-item-title';title.textContent=item.title;
    const lesson = productionCourse?.lessonId === selectedSet.setId;
    state.className='question-item-state';
    const badge = lesson ? createCourseStepBadge(lessonStep(q)?.difficulty) : null;
    if (badge) {
      button.dataset.tip = badge.dataset.tip;
      title.title = item.title;
      const titleRow = document.createElement('span');
      titleRow.className = 'course-step-title-row';
      titleRow.append(title, badge);
      labels.append(titleRow);
    } else {
      if (lesson || q.activity) button.title = item.title;
      labels.append(title);
    }
    labels.append(state);
    if (q.activity) {
      button.dataset.practice = q.activity.id;
      state.textContent = productionCourse.activities.status(q.activity);
    } else {
      questionGroupTitles.set(questionKey(q),group.title);
      button.dataset.key=questionKey(q);
      if (lesson) renderStepStatus(state, q);
      else state.textContent=stateLabel(q);
      const marker=document.createElement('span'),rating=document.createElement('span'),hint=document.createElement('span');
      marker.className='question-item-cloud';marker.hidden=true;
      rating.className='question-item-rating';
      hint.className='question-item-state question-item-formal';hint.hidden=true;
      state.before(marker);
      if (productionCourse && !lesson) labels.append(hint, rating);
      else labels.append(rating, hint);
    }
    button.append(labels);row.append(button);list.append(row);
    button.addEventListener('click',()=>{pendingRequested=false;moveToStep(q);});
  }
  container.append(list);
  return li;
}
function renderOutput() {
  if (question.kind === 'explanation') {
    $('run').disabled = true;
    advicePanel?.contextChanged();
    return;
  }
  const result = visibleRun(question), stdin = currentEntry().stdin;
  $('output').textContent = result?.text || '';
  const prepared = stdinLines(stdin).length;
  $('stdin-indicator').textContent = prepared ? `（${prepared}行）` : '';
  $('input-settings').title = prepared ? `この問題には確認用の入力値が${prepared}行あります` : '通常は出力欄へ入力します';
  $('stderr-section').hidden = !result?.stderr; $('stderr').textContent = result?.stderr || '';
  $('error').hidden = !result?.error; $('error').textContent = result?.error || '';
  const changed = result && (result.code !== effectiveCode(question) ||
    result.setupCode !== (effectiveSetupCode(question) || '') || result.stdin !== stdin);
  const stopNotice = $('run-stop-notice');
  stopNotice.hidden = !result?.autoStopped || !!changed;
  stopNotice.textContent = stopNotice.hidden ? '' : result.status;
  const otherInput = result?.inputLabel && result.inputLabel !== inputChecks?.label;
  $('result-note').hidden = !changed && !otherInput;
  $('result-note').textContent = changed ? '表示中の出力は変更前の結果です。'
    : otherInput ? '表示中の出力は' + result.inputLabel + 'の実行結果です。' : '';
  courseSenpai?.update();
  const workRun = $('course-work-run');
  workRun.hidden = !canVersionDraft(question) || isExampleStep(question) || !!exerciseStudy(question) || runner.active || !!changed;
  if (!workRun.hidden) workRun.textContent = result || currentEntry().practiced ? 'この版で実行済み' : 'この版は未実行';
  const diagnosis = diagnosticRun();
  const review = $('find-errors');
  const reviewingOutput = diagnosis?.outcome === 'success';
  const label = reviewingOutput ? '出力を見直す' : 'エラーを探す';
  review.textContent = label;
  if (document.body.hasAttribute('data-course-run-tools')) {
    $('output-placeholder').textContent = runner.active ? result?.status || '実行中' : '出力';
    review.title = label;
    review.setAttribute('aria-label', label);
    if (globalThis.JohoIcons) {
      if (reviewingOutput) review.replaceChildren(JohoIcons.create('view', { className: 'tool-icon' }));
      else {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('class', 'tool-icon');
        svg.setAttribute('aria-hidden', 'true');
        path.setAttribute('d', 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6');
        svg.append(path);
        review.replaceChildren(svg);
      }
      const text = document.createElement('span');
      text.className = 'sr-only';
      text.textContent = label;
      review.append(text);
    }
  }
  if (courseSenpai) review.setAttribute('aria-controls', reviewingOutput ? courseSenpai.root.id : 'code-cell');
  review.hidden = !diagnosis;
  $('output-status').textContent = changed ? 'コードまたは入力を変更しました。下は変更前の実行結果です。' : result?.status || (prepared ? '確認用の入力値を使用します（設定から変更できます）。' : 'ここに実行結果が表示されます。');
  $('run-status').textContent = result?.status || '未実行';
  $('run').disabled = !question || !effectiveSource(question);
  $('run').dataset.state = runner.active ? 'stop' : 'run';
  const action = runner.active ? '実行を停止' : 'コードを実行（⌘Enter）';
  $('run').setAttribute('aria-label', action); $('run').title = action;
  $('figures').replaceChildren();
  for (const [index, file] of (result?.files || []).entries()) {
    const figure = document.createElement('figure'), caption = document.createElement('figcaption');
    if (file.kind === 'figure') { const img = document.createElement('img'); img.src = `data:image/png;base64,${file.data}`; img.alt = `実行結果のグラフ ${index + 1}`; figure.append(img); }
    const label = document.createElement('span'); label.textContent = file.name;
    const button = document.createElement('button'); button.textContent = 'ファイルに保存'; button.type = 'button'; addOperationIcon(button, 'save');
    button.addEventListener('click', () => {
      const bytes = Uint8Array.from(atob(file.data), c => c.charCodeAt(0));
      download(new Blob([bytes], { type: file.kind === 'figure' ? 'image/png' : 'application/octet-stream' }), file.name);
    });
    caption.append(label, button); figure.append(caption); $('figures').append(figure);
  }
  advicePanel?.contextChanged();
}
function clearErrorMarkers() {
  if (markedErrors) cm?.clearGutter('CodeMirror-linenumbers');
  markedErrors = false;
  for (const mark of quoteMarks.splice(0)) mark.clear();
  for (const line of errorLineMarks.splice(0)) cm?.removeLineClass(line, 'wrap', 'error-hint-line');
  newErrorConversation = false;
  diagnosticHint = null;
  $('error-line-hint').hidden = true;
}
function exerciseMode() {
  return productionCourse?.tab === 'exercises' || !!(productionTestSchool && cloudPanel?.hasSchoolQuestion?.(question));
}
function diagnosticRun() {
  if (exerciseMode()) return null;
  if (!question || question.kind === 'explanation' || trialSuspended || runner.active || !effectiveSource(question)) return null;
  const result = visibleRun(question);
  if (!result || (!result.error && result.outcome !== 'success')) return null;
  return result.code === effectiveCode(question) && result.setupCode === (effectiveSetupCode(question) || '') &&
    result.stdin === currentEntry().stdin ? result : null;
}
function studyMaterialCode(body) {
  if (!body || body.hidden) return '';
  return [...body.querySelectorAll('code, tt, kbd')]
    .filter(node => !node.closest('[hidden], .lesson-example-output, pre.result, pre.error, .katex'))
    .slice(0, 40).map(node => node.textContent).join('\n');
}

let unitStudySymbol;
function courseUnitStudySymbol() {
  if (!sourceLesson && !demoMaterial) return '';
  if (unitStudySymbol === undefined) {
    const models = sourceLesson ? sourceLesson.set.questions.map(q => sourceLesson.step(q)?.modelCode) :
      [...demoMaterial.values()].map(studyMaterialCode);
    // 単元の先の例文で使う入力記号を一つ選ぶ。
    unitStudySymbol = models.filter(Boolean).map(studyKeyboardSymbol).find(Boolean) ?? '';
  }
  return unitStudySymbol;
}

function courseSenpaiGuide() {
  const course = productionCourse;
  if (!course) return null;
  const context = `${course.tab}/${course.view}/${course.activePractice || (question ? questionKey(workQuestion()) : '')}`;
  const action = (key, text, target, label, face = 'normal', focusOnly = false) => ({
    key: context + '/' + key, text, target, action: label, face, focusOnly
  });
  const available = id => ($(id)?.getClientRects().length && !$(id).disabled ? $(id) : null);
  const control = (key, text, id, label, face, focusOnly) => action(key, text, available(id), label, face, focusOnly);
  const study = (suggestion, phase, {
    title = $('question-title-text').textContent, body = $('py21-lesson-material'), instruction, sample = ''
  } = {}) => {
    const guidance = studyGuidance(suggestion, {
      phase, title, instruction, material: body && !body.hidden ? body.textContent.slice(0, 1600) : ''
    });
    if (course.unit.id === 'py12' && ['read', 'example'].includes(phase)) {
      guidance.alternatives.unshift('エラーが出たら「エラーを探す」を押して、強調された行か行番号の⚠からヒントを開こう。');
      guidance.alternatives.push('変数名のつづりや大文字・小文字、引用符の閉じ忘れも確認しよう。');
    }
    if (phase !== 'compare') {
      const values = [...(instruction ?? '').matchAll(/`([^`]+)`/g)].map(([, part]) => part);
      const code = [studyMaterialCode(body), sample, ...values].join('\n');
      guidance.symbol = studyKeyboardSymbol(code) || courseUnitStudySymbol();
    }
    return guidance;
  };
  if (trialSuspended) return action('connection', '学校アカウントの接続状況を確かめよう。');
  if (course.view === 'notice') {
    if (available('course-connect')) return control('connect', '学校アカウントをつないで、配付された教材を開こう。', 'course-connect', '接続へ', 'normal', true);
    return action('notice', 'この単元で開ける教材は、上のタブで確認しよう。');
  }
  if (course.view === 'quiz') {
    const quiz = productionPanel?.quiz;
    if (quiz?.finished) return control('quiz-result', '採点結果と解説を確かめよう。', 'py21-quiz-results', '採点結果へ', 'normal', true);
    if (quiz?.draft?.pending) return control('quiz-receipt', '提出結果を確認しよう。', 'py21-quiz-lookup', '結果の照会へ', 'thinking', true);
    if (available('py21-quiz-start')) return control('quiz-start', '準備ができたら、確認テストを始めよう。', 'py21-quiz-start', '開始ボタンへ', 'normal', true);
    if (available('py21-quiz-count')) return control('quiz-progress', '回答の進み具合を確かめよう。', 'py21-quiz-count', '回答状況へ', 'normal', true);
    return action('quiz', '確認テストの画面で、受験状況を確かめよう。');
  }
  if (course.tab === 'exercises') {
    return action('exercise-tools','記号の入力方法を調べられます。操作で困ったらヘルプデスクを開こう。');
  }
  if (course.view === 'practice') {
    const content = $('course-practice-content');
    const input = content.querySelector('.course-sandbox form:not([hidden]) input');
    if (input) return action('practice-input', '出力欄に値を入力して、Enterで続きを実行しよう。', input, '入力欄へ', 'thinking', true);
    if (content.querySelector('.practice-run[data-state="stop"]')) return action('practice-running', '実行中です。出力を待とう。', null, '', 'thinking');
    if (content.querySelector('.sandbox-error')) return action('practice-error', '出力欄のエラーを読んで、直す場所を確かめよう。', null, '', 'hint');
    const studyPhase = content.querySelector('.practice-output-question') ? 'reading' : 'activity';
    return study(action('practice', '例題の指示を読んで、順に確かめよう。'), studyPhase, {
      title: $('course-practice-title').textContent,
      body: content.querySelector('.practice-body > p:nth-child(2)'),
      sample: course.activities.items().find(item => 'practice-' + item.id === course.activePractice)?.code
    });
  }
  if (!question || !course.canEdit) return null;
  if (question.kind === 'explanation') {
    if (activityLabel(question) === 'ケース') return action('experiment', '条件を変えると選ぶ手法も変わるかな？　予想と結果を比べてから、理由を選ぼう。');
    if (activityLabel(question)) return action('experiment', '条件を一つずつ試そう。「まとめ」で実験の結果を比べられるよ。');
    if (loopPractice) return action('loop-example', '同じ数が表示され続けるときと、1から5までで終わるときの違いを見てみよう。');
    return study(control('read', '解説を読んだら、次へ進もう。', 'py21-mark-read', '確認ボタンへ', 'normal', true), 'read');
  }
  if (runner.active) {
    if (available('input-line')) return control('input', '出力欄に値を入力して、Enterで続きを実行しよう。', 'input-line', '入力欄へ', 'thinking', true);
    return action('running', '実行中です。出力を待とう。', null, '', 'thinking');
  }
  const example = isExampleStep(question);
  const nextExample = example && ['py21-demo-next', 'course-continue'].map(available)
    .find(button => button?.classList.contains('primary'));
  if (example && practiceSummaryKey) {
    if (!$('py21-practice-results').childElementCount) {
      return action('comparison-empty', '各確認で実行すると、試した値と出力をここで比べられるよ。');
    }
    return study(action('comparison', '試した値と出力を見比べよう。', nextExample, nextExample?.textContent), 'compare');
  }
  const result = diagnosticRun();
  if (result?.error && result.examplePassed !== true) {
    if (markedErrors) return action('error-marked', '強調した行か、行番号の⚠を押してヒントを開こう。', null, '', 'hint');
    if (available('error-line-hint')) return action('error-hint-ready', '出力欄の「ヒントを表示」を押して確かめよう。', null, '', 'hint');
    return control('error', '止まった場所を「エラーを探す」で確かめよう。', 'find-errors', 'エラーを探す', 'hint');
  }
  if (example) {
    if (!$('result-note').hidden) {
      return control('example-changed', 'コードを変更したね。もう一度実行して、今の出力を確かめよう。', 'run', 'もう一度実行', 'hint');
    }
    const check = available('py21-practice-next');
    if (check?.classList.contains('primary')) {
      return study(action('checked-' + check.textContent, '確認できたね。続きへ進もう。', check, check.textContent, 'resolved'), 'reviewed');
    }
    if (lessonStep(question)?.practice && !result && practicePosition(question).index === 1) {
      return control('practice-change', '②の指示を読んで、強調された行を変更してみよう。', 'course-code-link', 'コード欄へ');
    }
    if (lessonStep(question)?.prefilled && !result && !nextExample) {
      return control('prefilled', '入力済みの見本を実行してから、値を変えて試してみよう。', 'course-code-link', 'コード欄へ');
    }
    if (nextExample && (!result || result.examplePassed !== false)) {
      return study(action('cleared', '確認できたね。次に進もう。', nextExample, nextExample.textContent, 'resolved'), 'reviewed');
    }
    if (result?.examplePassed === false) {
      return control('review', '今の出力と、見本や設問の指示を見比べよう。', 'find-errors', '出力を見直す', 'hint');
    }
    const steps = guidedPracticeSteps(question);
    const index = steps.length ? practicePosition(question).index : 0;
    const text = index ? '設問で指定された値に変えて、もう一度実行しよう。' : '見本を見ながら、コードを入力して実行しよう。';
    return study(control('example-' + index, text, 'course-code-link', 'コード欄へ'),
      index ? 'check' : 'example', { instruction: steps[index] ?? $('py21-practice-instruction').textContent });
  }
  return null;
}
function currentErrorLocations(result = diagnosticRun()) {
  return (result?.diagnostics?.locations || []).filter(item => Number.isInteger(item.line) && item.line > 0 &&
    item.line <= (item.source === 'setup' ? result.setupCode : result.code).split('\n').length);
}
function goToErrorLine(location) {
  if (location.source === 'setup') {
    $('setup').open = true;
    $('setup-code').focus();
    $('setup').scrollIntoView({block: 'nearest'});
    return;
  }
  const lines = codeValue().split('\n'), line = lines[location.line - 1] ?? '';
  const quote = location.quoteDelimiters?.[0];
  const from = quote ? Array.from(line).slice(0, quote.column - 1).join('').length : 0;
  const to = quote ? from + quote.character.length : line.length;
  if (cm) {
    const row = location.line - 1;
    cm.setSelection({line: row, ch: from}, {line: row, ch: quote ? to : from});
    cm.focus();
    cm.scrollIntoView({line: row, ch: from}, 60);
    return;
  }
  const offset = lines.slice(0, location.line - 1).reduce((sum, text) => sum + text.length + 1, 0);
  $('code').focus();
  $('code').setSelectionRange(offset + from, offset + to);
}
function showErrorHint(location, opener = document.activeElement, newConversation = false) {
  const result = diagnosticRun();
  if (!result || (location && !currentErrorLocations(result).includes(location))) return;
  const environmentError = result.outcome === 'environment_error';
  const errorName = location?.name ?? result.diagnostics?.name;
  const canConsult = !environmentError && !['SyntaxError', 'IndentationError', 'TabError'].includes(errorName);
  let hint;
  if (location) hint = errorHints(location);
  else if (environmentError) hint = { summary: '実行環境の準備中に止まりました。通信を確認し、もう一度実行してください。', steps: [] };
  else if (result.error) hint = { summary: 'エラーの種類と末尾の説明を読み、実行を止めた処理を確かめましょう。', steps: [] };
  else hint = { summary: '入力値と実際の出力を、問題の入出力例と見比べましょう。', steps: ['予想と違う箇所を見つけたら、その値を作る計算や条件を調べてみましょう。'] };
  const heading = location
    ? `${location.source === 'setup' ? '共通の準備コード ' : ''}${location.line}行目のヒント`
    : result.error ? '実行エラーの確認' : '出力の見直し';
  if (courseSenpai) {
    const safeErrorName = /^[A-Za-z][A-Za-z0-9_.]{0,79}$/.test(errorName ?? '') ? errorName : 'Exception';
    const maySend = canConsult && !result.truncated &&
      !['SyntaxError', 'IndentationError', 'TabError'].includes(safeErrorName.split('.').at(-1)) &&
      !result.diagnostics?.locations?.some(item => item.source === 'setup');
    const consultation = maySend ? {
      runId: result.runId, code: result.code, kind: result.error ? 'error' : 'output',
      problem: { questionId: question.questionId, version: question.version }, title: question.title,
      errorName: result.error ? safeErrorName : '',
      evidence: result.error
        ? [safeErrorName, location?.message || result.diagnostics?.message].filter(Boolean).join(': ')
        : result.programStdout
    } : null;
    const followUps = result.error ? errorFollowUps({ location, diagnostics: result.diagnostics, environmentError }) : [];
    courseSenpai.localHint({
      runId: result.runId, title: question.title, heading, error: result.error, errorName, newConversation,
      line: location?.line, locationSource: location?.source,
      code: location?.source === 'setup' ? result.setupCode : result.code, output: result.text,
      diagnostic: !environmentError && result.error ? location || result.diagnostics : null,
      hint, followUps, consultation, source: opener
    });
    return;
  }
  diagnosticHint = { runId: result.runId, opener, canConsult };
  $('error-hint-title').textContent = heading;
  $('error-hint-type').textContent = location ? `${location.name}: ${location.message}` : result.error;
  $('error-hint-type').hidden = !result.error;
  $('error-hint-summary').textContent = hint.summary;
  $('error-hint-steps').replaceChildren(...hint.steps.map(text => { const li = document.createElement('li'); li.textContent = text; return li; }));
  $('error-hint-steps').hidden = !hint.steps.length;
  $('error-hint-example').hidden = !hint.example; $('error-hint-example').textContent = hint.example || '';
  $('error-hint-advice').textContent = result.error ? 'このエラーを相談する' : '出力について相談する';
  $('error-hint-advice').hidden = !canConsult;
  $('error-hint-share').hidden = !canConsult;
  $('error-hint-share').textContent = canConsult ? advicePanel.sendNotice(result.error) : '';
  openDialog($('error-hint-dialog'));
}
function renderErrorSearchRecord() {
  const record = $('error-search-record');
  let message = '';
  if (question && question.kind !== 'explanation' && !trialSuspended && !py21Quiz?.active && !productionPanel?.quiz.active) {
    if (visibleRun(question)?.errorSearchRecord === 'failed') {
      message = '「エラーを探す」の利用記録をブラウザに保存できませんでした。';
    } else {
      try {
        const usedAt = store?.errorSearchUsedAt(draftQuestion(question));
        if (usedAt) message = `「エラーを探す」の最終利用　${usedAt.toLocaleString('ja-JP')}`;
      } catch {
        message = '「エラーを探す」の利用記録を読み取れませんでした。';
      }
    }
  }
  record.textContent = message;
  record.hidden = !message;
}
function openMarkedError(location, opener) {
  const fresh = newErrorConversation;
  newErrorConversation = false;
  showErrorHint(location, opener, fresh);
}

function findErrors(event) {
  const result = diagnosticRun();
  if (!result) return;
  const opener = event.currentTarget;
  if (result.errorSearchRecord !== 'saved') {
    try {
      if (!store) throw new Error('ブラウザ保存を利用できません。');
      store.recordErrorSearch(draftQuestion(question));
      result.errorSearchRecord = 'saved';
    } catch {
      result.errorSearchRecord = 'failed';
    }
    renderErrorSearchRecord();
  }
  rememberErrorReview(result);
  clearErrorMarkers();
  const locations = currentErrorLocations(result);
  if (!result.error || !courseSenpai && !locations.length) return showErrorHint(undefined, opener, true);
  newErrorConversation = !!courseSenpai;
  const byLine = new Map();
  for (const item of locations) if (item.source === 'code' && !byLine.has(item.line)) byLine.set(item.line, item);
  if (cm && byLine.size) {
    for (const [line, location] of byLine) {
      const marker = document.createElement('button');
      marker.type = 'button'; marker.className = 'error-hint-marker';
      marker.setAttribute('aria-label', `${line}行目のエラーのヒントを表示`);
      marker.setAttribute('aria-haspopup', 'dialog'); marker.setAttribute('aria-controls', courseSenpai ? 'operation-help' : 'error-hint-dialog');
      marker.title = `${line}行目のヒントを表示`;
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('aria-hidden', 'true');
      const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      shape.setAttribute('d', 'M12 3 2 21h20L12 3Zm0 6v5m0 3v1');
      shape.setAttribute('fill', 'none'); shape.setAttribute('stroke', 'currentColor'); shape.setAttribute('stroke-width', '2');
      shape.setAttribute('stroke-linejoin', 'round'); icon.append(shape);
      const number = document.createElement('span'); number.textContent = line;
      marker.append(icon, number);
      marker.addEventListener('click', () => {
        marker.dataset.hintOpened = '';
        openMarkedError(location, marker);
      });
      cm.setGutterMarker(line - 1, 'CodeMirror-linenumbers', marker);
      if (courseSenpai) {
        const handle = cm.addLineClass(line - 1, 'wrap', 'error-hint-line');
        if (handle) errorLineMarks.push(handle);
      }
      const text = Array.from(cm.getLine(line - 1));
      for (const {column, character} of location.quoteDelimiters || []) {
        if (text[column - 1] !== character) continue;
        const ch = text.slice(0, column - 1).join('').length;
        quoteMarks.push(cm.markText({line: line - 1, ch},
          {line: line - 1, ch: ch + character.length}, {className: 'quote-delimiter-warning'}));
      }
    }
    markedErrors = true;
    const first = [...byLine.keys()][0] - 1;
    cm.scrollIntoView({line: first, ch: 0}, 60);
    cm.getWrapperElement().querySelector('.error-hint-marker')?.focus({ preventScroll: true });
  } else {
    const location = locations[0];
    if (!courseSenpai && location) goToErrorLine(location);
    const action = $('error-line-hint');
    action.textContent = location
      ? `⚠ ${location.source === 'setup' ? '準備コード ' : ''}${location.line}行目のヒント`
      : '⚠ 実行エラーのヒントを表示';
    action.hidden = false;
    action.focus({ preventScroll: true });
  }
  courseSenpai?.update();
}
function effectiveSource(q) {
  if (q.kind === 'confirmation') return confirmationPanel?.source(q);
  if (q.useExistingQuestionCode) return selectedSet.questions.find(p => p.questionId === q.useExistingQuestionCode && p.version === q.version);
  return q;
}
function effectiveCode(q) { return currentEntry(effectiveSource(q)).code; }
function effectiveSetupCode(q) { return q.kind === 'confirmation' ? effectiveSource(q).setupCode : q.setupCode; }
function adviceSnapshot() {
  if (trialSuspended || !question || question.kind === 'explanation' || !effectiveSource(question)) return null;
  const result = diagnosticRun();
  return { setId: question.setId, questionId: question.questionId, version: question.version,
    title: $('question-title-text').textContent || question.title,
    code: result?.code ?? effectiveCode(question), setupCode: result?.setupCode ?? (effectiveSetupCode(question) || ''),
    runId: result?.runId || '', errorText: result?.error || '' };
}
function referencedByConfirmation(q) {
  return catalog?.sets.some(set => set.questions.some(item => item.kind === 'confirmation' && item.codeRefs.some(ref => questionKey(ref) === questionKey(q))));
}
function errorHistoryWorkspace() {
  const prefix = trialStoragePrefix || productionTestPrefix || (teacherPreviewMode ? 'preview.' : 'public.');
  return prefix + (productionTest?.id || 'editor');
}
function trackRunRecord(task) {
  trialWrites.add(task);
  task.finally(() => trialWrites.delete(task));
}
function errorRecordMessage(workspace, message) {
  if (!trialSuspended && workspace === errorHistoryWorkspace()) $('error-history-status').textContent = message;
}
function updateErrorRecord(workspace, operation, school, message = 'エラー発生時のコードと種類をブラウザに記録しました。') {
  const task = operation.then(() => {
    errorRecordMessage(workspace, message);
    if (school && !trialSuspended && workspace === errorHistoryWorkspace()) productionPanel?.errorsChanged();
    return true;
  }, () => {
    errorRecordMessage(workspace, 'エラー記録をブラウザに保存できませんでした。ブラウザの保存設定を確認してください。');
    return false;
  });
  trackRunRecord(task);
  return task;
}
function recordPythonError(snapshot, result) {
  if (result.outcome !== 'error' || !result.diagnostics?.name || result.truncated) return;
  const { workspace, school, reference } = snapshot.errorContext;
  const run = { ...reference, runId: snapshot.runId.replaceAll('-', ''), code: snapshot.code,
    occurredAt: new Date().toISOString(), reviewed: false, ...classifyPythonError(result.diagnostics) };
  result.history = { workspace, school, runId: run.runId,
    saved: updateErrorRecord(workspace, errorHistory.record(workspace, run, school), school) };
}
function rememberErrorReview(result) {
  const history = result.history;
  if (!history || history.reviewing) return;
  history.reviewing = true;
  const { workspace, school, runId } = history;
  const task = history.saved.then(saved => saved && updateErrorRecord(workspace, errorHistory.review(workspace, runId),
    school, '「エラーを探す」の利用をエラー記録に追加しました。'));
  trackRunRecord(task.then(saved => { if (!saved) history.reviewing = false; }));
}
async function recordTrial(snapshot, result) {
  if (!snapshot.recordTrial || result.trialRecorded) return;
  result.trialRecorded = true;
  const { journal, lessonQuestion, lessonExample } = snapshot;
  try {
    if (lessonExample) {
      const { practice } = lessonExample;
      const index = snapshot.exampleCheckIndex;
      const answer = practice?.confirm(index, snapshot.code, result);
      result.examplePassed = practice ? !!answer : matchesCourseExampleRun(lessonExample, snapshot.code, result);
      if (result.examplePassed && (!practice || index === 0)) {
        const key = exampleKey(lessonQuestion);
        if (journal.response(key)?.answer !== 'passed') await journal.setResponse(key, { answer: 'passed' });
        if (snapshot.workId) {
          const workKey = exampleWorkKey(lessonQuestion, snapshot.workId);
          if (journal.response(workKey)?.answer !== 'passed') await journal.setResponse(workKey, { answer: 'passed' });
        }
      }
      if (answer && snapshot.workId) {
        const key = practiceResultKey(lessonQuestion, snapshot.workId, index);
        if (journal.response(key)?.answer !== answer) await journal.setResponse(key, { answer });
      }
    } else {
      const trial = { source: snapshot.source, code: snapshot.code, inputs: result.inputs,
        ...(snapshot.observeTrial && typeof result.observation === 'string' ? {observed:result.observation === '1'} : {}),
        stdout: result.programStdout, stderr: result.stderr + (result.error ? (result.stderr ? '\n' : '') + result.error : ''),
        outcome: result.outcome, truncated: result.truncated, at: new Date().toISOString() };
      if (lessonQuestion && snapshot.exampleCheckIndex !== undefined) {
        const checks = py21DemoChecks(lessonQuestion, summarizePy21Demo([trial]));
        result.examplePassed = checks[snapshot.exampleCheckIndex]?.passed;
      }
      await journal.record(trial, { workId:snapshot.workId });
      if (productionTestSchool && lessonQuestion && journal !== demoConfirmationStore) {
        const progress = summarizePy21Demo(journal.snapshot().trials);
        const earned = py21DemoChecks(lessonQuestion, progress).filter(check => check.passed).length;
        for (let index = 1; index <= earned; index++) {
          const key = exampleKey(lessonQuestion, index);
          if (journal.response(key)?.answer !== 'passed') await journal.setResponse(key, { answer: 'passed' });
        }
      }
    }
    trialRecordFailures.delete(snapshot.runId);
    if (journal !== confirmationStore && journal !== demoConfirmationStore) return;
    if (journal.lastError) showNotice(journal.lastError.message, true);
    updateProgress(); updateNavigationRatings();
  } catch (error) { trialRecordFailures.add(snapshot.runId); showNotice('試行記録を保存できません。' + error.message, true); }
}
const runner = new PythonRunner(event => {
  if (!runSnapshot) return;
  const { result, key } = runSnapshot;
  if (outputs.get(key) !== result) return;
  if (event.type === 'text') { if(event.stream === 'stderr') result.stderr += event.text; else {result.text += event.text;if(event.stream==='input')result.inputEcho+=event.text;else { result.stdout+=event.text; if (!event.inputPrompt) result.programStdout+=event.text; }} }
  if (event.type === 'status') result.status = event.text;
  if (event.type === 'consumed-input') result.inputs.push({ prompt: event.prompt, value: event.value, ...(event.eof ? { eof: true } : {}) });
  if (event.type === 'figure') result.files.push({ kind: 'figure', name: `graph-${result.files.length + 1}.png`, data: event.data });
  if (event.type === 'file') result.files.push({ kind: 'file', name: String(event.name).replace(/[^\p{L}\p{N}_.-]/gu, '_'), data: event.data });
  if (event.type === 'input') {
    result.status = '入力を待っています'; $('interactive-input').hidden = false; $('input-line').value = '';
  }
  if (event.type === 'done') {
    result.outcome='success';
    if (typeof event.observation === 'string') result.observation = event.observation;
    result.status = '実行が終了しました';
    const e = entries.get(key);
    if (e && question.kind !== 'confirmation' && runSnapshot.code === effectiveCode(question) && e.stdin === runSnapshot.stdin) {
      e.practiced = true;
      saveAuto(e);
    }
  }
  if (event.type === 'error') { result.error = event.error; result.diagnostics = event.diagnostics; result.status = 'エラーで終了しました';result.outcome=event.outcome || 'error';result.truncated=event.error.includes('出力が上限'); }
  if (event.type === 'stopped') {
    result.status = event.text;
    result.outcome = 'stopped';
    result.truncated = event.truncated;
    result.autoStopped = event.automatic;
    if (event.text.includes('上限')) showNotice(event.text, true);
  }
  if (event.type === 'error') recordPythonError(runSnapshot, result);
  if (['done', 'error', 'stopped'].includes(event.type)) {
    $('interactive-input').hidden = true;
    trackRunRecord(recordTrial(runSnapshot, result));
  }
  if (question && draftKey(question) === runSnapshot.key) {
    renderOutput(); updateProgress(); cloudPanel?.render();
    if (event.type === 'input') { $('input-line').focus(); $('input-line').scrollIntoView({block:'nearest'}); }
  }
});
function run(studyCase) {
  if (trialSuspended || !question || question.kind === 'explanation' || runner.active || practiceSummaryKey ||
      productionCourse && !productionCourse.canEdit) return;
  const code = effectiveCode(question), stdin = currentEntry().stdin;
  if (inputChecks?.selected) studyCase = inputChecks.selected;
  if (code.length > LIMITS.code || stdin.length > LIMITS.code) return showNotice('コードまたは入力値が長すぎます。', true);
  clearErrorMarkers();
  const source = effectiveSource(question);
  const setupCode = effectiveSetupCode(question) || '', runId = crypto.randomUUID();
  runGeneration++;
  const example = isExampleStep(source);
  const steps = guidedPracticeSteps(question);
  const exampleCheckIndex = productionCourse && example ? (steps.length ? practicePosition(question).index : 0) : undefined;
  const record = example || referencedByConfirmation(source) || py21Mode && cloudPanel.hasSchoolQuestion(source) || !!exerciseStudy(source);
  const errorContext = { workspace: errorHistoryWorkspace(),
    school: !!(productionPanel && trialStoragePrefix &&
      (cloudPanel.hasSchoolQuestion(question) || productionPanel.recordsExample(question) ||
        cloudPanel.lessonDrafts && isExampleStep(question))),
    reference: { setId: question.setId, questionId: question.questionId, version: question.version } };
  const result = { code, setupCode, runId, stdin, text: '', stdout: '', programStdout: '', inputs: [], inputEcho: '',
    stderr: '', error: '', outcome: 'not_run', truncated: false, status: '準備中', files: [] };
  if (inputChecks?.label) result.inputLabel = inputChecks.label;
  runSnapshot = { key: draftKey(question), code, stdin, runId, setupCode, result,
    source: { questionId: source.questionId, version: source.version }, recordTrial: record && setupCode === (source.setupCode || ''),
    journal: currentJournalStore(source), lessonQuestion: example && !py21Mode ? source : null,
    lessonExample: sourceLesson?.step(source), exampleCheckIndex, workId: draftWorkId(source), errorContext };
  outputs.set(runSnapshot.key, result);
  const observation = source.setId && exercisePolicy(source)?.review?.rule;
  runSnapshot.observeTrial = ['exchange','predicate','count'].includes(observation);
  runner.run({ code, setupCode, observation, guardLoops: !!productionTest, stdin: studyCase ? (studyCase.inputs ?? (studyCase.values ?? [studyCase.value]).map(String)) : stdinLines(stdin),
    ...(studyCase?.seed === undefined ? {} : { seed: studyCase.seed }) });
  if (steps.length) {
    const next = adjacentQuestion(1);
    renderExampleChecks(next, !next);
  }
  renderExerciseChecks();
  renderOutput();
  cloudPanel?.render();
}
function addCloudCatalog(incoming) {
  if (py21Mode) incoming = { ...incoming, sets: [py21Course.buildTrialCourse(incoming)] };
  const priorCatalog = catalog ?? (productionTestSchool ? productionPublicCatalog : null);
  const existing = priorCatalog?.sets.flatMap(set => set.questions) ?? [];
  for(const q of incoming.sets.flatMap(s=>s.questions)) {
    const old=existing.find(p=>questionKey(p)===questionKey(q));
    if(old && ['prompt','templateCode','setupCode','kind','useExistingQuestionCode','codeRefs','checkType','checkConfig'].some(k=>JSON.stringify(old[k])!==JSON.stringify(q[k])))throw new Error('同じID・版で問題内容が異なります。編集中の内容は保持しています。新しい版で接続してください。');
  }
  catalogGeneration++;
  if (productionTestSchool && productionPublicCatalog) {
    catalog = structuredClone(productionPublicCatalog);
    catalog.schema = incoming.schema;
    catalog.sets.push(...incoming.sets);
    $('question-list').replaceChildren();
    return; // 保存先との本人照合後に、新しい配付一覧でタブを開く。
  }
  if(!catalog)catalog={schema:'python-editor-catalog-v1',label:incoming.label,sets:[]};
  if(incoming.schema==='python-editor-catalog-v2')catalog.schema=incoming.schema;
  for(const set of incoming.sets) {
    const prior=catalog.sets.find(s=>s.setId===set.setId);
    if(prior){prior.title=set.title;for(const q of set.questions)if(!prior.questions.some(p=>questionKey(p)===questionKey(q)))prior.questions.push(q);}
    else catalog.sets.push(set);
  }
  if (productionCourse) return; // 保存先との本人照合が完了してから、選択中のタブを開く。
  buildSetPicker();
  const matchesRequest = (set, q) => (!requested.set || set.setId === requested.set || py21Mode && q.setId === requested.set) &&
    (!requested.question || q.questionId === requested.question) && (!requested.version || q.version === requested.version);
  const wanted = pendingRequested && catalog.sets.find(set => set.questions.some(q => matchesRequest(set, q)));
  if(wanted&&!runner.active&&(!question||editGeneration===0)) {
    pendingRequested=false;selectSet(wanted,wanted.questions.find(q=>matchesRequest(wanted,q)));
  } else if(selectedSet)selectSet(selectedSet,question,true);else if(catalog.sets[0]) {
    let last; try { last = schoolTrialMode || productionTestSchool ? store?.last() : null; } catch {}
    const set = catalog.sets.find(item => item.setId === last?.set) || catalog.sets[0];
    const q = set.questions.find(item => item.questionId === last?.question && item.version === last?.version);
    selectSet(set, q);
  }
}
function importCloudDraft(incoming, { keepSelection = false } = {}) {
  pendingRequested = false;
  if (!store) throw new Error('取り込み前の控えを保存できません。コードをファイルに保存してください。');
  const ref = findDraftQuestion(incoming);
  if (!ref) throw new Error('この問題・版を読み込めません。クラウドの下書きは保持しています。');
  const material = materialQuestion(ref), set = catalog.sets.find(s => s.setId === material.setId);
  const q = set.questions.find(item => questionKey(item) === questionKey(material));
  const validated = validateDraft({app:APP,version:FORMAT,entries:[incoming]}).entries[0];
  store.prepareImport({ ...draftEntry(ref) }, 'クラウドの続きの取り込み前');
  const entry = { ...validated, updatedAt:new Date().toISOString(), practiced:false };
  const key = questionKey(ref);
  store.write(entry, 'auto');
  entries.set(key, entry);
  docs.delete(key);
  outputs.delete(key);
  unpersistedDrafts.delete(key);
  updatedInAnotherTab.delete(key);
  if (keepSelection && productionTest && question && draftKey(question) !== key) {
    updateProgress();
    updateNavigationRatings();
    return;
  }
  if (runner.active) runner.stop('クラウドの下書きを取り込むため停止しました。');
  const check = practiceParent(ref);
  const work = { ...q, version: check?.version ?? ref.version };
  if (canVersionDraft(q)) setWorkSelection(q, work);
  if (check) {
    const position = practicePosition(q, work);
    rememberPracticePosition(work, { index: check.index, reached: Math.max(position.reached, check.index) });
  }
  selectSet(set, q);
}
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name;
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function downloadDraftParts(parts, basename, target = $('draft-parts')) {
  const save = (text, name) => download(new Blob([text], { type:'application/json' }), name + '.json');
  if (parts.length === 1) {
    save(parts[0], basename);
    return true;
  }
  target.replaceChildren(...parts.map((text, index) => {
    const button = document.createElement('button');
    const number = index + 1;
    button.type = 'button';
    button.textContent = `ファイル ${number} / ${parts.length} を保存`;
    button.addEventListener('click', () => save(text, `${basename}-${number}-of-${parts.length}`));
    return button;
  }));
  if (target === $('draft-parts')) openDialog($('draft-parts-dialog'));
  return false;
}
function saveBrowser() {
  if (!question || question.kind === 'explanation') return;
  closeMenus(true);
  if (confirmationPanel.unrecorded()) { showNotice('入力中の確認問題の回答があります。「回答を記録」を押してから保存してください。', true); return; }
  try {
    if (!store) throw new Error('ブラウザ保存が利用できません。');
    store.write({ ...currentEntry(), updatedAt: new Date().toISOString() }, 'manual');
    const pendingAuto = unpersistedDrafts.has(draftKey());
    setStatusText($('save-status'), pendingAuto ? 'ブラウザに明示保存済み。自動保存も確認してください。' : 'ブラウザに明示保存済み',
      pendingAuto ? 'warning' : 'success');
  }
  catch (e) { showNotice(e.message, true); }
  renderCourseQuestionWork();
}
async function pendingRecords() {
  while (trialWrites.size) await Promise.all([...trialWrites]);
  await Promise.all([confirmationStore.idle(), demoConfirmationStore?.idle()]);
}
function localFileEntries() {
  if (productionTest) return availableDraftQuestions().filter(q => q.kind !== 'explanation' && localDraftExists(q)).map(q => {
    if (!unpersistedDrafts.has(questionKey(q))) {
      try { const saved = store?.readRecord(q); if (saved) return saved.entry; }
      catch (error) { showNotice(error.message, true); }
    }
    return draftEntry(q);
  });
  if (py21Mode) {
    return selectedSet.questions.filter(q => q.kind === 'code').map(currentEntry)
      .filter(entry => entry.updatedAt || entry.practiced || entry.stdin);
  }
  if (lessonStep(question)) {
    // 解説を開き直した直後でも、訪問済みの例文の下書きをすべて書き出す。
    return selectedSet.questions.filter(isExampleStep).map(currentEntry)
      .filter(entry => entry.updatedAt || entry.code || entry.stdin || entry.practiced);
  }
  return [...entries.values()].filter(entry => !lessonStep(entry));
}
function currentJournalStore(q = question) {
  return py21Mode || !lessonStep(q) || (productionTestSchool && trialStoragePrefix)
    ? confirmationStore : demoConfirmationStore;
}
async function exportLocalFile() {
  if (!question || trialSuspended) throw new Error('問題を開いてからファイルに保存してください。');
  const scope = trialStoragePrefix;
  await pendingRecords();
  if (trialSuspended || scope !== trialStoragePrefix) throw new Error('試用アカウントが切り替わりました。もう一度ファイルに保存してください。');
  if (confirmationPanel.unrecorded()) throw new Error('入力中の確認問題の回答があります。「回答を記録」を押してからファイルへ保存してください。');
  const snapshot = { edit: editGeneration, run: runGeneration, incompleteTrials: trialRecordFailures.size };
  return { ...snapshot, parts: draftFileParts(localFileEntries(), currentJournalStore().snapshot()) };
}
async function saveFile() {
  closeMenus(true);
  try {
    const saved = await exportLocalFile(), started = downloadDraftParts(saved.parts, 'python-draft');
    const message = started ? '保存ファイルのダウンロードを開始しました。続きは「ファイルから開く」で取り込めます。'
      : `保存ファイルを${saved.parts.length}個に分けました。すべて保存してください。`;
    showNotice(message +
      (saved.incompleteTrials ? '一部の試行記録は追加できていません。ファイルには現在のコードと記録済みの試行だけが含まれます。画面を閉じず、教員へ相談してください。' : ''), saved.incompleteTrials ? 'warning' : 'info');
  } catch (error) { showNotice(error.message, true); }
}
function finishDialog() {
  closeMenus(true);
  $('finish-draft-parts').replaceChildren();
  setStatusText($('finish-status'), 'このMacにファイルを保存し、保存先を確認してからタブを閉じてください。', 'info');
  $('finish-status').classList.remove('danger');
  openDialog($('finish-dialog'));
}
async function finishWork() {
  const button = $('finish-save'); button.disabled = true;
  let fileMessage = '';
  const files = $('finish-draft-parts');
  files.replaceChildren();
  $('finish-status').classList.remove('danger');
  try {
    if (runner.active) runner.stop('作業を終了するため停止しました。');
    const saved = await exportLocalFile();
    fileMessage = downloadDraftParts(saved.parts, 'python-draft', files)
      ? 'ファイルのダウンロードを開始しました。'
      : `分けた${saved.parts.length}個のファイルをすべて保存してください。`;
    setStatusText($('finish-status'), fileMessage + 'クラウドの保存状態を確認しています…', 'info');
    const result = await cloudPanel?.flushDrafts?.();
    if (saved.edit !== editGeneration || saved.run !== runGeneration || runner.active || trialWrites.size || currentJournalStore().pending.size || confirmationPanel.unrecorded())
      throw new Error('保存ファイル作成後に作業が再開されました。未記録の回答があれば記録し、もう一度ファイルに保存して最新の内容を残してください。');
    if (trialRecordFailures.size)
      throw new Error('一部の試行記録を追加できていません。ファイルには現在のコードと記録済みの試行だけが含まれます。画面を閉じず、教員へ相談してください。');
    if (result && !result.saved && (result.connected || cloudPanel?.unsaved()))
      throw new Error('クラウドには未保存・未確認の内容があります。保存先を確認し、必要なら再接続または競合を解決してください。');
    const savedToCloud = !!result?.connected;
    const cloudMessage = savedToCloud ? 'クラウドに保存済みです。' : 'クラウドは未接続です。';
    setStatusText($('finish-status'), cloudMessage + fileMessage + 'ファイルの保存先を確認してから、このタブを閉じてください。',
      savedToCloud ? 'success' : 'info');
  } catch (error) {
    setStatusText($('finish-status'), fileMessage + error.message, 'error');
    $('finish-status').classList.add('danger');
  } finally { button.disabled = false; }
}
function isCurrentLegacyRecovery(session) {
  const recovery = cloudPanel?.legacyRecovery?.();
  return !trialSuspended && recovery?.available && recovery.session === session;
}
function legacyJournalForCatalog(journal, keys) {
  const trials = journal.trials.filter(trial => keys.has(questionKey(trial.source)));
  const trialIds = new Set(trials.map(trial => trial.id));
  const responses = Object.fromEntries(Object.entries(journal.responses).filter(([key, response]) =>
    keys.has(key) && Object.values(response.selections || {}).every(id => trialIds.has(id))));
  return { schema: journal.schema, trials, responses };
}
function showLegacyChoices(recovery) {
  const root = $('legacy-restore-options'), status = $('legacy-restore-status');
  root.replaceChildren();
  let unreadable = false;
  const keepUnreadable = () => { unreadable = true; };
  const add = (label, entries, journal) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      if (!$('legacy-restore-owner').checked || !isCurrentLegacyRecovery(recovery.session)) return;
      try {
        $('restore-dialog').close();
        prepareImport(entries, '以前の試用の記録', journal, recovery.session);
      } catch (error) { showNotice(error.message, true); }
    });
    root.append(button);
  };
  if (question && cloudPanel.hasSchoolQuestion(question) && question.kind === 'code') {
    const earlier = new DraftStore(recovery.storage);
    for (const item of earlier.candidates(question, { onError: keepUnreadable }))
      add(`${item.label}・${item.entry.updatedAt || '日時不明'}`, [item.entry]);
  }
  const earlier = new ConfirmationStore(recovery.storage);
  if (earlier.lastError) keepUnreadable();
  const keys = new Set(recovery.session.catalog.sets.flatMap(set => set.questions.map(questionKey)));
  const journals = [{ label: '確認記録', journal: earlier.snapshot() }];
  try {
    const old = earlier.legacySnapshot();
    if (old && JSON.stringify(old) !== JSON.stringify(journals[0].journal)) journals.push({ label: '旧形式の確認記録', journal: old });
  } catch { keepUnreadable(); }
  for (const backup of earlier.backups({ onError: keepUnreadable }))
    journals.push({ label: `確認記録の控え・${backup.at}`, journal: backup.journal });
  for (const item of journals) {
    const journal = legacyJournalForCatalog(item.journal, keys);
    const responses = Object.keys(journal.responses).length;
    if (journal.trials.length || responses)
      add(`${item.label}（試行${journal.trials.length}件・回答${responses}件）`, [], journal);
  }
  status.textContent = unreadable ? '読み取れない記録はこのブラウザに残しています。'
    : root.childElementCount ? '取り込む記録を選んでください。コードの候補は、今開いている問題のものです。'
    : '今開いている問題の下書きと、取り込める確認記録は見つかりませんでした。';
}
function setupLegacyRestore() {
  const recovery = cloudPanel?.legacyRecovery?.(), owner = $('legacy-restore-owner');
  const controls = $('legacy-restore-controls'), button = $('legacy-restore-list'), status = $('legacy-restore-status');
  $('legacy-restore').hidden = !recovery;
  $('legacy-restore-options').replaceChildren();
  controls.hidden = !recovery?.available;
  owner.checked = false;
  button.disabled = true;
  owner.onchange = () => {
    button.disabled = !owner.checked;
    if (!owner.checked) $('legacy-restore-options').replaceChildren();
  };
  if (!recovery?.available) {
    status.textContent = '以前の接続先と本人を照合できません。ご自身で保存した控えは「ファイルから開く」で取り込めます。';
    button.onclick = null;
    return;
  }
  status.textContent = `このブラウザの以前の試用接続は、現在の学校アカウント（${recovery.session.account}）と一致しています。`;
  button.onclick = () => {
    if (!owner.checked || !isCurrentLegacyRecovery(recovery.session)) {
      setupLegacyRestore();
      return;
    }
    try { showLegacyChoices(recovery); }
    catch { status.textContent = '以前の試用の記録を読み取れません。元の記録はこのブラウザに残しています。'; }
  };
}
function exportJournalBackup(journal, name) {
  try {
    const parts = draftFileParts(localFileEntries(), journal);
    $('restore-dialog').close();
    downloadDraftParts(parts, name);
  } catch (error) { showNotice(error.message, true); }
}
function restoreDialog() {
  closeMenus(true);
  try {
    if (!store) throw new Error('ブラウザ保存が利用できません。');
    const candidates = store.candidates(draftQuestion()); $('restore-options').replaceChildren();
    if (!candidates.length) { const p = document.createElement('p'); p.textContent = 'この問題の下書きはありません。'; $('restore-options').append(p); }
    for (const c of candidates) {
      const button = document.createElement('button'); button.textContent = `${c.label} / ${c.entry.updatedAt || '日時不明'}`; button.type = 'button'; addOperationIcon(button, 'open');
      button.addEventListener('click', () => { $('restore-dialog').close(); prepareImport([c.entry], c.label); });
      $('restore-options').append(button);
    }
    let copies = [], legacy;
    try { copies = currentJournalStore().backups(); } catch { const p = document.createElement('p'); p.className = 'danger'; p.textContent = '確認記録の控えを読み取れません。元の控えは保持しています。'; $('restore-options').append(p); }
    for (const copy of copies) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = `確認記録の控えを書き出す：${copy.reason} / ${copy.at}`; addOperationIcon(button, 'export');
      button.addEventListener('click', () => exportJournalBackup(copy.journal, 'python-confirmation-backup'));
      $('restore-options').append(button);
    }
    try { legacy = currentJournalStore().legacySnapshot(); } catch { const p = document.createElement('p'); p.className = 'danger'; p.textContent = '旧版の確認記録を読み取れません。元の記録は保持しています。'; $('restore-options').append(p); }
    if (legacy) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = '旧版の確認記録をファイルに書き出す'; addOperationIcon(button, 'export');
      button.addEventListener('click', () => exportJournalBackup(legacy, 'python-confirmation-legacy'));
      $('restore-options').append(button);
    }
    setupLegacyRestore();
    openDialog($('restore-dialog'));
  } catch (e) { showNotice(e.message, true); }
}
function prepareImport(rawEntries, source, confirmationJournal = null, legacySession = null) {
  const schoolImportTip = productionTestSchool && !trialStoragePrefix && confirmationJournal
    ? '学校用に取り込む場合は、学校アカウントへの接続後に同じファイルを開いてください。' : '';
  if (confirmationJournal) confirmationJournal = confirmationStore.scopedJournal(confirmationJournal);
  if (confirmationJournal && !confirmationJournal.trials.length && !Object.keys(confirmationJournal.responses).length) confirmationJournal = null;
  if (productionTest && confirmationJournal) {
    // 例文の確認番号も、この単元で表示できる元の例文と一致する場合に取り込む。
    const known = new Map(catalog.sets.flatMap(set => set.questions.map(q => [questionKey(q), q])));
    for (const prior of sourceLesson?.priorReadings ?? []) known.set(questionKey(prior), prior);
    const trials = confirmationJournal.trials.filter(trial => known.has(questionKey(trial.source)));
    const trialIds = new Set(trials.map(trial => trial.id));
    const exampleIds = new Set([...known.values()].filter(isExampleStep).map(q => q.questionId));
    // 結果は教材と作業版ごとに切り分ける。ファイルに含まれない作業版の記録は作らない。
    const results = new Map();
    function allowResults(q, workId) {
      const practice = sourceLesson?.step(q)?.practice;
      practice?.instructions.forEach((_, i) => {
        results.set(practiceResultKey(q, workId, i), answer => practice.comparison(i, answer));
      });
    }
    for (const q of known.values()) if (isExampleStep(q)) allowResults(q, 'first');
    for (const entry of rawEntries) {
      const work = readWorkVersion(practiceParent(entry)?.version ?? entry.version);
      if (!work) continue;
      const q = known.get(questionKey({ version: work.materialVersion, questionId: entry.questionId }));
      if (q && isExampleStep(q) && findDraftQuestion(entry)) allowResults(q, work.id);
    }
    const responses = Object.entries(confirmationJournal.responses).flatMap(([key, value]) => {
      const result = results.get(key);
      if (result) return !value.selections && result(value.answer) ? [[key, value]] : [];
      const practice = /^(.*)-practice-([1-9]\d*)$/.exec(key);
      const example = practice && known.get(practice[1]);
      const allowedPractice = example && isExampleStep(example) && Number(practice[2]) <= exampleChecks(example).length;
      const [version, questionId] = key.split('/');
      const first = key.endsWith('-practice-first') && known.get(key.slice(0, -'-practice-first'.length));
      const work = /^work-[0-9a-f]{32}$/.test(version) && questionId.endsWith('-practice-1')
        && exampleIds.has(questionId.slice(0, -'-practice-1'.length));
      const allowedWork = value.answer === 'passed' && !value.selections && (first && isExampleStep(first) || work);
      const allowedQuiz = version === 'python-test-quiz-v1' && productionTest.quizzes.includes(questionId);
      if (!(known.has(key) || allowedPractice || allowedWork || allowedQuiz)) return [];
      if (!value.selections) return [[key, value]];
      const selections = Object.fromEntries(Object.entries(value.selections).filter(([, id]) => trialIds.has(id)));
      return [[key, { ...value, selections }]];
    });
    confirmationJournal = trials.length || responses.length
      ? { ...confirmationJournal, trials, responses: Object.fromEntries(responses) }
      : null;
  }
  const responses = Object.entries(confirmationJournal?.responses || {});
  const lessonRecords = confirmationJournal?.trials.some(({ source }) => lessonStep(source)) ||
    responses.some(([key]) => {
      const [version, questionId] = key.split('/');
      return lessonStep({ version, questionId: questionId.replace(/-practice-\d+$/, '') });
    });
  if (!productionTest && lessonRecords && (!demoConfirmationStore ||
      !confirmationJournal.trials.every(({ source }) => isPy21DemoQuestion(source)) ||
      !responses.every(([key, value]) => isPy21ReadRecord(key, value)))) {
    throw new Error('条件分岐のステップの記録は、通常の動作確認サンプルから取り込んでください。');
  }
  const matching = rawEntries.filter(e => {
    const ref = findDraftQuestion(e);
    return ref && ref.kind !== 'explanation';
  });
  if (!matching.length && !confirmationJournal)
    throw new Error('現在表示できる問題・版と一致するコードがありません。元のファイルは保持してください。' + schoolImportTip);
  pendingLegacySession = legacySession;
  pendingImport = matching; pendingConfirmationJournal = confirmationJournal;
  pendingJournalStore = lessonRecords && !trialStoragePrefix ? demoConfirmationStore : confirmationStore;
  const recordNote = lessonRecords ? '解説の進捗と練習の試行記録も取り込みます。'
    : confirmationJournal ? '試行履歴も既存の記録を保護して取り込みます。' : '';
  const unmatched = rawEntries.length - matching.length;
  const importedItems = [matching.length ? `コード${matching.length}件` : '',
    lessonRecords ? '解説の進捗と練習の記録' : confirmationJournal ? '確認問題の記録' : ''].filter(Boolean).join('と');
  const importNote = schoolImportTip
    ? `公開練習を選ぶと、${importedItems}をこのブラウザに保存します。元のファイルはそのまま残ります。`
    : matching.length ? `${source}から${matching.length}件のコードを取り込みます。` : `${source}の記録を取り込みます。`;
  $('import-description').textContent = importNote + (unmatched ? `問題や版を確認できないコードが${unmatched}件あります。` : '') + (schoolImportTip ? '' : recordNote);
  $('import-scope').hidden = !schoolImportTip;
  $('import-scope').textContent = schoolImportTip;
  $('import-preview').textContent = matching[0]?.code || `試行${confirmationJournal?.trials.length || 0}回・${lessonRecords ? '解説と例文練習の記録' : '確認問題の回答'}${responses.length}件`;
  const dialog = $('import-dialog');
  const choosing = !!schoolImportTip;
  dialog.toggleAttribute('data-school-choice', choosing);
  dialog.returnValue = '';
  $('confirm-import').classList.toggle('primary', !choosing);
  $('confirm-import-label').textContent = choosing ? '公開練習として取り込む' : '控えを残して取り込む';
  $('import-connect').hidden = !choosing;
  $('import-cancel').autofocus = choosing;
  openDialog(dialog, () => dialog.returnValue === 'school-connect');
}
async function applyImport() {
  pendingRequested=false;
  if (runner.active) runner.stop('保存内容を取り込むため停止しました。');
  try {
    if (!store) throw new Error('取込み前の控えを保存できません。現在のコードをファイルへ保存してください。');
    if (pendingLegacySession && !isCurrentLegacyRecovery(pendingLegacySession))
      throw new Error('以前の接続と学校アカウントをもう一度確認してから取り込んでください。');
    const destination = store, importing = pendingImport, journal = pendingJournalStore;
    // 全件の元内容を先に退避。退避失敗なら新コードを適用しない。
    for (const incoming of importing) {
      const ref = findDraftQuestion(incoming);
      if (!ref) throw new Error('取り込み先の問題または作業版を確認できません。');
      if (!readWorkVersion(ref.version) || localDraftExists(ref)) store.prepareImport({ ...draftEntry(ref) }, '保存内容の取込み前');
      else store.read(ref);
    }
    if (pendingConfirmationJournal) await journal.restore(pendingConfirmationJournal, { merge: true });
    if (trialSuspended || store !== destination) return;
    for (const incoming of importing) {
      const e = {...incoming, updatedAt: new Date().toISOString(), practiced: false};
      entries.set(questionKey(e), e);
      docs.delete(questionKey(e));
      const check = practiceParent(e);
      if (check) practicePositions.delete(questionKey({ ...e, version: check.version }));
      if (check || readWorkVersion(e.version)) outputs.delete(questionKey(e));
      saveAuto(e);
    }
    const failed = importing.some(entry => unpersistedDrafts.has(questionKey(entry))) || !!journal?.hasUnpersistedChanges();
    $('import-dialog').close(); selectQuestion(question);
    showNotice(failed ? '取り込んだ作業のブラウザ保存を確認できません。ファイルに保存してください。' : '控えを残して取り込みました。', failed ? 'warning' : 'success');
  } catch (e) { showNotice(e.message, true); }
}
function openDialog(dialog, redirectsFocus = () => false) {
  const opener = document.activeElement;
  dialog.addEventListener('close', () => {
    if (redirectsFocus()) return;
    const active = document.activeElement;
    // closeイベントが届く前に別の操作へ移った場合は、そのフォーカスを保持する。
    if (active !== opener && !active?.matches('body, html') && !dialog.contains(active) && active?.getClientRects().length) return;
    if(opener?.isConnected && opener.getClientRects().length) opener.focus();
    else if(cm) cm.focus();
    else $('code').focus();
  }, {once:true});
  dialog.showModal();
}
function bindJournal() {
  removeJournalListener?.();
  const initial = confirmationStore.snapshot();
  let lastSnapshot = JSON.stringify(initial);
  if (py21Mode || (productionTestSchool && trialStoragePrefix)) readLessonProgress(initial);
  removeJournalListener = confirmationStore.subscribe(() => {
    const snapshot = confirmationStore.snapshot(), serialized = JSON.stringify(snapshot);
    if (serialized !== lastSnapshot) {
      if (py21Mode || (productionTestSchool && trialStoragePrefix)) readLessonProgress(snapshot);
      lastSnapshot = serialized; editGeneration++; cloudPanel?.confirmationsEdited?.(); confirmationPanel.render(question);
    }
    updateProgress(); updateNavigationRatings(); cloudPanel?.render();
  });
}
function suspendTrialWorkspace() {
  if (trialSuspended) return;
  restoreTrialCodeFocus = productionTestSchool && $('code-cell').contains(document.activeElement);
  trialSuspended = true;
  document.body.dataset.trialLocked = '';
  if (productionTestSchool) {
    $('course-reconnect-issue').hidden = true;
    $('course-reconnect-panel').hidden = false;
  }
  courseRetry?.close();
  courseSenpai?.update();
  $('error-history-status').textContent = '';
  renderErrorSearchRecord();
  py21Quiz?.reset();
  productionCourse?.activities.suspend();
  loopPractice?.stop();
  productionPanel?.reset();
  if (runner.active) runner.stop('試用アカウントの接続を確認するため停止しました。');
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  closeSetPicker();
  advicePanel?.useTrialWorkspace(null);
}
function useTrialStorage(scoped) {
  suspendTrialWorkspace();
  store = new DraftStore(scoped);
  confirmationStore = new ConfirmationStore(scoped, { includesVersion });
  trialStoragePrefix = scoped.prefix;
  productionCourse?.activities.useWorkspace(trialStoragePrefix);
  loopPractice?.dispose();
  loopPractice = null;
  catalog = null; selectedSet = null; question = null;
  $('lesson-practice-heading').prepend($('course-example-check'));
  entries.clear(); docs.clear(); outputs.clear(); selectedDraftVersions.clear(); practicePositions.clear(); questionGroupTitles.clear();
  practiceComparisonRows = '';
  practiceSummaryKey = '';
  runSnapshot = null;
  // 切替直後が解説でも、非表示の描画に元の利用者のコードを残さない。
  cm?.toTextArea();
  $('code').value = '';
  $('code').readOnly = true;
  cm = mountCodeMirror();
  $('stdin').value = '';
  $('input-line').value = '';
  pendingImport = null; pendingConfirmationJournal = null; pendingJournalStore = null; pendingLegacySession = null;
  unpersistedDrafts.clear(); updatedInAnotherTab.clear();
  for (const id of ['import-preview', 'restore-options', 'legacy-restore-options', 'legacy-restore-status', 'cloud-preview', 'cloud-options',
    'conflict-code-rows', 'conflict-diff-status', 'conflict-cloud-time', 'conflict-local-time', 'confirmation-cloud-local-preview', 'confirmation-cloud-remote-preview', 'submit-preview',
    'py21-progress-rows', 'py21-teacher-rows', 'py21-teacher-detail-rows', 'py21-teacher-detail-title', 'py21-checks', 'py21-receipt', 'py21-demo-cases',
    'py21-practice-steps', 'py21-practice-results',
    'question-list', 'prompt', 'py21-practice-instruction', 'setup-code', 'output', 'error', 'stderr', 'figures']) $(id).replaceChildren();
  confirmationPanel.store = confirmationStore;
  confirmationPanel.selected.clear(); confirmationPanel.answerDrafts.clear();
  document.body.removeAttribute('data-py21-ready');
  $('py21-teacher-open').hidden = true;
  bindJournal();
  return confirmationStore;
}
function readLessonProgress(snapshot) {
  demoRead = snapshot.responses;
  demoProgress = py21Mode ? py21Course.summarizeTrialExamples(snapshot.trials) : summarizePy21Demo(snapshot.trials);
}
function initDemoConfirmationStore() {
  // 公開モードの記録を学校アカウントへ自動で引き継がない。
  const setId = productionTest ? 'demo-' + productionTest.id : PY21_DEMO_SET;
  demoConfirmationStore = new ConfirmationStore(undefined, { keyPrefix: productionTestPrefix + setId + '.' });
  const initial = demoConfirmationStore.snapshot();
  let serialized = JSON.stringify(initial);
  readLessonProgress(initial);
  demoConfirmationStore.subscribe(() => {
    const snapshot = demoConfirmationStore.snapshot();
    const current = JSON.stringify(snapshot);
    if (current !== serialized) {
      serialized = current;
      if (!trialStoragePrefix) readLessonProgress(snapshot);
      editGeneration++;
    }
    updateProgress();
    updateNavigationRatings();
  });
}
function courseQuestionProgress(q, tab) {
  if (tab === 'lesson') {
    if (activityLabel(q)) {
      const step = sourceLesson.step(q);
      return step.activityText;
    }
    if (!isExampleStep(q)) return stateLabel(q);
    const checks = exampleChecks(q);
    return '動作確認 ★' + checks.filter(check => check.passed).length + '/' + checks.length;
  }
  const rating = ratingFor(q);
  return [courseExerciseSubmission(q), courseExerciseEvaluation(q, rating)].filter(Boolean).join('　');
}
function courseExerciseSubmission(q) {
  if (!cloudPanel?.hasSchoolQuestion?.(q)) return '';
  const [status] = cloudPanel.courseSubmissionStatus(q);
  return status === '対象外' ? '' : status;
}
function courseExerciseEvaluation(q, rating) {
  if (q.kind === 'observation') return '評価対象外';
  if (rating?.total > 0) return 'コード条件 ' + '★'.repeat(rating.earned ?? 0) + '☆'.repeat(rating.total - (rating.earned ?? 0));
  if (!cloudPanel?.connected && !rating?.total) return '評価未確認';
  const graded = rating?.total > 0 || cloudPanel?.client?.policy?.(q)?.checks.some(check => check.points > 0);
  return graded ? '' : '評価対象外';
}
function leaveCourseQuestion() {
  cloudPanel?.exercise?.cancelPreview();
  loopPractice?.stop();
  if (runner.active) runner.stop('学習内容を切り替えたため停止しました。');
  if (question) {
    const ref = draftQuestion(question);
    cloudPanel.flushDrafts(ref, draftLeaving(ref)).catch(error => showNotice(error.message, true));
  }
}
async function init() {
  $('code').readOnly=true;$('run').disabled=true;
  if (productionTestMode && !productionTest) {
    showNotice('検証する単元が登録されていません。単元別の検証ページを開いてください。', true, true);
    return;
  }
  try { store = new DraftStore(undefined, { keyPrefix: productionTestPrefix }); }
  catch { showNotice('ブラウザ保存を利用できません。ファイルに保存してください。', 'error', false, { group: 'browser-storage' }); }
  confirmationStore = new ConfirmationStore(undefined, { includesVersion, keyPrefix: productionTestPrefix });
  confirmationPanel = new ConfirmationPanel({
    question: () => question,
    findSource: ref => catalog?.sets.flatMap(set => set.questions).find(q => q.kind === 'code' && questionKey(q) === questionKey(ref)),
    entry: currentEntry, running: () => !!runner.active,
    trials: productionTest ? refs => refs.flatMap(ref => {
      const source = findDraftQuestion(ref);
      return source ? workTrials(source) : [];
    }) : undefined,
    openSource: source => selectQuestion(source), sourceChanged: q => selectQuestion(q, false),
    warning: message => showNotice(message, true),
    changed: () => { editGeneration++; updateProgress(); confirmationPanel.render(question); }
  }, confirmationStore, $('confirmation-panel'));
  if (confirmationStore.lastError) showNotice(confirmationStore.lastError.message,
    confirmationStore.lastError.code === 'storage_invalid' && productionTestSchool ? 'warning' : 'error',
    false, { group: 'browser-storage' });
  cm = mountCodeMirror();
  if (!cm) preventCodePaste($('code'), null, isPracticeCodeInput);
  // Webフォントが届いたら、CodeMirrorが保持する文字幅と行の高さを測り直す。
  document.fonts?.load('1em "Roboto Mono"').then(fonts => {
    if (!fonts.length) return;
    for (const wrapper of document.querySelectorAll('.CodeMirror')) wrapper.CodeMirror?.refresh();
  }, () => {});
  $('code').addEventListener('input', dirty); $('stdin').addEventListener('input', dirty);
  $('code').addEventListener('keydown', event => {
    if (cm || event.currentTarget.readOnly || !literalQuoteKey(event)) return;
    // テキスト欄のネイティブのやり直し履歴に載せる。
    if (document.execCommand('insertText', false, event.key)) event.preventDefault();
  });
  let productionOptions;
  if (productionTestSchool) {
    const [{ ProductionTestPanel }, { ProductionTestBridge, productionTestLoginLinks }] = await Promise.all([
      import('./production-test-ui.mjs?v=course-checks-1231'),
      import('./production-test-connection.mjs?v=intro-1226')
    ]);
    const bridge = new ProductionTestBridge(productionTestConfig, productionTest);
    bridge.legacyExercises = !!productionTestExerciseRevision(productionTest.id) && params.get('legacy') === '1';
    productionOptions = { stageUnit:productionTest, bridge, config:productionTestConfig,
      loginLinks:productionTestLoginLinks(productionTestConfig, location.origin) };
    productionPanel = new ProductionTestPanel({
      store: () => confirmationStore, errorHistory, openDialog,
      retryQuiz: (title, start) => courseRetry.open(title, start),
      open: () => { closeMenus(); if (runner.active) runner.stop('確認テストへ移動しました。'); },
      leave: () => cm?.refresh(),
      isQuizOpen: () => productionCourse?.view === 'quiz' && !trialSuspended,
      closeQuizList: () => productionCourse?.closeNarrowList(),
      renderTabScores: () => productionCourse?.renderTabScores(),
      cloudJournal: () => cloudPanel?.connected ? cloudPanel.drafts?.confirmation : null,
      saveCloud: () => cloudPanel.flushDrafts(),
      failed: error => cloudPanel.fail(error)
    });
  }
  if (py21Mode) {
    document.body.dataset.py21 = '';
    const [rules, course, { Py21UI }] = await Promise.all([
      import('./py21-assessment.mjs?v=20261215-py21-live1'),
      import('./py21-course.mjs?v=20261218-lesson-code1'),
      import('./py21-ui.mjs?v=20261218-practice-flow1')
    ]);
    py21 = rules;
    py21Course = course;
    const { Py21QuizPanel } = await import('./py21-quiz.mjs?v=course-checks-1231');
    py21Quiz = new Py21QuizPanel({
      store: () => confirmationStore, openDialog,
      open: () => {
        pendingRequested = false;
        closeMenus();
        if (runner.active) runner.stop('確認テストへ移動しました。');
        reopenQuiz = true;
        const url = new URL(location.href);
        url.searchParams.set('view', 'quiz');
        history.replaceState(null, '', url);
        for (const button of $('py21-course-nav').querySelectorAll('[data-py21-section]')) button.setAttribute('aria-current', 'false');
      },
      changed: () => { if ($('py21-progress-dialog').open) py21UI.renderProgress(); },
      saveCloud: () => cloudPanel.flushDrafts(question, question && currentEntry())
    });
    $('py21-course-title').hidden = false;
    $('py21-course-nav').hidden = false;
    py21UI = new Py21UI({
      session: () => cloudPanel?.client?.session, question: () => question, set: () => selectedSet, entry: currentEntry,
      journal: () => confirmationStore.snapshot(), rating: q => cloudPanel?.rating(q),
      rule: q => q && cloudPanel?.client?.policy(q)?.rule,
      pendingReceipt: q => cloudPanel?.pendingReceipt(q), openDialog, openQuestion: moveToStep,
      checkStar, explanationRead, isExampleStep,
      exampleChecks: q => py21DemoChecks(lessonReference(q), demoProgress),
      teacherSummary: () => cloudPanel.pilotSummary(), quiz: py21Quiz
    });
    for (const button of $('py21-course-nav').querySelectorAll('[data-py21-section]')) {
      button.addEventListener('click', () => {
        pendingRequested = false;
        moveToStep(selectedSet?.questions.find(q => q.setId === button.dataset.py21Section));
      });
    }
  }
  const ConnectionPanel = schoolTrialMode || productionTestSchool ? (await import('./trial-ui.mjs?v=course-checks-1231')).TrialPanel : teacherPreviewMode ? TeacherPreviewPanel : CloudPanel;
  cloudPanel=new ConnectionPanel({catalog:()=>catalog,confirmationStore,unrecordedConfirmation:q=>confirmationPanel.unrecorded(q),renderRatings:updateNavigationRatings,
    renderCourseWork: () => {
      renderCourseQuestionWork();
      productionPanel?.renderQuizWork();
      productionCourse?.renderLegacyColab();
    },
    question:()=>productionCourse && !productionCourse.canEdit ? null : question,
    entry:q=>({...draftEntry(q)}), run:visibleRun, running:()=>!!runner.active,
    draftQuestion, materialQuestion, workTrials: productionTest ? workTrials : undefined,
    draftLabel: productionTest ? ref => canVersionDraft(ref) ? workVersionLabel(ref) : ref.version : undefined,
    notice: (message, level, reveal = true, options) => showNotice(message, level, reveal, options),
    clearConnectionNotices,
    closeMenus: () => closeMenus(true), addCatalog: addCloudCatalog, importDraft: importCloudDraft, pendingRecords,
    archive:(e,reason)=>{if(!store)throw new Error('ローカルの控えを保存できません。コードをファイルに保存してください。');store.archive(e,reason);},
    archiveEntries:reason=>{if(!store)throw new Error('切り替え前の控えを保存できません。ファイルに保存してください。');for(const e of entries.values())store.archive(e,reason);},
    findQuestion:findDraftQuestion,
    draftEntries:()=>availableDraftQuestions().filter(q=>q.kind!=='confirmation'&&q.kind!=='explanation')
      .map(q=>({q,entry:{...draftEntry(q)}})),
    pilot: py21Mode ? 'py21' : null, useTrialStorage, suspendTrialWorkspace,
    courseLesson: q => !!productionTest && !!lessonStep(q),
    flushErrorHistory: productionPanel ? async () => { await pendingRecords(); return productionPanel.flushErrors(); } : undefined,
    canConnect: () => !productionTestSchool || !!productionPublicCatalog,
    workspaceHasUnsaved: () => !!(sourceLesson?.hasUnsaved?.() || unpersistedDrafts.size || trialRecordFailures.size || confirmationStore.hasUnpersistedChanges() || confirmationPanel.unrecorded() || py21Quiz?.hasUnsaved() || productionPanel?.quiz.hasUnsaved()),
    onTrialReady: (session, { offline = false } = {}) => {
      trialSuspended = false;
      const recovery = $('course-reconnect-panel'), recovering = recovery.contains(document.activeElement);
      recovery.hidden = true;
      delete document.body.dataset.trialLocked;
      if (py21Mode) {
        document.body.dataset.py21Ready = '';
        $('py21-teacher-open').hidden = offline || !session.canSummarize;
        py21UI.render();
        py21Quiz.connect(offline ? null : cloudPanel.client, session.py21Quiz === true);
        if (reopenQuiz) py21Quiz.show();
      }
      if (productionPanel) productionPanel.connect(session, offline ? null : cloudPanel.client, offline, errorHistoryWorkspace());
      productionCourse?.resume();
      if (recovering) $('course-tabs').querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
      if (question) renderExerciseChecks();
      cm?.refresh();
      const active = document.activeElement;
      if (restoreTrialCodeFocus && (!active?.isConnected || active.matches('body, html')) && $('code-cell').getClientRects().length) {
        (cm?.getInputField() ?? $('code')).focus({ preventScroll: true });
      }
      restoreTrialCodeFocus = false;
      advicePanel.useTrialWorkspace(trialStoragePrefix);
      renderErrorSearchRecord();
      courseSenpai?.update();
    }}, productionOptions ?? (productionTestMode ? { localOnly: true } : undefined));
  bindJournal();
  addEventListener('storage', event => {
    if (event.key === trialStoragePrefix + LEGACY_CONFIRMATION_STORAGE_KEY) showNotice('旧版の画面で確認記録が更新されました。その画面の記録をファイルへ保存してから再読み込みしてください。旧版の記録は「ブラウザ保存から復元」からも書き出せます。', true);
    if ([confirmationStore.storageKey, confirmationStore.legacyKey].some(key => event.key === (trialStoragePrefix || '') + key)) confirmationStore.refresh();
    if (event.key === demoConfirmationStore?.storageKey) demoConfirmationStore.refresh();
  });
  advicePanel = new AdvicePanel({ snapshot: adviceSnapshot, closeMenus: () => closeMenus(true),
    returnFocus: () => cm ? cm.focus() : $('code').focus() },
    productionTestMode ? { config: { enabled: false, bridgeURL: '' } } : undefined);
  setupDisplaySettings(() => cm?.refresh());
  let tooltip;
  try {
    tooltip = JohoUI.tooltip({
      keyboard: !!productionTest,
      skip: node => node.matches(':is(#course-step-tools-toggle, .course-save-toggle)[aria-expanded="true"]')
    });
  } catch {}
  let help;
  $('help-button').addEventListener('click', () => closeMenus());
  if (!productionTest) $('course-help-topic').remove();
  const helpOptions = {
    root: $('operation-help'), opener: $('help-button'),
    title: productionTest ? 'Python講座の使い方' : 'Pythonエディタの使い方',
    storageKey: 'joho.pythoneditor.help.v1',
    returnToEditor: () => {
      if (productionCourse && !productionCourse.canEdit) $('course-tabs').querySelector('[aria-selected="true"]')?.focus();
      else if (practiceSummaryKey) $('py21-practice-comparison').focus();
      else if (cm) cm.focus();
      else $('code').focus();
    },
    bounds: () => ({ top: $(productionTest ? 'editor-header' : 'topbar').getBoundingClientRect().bottom || 50, bottom: innerHeight - 10 })
  };
  try {
    if (productionTest && globalThis.JohoToolHelpResizable) {
      const { createCourseSenpai } = await import('./course-senpai.mjs?v=course-checks-1231');
      courseSenpai = createCourseSenpai({
        ...helpOptions, closeMenus, hideTooltip: tooltip?.hide, guide: courseSenpaiGuide, exerciseMode, currentRun: () => diagnosticRun()?.runId,
        canReadErrors: () => productionCourse?.tab === 'lesson' && !exerciseMode(),
        refreshEditor: () => cm?.refresh(), unitTitle: productionTest.title,
        getConversationOwner: () => {
          if (!productionTestSchool) return '';
          // 本人を確認できるまで、未接続の会話と混ぜず元の会話を保留する。
          if (trialSuspended || cloudPanel?.connecting ||
              cloudPanel?.client && (!cloudPanel.connected || !cloudPanel.drafts?.connected)) return null;
          const session = cloudPanel?.client?.session;
          return session ? session.scopeId + '.' + session.actorKey : '';
        },
        privateAdviceConnection: () => {
          if (!productionTestSchool || exerciseMode()) return { state: 'unavailable' };
          if (cloudPanel?.connecting) return { state: 'checking' };
          if (trialSuspended || !cloudPanel?.connected || !cloudPanel.drafts?.connected) {
            return {
              state: trialSuspended || cloudPanel?.activeSession ? 'reconnect' : 'connect',
              canConnect: !$('cloud-connect').disabled
            };
          }
          const client = cloudPanel.client;
          return client?.session.stage?.privateAdvice === true ? { client } : { state: 'restricted' };
        },
        connectSchoolAccount: () => {
          closeMenus(true);
          return cloudPanel.connect(undefined, { reveal: false });
        },
        privateAdviceFailure: (client, error) => cloudPanel?.privateAdviceFailure(client, error),
        privateAdviceProblemTitle: ref => findDraftQuestion(ref)?.title || '設問 ' + ref.questionId,
        openAdviceAuthorization: event => {
          event.stopPropagation();
          closeMenus();
          $('status-menu').open = true;
          $('production-test-store-login').focus({ preventScroll: true });
        }
      });
      help = courseSenpai;
      $('find-errors').setAttribute('aria-controls', diagnosticRun()?.outcome === 'success' ? help.root.id : 'code-cell');
      $('error-line-hint').setAttribute('aria-controls', help.root.id);
      const changes = new MutationObserver(() => courseSenpai.update());
      changes.observe(document.body, { attributes: true, attributeFilter: ['data-course-view', 'data-course-tab', 'data-trial-locked'] });
      changes.observe($('course-practice-content'), { subtree: true, attributes: true, attributeFilter: ['data-state', 'hidden'] });
      for (const id of ['cloud-connect', 'course-connect', 'py21-quiz-start', 'py21-quiz-form', 'py21-quiz-lookup', 'interactive-input', 'formal-submit']) {
        changes.observe($(id), { attributes: true, attributeFilter: ['hidden', 'disabled'] });
      }
    }
  } catch (error) {
    console.warn('パイソン先輩の案内を読み込めませんでした。', error);
  }
  if (!help) {
    try { help = JohoToolHelp.create(helpOptions); }
    catch { $('help-button').disabled = true; }
  }
  setupSchoolLoginGuide();
  const interactive = typeof WebAssembly.Suspending === 'function' || (crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined');
  $('input-mode').textContent = interactive ? '空欄のまま実行すると、出力欄からその都度入力できます。まとめて渡す場合は1回分ずつ改行してください。' : 'このブラウザでは、値を1回分ずつ改行して指定してください。出力欄での逐次入力にはGoogle Chromeを使用できます。';
  $('run').addEventListener('click', () => runner.active ? runner.stop() : run());
  $('find-errors').addEventListener('click', findErrors);
  $('course-exercise-results-open').addEventListener('click', event => {
    event.stopPropagation();
    closeMenus();
    $('status-menu').open = true;
    $('formal-score').focus();
  });
  $('status-menu').addEventListener('toggle', event => {
    if (event.currentTarget.open) renderErrorSearchRecord();
  });
  $('code-cell').addEventListener('click', event => {
    if (!courseSenpai || event.button !== 0 || event.detail > 1 || event.metaKey || event.ctrlKey ||
        event.altKey || event.shiftKey || cm?.somethingSelected() || event.target.closest('.error-hint-marker')) return;
    const line = event.target.closest('.error-hint-line');
    line?.querySelector('.error-hint-marker:not([data-hint-opened])')?.click();
  });
  $('error-line-hint').addEventListener('click', event => {
    const result = diagnosticRun();
    if (result?.error) openMarkedError(currentErrorLocations(result)[0], event.currentTarget);
  });
  $('error-hint-advice').addEventListener('click', () => {
    const hint = diagnosticHint, snapshot = adviceSnapshot(), dialog = $('error-hint-dialog');
    if (hint?.canConsult && snapshot?.runId === hint.runId) dialog.addEventListener('close', () => {
      if (adviceSnapshot()?.runId === snapshot.runId) advicePanel.open(snapshot, hint.opener);
    }, {once: true});
    dialog.close();
  });
  $('input-settings').addEventListener('click', () => { closeMenus(); openDialog($('stdin-dialog')); });
  $('clear-stdin').addEventListener('click', () => { $('stdin').value = ''; dirty(); $('stdin').focus(); });
  if (productionTest) setupCourseSaveMenu(tooltip);
  for (const menu of document.querySelectorAll('.topbar .menu')) menu.querySelector(':scope > summary').addEventListener('click', () => {
    if (!menu.open) closeMenus();
  });
  $('save-browser').addEventListener('click', saveBrowser); $('save-file').addEventListener('click', saveFile);
  if (productionTest) {
    const tools = $('course-output-tools');
    const shortcut = $('output-cell').querySelector('.key-hint');
    shortcut.classList.remove('sr-only');
    shortcut.setAttribute('aria-hidden', 'true');
    document.body.dataset.courseRunTools = '';
    $('run').after($('find-errors'));
    tools.append(shortcut, $('error-line-hint'));
    tools.hidden = false;
    $('workspace').addEventListener('click', event => {
      const icon = event.target.closest('.course-state-icon');
      if (!icon) return;
      // ツールチップが閉じた後、同じアイコンをタップしても説明を開く。
      if (icon === document.activeElement && !icon.hasAttribute('aria-describedby')) icon.blur();
      icon.focus({ preventScroll: true });
    });
    $('course-code-link').addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      focusCodeEditor();
    });
  }
  $('draft-parts-dialog').addEventListener('close', () => $('draft-parts').replaceChildren());
  $('finish-dialog').addEventListener('close', () => $('finish-draft-parts').replaceChildren());
  $('finish-work').addEventListener('click', finishDialog);
  $('finish-save').addEventListener('click', finishWork);
  $('restore-browser').addEventListener('click', restoreDialog);
  $('open-file').addEventListener('click', () => {closeMenus(true); $('file-input').click();});
  $('file-input').addEventListener('change', async () => {
    const scope = trialStoragePrefix;
    const file = $('file-input').files[0]; $('file-input').value = '';
    if (!file || !question) return;
    try {
      if (file.size > DRAFT_FILE_LIMITS.bytes) throw new Error('保存ファイルが大きすぎます。');
      const pythonFile = file.name.endsWith('.py');
      if (pythonFile && question.kind === 'explanation') throw new Error('例文練習のステップを開いてから .py ファイルを取り込んでください。');
      const target = pythonFile ? { ...currentEntry() } : null;
      const text = await file.text();
      if (trialSuspended || scope !== trialStoragePrefix) return;
      const imported = pythonFile ? validateDraft({app:APP,version:FORMAT,entries:[{...target,code:text,practiced:false}]}) : validateDraft(JSON.parse(text));
      prepareImport(imported.entries, file.name, imported.confirmationJournal);
    } catch (e) { showNotice(e.message, true); }
  });
  for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => button.closest('dialog').close());
  const keyboardZoom = $('senpai-keyboard-zoom');
  keyboardZoom.addEventListener('click', event => {
    if (keyboardZoom.open && !event.target.closest('.senpai-keyboard-zoom-viewport')) keyboardZoom.close();
  });
  $('confirm-import').addEventListener('click', applyImport);
  $('import-connect').addEventListener('click', async () => {
    if ($('import-connect').hidden || $('cloud-connect').disabled) return;
    $('import-dialog').close('school-connect');
    pendingImport = null; pendingConfirmationJournal = null; pendingJournalStore = null; pendingLegacySession = null;
    $('import-preview').textContent = '';
    closeMenus(true);
    $('cloud-connect').focus();
    await cloudPanel.connect();
    if (cloudPanel.connected && trialStoragePrefix && !trialSuspended &&
        (!productionTestSchool || !$('status-menu').classList.contains('has-alert'))) {
      showNotice('学校アカウントに接続しました。「ファイルから開く…」で同じファイルを選んでください。', 'success', !productionTestSchool);
    }
  });
  $('interactive-input').addEventListener('submit', e => { e.preventDefault(); try { if (runner.input($('input-line').value)) $('interactive-input').hidden = true; } catch (error) { showNotice(error.message, true); } });
  $('input-eof').addEventListener('click', () => { runner.input('',true); $('interactive-input').hidden = true; });
  $('set-trigger').addEventListener('click',()=>{if($('set-menu').hidden)openSetPicker();else closeSetPicker();});
  $('set-trigger').addEventListener('keydown',e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();openSetPicker();}});
  $('set-menu').addEventListener('keydown',e=>{
    const options=[...$('set-menu').querySelectorAll('button')],index=options.indexOf(document.activeElement);
    if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?options.length-1:(index+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next]?.focus();
    }else if(e.key==='Escape'){e.preventDefault();closeSetPicker(true);}else if(e.key==='Tab')closeSetPicker(true);
  });
  addEventListener('resize',placeSetPicker);addEventListener('scroll',placeSetPicker,true);
  $('previous').addEventListener('click', () => moveToStep(adjacentQuestion(-1)));
  $('next').addEventListener('click', () => moveToStep(adjacentQuestion(1)));
  $('py21-demo-next').addEventListener('click', () => moveToStep(adjacentQuestion(1)));
  const practiceTabs = $('py21-practice-steps');
  practiceTabs.addEventListener('click', event => {
    const button = event.target.closest('button[role="tab"]');
    if (button?.id === 'py21-practice-summary-tab') showPracticeSummary();
    else if (button) selectPracticeCheck(Number(button.dataset.check), false);
  });
  bindCheckKeys(practiceTabs);
  $('py21-practice-next').addEventListener('click', () => {
    const steps = guidedPracticeSteps(question);
    if (!steps.length) return;
    const next = practicePosition(question).index + 1;
    if (next === steps.length) showPracticeSummary(true);
    else selectPracticeCheck(next);
  });
  $('py21-mark-read').addEventListener('click', markExplanationRead);
  $('py21-lesson-material').addEventListener('py47-progress', updateProgress);
  $('py21-lesson-material').addEventListener('py47-navigate', event => {
    if (question?.questionId === 'demo-py47-overview') {
      moveToStep(selectedSet.questions.find(q => q.questionId === event.detail));
    }
  });
  $('py21-lesson-material').addEventListener('py47-replay', () => {
    if (activityLabel(question)) moveToStep(selectedSet.questions.find(q => q.questionId === 'demo-py47-experiment'));
  });
  $('py21-skip-step').addEventListener('click', () => moveToStep(adjacentQuestion(1)));
  $('py21-lesson-retry').addEventListener('click', requestLessonMaterial);
  $('list-toggle').addEventListener('click', () => { closeSetPicker();const hidden = !$('question-nav').hidden; $('question-nav').hidden = hidden; document.querySelector('.layout').classList.toggle('nav-hidden',hidden); $('list-toggle').setAttribute('aria-expanded',String(!hidden)); closeMenus(); });
  document.addEventListener('keydown', e => {
    if (e.isComposing || help?.root.contains(e.target) || $('advice-panel').contains(e.target) || document.querySelector('dialog[open]')) return;
    if ((trialSuspended || py21Quiz?.active || productionCourse && !productionCourse.canEdit) && e.key !== 'Escape') return;
    if (e.key === 'Enter' && !e.altKey && (e.metaKey || e.ctrlKey || e.shiftKey) && !e.target.closest('#interactive-input')) {e.preventDefault();run();}
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); $('file-input').click(); }
    if (e.key === 'Escape') {closeMenus(true);closeSetPicker(true);}
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.menu, #course-save-controls')) closeMenus();
    if (!e.target.closest('.set-picker')) closeSetPicker();
  });
  addEventListener('beforeunload', e => {
    const demoPending = demoConfirmationStore?.pending.size ||
      (demoConfirmationStore?.lastError && (Object.keys(demoRead).length || demoConfirmationStore.snapshot().trials.length));
    if (sourceLesson?.hasUnsaved?.() || pendingLoopDrafts.size || courseRetry?.unsaved() || productionCourse?.activities.hasUnsaved() || py21Quiz?.hasUnsaved() || productionPanel?.quiz.hasUnsaved() || unpersistedDrafts.size || trialWrites.size || trialRecordFailures.size || confirmationStore.pending.size ||
        confirmationStore.hasUnpersistedChanges() || demoPending || confirmationPanel.unrecorded() || cloudPanel?.unsaved()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  addEventListener('pagehide', event => {
    courseRetry?.close();
    loopPractice?.stop();
    if (event.persisted) productionCourse?.activities.suspend();
    else productionCourse?.activities.dispose();
    runner.dispose();
    advicePanel.dispose();
  });
  addEventListener('pageshow', event => {
    if (event.persisted && productionCourse?.view === 'practice') productionCourse.resume();
  });
  if (py21Mode) {
    showNotice('py21の限定試用です。指定の学校アカウントに接続してください。', false, true);
    return;
  }
  if (teacherPreviewMode) {
    catalog = validateCatalog({ schema: 'python-editor-catalog-v1', label: '問題配布検証', sets: [] });
    $('catalog-label').textContent = catalog.label;
    $('set-current-title').textContent = '指定の学校アカウントに接続してください';
    $('set-trigger').disabled = true;
    showNotice('問題配布検証です。指定の教員・デモ用アカウントに接続して問題を取得してください。');
    return;
  }
  // 固定した同一originの読取経路だけ。401/403や不正応答では別経路へ取得しない。
  const initialGeneration=catalogGeneration;
  try {
    if (productionTestMode) {
      const [{ ProductionCourse }, retry, assessment] = await Promise.all([
        import('./production-course.mjs?v=course-checks-1231'), import('./course-retry.mjs?v=20261220-work-history-fixes'),
        import('./local-assessment.mjs?v=course-checks-1231')
      ]);
      studyResults = assessment.studyResults;
      isStudyStarter = assessment.isStudyStarter;
      showExerciseBlanks = createBlankGuide($('exercise-blanks'), $('code'));
      inputChecks = createInputChecks($('exercise-input-tabs'), $('exercise-input-note'), checkStar, renderOutput);
      setupCourseRetry(retry);
      const { py21ValidationLessonSet } = productionTest.id === 'py21'
        ? await import('./py21-lesson.mjs?v=checks-1226') : {};
      if (!py21ValidationLessonSet) sourceLesson = await loadCourseLesson(productionTest);
      const publicCatalog = productionTestCatalog(productionTest, py21ValidationLessonSet ?? sourceLesson.set);
      if (initialGeneration !== catalogGeneration) return;
      catalog = publicCatalog;
      if (productionTestSchool) productionPublicCatalog = structuredClone(publicCatalog);
      initDemoConfirmationStore();
      const publicStore = store;
      productionCourse = new ProductionCourse(productionTest, {
        hideTooltip: tooltip?.hide,
        explainCode: (...args) => courseSenpai?.explainCode(...args),
        sets: () => catalog?.sets ?? [], pastExercise,
        quizzes: () => productionPanel?.quizzesWithProgress() ?? [],
        practice: () => !trialSuspended && cloudPanel.connected ? productionPanel?.practice ?? [] : [],
        schoolStudentGrade: () => {
          if (trialSuspended || !cloudPanel.connected || !cloudPanel.drafts?.connected ||
              cloudPanel.activeSession?.viewerRole !== 'demo') return undefined;
          return productionOptions?.bridge.confirmedGrade;
        },
        needsConnection: () => productionTestSchool && !cloudPanel.connected,
        schoolPending: () => !productionTestSchool,
        openQuestion: selectSet,
        openQuiz: (id, position) => productionPanel?.openQuiz(id, position),
        leaveQuiz: () => productionPanel?.leaveQuiz(),
        leaveQuestion: leaveCourseQuestion,
        questionProgress: courseQuestionProgress,
        lessonDifficulty: q => lessonStep(q)?.difficulty,
        activityLabel,
        exerciseRating: set => cloudPanel.connected && !trialSuspended ? setRating(set, ratingFor) : null,
        readingCheck: (item, index, confirmed = false) => {
          // 公開例題の保存先は維持する。配付された例題の確認印は接続中の本人の領域だけに残す。
          const key = 'course.example.' + item.id + '.' + (item.version ?? '1') + '.' + index;
          try {
            const storage = item.access === 'lesson' ? store : publicStore;
            if (confirmed) storage?.last(true, key);
            return storage?.last(undefined, key) === true;
          } catch { return false; }
        },
        position: (slot, value) => {
          const target = slot === 'tab' ? publicStore : store;
          const key = slot ? 'course.' + productionTest.id + '.' + slot : '';
          try {
            const position = target?.last(value, key);
            if (position || value !== undefined || slot !== 'lesson') return position;
            return publicStore?.last(undefined, key);
          } catch { return undefined; }
        },
        notice: (message, tone) => showNotice(message, tone, false, { group: 'course-location' }),
        openDialog: (dialog, redirectsFocus) => {
          if (tooltip && dialog.id === 'py21-progress-dialog') {
            // モーダルの中でも表示できるよう、共通のツールチップを同じ階層に移す。
            tooltip.hide();
            dialog.append(tooltip.el);
            dialog.addEventListener('close', () => {
              if (dialog.open) return;
              tooltip.hide();
              document.body.append(tooltip.el);
            }, { once: true });
          }
          openDialog(dialog, redirectsFocus);
        }
      }, { legacyExercises: params.get('legacy') === '1' });
      const target = Object.fromEntries(Object.entries(requested).filter(([, value]) => validId(value)));
      pendingRequested = false;
      productionCourse.start(target, params.get('tab'), productionTest.quizzes.find(id => id === params.get('quiz')));
      if (/^py5[123]$/.test(productionTest.id)) {
        const warm = () => {
          if (document.hidden) return;
          document.removeEventListener('visibilitychange', warm);
          if (window.requestIdleCallback) window.requestIdleCallback(() => runner.preloadGraphs(), { timeout: 1200 });
          else setTimeout(() => runner.preloadGraphs(), 100);
        };
        document.addEventListener('visibilitychange', warm);
        warm();
      }
      cloudPanel.render();
      showNotice(productionTestSchool ? '学校アカウントに接続すると、学習結果をクラウドに保存し、配付された演習や確認テストを開けます。' :
        'この単元の練習結果はこのブラウザに保存します。学校アカウントとの連携は準備中です。', 'info', false, { preserveAlert: true });
      if (productionTestSchool) await cloudPanel.resume();
      return;
    } else {
      const response = await fetch('/__pythoneditor/catalog', {cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(60000)});
      if(initialGeneration!==catalogGeneration)return;
      if (response.status === 404) {
        showDemoRatings = true;
        const useExampleDemo = !schoolTrialMode && !cloudConfig.enabled;
        if (useExampleDemo) initDemoConfirmationStore();
        const sets = useExampleDemo ? demoCatalog.sets : demoCatalog.sets.filter(set => set.setId !== PY21_DEMO_SET);
        catalog = validateCatalog({ ...demoCatalog, sets });
        showNotice('独立試作・動作確認サンプル。正式採点とクラウド保存は接続前です。');
      }
      else {
        if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? '問題の取得には認証・権限の確認が必要です。' : '問題データを取得できませんでした。再読み込みしてください。');
        const raw=await response.json();if(initialGeneration!==catalogGeneration)return;
        catalog = validateCatalog(raw); showNotice('教員用の問題マスター確認。問題文は編集中です。今年度は旧版を使用します。');
      }
    }
    if (!catalog.sets.length || !catalog.sets[0].questions.length) throw new Error('表示できる問題がありません。');
    $('catalog-label').textContent = catalog.label;
    buildSetPicker();
    let last; try { last = store?.last(); } catch {}
    const selection = requested.set || requested.question ? requested : last || {};
    const matchesSelection = q => q.questionId === selection.question && (!selection.version || q.version === selection.version);
    const set = catalog.sets.find(s => s.setId === selection.set && (!selection.question || s.questions.some(matchesSelection)))
      || catalog.sets.find(s => s.questions.some(matchesSelection)) || catalog.sets.find(s => s.setId === selection.set) || catalog.sets[0];
    const selected = set.questions.find(q => q.questionId === selection.question && (!selection.version || q.version === selection.version));
    pendingRequested=(schoolTrialMode||teacherPreviewMode||productionTestSchool||cloudConfig.enabled)&&!!(requested.set||requested.question)&&(!catalog.sets.some(s=>(!requested.set||s.setId===requested.set)&&s.questions.some(q=>(!requested.question||q.questionId===requested.question)&&(!requested.version||q.version===requested.version))));
    if ((selection.version || selection.question) && !selected) showNotice('指定した問題・版がありません。別版の下書きを上書きせず、一覧を表示します。',true);
    selectSet(set,selected);
    await cloudPanel.resume();
  } catch (e) {if(initialGeneration!==catalogGeneration)return;showNotice(e.message || 'エディタを開始できませんでした。',true);$('run').disabled=true;}
}
init().catch(e => showNotice('エディタの初期化に失敗しました: ' + e.message,true));
