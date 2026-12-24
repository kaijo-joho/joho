import { helpChatChoices, helpChatComposer, helpChatTyping } from '../shared/help-chat.mjs?v=1';
import { choose, findArticles, startFlow, validateGuide } from '../../help-desk/preview/core.mjs';
import { deskCasesUrl, deskHandoffUrl } from '../../help-desk/preview/handoff.mjs';
import { pythonCourseGuide as guide } from '../../help-desk/preview/python-course-guide.mjs';
import { chatButton, chatElement, chatLink, chatMessage, replyDelay } from './course-chat.mjs?v=2';

const appId = guide.app_id;
const entries = validateGuide(guide);
const operations = Object.entries(guide.operations).filter(([, item]) => item.in_app_help);
const operationIds = new Set(operations.map(([id]) => id));
const courseHelpURL = 'https://joho.kaijo.ed.jp/help-desk/preview/?app=pythoneditor&mode=course';

export function schoolConsultationsLink() {
  return chatLink('先生への相談履歴を開く', deskCasesUrl());
}

export function createCourseHelpDesk({ append, remember, reveal, present, isActive, activeConversation }) {
  const input = chatElement('input');
  input.type = 'search';
  input.placeholder = '例 保存したコードを開く';
  input.maxLength = 250;
  input.setAttribute('aria-label', '使い方を検索');
  const { composer, send } = helpChatComposer(input, '案内を探す', submitSearch, { search: true });
  let latest, busy = false, generation = 0;

  function updateSearch() {
    send.disabled = busy || !input.value.trim();
    input.readOnly = busy;
  }

  function retire() {
    latest?.remove();
    latest = null;
  }

  function menu(body, choices, links = []) {
    const row = body.closest('.senpai-reply');
    if (!row.isConnected) return;
    const actions = chatElement('div', 'choices');
    const group = helpChatChoices(actions);
    for (const [label, select] of choices) {
      actions.append(chatButton(label, () => {
        if (latest !== group || busy) return;
        present(composer);
        advance(label, select);
      }));
    }
    if (links.length) {
      const connections = chatElement('div', 'senpai-actions senpai-desk-links');
      connections.append(...links);
      group.append(connections);
    }
    row.after(group);
    latest = group;
  }

  function entry(body, fromSenpai = false) {
    body.append(chatElement('p', '', fromSenpai
      ? 'こちらで使い方を案内します。コードや実行結果は引き継がれません。どこで困っていますか？'
      : 'Python講座の使い方を案内します。困っていることを選ぶか、下の欄で操作を探してください。'));
    if (fromSenpai) {
      const id = 'tr-run';
      menu(body, [
        [guide.nodes[id].title, next => question(next, startFlow(guide, appId, id))],
        ['ほかの困りごとを選ぶ', entry],
        ['先生に相談したい', teacher]
      ]);
      return;
    }
    menu(body, [
      ...entries.map(id => [guide.nodes[id].title, next => question(next, startFlow(guide, appId, id))]),
      ['使い方を一覧で見る', list],
      ['先生に相談したい', teacher]
    ], [chatLink('ヘルプを別タブで開く', courseHelpURL)]);
  }

  function list(body) {
    body.append(chatElement('p', '', '確認したい操作を選んでください。'));
    menu(body, operations.map(([id, item]) => [item.title, next => operation(next, id)]));
  }

  function question(body, state) {
    const current = guide.nodes[state.nodeId];
    body.append(chatElement('p', '', current.question));
    menu(body, current.choices.map(choice => [choice.label, next => respond(next, choose(guide, state, choice.id))]));
  }

  function respond(body, state) {
    if (state.guidance) body.append(chatElement('p', '', state.guidance));
    if (state.phase === 'question') return question(body, state);
    if (state.guideId) return operation(body, state.guideId);
    if (state.phase === 'handoff') return teacher(body);
    menu(body, [['ほかの案内を見る', entry], ['先生に相談したい', teacher]]);
  }

  function operation(body, id) {
    if (!operationIds.has(id)) return entry(body);
    const item = guide.operations[id];
    body.append(chatElement('h3', 'senpai-hint-title', item.title));
    if (item.conditions) body.append(chatElement('p', '', item.conditions));
    const list = chatElement('ol');
    const steps = id === 'op-help' ? [
      '上部の［ヘルプデスク］アイコンを押します。パイソン先輩との会話からは［ヘルプデスクに引き継ぐ］を押します。',
      item.steps[1],
      '先生に相談するときは［先生への相談へ進む］を押し、学校アカウントで内容を確認してから送ります。'
    ] : item.steps;
    list.append(...steps.map(step => chatElement('li', '', step)));
    body.append(list);
    for (const text of [item.expected, item.caution, item.supplement].filter(Boolean)) body.append(chatElement('p', '', text));
    menu(body, [
      ['解決した', next => {
        next.append(chatElement('p', '', '解決しましたね。ほかに困ったら、ここで案内を探せます。'));
        menu(next, [['ほかの案内を見る', entry]]);
      }],
      ['ほかの案内を見る', entry],
      ['先生に相談したい', teacher]
    ]);
  }

  function teacher(body) {
    body.append(chatElement('p', '', '学校アカウントで相談フォームを開けます。先生に伝えたい内容を入力して確認してから送信できます。'));
    menu(body, [['ほかの案内を見る', entry]], [
      chatLink('先生への相談へ進む', deskHandoffUrl({ targetId: appId })),
      schoolConsultationsLink()
    ]);
  }

  function search(body, value) {
    const matches = findArticles({ [appId]: guide }, value, appId)
      .filter(item => item.kind === 'symptom' || operationIds.has(item.itemId)).slice(0, 5);
    body.append(chatElement('p', '', matches.length
      ? '関連する案内です。確認したいものを選んでください。'
      : '該当する案内が見つかりませんでした。「保存」や「提出」のような短い言葉で探せます。'));
    menu(body, [
      ...matches.map(item => [item.title, next => item.kind === 'operation'
        ? operation(next, item.itemId)
        : question(next, startFlow(guide, appId, item.itemId))]),
      ['ほかの案内を見る', entry],
      ['先生に相談したい', teacher]
    ]);
  }

  async function advance(label, render) {
    const conversation = activeConversation();
    if (!conversation) return;
    retire();
    busy = true;
    updateSearch();
    if (label) {
      const { row } = chatMessage('student', label);
      append(row);
      remember(row, conversation);
    }
    const { row, body } = chatMessage('desk');
    const typing = helpChatTyping();
    body.append(typing);
    append(row, true);
    const start = generation;
    await replyDelay();
    typing.remove();
    render(body);
    remember(row, conversation);
    if (generation !== start) return;
    busy = false;
    if (isActive() && document.activeElement === row) {
      reveal(row);
      const first = latest?.querySelector('button, a');
      if (first) {
        first.focus({ preventScroll: true });
        reveal(first);
      }
    }
    updateSearch();
  }

  function submitSearch() {
    const value = input.value.trim();
    if (!isActive() || !value || busy) return;
    input.value = '';
    advance(value, body => search(body, value));
  }
  input.addEventListener('input', updateSearch);
  updateSearch();

  return {
    open(fromSenpai = false) {
      const alreadyActive = isActive();
      present(composer);
      if (busy || alreadyActive && latest && !fromSenpai) return;
      advance('', body => entry(body, fromSenpai));
    },
    reset() {
      generation++;
      retire();
      busy = false;
      input.value = '';
      updateSearch();
    }
  };
}
