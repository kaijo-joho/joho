import { bindCheckKeys } from './course-practice-checks.mjs?v=checks-1226';

// 配付済みの語だけを目印にする。文字列中・コメント中や、別の識別子には触れない。
export function templateBlanks(question, code) {
  if (question.setId !== 'py22a' || question.version !== 'py22-review-20261219-v1' ||
      !/^py22a_(?:1-0[12]|2-0[123])$/.test(question.questionId)) return [];
  const slots = [];
  const template = (question.templateCode || '').split('\n').map(line => line.split('#')[0].replace(/\s/g, ''));
  for (const [line, text] of code.split('\n').entries()) {
    const match = text.match(/^\s*(?:while\s+(条件式)\s*:|[an]\s*=\s*(初期値|式))\s*(?:#.*)?$/);
    const word = match?.[1] || match?.[2];
    if (!word || !template.includes(text.split('#')[0].replace(/\s/g, ''))) continue;
    const ch = text.indexOf(word);
    slots.push({ word, from: {line, ch}, to: {line, ch: ch + word.length} });
  }
  return slots;
}

export function createBlankGuide(box, textarea) {
  let marks = [], previousDoc, previousCode, previousQuestion;
  return (question, cm) => {
    const doc = cm?.getDoc() ?? textarea;
    const code = question.setId === 'py22a' ? (cm ? cm.getValue() : textarea.value) : '';
    if (previousDoc === doc && previousCode === code && previousQuestion === question) return;
    previousQuestion = question;
    previousDoc = doc;
    previousCode = code;
    const slots = templateBlanks(question, code).filter(({ to }) => !/string|comment/.test(cm?.getTokenTypeAt(to)));
    if (cm) cm.operation(() => {
      for (const mark of marks) mark.clear();
      marks = slots.map(({from, to}) => cm.markText(from, to, { className: 'exercise-blank' }));
    });
    box.hidden = !slots.length;
    box.replaceChildren();
    if (!slots.length) return;
    const heading = document.createElement('strong');
    heading.textContent = '書き換えるところ';
    box.append(heading);
    for (const {word, from, to} of slots) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = word;
      button.setAttribute('aria-label', (from.line + 1) + '行目の「' + word + '」を選択');
      button.onclick = () => {
        if (cm) {
          cm.focus();
          cm.setSelection(from, to);
        } else {
          const start = code.split('\n', from.line).reduce((n, line) => n + line.length + 1, from.ch);
          textarea.focus();
          textarea.setSelectionRange(start, start + word.length);
        }
      };
      box.append(button);
    }
    box.append('残り' + slots.length + 'か所を書き換えましょう。選ぶとコード欄に移ります。');
  };
}

export function guidedInputs(question, study) {
  if (!study?.cases?.every(item => item.inputs?.length)) return false;
  const cases = study.cases.map(item => item.id).join();
  if (question.setId === 'py24c' && question.questionId === 'py24c_1-01') {
    return question.version === 'py24c-1-20261227-v1' && cases === 'five,one,zero';
  }
  return question.setId === 'py22c' && question.questionId === 'py22c_1-01' &&
    question.version === 'py22c-1-20261221-v1' && cases === 'mixed,empty,cancel';
}

// 同じ下書きを使い、実行時に渡す入力だけを変える。確認状態は毎回その版の記録から求める。
export function createInputChecks(tabs, panel, star, onSelect) {
  let work, active, checks;
  const labels = ['①', '②', '③', '自由入力'];
  bindCheckKeys(tabs);
  function paint() {
    for (const [index, tab] of [...tabs.children].entries()) {
      const selected = index === active;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute('aria-selected', String(selected));
      const item = checks[index];
      if (!item) continue;
      const status = item.passed ? '確認済み' : item.attempted ? '出力を確認' : '未確認';
      tab.setAttribute('aria-label', labels[index] + ' 入力 ' + item.inputs.join('、') + '、' + status);
      tab.replaceChildren(labels[index], star(item.passed));
    }
    const item = checks[active];
    panel.setAttribute('aria-labelledby', tabs.children[active].id);
    const text = item ? labels[active] + ' ▶で「' + item.inputs.join(' → ') + '」を自動入力します。' +
      (item.passed ? ' 確認済み' : item.attempted ? ' 出力を確認しましょう。' : '')
      : '▶で実行し、入力欄に試したい値を1つずつ入力しましょう。';
    if (panel.firstChild.textContent !== text) panel.firstChild.textContent = text;
  }
  function reset() {
    if (!work) return;
    work = checks = active = undefined;
    tabs.hidden = panel.hidden = true;
    tabs.replaceChildren();
  }
  function render(key, cases) {
    checks = cases;
    if (key !== work) {
      work = key;
      active = Math.max(0, cases.findIndex(item => !item.passed));
      tabs.hidden = panel.hidden = false;
      tabs.replaceChildren(...labels.map((label, index) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.textContent = label;
        tab.id = 'exercise-input-' + index;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panel.id);
        tab.onclick = () => { active = index; paint(); onSelect(); };
        return tab;
      }));
    }
    paint();
  }
  return {
    reset, render,
    lock(value) { for (const tab of tabs.children) tab.disabled = value; },
    get selected() { return checks?.[active]; },
    get label() { return labels[active]; }
  };
}
