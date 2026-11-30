/* 採点理由を開いたときだけ、その実習ファイルに閲覧記録を残す。 */
var HtmlEditorGradingReview = (function () {
  'use strict';
  const PREFIX = 'joho.htmleditor.grading-review.v1:';
  const MAX_EVENTS = 40, MAX_FILES = 25;
  const SHA256 = /^[a-f0-9]{64}$/;
  const RULE_REASONS = Object.freeze({
    'document-doctype':'文書の先頭でHTMLの文書型宣言を確認できませんでした。',
    'document-structure':'html・head・bodyの並びや、開始タグと終了タグの対応を見直してください。',
    'document-language':'html要素に日本語の言語指定があるか確認してください。',
    'document-charset':'head内の文字コードを指定するmeta要素を見直してください。',
    'document-viewport':'head内の画面幅を指定するmeta要素と、その属性を見直してください。',
    'document-title':'head内で、課題の条件を満たすページの題名を確認できませんでした。',
    'document-heading':'body内の見出しのタグや内容を、課題文と照らし合わせてください。',
    'document-paragraphs':'課題で指定した段落がそれぞれ独立したp要素になっているか確認してください。',
    'heading-levels':'指定の見出しが、それぞれ課題文の階層に合うタグで囲まれているか確認してください。',
    'separate-paragraphs':'別の段落にする箇所が、それぞれp要素で囲まれているか確認してください。',
    'within-paragraph-break':'指定の改行が、段落内のbr要素になっているか確認してください。',
    'semantic-strong':'重要な語句の範囲と、その語句を囲むタグを見直してください。',
    'semantic-emphasis':'強調する語句の範囲と、その語句を囲むタグを見直してください。',
    'outline-title':'ページ全体の見出しのタグと内容を確認してください。',
    'outline-sections':'大見出しの数と順序、それぞれのタグの階層を見直してください。',
    'outline-subsections':'小見出しのタグの階層と、大見出しとの並びを見直してください。',
    'outline-paragraphs':'該当する見出しの下に、指定された段落がp要素として置かれているか確認してください。',
    'outline-breaks':'課題で指定した箇所に、段落内の改行を入れたか確認してください。',
    'outline-emphasis':'強調する箇所が課題文と合っているか、語句の範囲とタグを見直してください。'
  });
  const CHECK_REASONS = Object.freeze({
    '画像':'指定された画像を確認できませんでした。img要素のsrcに指定したフォルダ名とファイル名を見直してください。',
    'サイズ（width・height）':'この写真のサイズの指定を確認できませんでした。width・heightの値と、指定を省く属性があるかを課題文で確認してください。',
    '代替テキスト（alt）':'この写真のimg要素のaltに、指定の代替テキストが入っているか確認してください。',
    'リンク先の指定':'この項目に対応するリンク先を確認できませんでした。a要素のhrefを見直してください。',
    '新しいタブで開く':'この項目のリンクを新しいタブで開く指定を確認できませんでした。リンク先とtarget属性を見直してください。',
    '対応するページ内リンク':'リンクのhrefと、行き先の要素のidが対応しているか確認してください。',
    '見出し':'この見出しのタグと内容を課題文と照らし合わせてください。',
    '画像（src・width・alt）':'このテーマの画像を確認できませんでした。img要素の置き場所とsrc・width・altを見直してください。',
    '箇条書きの項目':'材料の一覧でこの項目を確認できませんでした。同じulの中のliに指定された内容があるか確認してください。',
    '第1階層':'この大項目を、他の大項目と同じ最上位リストの項目として確認できませんでした。各項目を囲むulとliを見直してください。',
    '第2階層の位置':'この項目を、対応する大項目の中にあるリストで確認できませんでした。親のliと内側のulの位置を見直してください。',
    '第3階層の位置':'この項目を、対応する第2階層の項目の中にあるリストで確認できませんでした。親のliと内側のulの位置を見直してください。',
    '番号付きリストの項目・順序':'この内容を指定の順番で確認できませんでした。ol内のliの内容と順序を見直してください。',
    '行列の構成':'表の行を表すtrと、各行に含まれるセルの数を確認してください。',
    '見出しセル':'見出しの行でth要素の配置と内容を確認してください。',
    '2行目のセル':'2行目のセルについて、数・順序・内容を課題文と照らし合わせてください。',
    '3行目のセル':'3行目のセルについて、数・順序・内容を課題文と照らし合わせてください。',
    '見出しのcolspan':'見出しセルのcolspanを課題文と照らし合わせてください。',
    '3行目のcolspan':'3行目のどのセルにcolspanを付けたかと、その値を見直してください。',
    '表の列構成':'横の結合を含めて、表の列数と各行のセルの位置を見直してください。',
    'rowspan':'縦に結合するセルの位置とrowspanの値を見直してください。',
    '表の行列構成':'縦の結合を含めて、行と列にセルがどのように並ぶか確認してください。',
    '表の構成・行数':'作成した表でtrの数と、行・セルの囲み方を見直してください。',
    '列数':'作成した表の各行を見比べ、課題で指定した列数になっているか確認してください。',
    '内容のあるセル':'作成した表のセルに表示される内容を確認してください。',
    '文字サイズ':'対象の要素に文字サイズの指定が適用されているか、セレクタとfont-sizeを見直してください。',
    'フォント':'対象の要素にフォントの指定が適用されているか、セレクタとfont-familyを見直してください。',
    '色':'対象の要素に文字色の指定が適用されているか、セレクタとcolorを見直してください。',
    '太さ':'対象の要素に文字の太さの指定が適用されているか、セレクタとfont-weightを見直してください。',
    '自由な文字書式の指定':'このタグで囲んだ部分に、課題で指定した種類の文字書式が適用されているか確認してください。',
    'クラスに対応したCSS':'HTMLのclassとCSSのクラスセレクタの名前が対応しているか確認してください。',
    '指定色の適用':'このクラスの要素に指定された色が適用されているか、セレクタと色の指定を見直してください。',
    '幅':'対象の要素に適用されるwidthの値と単位を見直してください。',
    '高さ':'対象の要素に適用されるheightの値と単位を見直してください。',
    '内側余白':'対象の要素に適用されるpaddingの値と単位を見直してください。',
    '外側余白':'対象の要素に適用されるmarginの値と単位を見直してください。',
    '枠線':'対象の要素に適用されるborderの太さ・種類・色を見直してください。'
  });

  function checkpoint({group, row, check, groupIndex, rowIndex, checkIndex}, receipt) {
    const result = receipt?.result;
    // HTML14では、凍結採点が確認待ちでも独立確認で確定した星がある。画面で確定した星を使う。
    if (check.passed !== false || !result || !SHA256.test(receipt.sourceSha256 || '')) return null;
    const summary = check.label === '確認結果';
    const ruleId = summary ? result.rules?.[rowIndex]?.ruleId : '';
    if (summary && !ruleId) return null;
    const label = [group.title, row.label, summary ? '' : check.label].filter(Boolean).join('／').slice(0,160);
    const reason = (summary ? RULE_REASONS[ruleId] : CHECK_REASONS[check.label]) ||
      'この項目の条件を確認できませんでした。「' + (summary ? row.label : check.label) + '」を課題文と照らし合わせてください。';
    const position = summary ? 'rule.' + ruleId : 'table.' + [groupIndex + 1, rowIndex + 1, checkIndex + 1].join('.');
    return {checkId:[receipt.targetId,result.rubricVersion,position].join('.'), label, reason, sourceSha256:receipt.sourceSha256};
  }

  function create(storage, {fileKey,targetId,now = Date.now}) {
    if (!/^html\d{2}-\d{2}$/.test(targetId) || !/^[a-f0-9]{32}$/.test(fileKey || '')) return null;
    const key = PREFIX + targetId + ':' + fileKey;
    function valid(event) {
      return event && typeof event.checkId === 'string' && event.checkId.startsWith(targetId + '.') &&
        /^[a-z0-9][a-z0-9.:_-]{0,95}$/.test(event.checkId) &&
        typeof event.label === 'string' && event.label.trim() && event.label.length <= 160 &&
        typeof event.reason === 'string' && event.reason.trim() && event.reason.length <= 240 &&
        typeof event.sourceSha256 === 'string' && SHA256.test(event.sourceSha256) &&
        Number.isSafeInteger(event.viewedAt) && event.viewedAt > 0 && event.viewedAt <= 8640000000000000;
    }
    function read(storageKey) {
      try {
        const raw = storage?.getItem(storageKey);
        const saved = raw && raw.length <= 25000 ? JSON.parse(raw) : null;
        return saved?.v === 1 && Array.isArray(saved.events) ? saved.events.slice(-MAX_EVENTS) : [];
      } catch { return []; }
    }
    function signature({viewedAt,checkId,sourceSha256}) { return [viewedAt,checkId,sourceSha256].join(':'); }
    let events = [];
    function update(added = []) {
      const unique = new Map();
      for (const event of [...read(key), ...events, ...added]) {
        if (!valid(event)) continue;
        const {checkId,label,reason,viewedAt,sourceSha256} = event;
        unique.set(signature(event),{checkId,label,reason,viewedAt,sourceSha256});
      }
      events = [...unique.values()].sort((a,b) => a.viewedAt - b.viewedAt).slice(-MAX_EVENTS);
    }
    function persist() {
      try {
        if (!storage) return;
        storage.setItem(key,JSON.stringify({v:1,events}));
        const others = [];
        for (let index = 0; index < storage.length; index++) {
          const candidate = storage.key(index);
          if (candidate?.startsWith(PREFIX) && candidate !== key) others.push(candidate);
        }
        if (others.length >= MAX_FILES) {
          const oldest = others.map(name => ({name, at:read(name).at(-1)?.viewedAt || 0})).sort((a,b) => a.at - b.at);
          for (const {name} of oldest.slice(0,others.length - MAX_FILES + 1)) storage.removeItem(name);
        }
      } catch { /* 現在の画面では送信できるよう、メモリーに保持する。 */ }
    }
    return Object.freeze({
      record(item) {
        const event = {...item, viewedAt:now()};
        if (!valid(event)) return null;
        update([event]); persist();
        return event;
      },
      snapshot(selected) {
        update();
        if (!events.length) return null;
        const history = events.slice();
        if (valid(selected) && !history.some(event => signature(event) === signature(selected))) {
          if (history.length === MAX_EVENTS) history.shift();
          history.unshift(selected);
        }
        return {v:1,events:history,...(valid(selected) ? {selectedCheckId:selected.checkId} : {})};
      }
    });
  }
  return Object.freeze({create,checkpoint});
})();
if (typeof module === 'object' && module.exports) module.exports = HtmlEditorGradingReview;
