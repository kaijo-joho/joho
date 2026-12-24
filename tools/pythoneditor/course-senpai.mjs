import { createCourseHelpDesk, schoolConsultationsLink } from './course-help-desk.mjs?v=conversation1';
import { chatAvatar as avatar, chatButton as button, chatElement as element, chatMessage, codeSnapshot, setChatFace as setFace } from './course-chat.mjs?v=1';
import { createCoursePrivateAdvice } from './course-private-advice.mjs?v=conversation1';
import { setWorkTooltip } from './course-work-status.mjs?v=20261221-step-icons';
const geometryKey = 'joho.pythoneditor.senpai-window.v1';
const dockKey = 'joho.pythoneditor.senpai-dock.v1';
const calloutKey = 'joho.pythoneditor.senpai-callout.v1';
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
    return { docked: value?.docked === true, width: Number.isFinite(value?.width) ? value.width : 370 };
  } catch { return { docked: false, width: 370 }; }
}

export function createCourseSenpai({ root, opener, bounds, closeMenus, refreshEditor, currentRun, goToLine, guide,
  privateAdviceConnection, connectSchoolAccount, privateAdviceFailure, privateAdviceProblemTitle, openAdviceAuthorization }) {
  const documentRoot = document.body;
  const conversation = topic('conversation', '会話');
  const history = topic('ai-history', '自分の相談');
  history.id = 'senpai-history';
  const adviceHistory = element('div', 'senpai-ai-history');
  const transcript = element('div', 'senpai-transcript');
  transcript.setAttribute('role', 'log');
  transcript.setAttribute('aria-label', '相談の会話');
  const pendingNotice = element('div', 'senpai-pending');
  pendingNotice.hidden = true;
  pendingNotice.append(element('p', 'muted'), button('確認待ちの相談を見る', openHistory));
  conversation.append(pendingNotice, transcript);
  history.append(button('会話に戻る', returnToConversation), element('h3', '', 'パイソン先輩とのAI相談'), adviceHistory,
    element('h3', '', '先生への相談'), schoolConsultationsLink());
  const privateAdvice = createCoursePrivateAdvice({
    getConnection: privateAdviceConnection, connectSchoolAccount, onRpcError: privateAdviceFailure,
    history: adviceHistory, currentRun, pendingNotice, append: appendMessage, reveal: revealMessage,
    present: form => { if (mode === 'ai') presentComposer(form); },
    isActive: () => mode === 'ai', resume: snapshot => openAdvice(snapshot),
    openHelp: handoff, openHistory, openAuthorization: openAdviceAuthorization, problemTitle: privateAdviceProblemTitle
  });
  const legacyAdvice = $('legacy-error-advice-help');
  legacyAdvice?.replaceWith(element('p', '', '実行結果から相談を開くと、パイソン先輩がヒントを出します。使い方や先生への相談へ進むときは、同じ小窓で情報科ヘルプデスクに引き継げます。'));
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
  const tip = element('p');
  tip.setAttribute('role', 'status');
  const autoCallout = matchMedia('(min-width: 621px) and (min-height: 641px)');
  let suggestion, seenSuggestion, calloutChoice;
  try { if (sessionStorage.getItem(calloutKey) === 'closed') calloutChoice = false; } catch {}
  function chooseCallout(open) {
    calloutChoice = open;
    try {
      if (open) sessionStorage.removeItem(calloutKey);
      else sessionStorage.setItem(calloutKey, 'closed');
    } catch {}
    updateCallout();
  }
  const next = button('', () => {
    const target = suggestion?.target;
    // 現在の画面にある既存操作を実行する。画面切替などで消えた操作は押さない。
    if (!target?.isConnected || target.disabled || !target.getClientRects().length) return;
    if (suggestion.focusOnly) target.focus();
    else target.click();
  });
  const portrait = avatar('normal');
  const residentButton = button('', () => {
    if (!root.hidden) {
      if (root.dataset.minimized === 'true') root.querySelector('[data-help-minimize]').click();
      content.focus({ preventScroll: true });
      return;
    }
    chooseCallout(callout.hidden);
  });
  residentButton.setAttribute('aria-label', 'パイソン先輩の案内');
  residentButton.setAttribute('aria-controls', callout.id);
  residentButton.dataset.tip = 'パイソン先輩の案内を開く・閉じる';
  residentButton.append(portrait);
  resident.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || callout.hidden || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    chooseCallout(false);
    residentButton.focus();
  });
  callout.append(tip, next);
  resident.append(callout, residentButton);
  resident.hidden = true;
  documentRoot.append(resident);

  let origin = opener, currentDiagnosis = null, dockDrag, widthDrag;
  let mode = '', lastConversationFocus = null;
  const preferred = readDock();
  const roomToDock = () => innerWidth >= 1140;
  const availableWidth = () => Math.min(460, innerWidth - 770);
  const clampWidth = width => Math.max(300, Math.min(availableWidth(), width));
  function saveDock() {
    try { localStorage.setItem(dockKey, JSON.stringify(preferred)); } catch { /* 表示は続ける。 */ }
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
        preferred.width = 370;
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
  const composer = element('div', 'senpai-composer');
  content.after(composer);
  const desk = createCourseHelpDesk({
    append: appendMessage, reveal: revealMessage,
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

  function updateCallout() {
    resident.hidden = !suggestion;
    callout.hidden = !suggestion || !root.hidden || !(calloutChoice ?? autoCallout.matches);
    if (!callout.hidden) seenSuggestion = suggestion.key;
    const newGuide = root.hidden && callout.hidden && !!suggestion && suggestion.key !== seenSuggestion;
    residentButton.toggleAttribute('data-new-guide', newGuide);
    const label = root.hidden ? (newGuide ? 'パイソン先輩の新しい案内' : 'パイソン先輩の案内') : 'パイソン先輩の小窓へ';
    residentButton.setAttribute('aria-label', label);
    residentButton.dataset.tip = root.hidden ? 'パイソン先輩の案内を開く・閉じる' : label;
    residentButton.setAttribute('aria-controls', root.hidden ? callout.id : root.id);
    residentButton.setAttribute('aria-expanded', String(root.hidden ? !callout.hidden : root.dataset.minimized !== 'true'));
  }

  function conversationVisible() {
    return !root.hidden && root.dataset.minimized !== 'true' && root.dataset.topic === 'conversation';
  }

  function presentComposer(form) {
    if (composer.firstElementChild !== form) composer.replaceChildren(...(form ? [form] : []));
  }

  function revealMessage(row) {
    if (!conversationVisible() || !row.isConnected) return;
    const client = content.getBoundingClientRect();
    const message = row.getBoundingClientRect();
    if (message.top < client.top || message.bottom > client.bottom) {
      content.scrollTop += message.top - client.top - 8;
    }
  }

  function appendMessage(row, focus = false) {
    const following = content.scrollHeight - content.clientHeight - content.scrollTop < 72;
    if (!row.isConnected) transcript.append(row);
    if (!conversationVisible()) return;
    if (focus) {
      row.tabIndex = -1;
      row.focus({ preventScroll: true });
    }
    if (focus || following) requestAnimationFrame(() => revealMessage(row));
  }

  function syncTopic() {
    const id = root.querySelector('.tool-help__topics').value;
    root.dataset.topic = id;
    const chat = id === 'conversation';
    const readingHistory = id === 'ai-history';
    heading.textContent = readingHistory ? '自分の相談' : chat ? '相談' : '学習のヘルプ';
    heading.closest('h2').setAttribute('aria-label', chat ? 'Python講座の相談' : heading.textContent);
    topicLabel.hidden = chat || readingHistory;
    content.setAttribute('aria-label', readingHistory ? '自分の相談履歴' : chat ? '相談の会話' : '選択した項目の説明');
    historyButton.setAttribute('aria-pressed', String(readingHistory));
    if (readingHistory) privateAdvice.showHistory();
  }

  function open(id, source) {
    if (source && !root.contains(source)) origin = source;
    shell.open(id);
    if (root.hidden) return;
    syncTopic();
    updatePlacement();
    if (topicLabel.hidden) content.focus({ preventScroll: true });
  }

  function openHelp(source = opener) {
    open('conversation', source);
    if (conversationVisible()) desk.open();
  }

  function handoff() {
    open('conversation');
    if (conversationVisible()) desk.open(true);
  }

  function openHistory() {
    open('ai-history');
  }

  function returnToConversation() {
    const previous = lastConversationFocus;
    if (!transcript.childElementCount) openHelp(origin);
    else {
      open('conversation');
      focusVisible(previous, content);
    }
  }

  function openAdvice(snapshot) {
    if (currentRun() !== snapshot.runId) return;
    if (!conversationVisible()) open('conversation');
    mode = 'ai';
    privateAdvice.open(snapshot);
  }

  root.querySelector('.tool-help__topics').addEventListener('change', () => {
    if (!root.querySelector('.tool-help__topics').value || root.querySelector('.tool-help__topics').value === 'conversation') {
      returnToConversation();
    } else syncTopic();
  });
  let restoreOnClose = true;
  function clearEditorView() {
    if (root.hidden || root.dataset.compact !== 'true') return;
    restoreOnClose = false;
    shell.close(false);
  }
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
    const changed = privateAdvice.refresh();
    privateAdvice.update();
    if (changed && !root.hidden && root.dataset.topic === 'ai-history') privateAdvice.showHistory();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const latest = guide();
      // 手動で閉じた選択は保持し、手動で開いた吹き出しは案内が切り替わったら画面幅の既定に戻す。
      if (calloutChoice === true && suggestion?.key !== latest?.key) calloutChoice = undefined;
      suggestion = latest;
      if (suggestion) {
        if (tip.textContent !== suggestion.text) tip.textContent = suggestion.text;
        if (next.textContent !== (suggestion.action || '')) next.textContent = suggestion.action || '';
        next.hidden = !suggestion.target;
        setFace(portrait.querySelector('img'), suggestion.face || 'normal');
      }
      const run = currentRun();
      for (const row of transcript.querySelectorAll('[data-diagnostic-run]')) {
        const stale = String(run) !== row.dataset.diagnosticRun;
        row.querySelectorAll('[data-senpai-current]').forEach(control => { control.disabled = stale; });
        row.querySelector('.senpai-stale').hidden = !stale;
      }
      updateCallout();
    });
  }

  function localHint({ runId, title, heading, error, code, output, hint, lines, consultation, source }) {
    const sameRun = currentDiagnosis?.runId === runId;
    if (!sameRun || mode === 'desk') {
      mode = '';
      presentComposer(null);
    }
    open('conversation', source);
    if (!conversationVisible()) return;
    const context = sameRun ? currentDiagnosis.context : chatMessage('student');
    if (!sameRun || currentDiagnosis.code !== code) {
      context.body.replaceChildren(element('p', '', title),
        codeSnapshot(error ? '実行時のコードとエラー' : '実行時のコードと出力',
          code, error ? '実行エラー' : '実行結果', error || output));
    }
    if (!sameRun) appendMessage(context.row);
    const { row, body } = chatMessage('senpai');
    row.dataset.diagnosticRun = String(runId);
    body.append(element('h3', 'senpai-hint-title', heading), element('p', '', hint.summary));
    if (hint.steps.length) {
      const steps = element('ul');
      steps.append(...hint.steps.map(step => element('li', '', step)));
      body.append(steps);
    }
    if (hint.example) body.append(element('pre', '', hint.example));
    const stale = element('p', 'senpai-stale muted', '前の実行についてのヒントです。');
    stale.hidden = true;
    const actions = element('div', 'senpai-actions');
    for (const line of lines) {
      const jump = button(line.label, () => {
        if (currentRun() !== runId) return;
        clearEditorView();
        goToLine(line);
      });
      jump.dataset.senpaiCurrent = '';
      actions.append(jump);
    }
    if (consultation) {
      const ask = button(error ? 'このエラーを相談する' : '出力について相談する', () => openAdvice(consultation));
      ask.dataset.senpaiCurrent = '';
      actions.append(ask);
    }
    actions.append(button('ヘルプデスクに引き継ぐ', handoff));
    body.append(stale, actions);
    if (sameRun) currentDiagnosis.row.replaceWith(row);
    currentDiagnosis = { runId, row, context, code };
    appendMessage(row, true);
    update();
  }

  function reset() {
    currentDiagnosis = lastConversationFocus = null;
    desk.reset();
    privateAdvice.clearConversation();
    privateAdvice.refresh();
    transcript.replaceChildren();
    mode = '';
    presentComposer(null);
    if (!root.hidden) {
      restoreOnClose = false;
      shell.close(false);
    }
    update();
  }

  update();
  return { root, openHelp, localHint, reset, update };
}
