// tools/htmleditor/help/USER_GUIDE.md の最終課題向け項目から生成
export const htmlFinalGuide = {
  "format_version": 2,
  "app_id": "htmleditor",
  "app_name": "HTMLエディタ",
  "guide_revision": 6,
  "version_basis": "version",
  "app_version": "0.11.4",
  "verified_on": "2026-12-20",
  "source_sha256": "8e6ed8ead9bfa24ffbb0851d68438175916c9de378526c2e79fedb719180ee49",
  "general_conditions": "| 項目 | 内容 |\n| --- | --- |\n| 対応環境 | MacのGoogle Chromeを基本とします。フォルダへの直接保存に対応しないブラウザでは、作品フォルダの読み込みとダウンロード保存を使います。 |\n| 必要なアカウント | 作品の編集・プレビュー・ローカル保存は学校アカウントがなくても使えます。要項や情報科ヘルプデスクでログインを求められたら、学校アカウントを使います。 |\n| 対象となる利用モード | HTMLエディタの最終課題モード。作品フォルダの一覧は左側、または［ファイル］から確認できます。 |\n| 利用を始める前の条件 | Finderで［書類］に［HTML最終課題］フォルダを作ります。課題の条件は［課題を確認］で要項を開いて確認します。 |",
  "operations": {
    "op-final-assignment": {
      "title": "最終課題の要項を確認する",
      "conditions": "最終課題モードで課題の条件や提出方法を知りたいとき。",
      "steps": [
        "上部の［課題を確認］を押します。",
        "「最終課題の要項」で、作品の条件・締切・提出方法を確認します。",
        "小窓で表示できないときは［別タブで開く］を使います。ログインを求められたら学校アカウントを使います。"
      ],
      "expected": "要項のGoogleドキュメントが開きます。確認後はエディタに戻って作業を続けられます。",
      "caution": "要項を開いても作品の保存や提出は行われません。課題ごとのルールは要項と授業担当者の案内で確認します。",
      "supplement": "実習の説明を読み返すときは［表示］→［実習を開く…］から教材を選びます。画面が狭く［表示］がないときは［設定］→［実習を選んで開く…］を使います。最終課題の作業画面を残したまま、別タブで実習を開けます。",
      "in_app_help": true
    },
    "op-final-folder": {
      "title": "作品フォルダを接続する",
      "conditions": "最終課題モードで作業を始めるときや、作品フォルダを切り替えるとき。",
      "steps": [
        "Finderで［書類］に［HTML最終課題］フォルダを作ります。",
        "中央の［作品フォルダを接続…］または［設定］の［フォルダを接続・変更…］から、そのフォルダを選びます。",
        "Chromeから利用許可を求められたら、選んだフォルダ名を確認して許可します。"
      ],
      "expected": "ファイル一覧の先頭に作品フォルダ名が表示されます。HTML・CSSのファイル名を押すと、編集欄に開きます。",
      "caution": "別のフォルダに切り替える前に、開いているファイルを保存します。フォルダを接続しただけでは、ファイルは自動で開きません。",
      "supplement": "接続先の利用許可を求められたときは［前回のフォルダへ再接続］を押します。直接保存に対応しないブラウザでは、フォルダの読み込みとダウンロード保存を使います。",
      "in_app_help": true
    },
    "op-final-template": {
      "title": "作品のテンプレートを取得する",
      "conditions": "最終課題モードで作品の入口になる index.html を用意するとき。",
      "steps": [
        "作品フォルダを接続し、選んだフォルダ名を確認します。",
        "中央の［テンプレートを取得］または上部の［テンプレート］を押します。",
        "ファイル一覧に出た index.html を開きます。2列の画面では［ファイル］で一覧を開けます。"
      ],
      "expected": "作品フォルダに index.html が保存されます。すでに index.html がある場合は、そのファイルを一覧から開けます。",
      "caution": "同じ名前のファイルがある場合、テンプレートは上書きしません。直接保存に対応しないブラウザでは、Finderでダウンロード先を確認し、index.html を作品フォルダへ移動してからフォルダを読み込み直します。同名のファイルがあれば既存ファイルを使います。",
      "supplement": "",
      "in_app_help": true
    },
    "op-final-edit": {
      "title": "HTML・CSSを開いて編集する",
      "conditions": "作品ページの続きを作るときや、ページ・スタイルシートを追加するとき。",
      "steps": [
        "ファイル一覧から編集するHTML・CSSを選びます。フォルダ名を押すと中身を開閉できます。Finderで素材を変更した後は、［＋］の横の［一覧を読み直す］を押します。",
        "新しく作る場合は［＋］（新しいファイル…）を押し、.html または .css のファイル名を入力して［作成する］を押します。フォルダはFinderで作ります。",
        "CSSを編集中は、プレビューの［表示するHTML］で、そのCSSを読み込むページを選びます。⌘Enterで保存前の見え方を確かめ、［保存］（⌘S）でMacに保存してプレビューを更新します。"
      ],
      "expected": "CSSを開くと直前に編集したHTMLがプレビューに表示されます。［表示するHTML］を切り替えても、編集中のCSSはそのままです。",
      "caution": "新しいファイルを作った後は［保存］まで行います。ファイルを切り替える前に、未保存の変更を確認します。",
      "supplement": "",
      "in_app_help": true
    },
    "op-final-save": {
      "title": "作品をMacに保存して再開する",
      "conditions": "エディタで変更した内容をMacの作品フォルダへ残すとき。",
      "steps": [
        "編集欄のファイル名を確認し、その横の［保存］を押します。Macでは⌘Sも使えます。",
        "保存先の確認が出たら、作品フォルダとファイル名を確かめます。［Macのファイルに保存しました］の表示を確認します。",
        "次回は同じ作品フォルダを接続し、［前回のファイルを開く］の上にあるファイル名を確認してから押します。候補がなければ一覧から開きます。"
      ],
      "expected": "Finderで、作品フォルダにファイルがあることを確認できます。直接保存が使えない場合は［コピーをダウンロード］で取得し、Finderで保存先とファイル名を確認します。",
      "caution": "上書きの確認で許可すると、Macの同名ファイルが置き換わります。プレビュー更新やブラウザの控えとは別に、Macへ保存したかを確認します。",
      "supplement": "",
      "in_app_help": true
    },
    "op-final-preview": {
      "title": "写真・CSS・リンクをプレビューで確認する",
      "conditions": "作品に入れた写真やCSS、ページ間のリンクの表示を確認するとき。",
      "steps": [
        "Finderで作品フォルダに images フォルダを作り、使う写真をそこへ移します。CSSやリンク先のHTMLも作品フォルダ内に置きます。ファイル一覧で images を開き、画像を選ぶと、画像と縦横のサイズを確認できます。［画像を閉じる］で作品の表示に戻ります。",
        "index.html のある場所を基準に、写真なら images/photo.jpg のような相対パスを書きます。別ファイルのCSSで画像を参照するときは、そのCSSファイルの場所を基準にします。",
        "プレビューの更新アイコンか⌘Enterを押します。作品内のリンクを開くと、青い帯にリンク先のファイル名が表示されます。［編集中のページに戻る］で元の表示に戻ります。CSSの編集中は［表示するHTML］で選んだページに戻ります。"
      ],
      "expected": "画像とCSSが表示され、作品内のリンクをプレビュー内で確認できます。別タブで開くと、青い［作品プレビュー］バーの［Finderで開く方法］から、実ファイルの開き方を確認できます。",
      "caution": "読み取り専用の場合は素材を変更した後にフォルダを読み込み直します。作品を仕上げるときは保存してから、Finderで index.html を開いて表示も確認します。エディタのプレビューには、JavaScriptや外部素材の読み込みなどに制限があります。",
      "supplement": "プレビューにコードのエラーが表示されたときは、まず自分で見直します。必要であれば［エラーを探す］を使い、黄色い枠の行番号を押してヒントを確認します。",
      "in_app_help": true
    },
    "op-final-display": {
      "title": "編集欄やプレビューを広げる",
      "conditions": "作品のファイル一覧・編集欄・プレビューの幅や文字サイズを調整するとき。",
      "steps": [
        "広い画面ではファイル一覧・編集・プレビューが並びます。境界をクリックすると左右の列を開閉でき、ドラッグすると幅を変えられます。",
        "編集とプレビューの2列のときは、上部の［ファイル］で一覧を開きます。ファイルを選ぶか、［×］またはEscで閉じます。狭い画面では［ファイル］［コード］［プレビュー］を切り替えます。",
        "列配置を初期値に戻すには［表示］を開きます。文字サイズやテーマは［設定］の表示設定で変更します。"
      ],
      "expected": "画面を広げると、調整した列幅や折りたたみ状態に戻ります。",
      "caution": "設定が変わるのはエディタの表示です。作品の文字やレイアウトはHTML・CSSを編集して変更します。",
      "supplement": "",
      "in_app_help": true
    },
    "op-final-restore": {
      "title": "ブラウザの控えから編集内容を取り出す",
      "conditions": "Macのファイルに直前の編集内容が残っていないとき。",
      "steps": [
        "［設定］の「困ったときの復旧」から［復旧候補を開く…］を押します。",
        "ファイル名・時刻・内容を確認して、取り出す控えを選びます。",
        "編集欄で内容を確認し、保存先のフォルダとファイル名を選んで［保存］を押します。"
      ],
      "expected": "選んだ控えが編集欄に開きます。復旧直後はMacのファイルに上書きされていません。",
      "caution": "いまの編集内容が必要なら、復旧候補に切り替える前に保存またはコピーします。ブラウザの控えが残る範囲は、この端末の同じブラウザ・プロファイル内です。",
      "supplement": "",
      "in_app_help": true
    },
    "op-final-submit": {
      "title": "最終課題の提出方法を確認する",
      "conditions": "作品を提出するときや、エディタの提出ボタンが使えないとき。",
      "steps": [
        "作品フォルダ内のHTML・CSSを保存し、Finderで index.html を開いて写真やリンクを確認します。",
        "［課題を確認］で要項を開き、授業担当者が指定した提出方法と締切を確認します。",
        "エディタに［提出（準備中）］と表示される間は、要項と授業担当者の案内に沿って提出します。"
      ],
      "expected": "作品の保存先と、授業で案内された提出方法を確認できます。",
      "caution": "作品の保存やプレビューだけでは提出されません。提出できたかは、授業で指定された提出先の受付表示を確認します。",
      "supplement": "",
      "in_app_help": true
    }
  },
  "nodes": {
    "tr-final-template": {
      "title": "テンプレートを取得できない",
      "entry": true,
      "conditions": "最終課題モードで［テンプレート］または［テンプレートを取得］を押したとき。",
      "symptom": "一覧に index.html が出ないか、作品フォルダの接続を求められます。",
      "question": "作品フォルダの接続や index.html について、どの表示が出ていますか？",
      "choices": [
        {
          "id": "folder",
          "label": "作品フォルダの接続を求められる",
          "guidance": "",
          "next": "guide",
          "ref": "op-final-folder"
        },
        {
          "id": "exists",
          "label": "index.html がすでにある",
          "guidance": "ファイル一覧から既存の index.html を開きます。",
          "next": "guide",
          "ref": "op-final-template"
        },
        {
          "id": "downloaded",
          "label": "ダウンロードを開始したと出る",
          "guidance": "Finderで保存先を確認します。",
          "next": "guide",
          "ref": "op-final-template"
        },
        {
          "id": "other",
          "label": "選択肢にない・文章で説明する",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unknown",
          "label": "分からない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unavailable",
          "label": "今は確認できない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        }
      ]
    },
    "tr-final-save": {
      "title": "保存できたか分からない",
      "entry": true,
      "conditions": "最終課題モードで保存後、Macの作品フォルダに編集内容があるか確認するとき。",
      "symptom": "保存の案内が出るか、Finderでファイルを開いても編集後の内容が見つかりません。",
      "question": "［保存］を押した後、どの表示や状況に当てはまりますか？",
      "choices": [
        {
          "id": "saved",
          "label": "「Macのファイルに保存しました」と表示された",
          "guidance": "Finderで保存先とファイル名を確認します。",
          "next": "guide",
          "ref": "op-final-save"
        },
        {
          "id": "copy",
          "label": "「コピーをダウンロード」が表示された",
          "guidance": "ダウンロード先のファイルを確認します。",
          "next": "guide",
          "ref": "op-final-save"
        },
        {
          "id": "missing",
          "label": "編集した内容が見つからない",
          "guidance": "編集内容が残るタブは開いたままにします。",
          "next": "guide",
          "ref": "op-final-restore"
        },
        {
          "id": "other",
          "label": "選択肢にない・文章で説明する",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unknown",
          "label": "分からない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unavailable",
          "label": "今は確認できない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        }
      ]
    },
    "tr-final-preview": {
      "title": "写真やCSSがプレビューに出ない",
      "entry": true,
      "conditions": "最終課題モードでHTMLに指定した画像やスタイルが反映されないとき。",
      "symptom": "プレビューに写真が出ないか、スタイルが適用されていません。",
      "question": "Finderで、指定した写真やCSSが作品フォルダ内にあることを確認できますか？",
      "choices": [
        {
          "id": "found",
          "label": "作品フォルダ内にある",
          "guidance": "コードに書いた相対パスと、Finderでのフォルダ名・ファイル名を照合します。",
          "next": "guide",
          "ref": "op-final-preview"
        },
        {
          "id": "missing",
          "label": "作品フォルダに見つからない",
          "guidance": "使う素材をFinderで作品フォルダに置きます。",
          "next": "guide",
          "ref": "op-final-preview"
        },
        {
          "id": "other",
          "label": "選択肢にない・文章で説明する",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unknown",
          "label": "分からない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unavailable",
          "label": "今は確認できない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        }
      ]
    },
    "tr-final-assignment": {
      "title": "要項や提出方法を確認したい",
      "entry": true,
      "conditions": "最終課題モードで要項を開けないときや、提出先を知りたいとき。",
      "symptom": "最終課題の要項が表示されないか、エディタに［提出（準備中）］と表示されています。",
      "question": "いま確認したいのはどの操作ですか？",
      "choices": [
        {
          "id": "requirements",
          "label": "課題の要項を開きたい",
          "guidance": "",
          "next": "guide",
          "ref": "op-final-assignment"
        },
        {
          "id": "submission",
          "label": "作品の提出方法を確認したい",
          "guidance": "作品を保存してから、授業の案内で提出先を確認します。",
          "next": "guide",
          "ref": "op-final-submit"
        },
        {
          "id": "other",
          "label": "選択肢にない・文章で説明する",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unknown",
          "label": "分からない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        },
        {
          "id": "unavailable",
          "label": "今は確認できない",
          "guidance": "",
          "next": "handoff",
          "ref": "-"
        }
      ]
    }
  },
  "mode": "final"
};
