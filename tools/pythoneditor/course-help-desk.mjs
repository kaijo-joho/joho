import { helpChatChoices, helpChatComposer, helpChatTyping } from '../shared/help-chat.mjs?v=1';
import { choose, findArticles, startFlow, validateGuide } from '../../help-desk/preview/core.mjs';
import { deskCasesUrl, deskHandoffUrl } from '../../help-desk/preview/handoff.mjs';
import { pythonCourseGuide } from '../../help-desk/preview/python-course-guide.mjs?v=course-guide-7';
import { chatButton, chatElement, chatLink, chatMessage, replyDelay } from './course-chat.mjs?v=senpai-history-fixes1';
import { keyboardGroups, keyboardKeys, keyboardQuestion, keyboardSymbolLabel, prepareKeyboardGuide, renderKeyboardAnswer } from './course-keyboard.mjs?v=lesson-tips2';

// この検証画面の提出単位に合わせる。共通ヘルプの配付データは変更しない。
const guide = structuredClone(pythonCourseGuide);
Object.assign(guide.operations['op-trial-submit'], {
  title: '演習をまとめて提出する',
  conditions: '学校アカウントに接続し、演習問題を開いてください。',
  steps: ['実行結果を確かめ、各設問の下で［採点する］を押します。',
    '問題一覧か最後の設問の［まとめて提出］を押します。',
    '対象の設問と履歴を確認し、［この内容でまとめて提出］を押します。'],
  expected: '設問ごとの最高点の答案と、不正解を含む採点履歴が先生に届きます。',
  caution: '変更後はもう一度採点してください。未採点の内容は下書きに残ります。'
});
Object.assign(guide.operations['op-trial-result'], {
  conditions: '演習問題のセットを提出したとき、または通信が途切れたとき。',
  steps: ['同じ学校アカウントで演習問題のセットを開きます。',
    '問題一覧で各設問の状態を確認します。提出済みの答案の評価は［提出結果を見る］で確認できます。',
    '受付が未確認だったときは［まとめて提出］を開きます。提出が必要な採点記録だけが対象になります。']
});
guide.nodes['tr-submit'].symptom = '採点するボタンや、まとめて提出する方法、提出結果の見方が分からない。';
for (const node of Object.values(guide.nodes)) for (const choice of node.choices ?? []) {
  if (choice.ref === 'op-trial-submit') choice.label = '演習をまとめて提出したい';
}
const appId = guide.app_id;
const entries = validateGuide(guide);
const operations = Object.entries(guide.operations).filter(([, item]) => item.in_app_help);
const operationIds = new Set(operations.map(([id]) => id));
export const courseHelpURL = 'https://joho.kaijo.ed.jp/help-desk/preview/?app=pythoneditor&mode=course';

export function schoolConsultationsLink() {
  return chatLink('先生への相談履歴を開く', deskCasesUrl());
}

export function createCourseHelpDesk({ errorGuideButton, append, remember, writeReply, showReplyChoices, removeChoices, present, isActive, activeConversation, exerciseMode = () => false }) {
  const input = chatElement('input');
  input.type = 'search';
  input.placeholder = '例 保存したコードを開く';
  input.maxLength = 250;
  input.setAttribute('aria-label', '使い方を検索');
  const { composer, send } = helpChatComposer(input, '案内を探す', submitSearch, { search: true });
  let latest, speaker = 'desk', busy = false, generation = 0;

  function updateSearch() {
    send.disabled = busy || !input.value.trim();
    input.readOnly = busy;
  }

  function retire() {
    latest?.remove();
    latest = null;
  }

  function menu(body, choices, links = [], compact = false) {
    const row = body.closest('.senpai-reply');
    if (!row.parentNode) return;
    const actions = chatElement('div', 'choices');
    const group = helpChatChoices(actions);
    if (compact) group.classList.add('senpai-keyboard-choices');
    for (const [label, select, voice] of choices) {
      actions.append(chatButton(label, () => {
        if (latest !== group || busy) return;
        advance(label, select, voice);
      }));
    }
    if (links.length) {
      const connections = chatElement('div', 'senpai-actions senpai-desk-links');
      connections.append(...links);
      group.append(connections);
    }
    latest = group;
    return actions;
  }

  function entry(body, fromSenpai = false) {
    body.append(chatElement('p', '', fromSenpai
      ? 'こちらで使い方を案内します。コードや実行結果は引き継がれません。どこで困っていますか？'
      : 'Python講座の使い方を案内します。困っていることを選ぶか、下の欄で操作を探してください。'));
    if (fromSenpai) {
      const id = 'tr-run';
      menu(body, [
        [guide.nodes[id].title, next => question(next, startFlow(guide, appId, id))],
        [keyboardQuestion, keyboardMenu, 'senpai'],
        ['ほかの困りごとを選ぶ', entry],
        ['先生に相談したい', teacher]
      ]);
      return;
    }
    menu(body, [
      [keyboardQuestion, keyboardMenu, 'senpai'],
      ...entries.map(id => [guide.nodes[id].title, next => question(next, startFlow(guide, appId, id))]),
      ['使い方を一覧で見る', list],
      ['先生に相談したい', teacher]
    ]);
  }

  function keyboardMenu(body) {
    prepareKeyboardGuide();
    body.append(chatElement('p', '', 'MacBook Airの日本語（JIS）キーボードの案内です。記号を入力するときは、スペースキーの左の「英数」を押してください。'));
    menu(body, [
      ...keyboardGroups.map(([label, symbols]) => [label, next => {
        if (symbols.length === 1) return keyboardAnswer(next, label, { symbol: symbols[0] });
        keyboardSymbols(next, symbols);
      }, 'senpai']),
      ['キーの場所を調べる', keyboardLocations, 'senpai'],
      ['使い方の案内へ', entry]
    ], [], true);
  }

  function keyboardSymbols(body, symbols) {
    body.append(chatElement('p', '', '図で確認する記号を一つ選んでください。'));
    menu(body, [
      ...symbols.map(symbol => {
        const label = keyboardSymbolLabel(symbol);
        return [label, next => keyboardAnswer(next, label, { symbol }), 'senpai'];
      }),
      ['ほかの記号を選ぶ', keyboardMenu, 'senpai']
    ], [], true);
  }

  function keyboardLocations(body) {
    body.append(chatElement('p', '', '場所を確認するキーを選んでください。'));
    menu(body, [
      ...keyboardKeys.map(([label, key]) => [label, next => keyboardAnswer(next, label, { key }), 'senpai']),
      ['記号の入力方法へ', keyboardMenu, 'senpai']
    ], [], true);
  }

  async function keyboardAnswer(body, label, selection) {
    await renderKeyboardAnswer(body, label, selection);
    menu(body, [
      selection.key ? ['ほかのキーを選ぶ', keyboardLocations, 'senpai'] : ['ほかの記号を選ぶ', keyboardMenu, 'senpai'],
      ['使い方の案内へ', entry]
    ]);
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
    if (state.guidance && !(exerciseMode() && state.guideId === 'op-find-error')) body.append(chatElement('p', '', state.guidance));
    if (state.phase === 'question') return question(body, state);
    if (state.guideId) return operation(body, state.guideId);
    if (state.phase === 'handoff') return teacher(body);
    menu(body, [['ほかの案内を見る', entry], ['先生に相談したい', teacher]]);
  }

  function operation(body, id) {
    if (exerciseMode() && id === 'op-find-error') {
      body.append(chatElement('p', '', '演習では記号の入力方法や操作の不具合について案内します。'));
      menu(body, [[keyboardQuestion, keyboardMenu, 'senpai'], ['ほかの案内を見る', entry], ['先生に相談したい', teacher]]);
      return;
    }
    if (!operationIds.has(id)) return entry(body);
    const item = guide.operations[id];
    body.append(chatElement('h3', 'senpai-hint-title', item.title));
    if (item.conditions) body.append(chatElement('p', '', item.conditions));
    const list = chatElement('ol');
    list.append(...item.steps.map(step => chatElement('li', '', step)));
    body.append(list);
    for (const text of [item.expected, item.caution, item.supplement].filter(Boolean)) body.append(chatElement('p', '', text));
    const choices = [
      ['解決した', next => {
        next.append(chatElement('p', '', '解決しましたね。ほかに困ったら、ここで案内を探せます。'));
        menu(next, [['ほかの案内を見る', entry]]);
      }],
      ['ほかの案内を見る', entry],
      ['先生に相談したい', teacher]
    ];
    if (id === 'op-type-symbols') choices.unshift([keyboardQuestion, keyboardMenu, 'senpai']);
    menu(body, choices);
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

  async function advance(label, render, voice = 'desk') {
    const conversation = activeConversation();
    if (!conversation) return;
    const previousChoices = latest;
    latest = null;
    busy = true;
    speaker = voice;
    present(voice === 'desk' ? composer : null);
    updateSearch();
    if (label) {
      const { row } = chatMessage('student', label);
      append(row);
      remember(row, conversation);
    }
    const { row, body } = chatMessage(voice);
    const typing = helpChatTyping();
    body.append(typing);
    append(row, true);
    removeChoices(previousChoices);
    const start = generation;
    await replyDelay();
    await render(body);
    typing.remove();
    remember(row, conversation);
    if (generation !== start) return;
    await writeReply(row, conversation);
    if (generation !== start) return;
    busy = false;
    if (latest) showReplyChoices(row, latest, isActive());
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
    openSenpai() {
      if (busy) return;
      advance('', body => {
        body.append(chatElement('p', '', '何を確認したいですか？'));
        const actions = menu(body, [
          [keyboardQuestion, keyboardMenu, 'senpai'],
          ['ヘルプデスクで使い方を調べたい', entry]
        ]);
        if (errorGuideButton) actions?.prepend(errorGuideButton());
      }, 'senpai');
    },
    open(fromSenpai = false, label = '') {
      if (busy || isActive() && speaker === 'desk' && latest && !fromSenpai) return;
      advance(label, body => entry(body, fromSenpai));
    },
    get answering() { return busy; },
    openGuide() {
      if (!busy) advance('使い方を調べる', entry);
    },
    openTeacherGuide() {
      if (!busy) advance('先生への相談方法', teacher);
    },
    openCodeGuide() {
      if (!busy && !exerciseMode()) advance('コードのヒント', body => operation(body, 'op-find-error'), 'senpai');
    },
    openKeyboard() {
      if (!busy) advance(keyboardQuestion, keyboardMenu, 'senpai');
    },
    openKeyboardSymbol(symbol) {
      if (busy) return;
      advance('「' + symbol + '」の入力方法を知りたい', body =>
        keyboardAnswer(body, keyboardSymbolLabel(symbol), { symbol }), 'senpai');
    },
    resume() {
      speaker = 'desk';
      present(composer);
      updateSearch();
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
