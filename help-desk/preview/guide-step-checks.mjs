// 操作の説明はガイドを参照し、照合した確認質問と対処をガイドの版に結び付ける。
export const option = (action, label, to) => to === undefined ? { action, label } : { action, label, to };
export const consult = option('consult', '相談の案内を見る');
export const retry = option('retry', '手順を見直す');

function check(question, success, failure, instruction, recovery = {}) {
  return { question, success, failure, recovery: { blocked: { instruction }, ...recovery } };
}

// 実習ファイルと画像で説明が異なる箇所だけを分け、保存結果の確認は共用する。
const downloadTurn = { file: 1, image: 3, result: 5, resume: 6 };

function downloadSteps(guide, operation) {
  const practice = guide.guide_revision === 3;
  return [
    {
      question: '何をしたいですか？',
      options: [
        option('file', '実習ファイルを取得する', downloadTurn.file),
        option('image', '教材画像を取得する', downloadTurn.image),
        option('resume', '保存済みの作業を再開する', downloadTurn.resume),
        option('unknown', 'わからない'),
      ],
      recovery: { unknown: {
        instruction: '授業で配られたHTMLなどは「実習ファイル」、ページに入れる画像は「教材画像」です。前の続きから作業する場合は、保存済みのファイルを開きます。',
        options: [option('retry', '目的を選ぶ'), consult],
      } },
    },
    {
      ...check('配付画面は開きましたか？', '開いた', '開かない',
        '学校アカウントの確認が済んでいるか、いま開いている画面の案内を確認します。', {
          login: {
            label: 'ログインを求められた',
            note: practice ? { label: '補足', text: '手順は［表示・ログインで困ったとき］で確認できます。' } : null,
            instruction: practice
              ? '同じ学校用Chromeプロファイルで学校アカウントを確認し、配付画面を開き直します。'
              : '学校アカウントで開いているか、配付画面に出ている案内を確かめます。',
            options: [option('next', '配付画面が開いた'), retry, consult],
          },
        }),
      note: { label: '始める前の確認', text: '学校アカウントで対象の課題を取得できる状態か確かめます。Chromeで直接保存する場合は、先に［HTML実習］フォルダを接続します。' },
      instruction: '上部の［ダウンロード］を押します。',
    },
    {
      ...check('実習ファイルの取得が始まりましたか？', '取得が始まった', 'ボタンが見つからない',
        '配付画面で、授業で指定された課題と取得できる期間を確かめます。', {
          unavailable: {
            label: '「期間外」などと表示された',
            instruction: '「準備中」「期間外」「利用対象外」と出た場合は、表示を残して課題の設定を確認する相談へ進めます。',
            options: [consult],
          },
        }),
      routes: [option('resume', '同じ名前のファイルがある', downloadTurn.resume)],
      note: { label: '始める前の確認', text: 'すでに同じ名前のファイルがあれば、［開く］で先に内容を確かめます。取り直す前に、編集中の内容を保存しておきます。' },
      instruction: operation.steps[1],
      after: downloadTurn.result,
    },
    {
      ...check('教材画像の保存画面は開きましたか？', '開いた', '画像の案内が見つからない',
        '解説や配付画面を見て、いまの教材に画像の案内があるかを確かめます。', {
          unknown: { instruction: '授業で画像が指定されている場合は、解説や配付画面で、画像名の案内を探します。' },
        }),
      note: { label: '始める前の確認', text: '教材に画像の案内があるときに使えます。' },
      instruction: practice
        ? '解説の画像リンク、または上部の［ダウンロード］から画像の保存画面を開きます。'
        : '上部の［ダウンロード］から、教材画像の案内を開きます。',
    },
    {
      ...check('教材画像の保存を始められましたか？', '保存が始まった', '保存できない',
        '画像の保存画面で、使える保存方法と表示されている案内を確認します。'),
      note: { label: '始める前の確認', text: 'Chromeで直接保存する場合は、先に［HTML実習］フォルダを接続します。' },
      instruction: 'Finderで［HTML実習］の中に［images］を作ります。対象画像の［imagesへ保存］を押します。直接保存に対応していない場合は［画像をダウンロード］を使います。',
    },
    {
      ...check('保存したものを確認できましたか？', '名前と保存先を確認した', '保存した場所がわからない',
        '配付画面に保存先とファイル名が出ていれば、その場所を確認します。通常のダウンロードはFinderで探します。', {
          retrySave: {
            label: '［保存を再試行］が出ている',
            note: { label: '補足', text: '取得や保存の結果が分からないときは、いま開いている配付画面の表示で確認できます。' },
            instruction: '配付画面の［保存を再試行］を使います。終わったら、画面に出た保存先とファイル名を確認します。',
            options: [option('next', '保存できた'), consult],
          },
        }),
      routes: [option('image', '保存できたので教材画像も取得する', downloadTurn.image)],
      instruction: '配付画面で保存先とファイル名を確認します。通常のダウンロードなら、Finderで実習ファイルを［HTML実習］へ、画像をその中の［images］へ移します。',
      complete: true,
    },
    {
      ...check('開いたファイルの内容が編集欄に表示されましたか？', '表示された', 'ファイルが見つからない',
        'Finderで保存した場所とファイル名を確かめます。編集中の内容が残っている場合は、切り替える前に保存しておきます。'),
      note: { label: '補足', text: '前の続きから作業するときは、保存済みのファイルを開いて内容を確認できます。いまの編集内容も残したい場合は、切り替える前に保存します。' },
      instruction: 'エディタで［開く］を押し、保存済みの実習ファイルを選びます。',
      complete: true,
    },
  ];
}

const picker = check('フォルダを選ぶ画面が開きましたか？', '開いた', '開かない',
  '［フォルダを接続…］が見当たらないときは、［設定］の［フォルダを接続・変更…］を探します。');
const folderPermission = {
  label: '利用許可で止まった',
  instruction: '画面に表示されたフォルダ名を確かめます。授業で使う自分のフォルダなら、Chromeの利用許可を確認します。',
  options: [option('next', '許可して進めた'), retry, consult],
};
const accountOpen = check('学校アカウントの確認画面は開きましたか？', '開いた', '開かない',
  '［表示・ログインで困ったとき］を開きます。同じ学校用Chromeプロファイルの別タブでログインし、［本人確認画面だけを開き直す］を使います。');
const accountMatch = check('自分の学校アカウントが表示されていますか？', '自分のアカウントが出た', '別のアカウントが出た',
  'いまの作業を保存してから、学校用Chromeプロファイルで自分の学校アカウントを確認します。');
const identity = check('右上に自分の氏名かユーザーIDが表示されていますか？', '自分の情報が出た', '情報が表示されない',
  '本人確認の赤い案内が残っていたら、学校アカウントの確認画面を見直します。', {
    mismatch: { label: '別の人の情報が出た', instruction: '編集中の内容をMacへ保存してから、右上のメニューの［利用するアカウントを変更］を使います。' },
  });

const saveControl = check('［保存］を押すと、保存先の確認か保存結果は出ましたか？', '案内が出た', '反応しない',
  'ファイルを開いているか確かめます。上部の［保存］か、編集欄に戻って⌘Sを使います。すでに保存の案内が出ている場合は、その表示を先に確かめます。');
const saveDestination = {
  ...check('意図した場所とファイル名を確認できましたか？', '確認できた', '場所や名前が違う',
    '違う場所への保存や上書きは取り消し、Finderで目的のフォルダとファイル名を確認します。'),
  skip: '確認画面は出なかった',
};
const directSave = check('Macへ保存した案内が表示されましたか？', '保存の案内が出た', '案内が出ない',
  '編集欄のファイル名と保存先を確かめます。フォルダが未接続なら、対応するChromeで保存先を接続できます。', {
    copy: {
      label: 'コピーの案内が出た',
      instruction: '画面の案内からコピーをダウンロードし、Finderで保存先・名前・内容を確認します。元のファイルの上書きは、対応する環境で［保存］して確かめます。',
      options: [option('next', 'Finderでコピーを確認した'), retry, consult],
    },
    copyStarted: {
      instruction: 'Finderでダウンロード先を開き、今回のコピーのファイル名と内容を確認します。',
      options: [option('next', 'Finderでコピーを確認した'), option('copyMissing', 'コピーが見つからない'), consult],
    },
    copyMissing: {
      instruction: 'ブラウザのダウンロード一覧で完了したかを確認します。完了していれば、Finderでそのファイルが入った場所を開きます。',
      options: [option('next', 'Finderでコピーを確認した'), consult],
    },
    saved: {
      instruction: '保存の案内に出ている名前が今回のファイルと合っているか、編集欄の未保存の印が消えたかを確認します。',
      options: [option('next', '名前と保存を確認した'), option('blocked', '名前や表示が違う'), consult],
    },
    unknown: {
      instruction: '直接保存したときは「Macのファイルに保存しました」と対象のファイル名が表示されます。コピーをダウンロードしたときはFinderで確かめます。',
    },
  });

const restoreList = check('復旧候補の一覧が開きましたか？', '開いた', '開かない',
  '編集中の内容を残したまま［設定］の［復旧候補を開く…］を確認します。');
const restorePick = check('取り出したい控えを選べましたか？', '選べた', '控えが見つからない',
  '控えは保存した端末の同じブラウザ・プロファイルにあります。候補のファイル名と日時を見比べます。');
const resultOfRestore = check('取り出したコードを確認し、Macに保存しましたか？', '確認して保存した', '違う内容が表示された',
  'そのままMacへ上書きせず、復旧候補のファイル名・日時と、画面に出た内容を見比べます。', {
    unsaved: { label: 'まだMacに保存していない', instruction: '復旧したい内容が編集欄に出ていたら、保存先とファイル名を確認して［保存］を押します。' },
  });

const sameReceipt = '提出した画面で受付を確かめます。［受領状況を再確認］が出た場合は同じ提出の結果を確認できます。';
const receipt = check('［提出を受け付けました］が表示されましたか？', '受付が表示された', '受付が表示されない', sameReceipt, {
  pending: {
    label: 'まだ処理中',
    instruction: 'もう一度送信せず、提出した画面のままで受付の表示を待ちます。［受領状況を再確認］が出た場合は、同じ提出の結果を確認します。',
    options: [option('next', '受付が表示された'), consult],
  },
  unknown: {
    instruction: '受付は、送信後の［提出を受け付けました］で確かめます。ファイル名と提出日時が今回の提出に合っているか確認します。',
    options: [option('next', '受付が表示された'), consult],
  },
  blocked: { instruction: sameReceipt, options: [option('next', '受付が表示された'), consult] },
});
const submitForm = check('提出の案内やフォームが開きましたか？', '開いた', '開かない',
  'ファイル名とMacへの保存が済んでいるか確認します。以前に送信した結果が分からない場合は、同じ提出の画面で受付を確認します。');
const submitFile = check('フォームに今回のファイル名が表示されていますか？', '名前が合っている', '違う名前が出ている',
  '提出する前に、Finderの保存先とファイル名を見直し、フォームのファイルと照らし合わせます。');

const practice = {
  'op-start': {
    steps: [
      check('授業で指定された教材ページが開きましたか？', '開いた', '開けない',
        '起動画面に解説や教材の目次へのリンクがあれば、そこから指定された教材名を探します。編集中の別タブは残します。'),
      {
        ...check('色のついた案内が出ている場合、案内に沿って進めましたか？', '進めた', '進めない',
          '画面上部を見て、赤い学校アカウントの案内と黄色いフォルダの案内のどちらが出ているか確認します。', {
            account: { label: '赤い案内が出ている', instruction: '［学校アカウントを確認する］を開き、自分の学校アカウントか確かめます。', options: [option('next', '本人確認できた'), consult] },
            folder: { label: '黄色い案内が出ている', instruction: '［フォルダを接続…］から、自分の［HTML実習］フォルダを選びます。', options: [option('next', 'フォルダを選べた'), consult] },
          }),
        skip: '案内は出ていない',
      },
      check('取得・編集・保存・提出の流れを確認できましたか？', '手順を確認した', '手順が見つからない',
        '解説だけを開いている場合は、［実習ファイルと提出］の［エディタで開いて取得］から進みます。'),
    ],
  },
  'op-account': {
    steps: [
      check('右上のメニューが開きましたか？', '開いた', '開かない',
        '赤い案内が出ている場合は、そこにある［学校アカウントを確認する］からも進めます。',
        { warning: { label: '赤い案内が出ている', instruction: '赤い案内の［学校アカウントを確認する］を使います。', options: [option('next', 'ボタンを確認した'), consult] } }),
      accountOpen, accountMatch, identity,
    ],
    result: false,
  },
  'op-renew': { steps: [
    check('確認情報を更新する画面が開きましたか？', '開いた', '更新の項目が見つからない',
      '対象の実習ファイルを開いたまま、右上の氏名・ユーザーIDのメニューを確認します。ファイル先頭の配付情報は編集せずに残します。'),
    accountMatch,
    check('更新の案内を確認し、Macへ保存できましたか？', '更新して保存した', '更新の案内が出ない',
      '右上のメニューから［開いている実習ファイルの確認情報を更新］を使います。「本文を保持して確認情報を更新しました」が出るか確かめます。'),
  ], result: false },
  'op-folder': {
    steps: [
      check('［書類］に［HTML実習］フォルダを用意できましたか？', '用意できた', '［書類］が見つからない',
        'Finderで［書類］を開きます。［HTML実習］がすでにあればそのフォルダを使います。'),
      picker,
      check('［HTML実習］フォルダを選べましたか？', '選べた', 'フォルダが見つからない',
        'Finderの［書類］で［HTML実習］の場所を確認します。選択画面ではHTMLファイルが灰色でも、フォルダを選べます。', { permission: folderPermission }),
    ],
    result: check('設定に接続先の名前や読み込み結果が出ていますか？', '接続先を確認した', '接続先が表示されない',
      'Chromeで許可が切れた場合は、［設定］で［前回のフォルダへ再接続］を確認します。読み取り専用の環境では、必要なフォルダを読み込みます。'),
  },
  'op-save': { steps: [saveControl, saveDestination, directSave], result: false },
  'op-restore': {
    steps: [
      { ...check('残したい編集内容のコピーを確保できましたか？', 'コピーを確保した', 'コピーが取れない',
        'いまの編集内容を残したまま、Macの別のファイルに保存する方法を確認します。保存できるまでは復旧候補へ切り替えずに待ちます。'),
      skip: '残したい編集内容はない' },
      restoreList, restorePick,
    ],
    result: resultOfRestore,
  },
  'op-preview': {
    steps: [
      check('画像やCSSのあるフォルダを選べましたか？', '選べた', 'フォルダが見つからない',
        'FinderでHTML・画像・CSSを保存した場所を確かめ、同じ実習フォルダを選びます。'),
      check('プレビューが更新されましたか？', '更新された', '更新されない',
        'プレビュー欄を開き、更新ボタンを押すか、編集欄に戻って⌘Enterを使います。'),
      check('画像やリンクを確認できましたか？', '確認できた', '画像が表示されない',
        '画像が接続先にあるか、手順で使うファイル名と一致するかを確認します。読み取り専用で素材を変えた場合はフォルダを選び直します。', {
          link: { label: 'リンク先が表示されない', instruction: 'リンク先のHTMLが同じ実習フォルダ内にあるかFinderで確かめます。外部サイトへのリンクは別タブを確認します。' },
        }),
    ],
    result: false,
  },
  'op-hints': { steps: [
    check('コードを見直せましたか？', '見直した', '見直す場所がわからない',
      'プレビューに出ている案内を見て、まず自分でコードを確認します。'),
    {
      ...check('確認画面を読んで、ヒントを使いましたか？', 'ヒントを使った', '確認画面が開かない',
        'プレビューでコードの修正を求める案内が出ているか確認します。必要な場合だけ［エラーを探す］から進みます。'),
      stop: '今回はヒントを使わない',
    },
    check('黄色い枠の行番号からヒントを開けましたか？', 'ヒントが出た', '黄色い枠が見つからない',
      'ヒントを使ったときだけ、該当行の行番号がボタンになります。編集した後は通常の行番号に戻ります。'),
  ], result: false },
  'op-first-practice': { steps: [
    check('［HTML実習］フォルダを接続し、その中にhtml11-01.htmlを保存しましたか？', '保存した', 'ファイルが見つからない',
      'Chromeで［HTML実習］フォルダを接続します。Finderで、取得したhtml11-01.htmlがそのフォルダの直下にあるかを確認します。'),
    check('エディタでhtml11-01.htmlを開けましたか？', '開いた', 'ファイルを選べない',
      '［開く］を押し、接続中の［HTML実習］フォルダの中でhtml11-01.htmlを探します。'),
    saveControl,
  ], result: check('準備確認の3項目が「確認済み」になりましたか？', '3項目とも確認済み', '未確認の項目がある',
    '未確認の表示を見て、フォルダの接続、フォルダ内のファイルを開く操作、Macへの保存のどこまで済んだか確認します。') },
  'op-submit': {
    steps: [
      submitForm,
      {
        ...check('案内に沿ってファイルを保存し、フォームを開けましたか？', 'フォームが開いた', '保存先がわからない',
          '［実習ファイルを保存する］を使ったファイルはFinderで保存先と名前を確認します。確認してからフォームを開きます。'),
        skip: 'コピーは求められなかった',
      },
      submitFile, receipt,
    ],
    result: false,
  },
  'op-receipt': {
    steps: [
      receipt,
      { ...check('必要な受領番号や控えを確認できましたか？', '確認できた', '控えが見つからない',
        '受領画面の［詳細］や［控えを保存］に表示される案内を見ます。'), stop: '控えは不要' },
      { ...receipt, skip: '受付はすでに確認した' },
    ],
    result: false,
  },
};

const final = {
  'op-final-assignment': { steps: [
    check('最終課題の要項は開きましたか？', '開いた', '開けない',
      '小窓で表示できないときは［別タブで開く］を使い、ログイン画面では学校アカウントを確認します。',
      { login: { label: 'ログインを求められた', instruction: '学校用Chromeプロファイルで学校アカウントを使います。' } }),
    check('要項で条件・締切・提出方法を確認できましたか？', '確認できた', '確認する場所がわからない',
      '開いたGoogleドキュメントが「最終課題の要項」かを確認します。', {
        signed: { label: '要項が表示されない', instruction: '［別タブで開く］を使い、求められた場合は学校アカウントでログインします。' },
      }),
    { ...check('要項を別タブで読めましたか？', '読めた', '別タブでも開けない',
      'Googleドキュメントを開いているアカウントが自分の学校アカウントか確かめます。'), skip: '小窓で確認できた' },
  ], result: false },
  'op-final-folder': {
    steps: [
      check('［書類］に［HTML最終課題］フォルダを用意できましたか？', '用意できた', '［書類］が見つからない',
        'Finderで［書類］を開きます。作品用の［HTML最終課題］がすでにあれば、そのフォルダを確認します。'),
      check('作品フォルダを選べましたか？', '選べた', 'フォルダが見つからない',
        'Finderの［書類］で、学校の案内どおりに用意したフォルダの名前を確認します。'),
      { ...check('Chromeの利用許可を確認しましたか？', '許可した', '許可できない', folderPermission.instruction), skip: '許可の案内は出なかった' },
    ],
    result: check('ファイル一覧の先頭に作品フォルダの名前が表示されましたか？', '名前が表示された', '名前が表示されない',
      'ファイル一覧の先頭で接続先を確認します。名前が違う場合は［フォルダを接続・変更…］で選び直します。'),
  },
  'op-final-template': { steps: [
    check('接続した作品フォルダの名前が出ましたか？', '名前が出た', '名前が出ない',
      '中央の［作品フォルダを接続…］から、Finderで用意した作品フォルダを選びます。'),
    {
      ...check('テンプレート取得の結果を確認できましたか？', '結果が出た', '保存できない',
        '直接保存できない場合は、ダウンロードしたファイルをFinderで作品フォルダに移します。既存の index.html があれば先に内容を確かめます。', {
          downloaded: { instruction: 'Finderでダウンロードした index.html を確認し、作品フォルダへ移します。同じ名前のファイルがあれば、置き換える前に内容を確かめます。',
            options: [option('next', '作品フォルダに移した'), option('blocked', '移せない'), consult] },
        }),
      skip: 'index.html はすでにある',
    },
    check('一覧の index.html を開けましたか？', '開けた', '一覧に見つからない',
      'Finderで作品フォルダを開き、index.html が入っているか確かめます。素材やファイルを移した後は［一覧を読み直す］を使います。'),
  ], result: false },
  'op-final-save': {
    steps: [saveControl, directSave,
      { ...check('作品フォルダからファイルを開き直せましたか？', '開けた', 'ファイルが見つからない',
        'Finderで保存した作品フォルダとファイル名を確認します。'), skip: '今回は保存だけ' }],
    result: check('Finderで保存先とファイルを確認できましたか？', '確認できた', 'ファイルが見つからない',
      '直接保存を使えなかった場合は、ダウンロードしたコピーの保存先をFinderで確認します。'),
  },
  'op-final-preview': { steps: [
    check('写真やCSS、リンク先を作品フォルダに置けましたか？', '置けた', 'ファイルが見つからない',
      'Finderで作品フォルダを開きます。写真を置く images フォルダと、CSSやリンク先のHTMLの場所を確認します。'),
    check('画像やCSSの参照先を書けましたか？', '書けた', 'どこを基準にするか分からない',
      'HTMLから写真を使うときは、そのHTMLの場所を基準にします。別ファイルのCSSから写真を使うときは、そのCSSの場所を基準にします。'),
    check('プレビューで画像やリンクを確認できましたか？', '確認できた', '表示されない',
      '保存先をFinderで確認します。読み取り専用で開いている場合は、素材を変更した後にフォルダを読み込み直し、プレビューを更新します。'),
  ], result: false },
  'op-final-restore': { steps: [restoreList, restorePick, directSave], result: false },
  'op-final-submit': { steps: [
    check('Finderで作品を開き、表示を確認できましたか？', '確認できた', '作品が見つからない',
      'エディタで作品を保存した場所を確かめ、Finderで作品フォルダの index.html を開きます。'),
    check('提出先と締切を要項で確認できましたか？', '確認できた', '要項が開かない',
      '［課題を確認］の［別タブで開く］も使えます。学校アカウントの確認が必要な場合は、学校用Chromeプロファイルを確認します。'),
    check('授業で案内された提出先を開けましたか？', '提出先を確認した', '提出先がわからない',
      '要項の提出方法と、授業担当者からの最新の案内を見比べます。実際の受付は指定された提出先で確認します。'),
  ], result: false },
};

const standalone = {
  ...practice,
  'op-start': { steps: practice['op-start'].steps.slice(0, 2) },
  'op-submit': { steps: [submitForm, submitFile, receipt], result: false },
};

const classroomReceipt = check('課題に「提出済み」と表示されていますか？', '提出済みになった', '提出済みにならない',
  '同じ課題の「あなたの課題」を開き、添付したファイル名と現在の状態を確認します。状態を確かめるために提出を取り消す必要はありません。', {
    pending: { label: 'まだ処理中', instruction: '同じ課題を開いたまま、確定した状態が表示されるまで待ちます。', options: [option('next', '提出済みになった'), consult] },
  });

const inlineFinal = {
  ...final,
  'op-final-submit': { steps: [
    final['op-final-submit'].steps[0],
    check('エディタ内に提出フォームが表示されましたか？', '表示された', '表示されない',
      'フォームが表示されないときは［別タブで提出］を押し、学校アカウントを確認します。'),
    check('ZIPとフォームの入力内容を確認できましたか？', '確認できた', '確認できない',
      '生成AIを利用した場合は、名称・モデル・使い方も入力します。ZIPが添付できない場合は［ZIPを保存］と［フォームで手動添付］を使えます。'),
    check('今回の作品を送信できましたか？', '送信した', '送信できない',
      '提出フォームに表示された案内を確認します。'),
  ], result: check('今回の受付を確認できましたか？', '受付を確認した', '受付が見つからない',
    '受付を確認できない場合は、再提出の前に提出状況を確認してください。') },
};

const publishedProfiles = {
  htmleditor: { 2: standalone, 3: practice, 4: final, 5: final, 6: final, 7: final, 8: final, 9: final, 10: {
    ...final,
    'op-final-submit': { steps: [
      final['op-final-submit'].steps[0],
      check('エディタに作品のファイル一覧が出ましたか？', '表示された', '表示されない',
        'エディタで作品フォルダの index.html を開き、すべて保存してから［提出］を押します。'),
      check('提出フォームにZIPが仮添付されましたか？', '仮添付された', '仮添付できない',
        '直接添付できない場合は［ZIPを保存］と［フォームで手動添付］を使えます。'),
      check('提出フォームで今回のZIPを送信できましたか？', '送信した', '送信できない',
        '学校アカウントで開いた提出フォームに表示された案内を確認します。'),
    ], result: check('今回の受付を確認できましたか？', '受付を確認した', '受付が見つからない',
      'エディタまたは提出フォームで今回の受付を確認します。確認できないときは再送する前に相談できます。') },
  }, 11: inlineFinal, 12: inlineFinal },
  pythoneditor: { 2: {
    'op-run': { steps: [
      check('実行ボタンを押すと、実行が始まりましたか？', '始まった', '反応しない',
        '出力欄の左にある▶を使います。準備コードが表示される問題では、そのコードも実行対象です。すでに■になっていれば実行中です。'),
      check('実行後、出力欄に何が表示されていますか？', '出力やグラフが出た', '何も表示されない',
        'ボタンが■なら実行中です。▶に戻っていれば、何も出力しないコードが正常に終わった場合もあります。', {
          input: { label: '入力欄が出た', instruction: 'コードが入力を待っています。問題の指示に合う値を入力します。', options: [option('next', '入力して進めた'), retry, consult] },
          error: { label: 'エラーが出た', instruction: '出力欄のエラー表示を確認します。まず画面に出ているエラーの種類と行を確かめます。' },
        }),
    ], result: false },
  } },
  'google-drive': { 1: {
    'op-drive-open': { steps: [
      check('授業で案内されたファイルを開けましたか？', '開いた', 'リンクが見つからない',
        '授業で案内された配付先を確認し、ファイル名やリンクを探します。', {
          access: { label: 'アクセス権が必要と出た', instruction: 'Driveの右上で学校アカウントを使っているか確かめます。そのアカウントでも開けなければ、表示された案内を確認して相談します。',
            options: [option('next', '学校アカウントで開けた'), consult] },
        }),
      check('ファイル名と内容を確認できましたか？', '確認できた', '違うファイルが開いた',
        '配付先の名前とファイル名を照らし合わせます。編集できない表示が出たときは、閲覧のみのファイルかを確かめます。'),
      { ...check('表示されたエラーや権限の案内を確認できましたか？', '表示を確認した', '表示がわからない',
        '短い表示文を確認してから相談できます。'), stop: '問題なく開けた' },
    ] },
  } },
  classroom: { 1: {
    'op-class-submit': { steps: [
      check('指定された課題と提出するファイルを確認できましたか？', '確認できた', '課題が見つからない',
        'Classroomで授業のクラスと、授業で指定された課題名が合っているか確認します。'),
      { ...check('「あなたの課題」に自分のファイルが表示されていますか？', '目的のファイルが出た', '違うファイルが出た',
        '提出を確定する前に、ファイル名と添付内容を確かめます。添付先は「あなたの課題」の「追加または作成」です。'), skip: 'ファイル添付が不要な課題' },
      check('課題で提出を確定できましたか？', '確定した', '確定できない',
        '課題の指示と自分の添付を確認します。「完了としてマーク」は、その表示があり、指定された作業が済んでいる場合に使います。'),
      classroomReceipt,
    ], result: false },
  } },
  'worksheet-submission': { 2: {
    'op-wait-for-record': { steps: [
      {
        ...check('写真を送った画面で「処理・受付状況」を確認できましたか？', '確認できた', '受付状況が見つからない',
          '写真の送信画面に［自分の受付を確認］があれば、受付を確認できます。処理中なら送信した画面を開いたまま待ちます。'),
        skip: '紙で提出した',
      },
      { ...check('同じ提出の受付結果を確認できましたか？', '確認できた', '送信結果がわからない',
        '［受付結果を確認して再試行］が出た場合は、別の提出を始める前にそのボタンで同じ提出の結果を確認します。'), skip: '通信は途切れていない、または紙で提出した' },
      check('「最新の記録を確認」で、今回の記録が表示されましたか？', '今回の記録が出た', 'まだ記録が出ない',
        '「検証待ち」などの表示なら確認が続いています。写真の場合は少し待って、同じ受付状況を確認します。', {
          waiting: { label: '検証待ちと出た', instruction: '検証待ちの間は、もう一度送信せず、少し待ってから同じ受付状況を見ます。' },
        }),
      { ...check('今回の提出状況を確認できましたか？', '提出状況を確認した', '記録が見つからない',
        '紙で出した場合は、スキャン後の反映の目安を過ぎてから両面の組・番号を確認します。写真の確認待ちが続く場合は、受付状況を添えて相談できます。'),
      skip: '今回の記録はすでに確認した' },
    ], result: false },
  } },
};

// 直前の切り分けで確認済みの操作を繰り返さず、その結果を確かめる。
const practiceEntries = {
  'tr-get': { save: { step: downloadTurn.result, branch: 'step' } },
  'tr-save': {
    saved: { step: 2, branch: 'saved' },
    download: { step: 2, branch: 'copyStarted' },
    'not-connected': { step: 2, branch: 'step' },
  },
  'tr-submit': {
    sending: { step: 0, branch: 'pending' },
    accepted: { step: 1, branch: 'step' },
  },
  'tr-preview-assets': { yes: { step: 1, branch: 'step' } },
};
const finalEntries = {
  'tr-final-template': {
    exists: { step: 2, branch: 'step' },
    downloaded: { step: 1, branch: 'downloaded' },
  },
  'tr-final-save': {
    saved: { step: 3, branch: 'step' },
    copy: { step: 1, branch: 'copy' },
  },
};

export function documentedEntry(guide, flow) {
  if (guide?.app_id !== 'htmleditor') return null;
  const entries = { 2: practiceEntries, 3: practiceEntries, 4: finalEntries, 5: finalEntries, 6: finalEntries, 7: finalEntries,
    8: finalEntries, 9: finalEntries, 10: finalEntries, 11: finalEntries, 12: finalEntries }[guide.guide_revision];
  const answer = flow?.history.at(-1);
  return entries?.[answer?.item_id]?.[answer?.choice_id];
}

// 各文書にある操作の種類から、成功を断定せず生徒が確認できることを聞く。
const actionChecks = [
  [/待(?:ちます|ってください|ち、)|(?:進むまで|終わるまで)待/, check('結果は表示されましたか？', '結果が出た', 'まだ処理中',
    '操作を繰り返さず、開いている画面の進み具合を見ます。結果が分からないときは、その画面に表示されている案内を確認します。')],
  [/(?:探し|検索し)ます$/, check('探しているものが見つかりましたか？', '見つかった', '見つからない',
    '探しているものの名前を案内と見比べます。検索欄を使っている場合は、名前の一部で探します。')],
  [/ログインします$/, check('案内にあるアカウントでログインできましたか？', 'ログインできた', 'ログインできない',
    'ログイン画面に出ているアカウントと、授業で指定されたアカウントを見比べます。')],
  [/(?:接続し|読み込み)ます$/, check('接続先や読み込んだ内容は表示されましたか？', '表示された', '表示されない',
    '選んだファイルやフォルダが合っているか、画面に出た案内と照らし合わせます。')],
  [/(?:選び|選択し)ます$/, check('目的の項目を選べましたか？', '選べた', '選べない',
    '表示された一覧と手順にある名前を見比べます。目的の項目を見つけてから選びます。')],
  [/(?:開き|表示し)ます$/, check('案内にある画面は開きましたか？', '開いた', '開かない',
    'すでに別のタブや小窓で開いていないか、画面の名前を確かめます。')],
  [/(?:入力し|記入し|入力でき)ます$/, check('案内にある欄に入力できましたか？', '入力できた', '入力できない',
    '入力する欄の名前と、欄の近くにある説明やエラー表示を確認します。')],
  [/(?:保存し|書き出し|ダウンロードし)ます$/, check('保存結果や保存先を確認できましたか？', '確認できた', '保存結果がわからない',
    '表示されたファイル名と保存先を確認します。同じ名前があるときは内容を見比べてから上書きするか判断します。')],
  [/(?:押し|クリックし|タップし)ます$/, check('手順にあるボタンを押せましたか？', '押せた', '反応しない',
    'ボタンの近くに「処理中」や使うための条件が出ていないか確認します。連続して押さず、表示を確認します。')],
  [/(?:作り|作成し|追加し)ます$/, check('作った項目や追加したものが表示されましたか？', '表示された', '表示されない',
    '作成先や、いま選んでいる場所を見ます。表示されている名前と手順を照らし合わせます。')],
  [/(?:変更し|切り替え|切替し|調整し|移動し|合わせ|変え|動かし|拡大・縮小し|回転し|適用し|揃え|整え)ます$/, check('変更した内容が画面に反映されましたか？', '反映された', '反映されない',
    '現在の選択や変更する対象を確認します。変更後の表示に、手順で選んだ項目が出ているか見ます。')],
  [/(?:置き|配置し|つなぎ)ます$/, check('操作した結果が図やスライドに表示されましたか？', '表示された', '画面に出ない',
    '操作した場所と、手順で示した配置先や接続先を見比べます。')],
  [/(?:閉じ|元に戻し)ます$/, check('元の画面に戻れましたか？', '戻れた', '戻れない',
    '開いたままの小窓や確認メッセージがないか見ます。保存の確認が出ている場合は、先に内容を確かめます。')],
  [/(?:終了し|中断し|止め)ます$/, check('操作が終了したことを確かめられましたか？', '終了を確認した', '終わらない',
    '画面のボタンや実行中の表示が変わったか確認します。終了前に確認画面が出た場合は、その内容を見ます。')],
  [/(?:実行し|確定し)ます$/, check('押したあとの表示を確認できましたか？', '表示を確認した', '表示が変わらない',
    '画面のボタンや案内が変わったかを見ます。処理が続いている表示なら、その結果を待ちます。')],
  [/(?:残し|保持し)ます$/, check('いまの作業を手元に残せましたか？', '残せた', '残し方がわからない',
    '上書きや画面の切り替えをする前に、いまの作業を別に保存できるか確認します。')],
  [/(?:コピーし|貼り付け)ます$/, check('必要な内容をコピー・貼り付けできましたか？', 'できた', '入っていない',
    '貼り付け先の欄や位置を確かめます。コピー元が目的の内容になっているか見直します。')],
  [/(?:確認し|確かめ|見比べ|読み)ます$/, check('案内に書かれた表示を確認できましたか？', '確認できた', '表示が違う',
    '手順が指している画面を開いているか確認します。画面に出た表示と案内にある目印を見比べます。')],
];

const generalCheck = check('この手順の操作はできましたか？', '操作できた', '操作できない',
  'いま開いている画面の名前や表示を、手順にある案内と見比べます。');

function inferredCheck(instruction) {
  const first = instruction.split('。', 1)[0].trim();
  const action = first.replace(/［[^］]+］|「[^」]+」/g, '').trim();
  const profile = actionChecks.find(([pattern]) => pattern.test(action))?.[1] || generalCheck;
  const controls = Array.from(first.matchAll(/(［[^］]+］|「[^」]+」)(?:（[^）]+）)?を(?:押|クリック|タップ|選)/g), match => match[1]);
  if (!controls.length) return profile;
  return { ...profile, recovery: { ...profile.recovery, missing: {
    label: '操作する場所が見つからない',
    instruction: '手順で使う場所は' + controls.join('、') + 'です。いま開いている画面で、表示名と手順を見比べます。',
  } } };
}

function resultCheck(operation) {
  if (/提出|受領|受付/.test(operation.title) && /受付番号|受領番号|提出を受け付け|提出済み|提出日時/.test(operation.expected)) {
    const guidance = '提出した画面で今回の受付を確かめます。受付が分からないときは、同じ内容を送る前に相談できます。';
    return check('今回の提出の受付を確認できましたか？', '受付を確認した', '受付が見つからない',
      guidance, {
        blocked: { instruction: guidance, options: [option('next', '受付が確認できた'), consult] },
      });
  }
  if (/保存|書き出し|ダウンロード/.test(operation.title)) {
    return check('案内にある保存結果を確認できましたか？', '保存結果を確認した', '結果が見つからない',
      '案内に出ている保存先とファイル名、またはブラウザの保存状態を確かめます。');
  }
  return check('案内にある表示や状態になりましたか？', '案内どおりになった', '別の表示が出た',
    '開いている画面と、案内のどこが違うか見比べます。');
}

export function documentedSteps(guide, operationId) {
  const operation = guide.operations[operationId];
  if (guide.app_id === 'htmleditor' && operationId === 'op-get' && [2, 3].includes(guide.guide_revision)) {
    return downloadSteps(guide, operation);
  }
  const verified = publishedProfiles[guide.app_id]?.[guide.guide_revision]?.[operationId];
  const steps = operation.steps.map((instruction, index) => ({
    ...(verified?.steps[index] || inferredCheck(instruction)), instruction,
  }));
  if (operation.expected && verified?.result !== false) {
    steps.push({ ...(verified?.result || resultCheck(operation)), instruction: operation.expected });
  }
  return steps;
}
