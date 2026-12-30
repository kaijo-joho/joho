import { helpChatChoices, helpChatTyping } from '../shared/help-chat.mjs?v=1';
import { CourseChatArchive, conversationActivity, conversationWithinRetention, mergeConversation } from './course-chat-archive.mjs?v=senpai-history-fixes2';
import { guideForError, guideHint, linkLessonErrors, renderErrorGuide } from './course-error-guide.mjs?v=error-links-1228';
import { courseHelpURL, createCourseHelpDesk, schoolConsultationsLink } from './course-help-desk.mjs?v=error-guide-1228';
import { chatAvatar as avatar, chatButton as button, chatElement as element, archiveChatMessage, chatLink, chatMessage, codeSnapshot, replyDelay, setChatFace as setFace, showArchivedChatMessage, typeChatReply } from './course-chat.mjs?v=senpai-history-fixes1';
import { createCoursePrivateAdvice } from './course-private-advice.mjs?v=senpai-history-fixes2';
import { keyboardQuestion, keyboardTipText, loadKeyboardLayout, restoreArchivedKeyboard } from './course-keyboard.mjs?v=lesson-tips2';
import { studyGuideInterval } from './course-study-guidance.mjs?v=senpai-symbol-tips1';
import { setWorkTooltip } from './course-work-status.mjs?v=20261221-step-icons';
const geometryKey = 'joho.pythoneditor.senpai-window.v1';
const dockKey = 'joho.pythoneditor.senpai-dock.v1';
const calloutKey = 'joho.pythoneditor.senpai-callout.v1';
const defaultDockWidth = 390;
const $ = id => document.getElementById(id);

function courseIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', 'step-icons.svg?v=senpai-conversations1#' + name);
  svg.append(use);
  return svg;
}

function labelHelpIcon(control, label) {
  control.classList.add('senpai-desk-icon');
  control.setAttribute('aria-label', label);
  control.dataset.tip = label;
}

function topic(id, label) {
  const section = element('section');
  section.dataset.helpTopic = id;
  section.dataset.helpTitle = label;
  return section;
}

function focusVisible(node, fallback) {
  const target = node?.isConnected && node.getClientRects().length && !node.disabled ? node : fallback;
  target?.focus({ preventScroll: true });
}

function readDock() {
  try {
    const value = JSON.parse(localStorage.getItem(dockKey) ?? 'null');
    const width = value?.width;
    // 以前の標準幅を更新し、変更済みの幅は引き継ぐ。
    const usesOldDefault = value?.version !== 2 && width === 370;
    return { docked: value?.docked === true, width: Number.isFinite(width) && !usesOldDefault ? width : defaultDockWidth };
  } catch { return { docked: false, width: defaultDockWidth }; }
}

export function createCourseSenpai({ root, opener, bounds, closeMenus, hideTooltip, refreshEditor, currentRun, guide, exerciseMode = () => false,
  canReadErrors = () => false, unitTitle, getConversationOwner, privateAdviceConnection, connectSchoolAccount, privateAdviceFailure, privateAdviceProblemTitle, openAdviceAuthorization }) {
  const documentRoot = document.body;
  const conversation = topic('conversation', '会話');
  conversation.id = 'senpai-conversation';
  const history = topic('ai-history', '会話履歴');
  history.id = 'senpai-history';
  const errorGuide = topic('error-guide', 'エラー早見表');
  errorGuide.id = 'senpai-error-guide';
  const profile = topic('profile', 'プロフィール');
  profile.id = 'senpai-profile';
  profile.className = 'senpai-profile';
  profile.setAttribute('aria-labelledby', 'senpai-profile-name');
  const archive = new CourseChatArchive();
  const archiveDate = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short' });
  const archiveList = element('div', 'senpai-archive-list');
  const newConversationButton = button('新しい会話', startNewConversation);
  newConversationButton.classList.add('primary');
  const addIcon = window.JohoIcons?.create('new') ?? element('span', '', '＋');
  addIcon.setAttribute('aria-hidden', 'true');
  newConversationButton.prepend(addIcon);
  const returnButton = button('直近の会話に戻る', () => openSavedConversation());
  const conversationActions = element('div', 'senpai-conversation-actions');
  conversationActions.append(newConversationButton, returnButton);
  const archiveStatus = element('p', 'muted');
  archiveStatus.setAttribute('role', 'status');
  const adviceHistory = element('div', 'senpai-ai-history');
  const transcript = element('div', 'senpai-transcript');
  transcript.setAttribute('role', 'log');
  transcript.setAttribute('aria-label', '相談の会話');
  const pendingNotice = element('div', 'senpai-pending');
  pendingNotice.hidden = true;
  pendingNotice.append(element('p', 'muted'), button('確認待ちの相談を見る', openHistory));
  const archiveWarning = element('div', 'senpai-pending');
  archiveWarning.hidden = true;
  const warning = element('p', '', 'この会話をブラウザに保存できませんでした。このタブで読み返せます。');
  warning.setAttribute('role', 'status');
  archiveWarning.append(warning, button('履歴の保存を再試行', retryArchive));
  const accountCheck = element('div', 'senpai-pending');
  const accountStatus = element('p', 'muted');
  accountStatus.setAttribute('role', 'status');
  const reconnect = button('学校アカウントに再接続', () => connectSchoolAccount());
  accountCheck.hidden = true;
  accountCheck.append(accountStatus, reconnect);
  conversation.append(accountCheck, archiveWarning, pendingNotice, transcript);
  history.append(conversationActions, element('hr', 'senpai-history-divider'), archiveStatus, archiveList,
    element('h3', '', 'パイソン先輩とのAI相談'), adviceHistory, element('h3', '', '先生への相談'), schoolConsultationsLink());
  const privateAdvice = createCoursePrivateAdvice({
    getConnection: privateAdviceConnection, connectSchoolAccount: connectFromAdvice, onRpcError: privateAdviceFailure,
    history: adviceHistory, currentRun, pendingNotice, append: appendMessage, reveal: revealMessage,
    writeReply, showReplyChoices, remember: rememberMessage, forgetMessage,
    activeConversation: () => currentConversation, restoreReplies: restoreArchivedReplies,
    present: form => { if (mode === 'ai') presentComposer(form); },
    isActive: () => mode === 'ai' && conversationVisible(), canFocus: canFocusConversation, canStartTurn, resume: openAdvice,
    handoff, openHelp: openDeskInConversation, openHistory, openAuthorization: openAdviceAuthorization, problemTitle: privateAdviceProblemTitle
  });
  const legacyAdvice = $('legacy-error-advice-help');
  root.querySelector('[data-help-topic="errors"] h3')?.after(element('p', '',
    '以下のヒントやコード相談は例文練習で利用できます。演習問題では、記号の入力方法をパイソン先輩に、操作の不具合をヘルプデスクに相談できます。'));
  legacyAdvice?.replaceWith(element('p', '', '「エラーを探す」で強調した行か行番号の⚠を押すと、パイソン先輩がヒントを出します。構文や字下げなどのヒントでは、下に出る質問を選んで詳しく聞けます。AI相談を利用できる実行エラーでは「それでもわからない」でAIに聞けます。通信が途切れたときも、一時的にヒントや使い方の案内を確認できます。小窓の「相談」の左にある ‹ を押すと、「会話履歴」から新しい会話を始めたり、以前の会話に戻ったりできます。「直近の会話に戻る」を押すと、最後にやり取りした会話が開きます。学校アカウントに接続中は、このブラウザに7日間保存します。接続前の会話は、このタブで読み返せます。'),
    element('p', '', '会話の中でパイソン先輩や情報科ヘルプデスクのアイコンか名前を押すと、プロフィールが開きます。左上の ‹ を押すと、入力途中の文を残したまま元の会話に戻れます。'));
  root.querySelector('[data-help-topic="about"]').replaceChildren(
    element('h3', '', 'このアプリについて'),
    element('p', '', 'Python講座 0.1.2 BETA・本番前検証版。海城中学高等学校 情報科 © 2026。'),
    element('p', '', '学校のMacのGoogle Chromeを推奨します。Pythonはブラウザ内で実行します。'),
    element('p', '', '作業はブラウザに保存します。学校アカウントへの接続中は、教材に応じてクラウドへの保存と試用提出が使えます。学校への相談はヘルプデスクの相談フォームから送信します。')
  );
  root.prepend(conversation, history, profile, errorGuide);
  root.classList.add('senpai-window');

  const resident = element('aside', 'senpai-resident');
  resident.setAttribute('aria-label', 'パイソン先輩の案内');
  const callout = element('div', 'senpai-callout');
  callout.id = 'senpai-callout';
  const calloutContent = element('div', 'senpai-callout-content');
  calloutContent.id = 'senpai-callout-content';
  const tip = element('p');
  tip.id = 'senpai-callout-tip';
  tip.setAttribute('aria-hidden', 'true');
  const tipDescription = element('span');
  tipDescription.id = 'senpai-callout-description';
  tipDescription.hidden = true;
  const tipStatus = element('span', 'sr-only');
  tipStatus.setAttribute('role', 'status');
  const autoCallout = matchMedia('(min-width: 621px) and (min-height: 641px)');
  const canHover = matchMedia('(hover: hover)');
  let suggestion, seenSuggestion, calloutChoice, rotationTimer, guideKeyboardLayout;
  let tipIndex = 0, codeTip;
  try {
    const choice = sessionStorage.getItem(calloutKey);
    if (choice === 'open' || choice === 'closed') calloutChoice = choice === 'open';
  } catch {}
  function chooseCallout(expanded) {
    if (!expanded) clearCodeTip();
    calloutChoice = expanded;
    try { sessionStorage.setItem(calloutKey, expanded ? 'open' : 'closed'); } catch {}
    updateCallout(expanded, expanded);
    (calloutContent.hidden ? expandCallout : collapseCallout).focus({ preventScroll: true });
  }
  const collapseCallout = button('', () => chooseCallout(false));
  collapseCallout.className = 'senpai-callout-collapse';
  collapseCallout.setAttribute('aria-label', 'パイソン先輩の案内を縮める');
  collapseCallout.dataset.tip = '案内を縮める';
  collapseCallout.setAttribute('aria-describedby', tipDescription.id);
  collapseCallout.append(window.JohoIcons ? JohoIcons.create('close') : '×');
  const expandCallout = button('・・・', () => chooseCallout(true));
  expandCallout.className = 'senpai-callout-expand';
  expandCallout.setAttribute('aria-label', 'パイソン先輩の案内を表示');
  expandCallout.setAttribute('aria-controls', calloutContent.id);
  const newGuideMark = element('span', 'senpai-callout-new', '新着');
  newGuideMark.setAttribute('aria-hidden', 'true');
  newGuideMark.hidden = true;
  expandCallout.append(newGuideMark);
  const guideAction = button('', () => {
    const current = displayedTip();
    if (current?.keyboardSymbol) {
      openGuideKeyboard(current.keyboardSymbol);
      return;
    }
    const target = current?.target;
    // 現在の画面にある既存操作を実行する。画面切替などで消えた操作は押さない。
    if (!target?.isConnected || target.disabled || !target.getClientRects().length) return;
    if (current.focusOnly) target.focus();
    else target.click();
  });
  const nextTip = button('', () => advanceGuide(true));
  nextTip.className = 'senpai-callout-next';
  nextTip.setAttribute('aria-label', '次の案内を表示');
  nextTip.setAttribute('aria-describedby', tipDescription.id);
  nextTip.dataset.tip = '次の案内を表示';
  const nextIcon = element('span', '', '→');
  nextIcon.setAttribute('aria-hidden', 'true');
  nextTip.append(nextIcon);
  const guideActions = element('div', 'senpai-callout-actions');
  guideActions.append(guideAction, nextTip);
  const portrait = avatar('normal');
  const residentButton = button('', openSenpai);
  residentButton.setAttribute('aria-controls', root.id);
  residentButton.setAttribute('aria-haspopup', 'dialog');
  residentButton.append(portrait);
  resident.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || callout.hidden || calloutContent.hidden || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (codeTip) {
      const { source } = codeTip;
      clearCodeTip();
      updateCallout();
      focusVisible(source, expandCallout);
    } else chooseCallout(false);
  });
  callout.addEventListener('pointerenter', syncGuideRotation);
  callout.addEventListener('pointerleave', syncGuideRotation);
  callout.addEventListener('focusin', syncGuideRotation);
  callout.addEventListener('focusout', () => queueMicrotask(syncGuideRotation));
  document.addEventListener('visibilitychange', syncGuideRotation);
  calloutContent.append(collapseCallout, tip, guideActions, tipDescription, tipStatus);
  callout.append(calloutContent, expandCallout);
  resident.append(callout, residentButton);
  resident.hidden = true;
  documentRoot.append(resident);

  let origin = opener, currentDiagnosis = null, dockDrag, widthDrag;
  let mode = '', lastConversationFocus = null;
  let guideReturnsToLesson = false;
  let owner = getConversationOwner() ?? '', currentConversation = null, archiveRead = 0;
  let guestTransfer;
  let checkingOwner = false, parkedConversation = null, pendingOpening = null;
  const loadedConversations = new Map();
  const pendingArchiveSaves = new Set();
  const preferred = readDock();
  const roomToDock = () => innerWidth >= 1140;
  const availableWidth = () => Math.min(460, innerWidth - 750);
  const clampWidth = width => Math.max(300, Math.min(availableWidth(), width));
  function saveDock() {
    try { localStorage.setItem(dockKey, JSON.stringify({ version: 2, ...preferred })); } catch { /* 表示は続ける。 */ }
  }

  const dockButton = button('', () => {
    preferred.docked = !preferred.docked;
    updatePlacement();
    saveDock();
  });
  dockButton.className = 'senpai-dock-toggle tool-help__icon';
  dockButton.setAttribute('aria-label', '右に固定');
  dockButton.append(courseIcon('dock-right'));
  const divider = button('', () => {});
  divider.className = 'senpai-dock-width';
  divider.setAttribute('aria-label', '相談の小窓の幅を変更');
  divider.dataset.tip = '矢印キーまたはドラッグで幅を変更';
  divider.hidden = true;
  const backButton = button('', () => {
    if (['profile', 'error-guide'].includes(root.dataset.topic)) returnToConversation();
    else openHistory();
  });
  backButton.classList.add('senpai-window-back');
  const backIcon = element('span', '', '‹');
  backIcon.setAttribute('aria-hidden', 'true');
  backButton.append(backIcon);
  labelHelpIcon(backButton, '会話履歴に戻る');
  backButton.hidden = true;
  const standaloneHelp = chatLink('', courseHelpURL);
  labelHelpIcon(standaloneHelp, 'ヘルプを別タブで開く');
  standaloneHelp.append(courseIcon('open-tab'));
  const about = button('ⓘ', () => {
    if (root.dataset.topic === 'about') returnToConversation();
    else open('about');
  });
  labelHelpIcon(about, 'このアプリについて');

  opener.addEventListener('click', event => {
    event.stopImmediatePropagation();
    closeMenus();
    openHelp(opener);
  }, true);

  const shell = globalThis.JohoToolHelpResizable.create({
    root, opener, title: 'Python講座の相談', bounds,
    storageKey: geometryKey, frameResize: true, wideHeightRatio: .85,
    headerActions: ({ reset }) => {
      const controls = element('div', 'senpai-window-tools');
      labelHelpIcon(reset, '位置を戻す');
      if (window.JohoIcons) reset.replaceChildren(JohoIcons.create('restart'));
      else reset.textContent = '↺';
      reset.addEventListener('click', () => {
        preferred.docked = false;
        preferred.width = defaultDockWidth;
        saveDock();
        updatePlacement();
      });
      controls.append(standaloneHelp, about, reset, dockButton);
      return controls;
    }
  });
  root.append(divider);
  const heading = root.querySelector('.tool-help__heading-text');
  const headingElement = heading.closest('h2');
  const titleGroup = element('div', 'senpai-window-title');
  headingElement.before(titleGroup);
  titleGroup.append(backButton, headingElement);
  const topicLabel = root.querySelector('.tool-help__topic-label');
  const content = root.querySelector('.tool-help__content');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let followLatest = true, lastScrollTop = 0, scrollTarget;
  content.addEventListener('scroll', () => {
    const top = Math.max(0, content.scrollTop);
    if (conversationVisible()) {
      if (top < lastScrollTop - 1) followLatest = false;
      if (content.scrollHeight - content.clientHeight - top <= 16) followLatest = true;
      if (!followLatest || Math.abs(top - scrollTarget) < 1) scrollTarget = undefined;
    }
    lastScrollTop = top;
  }, { passive: true });
  content.addEventListener('wheel', event => {
    if (event.deltaY >= 0 || event.ctrlKey || content.scrollTop <= 0 || !conversationVisible()) return;
    followLatest = false;
    if (scrollTarget === undefined) return;
    scrollTarget = undefined;
    content.scrollTo({ top: content.scrollTop, behavior: 'auto' });
  }, { passive: true });
  const composer = element('div', 'senpai-composer');
  content.after(composer);
  const desk = createCourseHelpDesk({
    exerciseMode, errorGuideButton,
    append: appendMessage, remember: rememberMessage, writeReply, showReplyChoices, removeChoices,
    activeConversation: () => {
      renewExpiredConversation(beginConversation);
      return currentConversation;
    },
    present: form => { mode = 'desk'; presentComposer(form); },
    isActive: () => mode === 'desk' && conversationVisible()
  });
  const profiles = {
    senpai: {
      face: 'normal',
      message: '「どこで値が変わったか、一緒に追ってみよう。」',
      description: 'コードを一緒に読む先輩。半角の「:」を見ると、次の行を4スペース下げたくなる。',
      actions: [['記号の入力方法', desk.openKeyboard], ['コードのヒント', desk.openCodeGuide]]
    },
    desk: {
      face: 'help-desk-robot',
      message: '「接続・保存・提出。順番に確認します。」',
      description: 'ヘッドセットが目印の案内ロボット。いちばん好きな画面表示は「提出済み」。',
      actions: [['使い方を調べる', desk.openGuide], ['先生への相談方法', desk.openTeacherGuide]]
    }
  };
  for (const id of ['ai-history', 'profile', 'error-guide']) root.querySelector('option[value="' + id + '"]').hidden = true;
  root.addEventListener('focusin', event => {
    if (conversationVisible() && (content.contains(event.target) || composer.contains(event.target))) {
      lastConversationFocus = event.target;
    }
  });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || !['ai-history', 'profile', 'error-guide'].includes(root.dataset.topic)) return;
    if (root.dataset.topic === 'error-guide') {
      if (event.target.matches('input[type="search"]') && event.target.value) return;
    } else if (event.target.closest('details[open]')) return;
    event.preventDefault();
    event.stopPropagation();
    returnToConversation();
  }, true);
  const restoreTarget = () => {
    const menu = origin.closest('details');
    return menu && !menu.open ? menu.querySelector('summary') : origin;
  };
  opener.setAttribute('aria-label', 'ヘルプデスク');
  opener.title = 'ヘルプデスク';
  opener.querySelector('.help-button-label').textContent = 'ヘルプデスク';

  let previousWidth;
  function updatePlacement() {
    const closed = root.hidden || root.dataset.minimized === 'true';
    const docked = !closed && preferred.docked && roomToDock();
    documentRoot.toggleAttribute('data-senpai-docked', docked);
    dockButton.disabled = !roomToDock();
    setWorkTooltip(dockButton, docked ? '小窓に戻す' : '右に固定');
    dockButton.setAttribute('aria-pressed', String(docked));
    divider.hidden = !docked;
    const width = docked ? clampWidth(preferred.width) + 'px' : '';
    if (docked) {
      root.style.setProperty('--senpai-dock-top', Math.max(0, bounds().top) + 'px');
      documentRoot.style.setProperty('--senpai-dock-width', width);
    }
    if (width !== previousWidth) {
      previousWidth = width;
      refreshEditor();
    }
    updateCallout();
  }

  function stopGuideRotation() {
    clearTimeout(rotationTimer);
    rotationTimer = undefined;
  }

  function guideTipCount() {
    return suggestion ? 1 + (suggestion.alternatives?.length ?? 0) + Number(!!suggestion.symbol) : 0;
  }

  // コードから呼んだ補足はその見本を表示している間だけ使う。会話や保存済みの表示設定には残さない。
  function clearCodeTip() {
    if (!codeTip) return;
    codeTip.source.removeAttribute('aria-describedby');
    codeTip.source.dataset.tip = codeTip.source.getAttribute('aria-label');
    codeTip.source.removeEventListener('keydown', handleCodeTipKey);
    codeTip.keyboard?.remove();
    codeTip = null;
    requestedExpansion = false;
    tipStatus.textContent = displayedTip()?.text ?? '';
  }

  function handleCodeTipKey(event) {
    if (event.isComposing) return;
    // 吹き出しは本文から離れているので、補足を開いた語句から Tab で図に進める。
    if (event.key === 'Tab' && !event.shiftKey && codeTip?.keyboard && visibleCallout()) {
      event.preventDefault();
      codeTip.keyboard.querySelector('button').focus();
      return;
    }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    clearCodeTip();
    updateCallout();
  }

  function explainCode(source, text, keyboard) {
    hideTooltip?.();
    if (!root.hidden || !suggestion || !source.isConnected || exerciseMode()) return false;
    clearCodeTip();
    codeTip = { source, text, keyboard };
    if (keyboard) guideActions.prepend(keyboard);
    delete source.dataset.tip;
    source.setAttribute('aria-describedby', tipDescription.id);
    source.addEventListener('keydown', handleCodeTipKey);
    updateCallout(true, true);
    if (!visibleCallout()) {
      clearCodeTip();
      updateCallout();
      return false;
    }
    tipStatus.textContent = text;
    return true;
  }

  function displayedTip() {
    if (codeTip) return codeTip;
    if (!suggestion || tipIndex === 0) return suggestion;
    const { symbol } = suggestion;
    if (tipIndex === 1 && symbol) {
      return { text: keyboardTipText(symbol, guideKeyboardLayout), action: 'キーの位置を見る', keyboardSymbol: symbol };
    }
    const text = suggestion.alternatives?.[tipIndex - (symbol ? 2 : 1)];
    return text ? { ...suggestion, text } : suggestion;
  }

  function visibleCallout() {
    return !document.hidden && !resident.hidden && !callout.hidden && !calloutContent.hidden;
  }

  function canRotateGuide() {
    return !codeTip && guideTipCount() > 1 && visibleCallout() &&
      !callout.matches(':focus-within') && !(canHover.matches && callout.matches(':hover'));
  }

  function renderGuideTip(replay = false) {
    const current = displayedTip();
    if (!current) return;
    const { text, action } = current;
    if (tip.dataset.fullText !== text || replay) {
      tip.dataset.fullText = tipDescription.textContent = text;
      const line = element('span', '', text);
      tip.replaceChildren(line);
      // 各コメントに別の要素を使い、連打で前の表示が新しいコメントを書き換えないようにする。
      typeChatReply(line, () => line.parentNode === tip && visibleCallout() && !reducedMotion.matches, () => {});
    }
    if (guideAction.textContent !== (action || '')) guideAction.textContent = action || '';
    guideAction.hidden = !(current.target || current.keyboardSymbol);
    nextTip.hidden = !codeTip && guideTipCount() < 2;
    const nextLabel = codeTip ? '通常の案内に戻る' : '次の案内を表示';
    nextTip.setAttribute('aria-label', nextLabel);
    setWorkTooltip(nextTip, nextLabel);
    guideActions.hidden = guideAction.hidden && nextTip.hidden;
  }

  function advanceGuide(announce = false) {
    if (codeTip) {
      const source = codeTip.source;
      clearCodeTip();
      updateCallout();
      if (calloutContent.hidden || nextTip.hidden) focusVisible(source, expandCallout);
      return;
    }
    const count = guideTipCount();
    if (count < 2) return;
    stopGuideRotation();
    tipIndex = (tipIndex + 1) % count;
    renderGuideTip();
    if (announce) tipStatus.textContent = displayedTip().text;
    syncGuideRotation();
  }

  function syncGuideRotation() {
    if (!canRotateGuide()) {
      stopGuideRotation();
      return;
    }
    if (rotationTimer !== undefined) return;
    rotationTimer = setTimeout(() => {
      rotationTimer = undefined;
      if (canRotateGuide()) advanceGuide();
    }, studyGuideInterval);
  }

  function revealCallout(expanded) {
    calloutContent.hidden = !expanded;
    expandCallout.hidden = expanded;
    expandCallout.setAttribute('aria-expanded', String(expanded));
    callout.toggleAttribute('data-compact-callout', !expanded);
  }

  const practiceQuestions = '#py21-practice-instruction, .practice-instruction, .practice-output-question :is(legend, button, .practice-output-feedback, label:focus-within)';
  const protectedControls = practiceQuestions + ', #course-resume-hint button, #py21-mark-read, #py21-skip-step, .course-save-toggle, .lesson-code-tip, .lesson-output-toggle, #formal-submit, #exercise-set-end, #exercise-set-open, #course-exercise-results-open, #find-errors, #error-line-hint, #interactive-input, #run, #py21-quiz-submit, .practice-run, .course-sandbox form, .p47-form, .p47-methods, .p47-mode, .p47-controls, .p47-chart button, .p47-message, .algorithm-study :is(button,input), .bubble-demo :is(button,input)';
  const protectedEditor = '#code-cell .CodeMirror, .practice-sandbox .CodeMirror, #output-cell, .p47-lab, .algorithm-study, .bubble-demo';
  const labReading = '.p47-lab :is(.p47-chart, .p47-visual, .p47-race, .p47-reflection-question, .p47-case-results, .p47-run-status, .p47-checks, .p47-proceed, .p47-experiment-status)';
  let placementFrame, requestedExpansion = false;
  function placeResident() {
    resident.removeAttribute('data-p47-tabs');
    if (resident.hidden || callout.hidden) return;
    const focused = callout.contains(document.activeElement);
    const wasExpanded = !calloutContent.hidden;
    resident.style.removeProperty('--senpai-lift');
    revealCallout(!!codeTip || (calloutChoice ?? autoCallout.matches));

    const headerBottom = $('editor-header').getBoundingClientRect().bottom;
    const viewportBottom = window.visualViewport ? visualViewport.offsetTop + visualViewport.height : innerHeight;
    const rectangles = selector => [...document.querySelectorAll(selector)].map(control => control.getBoundingClientRect())
      .filter(rect => rect.width && rect.height && rect.bottom > headerBottom && rect.top < viewportBottom);
    const lab = document.querySelector('.p47-lab');
    const controls = rectangles(lab ? protectedControls + ', ' + labReading : protectedControls);
    const choices = rectangles('.practice-output-question label');
    const editing = [...controls, ...choices, ...rectangles(protectedEditor)];
    const overlaps = (rect, other, lift = 0) =>
      rect.left < other.right && rect.right > other.left && rect.top - lift < other.bottom && rect.bottom - lift > other.top;
    const findLift = (rect, areas) => {
      const candidates = [0, ...areas.filter(area => rect.left < area.right && rect.right > area.left)
        .map(area => rect.bottom - area.top + 6).filter(value => value > 0)];
      return candidates.sort((a, b) => a - b)
        .find(lift => rect.top - lift > headerBottom && !areas.some(area => overlaps(rect, area, lift)));
    };

    const normal = resident.getBoundingClientRect();
    const blocked = editing.some(area => overlaps(normal, area));
    let lift = 0;
    if (!calloutContent.hidden && blocked) {
      // 生徒が案内を開いたときは、ボタンや入力欄を避けて案内の場所を確保する。
      const safeLift = codeTip || requestedExpansion ? findLift(normal, editing) ?? findLift(normal, controls) : undefined;
      if (safeLift === undefined) revealCallout(false);
      else lift = safeLift;
    }
    const expanded = !calloutContent.hidden;
    if (!expanded) {
      newGuideMark.hidden = blocked || suggestion.key === seenSuggestion;
      const compact = resident.getBoundingClientRect();
      lift = (choices.length ? findLift(compact, [...controls, ...choices]) : undefined) ?? findLift(compact, controls) ?? 0;
      // 小さい画面でも操作の上には重ねず、必要なときだけ案内を少し上へ逃がす。
      if (!lift && controls.some(area => overlaps(resident.getBoundingClientRect(), area))) {
        newGuideMark.hidden = true;
        const space = findLift(resident.getBoundingClientRect(), controls);
        lift = space ?? 0;
        // 4-7の図や選択肢が画面を占める間だけ、単独タブ右の空きに退避する。
        // 生徒が選んだ吹き出しの開閉状態は変更しない。
        if (space === undefined && lab) {
          const tab = document.querySelector('#course-tabs button:only-child')?.getBoundingClientRect();
          if (tab?.height) {
            resident.dataset.p47Tabs = '';
            const small = resident.getBoundingClientRect();
            if (small.left > tab.right && small.height <= tab.height + 4)
              lift = small.bottom - (tab.bottom + tab.top + small.height) / 2;
            else resident.removeAttribute('data-p47-tabs');
          }
        }
      }
    }
    if (lift) resident.style.setProperty('--senpai-lift', lift + 'px');
    if (expanded) seenSuggestion = suggestion.key;
    const newGuide = !expanded && suggestion.key !== seenSuggestion;
    callout.toggleAttribute('data-new-guide', newGuide);
    expandCallout.setAttribute('aria-label', newGuide ? 'パイソン先輩の新しい案内を表示' : 'パイソン先輩の案内を表示');
    setWorkTooltip(expandCallout, newGuide ? '新しい案内を表示' : '案内を表示');
    if (focused && wasExpanded !== expanded) (expanded ? collapseCallout : expandCallout).focus({ preventScroll: true });
    syncGuideRotation();
  }

  function schedulePlacement() {
    if (placementFrame !== undefined) return;
    placementFrame = requestAnimationFrame(() => {
      placementFrame = undefined;
      placeResident();
      // 計測後の余白変更を監視コールバックから分離し、長い案内でも最終行を上に送れるようにする。
      if (!resident.hidden) {
        const height = resident.offsetHeight + 'px';
        if (documentRoot.style.getPropertyValue('--senpai-height') !== height) documentRoot.style.setProperty('--senpai-height', height);
      }
    });
  }

  function updateCallout(replay = false, expandNow = false) {
    if (codeTip && (!root.hidden || !codeTip.source.getClientRects().length)) clearCodeTip();
    if (expandNow || calloutChoice === false) requestedExpansion = expandNow;
    const opened = !root.hidden && root.dataset.minimized !== 'true';
    resident.hidden = !suggestion || opened;
    callout.hidden = !suggestion || !root.hidden;
    const label = opened ? 'パイソン先輩の小窓へ' : 'パイソン先輩の小窓を開く';
    residentButton.setAttribute('aria-label', label);
    setWorkTooltip(residentButton, label);
    residentButton.setAttribute('aria-expanded', String(opened));
    if (expandNow) revealCallout(true);
    renderGuideTip(replay);
    placeResident();
    syncGuideRotation();
  }

  function conversationVisible() {
    return transcript.parentNode === conversation && conversationPanelOpen();
  }

  function conversationPanelOpen() {
    return !root.hidden && root.dataset.minimized !== 'true' && root.dataset.topic === 'conversation';
  }

  function canFocusConversation() {
    return conversationVisible() && followLatest && root.contains(document.activeElement);
  }

  function removeChoices(choices) {
    if (choices?.contains(document.activeElement)) content.focus({ preventScroll: true });
    choices?.remove();
  }

  function presentComposer(form) {
    if (composer.firstElementChild !== form) composer.replaceChildren(...(form ? [form] : []));
  }

  function revealMessage(row, following = row) {
    if (!followLatest || !conversationVisible() || row.parentNode !== transcript) return false;
    const client = content.getBoundingClientRect();
    const message = row.getBoundingClientRect();
    const bottom = Math.max(message.bottom, following.getBoundingClientRect().bottom);
    const top = content.scrollTop;
    const target = Math.min(content.scrollHeight - content.clientHeight, top + bottom - client.bottom + 8);
    if (target > top + 1 && (scrollTarget === undefined || Math.abs(target - scrollTarget) > 1)) {
      scrollTarget = target;
      content.scrollTo({ top: target, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    }
    return bottom - message.top + 8 <= client.height;
  }

  async function writeReply(row, conversation = currentConversation) {
    const active = () => conversation === currentConversation && row.parentNode === transcript &&
      conversationVisible() && !document.hidden && !reducedMotion.matches;
    await typeChatReply(row.querySelector('.senpai-message-body'), active, () => revealMessage(row));
    if (conversation === currentConversation) revealMessage(row);
  }

  async function showReplyChoices(row, choices, moveFocus = false) {
    if (row.parentNode !== transcript) return;
    const items = [...choices.querySelectorAll('button, a[href]')].filter(item => !item.closest('[hidden]'));
    const canAnimate = () => conversationVisible() && !document.hidden && !reducedMotion.matches;
    const fadeIn = item => item.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    const sequential = canAnimate() && items.length > 1;
    if (sequential) {
      choices.setAttribute('aria-busy', 'true');
      for (const item of items) item.hidden = true;
    }
    row.after(choices);

    if (sequential) {
      const delay = Math.min(135, 1500 / (items.length - 1));
      for (const item of items) {
        item.hidden = false;
        // 次のやり取りに移ったら、以前の選択肢ではスクロールしない。
        if (!canAnimate() || choices !== transcript.lastElementChild) continue;
        fadeIn(item);
        if (item === items.at(-1)) break;
        revealMessage(row, item);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
      choices.removeAttribute('aria-busy');
    } else if (canAnimate()) {
      fadeIn(choices);
    }

    if (choices !== transcript.lastElementChild) return;
    const first = [...choices.querySelectorAll('button:not(:disabled), a[href], summary')].find(item => item.getClientRects().length);
    if (revealMessage(row, choices) && first && moveFocus && document.activeElement === row) {
      first.focus({ preventScroll: true });
    }
  }

  function addProfileControls(row) {
    const face = row.querySelector(':scope > .senpai-face');
    if (!profiles[row.dataset.speaker] || !face) return;
    const open = event => openProfile(event.currentTarget);
    const portrait = button('', open);
    portrait.className = 'senpai-profile-avatar';
    // 名前と同じ操作なので、Tabでは名前のボタンに移動する。
    portrait.tabIndex = -1;
    const name = row.querySelector(':scope > .senpai-name');
    const nameButton = button(name.textContent, open);
    nameButton.className = 'senpai-name';
    for (const control of [portrait, nameButton]) {
      control.setAttribute('aria-label', name.textContent + 'のプロフィールを開く');
      control.setAttribute('aria-controls', profile.id);
      control.dataset.tip = 'プロフィールを開く';
    }
    face.replaceWith(portrait);
    portrait.append(face);
    name.replaceWith(nameButton);
  }

  function appendMessage(row, focus = false, conversation = currentConversation) {
    if (conversation !== currentConversation) return;
    if (row.parentNode !== transcript) {
      addProfileControls(row);
      transcript.append(row);
    }
    if (!conversationVisible()) return;
    if (focus && canFocusConversation()) {
      row.tabIndex = -1;
      row.focus({ preventScroll: true });
    }
    requestAnimationFrame(() => revealMessage(row));
  }

  function restoreMessage(message) {
    const row = showArchivedChatMessage(message);
    addProfileControls(row);
    if (message.speaker === 'senpai') void restoreArchivedKeyboard(row, message);
    return row;
  }

  function hasQuestion(conversation) {
    return conversation?.messages.some(message => message.speaker === 'student');
  }

  function showConversation(conversation) {
    currentConversation = conversation;
    if (conversation.owner !== null) loadedConversations.set(conversation.id, conversation);
    const date = element('time', 'senpai-conversation-start', archiveDate.format(conversation.startedAt));
    date.dateTime = new Date(conversation.startedAt).toISOString();
    transcript.replaceChildren(date, ...conversation.messages.map(restoreMessage));
    content.scrollTop = 0;
    followLatest = true;
    lastScrollTop = 0;
    scrollTarget = undefined;
  }

  function beginConversation(title, label) {
    clearConversationView();
    showConversation({ id: crypto.randomUUID(), owner: checkingOwner ? null : owner,
      startedAt: Date.now(), unit: unitTitle, title, label, messages: [] });
  }

  function renewExpiredConversation(start = welcome) {
    if (!currentConversation || conversationWithinRetention(currentConversation)) return false;
    const hadFocus = root.contains(document.activeElement);
    start(currentConversation.title, currentConversation.label);
    const notice = element('p', 'muted', '前の会話の保存期間が過ぎたため、新しい会話を始めました。');
    notice.setAttribute('role', 'status');
    transcript.firstElementChild.after(notice);
    if (hadFocus) content.focus({ preventScroll: true });
    return true;
  }

  function canStartTurn(conversation) {
    return conversation === currentConversation && !renewExpiredConversation();
  }

  async function saveArchive(conversation) {
    if (conversation.owner === null || conversation.owner !== getConversationOwner() ||
        !hasQuestion(conversation) || !conversationWithinRetention(conversation)) return;
    try {
      await archive.save(conversation);
      if (getConversationOwner() === conversation.owner && !archive.unsaved(conversation.owner).length) {
        archiveWarning.hidden = true;
      }
    } catch {
      if (getConversationOwner() === conversation.owner) archiveWarning.hidden = false;
    }
  }

  function retryArchive() {
    for (const conversation of archive.unsaved(getConversationOwner())) saveArchive(conversation);
  }

  function findMessageRow(id) {
    return transcript.querySelector('[data-chat-message="' + id + '"]');
  }

  function rememberMessage(row, conversation = currentConversation) {
    if (!canRemember(conversation)) return;
    const message = archiveChatMessage(row);
    if (!message.blocks.length || conversation.removedMessageIds?.includes(message.id)) return;
    const index = conversation.messages.findIndex(item => item.id === message.id);
    if (index < 0 || conversation.messages[index].receipt && !message.receipt) {
      conversation.lastActivityAt = Math.max(conversationActivity(conversation), Date.now());
    }
    if (index < 0) conversation.messages.push(message);
    else conversation.messages[index] = message;
    if (conversation === currentConversation && row.parentNode !== transcript) {
      const previous = findMessageRow(message.id);
      const restored = restoreMessage(message);
      if (previous) previous.replaceWith(restored);
      else appendMessage(restored, false, conversation);
    }
    const confirmedOwner = getConversationOwner();
    if (confirmedOwner !== null && conversation.owner === confirmedOwner) saveArchive(conversation);
    else if (confirmedOwner === null && conversation.owner !== null) pendingArchiveSaves.add(conversation);
  }

  function canRemember(conversation) {
    if (!conversationWithinRetention(conversation)) return false;
    return conversation.owner === null ? conversation === currentConversation && checkingOwner : conversation.owner === owner;
  }

  function forgetMessage(row, conversation) {
    if (!conversation || conversation.owner !== getConversationOwner()) return;
    const id = row.dataset.chatMessage;
    conversation.messages = conversation.messages.filter(message => message.id !== id);
    conversation.removedMessageIds = [...new Set([...(conversation.removedMessageIds ?? []), id])];
    if (conversation === currentConversation) findMessageRow(id)?.remove();
    saveArchive(conversation);
  }

  async function restoreArchivedReplies(archiveOwner, updates) {
    if (archiveOwner !== getConversationOwner()) return;
    try {
      const changes = await archive.resolveReceipts(archiveOwner, updates);
      if (archiveOwner !== getConversationOwner()) return;
      for (const change of changes) {
        const entry = loadedConversations.get(change.id);
        if (!entry) continue;
        entry.lastActivityAt = Math.max(conversationActivity(entry), change.lastActivityAt);
        for (const reply of change.replies) {
          const index = entry.messages.findIndex(message => message.id === reply.id && message.receipt);
          if (index < 0) continue;
          entry.messages[index] = reply;
          if (entry === currentConversation) findMessageRow(reply.id)?.replaceWith(restoreMessage(reply));
        }
      }
    } catch {
      if (archiveOwner === getConversationOwner() && root.dataset.topic === 'ai-history') {
        archiveStatus.textContent = 'AIの回答は下の一覧で確認できます。会話の履歴への保存を確認できませんでした。';
      }
    }
  }

  function canReopenCurrent(archiveOwner) {
    return archiveOwner !== null && currentConversation?.owner === archiveOwner &&
      conversationWithinRetention(currentConversation) && hasQuestion(currentConversation);
  }

  async function showArchiveList() {
    const read = ++archiveRead;
    const archiveOwner = getConversationOwner();
    const summary = archiveOwner ? 'このブラウザの直近7日間の会話です。' : 'このタブを開いてからの会話です。';
    returnButton.disabled = !canReopenCurrent(archiveOwner);
    archiveList.replaceChildren();
    if (archiveOwner === null) {
      archiveStatus.textContent = accountStatus.textContent;
      return;
    }
    archiveStatus.textContent = '会話の履歴を読み込んでいます…';
    const { conversations, failed } = await archive.list(archiveOwner);
    if (read !== archiveRead || archiveOwner !== getConversationOwner() || root.dataset.topic !== 'ai-history' || root.hidden) return;
    archiveStatus.textContent = failed ? '保存した会話を読み込めませんでした。このタブの会話を表示します。' :
      (conversations.length ? summary : 'まだ会話の記録がありません。');
    returnButton.disabled = !canReopenCurrent(archiveOwner) && !conversations.length;
    for (const item of conversations) {
      const entry = button('', () => openSavedConversation(item.id));
      if (item.id === currentConversation?.id) entry.setAttribute('aria-current', 'true');
      const activity = conversationActivity(item);
      const time = element('time', '', archiveDate.format(activity));
      time.dateTime = new Date(activity).toISOString();
      entry.append(element('strong', '', item.title), element('span', '', [item.unit, item.label].filter(Boolean).join('　')), time);
      const firstQuestion = item.messages.find(message => message.speaker === 'student')?.blocks.find(block => block.kind === 'text');
      if (firstQuestion?.text) entry.append(element('span', 'senpai-conversation-preview', firstQuestion.text));
      archiveList.append(entry);
    }
  }

  async function openSavedConversation(id) {
    const archiveOwner = getConversationOwner();
    if (archiveOwner === null) return;
    const read = ++archiveRead;
    const { conversations } = await archive.list(archiveOwner);
    if (read !== archiveRead || archiveOwner !== getConversationOwner() || root.dataset.topic !== 'ai-history' || root.hidden) return;
    const saved = id ? conversations.find(item => item.id === id) : conversations.find(hasQuestion) ?? conversations[0];
    if (!saved) {
      if ((!id || id === currentConversation?.id) && canReopenCurrent(archiveOwner)) returnToConversation();
      else showArchiveList();
      return;
    }

    if (saved.id === currentConversation?.id) {
      returnToConversation();
      return;
    }
    clearConversationView();
    // このタブで受付中の回答は、開き直す前と同じ会話オブジェクトへ届く。
    const loaded = loadedConversations.get(saved.id);
    const selected = loaded ? Object.assign(loaded, mergeConversation(saved, loaded)) : saved;
    showConversation(selected);
    desk.resume();
    open('conversation');
    requestAnimationFrame(() => {
      if (currentConversation !== selected || !conversationVisible()) return;
      content.scrollTop = content.scrollHeight;
      lastScrollTop = content.scrollTop;
    });
  }

  function clearConversationView() {
    currentDiagnosis = lastConversationFocus = currentConversation = guestTransfer = null;
    desk.reset();
    privateAdvice.leaveConversation();
    transcript.replaceChildren();
    mode = '';
    presentComposer(null);
  }

  function clearArchiveView() {
    archiveRead++;
    returnButton.disabled = true;
    archiveList.replaceChildren();
    adviceHistory.replaceChildren();
  }

  function showConversationContent(show) {
    if (show) {
      if (transcript.parentNode !== conversation) conversation.append(transcript);
      if (composer.previousElementSibling !== content) content.after(composer);
    } else {
      transcript.remove();
      composer.remove();
    }
  }

  function syncArchiveOwner() {
    const next = getConversationOwner();
    const wasChecking = checkingOwner;
    const hadFocus = root.contains(document.activeElement);
    if (next === null) {
      if (!checkingOwner) {
        checkingOwner = true;
        clearArchiveView();
        archiveWarning.hidden = true;
      }
      const { state, canConnect } = privateAdviceConnection();
      const message = state === 'checking' ? '学校アカウントを確認しています。'
        : '会話履歴とAI相談を使うには、元の学校アカウントに再接続してください。';
      if (accountStatus.textContent !== message) accountStatus.textContent = message;
      if (root.dataset.topic === 'ai-history' && archiveStatus.textContent !== message) archiveStatus.textContent = message;
      reconnect.hidden = state === 'checking';
      reconnect.disabled = canConnect !== true;
      accountCheck.hidden = false;
      showConversationContent(state !== 'checking' && currentConversation?.owner === null);
      if (hadFocus && !root.contains(document.activeElement) && !root.hidden) content.focus({ preventScroll: true });
      if (state !== 'checking' && pendingOpening && conversationPanelOpen()) {
        const { start } = pendingOpening;
        pendingOpening = null;
        startLocalConversation(start);
      }
      return;
    }

    const changed = owner !== next;
    const continuation = changed && !owner && next && guestTransfer?.conversation === currentConversation &&
      !root.hidden && root.dataset.topic === 'conversation' ? guestTransfer.snapshot : null;
    const pending = pendingOpening;
    const parked = !changed && conversationWithinRetention(parkedConversation) ? parkedConversation : null;
    pendingOpening = null;
    checkingOwner = false;
    if (wasChecking && currentConversation?.owner === null) {
      clearConversationView();
      if (hasQuestion(parked)) {
        showConversation(parked);
        desk.resume();
      }
    }
    parkedConversation = null;
    if (changed) {
      owner = next;
      pendingArchiveSaves.clear();
      loadedConversations.clear();
      clearArchiveView();
      clearConversationView();
      privateAdvice.clearAccount();
      archiveWarning.hidden = true;
    }
    if (wasChecking) {
      if (document.activeElement === reconnect) content.focus({ preventScroll: true });
      accountCheck.hidden = true;
      showConversationContent(true);
      guestTransfer = null;
    }
    for (const item of pendingArchiveSaves) saveArchive(item);
    pendingArchiveSaves.clear();
    if (hadFocus && !root.contains(document.activeElement) && !root.hidden) content.focus({ preventScroll: true });
    if (continuation) {
      offerConnectedAdvice(continuation);
    } else if (!root.hidden && root.dataset.topic === 'ai-history' && (changed || wasChecking)) {
      showArchiveList();
    } else if (conversationPanelOpen() && (wasChecking || changed)) {
      if (pending && (!changed || pending.replayAcrossAccounts)) pending.start();
      else if (!currentConversation) {
        if (parked?.label === '使い方の相談') {
          beginConversation(parked.title, parked.label);
          desk.open();
        } else welcome();
      }
    }
    return changed || wasChecking;
  }

  function connectFromAdvice(snapshot, conversation) {
    const connection = privateAdviceConnection();
    if (!connection.canConnect || conversation !== currentConversation) return;
    if (getConversationOwner() === '' && currentRun() === snapshot.runId) guestTransfer = { snapshot, conversation };
    connectSchoolAccount();
  }

  function offerConnectedAdvice(snapshot) {
    const focus = canFocusConversation();
    beginConversation(snapshot.title, snapshot.kind === 'error' ? '実行エラーの確認' : '出力の見直し');
    const current = currentConversation;
    const prompt = element('div', 'senpai-pending');
    const status = element('p', '', '学校アカウントに接続しました。接続前の実行について相談を続けられます。');
    status.setAttribute('role', 'status');
    const proceed = button('送信内容を確認', () => {
      if (!conversationVisible() || current !== currentConversation || current.owner !== getConversationOwner()) return;
      prompt.remove();
      const request = chatMessage('student', '接続前の実行について相談します。');
      request.body.append(codeSnapshot('接続前のコードと結果', snapshot.code,
        snapshot.kind === 'error' ? 'エラーの概要' : '実行結果', snapshot.evidence));
      appendMessage(request.row);
      rememberMessage(request.row, current);
      openAdvice(snapshot, { fromConnection: true });
    });
    prompt.append(status, helpChatChoices(proceed));
    appendMessage(prompt);
    if (focus && conversationVisible()) proceed.focus({ preventScroll: true });
  }

  function syncTopic() {
    const id = root.querySelector('.tool-help__topics').value;
    if (root.dataset.topic === 'error-guide' && id !== 'error-guide') errorGuide.replaceChildren();
    root.dataset.topic = id;
    lastScrollTop = content.scrollTop;
    scrollTarget = undefined;
    const chat = id === 'conversation';
    const readingHistory = id === 'ai-history';
    const fromChat = id === 'profile' || id === 'error-guide';
    heading.textContent = fromChat ? root.querySelector('.tool-help__topics').selectedOptions[0].textContent
      : readingHistory ? '会話履歴' : chat ? '相談' : '学習のヘルプ';
    headingElement.setAttribute('aria-label', chat ? 'Python講座の相談' : heading.textContent);
    topicLabel.hidden = chat || readingHistory || fromChat;
    about.hidden = standaloneHelp.hidden = fromChat;
    content.setAttribute('aria-label', chat ? '相談の会話' : topicLabel.hidden ? heading.textContent : '選択した項目の説明');
    backButton.hidden = !chat && !fromChat;
    if (id !== 'error-guide') guideReturnsToLesson = false;
    const backLabel = guideReturnsToLesson ? '教材に戻る' : fromChat ? '会話に戻る' : '会話履歴に戻る';
    backButton.setAttribute('aria-label', backLabel);
    setWorkTooltip(backButton, backLabel);
    backButton.setAttribute('aria-controls', guideReturnsToLesson ? 'py21-lesson-material' : fromChat ? conversation.id : history.id);
    if (readingHistory) {
      showArchiveList();
      privateAdvice.showHistory();
    }
  }

  function open(id, source) {
    if (source && !root.contains(source)) origin = source;
    shell.open(id);
    if (root.hidden) return;
    syncTopic();
    updatePlacement();
    if (topicLabel.hidden) content.focus({ preventScroll: true });
  }

  function startLocalConversation(start) {
    if (checkingOwner && currentConversation?.owner !== null) {
      parkedConversation = currentConversation;
      clearConversationView();
      showConversationContent(true);
    }
    start();
  }

  function openLocalConversation(start, source, { replayAcrossAccounts = true } = {}) {
    syncArchiveOwner();
    open('conversation', source);
    if (!conversationPanelOpen()) return;
    if (checkingOwner && privateAdviceConnection().state === 'checking') {
      pendingOpening = { start, replayAcrossAccounts };
      return;
    }
    startLocalConversation(start);
  }

  function welcome() {
    beginConversation('パイソン先輩', '学習の相談');
    desk.openSenpai();
  }

  function startNewConversation() {
    openLocalConversation(welcome);
  }

  function openSenpai() {
    if (!root.hidden && root.dataset.minimized === 'true') root.querySelector('[data-help-minimize]').click();
    openLocalConversation(() => {
      if (!currentConversation) welcome();
      else renewExpiredConversation();
    }, residentButton);
  }

  function openHelp(source = opener) {
    openLocalConversation(() => {
      if (!currentConversation) beginConversation('情報科ヘルプデスク', '使い方の相談');
      desk.open();
    }, source);
  }

  function openGuideKeyboard(symbol) {
    openLocalConversation(() => {
      beginConversation('パイソン先輩', '記号の入力方法');
      desk.openKeyboardSymbol(symbol);
    }, guideAction);
  }

  function openDeskInConversation(conversation) {
    if (conversation === currentConversation && conversationVisible()) desk.open(false, 'ヘルプデスクで調べる');
  }

  async function handoff(conversation) {
    if (!conversationVisible() || !canStartTurn(conversation)) return;
    const question = chatMessage('student', 'まだ解決できませんでした。');
    appendMessage(question.row);
    rememberMessage(question.row, conversation);
    const reply = chatMessage('senpai');
    reply.body.append(helpChatTyping());
    appendMessage(reply.row, true);
    await replyDelay();
    if (conversation.owner !== owner) return;
    reply.body.replaceChildren(element('p', '', 'システムの不具合の可能性もあるので、ヘルプデスクに引き継ぎます。'));
    rememberMessage(reply.row, conversation);
    await writeReply(reply.row, conversation);
    if (currentConversation !== conversation) return;
    await replyDelay();
    if (currentConversation === conversation) desk.open(true);
  }

  // 早見表は会話に発言を加えずに開く。元の選択肢や相談文、実習の状態はそのまま残す。
  function openErrorGuide(selected, source) {
    if (!canReadErrors() || !source.isConnected) return;
    const fromLesson = !root.contains(source);
    if (fromLesson) {
      closeMenus();
      hideTooltip?.();
    } else if (conversationVisible()) lastConversationFocus = source;
    // 教材から初めて開いたときに空の会話やヘルプデスクを作らない。
    guideReturnsToLesson = fromLesson && (root.hidden || root.dataset.minimized === 'true' ||
      !currentConversation || guideReturnsToLesson);
    const target = renderErrorGuide(errorGuide, selected);
    open('error-guide', source);
    if (root.hidden || root.dataset.topic !== 'error-guide') return;
    target.focus({ preventScroll: true });
    content.scrollTop = 0;
    requestAnimationFrame(() => { if (root.dataset.topic === 'error-guide') content.scrollTop = 0; });
  }

  function errorGuideButton(selected = null) {
    const label = selected ? selected.entry.name + ' の例を見る' : 'エラー早見表を開く';
    const control = button(label, () => openErrorGuide(selected, control));
    control.className = 'senpai-guide-link';
    control.setAttribute('aria-controls', errorGuide.id);
    return control;
  }

  function openProfile(source) {
    if (!conversationVisible()) return;
    lastConversationFocus = source;
    const reply = source.closest('.senpai-reply');
    const speaker = reply.dataset.speaker;
    const character = profiles[speaker];
    const name = element('h3', '', reply.querySelector('.senpai-name').textContent);
    name.id = 'senpai-profile-name';
    name.tabIndex = -1;
    profile.dataset.speaker = speaker;
    const notice = element('p', 'senpai-profile-notice muted');
    notice.setAttribute('role', 'status');
    const actions = element('div', 'senpai-profile-actions');
    const permitted = character.actions.filter(([,choose]) => !exerciseMode() || choose !== desk.openCodeGuide);
    actions.append(...permitted.map(([label, choose]) => button(label, () => {
      if (desk.answering) {
        notice.textContent = '返事が届いてから、もう一度選んでください。';
        return;
      }
      returnToConversation();
      if (conversationVisible()) choose();
    })));
    if (speaker === 'senpai') actions.prepend(errorGuideButton());
    profile.replaceChildren(avatar(character.face), name, element('p', 'senpai-profile-message', character.message),
      element('p', 'senpai-profile-description', exerciseMode() && speaker === 'senpai'
        ? '演習ではキーボードの記号の場所を案内します。' : character.description), actions, notice);
    open('profile');
    if (root.dataset.topic !== 'profile') return;
    content.scrollTop = 0;
    requestAnimationFrame(() => { if (root.dataset.topic === 'profile') content.scrollTop = 0; });
    name.focus({ preventScroll: true });
  }

  function openHistory() {
    syncArchiveOwner();
    open('ai-history');
    content.scrollTop = 0;
  }

  function returnToConversation() {
    if (root.dataset.topic === 'error-guide' && guideReturnsToLesson) {
      shell.close(false);
      return;
    }
    const previous = lastConversationFocus;
    if (!currentConversation) openHelp(origin);
    else {
      open('conversation');
      if (currentConversation.owner === getConversationOwner() && renewExpiredConversation()) return;
      focusVisible(previous, content);
    }
  }

  function openAdvice(snapshot, options) {
    if (exerciseMode()) return;
    syncArchiveOwner();
    if (!currentConversation || checkingOwner || (!options?.fromConnection && currentRun() !== snapshot.runId)) return;
    if (!canStartTurn(currentConversation)) return;
    if (!conversationVisible()) open('conversation');
    mode = 'ai';
    privateAdvice.open(snapshot, currentConversation, options);
  }

  root.querySelector('.tool-help__topics').addEventListener('change', () => {
    if (!root.querySelector('.tool-help__topics').value || root.querySelector('.tool-help__topics').value === 'conversation') {
      returnToConversation();
    } else syncTopic();
  });
  const observer = new MutationObserver(records => {
    updatePlacement();
    if (records.some(record => record.attributeName === 'hidden') && root.hidden) {
      pendingOpening = null;
      focusVisible(restoreTarget(), residentButton);
    }
  });
  observer.observe(root, { attributes: true, attributeFilter: ['hidden', 'data-minimized'] });
  window.addEventListener('resize', updatePlacement);
  window.visualViewport?.addEventListener('resize', updatePlacement);
  autoCallout.addEventListener('change', () => updateCallout());
  window.addEventListener('scroll', schedulePlacement, { capture: true, passive: true });
  document.addEventListener('py47-frame', schedulePlacement);
  window.addEventListener('resize', schedulePlacement);
  window.visualViewport?.addEventListener('resize', schedulePlacement);
  const clearance = new ResizeObserver(schedulePlacement);
  clearance.observe(resident);
  clearance.observe($('workspace'));
  const header = $('editor-header');
  if (header) new ResizeObserver(() => requestAnimationFrame(updatePlacement)).observe(header);

  root.addEventListener('pointerdown', event => {
    if (event.button === 0 && roomToDock() && event.target.closest('.tool-help__move')) {
      dockDrag = { id: event.pointerId, x: event.clientX, wasDocked: preferred.docked };
    }
  }, true);
  window.addEventListener('pointermove', event => {
    if (dockDrag?.id !== event.pointerId || !preferred.docked || dockDrag.x - event.clientX < 24) return;
    preferred.docked = false;
    updatePlacement();
  }, true);
  window.addEventListener('pointerup', event => {
    if (dockDrag?.id !== event.pointerId) return;
    if (roomToDock() && Math.abs(event.clientX - dockDrag.x) > 12 && event.clientX > innerWidth - 30) preferred.docked = true;
    dockDrag = null;
    updatePlacement();
    saveDock();
  }, true);
  function cancelDock() {
    if (!dockDrag) return;
    preferred.docked = dockDrag.wasDocked;
    dockDrag = null;
    updatePlacement();
  }
  window.addEventListener('pointercancel', cancelDock, true);
  window.addEventListener('blur', cancelDock);
  root.addEventListener('keydown', event => { if (event.key === 'Escape') cancelDock(); }, true);

  divider.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    widthDrag = { x: event.clientX, width: clampWidth(preferred.width) };
    divider.setPointerCapture(event.pointerId);
  });
  divider.addEventListener('pointermove', event => {
    if (!widthDrag || !divider.hasPointerCapture(event.pointerId)) return;
    preferred.width = clampWidth(widthDrag.width + widthDrag.x - event.clientX);
    updatePlacement();
  });
  divider.addEventListener('pointerup', () => { widthDrag = null; saveDock(); });
  divider.addEventListener('pointercancel', () => {
    if (!widthDrag) return;
    preferred.width = widthDrag.width;
    widthDrag = null;
    updatePlacement();
  });
  divider.addEventListener('keydown', event => {
    const direction = event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    preferred.width = clampWidth(clampWidth(preferred.width) + direction * (event.shiftKey ? 64 : 16));
    updatePlacement();
    saveDock();
  });

  let frame, limited = false;
  function update() {
    const showGuide = canReadErrors();
    root.toggleAttribute('data-can-read-errors', !!showGuide);
    if (!showGuide && !root.hidden && root.dataset.topic === 'error-guide') returnToConversation();
    if (limited !== exerciseMode()) {
      limited = exerciseMode();
      if (limited && (currentDiagnosis || mode === 'ai' || root.dataset.topic === 'profile')) {
        clearConversationView();
        if (!root.hidden) openSenpai();
      }
    }
    const ownerChanged = syncArchiveOwner();
    const changed = privateAdvice.refresh();
    privateAdvice.update();
    if ((changed || ownerChanged) && !root.hidden && root.dataset.topic === 'ai-history') privateAdvice.showHistory();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const latest = guide();
      if (latest?.key !== suggestion?.key || latest?.text !== suggestion?.text || latest?.symbol !== suggestion?.symbol) {
        stopGuideRotation();
        requestedExpansion = false;
        tipIndex = 0;
        // 自動で切り替える声かけは読み上げに割り込ませない。
        if (!codeTip) tipStatus.textContent = latest?.text ?? '';
      }
      suggestion = latest;
      if (suggestion) {
        setFace(portrait.querySelector('img'), suggestion.face || 'normal');
        if (suggestion.symbol && guideKeyboardLayout === undefined) {
          guideKeyboardLayout = null;
          loadKeyboardLayout().then(layout => {
            guideKeyboardLayout = layout;
            updateCallout();
          });
        }
      }
      if (currentDiagnosis?.stale) {
        const stale = currentRun() !== currentDiagnosis.runId;
        currentDiagnosis.stale.hidden = !stale;
        if (currentDiagnosis.ask) currentDiagnosis.ask.disabled = stale;
      }
      updateCallout();
    });
  }

  function showFollowUps(row, diagnosis, conversation, questions, deskAvailable) {
    const options = element('div', 'choices');
    const group = helpChatChoices(options);
    options.append(...questions.map(item => button(item.question, async () => {
      if (!group.isConnected || !conversationVisible() || currentDiagnosis !== diagnosis ||
          !canStartTurn(conversation) || !canRemember(conversation)) return;
      const question = chatMessage('student', item.question);
      appendMessage(question.row);
      rememberMessage(question.row, conversation);

      const reply = chatMessage('senpai');
      reply.body.append(helpChatTyping());
      appendMessage(reply.row, true);
      removeChoices(group);
      await replyDelay();
      if (!canRemember(conversation)) return;
      reply.body.replaceChildren(element('p', '', item.reply));
      if (item.example) reply.body.append(element('pre', '', item.example));
      rememberMessage(reply.row, conversation);
      await writeReply(reply.row, conversation);
      if (currentDiagnosis !== diagnosis) return;

      reply.body.append(diagnosis.stale);
      showFollowUps(reply.row, diagnosis, conversation, questions.filter(question => question !== item), deskAvailable);
      update();
    })));
    options.append(errorGuideButton(diagnosis.guide), button(keyboardQuestion, desk.openKeyboard));
    if (deskAvailable) options.append(button('ヘルプデスクで調べる', () => openDeskInConversation(conversation)));
    showReplyChoices(row, group);
  }

  function localHint(options) {
    openLocalConversation(() => {
      if (currentRun() === options.runId) renderLocalHint(options);
      else if (!currentConversation) welcome();
    }, options.source, { replayAcrossAccounts: false });
  }

  async function renderLocalHint({ runId, title, heading, error, errorName, line, locationSource, code, output, diagnostic, hint, followUps, consultation, newConversation }) {
    if (!newConversation && currentDiagnosis?.runId === runId &&
        currentDiagnosis.line === line && currentDiagnosis.locationSource === locationSource) return;

    beginConversation(title, error ? errorName || '実行エラーの確認' : '出力の見直し');
    const conversation = currentConversation;
    const guide = diagnostic && canReadErrors() ? guideForError(errorName, diagnostic.message, diagnostic.quoteDelimiters) : null;
    const diagnosis = { runId, line, locationSource, guide };
    hint = guideHint(guide, hint);
    currentDiagnosis = diagnosis;
    await replyDelay();
    if (currentDiagnosis !== diagnosis) return;
    if (currentRun() !== runId) {
      transcript.append(element('p', 'muted', 'コードや入力を変更しました。もう一度実行して結果を確認してください。'));
      return;
    }

    const place = line ? (locationSource === 'setup' ? '準備コードの' : '') + line + '行目' : '';
    const question = error
      ? (place ? place + 'でエラーが出ました。どこを確認すればいいですか？' : 'このエラーは、どこを確認すればいいですか？')
      : 'この出力は、どこを確認すればいいですか？';
    const context = chatMessage('student', question);
    context.body.append(codeSnapshot(error ? '実行時のコードとエラー' : '実行時のコードと出力',
      code, error ? '実行エラー' : '実行結果', error || output));
    appendMessage(context.row);
    rememberMessage(context.row, conversation);

    const { row, body } = chatMessage('senpai');
    const typing = helpChatTyping();
    body.append(typing);
    appendMessage(row);
    await replyDelay();
    if (!canRemember(conversation)) return;

    typing.remove();
    body.append(element('h3', 'senpai-hint-title', heading), element('p', '', hint.summary));
    if (hint.steps.length) {
      const steps = element('ul');
      steps.append(...hint.steps.map(step => element('li', '', step)));
      body.append(steps);
    }
    if (hint.example) body.append(element('pre', '', hint.example));
    rememberMessage(row, conversation);
    if (currentDiagnosis !== diagnosis) return;

    const stale = element('p', 'senpai-stale muted', '前の実行についてのヒントです。');
    stale.hidden = true;
    diagnosis.stale = stale;
    body.append(stale);
    const adviceState = privateAdviceConnection().state;
    const adviceUnavailable = conversation.owner === null || ['restricted', 'unavailable'].includes(adviceState);
    if (consultation && adviceUnavailable) {
      body.append(element('p', 'senpai-advice-notice', conversation.owner === null
        ? 'AI相談を利用するには、学校アカウントに再接続してください。'
        : adviceState === 'restricted' ? 'この学校アカウントではAI相談を利用できません。'
          : 'このページではAI相談を利用できません。'));
    }
    await writeReply(row, conversation);
    if (currentDiagnosis !== diagnosis) return;

    if (consultation && !adviceUnavailable) {
      const actions = element('div', 'senpai-hint-actions');
      const options = element('div', 'choices');
      const agreedMode = privateAdvice.consentMode();
      const ask = button('それでもわからない', () => openAdvice(consultation, { agreedMode }));
      diagnosis.ask = ask;
      options.append(ask);
      if (error) {
        options.prepend(errorGuideButton(guide));
        options.append(button(keyboardQuestion, desk.openKeyboard));
        const destination = { preview: '検証用のAI相談', openai: 'OpenAIのAI相談' }[agreedMode];
        const notice = element('p', 'senpai-advice-notice', destination
          ? '実行時のコードとエラーの概要を、' + destination + 'へ送ります。'
          : '学校アカウントに接続すると、実行時のコードとエラーの概要をAI相談へ送れます。');
        notice.id = 'senpai-consent-' + conversation.id;
        ask.setAttribute('aria-describedby', notice.id);
        const details = codeSnapshot('AIに送る内容を確認', consultation.code, 'エラーの概要', consultation.evidence);
        actions.append(notice, details);
      }
      actions.append(helpChatChoices(options));
      showReplyChoices(row, actions);
    } else if (error || consultation) {
      showFollowUps(row, diagnosis, conversation, followUps || [], !!consultation);
    }
    update();
  }

  update();
  function prepareLessonErrors(content, questionId) {
    linkLessonErrors(content, questionId, openErrorGuide);
  }

  return { root, openHelp, localHint, update, explainCode, prepareLessonErrors };
}
