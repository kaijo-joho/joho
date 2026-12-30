import { courseExampleSources, py33Matrix } from './course-example-sources.mjs?v=py25-1227';

function element(tag, ...contents) {
  const node = document.createElement(tag);
  node.append(...contents);
  return node;
}

const isElement = node => node.nodeType === 1;
const text = node => node.textContent.trim();
const blockMatching = (step, selector, predicate = () => true) =>
  step?.blocks.find(node => isElement(node) && node.matches(selector) && predicate(node));
const inline = value => element('code', value);
function formula(value) {
  const node = element('span', value);
  node.className = 'course-formula';
  return node;
}

function moveIntroduction(previous, next, label) {
  const heading = blockMatching(previous, 'h4', node => text(node) === label);
  if (heading && next) next.blocks.unshift(...previous.blocks.splice(previous.blocks.indexOf(heading)));
}


function amendText(step, before, after) {
  for (const block of (step?.blocks ?? []).filter(isElement)) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement.closest('pre')) node.data = node.data.replaceAll(before, after);
    }
  }
}

function bubbleExchangeRows(initial) {
  const values = initial.slice();
  const rows = [initial];
  for (let start = 0; start < values.length - 1; start++) {
    for (let index = values.length - 2; index >= start; index--) {
      if (values[index] <= values[index + 1]) continue;
      [values[index], values[index + 1]] = [values[index + 1], values[index]];
      rows.push(values.slice());
    }
  }
  return rows;
}

function selectionExchangeRows(initial) {
  const values = initial.slice();
  const rows = [initial];
  for (let start = 0; start < values.length - 1; start++) {
    let smallest = start;
    for (let index = start + 1; index < values.length; index++) {
      if (values[index] < values[smallest]) smallest = index;
    }
    if (smallest === start) continue;
    [values[start], values[smallest]] = [values[smallest], values[start]];
    rows.push(values.slice());
  }
  return rows;
}

function insertionRows(initial) {
  const values = initial.slice();
  const rows = [initial];
  for (let start = 1; start < values.length; start++) {
    const value = values[start];
    let position = start;
    while (position > 0 && values[position - 1] > value) {
      values[position] = values[position - 1];
      position--;
    }
    if (position === start) continue;
    values[position] = value;
    rows.push(values.slice());
  }
  return rows;
}

function randomSortRows(length, trace, fallbackItem, attempts) {
  const values = Array.from({ length }, (_, index) => index);
  for (let attempt = 0; attempt < attempts; attempt++) {
    for (let index = length - 1; index > 0; index--) {
      const pick = Math.floor(Math.random() * (index + 1));
      [values[index], values[pick]] = [values[pick], values[index]];
    }
    const rows = trace(values.slice());
    if (rows.length >= length) return rows;
  }
  return trace(Array.from({ length }, (_, index) => fallbackItem(index, length)));
}

function fillSortPractice(step, {
  fixed, lengths, trace, fallbackItem, attempts = 30, rowName = '交換',
  instruction = ' を昇順に並べ替えます。交換するたびに配列がどう変わるかを予想し、「？」を開いて答え合わせをしましょう。'
}) {
  if (!step) return;
  const practices = [...fixed.map(trace), ...lengths.map(length => randomSortRows(length, trace, fallbackItem, attempts))];
  const rowHeading = (label, scope) => {
    const heading = element('th', label);
    heading.scope = scope;
    return heading;
  };
  for (const [index, rows] of practices.entries()) {
    const question = index + 1;
    const sentence = blockMatching(step, '#question-sentence-q' + question);
    const table = blockMatching(step, '#sort-table-q' + question);
    if (!sentence || !table) continue;
    sentence.replaceChildren(inline('arr = [' + rows[0].join(', ') + ']'), instruction);
    const headings = [rowHeading('配列の状態', 'col'),
      ...rows[0].map((_, column) => rowHeading(String(column), 'col'))];
    const body = rows.map((values, row) => {
      const last = row === rows.length - 1;
      const label = row === 0 ? '初期値' : rowName + row + '回目' + (last ? '（整列後）' : '');
      const cells = values.map((value, column) => {
        if (row === 0 || last) return element('td', String(value));
        const name = element('span', label + '、添字' + column + 'の値を確認');
        name.className = 'sr-only';
        const mark = element('span', '？');
        mark.setAttribute('aria-hidden', 'true');
        const answer = element('span', String(value));
        answer.className = 'course-sort-value';
        const disclosure = element('details', element('summary', name, mark), answer);
        disclosure.className = 'course-sort-answer';
        const cell = element('td', disclosure);
        cell.className = 'course-sort-empty-cell';
        return cell;
      });
      return element('tr', rowHeading(label, 'row'), ...cells);
    });
    table.classList.add('course-sort-practice');
    table.replaceChildren(element('thead', element('tr', ...headings)), element('tbody', ...body));
  }
}

const reviseUnit = {
  py11(step) {
    const intro = step('8bd416f7');
    if (intro) intro.blocks = [
      element('p', '次の「足し算」から、見本の式をコード欄に入力します。出力欄の左にある実行ボタン（▶）を押すと、結果が出力欄に表示されます。Macではコード欄で⌘Enterを押しても実行できます。'),
      element('p', 'この画面では、最後の行が計算式なら、その値が自動で表示されます。たとえば ',
        inline('1 + 1'), ' と ', inline('2 + 2'), ' を2行に書いて一度に実行すると、表示されるのは最後の式の値 ', inline('4'), ' だけです。'),
      element('p', inline('print(1 + 1)'), ' と ', inline('print(2 + 2)'), ' を2行に書くと、',
        inline('2'), ' と ', inline('4'), ' が順に表示されます。Pythonファイルを実行するときも、値を表示するには ', inline('print()'), ' を使います。'),
      element('p', inline('+'), ' や ', inline('-'), '、', inline('*'), ' など、計算に使う記号を', element('strong', '演算子'),
        'といいます。式の数字・演算子・括弧は半角で入力します。演算子の前後に半角スペースを入れると、式が読みやすくなります。')
    ];

    for (const entry of [step('4e55b703'), step('e3ca52df')]) {
      if (!entry) continue;
      entry.blocks = entry.blocks.filter(node => !isElement(node) || !node.querySelector('img[src*="_colab_"]'));
    }
    const addition = step('4e55b703');
    const keys = blockMatching(addition, 'p', node => node.querySelector('img[src*="key_semicolon"]'));
    if (keys) {
      const [shift, semicolon] = keys.querySelectorAll('img');
      if (shift && semicolon) keys.replaceChildren('足し算には ', inline('+'), '（プラス）を使います。', element('br'),
        '英数入力で ', shift, ' Shift を押しながら、', semicolon, '「れ」（', inline(';'), '）のキーを押します。');
    }
    if (addition) addition.question.prompt = 'コード欄に `123 + 456` と入力し、出力欄の左の▶で実行しましょう。出力欄に `579` と表示されますか？';

    const division = step('57e939c3');
    const zero = blockMatching(division, 'p', node => text(node).startsWith('ただし、0'));
    if (zero) {
      division.blocks.splice(division.blocks.indexOf(zero), 0, element('p',
        '整数どうしでも ', inline('/'), ' を使うと結果は浮動小数点数（float型）になります。割り切れる ', inline('10 / 5'), ' の結果も ', inline('2.0'), ' です。'));
      zero.replaceChildren('0で割るとエラーになります。次の例では、コードの1行目にエラーがあります。最後の行でエラー名と理由を確認しましょう。');
    }
    blockMatching(division, 'pre.result', node => text(node).includes('ZeroDivisionError'))?.replaceChildren(
      element('code', 'Traceback (most recent call last):\n  File "<コード>", line 1, in <module>\n    123 / 0\n    ~~~~^~~\nZeroDivisionError: division by zero'));
    // エラー出力自体から同じ早見表を開ける。従来ページの本文はそのままにする。
    const duplicate = blockMatching(division, 'p', node =>
      text(node) === 'エラーの詳細はZeroDivisionErrorを参照してください。' && node.querySelector('a[href$="#headline_ZeroDivisionError"]'));
    if (duplicate) division.blocks.splice(division.blocks.indexOf(duplicate), 1);
    if (division) division.question.prompt = '★の対象は `123 / 5` です。実行して出力を確かめましょう。そのあとで、`123 / 0` のエラーも試せます。';

    step('901fe35b')?.blocks.push(element('p', inline('//'), ' は割り算の結果を、それ以下で最も大きい整数に丸めます。',
      inline('-7 / 2'), ' は ', inline('-3.5'), ' なので、', inline('-7 // 2'), ' は ', inline('-4'), ' です。'));
    step('ab4e8963')?.blocks.push(element('p', '「', formula('割られる数 ＝ 割る数 × 商 ＋ 余り'), '」という関係は負の数でも成り立ちます。',
      inline('-7 // 2'), ' の商は ', inline('-4'), ' で、', formula('-7 = 2 × (-4) + 1'), ' となるので、', inline('-7 % 2'), ' は ', inline('1'), ' です。'));
    step('ead75e93')?.blocks.push(element('p', '累乗が続くときは右側からまとめます。', inline('2 ** 3 ** 2'),
      ' は ', inline('2 ** (3 ** 2)'), ' の意味で、', inline('2 ** 9'), ' を計算すると ', inline('512'), ' になります。'));

    blockMatching(step('8ffcd4f8'), 'p')?.replaceChildren('文字列の外に半角の ', inline('#'),
      ' を書くと、そこから行末までが', element('strong', 'コメント'), 'になります。コメントには日本語で説明を書けます。計算には影響しません。');
    for (const [id, position, where] of [
      ['8ffcd4f8', 'inline', '式と同じ行の右側'],
      ['85a7378a', 'before', '式より前の行']
    ]) {
      const entry = step(id);
      if (!entry) continue;
      entry.requiredComment = position;
      entry.question.prompt = '見本の式を入力し、' + where + 'に半角の `#` で始まるコメントを付けて実行しましょう。説明は自分の言葉でかまいません。';
    }
    blockMatching(step('bd875ab2'), 'p')?.replaceChildren('計算の優先順位は、高い順に累乗 ', inline('**'), '、乗除と余り ',
      inline('* / // %'), '、加減 ', inline('+ -'), ' です。累乗を除き、同じ順位なら左から計算します。',
      '括弧を使うと中の計算を優先できます。括弧が入れ子（ネスト）になっているときは内側から計算します。',
      '例えば ', inline('-3 ** 2'), ' は、3を2乗してからマイナスを付けるので ', inline('-9'),
      ' です。', inline('(-3) ** 2'), ' は、負の数 −3 を2乗するので ', inline('9'), ' です。');
    // 複数の見本が並ぶ節では、次の見本の導入が前のステップの末尾に入る。
    for (const [from, to, prefix] of [
      ['8ffcd4f8', '85a7378a', '行頭からコメント'],
      ['bd875ab2', '68c37a34', '次の式では、最初にカッコ内の減算'],
      ['68c37a34', '9e1e823a', '次の式では、最初にカッコ内の加算'],
      ['9e1e823a', '8609a290', '次の式では、最も内側'],
      ['8609a290', '8102612a', '次の式では、内側のカッコ']
    ]) {
      const previous = step(from), next = step(to);
      const paragraph = blockMatching(previous, 'p', node => text(node).startsWith(prefix));
      if (paragraph && next) next.blocks.unshift(...previous.blocks.splice(previous.blocks.indexOf(paragraph), 1));
    }
  },
  py12(step) {
    const assignment = step('586b82d8');
    blockMatching(assignment, 'p', node => /Google\s+Colaboratoryでは/.test(text(node)))
      ?.replaceChildren('この画面では最後の行に ', inline('a'), ' と書いても値が表示されます。',
        'この練習では ', inline('print(a)'), ' を使って表示すると★が付きます。');
    if (assignment) assignment.question.prompt = '見本の2行を入力し、`print(a)` で500を表示しましょう。';

    const swap = step('d82fe71c');
    const failure = step('8e123d3f');
    const warning = blockMatching(swap, 'p', node => text(node).startsWith('変数tを用いないと'));
    if (failure && warning) {
      swap.blocks.splice(swap.blocks.indexOf(warning), 1);
      warning.replaceChildren('次のように ', inline('a = b'), '、', inline('b = a'), ' の順に代入すると、',
        '最初の代入で元の ', inline('a'), ' の値が失われます。続く ', inline('b = a'), ' では何が入るでしょうか。');
      failure.blocks.unshift(warning);
    }
    const bmi = step('b5ffb3a2');
    const reserved = step('7430b6a6');
    if (bmi?.sample && reserved) {
      bmi.question.title = '変数の名前の付け方';
      amendText(reserved, 'finally, for, global', 'finally, for, from, global');
      const keywords = blockMatching(reserved, 'p')?.querySelector('tt');
      const row = (label, ...body) => {
        const th = element('th', label);
        th.scope = 'row';
        return element('tr', th, element('td', ...body));
      };
      const rules = element('table', element('tbody',
        row('使える文字', '英字や日本語の文字、', inline('_'), ' などで始めます。数字は2文字目から使えます。',
          inline('dog01'), ' や ', inline('_count'), ' は使えますが、', inline('1dog'), ' は使えません。'),
        row('大文字と小文字', inline('age'), ' と ', inline('Age'), ' は別の名前です。'),
        row('予約語', inline('if'), ' や ', inline('for'), ' など、Pythonの文法で使う予約語は変数名にできません。'),
        row('授業での書き方', '英小文字・数字・アンダースコアで意味の分かる名前を付けましょう。',
          inline('total_price'), ' のように単語を ', inline('_'), ' でつなぐ書き方を ', inline('snake_case'), ' と呼びます。')
      ));
      rules.className = 'course-variable-rules';
      const note = element('p', inline('print'), ' や ', inline('str'), ' は予約語ではありませんが、Pythonが用意している名前です。',
        inline('print = 5'), ' と代入すると、その後の ', inline('print()'), ' で ', inline('TypeError'), ' が出ます。変数には別の名前を使いましょう。');
      bmi.blocks.splice(0, bmi.blocks.indexOf(bmi.sample),
        element('p', '変数には、何を表す値かが分かる名前を付けましょう。'), rules,
        ...(keywords ? [element('details', element('summary', '予約語の一覧'), element('p', keywords.cloneNode(true)))] : []),
        note, element('h4', '変数名から計算の意味を読み取る'),
        element('p', '架空の身長169 cmと体重56 kgを使って、BMIを計算します。身長を表す ', inline('height'),
          ' と体重を表す ', inline('weight'), ' を見つけましょう。身長を100で割ってcmからmに直し、体重（kg）を身長（m）の2乗で割ります。'));
      bmi.question.prompt = '見本を入力して実行し、変数 `bmi` に計算結果が入ることを確かめましょう。';
    }

    const types = step('61ca0709');
    if (types?.sample) {
      blockMatching(types, 'p')?.replaceChildren('同じ変数に別の型の値を代入できます。3回の出力を比べましょう。');
      types.legacyModelCode = types.modelCode;
      types.modelCode = types.modelCode.replace('計算結果(0.2)が小数になるので、aはfloat型になる',
        '整数どうしでも / の結果はfloat型');
      types.sample.querySelector('code').textContent = types.modelCode;
      const result = blockMatching(types, 'pre.result');
      if (result) result.replaceChildren(element('code', '1\n0.2\n1.0'));
      types.blocks.push(element('p', '最初の ', inline('1'), ' は整数（int型）です。整数どうしを ',
        inline('/'), ' で割ると、割り切れる場合も浮動小数点数（float型）になります。',
        '2回目の ', inline('0.2'), ' と、それに5を掛けた ', inline('1.0'), ' はどちらもfloat型です。'));
    }
    const prediction = step('f5c59ac4');
    if (prediction) prediction.question.prompt =
      '実行する前に、`s = s + s` のたびに `*` が何個になるか予想しましょう。見本を入力して実行し、予想と比べましょう。';

    const lines = step('5173656a');
    blockMatching(lines, 'p', node => /Google\s+Colaboratoryでは/.test(text(node)))
      ?.replaceChildren(inline('print()'), ' は括弧内の値を表示する関数です。通常は1回表示するたびに改行します。');
    // 原稿では連続した見本の間に次の説明が入る。各ステップでは見本と出力を一組で残す。
    const printExamples = [
      ['470e1941', '同じ行に複数の変数を表示', '1回の ', inline('print()'), ' に複数の値をカンマで区切って渡すと、値の間に半角スペースが1つ入ります。'],
      ['e603fd45', '末尾にピリオド', inline('end'), ' は1回の表示の最後に付ける文字列です。通常の改行 ', inline('"\\n"'), ' を ', inline('end="."'), ' でピリオドに変えます。'],
      ['d8680af5', '改行しない場合', inline('end=""'), ' は末尾に何も付けません。次の ', inline('print()'), ' の内容がすぐ後ろに続きます。'],
      ['1c316280', '末尾に半角スペース', inline('end=" "'), ' は改行の代わりに半角スペースを1つ付けます。最後の ', inline('durian'), ' の後にも空白があります。'],
      ['6d81f0c7', '末尾にカンマと空白', inline('end=", "'), ' はカンマと半角スペースを付けます。最後の ', inline('durian'), ' の後にも両方が付きます。'],
      ['97e8c478', 'print() で改行', '括弧の中が空の ', inline('print()'), ' は改行だけを出力します。この例では2行目で改行します。'],
      ['8efbe6b5', 'カンマと空白で区切る', inline('sep'), ' は1回の表示で値と値の間に入れる文字列です。通常は半角スペース1つです。', inline('sep=", "'), ' でカンマと空白に変えます。末尾には付きません。'],
      ['8afe1f00', '区切りなしで表示', inline('sep=""'), ' を指定すると、値と値の間に何も入らず、続けて表示されます。'],
      ['caf7c7fb', 'タブで区切る', inline('sep="\\t"'), ' は値の間にタブを入れます。タブは次の区切り位置まで進めるので、空き幅は表示環境や直前の文字列の長さで変わります。'],
      ['cefa0cde', '改行で区切る', inline('sep="\\n"'), ' は値の間に改行を入れます。4つの値を1回の ', inline('print()'), ' で1行ずつ表示できます。']
    ];
    const nextHeading = blockMatching(lines, 'h4', node => text(node) === '同じ行に複数の変数を表示');
    if (nextHeading) lines.blocks.splice(lines.blocks.indexOf(nextHeading));
    for (const [id, title, ...intro] of printExamples) {
      const example = step(id);
      const result = blockMatching(example, 'pre.result');
      if (!example?.sample || !result) continue;
      example.question.title = title;
      const prepared = element('p', '変数は準備済みです（');
      example.question.setupCode.split('\n').forEach((line, i) => {
        prepared.append(i ? '、' : '', inline(line));
      });
      prepared.append('）。下の見本だけを入力しましょう。');
      example.blocks = [element('p', ...intro), prepared, example.sample, result];
      if (id === '1c316280' || id === '6d81f0c7') {
        result.classList.add('course-verbatim-output');
        result.replaceChildren(element('code', result.textContent.trimEnd() + ' '));
      }
    }
    blockMatching(step('11db69c8'), 'p')?.replaceChildren('文字列の中の ', inline('\\n'),
      ' は、表示するときに1文字の改行になります。', inline('"\\n"'), ' と ', inline('"¥n"'), ' は別の文字列です。');
    for (const id of ['11db69c8', 'caf7c7fb', 'cefa0cde']) {
      const entry = step(id);
      if (!entry?.sample) continue;
      const guide = element('p', '日本語配列のMacでは、バックスラッシュ ', inline('\\'), ' を ⌥ Option＋¥ で入力します。',
        '円記号 ', inline('¥'), ' をそのまま入力すると、改行やタブになりません。');
      const old = blockMatching(entry, 'p', node => text(node).includes('バックスラッシュ'));
      if (old) entry.blocks[entry.blocks.indexOf(old)] = guide;
      else entry.blocks.splice(1, 0, guide);
    }
  },
  py13(step) {
    blockMatching(step('120d5f87'), 'p')?.append(' ',
      inline('print()'), ' の戻り値は ', inline('None'), ' です。');
    const typeDisplay = name => "<class '" + name + "'>";
    for (const [id, title, type] of [
      ['1aea858b', '整数の型', 'int'], ['deedf8ae', '引用符で囲んだ数字の型', 'str'],
      ['def03745', '小数の型', 'float'], ['1af2d450', '英単語の型', 'str'],
      ['1ae18b2f', '変数の型を表示', 'int'], ['c42301cc', '文字列に変換した後の型', 'str']
    ]) {
      const example = step(id);
      if (!example) continue;
      example.question.title = 'type関数　' + title;
      example.difficulty = 'applied';
      blockMatching(example, 'pre.result')?.querySelector('code')?.replaceChildren(typeDisplay(type));
    }
    blockMatching(step('1aea858b'), 'p')?.append(' このエディタでは、最後に書いた式の値が出力欄に表示されます。',
      inline(typeDisplay('int')), ' は、調べた値が整数型であることを表します。',
      '小数なら ', inline('type(1.66)'), ' の表示は ', inline(typeDisplay('float')), ' です。');

    step('deedf8ae')?.blocks.unshift(element('p', inline('"18"'), ' も ', inline('"Hydrogen"'), ' も文字列です。',
      '引用符の有無で、前の見本の ', inline('18'), ' とどう違うかを確かめましょう。'));
    step('c42301cc')?.blocks.unshift(element('p', inline('a = 123'), ' の直後に ', inline('print(type(a))'),
      ' を実行すると ', inline(typeDisplay('int')), ' と表示されます。', inline('str(a)'), ' で文字列に変換し、',
      inline('a'), ' に入れ直した後の型を調べましょう。'));

    const input = step('92b9d48f');
    const conversion = step('6b846db0');
    let inputExamples = [];
    if (input) {
      input.question.prompt = '見本をコード欄に書いて実行し、出力欄で名前を入力してEnterを押しましょう。';
      const paragraphs = input.blocks.filter(node => isElement(node) && node.matches('p'));
      paragraphs[0]?.replaceChildren(inline('input()'), ' は質問を表示して入力を待ちます。Enterを押すと、入力した文字列を返します。',
        '例では「サトシ」と入力しました。', inline('print("\\n")'), ' では文字列の改行と ', inline('print()'), ' の末尾の改行で空行が2行入ります。');
      const firstNote = paragraphs[1];
      firstNote?.replaceChildren('次の3例は、それぞれ ', inline('18'), ' と入力した場合です。',
        '数字を入力しても、', inline('input()'), ' が返すのは文字列です。');
      paragraphs[2]?.replaceChildren('整数として計算するときは ', inline('int()'), '、小数も扱うときは ', inline('float()'),
        ' で変換します。次の ', inline('int(input(...))'), ' の例で ', inline('1.5'), ' と入力すると、文字列 ', inline('"1.5"'),
        ' を整数に変換できないため ', inline('ValueError'), ' が出ます。');
      const outputs = [
        'あなたのなまえは？サトシ\n\n\nふむ・・・\nサトシ　と　いうんだな！',
        '整数を入力してください: 18\n' + typeDisplay('str'),
        '整数を入力してください: 18\n' + typeDisplay('int'),
        '実数値を入力してください: 18\n' + typeDisplay('float')
      ];
      const results = input.blocks.filter(node => isElement(node) && node.matches('pre.result'));
      outputs.forEach((value, i) => results[i]?.querySelector('code')?.replaceChildren(value));
      if (conversion && firstNote) inputExamples = input.blocks.splice(input.blocks.indexOf(firstNote));
    }

    const io = blockMatching(step('e5bf5e80'), 'table');
    io?.rows[1]?.cells[3]?.replaceChildren(inline('Hello!'), ' を表示。戻り値は ', inline('None'));
    io?.rows[2]?.cells[3]?.replaceChildren('入力した文字列が ', inline('text'), ' に入る');
    amendText(conversion, '数値を整数値にする', '数値や整数を表す文字列を整数にする');
    amendText(conversion, '数値を浮動小数点数にする', '数値や数値を表す文字列を浮動小数点数にする');
    blockMatching(conversion, 'p.small-text')?.replaceChildren('※ 浮動小数点数を渡したときの ', inline('int()'),
      ' は小数部分を取り除き、0の方向へ丸めます。', inline('int(-22.8)'), ' は ', inline('-22'), ' です。');
    const format = step('43e03884');
    amendText(format, '文字列を特定の書式にする', '値を指定した書式の文字列にして返す');
    amendText(format, '小数第2桁位まで', '小数第2位まで');
    const strings = blockMatching(format, 'table');
    for (const result of strings?.querySelectorAll('td:last-child tt') ?? []) {
      if (['00000101', '6.02'].includes(text(result))) result.textContent = "'" + text(result) + "'";
    }
    const other = step('91bb05a0');
    blockMatching(other, 'p', node => text(node).includes('round関数'))?.replaceChildren(
      '※ ', inline('round()'), ' は指定した桁で最も近い値に丸めます。ちょうど中間なら、残す最後の桁が偶数になる方を選びます。',
      'たとえば ', inline('round(234.5, 0)'), ' は ', inline('234.0'), ' です。', element('br'),
      '十進小数をコンピュータの内部で二進数にすると、正確に表せないことがあります。',
      inline('2.675'), ' は実際にはほんの少し小さい値として扱われるので、', inline('round(2.675, 2)'), ' は ', inline('2.67'), ' になります。');
    amendText(other, '変数の型を返す', '引数の型を返す');
    for (const result of blockMatching(other, 'table')?.querySelectorAll('td:last-child tt') ?? []) {
      if (['int', 'str', 'float'].includes(text(result))) result.textContent = typeDisplay(text(result));
    }

    if (conversion) {
      conversion.question.title = '入出力と型変換';
      conversion.blocks = [...step('7d25ea22').blocks, element('h4', '表示する・入力を受け取る'),
        ...step('e5bf5e80').blocks, element('h4', '値の型を変換する'), ...conversion.blocks,
        ...(inputExamples.length ? [element('h4', '同じ入力で型を比べる'), ...inputExamples] : [])];
    }
    if (other && format) {
      other.question.title = '文字列と数値を扱う関数';
      other.blocks = [element('h4', '文字列と書式'), ...format.blocks, element('h4', '型や数値を調べる'), ...other.blocks,
        element('p', inline('abs()'), ' は絶対値を返します。次の例題で、値を返すことと画面に表示することを比べましょう。')];
    }

    const first = step('4d7bc64b'), second = step('117da66e');
    if (first) first.question.title = 'eval関数　文字列の式を計算';
    if (second) second.question.title = 'eval関数　変数を含む式';
    blockMatching(first, 'p')?.replaceChildren(inline('eval()'), ' は文字列に書かれた式を計算して結果を返します。');
    const nextIntro = blockMatching(first, 'p', node => text(node).startsWith('引数に変数'));
    if (second && nextIntro) {
      first.blocks.splice(first.blocks.indexOf(nextIntro), 1);
      nextIntro.replaceChildren('式の中で、先に値を入れた変数を使えます。ここでは ', inline('x'), ' の値が5です。');
      second.blocks.unshift(nextIntro);
    }
    for (const example of [first, second]) {
      if (!example) continue;
      const note = blockMatching(example, 'p.small-text') ?? element('p');
      note.replaceChildren('意図しないコードの実行を防ぐため、', inline('eval()'), ' には見本のように自分で書いた計算式だけを渡します。',
        inline('input()'), ' で受け取った文字列は渡さず、数値への変換には ', inline('int()'), ' や ', inline('float()'), ' を使います。');
      if (!example.blocks.includes(note)) example.blocks.unshift(note);
    }

    blockMatching(step('0077f8d7'), 'p')?.replaceChildren('関数や定数などをまとめて名前を付けたものがモジュールです。',
      'モジュールを ', inline('import'), ' で読み込むと、中の関数や定数を使えます。たとえば ',
      inline('math.sqrt'), ' は平方根を求める関数で、', inline('math.pi'), ' は円周率を表す定数です。',
      '特定の目的に使う機能をまとめたものをライブラリと呼びます。');
    blockMatching(step('e7df8cd7'), 'p')?.replaceChildren(inline('import random'), ' でモジュールを読み込み、',
      inline('random.randint(1, 10)'), ' で1以上10以下の整数を一つ選びます。1と10も含みます。');
    blockMatching(step('5082bcb3'), 'p')?.replaceChildren(inline('import random as r'), ' では、モジュールに ',
      inline('r'), ' という別名を付けます。この例では ', inline('r.randint(1, 10)'), ' と書いて関数を呼び出します。');
    blockMatching(step('d5b1646b'), 'p')?.replaceChildren(inline('from random import randint'), ' は ',
      inline('randint'), ' という名前を読み込みます。この例ではモジュール名を付けずに ', inline('randint(1, 10)'), ' と呼び出せます。');
    const wildcard = step('b51536c5');
    const wildcardCode = blockMatching(wildcard, 'pre.python.example')?.querySelector('code');
    if (wildcardCode) wildcardCode.textContent = wildcardCode.textContent.replace(
      'mathモジュールのすべての関数を読み込む', 'mathモジュールの公開名をまとめて読み込む');
    blockMatching(wildcard, 'p')?.replaceChildren(inline('from math import *'), ' は関数や定数など、公開されている名前をまとめて読み込みます。',
      '同名の関数があると、どの関数を呼ぶかが変わります。たとえば、同じコードでこの行の後に使う ', inline('pow'), ' は ',
      inline('math.pow'), ' を指します。', inline('from math import sqrt, pi'), ' のように必要な名前を指定すると、混同を防げます。');
    const trig = blockMatching(wildcard, 'pre.result')?.querySelector('code');
    if (trig) {
      trig.textContent = trig.textContent.replace(/ +#.*$/gm, '');
      wildcard.blocks.push(element('p', '小数を使う計算ではわずかな誤差が出ることがあります。3行目の値は0.5に近い値です。'));
    }

    const real = step('f6d6ca37'), integer = step('25159a7d');
    moveIntroduction(real, integer, 'random.randint()');
    blockMatching(integer, 'p')?.append(' この例では両端の1と6も出ます。');
    for (const example of [real, integer]) {
      const heading = blockMatching(example, 'h4', node => text(node) === example.question.title);
      if (heading) example.blocks.splice(example.blocks.indexOf(heading), 1);
    }
    for (const example of [step('e7df8cd7'), step('5082bcb3'), step('d5b1646b'), real, integer]) {
      const output = blockMatching(example, 'pre.result')?.querySelector('code');
      if (!output) continue;
      output.textContent = text(output).split('#')[0].trimEnd();
      example.blocks.push(element('p', '乱数の値は実行ごとに変わることがあります。同じ値が続いても正常です。'));
    }
  },
  py22(step) {
    const overview = step('374de9e3');
    const syntax = blockMatching(overview, 'p', node => text(node).startsWith('while文は次のように'));
    syntax?.replaceChildren('while 文の行末に半角コロン ', inline(':'), ' を付けます。',
      '次の行から、繰り返す処理を半角スペース4つ分だけ字下げします。');
    const flowchart = blockMatching(overview, 'p.small-text');
    if (flowchart) overview.blocks.splice(overview.blocks.indexOf(flowchart) + 1, 0,
      element('p', '図の「条件」は、処理の前に毎回判定します。真なら字下げした処理を最後まで行い、条件の判定に戻ります。',
        '最初の判定から偽なら、繰り返しは0回です。'));

    const counter = step('loop-counter');
    const counterIntro = blockMatching(counter, 'p', node => text(node).startsWith('次のコードは、変数'));
    counterIntro?.replaceChildren(inline('i = 1'), ' から始め、', inline('i <= 5'), ' が真のあいだ ',
      inline('i'), ' を表示して1増やします。5のときも表示します。そのあと ',
      inline('i'), ' が6になり、次の判定で偽になるので終了します。');
    if (counter) counter.question.prompt += ' 繰り返しが終わらないときは、出力欄の左にある停止ボタン（■）を押します。コードを直したら、同じ場所にある実行ボタンでやり直せます。';

    const divisible = step('loop-condition-1');
    if (divisible?.sample) {
      divisible.modelCode = divisible.modelCode.replace('nに1つ大きくする', 'nを1つ大きくする');
      divisible.sample.querySelector('code').textContent = divisible.modelCode;
    }
    const divisibleIntro = blockMatching(divisible, 'p', node => text(node).startsWith('nを100からはじめ'));
    divisibleIntro?.replaceChildren('まず初期値の100が19で割り切れるかを調べます。割り切れない間は ',
      inline('n'), ' を1増やして、次の判定へ戻ります。最初に割り切れる114で繰り返しを終えます。',
      '字下げが戻った ', inline('print(n)'), ' は、繰り返しが終わってから1回だけ実行されます。');

    const division = step('loop-condition-2');
    const divisionIntro = blockMatching(division, 'p', node => text(node).startsWith('次のコードは、nが0になるまで'));
    divisionIntro?.replaceChildren('まず初期値が0より大きいかを調べます。真なら2で割った余りを表示し、',
      inline('n'), ' を2で整数除算した商に置き換えます。たとえば ', inline('15 // 2'), ' は7です。');
    const ending = blockMatching(division, 'p', node => text(node).startsWith('最後は'));
    ending?.replaceChildren('正の整数を2で整数除算すると毎回小さくなり、最後は ', inline('1 // 2'),
      ' が0になります。', inline('/'), ' で割ると ', inline('1 / 2'),
      ' は0.5になり、この時点で繰り返しは終わりません。');

    const infinite = step('57a9abe5');
    blockMatching(infinite, 'p', node => text(node).startsWith('例えば、ループ変数'))?.replaceChildren(
      '条件がいつまでも真になるときは、ループ変数の更新を書き忘れていないか、更新行を字下げしたか、値が終了条件に近づく向きに変わるかを確認します。');
    blockMatching(infinite, 'p', node => text(node).startsWith('万が一、無限ループ'))?.replaceChildren(
      '無限ループを検出したときも、まず約2秒間実行してから自動停止します。事前に判定できずに処理が続いた場合も、約5秒で停止します。入力待ちは含みません。途中で止めるには■を押します。');
    if (infinite) {
      // 説明の中で停止と修正を試す。既存の確認ボタン・進捗はそのまま使う。
      infinite.loopExample = 'i = 1\nwhile i <= 5:\n    print(i)';
      infinite.blocks.push(
        element('h4', '無限ループを試してみよう'),
        element('p', '① 最初の3行を実行して、同じ数が何度も表示されることと、自動で止まることを確認しましょう。'),
        element('p', '② ', inline('print(i)'), ' の次の行に、同じ深さで ', inline('i = i + 1'),
          ' を書き足して実行しましょう。1から5まで表示して、繰り返しが終わりますか？'));
    }
  },
  py23(step) {
    const branching = step('74e98efd');
    blockMatching(branching, 'p', node => text(node).startsWith('次のコードは'))?.replaceChildren(
      inline('n = 1'), ' から始め、4と5の両方で割り切れる最小の正の整数を求めます。',
      '条件式は繰り返しを続ける条件です。4か5の少なくとも一方で割り切れない間は、',
      '割り切れ方を表示します。どの分岐を通っても、最後に ', inline('n'), ' を1ずつ増やします。',
      '両方で割り切れたら繰り返しを終え、その値を表示します。');
    blockMatching(branching, 'p', node => text(node).startsWith('この例のwhile文の条件式'))?.replaceChildren(
      '見本どおりに実行して★が付いたら、ドモルガンの法則を使って条件式を ',
      inline('not (n % 4 == 0 and n % 5 == 0)'), ' に書き換え、表示が同じになるか確かめましょう。');

    const collatz = step('babcb4a1');
    blockMatching(collatz, 'p', node => text(node).startsWith('コラッツ予想'))?.replaceChildren(
      element('strong', 'コラッツ予想'), '（3n + 1 問題）は、1937年にロタール・コラッツが提案した、整数に関する未解決問題です。');
    blockMatching(collatz, 'p', node => text(node).startsWith('任意の正の整数'))?.replaceChildren(
      '正の整数から始めます。偶数なら ', inline('n // 2'), ' で2で割った整数の商を求め、',
      '奇数なら ', inline('3 * n + 1'), ' で3倍して1を足します。',
      'どの正の整数から始めても、これを繰り返すといずれ1に達する、というのがコラッツ予想です。');
    blockMatching(collatz, 'p', node => text(node).startsWith('例えば、'))?.replaceChildren(
      '見本では、6 → 3 → 10 → 5 → 16 → 8 → 4 → 2 → 1 と変化します。',
      '最初に初期値を表示し、', inline('n > 1'), ' の間だけ次の値を求めます。',
      '初期値を1にすると、1だけ表示して終了します。ほかの初期値も試し、その値から1に達するか確かめましょう。');

    const breakStep = step('9d126764');
    blockMatching(breakStep, 'p', node => text(node).startsWith('break文は'))?.replaceChildren(
      inline('break'), ' を実行すると、現在の繰り返しを終え、', inline('while'), ' 文の次の処理へ進みます。');
    blockMatching(breakStep, 'p', node => text(node).startsWith('次の例では'))?.replaceChildren(
      inline('i'), ' が3になると、', inline('print()'), ' より先に ', inline('break'),
      ' を実行するので、3は表示されません。');

    const infinite = step('3c7ff495');
    blockMatching(infinite, 'p', node => text(node).startsWith('while文は'))?.replaceChildren(
      inline('while True:'), ' は毎回条件が真になります。繰り返しの途中で終了条件を調べ、',
      '満たしたら ', inline('break'), ' でループを抜けます。');
    blockMatching(infinite, 'p', node => text(node).startsWith('次の例では、aの初期値'))?.replaceChildren(
      '見本では、', inline('a'), ' を表示して2倍に1を足し、そのあとで100より大きいかを調べます。',
      '初期値が100を超えていても、判定より前の処理は1回実行されます。',
      'ループから抜けられないときは、出力欄の左にある停止ボタン（■）を押します。');
    for (const [entry, condition] of [[breakStep, '条件式'], [infinite, 'True']]) {
      const example = blockMatching(entry, 'pre.python.example')?.querySelector('code');
      if (example) example.textContent = [
        'while ' + condition + ':', '    # 繰り返しの処理', '    if 終了条件:', '        break'
      ].join('\n');
    }

    const input = step('4699d7dd');
    const introduction = blockMatching(infinite, 'p', node => text(node).startsWith('次の例では、ユーザー'));
    if (input && introduction) {
      infinite.blocks.splice(infinite.blocks.indexOf(introduction), 1);
      introduction.replaceChildren('入力した文字列を表示し、次の入力を待ちます。半角小文字の ',
        inline('exit'), ' を入力すると ', inline('break'), ' で終了します。');
      input.blocks.unshift(introduction);
    }
    if (input) input.question.prompt =
      '見本を入力して実行しましょう。出力欄に半角で `kaijo`、`school`、`exit` を順に入力し、そのたびに Enter を押します。途中で止めるときは、出力欄の左にある停止ボタン（■）を押します。';
  },
  py24(step) {
    const intro = step('2b36b8f1');
    const syntax = blockMatching(intro, 'pre.python.example')?.querySelector('code');
    if (syntax) syntax.textContent = 'for ループ変数 in range(回数):\n    # 繰り返し処理';
    blockMatching(intro, 'p', node => text(node).startsWith('for文の末尾'))?.replaceChildren(
      'for 文の行末に半角コロン ', inline(':'), ' を付け、繰り返す処理を半角スペース4つ分だけ字下げします。');

    const rangeBasics = step('6edc8bc5');
    blockMatching(rangeBasics, 'p', node => text(node).startsWith('range関数は、range(n)と書くと'))?.replaceChildren(
      inline('range(5)'), ' を for 文に渡すと、0、1、2、3、4がループ変数 ', inline('i'),
      ' に順に入り、処理を5回繰り返します。');
    if (rangeBasics?.sample) rangeBasics.blocks.splice(rangeBasics.blocks.indexOf(rangeBasics.sample), 0,
      element('p', '次の見本では、図の ', inline('range(5)'), ' を ', inline('range(11)'),
        ' に変えます。0 から 10 までの数を順に取り出すので、繰り返しは11回です。'));
    blockMatching(step('47014e3a'), 'p')?.replaceChildren(inline('range()'),
      ' は整数の並びを表す range 型の値を作ります。for 文では整数を順に取り出せます。',
      ' リストとして表示するには ', inline('print(list(range(5)))'), ' と書きます。',
      ' 終了値そのものはいつも範囲の外です。');

    const forms = [
      ['c6c2a18a', 'range(終了値)', '開始値は0、刻み幅は1です。',
        'range(5)', '0、1、2、3、4の5つを取り出します。'],
      ['a7872126', 'range(開始値, 終了値)', '開始値から1ずつ増やし、終了値の手前までを使います。',
        'range(10, 20)', '10から19までを取り出します。'],
      ['385f0a9a', 'range(開始値, 終了値, ステップ)', 'ステップが正なら増え、負なら減ります。0は指定できません。',
        'range(10, 20, 3)', '10、13、16、19を取り出します。開始値と終了値が同じ場合や、終了値から遠ざかる向きに進む場合は、for 文の処理は0回です。']
    ];
    for (const [id, form, description, example, values] of forms) {
      const entry = step(id);
      blockMatching(entry, 'p', node => text(node).startsWith('range('))?.replaceChildren(
        inline(form), ' の使い方です。', description);
      blockMatching(entry, 'p', node => text(node).startsWith('つまり'))?.replaceChildren(
        inline(example), ' では、', values);
    }

    const first = step('7d20dec9'), second = step('7c65e471');
    // 降順はこの単元の基本。元の見出しで生成したIDは変えない。
    for (const loop of [first, second]) {
      if (!loop) continue;
      loop.difficulty = '';
      loop.question.title = loop.question.title.replace('†', '');
    }
    blockMatching(first, 'p', node => text(node).startsWith('ステップには'))?.replaceChildren(
      'ステップを ', inline('-1'), ' にすると、値が1ずつ減ります。繰り返すのは終了値より大きい間です。');
    blockMatching(first, 'p', node => text(node).startsWith('range(5, 0, -1)'))?.replaceChildren(
      inline('range(5, 0, -1)'), ' は5、4、3、2、1を取り出します。終了値の0は含みません。');
    const secondIntro = blockMatching(first, 'p', node => text(node).startsWith('range(5, -1, -1)'));
    if (secondIntro && second) {
      first.blocks.splice(first.blocks.indexOf(secondIntro), 1);
      secondIntro.replaceChildren(inline('range(5, -1, -1)'), ' は5、4、3、2、1、0を取り出します。');
      second.blocks.unshift(secondIntro);
    }

    const sum = step('28191021');
    blockMatching(sum, 'p', node => text(node).startsWith('と変化していきます'))?.replaceChildren(
      '見本どおりに実行して★が付いたら、合計の途中経過も確かめましょう。',
      inline('total = total + i'), ' のすぐ後に、同じ字下げで ', inline('print("i =", i, "total =", total)'), ' を加えて実行します。');
  },
  py25(step) {
    const branch = step('64113ad9');
    const nested = step('24b86247');
    for (const [entry, source] of [
      [branch, 'for i in range(回数):\n    if 条件式:\n        # 条件を満たしたときの処理'],
      [nested, 'for i in range(回数):\n    for j in range(回数):\n        # 繰り返す処理']
    ]) {
      const syntax = blockMatching(entry, 'pre.python.example')?.querySelector('code');
      if (syntax) syntax.textContent = source;
    }
    blockMatching(branch, 'p', node => text(node).startsWith('次の例では'))?.replaceChildren(
      inline('i'), ' に1から9まで順に入れ、1回ずつ3で割った余りを調べます。',
      '余りが0のときだけ ', inline('print(i)'), ' を実行するので、3、6、9が表示されます。');

    blockMatching(nested, 'p', node => text(node).includes('二重の繰り返し構造'))?.replaceChildren(
      '外側の ', inline('i'), ' が九九表の行、内側の ', inline('j'), ' が列を決めます。',
      '行が変わるたびに、', inline('j'), ' は1から始まります。ループが1段内側になるごとに、半角スペース4つ分を字下げします。');
    blockMatching(nested, 'p', node => text(node).startsWith('次の例は'))?.replaceChildren(
      '各行で9列分の積を表示するので、積の表示は ', formula('9 × 9'), ' で81回です。内側の繰り返しを終えるたびに行末で改行するので、改行は9回です。');
    // 3つの print の説明は、見本の該当箇所からパイソン先輩に聞ける。
    if (nested) nested.blocks = nested.blocks.filter(node => !isElement(node) || !node.matches('ol.notes'));
    const result = blockMatching(nested, 'pre.result');
    const code = result?.querySelector('code');
    if (code) {
      code.textContent = code.textContent.trim().split('\n').map(line => ' ' + line.trim() + ' ').join('\n');
      result.classList.add('course-verbatim-output');
    }
    const flag = step('6e29f483');
    if (flag) {
      flag.blocks = [
        element('p', '条件を調べた結果や今の状態を覚えておき、あとで処理を分けるために使う変数を、',
          element('strong', 'フラグ'), 'といいます。ここでは真偽値（', inline('True'), ' と ', inline('False'), '）を使います。'),
        element('p', 'たとえば、ゲームを始めるときに ', inline('is_clear'), ' を ', inline('False'),
          ' にしておきます。ゴールに着いたら ', inline('True'), ' に変更します。このように、条件を満たしたことを記録する操作を「',
          element('strong', 'フラグを立てる'), '」といいます。次のステージに進めるかどうかは、あとでこの値を見て判断できます。'),
        element('h4', 'フラグ変数の命名'),
        element('p', inline('flag'), ' だけでは、何が ', inline('True'), ' なのか分かりにくいことがあります。',
          '「素数か」なら ', inline('is_prime'), '、「閏年か」なら ', inline('is_leap_year'),
          ' のように、', inline('is_'), ' で始めると、どんな状態を表すのか読み取りやすくなります。')
      ];
    }
    const leap = step('c7276dfb');
    blockMatching(leap, 'p', node => text(node).startsWith('閏年の判定'))?.replaceChildren(
      inline('is_leap_year'), ' を最初は ', inline('False'), ' にします。4、100、400で割り切れるかは独立した3つの ',
      inline('if'), ' 文で順に調べます。たとえば2000年では、判定のたびに ', inline('True'), '、',
      inline('False'), '、', inline('True'), ' と変わります。最後の値で平年か閏年かを表示します。');
    blockMatching(leap, 'p', node => text(node).startsWith('yearに1900'))?.replaceChildren(
      '見本の2024年で星が付いたら、', inline('year'), ' を1900、2000、2023に変えて、順に試しましょう。',
      '①〜③の各 ', inline('if'), ' 文の直後に、', inline('is_leap_year'),
      ' がどの値になっているかを追ってみましょう。');
    if (leap) leap.question.prompt = '見本を入力し、`year = 2024` のまま実行して★を付けましょう。';
  },
  py31(step) {
    const introduction = step('6240abea');
    blockMatching(introduction, 'p', node => text(node).startsWith('リストとは'))?.replaceChildren(
      'リストは、複数の値を順序付きでまとめられる Python のデータ型です。中に入っている値を要素と呼びます。');
    const diagram = blockMatching(introduction, 'figure')?.querySelector('svg');
    const numbers = [24, 83, 64, 37, 19];
    const labels = [...(diagram?.querySelectorAll('text') ?? [])];
    const label = value => labels.find(node => text(node) === value);
    const cells = numbers.map((_, i) => label('値' + (i + 1)));
    const caption = diagram?.querySelector('text[y="320"]');
    const single = label('1つの値'), note = label('仕切りのない箱');
    if (single && note && caption && cells.every(Boolean)) {
      diagram.querySelector('desc')?.replaceChildren(
        'number の値は整数の24です。numbers は左から24、83、64、37、19を格納したリストで、インデックスは順に0、1、2、3、4です。');
      single.textContent = '24';
      note.textContent = '整数';
      caption.textContent = 'numbers = [24, 83, 64, 37, 19]';
      const left = caption.cloneNode(false);
      left.setAttribute('x', '220');
      left.textContent = 'number = 24';
      diagram.append(left);
      cells.forEach((cell, index) => {
        const subscript = cell.cloneNode(false);
        cell.setAttribute('y', '158');
        cell.setAttribute('class', 'concept-diagram__text concept-diagram__text--large');
        cell.textContent = String(numbers[index]);
        subscript.setAttribute('y', '228');
        subscript.setAttribute('class', 'concept-diagram__text concept-diagram__text--small concept-diagram__muted');
        subscript.textContent = '[' + index + ']';
        diagram.append(subscript);
      });
    }
    blockMatching(introduction, 'p', node => text(node).startsWith('int型やbool型'))?.replaceChildren(
      '左の ', inline('number'), ' には整数の24を、右の ', inline('numbers'), ' には5個の整数をまとめたリストを代入しています。',
      '各要素の下の番号は、位置を表すインデックスです。先頭の24が0番、末尾の19が4番です。');
    const display = step('1b683054');
    if (display) {
      display.question.title = 'リストを作成して表示する';
      blockMatching(display, 'p')?.replaceChildren(
        '要素をカンマで区切り、角括弧 ', inline('[ ]'), ' で囲むとリストを作れます。', inline('[]'),
        ' は要素が0個の空のリストです。');
      display.blocks.splice(display.blocks.indexOf(display.sample), 0, element('p',
        '図と同じ5個の整数をリストにして ', inline('numbers'), ' に代入し、',
        inline('print(numbers)'), ' でリスト全体を表示してみましょう。'));
    }

    const positive = step('9f991c55'), negative = step('a9b16c9d');
    if (positive) positive.question.title = 'インデックスを指定して要素を取得する';
    if (negative) {
      negative.question.title = '負のインデックスで要素を取得する';
      negative.difficulty = 'extension';
    }
    const negativeIntro = blockMatching(positive, 'p', node => text(node).startsWith('インデックス番号に'));
    if (negative && negativeIntro) {
      positive.blocks.splice(positive.blocks.indexOf(negativeIntro), 1);
      negativeIntro.replaceChildren(inline('-1'), ' は末尾、', inline('-2'), ' は末尾の1つ前です。',
        '5要素のリストでは、', inline('0〜4'), ' または ', inline('-5〜-1'), ' の添字を使えます。',
        '範囲を外れた位置や、空のリストの要素を取得すると ', inline('IndexError'), ' になります。');
      negative.blocks.unshift(negativeIntro);
      const table = blockMatching(positive, 'table')?.cloneNode(true);
      if (table) {
        const label = element('th', '負のインデックス');
        label.scope = 'row';
        table.rows[0].after(element('tr', label, ...[-5,-4,-3,-2,-1].map(index => element('td', inline(String(index))))));
        negative.blocks.splice(1, 0, table);
      }
    }
    blockMatching(step('ba89e7ae'), 'p')?.replaceChildren(
      inline('numbers[i] = 値'), ' のように、既にある位置を指定して書き換えます。',
      '見本では3個目を99に変えます。末尾に新しい要素を加える操作には、次の節で学ぶ ', inline('append()'), ' を使います。');
    blockMatching(step('cd233796'), 'p')?.replaceChildren(
      'リストの基本で扱った取得と書き換えに続いて、要素数を調べる ', inline('len()'), '、末尾に追加する ',
      inline('append()'), '、指定した値を数える ', inline('count()'), '、順番を入れ替える ', inline('shuffle()'), ' を試します。');
    blockMatching(step('a10b2a50'), 'p')?.replaceChildren(
      inline('len(numbers)'), ' はリスト全体の要素数を返します。空のリストなら0です。');
    blockMatching(step('937c9242'), 'p')?.replaceChildren(
      inline('numbers.append(57)'), ' は、元のリストの末尾に57を加えます。呼び出しの値は ', inline('None'),
      ' です。更新したリストを見るには、次の行で ', inline('print(numbers)'), ' と書きます。');
    blockMatching(step('42dba702'), 'p')?.replaceChildren(
      inline('numbers.count(22)'), ' は値が22の要素だけを数えます。該当する要素がなければ0です。',
      inline('len(numbers)'), ' は全要素を数えます。');
    const shuffle = step('7ee31666');
    blockMatching(shuffle, 'p')?.replaceChildren(
      '「応用」は、あとで授業に出てくる項目の印です。', inline('random.shuffle(numbers)'),
      ' はリスト自体の並びを変え、呼び出しの値は ', inline('None'), ' です。',
      '続く ', inline('print(numbers)'), ' で変更後のリストを表示します。何度か実行すると、順番が変わることがあります。',
      '元の要素とそれぞれの個数が保たれているか見比べましょう。');
    const output = blockMatching(shuffle, 'pre.result')?.querySelector('code');
    if (output) output.textContent = output.textContent.split('#')[0].trimEnd();

    const elementLoop = step('c7e790e0'), indexLoop = step('0435b9d8');
    for (const [entry, source] of [
      [elementLoop, 'for 変数 in リスト:\n    # 繰り返し処理'],
      [indexLoop, 'for インデックス番号 in range(len(リスト)):\n    # 繰り返し処理']
    ]) {
      const syntax = blockMatching(entry, 'pre.python.example')?.querySelector('code');
      if (syntax) syntax.textContent = source;
    }
    blockMatching(indexLoop, 'p', node => text(node).startsWith('要素のインデックス番号を使って'))?.replaceChildren(
      '前のステップの ', inline('for fruit in fruits:'), ' は、要素だけを順に取り出します。位置も使う場合は、',
      inline('range(len(fruits))'), ' でインデックスを順に作り、', inline('fruits[i]'), ' でその位置の要素を取得します。');
    blockMatching(step('5f9d835a'), 'p')?.replaceChildren(
      '繰り返しの前に ', inline('doubled_numbers = []'), ' で空のリストを一度だけ作ります。',
      '各回で元の要素を2倍し、そのリストの末尾へ加えます。');
    blockMatching(step('bf0374e4'), 'p')?.replaceChildren(
      '繰り返しの前に ', inline('total = 0'), ' で合計を一度だけ初期化します。',
      '各回で要素を1つ足し、すべての要素を処理し終えたところで合計を表示します。');
  },
  py32(step) {
    const introduction = step('25c9ff7e');
    if (introduction) {
      introduction.question.title = '関数の定義と呼び出し';
      const syntax = blockMatching(step('b5f1ac7c'), 'pre.python.example') ?? element('pre', element('code'));
      syntax.className = 'python example';
      syntax.querySelector('code').textContent =
        'def 関数名(仮引数1, 仮引数2):\n    # 呼び出されたときに行う処理\n    return 戻り値\n\n\n変数 = 関数名(実引数1, 実引数2)';
      const review = blockMatching(introduction, 'p', node => node.querySelector('a'))?.querySelector('a');
      introduction.blocks = [
        element('p', '関数は、一連の処理をひとまとめにしたものです。', review ?? '1-3. 関数',
          ' で使った組み込み関数のほかに、', inline('def'), ' 文を使って自分で関数を定義できます。'),
        syntax,
        element('p', element('strong', '定義する　'), '関数名の後の括弧には、値を受け取る変数（仮引数）を書きます。',
          '行末に半角のコロンを付け、関数内の処理は半角スペース4つ分字下げします。ここで作った変数は関数内で使います。'),
        element('p', element('strong', '呼び出す　'), '字下げが戻ったところからは関数の外です。',
          '関数の定義とメインの処理の間は、見本のように空行を2行入れると読みやすくなります。最後の行で関数を呼び出すと、',
          '指定した値（実引数）が左から順に仮引数に渡り、関数内の処理が始まります。'),
        element('p', element('strong', '値を返す　'), inline('return'), ' を実行すると、そこで関数の処理が終わります。',
          '返された値（戻り値）は、呼び出し元で変数に代入できます。', inline('print()'), ' は画面に表示するための関数です。',
          '表示だけを行い、値を返さずに関数の処理が終わると、戻り値は ', inline('None'), ' になります。')
      ];
    }
    const triangle = step('66735364');
    blockMatching(triangle, 'p')?.replaceChildren(
      inline('triangle_area(3, 4)'), ' を呼ぶと、底辺3は ', inline('base'), '、高さ4は ', inline('height'),
      ' に渡ります。関数の中の ', inline('area'), ' は関数内で使う変数です。',
      '呼び出し元では、返ってきた値を別の変数 ', inline('area'), ' に代入して表示します。');

    const temperature = step('3f3f124a');
    blockMatching(temperature, 'p', node => text(node).startsWith('日本では'))?.replaceChildren(
      'セルシウス温度（セ氏）は ℃、ファーレンハイト温度（華氏）は °F で表します。',
      '華氏は米国などで使われます。セ氏の値に9を掛けて5で割り、32を足すと華氏の値になります。');
    blockMatching(temperature, 'p', node => text(node).startsWith('※変数'))?.replaceChildren(
      '入力した値は実引数 ', inline('celsius'), ' として、仮引数 ', inline('x'), ' に渡ります。',
      '換算した値が返るので、呼び出し元で ', inline('fahrenheit'), ' に代入して表示します。');
    const temperatureOutput = blockMatching(temperature, 'pre.result')?.querySelector('code');
    if (temperatureOutput) temperatureOutput.textContent = temperatureOutput.textContent.replace(/[ \t]+# 36\.4と入力/g, '');
    if (temperature) temperature.question.prompt =
      '見本を入力して実行します。出力欄に「セ氏温度 = 」が表示されたら、半角で 36.4 を入力して Enter を押しましょう。';

    const quadratic = step('39e2bbfa');
    if (!quadratic) return;
    blockMatching(quadratic, 'p')?.replaceChildren(
      '係数 ', inline('a, b, c'), ' を受け取り、二次方程式の実数解を求めます。', inline('a'),
      ' には0以外を入力します。実数解がなければ ', inline('False'), '、重解なら小数1つ、異なる2つの解があれば ',
      inline('[x1, x2]'), ' を返します。呼び出し元で戻り値の型に応じて表示を変えます。');
    const index = quadratic.blocks.indexOf(quadratic.sample);
    quadratic.blocks.splice(index, 0, element('p', inline('math.isclose()'), ' で、引き算する前の ',
      inline('b ** 2'), ' と ', inline('4 * a * c'), ' を比較します。',
      '小数の丸め誤差を考慮して、2つの値がごく近ければ見本では重解として扱います。',
      '「解なし」は、実数の範囲に解がないという意味です。'),
      element('p', inline('return 0.0 if x == 0 else x'), ' は、', inline('x'), ' が0なら ', inline('0.0'),
        '、それ以外なら ', inline('x'), ' を返します。重解が0のときに ', inline('-0.0'), ' と表示されるのを防ぎます。'));
    const quadraticOutput = blockMatching(quadratic, 'pre.result')?.querySelector('code');
    if (quadraticOutput) quadraticOutput.textContent = quadraticOutput.textContent.replace(/[ \t]+# (?:1|-5|6)と入力/g, '');
    quadratic.blocks.push(element('ul',
      element('li', inline('a = 1, b = 2, c = 1'), ' → ', inline('x = -1.0 （重解）')),
      element('li', inline('a = 1, b = 0, c = 1'), ' → ', inline('解なし')),
      element('li', inline('a = 1, b = 0, c = 0'), ' → ', inline('x = 0.0 （重解）')),
      element('li', inline('a = 0.1, b = 0.6, c = 0.9'), ' → 約 −3 の重解')
    ));
    quadratic.question.prompt =
      '見本を入力して実行し、出力欄で a に 1、b に -5、c に 6 を順に入力しましょう。符号と小数点には半角の - と . を使い、1つずつ Enter で確定します。';
  },
  py33(step) {
    const basics = step('4393198c');
    blockMatching(basics, 'p')?.replaceChildren(
      'リストの中にリストを入れたものを2次元リストといいます。表に見立てると、外側のリストの要素が1行ずつに対応し、',
      'それぞれの行リストにはその行の値が入ります。');
    const notation = blockMatching(basics, 'pre.python.example');
    if (notation) basics.blocks.splice(basics.blocks.indexOf(notation), 0,
      element('p', '下は書式です。次の「2次元リストの定義」で、実行できる例を示します。'));
    const definition = step('081b54c4');
    const multiLine = blockMatching(definition, 'pre.python', node => text(node).startsWith('data = [\n'));
    if (multiLine) multiLine.querySelector('code').textContent = py33Matrix;
    blockMatching(definition, 'p')?.replaceChildren(
      inline('data'), ' に3つの行リストを入れます。この例では各行に4つの値があります。',
      'Pythonでは行によってリストの長さが異なっていても構いません。');

    const value = step('1e2a8f9b'), row = step('e30e81df');
    const rowCount = step('783a00a3'), rowLength = step('7078c6a7');
    const indexedValues = step('2181de84'), indexedRows = step('4c08e9dc');
    const directValues = step('7436b7d4'), directRows = step('debe27ec');
    // 従来の教材に加え、for文の字下げだけを変更済みだった旧検証版4件にも対応する。
    for (const entry of [indexedValues, indexedRows, directValues, directRows]) {
      if (!entry?.modelCode.startsWith(py33Matrix)) continue;
      const oldMatrix = py33Matrix.replace(/^    /gm, entry === indexedValues ? '  ' : '      ')
        .replace(/^\]$/m, entry === indexedValues ? ']' : '    ]');
      entry.previousModelCode = entry.modelCode.replace(py33Matrix, oldMatrix);
    }
    for (const [entry, title] of [
      [value, '行と列を指定して値を取得'], [row, '行リストを取得'],
      [rowCount, '行数を取得'], [rowLength, '指定した行の要素数を取得'],
      [indexedValues, '添字を使って値を順に表示'], [indexedRows, '添字を使って行リストを表示'],
      [directValues, '行から取り出した値を順に表示'], [directRows, '行リストを順に取り出して表示']
    ]) {
      if (entry) entry.question.title = title;
    }
    blockMatching(value, 'p')?.replaceChildren(
      inline('data[i][j]'), ' は、行の添字 ', inline('i'), ' と列の添字 ', inline('j'), ' で1つの値を取り出します。',
      'どちらの添字も0から始まります。', inline('data[1][2]'), ' は上から2番目、左から3番目の値 ', inline('23'), ' です。');
    const table = blockMatching(value, 'table');
    for (const header of table?.querySelectorAll('th') ?? []) {
      const coordinate = text(header).match(/^(\d)(行|列)目$/);
      if (!coordinate) continue;
      header.scope = coordinate[2] === '行' ? 'row' : 'col';
      header.textContent = `${coordinate[2]}の添字 ${coordinate[1]}`;
    }
    blockMatching(step('464958f4'), 'p')?.replaceChildren(
      inline('data[1][2] = 99'), ' と代入すると、上から2番目、左から3番目の値だけが99に変わります。');
    blockMatching(rowCount, 'p')?.replaceChildren(
      inline('len(data)'), ' は外側のリストの長さを返します。この例では行リストが3つあるので、行数は3です。');

    for (const [previous, next, prefix, contents] of [
      [value, row, 'data[i]のように', [inline('data[i]'), ' は行リストを1つ取り出します。',
        inline('data[1]'), ' なら上から2番目の行 ', inline('[21, 22, 23, 24]'), ' が返ります。']],
      [rowCount, rowLength, 'また、len(data[2])', [inline('len(data[2])'), ' は上から3番目の行にある値を数えます。この見本では4個です。',
        '行ごとに長さが違うときも、その行の個数を取得できます。']],
      [indexedValues, indexedRows, '外側のループ内で', [inline('print(data[i])'), ' で行リストを丸ごと表示します。',
        '外側のループだけで1行ずつ進み、角括弧とカンマを含むリストの形で出力します。']],
      [directValues, directRows, 'この方法では', [inline('for row in data:'), ' で行リストを1つずつ取り出し、',
        inline('print(row)'), ' でそのまま表示します。行や列の添字を用意せず、外側のループだけで書けます。']]
    ]) {
      const introduction = blockMatching(previous, 'p', node => text(node).startsWith(prefix));
      if (!introduction || !next) continue;
      previous.blocks.splice(previous.blocks.indexOf(introduction), 1);
      introduction.replaceChildren(...contents);
      next.blocks.unshift(introduction);
    }

    const loops = step('33d0e17b');
    blockMatching(loops, 'p')?.replaceChildren(
      '各行をリストとして表示するには、行を取り出す1つの ', inline('for'), ' 文を使います。',
      '行の中の値を1つずつ表示するには、行を取り出す外側のループと、値を取り出す内側のループを使います。');
    const references = blockMatching(loops, 'p', node => text(node).startsWith('基本的には'));
    const [listLesson, nestedLesson] = references?.querySelectorAll('a') ?? [];
    if (listLesson && nestedLesson) references.replaceChildren('参照するステップは「', listLesson, '」と「', nestedLesson, '」です。');
    blockMatching(indexedValues, 'p')?.replaceChildren('この見本は、行と列の位置を添字で指定して値を1つずつ表示します。');
    blockMatching(indexedValues, 'p', node => text(node).startsWith('len(data)で'))?.replaceChildren(
      '外側のループでは ', inline('i'), ' を0から ', inline('len(data) - 1'), ' まで変えて、行を先頭からたどります。');
    blockMatching(indexedValues, 'p', node => text(node).startsWith('内側のループ'))?.replaceChildren(
      '内側のループでは ', inline('j'), ' を0から ', inline('len(data[i]) - 1'), ' まで変えて、その行の値を先頭から表示します。');
    blockMatching(directValues, 'p')?.replaceChildren(
      '外側のループで行リストを ', inline('row'), ' に取り出し、その行の中の値を内側のループで ', inline('x'), ' に1つずつ取り出します。',
      inline('row[0] = 99'), ' と書くと元の行の先頭が変わります。', inline('x = 99'), ' と書くと変数 ', inline('x'), ' に別の値が入ります。');

    for (const entry of [indexedValues, directValues]) {
      const result = blockMatching(entry, 'pre.result');
      const code = result?.querySelector('code');
      if (!code) continue;
      code.textContent = code.textContent.trim().split('\n')
        .map(line => line.trim().split(/ +/).join('\t') + '\t').join('\n');
      result.classList.add('course-verbatim-output');
      entry.blocks.splice(entry.blocks.indexOf(result) + 1, 0, element('p',
        inline('end="\\t"'), ' で値の後にタブを入れます。タブは次の表示位置まで幅を空けるので、間隔は表示環境によって変わります。',
        '字下げが1段浅い ', inline('print()'), ' は、内側のループを終えるたびに1回だけ改行します。'));
    }
  },
  py34(step, entries) {
    for (const entry of entries) {
      for (const result of entry.blocks.filter(node => isElement(node) && node.matches('pre.result'))) {
        const code = result.querySelector('code');
        if (code?.textContent.trimStart().startsWith('{')) {
          code.textContent = code.textContent.replace(/"([^"\r\n]+)"(?=\s*:)/g, "'$1'");
        }
      }
    }
    blockMatching(step('8f26949a'), 'p')?.replaceChildren(
      '辞書（ディクショナリー、', inline('dict'), '）は、キーと値の組をまとめて持ちます。',
      'この単元では文字列をキーに使います。整数などもキーにできます。',
      '辞書はキーを追加した順序を保ち、値を取り出すときには対応するキーを指定します。');
    const basics = step('8f26949a');
    if (basics) {
      const form = source => {
        const block = element('pre', element('code', source));
        block.className = 'python example';
        return block;
      };
      basics.blocks.push(
        element('h4', '辞書の定義'),
        element('p', '波括弧 ', inline('{ }'), ' の中に、キーと値の組をカンマで区切って並べます。キーと値の間は半角のコロンで区切ります。'),
        form('辞書名 = {キー1: 値1, キー2: 値2, …}'),
        element('h4', '値の取り出し'),
        element('p', '角括弧の中に、取り出したい値に対応するキーを書きます。'),
        form('値 = 辞書名[キー]'),
        element('p', 'リストの添字 ', inline('0'), ' は先頭の位置を表します。辞書 ', inline('d'), ' の ', inline('d[0]'),
          ' は、整数の ', inline('0'), ' をキーにして値を取り出す操作です。次の例文で、実際に辞書を作って値を取り出しましょう。')
      );
    }
    // （2）のみ、見本の準備部分までを初期値にする。下書きがあれば通常の復元を優先する。
    for (const id of ['5c1d401a', '29cde252', '16af38ab', 'cb6f65af', '7a5c0a53', 'b8edfd97',
      '39034da1', '0e7aaf49', 'f7db356c', '03996988', 'acc617fa']) {
      const item = step(id);
      const prefix = item?.modelCode?.match(/^(?:#[^\n]*\n)*prices = \{[^\n]+\}\n/)?.[0];
      if (!prefix) continue;
      const lines = item.modelCode.split('\n');
      applyStarter(item, inputStarter(lines, [[prefix.split('\n').length - 1, lines.length]],
        '辞書 `prices` の定義は入力済みです。'));
    }
    amendText(step('80cbba7e'), '小人(小学生以下)', '小人（4歳から小学生まで）');
    amendText(step('950709b0'), '小人(小学生以下)', '小人（4歳から小学生まで）');

    const missingKey = step('38e5a16a');
    if (missingKey?.sample) {
      const expected = { name: 'KeyError', message: "'大学生'" };
      missingKey.expectedException = expected;
      missingKey.question.prompt = '見本をコード欄に入力して実行し、出力欄に表示されるエラーの最後の行を確認しましょう。';
      blockMatching(missingKey, 'p')?.replaceChildren(inline('prices'), ' に ', inline('"大学生"'),
        ' というキーは登録されていません。角括弧でこのキーを指定すると ', inline('KeyError'), ' が発生します。');
      missingKey.sample.classList.add('error');
      const output = blockMatching(missingKey, 'pre.result')?.querySelector('code');
      if (output) output.textContent = `${expected.name}: ${expected.message}`;
    }

    blockMatching(step('5c1d401a'), 'p')?.replaceChildren(
      '1行目で辞書を用意し、', inline('辞書[キー] = 値'), ' の形で代入します。',
      '登録済みの ', inline('"幼児"'), ' を指定すると、値が0から1000に変わり、表示順では同じ位置に載ります。');
    blockMatching(step('29cde252'), 'p')?.replaceChildren(
      '1行目の辞書に、同じ ', inline('辞書[キー] = 値'), ' の形で代入します。',
      '未登録の ', inline('"大学生"'), ' を指定したので、キーと値の組が辞書の末尾に加わります。');

    const getRegistered = step('16af38ab'), getMissing = step('cb6f65af');
    blockMatching(getRegistered, 'p')?.replaceChildren(
      inline('prices.get("中人")'), ' は、登録済みのキー ', inline('"中人"'), ' に対応する値 ', inline('7000'), ' を返します。');
    const none = blockMatching(getRegistered, 'p', node => text(node).includes('None'));
    if (none && getMissing) {
      getRegistered.blocks.splice(getRegistered.blocks.indexOf(none), 1);
      none.replaceChildren(inline('prices.get("大学生")'), ' は、キーがないため ', inline('None'),
        ' を返します。', inline('None'), ' は値がないことを表すPythonの特別な値です。',
        inline('prices.get("大学生", 7400)'), ' のように第2引数を書くと、キーが見つからないときに返す値を指定できます。',
        inline('get()'), ' は辞書の中身を保ったまま、値を読み取ります。');
      getMissing.blocks.unshift(none);
    }
    const setMissing = step('7a5c0a53');
    const comparison = blockMatching(setMissing, 'p');
    if (comparison) {
      comparison.replaceChildren(inline('prices.setdefault("大学生", 7400)'),
        ' は、未登録のキーと料金の組を追加して ', inline('7400'), ' を返します。');
      const table = element('table', element('thead', element('tr', ...['操作', '登録済みのキー', '未登録のキー'].map(label => {
        const header = element('th', label);
        header.scope = 'col';
        return header;
      }))), element('tbody',
        element('tr', element('td', inline('get(キー, 既定値)')), element('td', '元の値を返す'), element('td', '既定値を返す')),
        element('tr', element('td', inline('setdefault(キー, 既定値)')), element('td', '元の値を返す'),
          element('td', 'キーと既定値の組を追加し、既定値を返す'))));
      setMissing.blocks.splice(setMissing.blocks.indexOf(comparison) + 1, 0, table);
    }
    step('b8edfd97')?.blocks.unshift(element('p', inline('"小人"'), ' は登録済みです。',
      inline('prices.setdefault("小人", 7400)'), ' は現在の料金 ', inline('5000'), ' を返します。'));

    blockMatching(step('39034da1'), 'p')?.replaceChildren(
      inline('キー in prices'), ' は、辞書のキーを調べます。', inline('"中人"'), ' は登録済みなので ', inline('True'),
      ' になります。値として ', inline('None'), ' を入れたキーの登録も、この方法で確認できます。');
    step('0e7aaf49')?.blocks.unshift(element('p', inline('"大学生" in prices'), ' の結果は ', inline('False'),
      ' です。最初に用意した辞書に「大学生」のキーがあるかを確かめましょう。'));
    const deletion = step('f7db356c');
    if (deletion) deletion.question.title = 'キーと値の組を削除する（del文）';
    blockMatching(deletion, 'p')?.replaceChildren(
      inline('del prices["中人"]'), ' で「中人」というキーと、その料金の組を削除します。未登録のキーを指定すると ',
      inline('KeyError'), ' が発生します。');

    const keys = step('03996988');
    blockMatching(keys, 'p')?.replaceChildren(inline('prices.keys()'), ' は、辞書のキーを参照するビューを返します。',
      'ビューには辞書の現在の内容が反映されます。', inline('for key in keys:'), ' でキーを登録順に取り出せます。',
      'リストとして添字を使いたいときは ', inline('list(keys)'), ' で変換します。');
    const keyOutput = blockMatching(keys, 'pre.result')?.querySelector('code');
    if (keyOutput) keyOutput.textContent = keyOutput.textContent.replace(/"([^"\n]+)"/g, "'$1'");
    blockMatching(step('acc617fa'), 'p')?.replaceChildren(inline('prices.values()'), ' は、辞書の値を参照するビューを返します。',
      inline('for value in values:'), ' で、キーが登録された順に対応する値を取り出せます。');

    const loop = step('b7bd1300');
    blockMatching(loop, 'p')?.replaceChildren(
      inline('for'), ' 文に辞書をそのまま渡すと、キーを登録順に取り出せます。',
      '値が必要なときは、取り出したキーを角括弧に入れます。下はその書式です。');
    const syntax = blockMatching(loop, 'pre.python')?.querySelector('code');
    if (syntax) {
      syntax.parentElement.classList.add('example');
      syntax.textContent = 'for キー変数 in 辞書:\n    値 = 辞書[キー変数]';
    }
  },
  py41(step) {
    const introduction = step('0a4b91da');
    const opening = blockMatching(introduction, 'p');
    const listLesson = opening?.querySelector('a');
    opening?.replaceChildren(
      'リニアサーチ（線形探索法）は、リストの先頭から探す値と要素を1つずつ比較する方法です。',
      'リストを並べ替える準備は不要です。最初に一致した時点で探索を終え、最後まで一致しなければ未発見です。');
    if (listLesson) opening.append(' リストを順に調べる方法は「', listLesson, '」で扱いました。');

    const flow = step('882687aa');
    if (flow) {
      flow.procedureBlocks = [element('ol',
        element('li', 'リスト ', inline('arr'), ' と探索値 ', inline('target'), ' を用意します。要素数を ', inline('n'),
          ' とし、見つけた位置を記録する ', inline('x'), ' には「未発見」を表す ', inline('-1'), ' を入れます。'),
        element('li', '最初は先頭の ', inline('i = 0'), ' から始め、今の位置の ', inline('arr[i]'), ' と ', inline('target'), ' を比べます。'),
        element('li', '一致したら ', inline('x = i'), ' として探索を終えます。同じ値が複数あっても、最初に見つけた位置を使います。'),
        element('li', '一致しなければ、次の要素があるかを調べます。あれば ', inline('i'), ' を1増やして手順②に戻ります。'),
        element('li', '最後まで一致しなければ、', inline('x = -1'), ' のまま探索を終えます。'))];
      flow.url.hash = 'linear-flow-target';
      flow.blocks.unshift(element('p',
        '探索値に45を入れて「この値で開始」を押し、「次へ」で進めましょう。',
        '10、23、45の順に3回比較し、', inline('x = 2'), ' で終わります。13でも同じ手順を試すと、7回比較して ',
        inline('x = -1'), ' のまま終わります。'), element('p',
        '図の「x番目」は、先頭を0とするインデックス番号です。見本ではループの後の ', inline('if x != -1:'),
        ' で、発見した場合と未発見の場合のどちらの出口に進むかを決めます。'));
    }
    const demo = step('e248582a');
    if (demo) {
      demo.arrayDemoGuide = '初期配列で、まず45を探します。次に探索値を13へ変え、「この値で開始」で同じ配列を調べましょう。結果のインデックス番号は0から数えます。「別の見本（7個）」で例文と同じ配列を試せます。';
      demo.url.hash = 'linear-flow-target';
      demo.interactiveLinkText = '元の教材のフローチャートで試す';
      demo.arrayDemoFallbackGuide = 'フローチャートで探索値に45または13を入れ、「この値で開始」を押してから「次へ」で進めます。';
    }

    const program = step('66e7909a');
    const note = blockMatching(program, 'p');
    note?.replaceChildren(inline('arr'), ' は array（配列）を略した変数名です。', inline('x = -1'),
      ' はこのプログラムで未発見を表す印です。一致したら0以上の添字を ', inline('x'), ' に入れ、', inline('break'),
      ' でループを終えます。同じ値が複数あっても、最初に一致した位置が残ります。');
    if (program?.sample) {
      program.blocks.splice(program.blocks.indexOf(program.sample), 0,
        element('p', '下は探索値に45を入力したときの例です。'));
      program.question.prompt = '見本を入力して実行し、出力欄で探索値に45を入れましょう。再実行して13を入れ、表示の違いを確かめましょう。';
      const output = blockMatching(program, 'pre.result')?.querySelector('code');
      if (output) output.textContent = output.textContent.replace(/ +# 45と入力した場合/g, '');
    }

    const count = step('fbdf499a');
    if (count) count.blocks = [
      element('p', '探索回数は、探す値とリストの要素を比較した回数です。先頭の添字は0なので、最初の一致が添字 ',
        formula('i'), ' なら ', formula('i + 1'), ' 回比較します。'),
      element('ul', element('li', '先頭で一致すると1回です。'), element('li',
        'リストの要素が ', formula('n'), ' 個のとき、末尾で初めて一致する場合も、最後まで見つからない場合も ', formula('n'), ' 回です。')),
      element('h4', '平均探索回数'),
      element('p', '要素の重複がない ', formula('n ≥ 1'), ' 個のリストを考えます。探す値はリストにあり、どの位置にある確率も同じとします。',
        '1回から ', formula('n'), ' 回までがそれぞれ確率 ', formula('1/n'), ' で起こるので、比較回数の合計を ', formula('n'), ' で割ります。'),
      element('p', formula('(1 + 2 + … + n) ÷ n = (n + 1) ÷ 2')),
      element('p', '要素が7個なら、平均は ', formula('(1 + 2 + 3 + 4 + 5 + 6 + 7) ÷ 7 = 4'), ' 回です。')
    ];

    const extrema = step('a53ec9c7');
    const first = blockMatching(extrema, 'p');
    first?.replaceChildren('要素が1個以上あるリストの最大値や最小値を、先頭から調べます。',
      '先頭の値を暫定値に使うので、要素がすべて負でも扱えます。');
    blockMatching(extrema, 'p', node => node !== first)?.replaceChildren(
      '添字1から末尾まで比較し、最大値を探すときはより大きい値、最小値を探すときはより小さい値で更新します。',
      '要素が ', formula('n'), ' 個なら比較回数は ', formula('n − 1'), ' 回です。要素が1個なら比較は0回で、先頭の値が答えです。',
      '位置も保存する場合、同じ値では更新せずにおくと最初の位置が残ります。');
  },
  py42(step) {
    blockMatching(step('fcfbccd1'), 'p')?.replaceChildren(
      'バイナリサーチ（二分探索法）は、整列したリストの中央を調べ、次に調べる範囲を半分ずつに絞ります。',
      'この単元の手順と見本では、小さい値から大きい値への昇順を使います。降順のリストを調べる場合は、大小で進む側を逆にします。');

    const procedure = step('4d3d427d');
    blockMatching(procedure, 'p')?.replaceChildren('昇順のリストについて、次の手順で探します。添字は0から始まります。');
    blockMatching(procedure, 'ol')?.replaceChildren(
      element('li', inline('left = 0'), ' と ', inline('right = n - 1'), ' で、両端を含む最初の探索範囲を決めます。',
        inline('left <= right'), ' なら探索を始めます。'),
      element('li', inline('mid = (left + right) // 2'), ' で中央の添字を求めます。要素数が偶数の範囲では、中央2つの左側を選びます。'),
      element('li', '中央の値 ', inline('arr[mid]'), ' が探索値 ', inline('target'), ' と同じなら、添字 ', inline('mid'), ' を記録して終わります。'),
      element('li', '中央の値が探索値より小さければ、中央とそれより左を調べ終えます。', inline('left = mid + 1'), ' で右側に絞ります。'),
      element('li', '中央の値が探索値より大きければ、中央とそれより右を調べ終えます。', inline('right = mid - 1'), ' で左側に絞ります。'),
      element('li', inline('left <= right'), ' の間は2〜5を繰り返します。', inline('left > right'), ' になったら範囲が空になり、未発見です。'));

    const flow = step('1a3d3073');
    if (flow) {
      flow.url.hash = 'binary-flow-target';
      flow.blocks.unshift(element('p',
        '図の「x 番目」とデモの「インデックス番号」は、どちらも0始まりの添字を指します。',
        '探索値6で始めると中央の値5、8、6の順に調べ、添字6を見つけます。12では最後に範囲が空になり、未発見のまま終わります。',
        '2つの探索値を入れ替えて、「次へ」で範囲がどう狭まるかを比べましょう。'));
    }
    const demo = step('a83b0d6b');
    if (demo) {
      demo.arrayDemoGuide = '初期配列で6を探し、次に探索値を12へ変えて「この値で開始」を押しましょう。同じ配列で、探索範囲の変化と比較回数を比べます。';
      demo.url.hash = 'binary-flow-target';
      demo.interactiveLinkText = '元の教材のフローチャートで試す';
      demo.arrayDemoFallbackGuide = 'フローチャートで探索値に6または12を入れ、「この値で開始」を押してから「次へ」で進めます。';
    }

    const basic = step('bebfc663');
    blockMatching(basic, 'p')?.replaceChildren(
      'この見本は昇順のリストを探索します。同じ値が複数あるときは、最初に調べて一致した位置が返ります。',
      '空リストでは初めから ', inline('right = -1'), ' なので、中央を一度も調べずに未発見で終わります。');
    if (basic?.sample) {
      basic.blocks.splice(basic.blocks.indexOf(basic.sample), 0, element('p', '下は探索値に5を入力したときの例です。'));
      basic.question.prompt = '見本を入力して実行し、探索値に5を入れましょう。続けて、1、19、12でも結果を確かめましょう。';
      const output = blockMatching(basic, 'pre.result')?.querySelector('code');
      if (output) output.textContent = output.textContent.replace(/ +# 5と入力した場合/g, '');
    }

    const count = step('98273c27');
    if (count) {
      count.studyView = 'counts';
      count.blocks = [
        element('p', '探索回数は、調べた要素の個数です。バイナリサーチでは中央の要素を調べるたびに1回、',
          'リニアサーチでは次の要素を調べるたびに1回と数えます。ここでは0から始まる連番のリストを使うので、添字 ', inline('mid'), ' と値 ', inline('arr[mid]'), ' は同じ数になります。'),
        element('h4', '最大探索回数'),
        element('p', '候補が ', formula('m'), ' 個なら、中央の1個を調べた後に残す片側は、最大で ', formula('⌊m/2⌋'), ' 個です。',
          '末尾を探す場合は、大きい側の候補が毎回残ります。最初の中央で一致した場合の探索回数は1回です。'),
        element('p', '要素数 ', formula('n = 0'), ' の探索回数は0回です。', formula('n ≥ 1'), ' では最大で ',
          formula('⌊log₂ n⌋ + 1'), ' 回です。', formula('⌊ ⌋'), ' は小数部分を切り捨てる記号です。',
          'たとえば ', formula('2³ = 8'), ' なので ', formula('log₂ 8 = 3'), ' となり、8個の最大は4回です。'),
        element('h4', '平均探索回数'),
        element('p', '重複のないリストに探索値があり、どの値を探す確率も等しいとします。',
          '表の探索回数に、その回で見つかる値の数を掛け、合計を要素数で割ります。'),
        element('p', '15個の表では1回で見つかる値は1個、2回は2個、3回は4個、4回は8個です。',
          '平均は ', formula('(1×1 + 2×2 + 3×4 + 4×8) ÷ 15 = 49/15'), ' 回です。')
      ];
    }
    const graph = step('32407be7');
    if (graph) {
      graph.studyView = 'comparison';
      graph.blocks = [element('p', '要素数を変えて、最大で何回調べるかを比べましょう。1個以上のリストの要素数を2倍にすると、リニアサーチの最大回数は2倍になり、バイナリサーチでは1回だけ増えます。')];
    }

    for (const [id,size] of [['70d66c0c',16],['4c2f620e',256]]) {
      const exercise = step(id);
      const table = blockMatching(exercise,'table');
      if (!table || !exercise.sample) continue;
      const targets = Array.from(table.rows[0].cells).slice(1).map(cell=>Number(text(cell)));
      const answers = Array.from(table.rows[2].cells).slice(1).map(cell=>Number(text(cell)));
      blockMatching(exercise,'p')?.replaceChildren(
        '0から', String(size - 1), 'までの整数を昇順に並べた', String(size), '個のリストを ', inline('list(range(' + size + '))'), ' で作ります。',
        '探索値 ', inline(targets.join('、')), ' について、リニアサーチとバイナリサーチで何回調べるかを紙に予想しましょう。実行後に「答え合わせ」を開いて、両方の回数を比べます。');
      exercise.question.prompt = '予想したら、見本をコード欄に入力して実行しましょう。出力されたバイナリサーチの探索回数を確かめます。';
      const listing = exercise.sample.querySelector('code');
      exercise.modelCode = [
        `arr = list(range(${size}))`, '', `for target in [${targets.join(', ')}]:`, '    left = 0', '    right = len(arr) - 1', '    cnt = 0',
        '    while left <= right:', '        mid = (left + right) // 2', '        cnt = cnt + 1', '        if arr[mid] == target:', '            break',
        '        elif arr[mid] < target:', '            left = mid + 1', '        else:', '            right = mid - 1',
        '    print(target, "の探索回数は", cnt, "回")'
      ].join('\n');
      exercise.previousModelCode = exercise.modelCode.replace('cnt = cnt + 1', 'cnt += 1');
      exercise.expectedStdout = targets.map((target,index)=>`${target} の探索回数は ${answers[index]} 回`).join('\n');
      listing.textContent = exercise.modelCode;
      exercise.blocks.splice(exercise.blocks.indexOf(table),1);
      const details = element('details',element('summary','答え合わせ'),table);
      exercise.blocks.push(details);
    }
  },
  py43(step) {
    const swap = step('1b68124c');
    blockMatching(swap, 'p')?.replaceChildren(
      inline('a = b'), ' を先に実行すると、元の ', inline('a'), ' の値が失われます。',
      '先に ', inline('tmp'), ' に保存すると、上書き後も元の値を使えます。');
    amendText(swap, 'tmpは空', 'まだ代入していない');
    if (swap) swap.blocks = swap.blocks.filter(node => !isElement(node) ||
      !(node.matches('p') && text(node).startsWith('Pythonでは、変数')) &&
      !(node.matches('pre') && text(node) === 'a, b = b, a'));
    blockMatching(swap, 'p', node => text(node).startsWith('ただし、共通テスト'))?.replaceChildren(
      '共通テスト用プログラム表記でも追えるように、この例文では一時変数 ', inline('tmp'), ' を使う手順を練習します。');

    blockMatching(step('d8b433e9'), 'p')?.replaceChildren(
      'バブルソート（単純交換法）は、隣り合う値を比較して並び順が逆なら交換する方法です。',
      'この単元では未整列部分の右側から比較し、小さい値を左へ送ります。1周ごとに未整列部分の最小値の位置が確定します。');

    const procedure = step('d0a07263');
    blockMatching(procedure, 'ol')?.replaceChildren(
      element('li', '未整列のリストを用意します。', inline('i'), ' は整列済みの範囲のすぐ後ろの添字で、初めは0です。'),
      element('li', '外側の1周ごとに、未整列部分の右端から左へ隣り合う2要素を比較します。'),
      element('li', '右の値が左の値より小さいときだけ交換します。同じ値は交換しません。'),
      element('li', inline('i'), ' まで比較すると、未整列部分の最小値が添字 ', inline('i'), ' に確定します。'),
      element('li', inline('i'), ' を1増やし、確定済みの部分を除いて繰り返します。残りが1要素になったら終了です。'));

    const basic = step('c996dee4');
    const trace = step('b5634390');
    const history = step('71513605');
    moveIntroduction(basic, trace, '手順');
    moveIntroduction(trace, history, 'バブルソートの途中経過');
    blockMatching(basic, 'p', node => text(node).startsWith('for j in range'))?.replaceChildren(
      inline('j'), ' は比較する2要素のうち左側の添字です。最初に調べる組は末尾の2要素なので、',
      inline('j'), ' は ', inline('n - 2'), ' から始めます。',
      inline('range(n - 2, i - 1, -1)'), ' は1ずつ減り、終了値 ', inline('i - 1'),
      ' を含まないため、最後に調べる左側の添字は ', inline('i'), ' です。');
    blockMatching(trace, 'p', node => text(node).startsWith('つまり、'))?.replaceChildren(
      inline('i'), ' の値が ', inline('k'), ' のときは、外側の ', inline('k + 1'),
      ' 周目です。その周が終わると、添字 ', inline('k'), ' の要素が確定します。');
    blockMatching(trace, 'p', node => text(node).startsWith('このときjの値は'))?.replaceChildren(
      '左側の添字 ', inline('j'), ' が ', inline('i'), ' になったら、その周の比較は終わりです。',
      inline('i'), ' より前は、すでに位置が確定しています。');
    blockMatching(history, 'p', node => text(node).startsWith('さきほどのプログラムを'))?.replaceChildren(
      '基本のバブルソートに ', inline('print(arr)'), ' を加え、2つの値を交換した直後にリスト全体を出力します。',
      'この配列では比較が28回、交換が14回です。区切り線の間には、交換後の配列が14行表示されます。');

    const counts = step('6388aec5');
    if (counts) counts.blocks = [
      element('h4', '交換が0回のとき'),
      element('p', '最初から昇順に並んでいるときは、比較しても交換は0回です。同じ値は交換しません。'),
      element('h4', '比較回数と交換回数'),
      element('p', '見本では交換のない周も最後まで続けます。要素数を ', formula('n'),
        ' とすると、最初の周は ', formula('n − 1'), ' 回、次は ', formula('n − 2'),
        ' 回と、比較回数が1ずつ減ります。全体の比較回数は ', formula('n(n − 1) ÷ 2'),
        ' 回です。要素が0個か1個なら比較は0回です。'),
      element('p', '交換回数は並び方によって変わります。すべて異なる値が逆順に並ぶと、どの比較でも交換するため、比較回数と交換回数は同じです。')
    ];
    fillSortPractice(step('1c48f8cb'), {
      fixed: [[8, 2, 4, 1]], lengths: [5, 6, 10], trace: bubbleExchangeRows,
      fallbackItem: (index, length) => length - index - 1
    });
  },
  py44(step) {
    blockMatching(step('79f76620'), 'p')?.replaceChildren(
      '選択ソート（単純選択法）は、未整列部分の最小値を探し、その部分の先頭の要素と交換することを繰り返します。',
      '未整列部分の先頭の位置を確定し、次の要素から先を未整列部分として扱います。');

    blockMatching(step('d5593bfe'), 'ol')?.replaceChildren(
      element('li', '未整列部分の先頭の添字を ', inline('i'), ' とします。最初は ', inline('i = 0'), ' です。'),
      element('li', 'その先頭の値を暫定の最小値とし、位置を ', inline('min_index = i'), ' として記録します。'),
      element('li', '添字 ', inline('j = i + 1'), ' から末尾までを順に調べます。暫定の最小値より小さい値を見つけたときだけ ',
        inline('min_index'), ' を更新します。同じ値であれば候補を維持します。'),
      element('li', '末尾まで調べると最小値の位置が決まります。', inline('min_index'), ' と ', inline('i'),
        ' が異なる場合にその2つの要素を交換し、添字 ', inline('i'), ' の要素を確定します。'),
      element('li', inline('i'), ' を1ずつ増やします。未整列部分が最後の1要素になったら、その要素の位置も確定します。'));

    const example = step('cf89bd88');
    if (example?.sample) {
      example.blocks.splice(example.blocks.indexOf(example.sample), 0, element('p',
        '見本は、外側のループが1周終わるたびに配列を1行表示します。8個の例では比較が28回、異なる位置を入れ替える交換が6回で、',
        '区切り線の間には7行表示されます。交換のない周も表示するので、同じ配列が続くことがあります。'));
    }

    const counts = step('b3d7e4ac');
    if (counts) counts.blocks = [
      element('h4', '比較回数'),
      element('p', '並び順に関係なく、最初の周では ', formula('n − 1'), ' 回、次の周では ', formula('n − 2'),
        ' 回と、比較が1回ずつ減ります。要素数が ', formula('n'), ' 個のとき、全体の比較回数は ',
        formula('(n − 1) + (n − 2) + … + 1 = n(n − 1) ÷ 2'), ' 回です。空リストの比較回数は0回です。'),
      element('h4', '交換回数'),
      element('p', '位置が異なるときだけ、1周につき最大1回交換します。', formula('n ≥ 1'),
        ' のとき最大 ', formula('n − 1'), ' 回で、要素が0個なら交換も0回です。'),
      element('p', '要素が8個なら、昇順のリストで交換0回、逆順の ', inline('[7, 6, 5, 4, 3, 2, 1, 0]'),
        ' で4回、', inline('[1, 2, 3, 4, 5, 6, 7, 0]'), ' で最大の7回です。いずれも比較は28回です。'),
      element('h4', 'バブルソートとの比較'),
      element('p', '4-3の、途中で打ち切らず最後まで調べるバブルソートの見本と比べると、比較回数は同じです。',
        '交換回数は並び方で変わり、実際の処理時間は比較や交換の実装にも左右されます。')
    ];

    const practice = step('c27b190e');
    if (practice) practice.blocks.unshift(element('p',
      '練習の表では、交換で配列が変化した直後だけを示します。確認テストも同じ数え方です。'));
    fillSortPractice(practice, {
      fixed: [[3, 7, 9, 5, 1]], lengths: [6, 7, 10], trace: selectionExchangeRows, attempts: 500,
      fallbackItem: (index, length) => (index + 1) % length
    });
  },
  py45(step) {
    blockMatching(step('923a37b8'), 'p')?.replaceChildren(
      '挿入ソート（単純挿入法）は、未整列部分の先頭の値を取り出し、整列済み部分の適切な位置へ挿入する方法です。');

    blockMatching(step('dac508a2'), 'ol')?.replaceChildren(
      element('li', '先頭の1要素を整列済みとし、2番目の要素から順に処理します。'),
      element('li', '未整列部分の先頭の値を ', inline('tmp'), ' に保存します。'),
      element('li', '整列済み部分を右から調べ、', inline('tmp'), ' より大きい値を1つずつ右へずらします。'),
      element('li', inline('tmp'), ' 以下の値が見つかるか、先頭まで調べたところで止めます。',
        '同じ値はずらさないので、等しい値どうしは元の順序を保ちます。'),
      element('li', '空いた位置へ ', inline('tmp'), ' を書き戻し、そこまでを整列済みとします。'),
      element('li', '未整列の要素がなくなるまで繰り返します。'));

    const forLoop = step('ee8191a2'), whileLoop = step('2a7fb17f');
    moveIntroduction(forLoop, whileLoop, 'while文を使った挿入ソートのプログラム');
    if (forLoop) forLoop.question.title = '挿入ソート（for文）';
    if (whileLoop) whileLoop.question.title = '挿入ソート（while文）';
    blockMatching(forLoop, 'p', node => text(node).startsWith('整列済みのうち'))?.replaceChildren(
      inline('ins'), ' は挿入先の添字です。', inline('arr[j] <= tmp'), ' なら ', inline('ins = j + 1'), ' として止めます。',
      '先頭までの値をすべてずらすと ', inline('j'), ' は0で最後の処理を終え、', inline('ins'),
      ' は初期値の0のままです。いずれも最後に ', inline('arr[ins]'), ' に ', inline('tmp'), ' を入れます。');
    blockMatching(whileLoop, 'p', node => text(node).startsWith('整列済みのうち'))?.replaceChildren(
      'while文では、値を右へずらすたびに ', inline('j'), ' を1減らします。',
      '先頭までずらした場合は ', inline('j = -1'), ' で止まります。その場合も、途中で止まった場合も、挿入先は ',
      inline('j + 1'), ' です。');
    if (whileLoop?.sample) whileLoop.blocks.splice(whileLoop.blocks.indexOf(whileLoop.sample), 0, element('p',
      inline('j >= 0'), ' を先に判定するので、整列済み部分の左端を過ぎたら値の比較に進みません。',
      inline('arr[-1]'), ' はリストの末尾を指します。左端の先を調べる際に、その末尾の値は比較しません。'));
    for (const example of [forLoop, whileLoop]) {
      if (!example?.sample) continue;
      example.blocks.splice(example.blocks.indexOf(example.sample), 0, element('p',
        '見本は、挿入が終わるたびに配列を1行表示します。右へずらさなかった周を含めて7行です。',
        'この配列では値の比較が18回、右への移動が14回です。'));
    }

    const counts = step('effd8840');
    if (counts) counts.blocks = [
      element('h4', '最大比較回数・最大移動回数'),
      element('p', '異なる値が逆順なら、2番目の値では1回、3番目では2回と、毎回整列済みの値をすべて右へずらします。',
        '要素数を ', formula('n'), ' とすると、値を比べる回数と右へずらす回数はともに ',
        formula('1 + 2 + … + (n − 1) = n(n − 1) ÷ 2'), ' 回です。'),
      element('h4', '最小比較回数・最小移動回数'),
      element('p', '要素数が0個か1個なら、比較・移動はいずれも0回です。2個以上で初めから昇順なら、各周の最初の比較で止まります。',
        '比較は ', formula('n − 1'), ' 回、移動は0回です。'),
      element('h4', '平均移動回数と平均比較回数'),
      element('p', '異なる値のすべての並び方が同じ確率で現れるとします。整列済みの値が ',
        formula('i'), ' 個ある周では、右へずらす回数は0回から ', formula('i'), ' 回まで等確率なので平均は ',
        formula('i ÷ 2'), ' 回です。全体の平均移動回数は ', formula('(1 + 2 + … + (n − 1)) ÷ 2 = n(n − 1) ÷ 4'), ' 回です。'),
      element('p', '比較回数には、右へずらす比較に加え、挿入先を確定させるために止まったときの値の比較も含みます。',
        'たとえば異なる値が2個なら、平均移動は0.5回、平均比較は1回です。'),
      element('h4', 'バブルソートとの比較'),
      element('p', '同じ並びから始めると、挿入ソートで値を右へ1つずらす総回数と、バブルソートで隣り合う逆順の値を交換する総回数は同じです。',
        'ほぼ整列済みの場合、挿入ソートでは挿入先が見つかった時点で、その周の比較を打ち切れます。'),
      element('p', '整列済みの配列に値が加わったときは、その値だけを正しい位置へ挿入できます。',
        '値の数が増えると平均移動回数は要素数の2乗の規模で増えます。間隔を空けた部分列で挿入ソートを行う考え方は、シェルソートにつながります。')
    ];

    const practice = step('b2e6d832');
    if (practice) practice.blocks.unshift(element('p',
      '練習と確認テストでは、右への移動があった周について、挿入し終わって配列が変化した直後の行を示します。'));
    fillSortPractice(practice, {
      fixed: [[9, 7, 3, 5, 1], [5, 3, 0, 1, 4, 2]], lengths: [7, 10],
      trace: insertionRows, attempts: 500, fallbackItem: (index, length) => length - index - 1,
      rowName: '変化', instruction: ' を昇順に並べ替えます。配列が変化する周の挿入直後の並びを予想し、「？」を開いて答え合わせをしましょう。'
    });
  },
  py46(step) {
    const introduction = step('dc4e1fd3');
    if (introduction) introduction.blocks = [
      element('p', 'クイックソートは、基準となる値「ピボット（pivot）」と比べてリストを分け、分けた範囲に同じ整列処理を繰り返す方法です。'),
      element('p', '関数が自分自身を呼び出すことを「再帰」といいます。調べる範囲の要素が0個か1個になったら、その呼び出しを終えます。')
    ];

    const procedure = step('8bd227a1');
    if (procedure) procedure.blocks = [
      element('p', '位置交換版の手順です。', inline('start'), ' と ', inline('end'), ' は処理する範囲の両端の添字で、両端の要素も含めます。'),
      element('ol',
        element('li', inline('start >= end'), ' なら、範囲の要素数が0個か1個なので終了します。'),
        element('li', '中央の添字 ', inline('middle = (start + end) // 2'), ' を求め、その位置にある値を ', inline('pivot'),
          ' に入れます。偶数個なら中央の2要素のうち左側を選びます。この分割が終わるまでピボットの値は固定します。'),
        element('li', inline('left'), ' を ', inline('start'), ' に、', inline('right'), ' を ', inline('end'), ' に置きます。'),
        element('li', inline('left <= right'), ' の間は、現在の添字から調べます。',
          element('ol',
            element('li', '左は ', inline('arr[left] < pivot'), ' の間だけ右へ進み、ピボット以上の値で止まります。'),
            element('li', '右は ', inline('arr[right] > pivot'), ' の間だけ左へ進み、ピボット以下の値で止まります。'),
            element('li', 'どちらの走査もピボットと等しい値で止まります。', inline('left <= right'), ' なら2か所の値を交換します。',
              '同じ位置を指しているときは値がそのままです。どちらの場合も ', inline('left'), ' を1増やし、', inline('right'), ' を1減らします。'))),
        element('li', '分割後、', inline('start'), ' から ', inline('right'), ' まではピボット以下、',
          inline('left'), ' から ', inline('end'), ' まではピボット以上です。同じ値が両側に入る場合もあります。',
          'まだ範囲内の値は並べ替えの途中なので、両方の範囲について同じ関数を再帰的に呼び出します。')),
      element('p', 'ここで取り出すのは、整列する前の中央位置の値です。ピボットの選び方には、無作為に選ぶ方法や、複数の候補を並べて中央の値を選ぶ方法もあります。')
    ];

    const flowchart = step('6c51db87');
    if (flowchart) {
      flowchart.interactiveLinkText = '元の教材でフローチャートを操作する';
      flowchart.blocks.unshift(element('p', '「この配列で開始」を押します。「次へ」と「戻る」で、',
        '各処理に対応する配列、添字、通った経路を確認できます。'));
    }

    const demo = step('8feddf2f');
    if (demo) {
      demo.interactiveLinkText = '元の教材で配列デモを操作する';
      demo.blocks.unshift(
        element('p', '「次へ」でピボットの選択や交換を1ステップずつ進め、「戻る」で直前の状態へ戻れます。'),
        element('p', '配列デモは左右の添字が交差した時点で走査を打ち切り、異なる位置を入れ替えたときだけ交換を数えます。',
          'Pythonの位置交換版は左右それぞれの ', inline('while'), ' 条件を調べ切り、同じ位置でも代入して両方の添字を進めます。'),
        element('p', '「別の見本（5個）」で試せる ', inline('[3, 4, 0, 1, 2]'), ' の要素とピボットの値の比較は、配列デモでは15回、Pythonの位置交換版では16回です。'));
    }

    const inPlace = step('4b157297');
    inPlace?.blocks.unshift(
      element('p', inline('left'), '、', inline('right'), '、', inline('middle'), ' はリストの添字です。関数は元のリストを直接並べ替え、',
        '戻り値は ', inline('None'), ' です。'),
      element('p', '見本は8要素なので、最初の中央の添字は3、ピボットは値0です。最初の分割のあと、',
        '添字0の1個と、添字1〜7の7個に分けて処理します。'));

    const forLoop = step('b765cb89');
    if (forLoop?.sample) {
      forLoop.blocks = forLoop.blocks.filter(node => !isElement(node) || !node.matches('p') ||
        !text(node).startsWith('さらに内包表記を用いると'));
      blockMatching(forLoop, 'p', node => text(node).startsWith('Pythonでは'))?.replaceChildren(
        '各要素を1回ずつ取り出し、ピボットより小さい値は ', inline('left'), '、等しい値は ', inline('middle'),
        '、大きい値は ', inline('right'), ' に入れます。ここでの3つの名前は、それぞれのリストを表します。');
      forLoop.blocks.splice(forLoop.blocks.indexOf(forLoop.sample), 0,
        element('p', inline('left'), ' と ', inline('right'), ' を再帰で並べ替え、', inline('middle'),
          ' はそのまま間につなぎます。元のリストを保ったまま結果を返します。要素が0個か1個なら、渡されたリスト自体を返します。'),
        element('p', '偶数個のときは ', inline('len(arr) // 2'), ' で中央の右側を選びます。',
          'この見本は添字4の値7が最初のピボットです。'));
    }

    const comprehension = step('0e6bf431');
    if (comprehension) comprehension.difficulty = 'extension';
    comprehension?.blocks.unshift(
      element('p', inline('[x for x in arr if x < pivot]'), ' は、条件を満たす要素を集めたリストを作る内包表記です。',
        '小さい値の ', inline('left'), ' と同様に、等しい値を ', inline('middle'), '、大きい値を ', inline('right'), ' に集めます。',
        '3つのリストを1つずつ作るので、1回の分割で対象のリストを3回調べます。'),
      element('p', 'for文版と同じように、小さい側と大きい側を再帰で並べ替え、等しいリストを間につないで結果を返します。',
        '元のリストを保ち、0個または1個ならそのリスト自体を返します。見本の最初のピボットは、中央の右側にある値7です。'));

    const features = step('4671260b');
    if (features) features.blocks = [
      element('h4', 'ほぼ半分ずつ分けられる場合'),
      element('p', '要素数を ', formula('n'), ' とします。ほぼ半分ずつに分けられると、要素が1個になるまでの段数は ',
        formula('log₂ n'), ' 程度です。各段で分割対象になる要素は合計で高々 ', formula('n'), ' 個なので、全体の処理は ',
        formula('n log₂ n'), ' の規模になります。'),
      element('p', '二分探索は調べる範囲を片側に絞ります。クイックソートは分けた両側を処理します。'),
      element('h4', '分割の偏りが続く場合'),
      element('p', 'たとえば ', inline('[3, 4, 0, 1, 2]'), ' では、中央の値は0です。3グループ版では0より小さい側が空になり、',
        '位置交換版では最初に1個と4個の範囲に分かれます。'),
      element('p', '大きい側にほとんどの要素が残る分割が続くと、一度に調べる要素の数が少しずつしか減りません。',
        'この場合、全体の処理は ', formula('n²'), ' の規模で増えます。ほぼ整列済みのリストでは、挿入ソートの方が少ない処理で済む場合もあります。'),
      element('h4', '比較回数の例'),
      element('p', '実際の回数は、分割方法や数え方によって変わります。見本の8要素を並べ替えると、要素とピボットの値の比較は、',
        '位置交換版で40回、for文版で56回、内包表記版で96回です。', inline('<'), '、', inline('>'), '、', inline('=='),
        ' で値を調べるたびに1回と数え、添字どうしの比較は除きます。'),
      element('p', 'for文版と内包表記版では、ピボットと等しいグループをまとめます。たとえば8要素が全部同じ値なら、どちらも最初の分割で終わります。')
    ];
  },
  py51(step) {
    moveIntroduction(step('afc1f2ea'), step('5ac641db'), '棒グラフの表示');
    moveIntroduction(step('0a44bfe5'), step('65983157'), '三角関数');
    moveIntroduction(step('6e53e98a'), step('bdccd974'), '実習2 サインカーブ');
    moveIntroduction(step('95a77fa8'), step('6b822679'), '実習5 リサジュー曲線');
    const intro = step('8a6f185c');
    if (intro) {
      intro.question.title = 'グラフを描く準備';
      const example = element('pre', element('code', 'import matplotlib.pyplot as plt\nimport japanize_matplotlib'));
      example.className = 'python example';
      intro.blocks = [
        element('p', 'グラフを描くには、Matplotlib の ', inline('pyplot'), ' モジュールを使います。次の2行はグラフの例文練習に入力済みです。'),
        example,
        element('p', '1行目で ', inline('pyplot'), ' を ', inline('plt'), ' という名前で使えるようにします。2行目で、グラフに日本語のタイトルや軸の名前を表示できるようにします。'),
        element('p', 'この単元を開くとライブラリと日本語フォントの準備が始まります。準備中でも実行ボタンを押せます。')
      ];
    }
    const line = step('afc1f2ea');
    line?.blocks.push(element('p', '表示したグラフは、画像の下の「ファイルに保存」でPNG画像として保存できます。'));
    blockMatching(line, 'p', node => text(node).startsWith('$x$座標と$y$座標'))?.replaceChildren(
      inline('x'), ' 座標と ', inline('y'), ' 座標の値を別々の配列に入れます。同じ添字の値が1組の座標です。',
      inline('plt.plot(x, y)'), ' で点を順に結び、', inline('plt.show()'), ' で表示します。');
    const format = step('88458c48');
    blockMatching(format, 'p', node => text(node).startsWith('円などを縦横同じ比率'))?.replaceChildren(
      inline('plt.axis("equal")'), ' は、x軸とy軸の1単位を画面上で同じ長さにします。円や楕円を本来の縦横比で表示するときに使います。');
    blockMatching(format, 'p', node => text(node).startsWith('グラフの大きさを指定する場合'))?.replaceChildren(
      inline('plt.figure(figsize=(横, 縦))'), ' を ', inline('plt.plot()'), ' の前に書きます。大きさの単位はインチです。');
    const legendHeading = blockMatching(format, 'h5', node => text(node) === '凡例の表示');
    if (legendHeading) format.blocks.splice(format.blocks.indexOf(legendHeading)+1,0,element('p',
      '見本の ', inline('label'), ' に系列名を書きます。系列を描いたあとに ', inline('plt.legend()'), ' を呼ぶと、凡例に名前が表示されます。'));
    for (const paragraph of format?.blocks.filter(node => isElement(node) && node.matches('p') && text(node).startsWith('colorは')) ?? []) {
      paragraph.replaceChildren(inline('color'), ' は ', inline('"red"'), ' や ', inline('"blue"'), ' のほか、',
        inline('"#FF5733"'), ' のように引用符付きのカラーコードでも指定できます。');
    }

    const generate = step('9e1dc0fd');
    blockMatching(generate, 'p', node => text(node).startsWith('NumPyの機能を用いて'))?.replaceChildren(
      inline('np.arange(start, stop, step)'), ' は、', inline('start'), ' から ', inline('step'), ' ずつ値を増やします。',
      inline('stop'), ' は範囲の外側を指定する引数です。小数を刻むと丸め誤差で境界付近の値がずれるため、実際の末尾の値も確認しましょう。');
    const arangeExample = blockMatching(generate, 'p', node => text(node).startsWith('例えば、'));
    if (arangeExample) generate.blocks.splice(generate.blocks.indexOf(arangeExample)+1,0,element('p',
      '両端の値と点数を指定するときは、円の例で使う ', inline('np.linspace(start, stop, num)'), ' が便利です。既定では両端を含みます。'));
    blockMatching(generate, 'p', node => text(node).startsWith('Pythonでは、'))?.replaceChildren(
      'Pythonでは、1.23 × 10⁴ を ', inline('1.23e4'), '、−5.67 × 10⁻⁸ を ', inline('-5.67e-8'), ' と書けます。');

    blockMatching(step('d570da7d'), 'p', node => text(node).startsWith('NumPy配列'))?.replaceChildren(
      'NumPy配列では ', inline('3 * x'), ' で各要素を3倍できます。', inline('3 * np.array([1, 2])'), ' の値は ', inline('[3, 6]'), ' です。',
      'Pythonのリストの ', inline('3 * [1, 2]'), ' は要素の並びを繰り返し、', inline('[1, 2, 1, 2, 1, 2]'), ' になります。',
      'リストの要素を一つずつ計算するときは、for文を使います。');
    blockMatching(step('0a44bfe5'), 'p', node => text(node).startsWith('np.log10(x)'))?.replaceChildren(
      '正の値 ', inline('x'), ' の常用対数（底10）を ', inline('np.log10(x)'), ' で求めます。',
      inline('np.log2(x)'), ' は底2、', inline('np.log(x)'), ' は自然対数です。');
    const trig = step('65983157');
    blockMatching(trig, 'p', node => text(node).startsWith('ただし、sin'))?.replaceChildren(
      'NumPyの三角関数に渡す角はラジアンです。', formula('180°'), ' は ', formula('π'), ' radなので、度の配列を ', inline('np.radians(degrees)'), ' でラジアンに換算してから計算します。');
    blockMatching(trig, 'p', node => text(node).startsWith('また、np.pi'))?.replaceChildren(inline('np.pi'), ' は円周率 ', formula('π'), ' です。');
    if (trig) trig.blocks.push(element('p',
      '180°と360°の正弦は理論上0です。浮動小数点の丸めにより、実行結果では0にごく近い小さな値が表示されます。'));
    blockMatching(step('6e53e98a'), 'p', node => text(node).startsWith('次の例では、'))?.replaceChildren(
      'この例では、放物線 ', formula('y = x²'), ' を描きます。');
    blockMatching(step('bdccd974'), 'p', node => text(node).startsWith('次の例では、'))?.replaceChildren(
      formula('y = sin(x)'), ' を描きます。横軸に使う ', inline('degrees'), ' は度のまま使い、正弦の計算には換算したラジアンを渡します。');

    // 式を変える試行は、見本とその★判定を保ったまま出力例の後に案内する。
    for (const [id, assignment, label, compare] of [
      ['6e53e98a', 'y = 2 * x ** 2 - 20 * x - 20', '$y=2x^2-20x-20$', '放物線の頂点はどこに移りましたか。'],
      ['bdccd974', 'y = 2 * np.sin(2 * radians + np.pi / 8)', 'y = 2 sin(2x + pi/8)',
        '式の x はラジアン、横軸は度です。0度から360度までの波の数と高さはどう変わりましたか。']
    ]) {
      const example = step(id);
      const trial = blockMatching(example, 'p', node => text(node).includes('変えてもう一度'));
      if (trial) example.blocks.splice(example.blocks.indexOf(trial), 1,
        element('p', element('strong', '見本を実行して★を獲得したら'), '、次の3か所を変更してもう一度実行しましょう。'),
        element('ol',
          element('li', '計算式の行を ', inline(assignment), ' にします。'),
          element('li', '凡例は ', inline('plt.plot()'), ' の中の ', inline('label="' + label + '"'), ' で指定します。'),
          element('li', '題名の行を ', inline('plt.title("' + label + ' のグラフ")'), ' にします。')),
        element('p', '題名と凡例が新しい式にそろったことを確かめ、見本と比べましょう。', compare));
    }

    const sorting = step('d9a75797');
    blockMatching(sorting, 'p', node => text(node).startsWith('挿入ソートの平均移動回数'))?.replaceChildren(
      '要素数を ', formula('n'), ' とします。青は挿入ソートの平均移動回数の目安 ', formula('n(n − 1) ÷ 4'), '、',
      '赤はクイックソートの処理量の増え方の目安 ', formula('n log₂ n'), ' です。', element('br'),
      'クイックソートでは、基準値を選んでデータを大小に分け、分けた先でも同じ操作を繰り返します。',
      'ほぼ半分ずつに分かれると約 ', formula('log₂ n'), ' 段になり、各段で合わせて約 ', formula('n'), ' 個を扱います。',
      'ここでは2つの式から増え方を比べます。実行時間の測定や、比較回数の厳密な計算はしていません。');
    if (sorting?.sample) {
      sorting.legacyModelCode = sorting.modelCode;
      sorting.modelCode = sorting.modelCode.replace('label="挿入ソート"', 'label="挿入ソート（平均移動の目安）"')
        .replace('label="クイックソート"', 'label="クイックソート（増え方の目安）"');
      sorting.sample.querySelector('code').textContent = sorting.modelCode;
      const graph = blockMatching(sorting, '.result');
      if (graph) {
        graph.querySelector('img')?.setAttribute('src', './img/pythoneditor/py51-sort-comparison.png');
        graph.querySelector('img')?.setAttribute('alt', '式から求めた処理量の目安。青は挿入ソートの平均移動回数、赤はクイックソートの増え方。');
        graph.append(element('p', '式から求めた処理量の目安。青は挿入ソートの平均移動回数、赤はクイックソートの増え方です。交点は2つの式の値が一致する位置です。'));
      }
    }

    const circle = step('95a77fa8');
    if (circle?.sample) circle.blocks.splice(0,circle.blocks.indexOf(circle.sample),
      element('h4', '実習4 円のグラフ'),
      element('p', '原点を中心とする半径1の円では、媒介変数 ', formula('t'), ' から座標の組 ', formula('(x, y)'),
        ' を ', formula('x = cos(t)'), '、', formula('y = sin(t)'), ' で求め、順に結びます。'),
      element('p', inline('np.linspace(-np.pi, np.pi, 1000)'), ' は ', formula('−π'), ' と ', formula('π'), ' を含めて1000点を等間隔に作ります。両端で同じ座標に戻ります。',
        inline('plt.axis("equal")'), ' は縦横の1単位の長さをそろえます。'));
    const lissajous = step('6b822679');
    if (lissajous?.sample) {
      lissajous.blocks.splice(0,lissajous.blocks.indexOf(lissajous.sample),
        element('h4', '実習5 リサジュー曲線'),
        element('p', '横方向と縦方向に振動する座標を組み合わせると、リサジュー曲線になります。',
          'たとえば基準の信号を横軸に、測りたい信号を縦軸に置くと、周波数の比を調べる手がかりになります。'),
        element('p', formula('x = sin(a × t + δ)'), '、', formula('y = sin(b × t)'), ' の組を、', formula('t'), ' が ', formula('−π'), ' から ', formula('π'), ' まで変わる順に結びます。',
          formula('δ'), ' は振動の始まりのずれ（位相差）です。'),
        element('p', '見本では横方向に3回、縦方向に4回振動します。', formula('δ = π ÷ 2'),
          ' の図は右辺に3か所、上辺に4か所で接します。位相差を変えると形や接点の位置が変わります。'));
      blockMatching(lissajous, 'p', node => text(node).startsWith('$a$,$b$の値'))?.replaceChildren(
        '動きの違いを確かめるときは、', inline('a'), '、', inline('b'), '、', inline('delta'),
        ' のうち一つだけを変えて、見本の形と比べましょう。');
    }
  },
  py52(step) {
    function explainExample(example, ...blocks) {
      if (example?.sample) example.blocks.splice(0, example.blocks.indexOf(example.sample), ...blocks);
    }

    function reviseExampleCode(example, update) {
      if (!example?.sample) return;
      example.legacyModelCode = example.modelCode;
      example.modelCode = update(example.modelCode);
      example.sample.querySelector('code').textContent = example.modelCode;
    }

    const modelling = step('07e97e55');
    blockMatching(modelling, 'p', node => text(node).startsWith('モデルは、'))?.replaceChildren(
      element('strong', '静的モデル'), 'は時間による変化を扱わず、', element('strong', '動的モデル'),
      'は時間とともに変化する様子を扱います。模型や建築図面は静的モデル、人口の推移などは動的モデルの例です。');
    modelling?.blocks.push(element('p', '計算に確率的な要素を含むかどうかでも分類できます。',
      element('strong', '確定モデル'), 'では、同じ初期条件・入力・規則から同じ結果が得られます。サイコロのような偶然の要素を取り入れるものは',
      element('strong', '確率モデル'), 'です。'));

    explainExample(step('eaf6d0a1'),
      element('p', '複利法では、残高に利息を足し、翌年は利息を含めた残高から次の利息を計算します。'),
      element('ol',
        element('li', formula('利息 = 前年の残高 × 年利'), ' で求め、毎年1円未満を切り捨てます。'),
        element('li', formula('新しい残高 = 前年の残高 + 利息'), ' でその年の残高を求めます。')),
      element('p', '見本では ', inline('x'), ' に開始時の0年、', inline('y'), ' に初期残高10,000円を入れます。',
        '毎年、', inline('int(amount * rate)'), ' で利息を求め、', inline('append()'),
        ' で年数と新しい残高を記録します。', inline('\\t'), ' は出力にタブを入れます。'));

    const population = step('9ff2906c');
    explainExample(population,
      element('p', 'A市は16万人で年5%、B市は24万人で年1%ずつ人口が増えると仮定します。開始時を0年とし、人口増加率を一定にして20年後まで計算します。'),
      element('p', 'A市がB市と等しくなる年を除き、', inline('nA > nB'),
        ' が初めて成立した年だけを表示します。見本では11年後です。グラフの横軸は年、縦軸は人口（万人）です。'));
    reviseExampleCode(population, code => code.replace('plt.ylabel("人口")', 'plt.ylabel("人口（万人）")'));
    const populationGraph = blockMatching(population, 'div.result');
    populationGraph?.querySelector('img')?.setAttribute('src', './img/pythoneditor/py52-population.png');
    populationGraph?.querySelector('img')?.setAttribute('alt', '0〜20年の両市の人口。縦軸の単位は万人。A市がB市を初めて上回るのは11年後。');
    populationGraph?.append(element('p', '横軸は0〜20年、縦軸の人口は万人単位です。'));

    const reaction = step('ff99b3ee');
    if (reaction) {
      reaction.blocks = [
        element('p', 'AがBへ変わる一次反応では、Aが減る速さは、その時点のAの量に比例します。Aが多いほど速く減り、Aが少なくなると減り方も緩やかになります。'),
        element('p', 'ここではAから減った分と同じ量がBに増えると仮定します。そのため、AとBの合計は一定です。'),
        element('p', '冷める物体と周囲の温度差のように、現在の値に比例する速さで減る身近な例にも、同じ形の式が現れます。')
      ];
    }
    const reactionExample = step('2c4a816e');
    explainExample(reactionExample,
      element('p', '単位時間あたりのAの減少割合を ', formula('k'), '、1ステップの時間幅を ', formula('Δt'), '（', inline('dt'), '）',
        ' とします。このシミュレーションでは、更新前のAの量を使って、1ステップの変化量を次の式で近似計算します。'),
      element('ul', element('li', formula('ΔA = −k × A × Δt'), '（Aの符号付き変化量）'),
        element('li', formula('ΔB = −ΔA'), '（Bの増加量）')),
      element('p', 'コードの ', inline('dA = k * nA * dt'), ' はAから引く量を正の値で求めます。',
        '見本では ', inline('k = 0.40'), '、', inline('dt = 0.2'), ' なので、最初にAから8を引き、Bに8を足します。'));

    reviseExampleCode(reactionExample, code => code.replace('Aの変化率（単位時間あたりに変化する割合）', 'Aの単位時間あたりの減少割合'));

    const growth = step('a82be713');
    explainExample(growth,
      element('p', '人口予測の例では、個体数に対する増加の割合を一定としました。ロジスティック成長では、資源に限りがある環境を表すため、個体数 ',
        formula('N'), ' が増えるにつれ、1個体あたりの増加率 ', formula('r × (1 − N/K)'), ' を下げます。'),
      element('p', formula('r'), ' は個体数が少ないときの増加率の目安です。', formula('K'), ' は環境収容力で、このモデルで増加が止まる個体数です。'),
      element('p', 'このシミュレーションでは、更新前の個体数を使って1ステップの増加量を次の式で近似計算します。'),
      element('p', formula('ΔN = r × N × (1 − N/K) × Δt')),
      element('p', 'コードの ', inline('dN'), ' がこの増加量です。個体数が少ないときやKに近いときは増加量が小さく、同じ時間幅ではKの半分で最大になります。'),
      element('p', '見本ではKは1,000です。更新前の時刻460.5で個体数が約500になり、次の1ステップでの増加量は約1.25で最大になります。'));

    reviseExampleCode(growth, code => code.replace('増加率（1単位時間あたりの個体数の増加割合）', '個体数が少ないときの1単位時間あたりの増加率の目安'));

    const sir = step('02d515da');
    explainExample(sir,
      element('p', 'SIRモデルは、集団を三つに分けて、それぞれの人数の割合の変化を表します。この架空の例では、'),
      element('ul', element('li', formula('S'), ' は未感染者の割合です。'),
        element('li', formula('I'), ' は現在の感染者の割合です。'),
        element('li', formula('R'), ' は回復して免疫を持つ人の割合です。')),
      element('p', '最初は ', inline('S = 0.999'), '、', inline('I = 0.001'), '、', inline('R = 0'),
        ' とします。モデル内で人が同じ集団の中を移るため、', formula('S + I + R = 1'), ' です。'),
      element('p', '感染率の係数を ', formula('β'), '、回復率の係数を ', formula('γ'), ' とします。このシミュレーションでは、時間幅 ',
        formula('Δt'), ' ごとの変化量を次の式で近似計算します。'),
      element('ul', element('li', formula('ΔS = −β × S × I × Δt')),
        element('li', formula('ΔI = (β × S × I − γ × I) × Δt')),
        element('li', formula('ΔR = γ × I × Δt'))),
      element('p', 'コードは ', inline('dS'), '、', inline('dI'), '、', inline('dR'),
        ' をすべて更新前の割合から求めてから、それぞれの値に足します。グラフの縦軸は人口に占める割合です。'));
    reviseExampleCode(sir, code => code.replace('除去率（回復率）', '回復率')
      .replaceAll('感受性保持者の割合', '未感染者の割合')
      .replaceAll('除去者の割合', '回復者の割合')
      .replace('感受性保持者 (Susceptible) ', '未感染者')
      .replace('感染者 (Infected)', '感染者')
      .replace('除去者 (Removed)', '回復者'));
    const sirGraph = blockMatching(sir, 'div.result');
    sirGraph?.querySelector('img')?.setAttribute('src', './img/pythoneditor/py52-sir.png');
    sirGraph?.querySelector('img')?.setAttribute('alt', '時間とともに変わる未感染者・感染者・回復者の割合。感染者の割合は途中で最大になり、その後0に近づく。');
    if (sirGraph) sir.blocks.splice(sir.blocks.indexOf(sirGraph) + 1, sir.blocks.length,
      element('p', '凡例の S は未感染者、I は感染者、R は回復者を表します。感染者の割合は途中で最大になり、その後0に近づきます。'));
  },
  py53(step) {
    const dice = step('a73aad20');
    blockMatching(dice, 'p', node => text(node).startsWith('サイコロを$n$回'))?.replaceChildren(
      '公平なサイコロを ', formula('n'), ' 回振り、1〜6の各目が出た回数を棒グラフで表します。');
    blockMatching(dice, 'p', node => text(node).startsWith('試行回数を'))?.replaceChildren(
      '試行回数を60、600、6,000と変えて比べてみましょう。さらに回数を増やした結果は下の図で確認できます。');
    blockMatching(dice, 'p', node => text(node).startsWith('このように、試行回数が'))?.replaceChildren(
      '図ごとに縦軸の回数の尺度が違います。各目の回数を総回数で割った割合 ',
      inline('counts[i] / n'), ' を、理論上の確率 ', formula('1/6'), ' と比べましょう。',
      '試行回数が多いほど、', formula('1/6'), ' に近い割合が得られやすくなります。');

    const average = step('a02499ba');
    blockMatching(average, 'p')?.replaceChildren(
      'サイコロを6,000回振り、1回目からn回目までの平均を順に記録します。見本では前回までの合計 ',
      inline('total'), ' に今回の出目を1回だけ足し、', inline('total / n'), ' をリストに追加します。',
      '横軸は回数、縦軸はその時点の累積平均です。',
      element('br'),
      '公平なサイコロの出目の平均の理論値は3.5です。試行回数が多いほど3.5に近い平均が得られやすくなります（大数の法則）。',
      'たとえば3、4の平均は3.5ですが、次に6が出ると平均は約4.33になります。');
    const meanGraph = blockMatching(average, 'div.result');
    const meanImage = meanGraph?.querySelector('img');
    meanImage?.setAttribute('src', './img/py53_121_cumulative.png');
    meanImage?.setAttribute('alt', 'サイコロを6,000回振った1回の実行例。横軸は試行回数、青線は累積平均、赤の破線は理論値3.5。');
    meanImage?.classList.add('course-dice-mean-figure');

    const weather = step('bbcc25b6');
    const transitionFigure = blockMatching(weather, 'figure.concept-figure');
    for (const label of transitionFigure?.querySelectorAll('text[dominant-baseline="middle"]') ?? []) {
      label.classList.add('course-weather-loop-label');
    }
    blockMatching(weather, 'p', node => text(node).startsWith('0日後の天気が'))?.replaceChildren(
      '遷移確率行列 ', inline('prob_matrix'), ' の行は今日の天気、列は翌日の天気です。行・列の順はどちらも晴れ、曇り、雨で、各行の確率の合計は1です。',
      element('br'), '今日が晴れなら ', inline('weather'), ' は0です。まず ', inline('prob_matrix[0]'), ' で1行分の確率 ',
      inline('[0.5, 0.3, 0.2]'), ' を取り出して ', inline('probs'), ' に入れます。次に、その行の先頭 ',
      inline('probs[0]'), ' を読むと、翌日も晴れる確率の0.5が得られます。', element('br'),
      '乱数 ', inline('r'), ' が0以上0.5未満なら晴れ、0.5以上0.8未満なら曇り、0.8以上1未満なら雨を選びます。',
      '区間の長さが図の矢印の確率に対応します。');
    blockMatching(weather, 'p.small-text')?.replaceChildren(
      '見本では0日後を晴れとして記録し、そこから30回、翌日の天気を決めます。ステッププロットは0日後から30日後までを表し、棒グラフの日数の合計は31日です。');

    blockMatching(step('4fe4fce2'), 'p')?.replaceChildren(
      element('strong', 'モンテカルロ法'), 'では、乱数で多くの試行を行い、その結果から面積や体積などを近似します。');
    const pi = step('23470b8c');
    blockMatching(pi, 'p', node => text(node).startsWith('平面の第１象限'))?.replaceChildren(
      '第1象限の一辺1の正方形の中に、点 ', formula('(x, y)'), ' を一様な乱数で打ちます。原点からの距離が1以下、つまり ',
      formula('x² + y² ≤ 1'), ' なら四分円の範囲に入ります。正方形の面積は1、四分円の面積は ', formula('π/4'), ' です。',
      'したがって、四分円に入った点の割合 ', inline('cnt / n'), ' を4倍すると円周率を近似できます。', element('br'),
      inline('random.random()'), ' で選ぶ横と縦の座標はどちらも0以上1未満です。', inline('plt.axis("equal")'),
      ' で縦横の1目盛りの長さをそろえると、軸が0〜1の外まで広がることがあります。この余白には点を打ちません。');
    blockMatching(pi, 'p', node => text(node).startsWith('プログラムを何度か'))?.replaceChildren(
      '同じ回数でも、実行ごとに推定値は変わります。試行回数ごとに何度か実行し、推定値の散らばりや3.14付近への近づき方を比べましょう。');

    blockMatching(step('6a43328e'), 'p')?.replaceChildren(
      element('strong', 'ランダムウォーク'), 'は、各ステップの移動量を確率で決め、現在の位置に加えて次の位置を求めるモデルです。',
      '移動の向きや大きさが毎回変わる例もあります。株価の変動やブラウン運動を単純化して考えるときに使われます。');
    blockMatching(step('dd59fc46'), 'p', node => text(node).startsWith('初期株価を'))?.replaceChildren(
      '初期値を100とした架空の株価を、50日間シミュレーションします。毎日、−3%〜+3%の範囲から変動率 ',
      inline('change_rate'), ' を選び、前日の値に ', inline('1 + change_rate'), ' を掛けます。グラフは開始時点を含む51点です。');
    const stock = step('279d9290');
    blockMatching(stock, 'dl')?.replaceChildren(
      element('dt', 'トレンド'), element('dd', inline('trend'), ' は株価が増減する割合の傾向を表します。'),
      element('dt', 'ボラティリティ'), element('dd', inline('daily_volatility'), ' はその日の乱数の標準偏差です。',
        inline('random.uniform(0.01, 0.05)'), ' で日ごとに決め、大きいほど値の振れ幅が大きくなりやすくなります。'),
      element('dt', 'その日の変化'), element('dd', '平均0、標準偏差 ', inline('daily_volatility'), ' の正規分布から ',
        inline('random.gauss(0, daily_volatility)'), ' で値を取り出します。そこに ', inline('trend'),
        ' を足した変動率を使って、前日の値を更新します。'));
    blockMatching(step('bab208f0'), 'p', node => text(node).startsWith('液体や気体中'))?.replaceChildren(
      '液体や気体の中に浮かぶ微小な粒子が不規則に動く現象をブラウン運動といいます。',
      '見本は、その動きを離散的なステップで近似します。原点から出発し、横と縦の移動量を毎回それぞれ乱数で決めます。',
      element('br'), '入力済みの描画部分では、添字 ', inline('-1'), ' でリストの末尾を読みます。',
      inline('x[-1]'), ' と ', inline('y[-1]'), ' が終了点の横と縦の座標です。');
  }
};

// 見本の行と入力欄の区切りを同じ範囲から作る。下書きや見本そのものは書き換えない。
function inputStarter(lines, sections, introduction) {
  const template = [], ranges = [];
  let previous = 0, line;
  for (let [start, end] of sections) {
    // 両端の空行や説明コメントは入力済みに残す。内側の改行・字下げは見本のまま。
    while (start < end && /^(?:\s*#|\s*$)/.test(lines[start])) start++;
    while (end > start && /^(?:\s*#|\s*$)/.test(lines[end - 1])) end--;
    if (start >= end || start < previous) return;
    const label = sections.length === 1 ? '' : ['① ', '② '][ranges.length];
    template.push(...lines.slice(previous, start), '#### ' + label + '続きのプログラムを書きなさい ####');
    line ??= template.length;
    template.push('', '#### ' + label + 'ここまで ####');
    ranges.push({ from: start + 1, to: end, label: label.trim() });
    previous = end;
  }
  template.push(...lines.slice(previous));
  const where = ranges.map(({ from, to, label }) => {
    const rows = from + (from === to ? '' : '〜' + to) + '行目';
    return label ? label + '（' + rows + '）' : rows;
  }).join('、');
  const prompt = introduction + '見本の' + where + 'を、' + (ranges.length > 1 ? 'それぞれ同じ番号の' : '') +
    '「続きのプログラムを書きなさい」と「ここまで」の間に入力して実行しましょう。';
  const draftPrompt = '見本の' + where + 'が入力範囲です。区切りのない下書きも、そのまま編集して実行できます。';
  return { code: template.join('\n'), line, ranges, prompt, draftPrompt };
}

function applyStarter(item, starter) {
  if (!starter) return;
  item.question.templateCode = starter.code;
  item.question.prompt = starter.prompt;
  item.startLine = starter.line;
  item.inputRanges = starter.ranges;
  item.draftPrompt = starter.draftPrompt;
}

export function graphStarter(id, source) {
  if (!source?.includes('import matplotlib.pyplot as plt')) return;
  const lines = source.split('\n');
  const start = lines.findIndex(line => !/^(?:from |import )/.test(line));
  const plot = lines.findIndex(line => line.startsWith('plt.'));
  if (start < 1 || plot <= start) return;
  if (['demo-py51-step-afc1f2ea', 'demo-py51-step-5ac641db'].includes(id)) {
    return inputStarter(lines, [[start, lines.length]], '先頭の2行は入力済みです。データの準備からグラフの表示までを試します。');
  }
  if (id === 'demo-py53-step-bbcc25b6') {
    const count = lines.indexOf('for i in range(len(weather_labels)):', plot);
    if (count < 0 || lines[count + 1] !== '    weather_counts[i] = weather_list.count(i)') return;
    return inputStarter(lines, [[start, plot], [count, count + 2]],
      '①は天気のシミュレーション、②は天気ごとの日数の集計です。2つのグラフを描く処理は入力済みです。');
  }
  return inputStarter(lines, [[start, plot]], 'import文とグラフを描く処理は入力済みです。');
}

export function reviseCourseLesson(unitId, steps) {
  const entries = [...steps.values()];
  for (const step of entries) {
    const revised = courseExampleSources.get(step.question.questionId);
    if (revised && step.sample) {
      step.legacyModelCode = step.modelCode;
      step.modelCode = revised;
      step.sample.querySelector('code').textContent = revised;
    }
    // 見本を入力する手順は、検証ページのコード欄の直前に表示する。
    step.blocks = step.blocks.filter(node => !isElement(node) || !node.matches('p') ||
      text(node) !== 'Colaboratoryのノートブックに書き写しながら、理解しましょう。');
  }
  const byId = new Map(entries.map(step => [step.question.questionId, step]));
  const prefix = 'demo-' + unitId + '-';
  reviseUnit[unitId]?.(id => byId.get(prefix + id) ?? byId.get(prefix + 'step-' + id), entries);
  if (['py51', 'py52', 'py53'].includes(unitId)) {
    for (const item of entries) {
      applyStarter(item, graphStarter(item.question.questionId, item.modelCode));
    }
  }
}
