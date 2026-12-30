import { previousExerciseSet, hasPreviousExerciseSet, productionTestExerciseRevision, productionTestLessonPage, productionTestLocation,
  productionTestPage, productionTestTabs, productionTestUnitGroups, productionTestUnits, restoreProductionTestLocation } from './production-test.mjs?v=course-checks-1231';
import { CourseActivities, lessonReviewParent } from './course-activities.mjs?v=study-1228';
import { courseStepId, referenceParent, createCourseStepBadge } from './course-lesson.mjs?v=course-checks-1231';
import { questionKey } from './core.mjs';

const $ = id => document.getElementById(id);
const labels = { lesson: '解説・例文練習', exercises: '演習問題', quiz: '確認テスト' };
const listTitles = { lesson: 'ステップ一覧', exercises: '問題一覧', quiz: '確認テスト' };
const exerciseTitle = id => ({ a: 'A 基本問題', b: 'B 応用問題', c: 'C 発展・復習' })[id.at(-1)];
const quizPoints = score => score.score + '/' + score.maxScore + '点';
const matchesQuestion = (q, target) => (!target.question || q.questionId === target.question) &&
  (!target.version || q.version === target.version);

// 配付された例題の表示位置。採点・提出用の設問一覧は変更しない。
const exercisePlacement = new Map([
  ['py23-4', { after: 'py23b_2-02' }],
  ['py24-2', { after: 'py24a_1-03' }],
  ['py25-2', { after: 'py25b_4-01' }],
  ['py31-2', { before: 'py31b_3-01' }],
  ['py44-2', { after: 'py44a_2-01' }]
]);

export function isLegacyColabGrade(grade, now = Date.now()) {
  if (!Number.isInteger(grade) || grade < 4 || grade > 6) return false;
  const japanDate = new Date(now + 9 * 60 * 60 * 1000);
  const schoolYear = japanDate.getUTCFullYear() - Number(japanDate.getUTCMonth() < 3);
  const highSchoolEntryYear = schoolYear - (grade - 4);
  // 2026年度の高1〜高3が卒業するまで、進級後も同じ生徒に案内する。
  return highSchoolEntryYear >= 2024 && highSchoolEntryYear <= 2026;
}

// 配付先はサイトの公開メニューと共通。リンクがない単元のファイルIDは推測しない。
export function legacyLinks(page, id) {
  if (!page || page.release !== true || page.id !== id || page.fileName !== id + '.html') return [];
  const links = [{ label:'旧教材ページ', href:'../../' + page.fileName }];
  for (const [field, label] of [['practiceFile','旧版Colabのノートブック'], ['questionFile','旧版Colabの演習問題']]) {
    if (!Array.isArray(page[field])) continue;
    for (const item of page[field]) {
      if (item?.release !== true || !item.id?.startsWith(id) || !/\.ipynb$/i.test(item.fileName)) continue;
      let url;
      try { url = new URL(item.url); } catch { continue; }
      if (url.origin !== 'https://script.google.com' || url.searchParams.get('type') !== 'file' ||
          url.searchParams.get('target') !== item.id) continue;
      links.push({ label:label + (field === 'questionFile' ? item.id.slice(id.length).toUpperCase() : ''), href:url.href });
    }
  }
  return links;
}

function setupUnitMenu(unit, closeNarrowList) {
  const field = $('course-unit-field'), trigger = $('course-unit'), menu = $('course-unit-menu');
  $('course-unit-title').textContent = unit.title;
  trigger.setAttribute('aria-label', '単元を選ぶ（' + unit.title + '）');
  trigger.title = unit.title;
  const links = [$('course-view-unit'), $('course-view-editor')];
  for (const [prefix, groupTitle] of productionTestUnitGroups) {
    const group = document.createElement('section');
    const heading = document.createElement('h2'), list = document.createElement('ul');
    heading.id = 'course-unit-group-' + prefix;
    heading.textContent = groupTitle;
    group.setAttribute('aria-labelledby', heading.id);
    for (const item of productionTestUnits.filter(item => item.id.startsWith(prefix))) {
      const row = document.createElement('li'), link = document.createElement('a');
      link.textContent = item.title;
      link.dataset.lessonPage = productionTestLessonPage(item);
      link.dataset.editorPage = productionTestPage(item);
      link.href = link.dataset.editorPage;
      if (item.id === unit.id) link.setAttribute('aria-current', 'page');
      row.append(link);
      list.append(row);
      links.push(link);
    }
    group.append(heading, list);
    menu.append(group);
  }
  const current = links.find(link => link.hasAttribute('aria-current'));
  const place = () => {
    if (!field.open) return;
    const left = trigger.getBoundingClientRect().left - $('topbar').getBoundingClientRect().left;
    menu.style.setProperty('--course-unit-start', left + 'px');
  };
  const close = () => { field.open = false; trigger.focus({ preventScroll: true }); };
  field.addEventListener('toggle', () => {
    if (!field.open) return;
    closeNarrowList();
    place();
    const item = current?.getBoundingClientRect(), bounds = menu.getBoundingClientRect();
    if (item && (item.top < bounds.top || item.bottom > bounds.bottom))
      menu.scrollTop += item.top - bounds.top - (menu.clientHeight - item.height) / 2;
  });
  field.addEventListener('focusout', event => {
    if (event.relatedTarget && !field.contains(event.relatedTarget)) field.open = false;
  });
  menu.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link === current) event.preventDefault();
    close();
  });
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape' && field.open) {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    const { key } = event;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
    if (!field.open && (key === 'Home' || key === 'End')) return;
    event.preventDefault();
    if (!field.open) trigger.click();
    const visible = links.filter(link => link.getClientRects().length);
    const index = visible.indexOf(event.target);
    const next = key === 'Home' ? visible[0] : key === 'End' ? visible.at(-1) : index < 0 ? current :
      visible[(index + (key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length];
    next?.focus();
  });
  field.hidden = false;
  return place;
}

function setupStepTools(hideTooltip) {
  const heading = $('course-question-work-row'), toggle = $('course-step-tools-toggle'), tools = $('course-step-tools');
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  const setOpen = open => toggle.setAttribute('aria-expanded', String(open));
  const close = () => {
    if (!isOpen()) return;
    if (tools.contains(document.activeElement) && toggle.offsetWidth) toggle.focus({ preventScroll: true });
    setOpen(false);
  };
  toggle.addEventListener('click', () => {
    toggle.focus({ preventScroll: true });
    setOpen(!isOpen());
    if (isOpen()) hideTooltip?.();
  });
  heading.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !isOpen()) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  document.addEventListener('click', event => {
    // 版の履歴を閉じたとき、パネル内の元のボタンへ戻れるようにしておく。
    if (!heading.contains(event.target) && !event.target.closest('dialog')) close();
  });
  new ResizeObserver(() => {
    if (!toggle.offsetWidth) setOpen(false);
    else if (tools.contains(document.activeElement)) setOpen(true);
  }).observe(toggle);
  return close;
}

export class ProductionCourse {
  constructor(unit, host, { legacyExercises = false } = {}) {
    this.unit = unit;
    this.host = host;
    this.activities = new CourseActivities(this);
    this.lessonId = 'demo-' + unit.id;
    this.legacyExercises = !!productionTestExerciseRevision(unit.id) && legacyExercises;
    this.lessonPage = productionTestLessonPage(unit);
    this.narrow = matchMedia('(max-width: 830px)');
    this.tab = 'lesson';
    this.view = 'notice';
    this.tabs = this.makeTabs();
    this.closeStepTools = setupStepTools(host.hideTooltip);
    document.body.dataset.productionCourse = '';
    const home = $('editor-home'), title = $('editor-title');
    title.textContent = 'Python講座';
    home.href = '../../py00.html';
    home.setAttribute('aria-label', 'Python講座トップ');
    home.dataset.tip = 'Python講座トップ';
    home.append(title);
    document.title = unit.title + ' | Python講座（本番前検証）';
    if (this.legacyExercises) {
      const edition = $('course-exercise-edition');
      $('editor-header').append(edition);
      $('course-exercise-edition-label').hidden = false;
      $('course-exercise-edition-link').textContent = '新版を開く';
      edition.hidden = false;
    }
    $('course-content').setAttribute('role', 'tabpanel');
    const submit = $('formal-submit');
    submit.classList.remove('toolbar-action');
    $('course-exercise-submit').append(submit);
    $('course-example-navigation').append($('py21-demo-next'));
    const schoolActions = $('cloud-connect').parentElement;
    schoolActions.setAttribute('aria-label', '学校アカウント');
    const progress = $('course-progress-open');
    progress.before(schoolActions);
    progress.hidden = false;
    const help = $('help-button');
    help.classList.add('toolbar-icon');
    progress.after(help);
    const settings = $('settings-menu').querySelector('summary');
    settings.setAttribute('aria-label', '表示設定');
    settings.title = '表示設定';

    const placeUnitMenu = setupUnitMenu(unit, () => this.closeNarrowList());
    this.setupUnitPage();
    $('course-navigation').hidden = false;
    $('course-list-heading').hidden = false;
    const header = $('editor-header');
    const unitTitle = $('course-unit-title'), currentUnit = $('course-current-unit');
    currentUnit.textContent = unit.title;
    const showCurrentUnit = () => { currentUnit.hidden = unitTitle.scrollWidth <= unitTitle.clientWidth + 1; };
    const headerSize = new ResizeObserver(() => {
      showCurrentUnit();
      document.body.style.setProperty('--course-header-height', header.getBoundingClientRect().height + 'px');
      document.body.style.setProperty('--course-topbar-height', $('topbar').getBoundingClientRect().height + 'px');
      placeUnitMenu();
      this.renderTabOverflow();
      this.revealCurrentTab();
    });
    headerSize.observe(unitTitle);
    headerSize.observe(header);
    document.addEventListener('joho:display-settings-change', () => requestAnimationFrame(showCurrentUnit));
    document.fonts?.ready.then(showCurrentUnit);
    headerSize.observe($('topbar'));
    headerSize.observe($('course-tab-strip'));

    const tablist = $('course-tabs');
    this.tabScrollButtons = [$('course-scroll-tabs-left'), $('course-scroll-tabs-right')];
    for (const [index, button] of this.tabScrollButtons.entries()) {
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') === 'true') return;
        tablist.scrollLeft += (index === 0 ? -1 : 1) * tablist.clientWidth * .8;
        this.renderTabOverflow();
      });
    }
    const compact = matchMedia('(max-width: 480px)');
    const labelTabs = () => {
      for (const button of this.tabs) {
        if (button.dataset.tab !== 'quiz') continue;
        const title = button.getAttribute('aria-label');
        $(button.id + '-label').textContent = compact.matches ? title.replace(/^確認/, '') : title;
      }
      this.renderTabOverflow();
      this.revealCurrentTab();
    };
    compact.addEventListener('change', labelTabs);
    labelTabs();
    tablist.addEventListener('scroll', () => this.renderTabOverflow(), { passive: true });
    tablist.addEventListener('keydown', event => this.moveTabFocus(event));
    tablist.addEventListener('focusout', event => {
      if (tablist.contains(event.relatedTarget)) return;
      for (const button of this.tabs) button.tabIndex = button.getAttribute('aria-selected') === 'true' ? 0 : -1;
    });
    const list = $('question-nav'), listToggle = $('course-list-toggle');
    listToggle.addEventListener('click', () => this.setListOpen(true, { focus: true }));
    $('course-list-close').addEventListener('click', () => this.setListOpen(false, { focus: true }));
    this.setListOpen(!this.narrow.matches);
    this.narrow.addEventListener('change', event => this.setListOpen(!event.matches));
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !this.narrow.matches || list.hidden ||
          document.body.hasAttribute('data-trial-locked') || document.querySelector('dialog[open]')) return;
      this.setListOpen(false, { focus: true });
    });
    document.addEventListener('click', event => {
      if (this.narrow.matches && !list.hidden && !list.contains(event.target) && !listToggle.contains(event.target)) {
        this.setListOpen(false);
      }
    });
    const connect = $('cloud-connect');
    const copyConnectStatus = () => {
      $('course-connect').disabled = connect.disabled;
      $('course-connect').textContent = $('cloud-connect-label').textContent;
      $('import-connect').disabled = connect.disabled;
    };
    $('course-connect').addEventListener('click', () => connect.click());
    const connectionObserver = new MutationObserver(copyConnectStatus);
    connectionObserver.observe(connect, { attributes: true, attributeFilter: ['disabled'] });
    connectionObserver.observe($('cloud-connect-label'), { childList: true, characterData: true, subtree: true });
    copyConnectStatus();
    progress.addEventListener('click', () => this.openProgress());
    $('course-legacy-colab').addEventListener('toggle', event => {
      if (event.currentTarget.open && this.canShowLegacyColab()) this.loadLegacyLinks();
    });
  }

  setupUnitPage() {
    const field = $('course-unit-field'), trigger = $('course-unit');
    this.setUnitPage(document.body.hasAttribute('data-course-unit-page'));
    this.updatePageLinks(restoreProductionTestLocation(location.href, history.state));
    for (const [id, showUnitPage] of [['course-view-unit', true], ['course-view-editor', false]]) {
      $(id).addEventListener('click', event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        const url = new URL(event.currentTarget.href);
        field.open = false;
        this.setUnitPage(showUnitPage);
        // 同じ単元の表示だけを切り替え、編集中のコードや開いている相談を引き継ぐ。
        this.showLocation(url);
        trigger.focus({ preventScroll: true });
      });
    }
  }

  setUnitPage(visible) {
    this.unitPage = visible;
    document.body.toggleAttribute('data-course-unit-page', visible);
    $('course-view-unit').hidden = visible;
    $('course-view-editor').hidden = !visible;
    for (const link of document.querySelectorAll('#course-unit-menu [data-lesson-page], .p47-overview [data-lesson-page]')) {
      link.href = visible ? link.dataset.lessonPage : link.dataset.editorPage;
    }
  }

  get canEdit() { return this.view === 'question'; }
  get lesson() { return this.host.sets().find(set => set.setId === this.lessonId); }
  get exercises() { return this.unit.exercises.map(id => this.host.sets().find(set => set.setId === id)).filter(Boolean); }

  get practiceExerciseSet() {
    const sets = this.exercises;
    const standardSet = sets.find(set => !set.setId.endsWith('c'));
    if (standardSet) return standardSet;
    if (sets.length && this.unit.exercises.every(id => id.endsWith('c'))) return sets[0];
    // 既存の演習セットがない単元も、配付された例題は演習タブで開ける。
    if (!this.unit.exercises.length && this.activities.items().some(item => item.kind === 'exercise')) {
      return { setId: 'practice-' + this.unit.id, questions: [] };
    }
  }

  get exerciseLists() {
    const sets = this.exercises, practiceSet = this.practiceExerciseSet;
    return practiceSet && !sets.some(set => set.setId === practiceSet.setId) ? [...sets, practiceSet] : sets;
  }

  extraSteps(set) {
    const lesson = set.setId === this.lessonId;
    const extras = [];
    for (const activity of this.activities.items()) {
      if (activity.kind !== (lesson ? 'example' : 'exercise')) continue;
      const location = lesson ? { after: activity.afterId } : exercisePlacement.get(activity.id);
      const anchor = location?.before || location?.after;
      if (!lesson) {
        // 対応する設問が未配付なら、従来どおり開けるセットの末尾に置く。
        const owner = this.exercises.find(s => s.questions.some(q => q.questionId === anchor));
        if (set.setId !== (owner ?? this.practiceExerciseSet)?.setId) continue;
      }
      // 同じ設問の複数の版があるときも、例題は一度だけ表示する。
      const parent = location?.before
        ? set.questions.find(q => q.questionId === anchor)
        : set.questions.findLast(q => q.questionId === anchor);
      if (lesson && !parent) continue;
      extras.push({ questionId: 'practice-' + activity.id, title: activity.title, activity,
        parent, before: !!location?.before });
    }
    return extras;
  }

  // 左の一覧・進捗一覧・前後移動で同じ順序を使う。
  insertExamples(items, extras, questionOf = item => item) {
    if (!extras.length) return items;
    return items.flatMap(item => {
      const related = extras.filter(extra => questionOf(extra).parent === questionOf(item));
      return [...related.filter(extra => questionOf(extra).before), item,
        ...related.filter(extra => !questionOf(extra).before)];
    });
  }

  steps(set, { includeReferences = false } = {}) {
    if (!set) return [];
    const extras = this.extraSteps(set);
    const questions = set.setId === this.lessonId && !includeReferences
      ? set.questions.filter(q => !referenceParent(q.questionId)) : set.questions;
    return [...this.insertExamples(questions, extras), ...extras.filter(q => !q.parent)];
  }

  makeTabs() {
    const exercises = this.unit.exercises.filter(id => !this.legacyExercises || hasPreviousExerciseSet(id));
    const groups = this.unit.difficulty === 'extension' && !exercises.length && !this.unit.quizzes.length
      ? { lesson: [] }
      : { lesson: [], exercises, quiz: this.unit.quizzes };
    const tabs = Object.entries(groups).filter(([tab, ids]) => tab !== 'quiz' || ids.length).flatMap(([tab, sets]) => (sets.length ? sets : ['']).map((setId, index) => {
      const button = document.createElement('button');
      const variant = setId.match(/[abc]$/)?.[0].toUpperCase() ?? String(index + 1);
      button.type = 'button';
      button.id = 'course-tab-' + tab + (sets.length > 1 ? '-' + setId : '');
      button.dataset.tab = tab;
      button.dataset.set = setId;
      button.textContent = labels[tab] + (sets.length > 1 || tab === 'exercises' && variant === 'C' ? variant : '');
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', 'course-content');
      if (setId) {
        const label = document.createElement('span');
        label.id = button.id + '-label';
        label.textContent = button.textContent;
        const score = document.createElement('small');
        score.id = button.id + '-score';
        score.className = 'course-tab-score';
        score.hidden = true;
        if (tab === 'quiz') button.setAttribute('aria-label', label.textContent);
        else button.setAttribute('aria-labelledby', label.id);
        button.setAttribute('aria-describedby', score.id);
        button.replaceChildren(label, score);
      }
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-selected') === 'true') return;
        this.open(tab, tab === 'quiz' ? { quiz: setId } : { set: setId });
      });
      return button;
    }));
    $('course-tabs').replaceChildren(...tabs);
    return tabs;
  }

  renderTabScores() {
    const exerciseScores = new Map(this.exercises.map(set => {
      const rating = this.host.exerciseRating(set);
      return [set.setId, rating?.total > 0 && !rating.example ? (rating.earned ? '★' : '☆') + rating.earned + '/' + rating.total : ''];
    }));
    if (this.view === 'quiz') this.activities.renderReviews(this.tab, this.view);
    const quizScores = new Map(this.host.quizzes().map(({ id, score }) =>
      [id, score ? quizPoints(score) : '']));
    let updated = false;
    for (const button of this.tabs) {
      const badge = button.querySelector('.course-tab-score');
      if (!badge) continue;
      const scores = button.dataset.tab === 'exercises' ? exerciseScores : quizScores;
      const text = scores.get(button.dataset.set) ?? '';
      if (badge.textContent === text) continue;
      badge.textContent = text;
      badge.title = text && button.dataset.tab === 'exercises' ? 'コード条件の達成数 ' + text : '';
      badge.hidden = !text;
      updated = true;
    }
    if (updated) {
      this.renderTabOverflow();
      this.revealCurrentTab();
    }
  }

  start(request, tab, quiz) {
    const linked = request.set || request.question || request.version;
    const linksToExercise = this.unit.exercises.includes(request.set) || request.set === 'practice-' + this.unit.id ||
      (this.unit.id === 'py51' && request.set === 'py51c') ||
      (!request.set && request.question && !lessonReviewParent(this.unit.id, request.question) &&
        !this.steps(this.lesson, { includeReferences: true }).some(q => q.questionId === courseStepId(request.question)));
    const remembered = this.host.position('tab')?.tab;
    let initial = 'lesson';
    if (productionTestTabs.includes(tab)) initial = tab;
    else if (quiz) initial = 'quiz';
    else if (linksToExercise) initial = 'exercises';
    else if (!linked && productionTestTabs.includes(remembered)) initial = remembered;
    this.open(initial, { ...request, quiz });
  }

  resume() {
    this.open(this.tab, this.pending);
  }

  moveTabFocus(event) {
    const tabs = this.tabs;
    const current = tabs.indexOf(event.target);
    if (current < 0) return;
    const last = tabs.length - 1;
    const index = { ArrowLeft: current === 0 ? last : current - 1, ArrowRight: current === last ? 0 : current + 1, Home: 0, End: last }[event.key];
    if (!Number.isInteger(index)) return;
    event.preventDefault();
    for (const [i, button] of tabs.entries()) button.tabIndex = i === index ? 0 : -1;
    tabs[index].focus({ preventScroll: true });
    this.revealTab(tabs[index]);
  }

  revealTab(button) {
    const tablist = $('course-tabs');
    const visible = tablist.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    if (bounds.left < visible.left) tablist.scrollLeft += Math.floor(bounds.left - visible.left);
    else if (bounds.right > visible.right) tablist.scrollLeft += Math.ceil(bounds.right - visible.right);
  }

  renderTabOverflow() {
    const tablist = $('course-tabs');
    const first = this.tabs[0].getBoundingClientRect();
    const last = this.tabs.at(-1).getBoundingClientRect();
    const overflow = last.right - first.left > $('course-tab-strip').clientWidth + 1;
    const buttons = this.tabScrollButtons;
    if (!overflow && buttons.includes(document.activeElement)) {
      this.tabs.find(button => button.getAttribute('aria-selected') === 'true')?.focus({ preventScroll: true });
    }
    for (const button of buttons) button.hidden = !overflow;
    if (!overflow) return;
    const available = [tablist.scrollLeft > 1, tablist.scrollLeft + tablist.clientWidth < tablist.scrollWidth - 1];
    for (const [index, button] of buttons.entries()) {
      button.setAttribute('aria-disabled', String(!available[index]));
      button.tabIndex = available[index] ? 0 : -1;
    }
  }

  revealCurrentTab() {
    const active = this.tabs.includes(document.activeElement)
      ? document.activeElement : this.tabs.find(button => button.getAttribute('aria-selected') === 'true');
    if (active) this.revealTab(active);
  }

  setListOpen(open, { focus = false } = {}) {
    const list = $('question-nav'), toggle = $('course-list-toggle');
    const active = document.activeElement;
    const moveFocus = focus || (open ? active === toggle : list.contains(active));
    list.hidden = !open;
    toggle.hidden = open;
    toggle.setAttribute('aria-expanded', String(open));
    $('course-content').classList.toggle('nav-hidden', !open);
    if (moveFocus) (open ? $('course-list-title') : toggle).focus({ preventScroll: true });
  }

  closeNarrowList() { if (this.narrow.matches) this.setListOpen(false); }

  open(tab, target = {}) {
    this.closeNarrowList();
    if (!this.tabs.some(button => button.dataset.tab === tab)) tab = 'lesson';
    if (tab === 'lesson' && target.question) target = { ...target, question: courseStepId(target.question) };
    if (tab === 'quiz') {
      const quizzes = this.host.quizzes();
      const saved = this.host.position('quiz')?.quiz;
      const quiz = quizzes.find(item => item.id === (target.quiz || saved)) || (!target.quiz && quizzes[0]);
      if (quiz) {
        if (this.canEdit) this.host.leaveQuestion();
        this.pending = undefined;
        this.show(tab, 'quiz', quiz.id);
        this.host.position('quiz', { quiz: quiz.id });
        this.updateURL({ quiz: quiz.id });
        this.host.openQuiz(quiz.id, value => this.host.position('quiz.' + quiz.id, value));
        return;
      }
    } else {
      const sets = tab === 'lesson' ? [this.lesson].filter(Boolean) : this.exerciseLists;
      const remembered = this.host.position(tab) || this.host.position();
      const wanted = target.set || (!target.question && remembered?.set);
      // 移動前のリンク・前回位置も例題IDで解決する。セットを明示したタブ操作は優先する。
      const requested = target.question || (target.set ? undefined : remembered?.question);
      if (tab === 'exercises' && this.unit.id === 'py51' && (wanted === 'py51c' || requested === 'py51c_1-01')) {
        const active = sets.find(set => set.setId === 'py51a');
        if (active?.questions.length) {
          const position = this.host.position(active.setId);
          this.host.openQuestion(active, active.questions.find(q => q.questionId === position?.question) || active.questions[0]);
          this.host.notice('以前の演習問題Cの下書きと採点・提出記録は「進捗一覧」から確認できます。', 'info');
          return;
        }
      }
      // 旧リンクと保存済みの再開位置に限り、配付済みの移設先へ。Aタブの明示選択は優先する。
      if (tab === 'exercises' && ['py32', 'py42'].includes(this.unit.id) && requested) {
        const position = target.question ? target : remembered;
        for (const set of sets) {
          const moved = set.questions.find(q => matchesQuestion(q, position));
          const previous = moved && previousExerciseSet(moved);
          if (previous && (!wanted || wanted === previous)) {
            this.host.openQuestion(set, moved);
            return;
          }
        }
      }
      // 旧例題へのリンクや再開位置は、演習Cが配付された場合だけ新しい設問へ案内する。
      if (tab === 'exercises' && ['py24', 'py25'].includes(this.unit.id) && requested === 'practice-' + this.unit.id + '-2') {
        const set = sets.find(item => item.setId === this.unit.id + 'c');
        const question = set?.questions.find(q => q.questionId === set.setId + '_1-01');
        if (question) {
          this.host.openQuestion(set, question);
          return;
        }
      }
      if (tab === 'exercises' && this.unit.id === 'py31' && requested === 'practice-py31-2') {
        const set = sets.find(item => item.setId === 'py31b');
        const question = set?.questions.find(q => q.questionId === 'py31b_3-count');
        if (question) {
          this.host.openQuestion(set, question);
          return;
        }
      }
      const practiceSet = tab === 'exercises' && requested?.startsWith('practice-') &&
        sets.find(item => this.extraSteps(item).some(step => step.questionId === requested));
      const set = practiceSet || sets.find(item => item.setId === wanted) ||
        (!target.set && sets.find(item => target.question && this.steps(item).some(q => q.questionId === target.question))) ||
        (!target.set && sets[0]);
      if (set) {
        const position = practiceSet ? { question: requested } : target.question || target.version ? target :
          this.host.position(set.setId) || (remembered?.set === set.setId ? remembered : {});
        const steps = this.steps(set, { includeReferences: true });
        const resolved = tab === 'lesson' ? { ...position, question: courseStepId(position.question) } : position;
        const question = steps.find(q => matchesQuestion(q, resolved));
        // 配付前の直リンクは公開の直前ステップで待つ。別のステップを開いた場合は予約を取り消す。
        const parent = tab === 'lesson' && !question && lessonReviewParent(this.unit.id, resolved.question);
        if (parent && this.host.needsConnection()) {
          this.host.openQuestion(set, set.questions.find(q => q.questionId === parent) ?? set.questions[0]);
          this.pending = resolved;
          return;
        }
        if (!question && (target.question || target.version)) this.host.notice('指定した問題・版を確認できません。このセットの先頭を表示します。', 'warning');
        this.host.openQuestion(set, question || set.questions[0] || steps[0]);
        return;
      }
    }
    if (this.canEdit) this.host.leaveQuestion();
    this.host.leaveQuiz();
    this.pending = target;
    this.show(tab, 'notice', tab === 'quiz' ? target.quiz : target.set);
    const legacyOnly = tab === 'exercises' && !this.unit.exercises.length;
    const connect = tab !== 'lesson' && this.host.needsConnection();
    const message = legacyOnly ? (connect ? '学校アカウントに接続すると、利用できる教材を確認できます。'
      : 'この単元で利用できる教材は、解説・例文練習のタブで確認できます。')
      : connect ? '学校アカウントに接続すると、配付された' + labels[tab] + 'を開けます。'
      : tab === 'lesson' ? 'この単元の教材を確認できません。'
      : this.host.schoolPending() ? 'この単元の' + labels[tab] + 'は学校アカウントへの配付準備中です。'
      : 'このアカウントに配付された' + labels[tab] + 'はありません。';
    $('course-notice-title').textContent = labels[tab];
    $('course-notice-text').textContent = message;
    $('course-notice-text').dataset.tone = connect ? 'info' : tab === 'lesson' ? 'error' : 'warning';
    $('course-list-note').textContent = connect ? '未取得' : '表示できる項目がありません。';
    $('course-connect').hidden = !connect;
    this.updateURL(target);
  }

  openPractice(set, step) {
    const steps = this.steps(set);
    const index = steps.findIndex(item => item.activity && item.questionId === step.questionId);
    if (index < 0) return;
    if (this.canEdit) this.host.leaveQuestion();
    if (this.view === 'quiz') this.host.leaveQuiz();
    this.pending = undefined;
    this.activePractice = step.questionId;
    const tab = set.setId === this.lessonId ? 'lesson' : 'exercises';
    this.show(tab, 'practice', set.setId);
    this.closeNarrowList();
    this.activities.showInline(steps[index].activity);
    this.recordStep(set, step, true);
    $('previous').disabled = index === 0;
    $('next').disabled = index === steps.length - 1;
    $('course-practice-title').focus();
  }

  questionOpened(set, q, updateURL) {
    const tab = set.setId === this.lessonId ? 'lesson' : 'exercises';
    this.pending = undefined;
    this.show(tab, 'question', set.setId);
    this.recordStep(set, q, updateURL);
  }

  recordStep(set, step, updateURL) {
    const buttons = [...$('question-list').querySelectorAll('button[data-question]')];
    const current = buttons.find(button => step.activity
      ? button.dataset.practice === step.activity.id : button.dataset.key === questionKey(step));
    for (const button of buttons) button.setAttribute('aria-current', String(button === current));
    const group = current?.closest('.course-step-group');
    if (group) group.open = true;
    const steps = this.steps(set);
    const target = { set: set.setId, question: step.questionId, version: step.version };
    this.host.position(this.tab, target);
    if (this.tab === 'exercises') this.host.position(set.setId, target);
    if (updateURL) this.updateURL(target);

    const index = steps.findIndex(q => matchesQuestion(q, target));
    const next = index >= 0 ? steps[index + 1] : undefined;
    const last = index >= 0 && !next;
    const nextSet = this.exercises.find(item => this.unit.exercises.indexOf(item.setId) > this.unit.exercises.indexOf(set.setId));
    const nextTab = this.tab === 'lesson' && (this.unit.exercises.length || this.practiceExerciseSet)
      ? 'exercises' : this.unit.quizzes.length ? 'quiz' : null;
    const nextExercise = this.tab === 'exercises' && nextSet;
    const continueButton = $('course-continue');
    continueButton.classList.remove('primary');
    if (next && (step.activity || (this.tab === 'exercises' && next.activity))) {
      $('course-next-activity').hidden = false;
      continueButton.textContent = this.tab === 'lesson' ? '次のステップへ' : next.activity ? '次の例題へ' : '次の問題へ';
      continueButton.onclick = () => this.open(this.tab, { set: set.setId, question: next.questionId, version: next.version });
      return;
    }
    $('course-next-activity').hidden = !last || !(nextExercise || nextTab);
    if (nextExercise || nextTab) {
      continueButton.textContent = (nextExercise ? exerciseTitle(nextSet.setId) : labels[nextTab]) + 'へ';
      continueButton.onclick = () => nextExercise ? this.open('exercises', { set: nextSet.setId }) : this.open(nextTab);
    }
  }

  show(tab, view, setId) {
    this.closeStepTools();
    this.tab = tab;
    this.view = view;
    if (view !== 'practice') {
      this.activePractice = null;
      this.activities.leaveInline();
    }
    this.activities.renderReviews(tab, view);
    this.host.position('tab', { tab });
    document.body.dataset.courseTab = tab;
    document.body.dataset.courseView = view;
    $('workspace').dataset.courseView = view;
    const group = this.tabs.filter(button => button.dataset.tab === tab);
    const selected = group.find(button => button.dataset.set === setId) ?? group[0];
    for (const button of this.tabs) {
      button.tabIndex = button === selected ? 0 : -1;
      button.setAttribute('aria-selected', String(button === selected));
    }
    $('course-content').setAttribute('aria-labelledby', selected.id);
    this.renderTabOverflow();
    this.revealTab(selected);
    const listTitle = view === 'quiz' ? '大問一覧' : listTitles[tab];
    $('question-nav').setAttribute('aria-label', listTitle);
    $('course-list-title').textContent = listTitle;
    const listLabel = tab === 'quiz' ? '大問一覧' : listTitle;
    for (const [button, action] of [[$('course-list-toggle'), '開く'], [$('course-list-close'), '閉じる']]) {
      const label = listLabel + 'を' + action;
      button.setAttribute('aria-label', label);
      button.dataset.tip = label;
    }
    $('course-notice').hidden = $('course-list-note').hidden = view !== 'notice';
    this.renderLegacyColab();
  }

  canShowLegacyColab() {
    return this.tab === 'exercises' && isLegacyColabGrade(this.host.schoolStudentGrade());
  }

  renderLegacyColab() {
    const legacy = $('course-legacy-colab');
    if (!this.canShowLegacyColab()) {
      if (!legacy.hidden) {
        legacy.open = false;
        legacy.hidden = true;
        $('course-legacy-links').replaceChildren();
        this.legacyLinksReady = false;
      }
      return;
    }

    const target = this.view === 'notice' ? $('course-notice') : $('workspace');
    if (legacy.parentElement !== target) {
      if (this.view === 'notice') target.append(legacy);
      else $('problem-cell').before(legacy);
    }
    legacy.hidden = false;
  }

  async loadLegacyLinks() {
    if (this.legacyLinksReady || this.loadingLegacyLinks) return;
    this.loadingLegacyLinks = true;
    $('course-legacy-status').textContent = '配付先を確認しています。';
    let entries, status;
    try {
      if (!window.pages) await import('../../js/pages.js');
      const { id } = this.unit;
      entries = legacyLinks(window.pages?.[id], id);
      status = '以前に作成したファイルは Google ドライブから開けます。';
    } catch {
      entries = [];
      status = '配付先を読み込めませんでした。以前に保存したファイルは Google ドライブから開けます。';
    } finally {
      this.loadingLegacyLinks = false;
    }

    // 読み込み中に接続先やタブが変わった場合は、現在の表示条件を再確認する。
    if (!this.canShowLegacyColab()) return;
    entries.push({ label: 'Google ドライブ', href: 'https://drive.google.com/drive/' });
    const links = entries.map(({ label, href }) => {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    });
    $('course-legacy-links').replaceChildren(...links);
    $('course-legacy-status').textContent = status;
    this.legacyLinksReady = true;
  }

  updateURL(target) {
    const page = this.unitPage ? this.lessonPage : productionTestPage(this.unit);
    const url = new URL(page, location.href);
    if (this.tab !== 'lesson') url.searchParams.set('tab', this.tab);
    if (this.legacyExercises) url.searchParams.set('legacy', '1');
    for (const name of ['set', 'question', 'version', 'quiz']) if (target[name]) url.searchParams.set(name, target[name]);
    this.showLocation(url);
  }

  showLocation(url) {
    // 単元別ページのアドレスには単元名だけを使い、設問・版は履歴に保持する。
    const { address, state } = productionTestLocation(url, history.state, this.unitPage);
    history.replaceState(state, '', address);
    this.updatePageLinks(url);
  }

  updatePageLinks(url) {
    for (const [id, page] of [['course-view-unit', this.lessonPage], ['course-view-editor', productionTestPage(this.unit)]]) {
      const link = new URL(page, url);
      for (const name of ['tab', 'legacy', 'set', 'question', 'version', 'quiz']) {
        const value = url.searchParams.get(name);
        if (value) link.searchParams.set(name, value);
      }
      $(id).href = link.href;
    }
    this.updateExerciseEditionLink(url);
  }

  updateExerciseEditionLink(url = restoreProductionTestLocation(location.href, history.state)) {
    if ($('course-exercise-edition').hidden) return;
    const target = new URL(url);
    target.searchParams.delete('version');
    if (this.legacyExercises) target.searchParams.delete('legacy');
    else {
      target.searchParams.set('legacy', '1');
      // 旧版にBがない場合は、移設前のAを同じ設問IDで開く。
      if (['py32', 'py42'].includes(this.unit.id) && target.searchParams.get('set') === this.unit.id + 'b') {
        target.searchParams.set('set', this.unit.id + 'a');
      }
    }
    $('course-exercise-edition-link').href = target.href;
  }

  openProgress() {
    const root = $('py21-progress-rows');
    $('py21-progress-title').textContent = this.unit.title + 'の進捗';
    root.replaceChildren();
    const dialog = $('py21-progress-dialog');
    const activeTab = this.tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
    const activeQuestion = ['question', 'practice'].includes(this.view)
      ? $('question-list').querySelector('button[aria-current="true"]') : null;
    const menu = document.createElement('nav');
    menu.className = 'course-progress-jumps';
    menu.setAttribute('aria-label', '進捗一覧の表示位置');
    root.append(menu);
    let currentRow, moved = false;
    const reveal = node => {
      node.focus({ preventScroll: true });
      root.scrollTop += node.getBoundingClientRect().top - root.getBoundingClientRect().top - menu.offsetHeight - 4;
    };
    const section = (title, rows, jump = '') => {
      const heading = document.createElement('h3');
      heading.textContent = title;
      if (jump) {
        heading.tabIndex = -1;
        const action = document.createElement('button');
        action.type = 'button';
        action.textContent = jump;
        action.addEventListener('click', () => reveal(heading));
        menu.append(action);
      }
      const list = document.createElement('ul');
      list.className = 'course-progress-list';
      for (const { label, kind, difficulty, status, current, open } of rows) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        const name = document.createElement('span');
        const detail = document.createElement('span');
        button.type = 'button';
        name.className = 'course-progress-item-label';
        if (current) {
          currentRow = button;
          button.setAttribute('aria-current', 'step');
          const mark = document.createElement('span');
          mark.className = 'course-progress-current';
          mark.setAttribute('aria-hidden', 'true');
          mark.textContent = '今ここ';
          name.append(mark);
        }
        if (kind) {
          const type = document.createElement('span');
          type.className = 'course-progress-kind muted';
          type.textContent = kind;
          name.append(type, ' ');
        }
        name.append(label);
        const badge = createCourseStepBadge(difficulty);
        if (badge) {
          button.dataset.tip = badge.dataset.tip;
          name.append(' ', badge);
        }
        detail.className = 'muted';
        for (const part of status.split(/([★☆]+)/)) {
          if (!/^[★☆]+$/.test(part)) { detail.append(part); continue; }
          for (const mark of part) {
            const star = document.createElement('span');
            star.className = 'py21-check-star';
            star.dataset.complete = String(mark === '★');
            star.textContent = mark;
            detail.append(star);
          }
        }
        button.append(name, detail);
        button.addEventListener('click', () => {
          moved = true;
          dialog.close();
          open();
        });
        item.append(button);
        list.append(item);
      }
      root.append(heading, list);
    };
    const items = (set, tab, steps = this.steps(set)) => steps.map(q => {
      const activity = q.activity;
      const kind = activity ? (Array.isArray(activity.questions) ? '読む例題' : '実行する例題')
        : tab === 'lesson' ? (this.host.activityLabel?.(q) || (q.kind === 'explanation' ? '解説' : '例文練習')) : '';
      return {
        label: q.title, kind,
        difficulty: tab === 'lesson' && !referenceParent(q.questionId) && this.host.lessonDifficulty(q),
        status: activity ? this.activities.status(activity).replace(/^例題・/, '') : this.host.questionProgress(q, tab),
        current: tab === this.tab && (activity ? activeQuestion?.dataset.practice === activity.id
          : referenceParent(q.questionId) ? this.canEdit && $('question-id').textContent === q.questionId
          : activeQuestion?.dataset.key === questionKey(q)),
        open: () => this.open(tab, { set: set.setId, question: q.questionId, version: q.version })
      };
    });
    if (this.lesson) {
      section(labels.lesson, items(this.lesson, 'lesson'), '例文練習');
      const references = this.lesson.questions.filter(q => referenceParent(q.questionId));
      if (references.length) section('以前の例文練習（任意）', items(this.lesson, 'lesson', references));
    }
    const unavailable = this.host.needsConnection() ? '要接続' : this.host.schoolPending() ? '配付準備中' : '配付なし';
    if (this.exerciseLists.length) {
      for (const [index, set] of this.exerciseLists.entries()) {
        const title = set.questions.length ? labels.exercises + ' ' + exerciseTitle(set.setId) : labels.exercises;
        section(title, items(set, 'exercises'), index === 0 ? labels.exercises : '');
      }
    } else if (this.unit.exercises.length) {
      section(labels.exercises, [{ label: labels.exercises, status: unavailable,
        current: this.tab === 'exercises', open: () => this.open('exercises') }], labels.exercises);
    }
    if (this.unit.id === 'py51') this.host.pastExercise(root);
    if (this.unit.quizzes.length) {
      const quizzes = this.host.quizzes();
      const rows = this.tabs.filter(tab => tab.dataset.tab === 'quiz').map(tab => {
        const quiz = quizzes.find(item => item.id === tab.dataset.set);
        const label = tab.getAttribute('aria-label');
        const status = quiz?.score ? quiz.status === '採点済み' ? quizPoints(quiz.score) : quiz.status + '・前回 ' + quizPoints(quiz.score)
          : quiz?.status ?? unavailable;
        return { label, status, current: tab === activeTab, open: () => this.open('quiz', { quiz: tab.dataset.set }) };
      });
      section(labels.quiz, rows, labels.quiz);
    }
    menu.hidden = menu.children.length < 2;
    $('course-progress-open').focus({ preventScroll: true });
    this.host.openDialog(dialog, () => {
      if (!moved) return false;
      $({ question:'question-title', practice:'course-practice-title', quiz:'py21-quiz-title', notice:'course-notice-title' }[this.view]).focus();
      return true;
    });
    if (currentRow) reveal(currentRow);
  }
}
