import { apps, guide as sampleGuide, sampleCases } from './data.mjs?v=worksheet-20261116';
import { draftGuides as publicGuides } from './draft-guides.mjs?v=readable-guides-20261116';
import { legacyFaq } from './legacy-faq.mjs';
import { validateGuide, startFlow, choose, returnToQuestion, answeredQuestions, makeHandoff, validateHandoff, findArticles, guideConditionBlocks } from './core.mjs?v=html-lesson-help-20261120-r1';
import { procedurePlan, startProcedure, procedureMessage, answerProcedure, revisitProcedure } from './guide-steps.mjs?v=html-final-fm2-class-20261224-r1';
import { findFaqs, makeFaqHandoff, validateFaqHandoff, courseFilters, makeCourseHandoff, validateCourseHandoff, legacyLocation } from './faq-core.mjs?v=target-tabs-20261116';
import { mountDisplayControls } from './display-ui.mjs?v=readable-guides-20261116';
import { LIVE_DESK, deskHandoffUrl, deskCasesUrl } from './handoff.mjs?v=live-handoff-20261118';
import { readEmbedRequest, embedGuide, connectEmbed } from './embed-bridge.mjs?v=python-course-help-r1';

const pageUrl = new URL(location.href);
const embedded = document.body?.hasAttribute('data-help-embed') === true;
const request = embedded ? readEmbedRequest(pageUrl) : null;
const publicSite = LIVE_DESK && pageUrl.origin === 'https://joho.kaijo.ed.jp';
const standaloneMode = publicSite && !embedded && window.parent === window
  ? [{ appId: 'htmleditor', mode: 'final' }, { appId: 'pythoneditor', mode: 'course' }]
    .find(({ appId, mode }) => pageUrl.searchParams.get('app') === appId && pageUrl.searchParams.get('mode') === mode)
  : null;
const guideTarget = standaloneMode || (publicSite && window.parent !== window && window.origin === 'null' ? request : null);
let modeGuide = null;
if (guideTarget?.mode === 'final') {
  modeGuide = await import('./html-final-guide.mjs?v=html-final-fm2-class-20261224-r1').then(module => module.htmlFinalGuide, () => null);
} else if (guideTarget?.mode === 'practice') {
  modeGuide = await import('./html-practice-guide.mjs?v=html-lesson-help-20261120-r1').then(module => module.htmlPracticeGuide, () => null);
} else if (guideTarget?.mode === 'course') {
  modeGuide = await import('./python-course-guide.mjs?v=python-course-help-r1').then(module => module.pythonCourseGuide, () => null);
}
const embedding = embedGuide(request, modeGuide);
const draftGuides = embedding ? { [request.appId]: modeGuide }
  : standaloneMode ? { ...publicGuides, [standaloneMode.appId]: modeGuide } : publicGuides;
if (embedding) validateGuide(modeGuide);
if (!embedded) {
  validateGuide(sampleGuide);
  Object.values(draftGuides).filter(Boolean).forEach(validateGuide);
}
const appIds = apps.map(app => app.id);
const appName = id => apps.find(app => app.id === id)?.name || '分からない・その他';
const guideFor = id => draftGuides[id] || sampleGuide;
const isFinalHelp = id => draftGuides[id]?.mode === 'final';
const isCourseHelp = id => draftGuides[id]?.mode === 'course';
const publicTargets = [
  ...apps.map(app => ({ key: 'app:' + app.id, kind: 'app', id: app.id,
    label: isCourseHelp(app.id) || standaloneMode?.mode === 'course' && app.id === 'pythoneditor' ? 'Python講座' :
      standaloneMode?.mode === 'final' && app.id === 'htmleditor' ? app.name + '（最終課題モード）' : app.name })),
  ...[...new Map(legacyFaq.entries.map(entry => [entry.course, entry.course_label]))].map(([id, label]) => ({ key: 'course:' + id, kind: 'course', id, label })),
];
const main = document.querySelector('#main');
let embedConnection;
let replyTimer;
const state = {
  view: LIVE_DESK ? 'public' : new URL(location.href).searchParams.get('view') || 'public',
  publicTarget: '', targetPickerOpen: false, publicMode: 'home', browseStarted: false, browseCategory: '', browseItem: null, browseFaq: null, schoolUrl: '',
  search: '', searchDraft: '', searchItem: null,
  selectedFaq: null, courseFaq: null, courseAnswers: [], courseLimit: 15, faqPage: '', faqUnit: '', faqCategory: '', faqLimit: 15,
  flow: null, inherited: null, portalTab: 'cases', stage: 'edit',
  draft: { appId: '', text: '', image: null }, error: '',
  cases: structuredClone(sampleCases), selectedCase: 'HD-DEMO-001', replyDrafts: Object.create(null), replyPreview: null,
};
if (!['public', 'student', 'admin'].includes(state.view)) state.view = 'public';


function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'on') { for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler); }
    else if (key === 'value') node.value = value;
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  }
  append(node, ...children);
  return node;
}
function append(node, ...children) {
  for (const child of children.flat(Infinity)) if (child != null) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
}
const p = (text, className = '') => el('p', { class: className }, text);
const button = (text, handler, primary = false, attrs = {}) => el('button', { type: 'button', class: primary ? 'primary' : '', ...attrs, on: { click: handler } }, text);
const backButton = (label, handler) => button([el('span', { class: 'back-arrow', 'aria-hidden': 'true' }, '←'), label],
  handler, false, { class: 'quiet-button back-button' });
const choiceGroup = (...items) => el('div', { class: 'desk-choices', role: 'group', 'aria-label': '選択肢' }, items);
const actions = (...items) => el('div', { class: 'actions' }, items);
const articleNav = (...items) => el('div', { class: 'actions article-nav' }, items);
const card = (...items) => el('section', { class: 'card' }, items);
const pill = text => el('span', { class: 'pill' }, text);
const summary = rows => el('ul', { class: 'summary' }, rows.map(row => el('li', {}, el('small', {}, row.question), row.answer)));
const intro = (title, text) => el('div', { class: 'hero' }, el('h1', {}, title), p(text, 'muted'));
const homeQuestion = '困っていることはありますか？';
const browseAnswer = '操作を確認したい';
const browseCategoryQuestion = 'どの種類の操作を確認したいですか？';
const browseOperationQuestion = 'どの操作を確認したいですか？';
const allOperations = 'すべての操作を表示';

function showView(view) {
  state.view = view;
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('view', view);
  if (view === 'public') addPublicRoute(url);
  history.pushState(null, '', url);
  render(true);
}
function render(focus = false, beforeReply = null) {
  clearTimeout(replyTimer);
  if (embedded) {
    if (!embedding) return;
    const subject = targetDetails();
    main.replaceChildren(el('h1', { class: 'desk-frame-title' }, subject.label + 'のヘルプ（' + embedding.modeLabel + '）'), ...publicHelp(subject, beforeReply));
    main.setAttribute('data-view', 'public');
    if (focus) focusHelpContent(main.querySelector('[data-focus-panel]') || main);
    return;
  }
  const route = new URL(location.pathname, location.origin);
  route.searchParams.set('view', state.view);
  if (state.view === 'public') addPublicRoute(route);
  history.replaceState(null, '', route);
  document.querySelector('#views').replaceChildren(
    ...(LIVE_DESK ? [el('span', { 'aria-current': 'page' }, 'ヘルプを探す'),
      el('a', { href: deskCasesUrl(), class: 'button-link', rel: 'noreferrer', referrerpolicy: 'no-referrer',
        on: { click: event => {
          if (isSafari() && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            event.preventDefault(); openSchoolPage(deskCasesUrl());
          }
        } } }, '自分の相談')] :
    [['public', 'ヘルプを探す'], ['student', '自分の相談'], ['admin', '管理画面（試作）']].map(([view, label]) =>
      button(label, () => { if (view === 'student') state.portalTab = 'cases'; showView(view); }, false,
        { 'aria-current': state.view === view && (view !== 'student' || state.portalTab === 'cases') ? 'page' : false }))),
  );
  main.replaceChildren(...(state.view === 'public' ? publicPage(beforeReply) : state.view === 'student' ? studentPage() : adminPage()).filter(node => node != null));
  main.setAttribute('data-view', state.view);
  if (focus) {
    const panel = main.querySelector('[data-focus-panel]') || main;
    focusHelpContent(panel);
  }
}

function targetDetails() {
  return publicTargets.find(target => target.key === state.publicTarget) || null;
}

function setPublicTarget(key) {
  if (key && !publicTargets.some(target => target.key === key)) return false;
  state.publicTarget = key;
  state.publicMode = 'home';
  state.targetPickerOpen = false;
  state.browseStarted = false; state.browseCategory = ''; state.browseItem = null; state.browseFaq = null;
  state.search = ''; state.searchDraft = ''; state.searchItem = null; state.selectedFaq = null; state.courseFaq = null;
  state.flow = null; state.courseAnswers = []; state.courseLimit = 15;
  state.faqPage = ''; state.faqUnit = ''; state.faqCategory = ''; state.faqLimit = 15;
  return true;
}

function applyPublicLocation(href, preserve = false) {
  const incoming = legacyLocation(legacyFaq, href);
  const entry = legacyFaq.entries.find(item => item.id === incoming.id);
  const pageCourses = new Set(legacyFaq.entries.filter(item => item.display_pages.includes(incoming.page)).map(item => item.course));
  const course = entry?.course || incoming.course || (pageCourses.size === 1 ? [...pageCourses][0] : '');
  const params = new URL(href).searchParams;
  const app = params.get('app');
  const operation = params.get('operation');
  const key = course ? 'course:' + course : apps.some(item => item.id === app) ? 'app:' + app : '';
  const sameTarget = preserve && key === state.publicTarget;
  const validOperation = key.startsWith('app:') && draftGuides[app] && Object.hasOwn(draftGuides[app].operations, operation);
  if (!sameTarget) {
    setPublicTarget(key);
    if (validOperation || entry || incoming.page) state.publicMode = 'browse';
  }
  state.faqPage = incoming.page;
  const query = (params.get('q') || '').trim().slice(0, 200);
  if (!sameTarget && query && !validOperation && !entry) {
    state.search = query;
    state.publicMode = 'search';
  }
  if (state.publicMode === 'browse') {
    state.browseItem = validOperation ? { appId: app, itemId: operation } : null;
    state.browseFaq = incoming.id;
  } else if (state.publicMode === 'search') {
    state.searchItem = validOperation ? { appId: app, itemId: operation } : null;
    state.selectedFaq = incoming.id;
  } else if (state.publicMode === 'questions') state.courseFaq = incoming.id;
}

function addPublicRoute(url) {
  const target = targetDetails();
  if (target) url.searchParams.set(target.kind === 'course' ? 'course' : 'app', target.id);
  if (standaloneMode && target?.kind === 'app' && target.id === standaloneMode.appId) {
    url.searchParams.set('mode', standaloneMode.mode);
  }
  const operation = state.publicMode === 'search' ? state.searchItem : state.publicMode === 'browse' ? state.browseItem : null;
  if (target?.kind === 'app' && operation?.appId === target.id) url.searchParams.set('operation', operation.itemId);
  if (target?.kind === 'course') {
    const faq = { questions: state.courseFaq, search: state.selectedFaq, browse: state.browseFaq }[state.publicMode];
    if (faq) url.hash = faq;
    if (state.faqPage) url.searchParams.set('page', state.faqPage);
  }
}

function startNewHelp() {
  setPublicTarget(state.publicTarget);
  state.schoolUrl = '';
  render(true);
}

function sentQuestion() {
  return state.search ? el('div', { class: 'answer-bubble desk-query', role: 'group', 'aria-label': '自分の発言' }, p(state.search)) : null;
}

function publicPage(beforeReply) {
  if (state.schoolUrl) return publicHelp(targetDetails());
  const target = targetDetails();
  const pickerOpen = !target || state.targetPickerOpen;
  const select = el('select', { id: 'public-target', on: { change: event => {
    if (!setPublicTarget(event.target.value)) return;
    render(); document.querySelector('#change-target')?.focus();
  } } }, el('option', { value: '', disabled: true }, '対象を選んでください'),
  ...[['app', 'アプリ・サービス'], ['course', '教材サイトのコース']].map(([kind, label]) =>
    el('optgroup', { label }, publicTargets.filter(target => target.kind === kind).map(target => el('option', { value: target.key }, target.label)))));
  select.value = state.publicTarget;
  const picker = el('div', { id: 'target-picker', class: 'target-picker', hidden: !pickerOpen }, pickerOpen
    ? el('div', { class: 'field target-field' }, el('label', { for: 'public-target' }, 'アプリ・教材コース'), select) : null);
  if (!target) return [intro('ヘルプを探す', '何について調べますか？'), picker];
  const noGuide = LIVE_DESK && target.kind === 'app' && !draftGuides[target.id];
  const heading = el('div', { class: 'public-heading' }, intro(target.label + 'のヘルプ', noGuide ? '分かることから相談できます。' : ''),
    button(state.targetPickerOpen ? '対象の変更を閉じる' : '対象を変更', () => {
      state.targetPickerOpen = !state.targetPickerOpen; render();
      document.querySelector(state.targetPickerOpen ? '#public-target' : '#change-target')?.focus();
    }, false, { id: 'change-target', class: 'quiet-button', 'aria-controls': 'target-picker', 'aria-expanded': String(state.targetPickerOpen) }));
  if (standaloneMode && target.kind === 'app' && target.id === standaloneMode.appId && !modeGuide) {
    const course = standaloneMode.mode === 'course';
    return [heading, picker, card(p(course ? 'Python講座のヘルプを読み込めませんでした。' : '最終課題のヘルプを読み込めませんでした。'),
      course ? el('a', { href: '/tools/pythoneditor/production-test-py21.html' }, 'Python講座を開く')
        : el('a', { href: '/tools/htmleditor/?mode=final' }, '最終課題モードを開く'))];
  }
  if (noGuide) return [heading, picker, card(el('h2', {}, '困っていることを教えてください'),
    p('学校アカウント専用の相談画面で、内容を入力できます。送信前に確認できます。'),
    actions(button('文章で説明する', () => prepareConsultation({ kind: 'target', appId: target.id }), true)))];
  return [heading, picker, ...publicHelp(target, beforeReply)];
}

function delayedReply(panel, beforeReply) {
  const dots = el('span', { class: 'desk-typing-dots', 'aria-hidden': 'true' },
    Array.from({ length: 3 }, () => el('span')));
  const typing = focusPanel(el('div', { class: 'desk-bubble desk-typing', role: 'status', 'aria-label': '案内を確認中' }, dots));
  const waiting = el('div', { class: 'stack' }, beforeReply, typing);
  replyTimer = window.setTimeout(() => {
    if (!waiting.isConnected) return;
    const restoreFocus = document.hasFocus() && document.activeElement === typing;
    waiting.replaceWith(panel);
    if (restoreFocus) {
      const focus = panel.matches('[data-focus-panel]') ? panel : panel.querySelector('[data-focus-panel]');
      if (focus) focusHelpContent(focus);
    }
  }, 2000);
  return waiting;
}

function publicHelp(target, beforeReply = null) {
  if (state.schoolUrl) return [el('div', { class: 'public-content stack' }, sentQuestion(), schoolAccessPanel())];
  const panel = {
    home: () => helpHome(target),
    browse: () => browsePanel(target),
    search: () => searchResults(target),
    questions: () => target.kind === 'app' ? guideSessionPage() : courseQuestionPanel(target),
  }[state.publicMode]();
  const showNewButton = state.publicMode !== 'home' &&
    !(state.publicMode === 'questions' && state.flow?.phase === 'solved');
  const conversation = el('div', { class: 'desk-conversation' }, sentQuestion(),
    beforeReply === null ? panel : delayedReply(panel, beforeReply));
  if (state.publicMode === 'search' && !state.searchItem && !state.selectedFaq) {
    conversation.setAttribute('role', 'group');
    conversation.setAttribute('aria-label', '入力した内容と案内');
    focusPanel(conversation);
  }
  return [el('div', { class: 'public-content' },
    showNewButton ? el('div', { class: 'desk-new-help' }, button('新しく聞く', startNewHelp, false, { class: 'quiet-button' })) : null,
    conversation), finder(target)];
}

function helpHome(target) {
  const guide = draftGuides[target.id];
  const start = label => button(label, () => {
    state.publicMode = 'browse';
    state.browseStarted = target.kind === 'app';
    state.browseCategory = '';
    state.browseItem = state.browseFaq = null;
    state.faqLimit = 15;
    render(true, state.browseStarted ? browseHistoryPanel(target.id) : null);
  });
  const units = target.kind === 'course' ? courseFilters(legacyFaq, target.id).units : [];
  const options = target.kind === 'course' ? units.map(unit => button(unit.label, () => {
    state.publicMode = 'questions';
    state.courseAnswers = [unit.value];
    state.courseLimit = 15;
    render(true, courseAnswerHistory(target));
  })) : Object.entries(guide?.nodes || {}).filter(([, node]) => node.entry)
    .map(([id, node]) => button(node.title, () => openArticle(target.id, id)));
  const count = target.id === 'htmleditor' || options.length === 5 ? 5 : 4;
  return focusPanel(el('section', { class: 'desk-home', 'aria-labelledby': 'desk-home-question' },
    el('h2', { id: 'desk-home-question', class: 'desk-bubble' }, homeQuestion),
    choiceGroup(el('div', { class: 'choices' }, start(target.kind === 'app' ? browseAnswer : 'よくある質問を見る'), options.slice(0, count)),
      options.length > count ? el('details', { class: 'desk-more' }, el('summary', {}, 'ほかの困りごとを見る'),
        el('div', { class: 'choices' }, options.slice(count))) : null)));
}

const searchExamples = {
  app: { htmleditor: '画像、プレビュー', pythoneditor: '実行、保存', logic: '配線、部品', graph: '関数、軸',
    illustslide: '文字、保存', flowchart: '図形、接続', 'worksheet-submission': '未反映、写真',
    'google-drive': '開けない、検索', classroom: '提出、クラス', 'class-apps': '開けない、操作' },
  course: { html: '画像、リンク', py: '変数、実行', ss: '関数、グラフ', il: '文字、色', dr: '2進数、著作権' },
};

function finder(target) {
  const input = el('input', { id: 'search', type: 'search', maxlength: '200', value: state.searchDraft,
    placeholder: '例：' + (isFinalHelp(target.id) ? 'テンプレートを取得できない' : searchExamples[target.kind]?.[target.id] || 'ファイルを開けない'),
    'aria-label': '困っていることや調べたい操作',
    on: { input: event => {
      state.searchDraft = event.target.value;
      submit.disabled = !state.searchDraft.trim();
    } } });
  function search() {
    const query = input.value.trim();
    if (!query) return;
    state.search = query;
    state.searchDraft = '';
    state.searchItem = null;
    state.browseStarted = false;
    state.browseCategory = '';
    state.browseItem = null;
    state.selectedFaq = null;
    state.faqLimit = 15;
    state.publicMode = 'search';
    render(true, []);
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const arrow = document.createElementNS(svg.namespaceURI, 'path');
  arrow.setAttribute('d', 'M12 19V5m-6 6 6-6 6 6');
  svg.append(arrow);
  const label = '案内を探す';
  const submit = button([svg, el('span', { class: 'desk-send-tip', 'aria-hidden': 'true' }, label)], search, true,
    { class: 'primary desk-send', 'aria-label': label, disabled: !state.searchDraft.trim() });
  return el('div', { class: 'desk-finder', role: 'search', on: { keydown: event => {
    if (event.target !== input || event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    search();
  } } }, input, submit);
}

// 固定の語句で見つからないときも、入力をブラウザ内で単語に区切って案内を探す。
function searchLocally(query, lookup, key) {
  const exact = lookup(query);
  if (exact.length || typeof Intl.Segmenter !== 'function') return exact;
  const ignored = new Set(['ない', 'たい', 'する', 'でき', 'ます', 'です', 'こと', 'もの', '方法', 'どう', 'なっ', 'なり']);
  const words = [...new Set(Array.from(new Intl.Segmenter('ja', { granularity: 'word' }).segment(query))
    .filter(word => word.isWordLike && word.segment.length > 1 && !ignored.has(word.segment)).map(word => word.segment))].slice(0, 8);
  const ranked = new Map();
  for (const word of words) for (const match of lookup(word)) {
    const id = key(match);
    ranked.set(id, { match, score: (ranked.get(id)?.score || 0) + (match.score || 1) });
  }
  return [...ranked.values()].sort((a, b) => b.score - a.score).map(({ match }) => match);
}

function searchResults(target) {
  if (target.kind === 'course') return state.selectedFaq ? faqPanel(state.selectedFaq) : faqIndex(target, state.search);
  if (state.searchItem) return operationPanel(target, state.searchItem, true);
  const matches = searchLocally(state.search, query => findArticles(draftGuides, query, target.id).filter(item =>
    !embedding || item.kind === 'symptom' || embedding.operationIds.has(item.itemId)), item => item.itemId);
  if (!matches.length) return focusPanel(card(el('h2', {}, '案内が見つかりませんでした'), searchFallback(target)));
  const resultButtons = matches.map(item => button(item.title, () => openArticle(target.id, item.itemId)));
  return focusPanel(el('section', { class: 'desk-home', 'aria-label': '案内の候補' },
    choiceGroup(el('div', { class: 'choices' }, resultButtons))));
}

function searchFallback(target) {
  return el('div', {}, p('「ファイル 開けない」のように、短い言葉でも探せます。'),
    actions(button('相談へ進む', () => {
      if (target.kind === 'course') beginCourseConsultation(target);
      else prepareConsultation({ kind: 'target', appId: target.id });
    })));
}

function operationPrerequisites(operation) {
  if (!operation.conditions && !operation.caution) return null;
  return el('details', { class: 'operation-notes' }, el('summary', {}, '始める前の確認'),
    operation.conditions ? el('div', {}, el('h4', {}, '使える場面'), p(operation.conditions, 'prose')) : null,
    operation.caution ? el('div', {}, el('h4', {}, '注意すること'), p(operation.caution, 'prose')) : null);
}

function operationSupplement(operation) {
  return operation.supplement
    ? el('details', { class: 'operation-notes' }, el('summary', {}, '補足'), p(operation.supplement, 'prose')) : null;
}

function operationSteps(operation) {
  return el('section', { class: 'procedure', 'aria-label': '手順' }, el('h3', {}, '手順'),
    el('ol', { class: 'operation-steps' }, operation.steps.map(step => el('li', { class: 'prose' }, step))));
}

function operationResult(operation) {
  return operation.expected
    ? el('details', { class: 'operation-notes' }, el('summary', {}, 'できたときの表示・状態'), p(operation.expected, 'prose')) : null;
}

function operationContent(operation) {
  return [
    operationPrerequisites(operation),
    operationSteps(operation),
    operationResult(operation),
    operationSupplement(operation),
  ];
}

function solutionActions(onSolved, onUnsolved) {
  return el('div', {}, choiceGroup(actions(button('解決した', onSolved, true), button('解決しない', onUnsolved))),
    LIVE_DESK ? p('「解決しない」を選ぶと、相談への案内を表示します。', 'muted') : null);
}

function consultAboutGuide(guide, flow, unresolved = false, showSchoolPage) {
  const payload = makeHandoff(guide, flow, appIds);
  const checked = validateHandoff(payload, guide, appIds);
  const rows = unresolved ? [...checked.summary, { question: '案内の結果', answer: '解決しなかった' }] : checked.summary;
  return prepareConsultation({ appId: flow.appId, kind: 'guide', payload, summary: rows }, showSchoolPage);
}

function answerGuideQuestion(guide, choiceId) {
  const next = choose(guide, state.flow, choiceId);
  if (next.phase === 'handoff') {
    if (LIVE_DESK) consultAboutGuide(guide, next, false, url => {
      state.flow = { ...next, consultationUrl: url };
      render(true, answerHistoryPanel());
    });
    else if (consultAboutGuide(guide, next) && !state.schoolUrl) state.flow = next;
  } else {
    if (next.guideId) next.procedure = startProcedure(guide, next);
    state.flow = next;
    render(true, answerHistoryPanel());
  }
}

function operationPanel(target, item, fromSearch) {
  const guide = guideFor(target.id);
  const operation = guide.operations[item.itemId];
  const back = fromSearch ? () => {
    state.searchItem = null;
    render(true);
  } : showOperationList;
  const body = item.chosen ? el('div', { class: 'desk-bubble desk-operation-body' },
    operationSteps(operation), operationResult(operation), procedureSupplement(guide, item.itemId)) : null;
  const hasOutcome = item.solved || item.consultationUrl;
  function showOutcome(next) {
    state.browseItem = next;
    const reply = operationOutcome(next, true);
    body.removeAttribute('data-focus-panel');
    body.removeAttribute('tabindex');
    outcome.replaceWith(reply);
    focusHelpContent(reply.querySelector('[data-focus-panel]'));
  }
  const outcome = hasOutcome ? operationOutcome(item) : solutionActions(
    body ? () => showOutcome({ ...item, solved: true }) : back,
    () => {
      const flow = { ...startFlow(guide, target.id), phase: 'guide', guideId: item.itemId };
      consultAboutGuide(guide, flow, true, body ? url => showOutcome({ ...item, consultationUrl: url }) : undefined);
    });
  if (body) return el('section', { class: 'desk-procedure-turn', 'aria-label': operation.title + 'の説明' },
    hasOutcome ? body : focusPanel(body), outcome);
  return focusPanel(card(
    articleNav(fromSearch ? backButton('検索結果に戻る', back) : null,
      backButton('操作の説明一覧に戻る', showOperationList)),
    el('h2', {}, operation.title),
    operationContent(operation),
    guideReferences(guide),
    outcome));
}

function operationOutcome(item, withDelay = false) {
  const panel = item.solved ? operationSolvedPanel() : schoolAccessPanel(item.consultationUrl, true);
  return el('div', { class: item.solved ? 'stack desk-operation-outcome desk-operation-solved' : 'stack desk-operation-outcome' },
    answerBubble(item.solved ? '解決した' : '解決しない', () => {
      state.browseItem = { ...item, solved: false, consultationUrl: null };
      render(true);
    }, '解決したかどうかの回答を変更する'),
    withDelay ? delayedReply(panel, []) : panel);
}

function operationSolvedPanel() {
  const message = focusPanel(el('p', { class: 'desk-bubble', role: 'status' }, '解決できてよかったです。'));
  const close = button('ヘルプを閉じる', event => {
    if (embedConnection) {
      event.currentTarget.focus({ preventScroll: true });
      embedConnection.close();
    } else {
      window.close();
      message.textContent = 'このタブを閉じると、ヘルプを終了できます。';
    }
  }, true);
  return el('div', { class: 'desk-operation-finish' }, message,
    choiceGroup(actions(button('新しく質問する', startNewHelp), close)));
}

function focusPanel(panel) {
  panel.tabIndex = -1; panel.setAttribute('data-focus-panel', ''); return panel;
}

function focusHelpContent(target) {
  target.focus();
  target.closest('.desk-operation-finish, .desk-procedure-turn, .desk-browse-turn')
    ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function currentQuestion(panel) {
  focusPanel(panel); panel.classList.add('current-question'); panel.setAttribute('aria-label', 'いまの質問'); return panel;
}

function guideSessionPage() {
  return el('div', { class: 'stack' }, answerHistoryPanel(), flowPanel());
}

function historyPanel(rows, label = 'ここまでの回答') {
  if (!rows.length) return null;
  return el('ol', { class: 'answer-history', 'aria-label': label }, rows.map(row => el('li', {},
    row.instruction || row.note ? procedureReply(row) : p(row.question, 'desk-bubble'),
    answerBubble(row.answer, row.change, (row.question || row.instruction) + 'の回答を変更する'))));
}

function answerBubble(answer, change, label) {
  return el('div', { class: 'answer-bubble' }, p(answer),
    button('変更する', change, false, { class: 'quiet-button', 'aria-label': label }));
}

function answerHistoryPanel() {
  if (!state.flow) return null;
  const flow = state.flow, guide = guideFor(flow.appId);
  const rows = [{ question: '困っていること', answer: guide.nodes[flow.rootId].title || guide.nodes[flow.rootId].question,
    change: () => {
      if (!state.search) { startNewHelp(); return; }
      state.publicMode = 'search';
      state.flow = null;
      render(true);
    } }];
  answeredQuestions(guide, flow).forEach((row, index) => rows.push({ ...row, change: () => {
    state.flow = returnToQuestion(guide, flow, index); render(true);
  } }));
  const diagnostic = historyPanel(rows);
  if (!flow.procedure?.history.length) return diagnostic;
  const firstInstruction = flow.procedure.history.find(row => row.instruction);
  const steps = flow.procedure.history.map((row, index) => ({
    ...row,
    supplement: row === firstInstruction ? procedureSupplement(guide, flow.guideId) : null,
    change: () => {
      state.flow = { ...flow, phase: 'guide', procedure: revisitProcedure(flow.procedure, index), consultationUrl: null };
      render(true);
    },
  }));
  return [diagnostic, guidanceBubble(flow), historyPanel(steps, 'ここまでの手順')];
}

function openArticle(appId, itemId) {
  if (state.publicTarget !== 'app:' + appId) setPublicTarget('app:' + appId);
  const guide = guideFor(appId);
  if (itemId.startsWith('tr-')) {
    state.publicMode = 'questions';
    state.flow = startFlow(guide, appId, itemId);
    render(true, answerHistoryPanel());
    return;
  }
  if (state.publicMode === 'search') {
    state.searchItem = { appId, itemId };
    render(true);
    return;
  }
  state.publicMode = 'browse';
  state.browseItem = { appId, itemId, chosen: true };
  render(true, browseHistoryPanel(appId));
}

function openFaq(id) {
  const entry = legacyFaq.entries.find(entry => entry.id === id);
  if (!entry) return;
  if (state.publicTarget !== 'course:' + entry.course) {
    setPublicTarget('course:' + entry.course); state.publicMode = 'browse';
  }
  if (state.publicMode === 'questions') state.courseFaq = id;
  else if (state.publicMode === 'search') state.selectedFaq = id;
  else state.browseFaq = id;
  showView('public');
}

function faqIndex(target, query = '') {
  const choices = (values, id, label, current, handler) => {
    const select = el('select', { id, on: { change: event => handler(event.target.value) } }, el('option', { value: '' }, 'すべて'),
      values.map(item => el('option', { value: item.value }, item.label)));
    select.value = current;
    return el('div', { class: 'field' }, el('label', { for: id }, label), select);
  };
  const available = courseFilters(legacyFaq, target.id, state.faqUnit);
  const filters = el('details', { open: !!(state.faqUnit || state.faqCategory || state.faqPage) }, el('summary', {}, '単元・内容の種類で絞り込む'),
    choices(available.units, 'faq-unit', '単元', state.faqUnit, value => { state.faqUnit = value; state.faqCategory = ''; state.faqLimit = 15; render(); }),
    choices(available.categories, 'faq-category', '内容の種類', state.faqCategory, value => { state.faqCategory = value; state.faqLimit = 15; render(); }));
  if (state.faqPage) append(filters, p('教材ページ：' + state.faqPage, 'muted'),
    button('ページの絞り込みを解除', () => { state.faqPage = ''; render(); }));
  const lookup = text => findFaqs(legacyFaq, text, { course: target.id, page: state.faqPage, unit: state.faqUnit, category: state.faqCategory });
  const matches = query ? searchLocally(query, lookup, entry => entry.id) : lookup('');
  const results = el('div', { class: 'choices' }, matches.slice(0, state.faqLimit).map(entry => button([
    query ? entry.question : el('strong', {}, entry.question), query ? null : el('small', { class: 'muted' }, entry.unit),
  ], () => openFaq(entry.id))));
  const more = matches.length > state.faqLimit ? actions(button('さらに15件表示', () => { state.faqLimit += 15; render(); })) : null;
  if (query && matches.length) return focusPanel(el('section', { class: 'desk-home', 'aria-label': '案内の候補' },
    filters, choiceGroup(results), more));
  return focusPanel(card(el('h2', {}, query ? '案内が見つかりませんでした' : 'よくある質問'), filters,
    query ? searchFallback(target) : [p(matches.length + '件', 'step'), results,
      matches.length ? null : p('この条件の質問はありません。絞り込みを変更してください。'), more]));
}

function beginCourseConsultation(target) {
  const payload = makeCourseHandoff(legacyFaq, target.id, state.courseAnswers[0] || '', state.courseAnswers[1] || '');
  const checked = validateCourseHandoff(legacyFaq, payload);
  prepareConsultation({ appId: '', kind: 'course', targetLabel: checked.label, payload, summary: checked.summary });
}

function courseAnswerHistory(target) {
  const answers = state.courseAnswers;
  const available = courseFilters(legacyFaq, target.id, answers[0] || '');
  return historyPanel(answers.map((value, index) => ({ question: index === 0 ? '単元' : '内容の種類',
    answer: value ? index === 0 ? value : available.categories.find(item => item.value === value).label : '分からない',
    change: () => { state.courseAnswers = answers.slice(0, index); state.courseFaq = null; state.courseLimit = 15; render(true); } })));
}

function courseQuestionPanel(target) {
  const answers = state.courseAnswers;
  const history = courseAnswerHistory(target);
  if (state.courseFaq) {
    return el('div', { class: 'stack' }, history, faqPanel(state.courseFaq));
  }
  let panel;
  if (answers.length < 2) {
    const index = answers.length;
    const available = courseFilters(legacyFaq, target.id, answers[0] || '');
    const options = index === 0 ? available.units : available.categories;
    panel = currentQuestion(card(p('いまの質問 · 確認 ' + (index + 1), 'step'),
      el('h2', { class: 'desk-bubble' }, index === 0 ? 'どの単元についてですか？' : 'どんな内容についてですか？'),
      choiceGroup(el('div', { class: 'choices' }, [...options, { value: '', label: '分からない・絞り込まずに進む' }].map(item =>
        button(item.label, () => { state.courseAnswers = [...answers, item.value]; state.courseLimit = 15; render(true, courseAnswerHistory(target)); }))),
      actions(button('当てはまらないので相談する', () => beginCourseConsultation(target))))));
  } else {
    const matches = findFaqs(legacyFaq, '', { course: target.id, unit: answers[0], category: answers[1] });
    panel = currentQuestion(card(p('いまの質問 · 確認 3', 'step'), el('h2', { class: 'desk-bubble' }, '近い内容はありますか？'),
      choiceGroup(el('div', { class: 'choices' }, matches.slice(0, state.courseLimit).map(entry => button(entry.question, () => openFaq(entry.id)))),
        matches.length > state.courseLimit ? actions(button('さらに15件表示', () => { state.courseLimit += 15; render(); })) : null,
        actions(button('当てはまる説明がない', () => beginCourseConsultation(target), true)))));
  }
  return el('div', { class: 'stack' }, history, panel);
}


const faqTags = new Set(['p', 'br', 'hr', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'pre', 'code', 'em', 'strong', 'b', 'i', 'a', 'img', 'aside', 'div', 'span', 'kbd', 'blockquote', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tr', 'td', 'th']);
function faqNode(node) {
  if (Object.hasOwn(node, 'text')) return document.createTextNode(node.text);
  const children = (node.children || []).map(faqNode);
  if (!faqTags.has(node.tag)) return el('span', {}, children);
  if (node.tag === 'img') {
    const attrs = node.attrs || {};
    if (!/^assets\/legacy\/[a-f0-9]{64}\.png$/.test(attrs.src || '')) return p(attrs.alt || '画像');
    return el('img', { src: attrs.src, alt: attrs.alt || '操作アイコン', width: attrs.width, height: attrs.height, loading: 'lazy' });
  }
  if (node.tag === 'a') {
    let url;
    try { url = new URL(node.attrs?.href); } catch { return el('span', {}, children); }
    if (url.protocol !== 'https:' || url.username || url.password || !['joho.kaijo.ed.jp', 'docs.google.com', 'drive.google.com', 'classroom.google.com', 'support.google.com'].includes(url.hostname)) return el('span', {}, children);
    const related = url.hostname === 'joho.kaijo.ed.jp' && url.pathname === '/faq.html' ? legacyLocation(legacyFaq, url.href).id : null;
    return el('a', { href: related ? `?view=public#${encodeURIComponent(related)}` : url.href, target: related ? null : '_blank', rel: 'noopener noreferrer',
      on: { click: event => { if (related) { event.preventDefault(); openFaq(related); } } } }, children);
  }
  return el(node.tag, {}, children);
}

function prepareConsultation(context, showSchoolPage = openSchoolPage) {
  if (LIVE_DESK) {
    let route = { targetId: context.appId };
    if (context.kind === 'guide' && !isFinalHelp(context.appId) && !isCourseHelp(context.appId)) {
      const guide = draftGuides[context.appId];
      const opId = context.payload.viewed_item_id;
      if (guide && Object.hasOwn(guide.operations, opId)) route = { ...route, guideId: context.appId + ':' + opId, guideRevision: guide.guide_revision };
    } else if (context.kind === 'faq') {
      const entry = validateFaqHandoff(legacyFaq, context.payload).entry;
      route = { targetId: 'course:' + entry.course, guideId: 'faq:' + entry.id, guideRevision: entry.updated_at || legacyFaq.source_sha256 };
    } else if (context.kind === 'course') route = { targetId: 'course:' + context.payload.course };
    if (!route.targetId || ![...appIds, ...publicTargets.filter(t => t.kind === 'course').map(t => 'course:' + t.id)].includes(route.targetId)) route.targetId = 'class-apps';
    showSchoolPage(deskHandoffUrl(route));
    return true;
  }
  if (state.stage !== 'done' && (state.draft.text || state.draft.image) && !window.confirm('入力中の相談があります。入力を消して、今回の相談に切り替えますか？')) return false;
  if (state.draft.image) URL.revokeObjectURL(state.draft.image.url);
  state.draft = { appId: context.appId, text: '', image: null };
  state.inherited = context; state.portalTab = 'compose'; state.stage = 'edit'; state.error = ''; showView('student');
  return true;
}

function faqPanel(id) {
  const entry = legacyFaq.entries.find(entry => entry.id === id);
  if (!entry) return p('FAQが見つかりません。');
  const related = entry.related_faq.map(id => legacyFaq.entries.find(item => item.id === id)).filter(Boolean);
  const back = () => {
    if (state.publicMode === 'questions') state.courseFaq = null;
    else if (state.publicMode === 'search') state.selectedFaq = null;
    else state.browseFaq = null;
    render(true);
  };
  const backLabel = { questions: '質問に戻る', search: '検索結果に戻る', browse: 'よくある質問の一覧に戻る' }[state.publicMode];
  const panel = card(articleNav(backButton(backLabel, back)),
    p(entry.course_label + ' · ' + entry.unit, 'step'), el('h2', { id: entry.id }, entry.question),
    el('div', { class: 'legacy-body' }, entry.body_nodes.map(faqNode)),
    related.length ? el('details', {}, el('summary', {}, '関連するFAQ'), el('div', { class: 'choices' }, related.map(item => button(item.question, () => openFaq(item.id))))) : null,
    actions(...[['関連する教材を開く', entry.related_page], ['関連するスライドを開く', entry.related_slide]].filter(([, href]) => href).map(([label, href]) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label))),
    solutionActions(back, () => {
      const payload = makeFaqHandoff(legacyFaq, entry.id);
      const checked = validateFaqHandoff(legacyFaq, payload);
      prepareConsultation({ appId: '', kind: 'faq', payload,
        summary: [...checked.summary, { question: '案内の結果', answer: '解決しなかった' }] });
    }));
  panel.tabIndex = -1; panel.setAttribute('data-focus-panel', '');
  return panel;
}

function guideVersionText(guide) {
  return guide.version_basis === 'date' ? `${guide.verified_on || '未確認'}確認の原稿` : `対象版 ${guide.app_version || '未確認'}`;
}

function guidePrerequisites(guide) {
  const blocks = guideConditionBlocks(guide?.general_conditions);
  if (!blocks.length) return null;
  return el('details', { class: 'guide-prerequisites' }, el('summary', {}, '利用環境・事前準備'),
    blocks.map(block => block.entries
      ? el('dl', {}, block.entries.map(([term, description]) => [el('dt', {}, term), el('dd', {}, description)]))
      : p(block.text, 'prose')),
    p(guideVersionText(guide), 'muted'));
}

function guideReferences(guide) {
  if (!guide.references?.length) return null;
  return el('details', { class: 'operation-notes' }, el('summary', {}, '公式ヘルプ・確認日'),
    p(guide.verified_on + 'に公式ヘルプと照合。画面の表示は端末や更新で異なることがあります。', 'muted'),
    el('ul', {}, guide.references.map(source => el('li', {}, el('a', { href: source.url, target: '_blank', rel: 'noopener noreferrer' }, source.title)))));
}

function guideOutcome(guide, flow) {
  if (flow.consultationUrl) return schoolAccessPanel(flow.consultationUrl, true);
  function showInConversation(url) {
    state.flow = { ...flow, consultationUrl: url };
    const panel = schoolAccessPanel(url, true);
    choices.replaceWith(panel);
    panel.focus();
  }
  const choices = solutionActions(
    () => { state.flow = { ...flow, phase: 'solved' }; render(true); },
    () => consultAboutGuide(guide, flow, true, LIVE_DESK ? showInConversation : undefined));
  return choices;
}

function guidanceBubble(flow) {
  return flow.guidance ? p(flow.guidance, 'desk-bubble prose desk-guide-guidance') : null;
}

function procedureBubble({ instruction, question, supplement }) {
  return el('div', { class: 'desk-bubble desk-procedure-message' }, instruction ? p(instruction, 'prose') : null,
    question ? p(question, 'desk-procedure-question') : null, supplement);
}

function procedureNoteBubble({ label, text }) {
  return el('div', { class: 'desk-bubble desk-procedure-message' },
    label ? p(label, 'desk-procedure-note-label') : null, p(text, 'prose'));
}

function procedureReply(message, focus = false) {
  const reply = procedureBubble(message);
  const note = message.note ? procedureNoteBubble(message.note) : null;
  if (focus) focusPanel(note || reply);
  return note ? [note, reply] : reply;
}

function procedureSupplement(guide, operationId) {
  const operation = guide.operations[operationId];
  const contents = [
    operation.supplement ? p(operation.supplement, 'prose') : null,
    operation.conditions ? el('div', {}, el('strong', {}, '使える場面'), p(operation.conditions, 'prose')) : null,
    operation.caution ? el('div', {}, el('strong', {}, '注意すること'), p(operation.caution, 'prose')) : null,
    guideReferences(guide),
  ];
  if (!contents.some(Boolean)) return null;
  return el('details', { class: 'desk-procedure-supplement' },
    el('summary', {}, '補足'), el('div', { class: 'desk-procedure-supplement-body' }, contents));
}

function procedurePanel(guide, flow) {
  if (flow.consultationUrl) return schoolAccessPanel(flow.consultationUrl, true);
  const plan = procedurePlan(guide, flow.guideId);
  const message = procedureMessage(plan, flow.procedure);
  const options = message.options.map(option => button(option.label, () => answerProcedureChoice(guide, flow, plan, option.action)));
  const supplement = message.instruction && !flow.procedure.history.some(row => row.instruction)
    ? procedureSupplement(guide, flow.guideId) : null;
  return el('section', { class: 'desk-procedure-turn', 'aria-label': 'いまの手順' },
    flow.procedure.history.length ? null : guidanceBubble(flow),
    procedureReply({ ...message, supplement }, true),
    choiceGroup(el('div', { class: 'choices' }, options)));
}

function answerProcedureChoice(guide, flow, plan, action) {
  const procedure = answerProcedure(plan, flow.procedure, action);
  const next = { ...flow, procedure, phase: procedure.branch === 'solved' ? 'solved' : 'guide' };
  const showReply = () => {
    state.flow = next;
    render(true, answerHistoryPanel());
  };
  if (procedure.branch === 'consult') consultAboutGuide(guide, next, true, url => {
    next.consultationUrl = url;
    showReply();
  });
  else showReply();
}

function flowPanel() {
  const flow = state.flow;
  const guide = guideFor(flow.appId);
  if (flow.procedure && flow.phase === 'guide') return procedurePanel(guide, flow);
  if (flow.procedure && flow.phase === 'solved') return el('div', { class: 'stack' },
    focusPanel(p('元の作業を続けてください。', 'desk-bubble')),
    choiceGroup(button('新しく聞く', startNewHelp)));
  if (flow.phase === 'handoff' && flow.consultationUrl) return el('div', { class: 'stack' },
    guidanceBubble(flow), schoolAccessPanel(flow.consultationUrl, true));
  const asking = flow.phase === 'question';
  const block = asking
    ? currentQuestion(embedding ? el('section') : card())
    : focusPanel(card());
  if (asking) {
    const node = guide.nodes[flow.nodeId];
    append(block, p(`いまの質問 · 確認 ${flow.history.length + 1}`, 'step'),
      node.conditions ? p(node.conditions, 'muted') : null, flow.guidance ? p(flow.guidance, 'note') : null,
      el('h2', { class: 'choice-title desk-bubble' }, node.question),
      choiceGroup(el('div', { class: 'choices' }, node.choices.map(choice => button(choice.label, () => answerGuideQuestion(guide, choice.id))))));
  } else if (flow.phase === 'guide') {
    block.id = 'inline-guidance';
    append(block, el('h2', {}, '確認する手順'), procedureBubble({ instruction: flow.guidance }));
    append(block, guideReferences(guide), guideOutcome(guide, flow));
  } else if (flow.phase === 'solved') {
    append(block, el('h2', {}, '元の作業を続けてください。'), p('この確認だけでは相談の送信や通知は行いません。'),
      actions(button('新しく聞く', startNewHelp, true)));
  } else {
    append(block, el('h2', {}, '相談の入力画面を開きました。'),
      p('入力中の内容は、上の「自分の相談」から再開できます。'));
  }
  return block;
}

function inheritedPanel() {
  const rows = state.inherited?.summary || [];
  const target = consultationTarget();
  return card(el('h2', {}, 'ここまで確認したこと'), p(target, 'step'),
    rows.length ? summary(rows) : p('引継ぎはありません。分かることから入力できます。'));
}

function consultationTarget() {
  return state.inherited?.targetLabel || (state.inherited?.kind === 'faq' ? '教材サイトのFAQ' : appName(state.draft.appId));
}

function studentPage() {
  const title = state.portalTab === 'cases'
    ? intro('自分の相談', '送った相談への回答や追加の質問を確認できます。')
    : intro('相談する', 'ここまでの確認を引き継いで、必要な内容だけ追加できます。');
  if (state.portalTab === 'cases') return [title,
    state.inherited && state.stage !== 'done' ? card(p('送信前の相談があります。'),
      button('入力中の相談を続ける', () => { state.portalTab = 'compose'; render(true); })) : null, casePortal()];
  if (state.stage === 'done') return [title, card(el('h2', {}, state.selectedCase),
    p('受付後は、画面から回答や追加質問を確認できます。'),
    actions(button('自分の相談を見る', () => { state.portalTab = 'cases'; render(true); }, true), button('ヘルプを探す', () => showView('public'))))];
  const body = state.stage === 'review' ? reviewPanel() : composePanel();
  return [title, el('div', { class: 'layout' }, el('div', { class: 'stack' }, body),
    el('aside', { class: 'stack' }, inheritedPanel(), card(el('h2', {}, '送信する前に'), p('分かることだけで構いません。氏名やメールアドレスを本文に書く必要はありません。'))))];
}

function composePanel() {
  const appSelect = el('select', { id: 'target', on: { change: event => {
    state.draft.appId = event.target.value;
    if (state.inherited && state.inherited.appId !== state.draft.appId) state.inherited = null;
    render();
  } } },
    el('option', { value: '' }, state.inherited?.targetLabel || (state.inherited?.kind === 'faq' ? '教材サイトのFAQ' : '分からない・その他')), apps.map(app => el('option', { value: app.id }, app.name)));
  appSelect.value = state.draft.appId;
  const text = el('textarea', { id: 'description', value: state.draft.text, placeholder: '何をしようとして、どこで困りましたか？',
    'aria-describedby': 'description-help', on: { input: event => { state.draft.text = event.target.value; } } });
  const file = el('input', { id: 'screenshot', type: 'file', accept: 'image/png,image/jpeg', on: { change: event => {
    const image = event.target.files[0]; if (!image) return;
    if (!['image/png', 'image/jpeg'].includes(image.type) || image.size > 3 * 1024 * 1024) {
      state.error = 'この試作では3MB以下のPNG・JPEGを1枚選べます。'; render(); return;
    }
    if (state.draft.image) URL.revokeObjectURL(state.draft.image.url);
    state.draft.image = { name: image.name, url: URL.createObjectURL(image) }; state.error = ''; render();
  } } });
  const block = card(el('h2', {}, '追加で伝えたいこと'),
    el('div', { class: 'field' }, el('label', { for: 'target' }, '対象'), appSelect),
    el('div', { class: 'field' }, el('label', { for: 'description' }, '困っていること・補足'), text,
      el('small', { id: 'description-help' }, state.inherited?.summary.length ? 'ここまでの確認があれば、追記なしでも進めます。' : 'まずは短い説明だけで構いません。')),
    el('details', {}, el('summary', {}, 'スクリーンショットを付ける（任意）'), p('ほかの人の情報が写っていないか、送信前に確認してください。'), file));
  if (state.draft.image) block.append(imagePreview(), button('画像を外す', () => { URL.revokeObjectURL(state.draft.image.url); state.draft.image = null; render(); }));
  if (state.error) block.append(p(state.error, 'error'));
  block.append(actions(button('送信内容を確認', () => {
    if (!state.draft.text.trim() && !state.inherited?.summary.length) { state.error = '困っていることを一言入力してください。'; render(); document.querySelector('#description').focus(); return; }
    state.error = ''; state.stage = 'review'; render(true);
  }, true)));
  return block;
}

function imagePreview() { return el('img', { class: 'preview-image', src: state.draft.image.url, alt: '添付するスクリーンショットのプレビュー' }); }

function reviewPanel() {
  const target = consultationTarget();
  const block = card(el('h2', {}, '送信内容の確認'), p(target, 'step'),
    p(state.draft.text.trim() || '追加の文章はありません。'),
    state.draft.image ? imagePreview() : p('添付なし', 'muted'),
    actions(button('送信する', () => {
      const id = `HD-DEMO-${String(state.cases.length + 1).padStart(3, '0')}`;
      const text = state.draft.text.trim() || state.inherited.summary.map(row => row.answer).join('／');
      state.cases.unshift({ id, appId: state.draft.appId, targetLabel: target, sourceContext: state.inherited?.payload || null,
        title: text.slice(0, 36), status: '受付済み', messages: [{ role: 'student', text }], internal: [] });
      state.selectedCase = id; state.stage = 'done'; render(true);
    }, true), button('内容を直す', () => { state.stage = 'edit'; render(true); })));
  return block;
}

function messageList(record) {
  return record.messages.map(message => el('div', { class: `message ${message.role === 'desk' ? 'desk' : ''}` },
    el('small', {}, message.role === 'desk' ? 'ヘルプデスクからの回答' : '送った内容'), message.text));
}

function caseList(onSelect) {
  return card(el('h2', {}, '相談一覧'), state.cases.map(record => button([
    el('strong', {}, record.title), el('span', {}, `${record.id} · ${record.targetLabel || appName(record.appId)}`), pill(record.status),
  ], () => onSelect(record), false, { class: 'case-row', 'aria-pressed': String(record.id === state.selectedCase) })));
}

function casePortal() {
  const record = state.cases.find(record => record.id === state.selectedCase) || state.cases[0];
  const followup = el('textarea', { id: 'followup', placeholder: '追加で分かったことを入力' });
  const detail = card(p(record.id, 'step'), el('h2', {}, record.title), pill(record.status), el('div', { class: 'actions' }),
    messageList(record), el('div', { class: 'field' }, el('label', { for: 'followup' }, '追加の情報'), followup),
    actions(button('送信する', () => {
      if (!followup.value.trim()) { followup.focus(); return; }
      record.messages.push({ role: 'student', text: followup.value.trim() }); record.status = '追加情報あり'; render(true);
    }, true), button('解決した', () => { record.status = '解決確認済み'; render(true); }),
    button('まだ解決しない', () => { record.status = '再調査待ち'; render(true); })));
  return el('div', { class: 'layout' }, caseList(record => { state.selectedCase = record.id; render(true); }), detail);
}

function adminPage() {
  const record = state.cases.find(record => record.id === state.selectedCase) || state.cases[0];
  const draft = state.replyDrafts[record.id] || '';
  const reply = el('textarea', { id: 'reply', value: draft, placeholder: '生徒に示す回答だけを入力', on: { input: event => {
    state.replyDrafts[record.id] = event.target.value; state.replyPreview = null;
    const confirm = document.querySelector('#confirm-reply'); if (confirm) confirm.disabled = true;
  } } });
  const detail = card(p(record.id, 'step'), el('h2', {}, record.title), pill(record.status), el('div', { class: 'actions' }),
    messageList(record),
    el('details', {}, el('summary', {}, '内部メモ（生徒には表示しない）'), record.internal.map(note => p(note)),
      button('教員判断待ちにする', () => { record.status = '教員判断待ち'; record.internal.push('教員の判断を待つ状態の表示例です。'); render(); })),
    el('div', { class: 'field' }, el('label', { for: 'reply' }, '生徒向けの回答案'), reply),
    p('自動回答は採用済み資料の範囲に限ります。資料外の判断や修正は教員の確認へ進めます。', 'muted'),
    actions(button('生徒向け表示を確認', () => { state.replyPreview = { caseId: record.id, text: state.replyDrafts[record.id] || '' }; render(); }, true)));
  const preview = state.replyPreview;
  if (preview?.caseId === record.id) detail.append(el('div', { class: 'note' }, el('h3', {}, '回答の表示確認'), p(preview.text || '回答を入力してください。'),
    button('返信を確定する（試作）', () => {
      if (state.replyPreview !== preview || state.selectedCase !== record.id || state.replyDrafts[record.id] !== preview.text || !preview.text.trim()) return;
      record.messages.push({ role: 'desk', text: preview.text.trim() }); record.status = '再確認待ち'; state.replyDrafts[record.id] = ''; state.replyPreview = null; render(true);
    }, true, { id: 'confirm-reply', disabled: !preview.text.trim() })));
  return [intro('相談を確認する', '相談の内容や回答案を確認できます。'),
    el('div', { class: 'layout' }, el('div', { class: 'stack' }, caseList(record => { state.selectedCase = record.id; state.replyPreview = null; render(true); }),
      card(el('h2', {}, '公開用資料の確認'), p('Webへの配信と自動回答への採用を別に管理します。'),
        el('table', {}, el('tbody', {}, el('tr', {}, el('th', {}, '資料'), el('td', {}, '確認用原稿とサンプル')), el('tr', {}, el('th', {}, 'Web配信'), el('td', {}, '試作専用ページで確認')), el('tr', {}, el('th', {}, '自動回答'), el('td', {}, '未採用')))))), detail)];
}

const operationGroups = {
  htmleditor: [
    ['実習を始める・接続する', 'start account folder get'],
    ['ファイルを開く・保存する', 'open save restore'],
    ['表示・プレビュー・ヒント', 'display preview hints'],
    ['提出する・受領を確認する', 'submit receipt'],
  ],
  pythoneditor: [
    ['問題を選ぶ・コードを書く', 'select-question edit-code'],
    ['実行する・エラーを確認する', 'run input stop input-values find-error advice-status'],
    ['確認問題・表示・ヘルプ', 'confirmation record-answer view help ratings'],
    ['保存する・続きから始める', 'output-files save-file save-browser restore-browser open-file finish'],
    ['学校機能・試用提出', 'trial-connect cloud-save cloud-restore cloud-conflict trial-submit trial-result'],
  ],
  logic: [
    ['回路を作る・編集する', 'start parts wires selection template'],
    ['信号と真理値表を確認する', 'probe diagnostics truth practice'],
    ['表示・ヘルプ', 'view help'],
    ['文書を切り替える・保存する', 'tabs rename save-browser save-file autosave open close delete-saved export'],
  ],
  graph: [
    ['グラフや図形を描く', 'start curves points-tangents segments regions curve-regions parameters'],
    ['見た目・軸・表示を変える', 'format multiple labels axis-format axis-settings view controls'],
    ['数表・データ分析', 'table column-types calculated-columns regression statistics charts scatter-matrix chart-rows'],
    ['作品を開く・保存する', 'templates custom-template documents save restore local-autosave import'],
    ['画像・CSV・印刷', 'export-image export-csv print'],
  ],
  illustslide: [
    ['作品を始める・保存する', 'open-help new-work work-tabs save-browser save-file auto-save-file open-browser open-file'],
    ['図形・文字・画像を編集する', 'add-shape select-transform path combine arrange style text outline connector image parts'],
    ['ページ・レイヤー・表示', 'board pages layers display'],
    ['動き・発表・書き出し', 'animation preview notes-skip present presenter register-asset export'],
  ],
  flowchart: [
    ['図を作る・つなぐ', 'start place text connect route insert flow-branch activity activity-set transitions'],
    ['形・書式・配置を整える', 'shape format match-size copy-style align stacking edit-history group lock'],
    ['保存・部品・書き出し', 'save-browser save-file open file-autosave parts parts-manage parts-save export-image print'],
    ['経路の確認・表示・ヘルプ', 'trace inspect problem display help'],
  ],
  'worksheet-submission': [
    ['提出の準備・提出方法', 'choose-method prepare-photos submit-phone submit-mac submit-pair open-school-account'],
    ['提出後の確認・困ったとき', 'refresh-status wait-for-record open-details use-existing-request'],
  ],
  'google-drive': [['ログイン・ファイルを開く', 'drive-account drive-find drive-open'], ['アップロードする・確認する', 'drive-upload drive-check-upload']],
  classroom: [['クラス・課題を確認する', 'class-account class-find-class class-find-task'], ['提出する・提出状況を見る', 'class-submit class-check-status class-external']],
};

const finalOperations = [
  ['課題の確認・作品の準備', 'final-assignment final-folder final-template'],
  ['編集・保存・表示', 'final-edit final-save final-preview final-display final-restore'],
  ['提出方法を確認', 'final-submit'],
];
const courseOperations = [
  ['単元を選ぶ・学校アカウントに接続する', 'select-question trial-connect'],
  ['例文を試す・コードを実行する', 'example run input find-error'],
  ['保存する・続きから始める', 'save-browser cloud-restore save-file'],
  ['演習を提出する・確認テストを受ける', 'trial-submit trial-result quiz'],
  ['調べる・相談する', 'help'],
];
const groupsFor = id => isFinalHelp(id) ? finalOperations
  : isCourseHelp(id) ? courseOperations : operationGroups[id] || [];

function showOperationList() {
  if (state.publicMode !== 'browse') {
    state.browseStarted = false;
    state.browseCategory = '';
  }
  state.publicMode = 'browse';
  state.browseItem = null;
  render(true);
}

function browseHistoryPanel(appId) {
  const rows = [];
  if (state.browseStarted) rows.push({ question: homeQuestion, answer: browseAnswer, change: startNewHelp });
  if (state.browseCategory) rows.push({
    question: browseCategoryQuestion,
    answer: state.browseCategory,
    change: () => { state.browseCategory = ''; showOperationList(); },
  });
  if (state.browseItem?.chosen) rows.push({
    question: browseOperationQuestion,
    answer: guideFor(appId).operations[state.browseItem.itemId].title,
    change: showOperationList,
  });
  return historyPanel(rows, '選んだ操作');
}

function browsePanel(target) {
  if (target.kind === 'course') return state.browseFaq ? faqPanel(state.browseFaq) : faqIndex(target);
  const history = browseHistoryPanel(target.id);
  if (state.browseItem) return el('div', { class: 'stack' }, history, operationPanel(target, state.browseItem, false));
  const guideOperations = draftGuides[target.id]?.operations || {};
  const operations = embedding
    ? Object.fromEntries([...embedding.operationIds].map(id => [id, guideOperations[id]]))
    : guideOperations;
  const groups = groupsFor(target.id).map(([label, keys]) => ({
    label, ids: keys.split(' ').map(id => 'op-' + id).filter(id => Object.hasOwn(operations, id)),
  })).filter(group => group.ids.length);
  const ids = Object.keys(operations);
  if (!ids.length) return focusPanel(p('この対象の操作説明は準備中です。', 'desk-bubble'));
  const other = ids.filter(id => !groups.some(group => group.ids.includes(id)));
  if (other.length && groups.length) groups.push({ label: 'その他の操作', ids: other });

  const group = groups.find(item => item.label === state.browseCategory);
  const active = group?.ids || (state.browseCategory === allOperations || !groups.length ? ids : null);
  const options = active
    ? active.map(id => button(operations[id].title, () => openArticle(target.id, id)))
    : [...groups.map(item => item.label), allOperations].map(label => button(label, () => {
      state.browseCategory = label;
      render(true, browseHistoryPanel(target.id));
    }));
  const guide = guideFor(target.id);
  return el('div', { class: 'stack' }, history,
    el('section', { class: 'desk-browse-turn', 'aria-labelledby': 'desk-browse-question' },
      focusPanel(el('h2', { class: 'desk-bubble', id: 'desk-browse-question' }, active ? browseOperationQuestion : browseCategoryQuestion)),
      choiceGroup(el('div', { class: 'choices' }, options)),
      active ? null : el('div', { class: 'desk-browse-notes' }, guidePrerequisites(guide), guideReferences(guide))));
}

function isSafari() {
  const userAgent = globalThis.navigator?.userAgent || '';
  return /Version\/[\d.]+.*Safari\//.test(userAgent) && !/(Chrome|Chromium|CriOS|FxiOS|Edg|OPiOS|Android)/.test(userAgent);
}

function openSchoolPage(url) {
  state.schoolUrl = url;
  render(true);
}

function schoolConsultationLink(url) {
  return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'school-link',
    on: { click: event => {
      if (!event.isTrusted || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (embedConnection?.openConsultation(url, event.currentTarget)) event.preventDefault();
    } } }, '相談へ進む');
}

function schoolAccessPanel(url = state.schoolUrl, inConversation = false) {
  const panel = focusPanel(inConversation
    ? el('section', { class: 'guide-consultation', 'aria-label': '相談の案内' })
    : card());
  const heading = inConversation ? 'h3' : embedded ? 'h2' : 'h1';
  const back = inConversation ? null : button('ヘルプに戻る', () => { state.schoolUrl = ''; render(true); });
  const consultationAvailable = embedConnection?.consultationAvailable;
  if (!isSafari()) {
    append(panel, el(heading, {}, '学校用の相談画面を開く'),
      p(consultationAvailable ? '学校アカウントで相談フォームを開きます。' : '学校アカウントで相談画面を別タブに開きます。'),
      actions(schoolConsultationLink(url), back));
    return panel;
  }
  const input = el('input', { id: 'school-access-url', type: 'url', readonly: true, value: url });
  const status = el('p', { class: 'copy-status', role: 'status' });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'URLをコピーしました。Chromeのアドレスバーに貼り付けてください。';
    } catch {
      input.focus();
      input.select();
      status.textContent = 'URLを選択しました。コピーしてChromeに貼り付けてください。';
    }
  };
  const copyControls = [
    p('URLをコピーしてChromeのアドレスバーに貼り付け、学校アカウントで開いてください。'),
    el('div', { class: 'field' }, el('label', { for: 'school-access-url' }, '学校用画面のURL'), input),
    actions(button('URLをコピー', copy, true), consultationAvailable ? null : back), status];
  if (consultationAvailable) {
    append(panel, el(heading, {}, '学校用の相談画面を開く'), actions(schoolConsultationLink(url), back),
      el('details', { class: 'operation-notes' }, el('summary', {}, '学校用の画面をChromeで開く'), copyControls));
  } else append(panel, el(heading, {}, '学校用の画面をChromeで開く'), copyControls);
  return panel;
}

if (embedded) {
  if (embedding) {
    setPublicTarget('app:' + request.appId);
    render();
  }
  embedConnection = connectEmbed(request, Boolean(embedding));
} else {
  if (state.view === 'public') applyPublicLocation(location.href);
  mountDisplayControls(document, window);
  window.addEventListener('popstate', () => {
    const view = new URL(location.href).searchParams.get('view');
    state.view = LIVE_DESK ? 'public' : ['public', 'student', 'admin'].includes(view) ? view : 'public';
    if (state.view === 'public') {
      state.schoolUrl = '';
      applyPublicLocation(location.href, true);
    }
    render(true);
  });
  render();
}
