import { helpChatChoices, helpChatTyping } from '../shared/help-chat.mjs?v=1';
import { CourseChatArchive } from './course-chat-archive.mjs?v=2';
import { createCourseHelpDesk, schoolConsultationsLink } from './course-help-desk.mjs?v=senpai-reply-motion1';
import { chatAvatar as avatar, chatButton as button, chatElement as element, archiveChatMessage, chatMessage, codeSnapshot, replyDelay, setChatFace as setFace, showArchivedChatMessage, typeChatReply } from './course-chat.mjs?v=4';
import { createCoursePrivateAdvice } from './course-private-advice.mjs?v=senpai-reply-motion1';
import { keyboardQuestion } from './course-keyboard.mjs?v=6';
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
  use.setAttribute('href', 'step-icons.svg?v=20261224-help-frame#' + name);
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

export function createCourseSenpai({ root, opener, bounds, closeMenus, refreshEditor, currentRun, guide,
  unitTitle, getConversationOwner, privateAdviceConnection, connectSchoolAccount, privateAdviceFailure, privateAdviceProblemTitle, openAdviceAuthorization }) {
  const documentRoot = document.body;
  const conversation = topic('conversation', '会話');
  const history = topic('ai-history', '自分の相談');
  history.id = 'senpai-history';
  const archive = new CourseChatArchive();
  const archiveDate = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short' });
  const historyHome = element('div');
  const archiveList = element('div', 'senpai-archive-list');
  const archiveDetail = element('section', 'senpai-archive-detail');
  archiveDetail.hidden = true;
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
  historyHome.append(element('h3', '', '会話の履歴'), archiveStatus, archiveList,
    element('h3', '', 'パイソン先輩とのAI相談'), adviceHistory, element('h3', '', '先生への相談'), schoolConsultationsLink());
  history.append(button('会話に戻る', returnToConversation), historyHome, archiveDetail);
  const privateAdvice = createCoursePrivateAdvice({
    getConnection: privateAdviceConnection, connectSchoolAccount: connectFromAdvice, onRpcError: privateAdviceFailure,
    history: adviceHistory, currentRun, pendingNotice, append: appendMessage, reveal: revealMessage,
    writeReply, showReplyChoices, remember: rememberMessage, forgetMessage,
    activeConversation: () => currentConversation, restoreReplies: restoreArchivedReplies,
    present: form => { if (mode === 'ai') presentComposer(form); },
    isActive: () => mode === 'ai' && conversationVisible(), resume: openAdvice,
    handoff, openHelp: openDeskInConversation, openHistory, openAuthorization: openAdviceAuthorization, problemTitle: privateAdviceProblemTitle
  });
  const legacyAdvice = $('legacy-error-advice-help');
  legacyAdvice?.replaceWith(element('p', '', '「エラーを探す」で強調した行か行番号の⚠を押すと、パイソン先輩がヒントを出します。構文や字下げなどのヒントでは、下に出る質問を選んで詳しく聞けます。AI相談を利用できる実行エラーでは「それでもわからない」でAIに聞けます。AIを使えないときや、AIの回答でも解決しないときは、同じ小窓で情報科ヘルプデスクへ進めます。以前の会話は小窓上部の「自分の相談」で確認できます。学校アカウントに接続中は、このブラウザに7日間保存します。未接続の会話はこのタブの履歴に残ります。'));
  root.querySelector('[data-help-topic="about"]').replaceChildren(
    element('h3', '', 'このアプリについて'),
    element('p', '', 'Python講座 0.1.2 BETA・本番前検証版。海城中学高等学校 情報科 © 2026。'),
    element('p', '', '学校のMacのGoogle Chromeを推奨します。Pythonはブラウザ内で実行します。'),
    element('p', '', '作業はブラウザに保存します。学校アカウントへの接続中は、教材に応じてクラウドへの保存と試用提出が使えます。学校への相談はヘルプデスクの相談フォームから送信します。')
  );
  root.prepend(conversation, history);
  root.classList.add('senpai-window');

  const resident = element('aside', 'senpai-resident');
  resident.setAttribute('aria-label', 'パイソン先輩の案内');
  const callout = element('div', 'senpai-callout');
  callout.id = 'senpai-callout';
  const calloutContent = element('div', 'senpai-callout-content');
  calloutContent.id = 'senpai-callout-content';
  const tip = element('p');
  tip.setAttribute('role', 'status');
  const autoCallout = matchMedia('(min-width: 621px) and (min-height: 641px)');
  let suggestion, seenSuggestion, calloutChoice;
  try {
    const choice = sessionStorage.getItem(calloutKey);
    if (choice === 'open' || choice === 'closed') calloutChoice = choice === 'open';
  } catch {}
  function chooseCallout(expanded) {
    calloutChoice = expanded;
    try { sessionStorage.setItem(calloutKey, expanded ? 'open' : 'closed'); } catch {}
    updateCallout();
    (expanded ? collapseCallout : expandCallout).focus({ preventScroll: true });
  }
  const collapseCallout = button('', () => chooseCallout(false));
  collapseCallout.className = 'senpai-callout-collapse';
  collapseCallout.setAttribute('aria-label', 'パイソン先輩の案内を縮める');
  collapseCallout.dataset.tip = '案内を縮める';
  collapseCallout.append(window.JohoIcons ? JohoIcons.create('close') : '×');
  const expandCallout = button('・・・', () => chooseCallout(true));
  expandCallout.className = 'senpai-callout-expand';
  expandCallout.setAttribute('aria-label', 'パイソン先輩の案内を表示');
  expandCallout.setAttribute('aria-controls', calloutContent.id);
  const next = button('', () => {
    const target = suggestion?.target;
    // 現在の画面にある既存操作を実行する。画面切替などで消えた操作は押さない。
    if (!target?.isConnected || target.disabled || !target.getClientRects().length) return;
    if (suggestion.focusOnly) target.focus();
    else target.click();
  });
  const portrait = avatar('normal');
  const residentButton = button('', openSenpai);
  residentButton.setAttribute('aria-controls', root.id);
  residentButton.setAttribute('aria-haspopup', 'dialog');
  residentButton.append(portrait);
  resident.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || callout.hidden || calloutContent.hidden || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    chooseCallout(false);
  });
  calloutContent.append(collapseCallout, tip, next);
  callout.append(calloutContent, expandCallout);
  resident.append(callout, residentButton);
  resident.hidden = true;
  documentRoot.append(resident);

  let origin = opener, currentDiagnosis = null, dockDrag, widthDrag;
  let mode = '', lastConversationFocus = null;
  let owner = getConversationOwner() ?? '', currentConversation = null, archiveRead = 0;
  let archiveOpener, archiveSelection, guestTransfer;
  let checkingOwner = false;
  const archiveEntries = new Map();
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
  const historyButton = button('', () => {
    if (root.dataset.topic === 'ai-history') returnToConversation();
    else openHistory();
  });
  historyButton.append(courseIcon('history'));
  labelHelpIcon(historyButton, '自分の相談');
  historyButton.setAttribute('aria-controls', history.id);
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
      controls.append(historyButton, about, reset, dockButton);
      return controls;
    }
  });
  root.append(divider);
  const heading = root.querySelector('.tool-help__heading-text');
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
    append: appendMessage, remember: rememberMessage, writeReply, showReplyChoices, activeConversation: () => currentConversation,
    present: form => { mode = 'desk'; presentComposer(form); },
    isActive: () => mode === 'desk' && conversationVisible()
  });
  root.querySelector('option[value="ai-history"]').hidden = true;
  root.addEventListener('focusin', event => {
    if (conversationVisible() && (content.contains(event.target) || composer.contains(event.target))) {
      lastConversationFocus = event.target;
    }
  });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || root.dataset.topic !== 'ai-history' ||
        event.target.closest('details[open]')) return;
    event.preventDefault();
    event.stopPropagation();
    if (archiveDetail.hidden) returnToConversation();
    else returnToArchiveList();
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

  function updateCallout() {
    const opened = !root.hidden && root.dataset.minimized !== 'true';
    resident.hidden = !suggestion || opened;
    const expanded = calloutChoice ?? autoCallout.matches;
    callout.hidden = !suggestion || !root.hidden;
    calloutContent.hidden = !expanded;
    expandCallout.hidden = expanded;
    expandCallout.setAttribute('aria-expanded', String(expanded));
    callout.toggleAttribute('data-compact-callout', !expanded);
    if (!callout.hidden && expanded) seenSuggestion = suggestion.key;
    const newGuide = !callout.hidden && !expanded && suggestion.key !== seenSuggestion;
    callout.toggleAttribute('data-new-guide', newGuide);
    setWorkTooltip(expandCallout, newGuide ? '新しい案内を表示' : '案内を表示');
    const label = opened ? 'パイソン先輩の小窓へ' : 'パイソン先輩の小窓を開く';
    residentButton.setAttribute('aria-label', label);
    setWorkTooltip(residentButton, label);
    residentButton.setAttribute('aria-expanded', String(opened));
  }

  function conversationVisible() {
    return !checkingOwner && !root.hidden && root.dataset.minimized !== 'true' && root.dataset.topic === 'conversation';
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
    const first = choices.querySelector('button:not(:disabled):not([hidden]), a[href]:not([hidden]), summary');
    if (revealMessage(row, choices) && first && moveFocus && document.activeElement === row) {
      first.focus({ preventScroll: true });
    }
  }

  function appendMessage(row, focus = false, conversation = currentConversation) {
    if (conversation !== currentConversation) return;
    if (row.parentNode !== transcript) transcript.append(row);
    if (!conversationVisible()) return;
    if (focus) {
      followLatest = true;
      lastScrollTop = content.scrollTop;
      scrollTarget = undefined;
      row.tabIndex = -1;
      row.focus({ preventScroll: true });
    }
    requestAnimationFrame(() => revealMessage(row));
  }

  function beginConversation(title, label) {
    clearConversationView();
    currentConversation = {
      id: crypto.randomUUID(), owner, startedAt: Date.now(), unit: unitTitle, title, label, messages: []
    };
    content.scrollTop = 0;
    followLatest = true;
    lastScrollTop = 0;
    scrollTarget = undefined;
  }

  async function saveArchive(conversation) {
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

  function rememberMessage(row, conversation = currentConversation) {
    if (!conversation || conversation.owner !== owner) return;
    const message = archiveChatMessage(row);
    if (!message.blocks.length) return;
    const index = conversation.messages.findIndex(item => item.id === message.id);
    if (index < 0) conversation.messages.push(message);
    else conversation.messages[index] = message;
    if (conversation.owner === getConversationOwner()) saveArchive(conversation);
  }

  function forgetMessage(row, conversation) {
    if (!conversation || conversation.owner !== getConversationOwner()) return;
    conversation.messages = conversation.messages.filter(message => message.id !== row.dataset.chatMessage);
    if (conversation.messages.length) saveArchive(conversation);
  }

  async function restoreArchivedReplies(archiveOwner, updates) {
    if (archiveOwner !== getConversationOwner()) return;
    try {
      const changes = await archive.resolveReceipts(archiveOwner, updates);
      if (archiveOwner !== getConversationOwner()) return;
      for (const change of changes) {
        const entry = archiveEntries.get(change.id);
        for (const reply of change.replies) {
          if (entry) {
            const index = entry.messages.findIndex(message => message.id === reply.id);
            if (index >= 0) entry.messages[index] = reply;
          }
          if (archiveSelection === change.id && !archiveDetail.hidden) {
            archiveDetail.querySelector('[data-chat-message="' + reply.id + '"]')?.replaceWith(showArchivedChatMessage(reply));
          }
        }
      }
    } catch {
      if (archiveOwner === getConversationOwner() && root.dataset.topic === 'ai-history') {
        archiveStatus.textContent = 'AIの回答は下の一覧で確認できます。会話の履歴への保存を確認できませんでした。';
      }
    }
  }

  async function showArchiveList() {
    const read = ++archiveRead;
    const archiveOwner = getConversationOwner();
    const summary = archiveOwner ? 'このブラウザの直近7日間の会話です。' : 'このタブを開いてからの会話です。';
    archiveSelection = null;
    archiveDetail.replaceChildren();
    archiveDetail.hidden = true;
    historyHome.hidden = false;
    archiveEntries.clear();
    archiveList.replaceChildren();
    if (archiveOwner === null) {
      archiveStatus.textContent = accountStatus.textContent;
      return;
    }
    archiveStatus.textContent = '会話の履歴を読み込んでいます…';
    const { conversations, failed } = await archive.list(archiveOwner);
    if (read !== archiveRead || archiveOwner !== getConversationOwner()) return;
    archiveStatus.textContent = failed ? '保存した会話を読み込めませんでした。このタブの会話を表示します。' :
      (conversations.length ? summary : 'まだ会話の記録がありません。');
    for (const item of conversations) {
      archiveEntries.set(item.id, item);
      const entry = button('', () => showArchivedConversation(item, entry));
      const time = element('time', '', archiveDate.format(item.startedAt));
      time.dateTime = new Date(item.startedAt).toISOString();
      entry.append(element('strong', '', item.title), element('span', '', [item.unit, item.label].filter(Boolean).join('　')), time);
      archiveList.append(entry);
    }
  }

  function showArchivedConversation(item, trigger) {
    if (item.owner !== getConversationOwner()) return;
    archiveOpener = trigger;
    archiveSelection = item.id;
    historyHome.hidden = true;
    archiveDetail.hidden = false;
    const heading = element('h3', '', item.title);
    const meta = element('p', 'muted', [item.unit, item.label, archiveDate.format(item.startedAt)].filter(Boolean).join('　'));
    const messages = element('div', 'senpai-transcript');
    messages.append(...item.messages.map(showArchivedChatMessage));
    const back = button('履歴一覧に戻る', returnToArchiveList);
    archiveDetail.replaceChildren(back, heading, meta, messages);
    back.focus({ preventScroll: true });
    content.scrollTop = 0;
  }

  function returnToArchiveList() {
    archiveSelection = null;
    archiveDetail.hidden = true;
    archiveDetail.replaceChildren();
    historyHome.hidden = false;
    focusVisible(archiveOpener, content);
    if (archiveOpener?.isConnected) archiveOpener.scrollIntoView({ block: 'nearest' });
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
    archiveEntries.clear();
    archiveList.replaceChildren();
    archiveDetail.replaceChildren();
    archiveDetail.hidden = true;
    historyHome.hidden = false;
  }

  function syncArchiveOwner() {
    const next = getConversationOwner();
    if (next === null) {
      if (!checkingOwner) {
        checkingOwner = true;
        const hadFocus = root.contains(document.activeElement);
        clearArchiveView();
        transcript.remove();
        composer.remove();
        archiveWarning.hidden = true;
        if (hadFocus && !root.contains(document.activeElement)) content.focus({ preventScroll: true });
      }
      const { state, canConnect } = privateAdviceConnection();
      const message = state === 'checking' ? '学校アカウントを確認しています。'
        : '会話を続けるには、元の学校アカウントに再接続してください。';
      if (accountStatus.textContent !== message) accountStatus.textContent = message;
      if (root.dataset.topic === 'ai-history' && archiveStatus.textContent !== message) archiveStatus.textContent = message;
      reconnect.hidden = state === 'checking';
      reconnect.disabled = canConnect !== true;
      accountCheck.hidden = false;
      return;
    }

    const wasChecking = checkingOwner;
    const changed = owner !== next;
    const continuation = changed && !owner && next && guestTransfer?.conversation === currentConversation &&
      !root.hidden && root.dataset.topic === 'conversation' ? guestTransfer.snapshot : null;
    if (changed) {
      owner = next;
      clearArchiveView();
      clearConversationView();
      privateAdvice.clearAccount();
      archiveWarning.hidden = true;
    }
    if (wasChecking) {
      checkingOwner = false;
      accountCheck.hidden = true;
      conversation.append(transcript);
      content.after(composer);
      guestTransfer = null;
      if (!changed && currentConversation?.messages.length) saveArchive(currentConversation);
    }
    if (continuation) {
      offerConnectedAdvice(continuation);
    } else if (!root.hidden && root.dataset.topic === 'ai-history' && (changed || wasChecking)) {
      showArchiveList();
    } else if (changed && !root.hidden) {
      restoreOnClose = false;
      shell.close(false);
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
    if (conversationVisible()) proceed.focus({ preventScroll: true });
  }

  function syncTopic() {
    const id = root.querySelector('.tool-help__topics').value;
    root.dataset.topic = id;
    lastScrollTop = content.scrollTop;
    scrollTarget = undefined;
    const chat = id === 'conversation';
    const readingHistory = id === 'ai-history';
    heading.textContent = readingHistory ? '自分の相談' : chat ? '相談' : '学習のヘルプ';
    heading.closest('h2').setAttribute('aria-label', chat ? 'Python講座の相談' : heading.textContent);
    topicLabel.hidden = chat || readingHistory;
    content.setAttribute('aria-label', readingHistory ? '自分の相談履歴' : chat ? '相談の会話' : '選択した項目の説明');
    historyButton.setAttribute('aria-pressed', String(readingHistory));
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

  function openSenpai() {
    syncArchiveOwner();
    if (!root.hidden) {
      if (root.dataset.minimized === 'true') root.querySelector('[data-help-minimize]').click();
      content.focus({ preventScroll: true });
      return;
    }
    open('conversation', residentButton);
    if (!conversationVisible() || currentConversation) return;
    beginConversation('パイソン先輩', '学習の相談');
    desk.openSenpai();
  }

  function openHelp(source = opener) {
    syncArchiveOwner();
    open('conversation', source);
    if (!conversationVisible()) return;
    if (!currentConversation) beginConversation('情報科ヘルプデスク', '使い方の相談');
    desk.open();
  }

  function openDeskInConversation(conversation) {
    if (conversation === currentConversation && conversationVisible()) desk.open(false, 'ヘルプデスクで調べる');
  }

  async function handoff(conversation) {
    if (conversation !== currentConversation || !conversationVisible()) return;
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

  function openHistory() {
    syncArchiveOwner();
    open('ai-history');
  }

  function returnToConversation() {
    const previous = lastConversationFocus;
    if (!currentConversation) openHelp(origin);
    else {
      open('conversation');
      focusVisible(previous, content);
    }
  }

  function openAdvice(snapshot, options) {
    syncArchiveOwner();
    if (!currentConversation || checkingOwner || (!options?.fromConnection && currentRun() !== snapshot.runId)) return;
    if (!conversationVisible()) open('conversation');
    mode = 'ai';
    privateAdvice.open(snapshot, currentConversation, options);
  }

  root.querySelector('.tool-help__topics').addEventListener('change', () => {
    if (!root.querySelector('.tool-help__topics').value || root.querySelector('.tool-help__topics').value === 'conversation') {
      returnToConversation();
    } else syncTopic();
  });
  let restoreOnClose = true;
  const observer = new MutationObserver(records => {
    updatePlacement();
    if (records.some(record => record.attributeName === 'hidden') && root.hidden) {
      if (restoreOnClose) focusVisible(restoreTarget(), residentButton);
      restoreOnClose = true;
    }
  });
  observer.observe(root, { attributes: true, attributeFilter: ['hidden', 'data-minimized'] });
  window.addEventListener('resize', updatePlacement);
  window.visualViewport?.addEventListener('resize', updatePlacement);
  autoCallout.addEventListener('change', updateCallout);
  const header = $('editor-header');
  if (header) new ResizeObserver(updatePlacement).observe(header);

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

  let frame;
  function update() {
    const ownerChanged = syncArchiveOwner();
    const changed = privateAdvice.refresh();
    privateAdvice.update();
    if ((changed || ownerChanged) && !root.hidden && root.dataset.topic === 'ai-history') privateAdvice.showHistory();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const latest = guide();
      suggestion = latest;
      if (suggestion) {
        if (tip.textContent !== suggestion.text) tip.textContent = suggestion.text;
        if (next.textContent !== (suggestion.action || '')) next.textContent = suggestion.action || '';
        next.hidden = !suggestion.target;
        setFace(portrait.querySelector('img'), suggestion.face || 'normal');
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
          conversation.owner !== getConversationOwner()) return;
      group.remove();
      const question = chatMessage('student', item.question);
      appendMessage(question.row);
      rememberMessage(question.row, conversation);

      const reply = chatMessage('senpai');
      reply.body.append(helpChatTyping());
      appendMessage(reply.row, true);
      await replyDelay();
      if (conversation.owner !== owner) return;
      reply.body.replaceChildren(element('p', '', item.reply));
      if (item.example) reply.body.append(element('pre', '', item.example));
      rememberMessage(reply.row, conversation);
      await writeReply(reply.row, conversation);
      if (currentDiagnosis !== diagnosis) return;

      reply.body.append(diagnosis.stale);
      showFollowUps(reply.row, diagnosis, conversation, questions.filter(question => question !== item), deskAvailable);
      update();
    })));
    options.append(button(keyboardQuestion, desk.openKeyboard));
    if (deskAvailable) options.append(button('ヘルプデスクで調べる', () => openDeskInConversation(conversation)));
    showReplyChoices(row, group);
  }

  async function localHint({ runId, title, heading, error, errorName, line, locationSource, code, output, hint, followUps, consultation, source, newConversation }) {
    syncArchiveOwner();
    open('conversation', source);
    if (!conversationVisible()) return;
    if (!newConversation && currentDiagnosis?.runId === runId &&
        currentDiagnosis.line === line && currentDiagnosis.locationSource === locationSource) return;

    beginConversation(title, error ? errorName || '実行エラーの確認' : '出力の見直し');
    const conversation = currentConversation;
    const diagnosis = { runId, line, locationSource };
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
    if (conversation.owner !== owner) return;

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
    const adviceUnavailable = ['restricted', 'unavailable'].includes(adviceState);
    if (consultation && adviceUnavailable) {
      body.append(element('p', 'senpai-advice-notice', adviceState === 'restricted'
        ? 'この学校アカウントではAI相談を利用できません。'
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
  return { root, openHelp, localHint, update };
}
