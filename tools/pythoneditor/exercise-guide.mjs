import { bindCheckKeys } from './course-practice-checks.mjs?v=checks-1226';

function blankPattern(question) {
  if (question.setId === 'py22a' && question.version === 'py22-review-20261219-v1' &&
      /^py22a_(?:1-0[12]|2-0[123])$/.test(question.questionId)) {
    return /^\s*(?:while\s+(条件式)\s*:|[an]\s*=\s*(初期値|式))\s*(?:#.*)?$/;
  }
  if (question.setId === 'py25a' && question.version === 'py25-review-20261219-v1' &&
      /^py25a_3-0[1-4]$/.test(question.questionId)) {
    return /^\s*if\s+(条件式|__条件式__)\s*:\s*(?:#.*)?$/;
  }
}

// 旧下書きは書き換えず、位置を照合するときだけ新しい雛形と同じ表記にする。
const blankLine = line => line.split('#')[0].replace(/\s/g, '').replace('__条件式__', '条件式');

export function templateBlanks(question, code) {
  const pattern = blankPattern(question);
  if (!pattern) return [];
  const slots = [];
  const template = (question.templateCode || '').split('\n').map(blankLine);
  for (const [line, text] of code.split('\n').entries()) {
    const match = text.match(pattern);
    const word = match?.[1] || match?.[2];
    if (!word || !template.includes(blankLine(text))) continue;
    const ch = text.indexOf(word);
    slots.push({ word, from: {line, ch}, to: {line, ch: ch + word.length} });
  }
  return slots;
}

export function createBlankGuide(box, textarea) {
  let marks = [], previousDoc, previousCode, previousQuestion;
  return (question, cm) => {
    const doc = cm?.getDoc() ?? textarea;
    const code = blankPattern(question) ? (cm ? cm.getValue() : textarea.value) : '';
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
      const label = word === '__条件式__' ? '条件式' : word;
      button.textContent = label;
      button.setAttribute('aria-label', (from.line + 1) + '行目の「' + label + '」を選択');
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
  if (question.setId === 'py31a' && question.questionId === 'py31a_2-03') {
    return question.version === 'py31-review-20261219-v1' &&
      study?.cases?.map(item => item.value).join() === '55,58,87,99' &&
      study.credit?.some(rule => rule.mode === 'all-output') === true;
  }
  if (!study?.cases?.every(item => item.inputs?.length)) return false;
  const cases = study.cases.map(item => item.id).join();
  if (question.setId === 'py45c' && question.questionId === 'py45c_1-01') {
    return question.version === 'py45c-1-20261221-v1' && cases === 'equal,start,end,middle,empty' &&
      study.cases.map(item => item.inputs.join()).join('|') === '1|2|3|4|5';
  }
  if (question.setId === 'py42c' && question.questionId === 'py42c_1-01') {
    return question.version === 'py42c-1-20261221-v1' && cases === 'repeated,all,absent,empty' &&
      study.cases.map(item => item.inputs.join()).join('|') === '1|2|3|4';
  }
  if (question.setId === 'py42b' && question.version === 'py42-review-20261219-v1') {
    const inputs = { 'py42a_3-01': '31|63|64', 'py42a_4-01': '0|31|63' };
    return cases === 'first,second,third' && study.cases.map(item => item.inputs.join()).join('|') === inputs[question.questionId];
  }
  if (question.setId === 'py33a' && question.version === 'py33a-matrix-20261227-v1') {
    return cases === 'first,second,third' && study.cases.map(item => item.inputs.join()).join('|') === '1|2|3';
  }
  if (question.setId === 'py33b' && question.questionId === 'py33b_3-02') {
    return question.version === 'py33b-matrix-20261227-v1' && cases === 'grid,small,column,row' &&
      study.cases.map(item => item.inputs.join()).join('|') === '9,5|4,3|1,4|4,1';
  }
  if (question.setId === 'py33c' && question.questionId === 'py33c_1-01') {
    return question.version === 'py33c-1-20261221-v1' && cases === 'transpose,isolated,shared' &&
      study.cases.map(item => item.inputs.join()).join('|') === '1|2|3';
  }
  if (question.setId === 'py34c' && question.questionId === 'py34c_1-01') {
    return question.version === 'py34c-1-20261221-v1' && cases === 'ordinary,empty,same,new' &&
      study.cases.map(item => item.inputs.join()).join('|') === '1|2|3|4';
  }
  if (question.setId === 'py32a' && question.version === 'py32a-functions-20261227-v1') {
    const inputs = { 'py32a_2-double': '5|0|-3', 'py32a_3-even': '8|7|0', 'py32a_4-count': '1|2|3' };
    return cases === 'first,second,third' && study.cases.map(item => item.inputs.join()).join('|') === inputs[question.questionId];
  }
  if (question.setId === 'py32c' && question.questionId === 'py32c_1-01') {
    return question.version === 'py32c-1-20261221-v1' && cases === 'standard,none,price' &&
      study.cases.map(item => item.inputs.join()).join('|') === '3,2,80|0,2,80|3,2,50';
  }
  if (question.setId === 'py31b' && question.questionId === 'py31b_3-count') {
    return question.version === 'py31b-count-20261227-v1' && cases === 'mixed,empty,repeated' &&
      study.cases.map(item => item.inputs.join()).join() === '1,2,3';
  }
  if (question.setId === 'py25c' && question.questionId === 'py25c_1-01') {
    return question.version === 'py25c-1-20261227-v1' && cases === 'square,multiple,prime' &&
      study.cases.map(item => item.inputs.join()).join() === '25,27,29';
  }
  if (question.setId === 'py24c' && question.questionId === 'py24c_1-01') {
    return question.version === 'py24c-1-20261227-v1' && cases === 'five,one,zero';
  }
  return question.setId === 'py22c' && question.questionId === 'py22c_1-01' &&
    question.version === 'py22c-1-20261221-v1' && cases === 'mixed,empty,cancel';
}

// 同じ下書きを使い、実行時に渡す入力だけを変える。確認状態は毎回その版の記録から求める。
export function createInputChecks(tabs, panel, star, onSelect) {
  let work, active, checks, preparation;
  const before = {inputs:['27'], label:'修正前'};
  const comparison = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = '修正前の27の出力を見る（採点外）';
  const trace = document.createElement('pre');
  comparison.append(summary, trace);
  let labels = [];
  bindCheckKeys(tabs);
  function paint() {
    for (const tab of tabs.children) {
      const index = Number(tab.dataset.index);
      const selected = index === active;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute('aria-selected', String(selected));
      const item = checks[index];
      if (!item || item === before) continue;
      const status = item.passed ? '確認済み' : item.attempted ? '出力を確認' : '未確認';
      tab.setAttribute('aria-label', labels[index] + ' 入力 ' + item.inputs.join('、') + '、' + status);
      tab.replaceChildren(labels[index], star(item.passed));
    }
    const item = checks[active];
    panel.setAttribute('aria-labelledby', tabs.querySelector('[aria-selected=true]').id);
    let text;
    if (!item) {
      text = '▶で実行し、入力欄に試したい値を1つずつ入力しましょう。';
    } else if (item === before) {
      text = preparation.output
        ? '修正前（採点外）　3で割ったあとと、4で割ったあとのフラグを比べてみよう。コードを直すと①に進みます。'
        : '修正前（採点外）　▶で27を自動入力します。最後の判定と途中のフラグを確かめましょう。';
    } else if (preparation?.starter) {
      text = labels[active] + ' 入力 ' + item.inputs[0] + '　雛形のままでは★は付きません。コードを修正して実行しましょう。';
    } else {
      const description = item.label?.startsWith('data = ') ? item.label : item.label?.match(/^\d+　(.+)$/)?.[1];
      text = labels[active] + ' ' + (description ? description + '　' : '') +
        '▶で「' + item.inputs.join(' → ') + '」を自動入力します。' +
        (item.passed ? ' 確認済み' : item.attempted ? ' 出力を確認しましょう。' : '');
    }
    if (panel.firstChild.textContent !== text) panel.firstChild.textContent = text;
  }
  function reset() {
    if (!work) return;
    work = checks = active = preparation = undefined;
    comparison.remove();
    trace.textContent = '';
    tabs.hidden = panel.hidden = true;
    tabs.replaceChildren();
  }
  function render(key, cases, prep) {
    const changed = key !== work;
    const switched = prep?.starter !== preparation?.starter;
    preparation = prep;
    if (changed) comparison.open = false;
    if (!prep?.starter && prep?.output) {
      if (trace.textContent !== prep.output) trace.textContent = prep.output;
      if (!comparison.isConnected) panel.append(comparison);
    } else comparison.remove();
    // 「修正前」は雛形でのみ使う。編集後は同じ下書きで①〜③を試し、元の出力は比較用に残す。
    // 数値の動作確認は従来の記録形式を保ち、実行用の入力だけ文字列にする。
    const inputs = cases.map(item => item.inputs ? item : {...item, inputs:[String(item.value)]});
    checks = prep?.starter ? [...inputs, null, before] : inputs;
    if (changed || switched) {
      labels = [...cases.map((_, i) => String.fromCodePoint(0x2460 + i)), '自由入力'];
      work = key;
      if (prep?.starter) active = labels.length;
      else if (changed || active === labels.length) active = Math.max(0, cases.findIndex(item => !item.passed));
      tabs.hidden = panel.hidden = false;
      const entries = labels.map((label, index) => [label, index]);
      if (prep?.starter) entries.unshift([before.label, labels.length]);
      const buttons = entries.map(([label, index]) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.textContent = label;
        tab.id = 'exercise-input-' + index;
        tab.dataset.index = index;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panel.id);
        tab.onclick = () => { active = index; paint(); onSelect(); };
        return tab;
      });
      tabs.replaceChildren(...buttons);
    }
    paint();
  }
  return {
    reset, render,
    lock(value) { for (const tab of tabs.children) tab.disabled = value; },
    get selected() { return checks?.[active]; },
    get label() { return checks?.[active] === before ? before.label : labels[active]; }
  };
}
