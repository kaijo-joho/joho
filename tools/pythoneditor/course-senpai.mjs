import { courseHelpURL, mountCourseHelpDesk } from './course-help-desk.mjs?v=python-course-advice-recovery1';
import { createCoursePrivateAdvice } from './course-private-advice.mjs?v=20261224-help-frame';
import { setWorkTooltip } from './course-work-status.mjs?v=20261221-step-icons';
const geometryKey = 'joho.pythoneditor.senpai-window.v1';
const dockKey = 'joho.pythoneditor.senpai-dock.v1';
const calloutKey = 'joho.pythoneditor.senpai-callout.v1';
const $ = id => document.getElementById(id);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick) {
  const node = element('button', '', label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function avatar(face) {
  const circle = element('span', 'senpai-face');
  const image = element('img');
  image.alt = '';
  image.width = image.height = 32;
  circle.append(image);
  setFace(image, face);
  return circle;
}

function setFace(image, face) {
  const src = new URL('./senpai/' + face + '.png', import.meta.url).href;
  if (image.src !== src) image.src = src;
}

function independentHelpLink() {
  const link = element('a', '', '↗');
  link.href = courseHelpURL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  labelHelpIcon(link, 'Python講座のヘルプを別タブで開く');
  return link;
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

function reply(text, face = 'hint') {
  const row = element('div', 'senpai-reply');
  const bubble = element('div', 'senpai-message');
  const name = element('strong', 'senpai-name', 'パイソン先輩');
  bubble.append(name, element('p', '', text));
  row.append(avatar(face), bubble);
  return { row, bubble };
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
  const help = topic('help-desk', '情報科ヘルプデスク');
  const diagnosis = topic('code-help', 'コードの相談');
  const adviceHistory = topic('ai-history', '自分のAI相談');
  const pendingNotice = element('div', 'senpai-pending');
  pendingNotice.hidden = true;
  pendingNotice.append(element('p', 'muted'), button('確認待ちの相談を見る', () => open('ai-history', origin)));
  const privateAdvice = createCoursePrivateAdvice({
    getConnection: privateAdviceConnection, connectSchoolAccount, onRpcError: privateAdviceFailure,
    history: adviceHistory, currentRun, pendingNotice,
    openHelp: () => openHelp(origin), openHistory: () => open('ai-history', origin),
    openAuthorization: openAdviceAuthorization, problemTitle: privateAdviceProblemTitle
  });
  const noDiagnosis = element('p', '', 'コードを実行して「エラーを探す」か「出力を見直す」を押すと、ここにヒントが表示されます。');
  diagnosis.append(pendingNotice, noDiagnosis);
  const legacyAdvice = $('legacy-error-advice-help');
  legacyAdvice?.replaceWith(element('p', '', 'ヒントは「コードの相談」の小窓で確認します。先生への相談や使い方の案内は、情報科ヘルプデスクから開けます。'));
  root.querySelector('[data-help-topic="about"]').replaceChildren(
    element('h3', '', 'このアプリについて'),
    element('p', '', 'Python講座 0.1.2 BETA・本番前検証版。海城中学高等学校 情報科 © 2026。'),
    element('p', '', '学校のMacのGoogle Chromeを推奨します。Pythonはブラウザ内で実行します。'),
    element('p', '', '作業はブラウザに保存します。学校アカウントへの接続中は、教材に応じてクラウドへの保存と試用提出が使えます。学校への相談はヘルプデスクの相談フォームから送信します。')
  );
  root.prepend(diagnosis, help, adviceHistory);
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
      if (root.dataset.topic === 'help-desk') desk.open();
      else content.focus({ preventScroll: true });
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

  let origin = opener, currentDiagnosis = null, addressing = false, dockDrag, widthDrag;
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
  const dockIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  dockIcon.setAttribute('viewBox', '0 0 24 24');
  dockIcon.setAttribute('aria-hidden', 'true');
  dockIcon.setAttribute('focusable', 'false');
  const useDockIcon = document.createElementNS(dockIcon.namespaceURI, 'use');
  useDockIcon.setAttribute('href', 'step-icons.svg?v=20261224-help-frame#dock-right');
  dockIcon.append(useDockIcon);
  dockButton.append(dockIcon);
  const divider = button('', () => {});
  divider.className = 'senpai-dock-width';
  divider.setAttribute('aria-label', 'コードの相談の幅を変更');
  divider.dataset.tip = '矢印キーまたはドラッグで幅を変更';
  divider.hidden = true;
  const toCode = button('ヒント', () => open('code-help', origin));
  toCode.setAttribute('aria-label', 'コードの相談に戻る');
  toCode.hidden = true;
  const historyButton = button('自分のAI相談', () => {
    closeMenus();
    open('ai-history', historyButton);
  });
  historyButton.hidden = true;
  historyButton.setAttribute('aria-controls', root.id);
  opener.after(historyButton);

  // ヘルプデスクのボタンからは、前回が相談でも学校のヘルプ入口を開く。
  opener.addEventListener('click', event => {
    event.stopImmediatePropagation();
    closeMenus();
    openHelp(opener);
  }, true);

  const shell = globalThis.JohoToolHelpResizable.create({
    root, opener, title: '情報科ヘルプデスク', bounds,
    storageKey: geometryKey, frameResize: true, wideHeightRatio: .85,
    headerActions: ({ reset }) => {
      const controls = element('div', 'senpai-window-tools');
      const toHelp = button('ヘルプ', () => openHelp(origin));
      toHelp.className = 'senpai-other-view';
      const about = button('ⓘ', () => open('about', origin));
      labelHelpIcon(about, 'このアプリについて');
      labelHelpIcon(reset, '位置を戻す');
      if (window.JohoIcons) reset.replaceChildren(JohoIcons.create('restart'));
      else reset.textContent = '↺';
      reset.addEventListener('click', () => {
        preferred.docked = false;
        preferred.width = 370;
        saveDock();
        updatePlacement();
      });
      controls.append(toHelp, toCode, about, independentHelpLink(), reset, dockButton);
      return controls;
    }
  });
  root.append(divider);
  const heading = root.querySelector('.tool-help__heading-text');
  const topicLabel = root.querySelector('.tool-help__topic-label');
  const content = root.querySelector('.tool-help__content');
  const desk = mountCourseHelpDesk(help, {
    isActive: () => !root.hidden && root.dataset.minimized !== 'true' && root.dataset.topic === 'help-desk',
    onClose: () => shell.close(false)
  });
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

  function syncTopic() {
    const topicId = root.querySelector('.tool-help__topics').value;
    root.dataset.topic = topicId;
    addressing = topicId === 'code-help';
    const readingHistory = topicId === 'ai-history';
    heading.textContent = addressing ? 'コードの相談' : readingHistory ? '自分のAI相談' : '情報科ヘルプデスク';
    heading.closest('h2').setAttribute('aria-label', heading.textContent);
    topicLabel.hidden = addressing || readingHistory;
    content.setAttribute('aria-label', addressing ? 'パイソン先輩との相談' : readingHistory ? 'この単元のAI相談履歴' : '選択した項目の説明');
    root.querySelector('.senpai-other-view').hidden = topicId === 'help-desk';
    toCode.hidden = addressing || !currentDiagnosis;
    if (topicId === 'help-desk') desk.open();
    if (readingHistory) privateAdvice.showHistory();
  }

  function open(id, source) {
    if (source && !root.contains(source) && (root.hidden || id === 'code-help' || source === opener || source === historyButton)) origin = source;
    shell.open(id);
    if (root.hidden) return;
    syncTopic();
    updatePlacement();
    if (topicLabel.hidden) content.focus({ preventScroll: true });
  }

  function openHelp(source = opener) {
    open('help-desk', source);
  }

  root.querySelector('.tool-help__topics').addEventListener('change', () => {
    syncTopic();
    if (topicLabel.hidden) content.focus({ preventScroll: true });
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
    historyButton.hidden = !privateAdvice.allowed();
    const historyOption = root.querySelector('option[value="ai-history"]');
    historyOption.hidden = historyOption.disabled = historyButton.hidden;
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
      const stale = currentDiagnosis && currentRun() !== currentDiagnosis.runId;
      diagnosis.querySelectorAll('[data-senpai-current]').forEach(control => { control.disabled = Boolean(stale); });
      const note = diagnosis.querySelector('.senpai-stale');
      if (note) note.hidden = !stale;
      updateCallout();
    });
  }

  function localHint({ runId, title, heading, error, code, output, hint, lines, consultation, source }) {
    currentDiagnosis = { runId };
    const detail = element('details', 'senpai-run-details');
    detail.append(element('summary', '', error ? '実行時のコードとエラー' : '実行時のコードと出力'),
      element('pre', '', code), element('pre', '', error || output || '出力はありません。'));
    const context = element('div', 'senpai-context');
    context.append(element('p', '', title), detail);
    const { row, bubble } = reply(hint.summary);
    bubble.querySelector('p').before(element('h3', 'senpai-hint-title', heading));
    if (hint.steps.length) {
      const steps = element('ul');
      steps.append(...hint.steps.map(step => element('li', '', step)));
      bubble.append(steps);
    }
    if (hint.example) bubble.append(element('pre', '', hint.example));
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
      const ask = button(error ? 'このエラーを相談する' : '出力について相談する', () => {
        if (currentRun() !== runId) return;
        const panel = privateAdvice.card(consultation);
        diagnosis.querySelector('.senpai-private-advice')?.remove();
        diagnosis.append(panel);
        panel.tabIndex = -1;
        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'nearest' });
      });
      ask.dataset.senpaiCurrent = '';
      actions.append(ask);
      if (privateAdvice.allowed()) actions.append(button('自分のAI相談', () => open('ai-history', origin)));
    }
    const stale = element('p', 'senpai-stale muted', '表示中のヒントは前の実行についてのものです。');
    stale.hidden = true;
    diagnosis.replaceChildren(pendingNotice, context, stale, row, actions);
    content.scrollTop = 0;
    open('code-help', source);
    update();
  }

  function reset() {
    currentDiagnosis = null;
    privateAdvice.refresh();
    diagnosis.replaceChildren(pendingNotice, noDiagnosis);
    toCode.hidden = true;
    if ((addressing || root.dataset.topic === 'ai-history') && !root.hidden) {
      restoreOnClose = false;
      shell.close(false);
    }
    update();
  }

  update();
  return { root, openHelp, localHint, reset, update };
}
