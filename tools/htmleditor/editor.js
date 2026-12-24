/* ローカルHTML/CSSの編集。認証と採点は配付・提出サーバーの責務。 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const Practice = window.HtmlPracticeEditor;
  const Workflow = window.HtmlEditorWorkflow;
  const Onboarding = window.HtmlEditorOnboarding;
  const Diagnostics = window.HtmlEditorDiagnostics;
  const HintUsage = window.HtmlEditorHintUsage || {missing:status => ({v:1,status}),create() { throw Error('ヒント記録を利用できません。'); }};
  const catalog = Practice.lessons(window.HtmlLessons.LESSONS);
  let cm, fs, preview, recovery, doc, selectedLesson, navigation, busy = false, replacing = false;
  let autoTimer, toastTimer, pendingDialogFocus = null, issuedMarker = null, submissionPanel = null;
  let folderMemory = null, rememberedFolder = null, folderMemoryIssue = '';
  let localDownloads=null, updateFileIdentity=()=>{}, paneLayout=null;
  let diagnostics = null, hintUsage = null;
  let expandedLesson = null;
  const Modes = window.HtmlEditorModes;
  const finalEnabled = window.HTML_FINAL_PROJECT_CONFIG?.enabled === true;
  const finalTemplate = window.HTML_FINAL_PROJECT_CONFIG?.templateSource;
  let editorMode = 'free', treeState = {};
  let cssTarget = '', imagePath = '', previewRequest = 0;
  let tabs = null;
  const tabValue = entry => entry === doc ? content() : entry.model.getValue();
  const modifiedTabs = () => [...tabs.files.values()].filter(entry => entry.modified);
  const editable = path => /\.(html?|css)$/i.test(path);
  const isHtml = path => /\.html?$/i.test(path);
  const isImage = path => /\.(?:jpe?g|png|gif|svg|webp|ico)$/i.test(path);
  const finalCss = () => editorMode === 'final' && /\.css$/i.test(doc?.fileName);
  const inCurrentFolder = () => doc && (fs.isConnected() ? doc.binding === fs.dirHandle : doc.importedSource === fs);
  const content = () => cm.getValue();
  const dirty = () => doc && content() !== doc.savedContent;
  function positionNotice() {
    const workspace = $('workspace').getBoundingClientRect(), panes = $('editingPanes').getBoundingClientRect();
    const area = workspace.width ? workspace : $('mainContainer').getBoundingClientRect();
    const left = editorMode === 'final' && !$('fileDrawerBackdrop').hidden ? $('leftPane').getBoundingClientRect().right : area.left;
    const width = area.width - (left - area.left);
    const toast = $('toast');
    toast.style.maxWidth = Math.min(650, Math.max(240, width - 24)) + 'px';
    // 最終課題の短い通知は、ツールバーの空きに収まれば作品に重ねない。
    if (editorMode === 'final' && toast.offsetWidth) {
      const start = $('viewMenu').getBoundingClientRect(), end = $('displayMenuWrap').getBoundingClientRect();
      const height = toast.offsetHeight;
      if (start.width && end.left - start.right >= toast.offsetWidth + 24 &&
          Math.abs(start.top - end.top) < 2 && height <= start.height) {
        toast.style.top = (start.top + (start.height - height) / 2) + 'px';
        toast.style.left = ((start.right + end.left) / 2) + 'px';
        return;
      }
    }
    const headers = [...document.querySelectorAll('#editingPanes .pane-header, #fileTabsBar, #previewTarget, #previewNavigation, #imageDetails')].filter(node => node.getClientRects().length);
    const top = headers.length ? Math.max(...headers.map(node => node.getBoundingClientRect().bottom)) : panes.top || area.top;
    toast.style.top = Math.max(8, top + 8) + 'px';
    toast.style.left = (left + width / 2) + 'px';
  }
  function notify(message, kind = 'info') {
    $('toast').textContent = message; $('toast').dataset.kind = kind; $('toast').style.display = 'block';
    positionNotice();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').style.display = 'none'; }, 5000);
  }
  function setupPaneHeaders() {
    const contents = [...document.querySelectorAll('#editingPanes .pane-header-content')];
    function sync() {
      const heights = contents.filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect().height);
      $('editingPanes').style.setProperty('--pane-header-content-height', Math.max(44, ...heights) + 'px');
      positionNotice();
    }
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(sync);
      contents.forEach(node => observer.observe(node));
      observer.observe($('workspace'));
      if (editorMode === 'final') observer.observe($('previewNavigation'));
    }
    window.addEventListener('resize', sync);
    requestAnimationFrame(sync);
  }
  function errorMessage(error) { return error && error.message || '操作を完了できませんでした。'; }
  function finalStart() {
    const files = fs.getFileList();
    const index = files.find(path => path === 'index.html') || files.find(path => /^index\.html?$/i.test(path));
    if (!fs.isConnected() && !files.length) {
      if (rememberedFolder) return {label:'前回のフォルダへ再接続', message:'「' + rememberedFolder.name + '」の利用を許可してください。', action:() => reconnectFolder(true)};
      return {label:fs.isSupported() ? '作品フォルダを接続…' : '作品フォルダを読み込む…',
        message:'Finderの「書類」に作った「HTML最終課題」を選んでください。', action:openFolder};
    }
    const last = fs.isConnected() && rememberedFolder === fs.dirHandle && folderMemory?.lastPath;
    if (last && editable(last) && files.includes(last)) {
      return {label:'前回のファイルを開く', message:last, action:() => exclusive(() => loadFile(last)), index:last !== index && index};
    }
    if (index) return {label:index + 'を開く', message:'作品のトップページを開きます。', action:() => exclusive(() => loadFile(index))};
    return {label:'テンプレートを取得', message:'作品のトップページになる index.html を用意します。', action:getFinalTemplate};
  }
  function rememberFinalFile() {
    if (editorMode !== 'final' || !doc?.binding || doc.binding !== rememberedFolder || !folderMemory) return;
    folderMemory.rememberPath(doc.fileName).catch(() => {
      $('folderMemoryNotice').textContent = '前回のファイルを記憶できませんでした。次回は作品フォルダの一覧から開いてください。';
    });
  }
  function displayState() {
    document.body.classList.toggle('has-document', Boolean(doc));
    $('emptyState').hidden = Boolean(doc);
    $('currentFileLabel').textContent = doc?.fileName || '';
    const modified = Boolean(dirty());
    $('dirtyMark').hidden = !modified;
    if (tabs) {
      if (doc) doc.modified = modified;
      tabs.render(doc, busy);
    }
    for (const id of ['saveBtn','folderSaveBtn','downloadBtn','submitBtn','runBtn','openPreviewTabBtn']) $(id).disabled = !doc || busy;
    $('findErrorsBtn').hidden = !diagnostics?.result.errors.length;
    $('findErrorsBtn').disabled = !doc || busy;
    for (const id of ['openFilesBtn','practiceOpenBtn','openOtherFileBtn','connectFolderBtn','settingsFolderBtn','reconnectFolderBtn']) $(id).disabled = busy;
    $('disconnectBtn').disabled = !fs.getFileList().length && !fs.isConnected() && !rememberedFolder && !folderMemoryIssue || busy;
    $('folderStatusText').textContent = fs.isConnected() ? '保存先フォルダ：' + fs.getDirectoryName() :
      fs.getFileList().length ? '読み取り専用：上書き保存にはフォルダ接続が必要です。' : 'フォルダ未接続';
    $('folderMemoryNotice').textContent = folderMemoryIssue || (!fs.isSupported() ?
      'このブラウザでは上書き保存用の接続先を記憶できません。必要なフォルダはその都度読み込みます。' : rememberedFolder ?
      '前回のフォルダ：' + rememberedFolder.name + '。許可が続いていれば次回も自動接続します。ファイルは自動で開きません。' :
      '接続したフォルダをこのブラウザに記憶します。');
    $('reconnectFolderBtn').hidden = fs.isConnected() || !rememberedFolder;
    $('folderAlert').hidden = fs.isConnected();
    $('connectFolderBtn').textContent = rememberedFolder ? '前回のフォルダへ再接続' : 'フォルダを接続…';
    $('folderAlertMessage').textContent = rememberedFolder ?
      '前回の「' + rememberedFolder.name + '」を使うには、再接続ボタンで利用許可を確認してください。別のフォルダは「設定」から選べます。' : fs.isSupported() ?
      '上書き保存や画像・リンクの確認には、実習フォルダを接続してください。' :
      'このブラウザでは上書き保存できません。「保存」からコピーをダウンロードできます。画像の確認にはフォルダ全体を読み込みます。';
    const project = editorMode !== 'lesson', final = editorMode === 'final';
    $('finalModeLink').hidden = !finalEnabled || final;
    $('freeModeLink').hidden = editorMode === 'free';
    $('lessonModeLink').hidden = !project;
    $('leftPane').setAttribute('aria-label',project ? 'ファイル一覧' : '教材');
    $('splitLeft').setAttribute('aria-label',(project ? 'ファイル一覧' : '解説') + 'を折りたたむ。左右矢印キーで幅を調整');
    const leftTab = document.querySelector('#paneNav button[data-pane="left"]');
    if (leftTab) leftTab.textContent = project ? 'ファイル' : '解説';
    $('openFilesBtn').hidden = final;
    if (!final) $('openFilesBtn').dataset.tip = 'OSのファイル選択でHTML・CSSを開きます（⌘O）。';
    $('finalProjectPanel').hidden = !project;
    $('leftPaneContent').hidden = project;
    $('practiceBar').hidden = project;
    $('lessonOnlyLink').hidden = project;
    $('taskDownloadBtn').hidden = project;
    $('assignmentDocBtn').hidden = !final;
    $('finalTemplateBtn').hidden = !final || !finalTemplate;
    $('finalTemplateBtn').disabled = busy;
    $('assignmentDocMenuBtn').hidden = !final;
    $('stepsModeLink').hidden = !project;
    $('assignmentDocBtn').disabled = busy;
    $('lessonPickerBtn').hidden = !final;
    $('lessonPickerBtn').disabled = busy;
    $('useFinalChildBtn').hidden = !final;
    $('useFinalChildBtn').disabled = busy;
    $('newProjectFileBtn').disabled = busy;
    $('projectRefreshBtn').disabled = busy || final && !fs.isConnected() && !fs.readOnly;
    $('finalModeStatus').hidden = !final;
    if (final && !doc) {
      const start = finalStart();
      $('emptyStateMessage').textContent = start.message;
      $('practiceOpenBtn').textContent = start.label;
      $('openIndexBtn').hidden = !start.index;
      $('openIndexBtn').disabled = busy;
      if (start.index) $('openIndexBtn').textContent = start.index + 'を開く';
    } else if (!final) {
      $('emptyStateMessage').textContent = project ? 'HTML・CSSファイルを開くか、左の一覧から新しいファイルを作成します。' : '';
      $('practiceOpenBtn').textContent = project ? 'HTML・CSSファイルを開く…' : '保存済みの実習ファイルを開く…';
    }
    $('emptyStateMessage').hidden = !project;
    if (final) {
      $('previewPage').disabled = busy;
      $('returnToEditorPageBtn').disabled = busy;
      $('closeImageBtn').disabled = busy;
      $('openPreviewTabBtn').disabled ||= finalCss() && !$('previewPage').value;
    }
    if (project) {
      $('projectPanelTitle').textContent = final ? '作品フォルダ' : 'ファイル';
      $('projectPanelIntro').hidden = final;
      if (!final) $('projectPanelIntro').textContent = 'HTML・CSS・画像をまとめたフォルダを接続すると、一覧やプレビューで使えます。';
      const folderName = fs.getDirectoryName();
      $('finalFolderLabel').hidden = final && !folderName;
      $('projectFolderName').textContent = folderName || 'フォルダ未接続';
      // 読み取り専用では、フォルダを選んだ場合だけ相対パスがある。単体ファイルには案内を出さない。
      const importedFolder = fs.readOnly && fs.fileEntries.values().next().value?.file?.webkitRelativePath;
      $('folderFinderBtn').hidden = !fs.isConnected() && !importedFolder;
      $('folderFinderBtn').disabled = busy;
      if (!rememberedFolder) $('folderAlertMessage').textContent = final ? 'Finderで作成した「HTML最終課題」を接続します。' : '上書き保存や画像の表示には、作業するフォルダを接続します。';
      $('saveBtn').dataset.tip = final ? '選択中のタブだけを保存し、プレビューを更新します（⌘S）。' :
        '開いているHTML・CSSに上書き保存し、プレビューを更新します（⌘S）。';
      $('findErrorsBtn').dataset.tip = '自分で見直しても見つからないときに、該当する行番号からヒントを確認できます。';
      if (final && fs.readOnly) {
        $('folderAlertMessage').textContent = '読み取り専用です。編集したファイルはコピーをダウンロードして保存してください。';
        $('connectFolderBtn').textContent = 'フォルダを読み直す…';
      }
      document.querySelector('#viewMenu > summary').dataset.tip = final ? 'ファイル一覧・プレビューの表示を変更したり、実習を別タブで開いたりします。' : 'ファイル一覧・プレビューを開閉し、列配置を初期値に戻します。';
      renderFinalTree();
    }
    updateSubmission();
    updateFileIdentity();
    paneLayout?.refresh();
  }
  const catalogState = () => window.HtmlEditorStartup.catalogState();
  function preparationState() {
    if (editorMode !== 'lesson') return {active:false};
    return Onboarding.assess({doc, source:doc ? content() : '', connected:fs.isConnected(), directory:fs.dirHandle,
      directoryName:fs.getDirectoryName(), files:fs.getFileList(), lessonId:selectedLesson?.id});
  }
  function submissionState() {
    const preparation = preparationState();
    if (preparation.active && !preparation.ready) return {ready:false, message:preparation.message};
    return doc ? Workflow.submission(window.pages, doc.fileName, content(), window.htmlPracticeLinks, catalogState()) :
      {ready:false, message:'配付された実習ファイルを開くと、提出条件を確認できます。'};
  }
  function finalSubmissionHelp() {
    return window.HtmlFinalDirect?.available()
      ? '作品を保存して「提出」を押します。エディタ内のフォームに入力して「提出する」を押し、「受付済み」を確認してください。'
      : 'この画面から作品を直接提出できない場合は、授業で指定された提出方法を確認してください。';
  }
  function updateSubmission() {
    if (editorMode !== 'lesson') {
      const direct = editorMode === 'final' && window.HtmlFinalDirect?.available();
      $('onboardingStatus').hidden = true;
      $('submitBtn').hidden = editorMode === 'free';
      $('submitBtn').disabled = !direct || busy;
      $('submitBtn').dataset.direct = String(Boolean(direct));
      $('submitLabel').textContent = direct ? '提出' : '提出（準備中）';
      $('submitBtn').dataset.tip = direct ? '保存済みの作品フォルダをZIPにまとめ、エディタ内に提出フォームを表示します。' :
        '最終課題の提出機能は準備中です。現在は編集とMacへの保存を行えます。';
      $('submissionState').textContent = '';
      $('submitBtn').classList.remove('success');
      return;
    }
    $('submitBtn').hidden = false;
    const preparation = preparationState();
    $('onboardingStatus').hidden = !preparation.active;
    $('onboardingSteps').replaceChildren();
    if (preparation.active) {
      for (const step of preparation.steps) textNode($('onboardingSteps'), (step.done ? '✓ 確認済み：' : '未確認：') + step.text, 'li');
      $('onboardingMessage').textContent = preparation.message;
    }
    const state = submissionState();
    $('submissionState').textContent = state.message;
    $('submitBtn').classList.toggle('success', state.ready);
    $('submitBtn').dataset.available = String(state.ready);
    $('submitLabel').textContent = '提出';
    $('submitBtn').dataset.tip = state.ready ? '保存済みの実習ファイルを提出します。フォームで「提出する」を押すまで送信は完了しません。' : '提出の準備状況：' + state.message;
  }
  function snapshot(kind, destination = 'browser', target = doc) {
    return {docId:target.docId, fileName:target.fileName, lessonId:target.lessonId,
      mode:editorMode, kind, destination, content:tabValue(target)};
  }
  function recoverySaved(message) {
    if (tabs && [...tabs.files.values()].some(entry => entry.backupFailed)) return;
    $('recoveryState').textContent = message;
    if (!$('recoveryWarning').hidden && $('toast').textContent === $('recoveryWarning').textContent) {
      clearTimeout(toastTimer); $('toast').style.display = 'none';
    }
    $('recoveryWarning').hidden = true;
    $('recoveryWarning').textContent = '';
  }
  function recoveryFailed(message, error) {
    $('recoveryState').textContent = message + (error ? ' ' + errorMessage(error) : '');
    const warning = $('recoveryWarning');
    if (!warning.hidden && warning.textContent === message) return;
    warning.textContent = message; warning.hidden = false;
    notify(message, 'warning');
  }
  function autoSave({opened = false} = {}) {
    clearTimeout(autoTimer);
    if (!doc || !doc.hasWork || doc.lastAutoContent === content()) return;
    try {
      if (!recovery) throw Error('ブラウザの保存領域を利用できません。');
      const copy = snapshot('auto');
      // 未編集の再読込だけ既存の控えを参照する。以後の編集は別タブの控えに上書きしない。
      const existing = opened && recovery.list().items.find(item => item.kind === 'auto' && item.destination === 'browser' &&
        item.mode === copy.mode && item.lessonId === copy.lessonId && item.fileName === copy.fileName && item.content === copy.content);
      if (!existing) recovery.save(copy);
      doc.lastAutoContent = copy.content;
      doc.backupFailed = false;
      recoverySaved('復旧用の控え：' + new Date(existing ? existing.savedAt : Date.now()).toLocaleTimeString('ja-JP'));
    } catch (error) {
      doc.backupFailed = true;
      recoveryFailed('復旧用の自動保存に失敗しました。編集内容は残っています。Macのファイルへ保存してください。', error);
    }
  }
  function replaceDocument(text, fileName, options = {}) {
    clearTimeout(autoTimer);
    clearDiagnostics(); hintUsage = null;
    replacing = true; issuedMarker = null;
    const task = editorMode === 'lesson' ? Practice.taskForFile(fileName) : '';
    doc = {docId:crypto.randomUUID(), fileName, lessonId:editorMode === 'lesson' ? task ? task.slice(0,6) : options.lessonId || selectedLesson.id : '',
      binding:options.binding || null, openedFrom:options.openedFrom || null, verifiedSave:null, diskContent:options.diskContent ?? text,
      savedContent:options.restored ? null : text, hasWork:Boolean(options.hasWork),
      saveMessage:options.message || 'ファイルを開きました。'};
    // 読取専用でも別の取込先にある同名ファイルを編集中として表示しない。
    if (editorMode === 'final' && fs.readOnly && !options.restored) doc.importedSource = fs;
    const mode = /\.css$/i.test(fileName) ? 'css' : 'htmlmixed';
    if (tabs) {
      doc.model = new CodeMirror.Doc(text, mode);
      tabs.files.set(fileName, doc);
      cm.swapDoc(doc.model);
    } else {
      cm.setOption('mode', mode);
      cm.setValue(text);
    }
    try {
      const proof = Practice.inspect(content());
      if (proof) {
        if (editorMode === 'lesson') {
        try {
          let storage = null; try { storage = localStorage; } catch { /* 任意記録だけ利用不可 */ }
          hintUsage = HintUsage.create(storage, {fileKey:proof.localFileId || proof.issueId,
            targetId:proof.assignmentId, fileName:proof.fileName, validatorVersion:Diagnostics.VERSION});
        } catch { /* 記録の失敗で編集・提出を止めない。 */ }
        }
        protectIssuance(proof);
        if (proof.protocolVersion === 3) cm.setCursor({line:1, ch:0});
      }
    } catch { /* 不正な配付情報でも本文は保持。提出時に案内する。 */ }
    cm.clearHistory();
    if (tabs) doc.marker = issuedMarker;
    if (!options.restored) doc.savedContent = content();
    replacing = false; displayState(); runPreview(options.fragment);
    if (!options.restored) rememberFinalFile();
    notify(doc.saveMessage, options.restored || !options.binding ? 'warning' : 'success');
    requestAnimationFrame(() => cm.refresh());
    if (doc.hasWork) autoSave({opened:!options.restored});
  }
  function protectIssuance(proof) {
    const marker = proof.marker, start = content().indexOf(marker);
    const label = document.createElement('span');
    label.className = 'issued-marker'; label.textContent = '本人用の配付情報（編集しない）'; label.draggable = false;
    const from = cm.posFromIndex(start), to = cm.posFromIndex(start + marker.length);
    if (proof.protocolVersion === 3) {
      // 表示を置き換えるのはコメントだけ。保護は区切り改行まで含め、本文を2行目に残す。
      doc.issuedPrefix = marker + '\n';
      cm.markText(from, to, {replacedWith:label, atomic:true});
      issuedMarker = cm.markText(from, {line:1, ch:0}, {atomic:true, readOnly:true, inclusiveLeft:true});
    } else {
      issuedMarker = cm.markText(from, to, {replacedWith:label, atomic:true, readOnly:true});
    }
  }
  async function exclusive(action) {
    if (busy || $('actionDialog').open) return;
    const opener = document.activeElement;
    busy = true; cm.setOption('readOnly', true); $('app').setAttribute('aria-busy', 'true'); displayState();
    try { return await action(); }
    catch (error) { if (error.name !== 'AbortError') notify(errorMessage(error), 'error'); }
    finally {
      busy = false; cm.setOption('readOnly', doc ? false : 'nocursor'); $('app').removeAttribute('aria-busy'); displayState();
      const focusTarget = pendingDialogFocus; pendingDialogFocus = null;
      if (!$('actionDialog').open && focusTarget?.isConnected && !focusTarget.disabled) focusTarget.focus();
      else if (!$('actionDialog').open && document.activeElement === document.body && opener?.isConnected && !opener.disabled) opener.focus();
    }
  }
  function textNode(parent, text, tag = 'p') {
    const node = document.createElement(tag); node.textContent = text; parent.append(node); return node;
  }
  function modal(title, build, options = {}) {
    const dialog = $('actionDialog'), opener = document.activeElement;
    if (dialog.open) throw Error('開いている確認画面を閉じてください。');
    $('actionTitle').textContent = title; $('actionBody').replaceChildren(); $('actionButtons').replaceChildren();
    $('actionError').hidden = true;
    return new Promise(resolve => {
      let settled = false;
      function finish(value) {
        if (settled || (options.canClose && !options.canClose())) return false;
        settled = true;
        dialog.removeEventListener('cancel', cancel);
        dialog.removeEventListener('close', nativeClose);
        dialog.removeEventListener('keydown', preventNativeEscape);
        if (dialog.open) dialog.close();
        if (opener?.isConnected) { if (busy) pendingDialogFocus = opener; else opener.focus(); }
        resolve(value);
        return true;
      }
      function cancel(event) {
        if (!event.cancelable) return; // Some platform close requests cannot be canceled.
        event.preventDefault();
        finish(null);
      }
      function nativeClose() {
        // Keep the live form mounted if a native (possibly non-cancelable)
        // close bypassed cancel, and settle the Promise if closing is allowed.
        if (!settled && !dialog.open && !finish(null)) dialog.showModal();
      }
      function preventNativeEscape(event) {
        if (!options.canClose || event.defaultPrevented || event.isComposing || event.key !== 'Escape') return;
        event.preventDefault();
        if (!event.repeat) finish(null);
      }
      function button(label, value, callback) {
        const node = textNode($('actionButtons'), label, 'button');
        node.type = 'button'; node.className = 'btn'; node.dataset.choice = value;
        if (value === 'close') {
          try { const icon = window.JohoIcons?.create('close'); if (icon) node.prepend(icon); }
          catch { /* 図柄が使えなくても、閉じる操作は維持する。 */ }
        }
        node.addEventListener('click', async () => {
          node.disabled = true;
          try {
            if (callback && await callback() === false) return;
            finish(value);
          } catch (error) {
            $('actionError').textContent = errorMessage(error); $('actionError').hidden = false;
          } finally { node.disabled = false; }
        });
        return node;
      }
      build($('actionBody'), button, finish);
      dialog.addEventListener('cancel', cancel);
      dialog.addEventListener('close', nativeClose);
      dialog.addEventListener('keydown', preventNativeEscape);
      dialog.showModal();
      dialog.scrollTop = 0;
      options.onShown?.();
    });
  }
  async function allowReplace({navigation = false} = {}) {
    if (!dirty()) return true;
    autoSave();
    const result = await modal(navigation ? '未保存の変更があります' : '開いている内容を切り替えますか？', (body, button) => {
      textNode(body, doc.fileName + ' に未保存の変更があります。' + (navigation ? '別ページへ移動する前にMacへ保存してください。編集中の内容は保持します。' : '切り替える前にMacへ保存してください。'));
      button(navigation ? '保存して移動する' : '保存して開く', 'save');
      button(navigation ? '保存せずに移動する' : '保存せずに開く', 'discard');
      button('キャンセル', 'cancel');
    });
    if (result === 'discard') return true;
    if (result !== 'save') return false;
    if (fs.isConnected()) return saveToFile(doc.binding !== fs.dirHandle);
    download();
    // ダウンロードの完了はブラウザから検証できない。本人の確認までは切り替えない。
    return await modal('保存したファイルを確認', (body, button) => {
      textNode(body, 'ダウンロードした ' + doc.fileName + ' の保存先と内容を確認してください。元のファイルへの上書き保存ではありません。');
      button(navigation ? '保存を確認して移動する' : '保存を確認して開く', 'confirmed');
      button('キャンセル', 'cancel');
    }) === 'confirmed';
  }
  function setLesson(id, taskId = '', hash = '') {
    if (editorMode === 'lesson') navigation.navigate({lessonId:id, taskId, hash});
  }
  async function beforeLessonVisit() {
    if (busy || $('actionDialog').open) return false;
    if (!dirty()) return true;
    let allowed = false;
    await exclusive(async () => { allowed = await allowReplace({navigation:true}); });
    return allowed;
  }
  function externalLessonVisit(href) {
    return exclusive(async () => {
      if (!await allowReplace({navigation:true})) return;
      await modal('別ページを開く', (body, button) => {
        textNode(body, '編集中のファイルはこの画面に保持しています。次のボタンで別タブを開いてください。');
        const link = textNode(body, '別ページを開く（別タブ）', 'a');
        link.className = 'btn'; link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
        button('閉じる', 'close');
      });
    });
  }
  function renderLesson({lessonId:id, taskId, hash}) {
    selectedLesson = catalog.find(row => row.id === id) || catalog[1];
    $('lessonSelect').value = selectedLesson.id;
    $('taskSelect').replaceChildren();
    for (const task of selectedLesson.files) {
      const option = document.createElement('option'); option.value = task.id;
      option.textContent = task.fileName + ' — ' + task.title; $('taskSelect').append(option);
    }
    if (taskId) $('taskSelect').value = taskId;
    $('taskSelect').disabled = !selectedLesson.files.length;
    updateDistribution();
    // 教材の選択は文書名、保存先、Undo、配付情報を変更しない。
  }
  function updateDistribution() {
    if (editorMode !== 'lesson') return;
    const state = Workflow.distribution(window.pages, $('taskSelect').value, window.htmlPracticeLinks, catalogState());
    $('distributionState').textContent = state.message;
    $('distributionState').dataset.state = state.kind;
    updateSubmission();
  }
  function distributionDialog(selectedImage = null) {
    if (editorMode !== 'lesson') return;
    return exclusive(async () => {
      let panel, images;
      try {
        await modal('課題ファイルのダウンロード', (body, button, finish) => {
          if (selectedLesson.files.length) panel = localDownloads ? localDownloads.createPanel({container:body,lesson:selectedLesson,fileSystem:fs,connectFolder:connectDirectory}) : window.HtmlEditorDownload.create({container:body, dialog:$('actionDialog'), lesson:selectedLesson,
            stateFor:id => Workflow.distribution(window.pages, id, window.htmlPracticeLinks, catalogState()), requestClose:() => finish('close')});
          images = window.HtmlEditorImageDownloads?.createPanel({container:body,lessonId:selectedLesson.id,fileSystem:fs,
            connectFolder:panel ? null : connectDirectory, selectedName:selectedImage?.name || '', onSaved:() => {runPreview();displayState();}});
          if (!selectedLesson.files.length && !window.HtmlEditorImageDownloads?.forLesson(selectedLesson.id).length) textNode(body,'この教材には配付する実習ファイル・画像はありません。');
          button('閉じる', 'close');
        }, {canClose:() => (!panel || panel.canClose()) && (!images || images.canClose()), onShown:() => images?.focusSelected?.()});
      } finally { panel?.dispose(); images?.dispose(); }
    });
  }
  function practiceSteps() {
    return exclusive(() => modal('実習の手順', (body, button) => {
      textNode(body, '初回はFinderで「書類」に「HTML実習」フォルダを作ります。次回からは同じフォルダを使います。');
      const list = document.createElement('ol'); body.append(list);
      function step(id, label, text) { const li = document.createElement('li'); list.append(li); menuHint(li, id, label); li.append(document.createTextNode(text)); }
      if (localDownloads) textNode(list, '学校用のChromeプロファイルで、学校のGoogleアカウントにログインします。赤い案内が出ている場合は「学校アカウントを確認する」を押します。作り方と開き直しの手順は、本人確認画面の「表示・ログインで困ったとき」で確認できます。', 'li');
      step('displayMenuWrap', '設定', '：初回は「フォルダを接続・変更…」で「HTML実習」を選びます。フォルダ選択中にHTMLがグレー表示でも正常です。次回は許可が続いていれば自動接続し、許可の確認が必要な場合は「前回のフォルダへ再接続」を押します。');
      step('taskDownloadBtn', 'ダウンロード', '：新しい課題の実習ファイルを、接続した「HTML実習」へ直接保存します。「保存しました」と保存先・ファイル名を確認してください。同名ファイルがある場合は上書きしません。非対応環境の通常ダウンロードでは、Finderで保存先を確認して移動します。');
      if (window.HtmlEditorImageDownloads?.forLesson(selectedLesson.id).length) step('taskDownloadBtn','教材の画像','：Finderで「HTML実習」の中に「images」を作り、ダウンロード画面の「imagesへ保存」を押します。解説内の画像リンクからも同じ画面を開けます。直接保存した画像はプレビューへ反映します。');
      step('openFilesBtn', '開く', '：OSのファイル選択で、接続した実習フォルダ内の今回のファイルを選びます。初回のフォルダ接続直後は、エディタ内の一覧からも選べます。新しく移動したファイルや画像も、ファイルを開くと取り込みます。');
      step('runBtn', 'プレビューを更新', selectedLesson.id === 'html11' ?
        '：今回は html11-01.html を開くだけで、コードの編集は不要です。そのまま次の保存へ進みます。' :
        '：コードを編集し、このアイコン（⌘Enter）で表示を確認します。更新と保存は別の操作です。');
      step('saveBtn', '保存', '：コード欄のファイル名の横にあります（⌘S）。上書き保存して「Macのファイルに保存しました」を確認します。' + (selectedLesson.id === 'html11' ? '準備確認の3項目が確認済みになることも確かめます。' : ''));
      step('submitBtn', '提出', '：保存済みファイルを準備し、フォームの「提出する」を押します。送信前の表と、送信後の受領を確認してください。別タブ・ダウンロード保存ではファイルを選びます。');
      textNode(body, 'プレビュー更新とファイル保存は別の操作です。直接保存できない場合はダウンロード先・内容・ファイル名をFinderで確認してください。');
      if (selectedLesson.id === 'html11') textNode(body, '導入課題の準備確認には、フォルダへ上書き保存できるGoogle Chromeを使います。フォルダ名とファイルの読み書きを確認しますが、書類フォルダ内かどうかや新しく作ったかどうかは確認できません。準備確認はこの画面内だけの案内で、提出物の採点結果とは別です。');
      textNode(body, '本人用の配付情報は削除・変更しないでください。受付期間内は何回でも再提出できますが、同じ課題の新しい提出は60秒以上あけます。');
      if (localDownloads) textNode(body, '本人確認の有効期間は90日です。期限切れは「学校アカウント」から再確認します。既に取得した実習ファイルの確認情報は自動では変わりません。提出時に更新を求められたら、そのファイルを開いたまま「開いている実習ファイルの確認情報を更新」を選び、Macへ保存してから提出します。別のアカウントを使う場合は「利用するアカウントを変更」を選びます。');
      textNode(body, '続きの作業は「開く」から再開します。「ダウンロード」で取り直しても途中の編集内容には戻りません。作業後は画像も含むフォルダ全体をバックアップしてください。万が一の復旧は「設定」→「復旧候補を開く…」から行います。');
      button('閉じる', 'close');
    }));
  }
  function menuHint(parent, id, label) {
    const badge = document.createElement('span'); badge.className = 'menu-hint';
    const icon = $(id)?.querySelector('svg');
    if (icon) badge.append(icon.cloneNode(true));
    badge.append(document.createTextNode(label)); parent.append(badge);
  }
  function clearImage() {
    if (!imagePath) return;
    imagePath = '';
    document.body.classList.remove('previewing-image');
    $('closeImageBtn').hidden = $('imagePreview').hidden = true;
    $('imagePreview').querySelector('img')?.remove();
    $('imageDetails').textContent = '';
    $('finalFileTree').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
    paneLayout?.refresh();
  }
  function showImage(path) {
    clearImage();
    const url = fs.blobUrlMap.get(path);
    if (!url) { notify('画像を読み込めません。一覧を読み直してください。','warning'); return; }
    imagePath = path;
    document.body.classList.add('previewing-image');
    $('imagePreview').hidden = $('closeImageBtn').hidden = false;
    const image = new Image();
    image.alt = path;
    $('imageDetails').textContent = path + ' を読み込んでいます…';
    image.onload = () => {
      if (image.isConnected) $('imageDetails').textContent = path + '　' + image.naturalWidth + ' × ' + image.naturalHeight + ' px';
    };
    image.onerror = () => {
      if (!image.isConnected) return;
      image.remove();
      $('imageDetails').textContent = path + ' を表示できません。Finderで画像を確認してください。';
    };
    $('imagePreview').append(image);
    image.src = url;
    for (const entry of $('finalFileTree').querySelectorAll('[aria-pressed]')) entry.setAttribute('aria-pressed',String(entry.dataset.path === path));
    setPane('right');
    paneLayout?.refresh();
  }
  function selectCssPage() {
    const pages = [...new Set([...fs.getFileList(), ...tabs.files.keys()])].filter(isHtml);
    if (!pages.includes(cssTarget)) cssTarget = pages.find(path => /^index\.html?$/i.test(path)) || pages[0] || '';
    const select = $('previewPage');
    if (select.options.length !== pages.length || pages.some((path,i) => select.options[i].value !== path)) {
      select.replaceChildren(...pages.map(path => new Option(path,path)));
    }
    select.value = cssTarget;
    $('previewTarget').hidden = !cssTarget;
    return cssTarget;
  }
  async function previewCssPage(request, css) {
    const path = selectCssPage();
    const entries = fs.fileEntries;
    const current = () => request === previewRequest && entries === fs.fileEntries && path === cssTarget;
    preview.clear();
    if (!path) {
      $('previewNotice').textContent = inCurrentFolder() ? '作品フォルダにHTMLファイルを用意すると、このCSSを使ったページを確認できます。' :
        '作品フォルダに保存するか、一覧からCSSを開くと、このCSSを使ったページを確認できます。';
      $('previewNotice').hidden = false;
      return;
    }
    try {
      const source = preview.drafts.get(path) ?? await fs.readFile(path,{activate:false});
      if (current()) preview.update(source,path,'',false,css);
    } catch (error) {
      if (!current()) return;
      $('previewNotice').textContent = 'HTMLをプレビューできません。' + errorMessage(error);
      $('previewNotice').hidden = false;
    }
  }
  function runPreview(fragment = '') {
    const request = ++previewRequest;
    // 更新時点の未保存内容だけを重ねる。保存済みの素材は再読込の対象に残す。
    if (tabs) preview.drafts = new Map(modifiedTabs().map(entry => [entry.fileName, tabValue(entry)]));
    clearImage();
    $('previewTarget').hidden = true;
    if (!doc) return;
    if (/\.css$/i.test(doc.fileName)) {
      const result = Diagnostics.check(content(), {mode:'css', supports:(name, value) => CSS.supports(name, value),
        selector:value => { try { document.createDocumentFragment().querySelector(value); return true; } catch { return false; } }});
      if (finalCss()) {
        receiveDiagnostics(result);
        if (result.valid) return previewCssPage(request, {path:doc.fileName, text:content()});
        selectCssPage();
        preview.clear();
        preview.showBlocked();
        return;
      }
      preview.update('<html><body></body></html>', doc.fileName);
      if (!result.valid) preview.showBlocked();
      $('previewNotice').textContent = result.valid ? 'CSSは保存してから、参照しているHTMLを開いて確認します。' : 'コードに問題があります。修正してから更新してください。';
      $('previewNotice').hidden = false; receiveDiagnostics(result); return;
    }
    if (tabs) cssTarget = doc.fileName;
    preview.update(content(), doc.fileName, fragment);
  }
  function refreshPreview() {
    return exclusive(async () => {
      if (!doc) return;
      if (fs.isConnected()) await fs.scanDirectory();
      runPreview();
    });
  }
  function openProjectPreview() {
    if (!doc || busy || $('actionDialog').open) return;
    if (!isHtml(doc.fileName) && !finalCss()) {
      notify('表示したいHTMLを開いてから、プレビューを別タブで開いてください。');
      return;
    }
    if (!window.HtmlProjectPreview) {
      notify('別タブのプレビューを準備できませんでした。', 'warning');
      return;
    }
    window.HtmlProjectPreview.open(() => exclusive(async () => {
      if (fs.isConnected()) await fs.scanDirectory();
      if (tabs) {
        await runPreview();
        const path = cssTarget, drafts = preview.drafts;
        if (!path) throw Error('表示するHTMLを選んでください。');
        const source = finalCss() ? drafts.get(path) ?? await fs.readFile(path,{activate:false}) : content();
        return {path, source, unsaved:drafts.size > 0,
          folderName:fs.getDirectoryName(), files:await fs.copyPreviewFiles(path, drafts)};
      }
      runPreview();
      const folderName = doc.binding && doc.binding === fs.dirHandle ? fs.getDirectoryName() : '';
      return {path:doc.fileName, source:content(), unsaved:dirty(), folderName, files:await fs.copyPreviewFiles(doc.fileName)};
    }), message => notify(message, 'warning'));
  }
  function exposeHintNumbers() {
    // CodeMirrorは通常の行番号を読み上げから隠す。ボタンがある欄だけ操作対象にする。
    cm?.getWrapperElement().querySelectorAll('.CodeMirror-gutter-wrapper').forEach(gutter => {
      if (gutter.querySelector('.error-hint-marker')) {
        gutter.dataset.hintNumber = 'true'; gutter.removeAttribute('aria-hidden');
      } else if (gutter.dataset.hintNumber) {
        delete gutter.dataset.hintNumber; gutter.setAttribute('aria-hidden', 'true');
      }
    });
  }
  function clearDiagnostics() {
    diagnostics = null;
    cm?.clearGutter('CodeMirror-linenumbers');
    if ($('findErrorsBtn')) $('findErrorsBtn').hidden = true;
    if ($('hintNotice')) $('hintNotice').hidden = true;
  }
  function receiveDiagnostics(result) {
    clearDiagnostics();
    if (doc) diagnostics = {result, docId:doc.docId, source:content()};
    displayState();
  }
  function currentDiagnostics() {
    return diagnostics && doc?.docId === diagnostics.docId && content() === diagnostics.source;
  }
  async function hintConsent() {
    if (editorMode === 'free' || doc.hintConsent || hintUsage?.hasConsent()) return true;
    const result = await modal('ヒントを使う前に', (body, button) => {
      textNode(body, 'まずは自分でコードを見直してみましょう。');
      textNode(body, editorMode === 'final' ? 'ヒントを参考に、修正方法は自分で考えてみましょう。' : 'ヒントを使うと、その利用履歴が提出時に授業担当者へ送られます。');
      button('ヒントを使う', 'use').style.marginRight = 'auto';
      const reviewButton = button('自分で見直す', 'cancel');
      reviewButton.classList.add('primary'); reviewButton.autofocus = true;
    });
    if (result !== 'use') return false;
    doc.hintConsent = true; hintUsage?.consent(); return true;
  }
  function recordHint(kind, diagnostic) {
    if (editorMode !== 'lesson') {
      $('hintNotice').textContent = 'ヒントを表示しました。修正方法は自分で考えてみましょう。';
      $('hintNotice').hidden = false;
      return;
    }
    try { hintUsage?.record(kind, diagnostic); } catch { /* 任意記録だけ失敗。 */ }
    $('hintNotice').textContent = 'ヒントの利用記録は、保存確認済みファイルをここから提出したときに授業担当者へ送られます。まずは自分で見直しましょう。' +
      (!hintUsage || hintUsage.isPartial() ? ' この環境では記録の全部または一部を保存できません。編集・提出は続けられます。' : '');
    $('hintNotice').hidden = false;
  }
  function findErrors() {
    exclusive(async () => {
      if (!currentDiagnostics() || !diagnostics.result.errors.length || !await hintConsent() || !currentDiagnostics()) return;
      const byLine = new Map();
      for (const error of diagnostics.result.errors) {
        if (!byLine.has(error.line)) byLine.set(error.line, []);
        byLine.get(error.line).push(error);
      }
      cm.clearGutter('CodeMirror-linenumbers');
      for (const [line, errors] of byLine) {
        const marker = document.createElement('button');
        marker.type = 'button'; marker.className = 'error-hint-marker'; marker.textContent = String(line);
        marker.setAttribute('cm-ignore-events', 'true');
        marker.setAttribute('aria-label', line + '行目のエラーのヒントを表示');
        marker.dataset.tip = editorMode === 'lesson' ? 'ヒントを表示します。利用記録は提出時に授業担当者へ送られます。' : 'この行のヒントを表示します。修正方法は自分で考えてみましょう。';
        marker.addEventListener('click', () => exclusive(async () => {
          if (!currentDiagnostics()) return;
          marker.focus();
          await modal(line + '行目のヒント', (body, button) => {
            errors.forEach(error => textNode(body, error.message));
            textNode(body, editorMode === 'lesson' ? 'この表示の利用記録も提出時に授業担当者へ送られます。修正方法は自分で考えてみましょう。' : '修正方法は自分で考えてみましょう。');
            button('閉じる', 'close');
            // 表示した内容のみ記録し、プレビュー更新やキャンセルは数えない。
            recordHint('detail', errors[0]);
          });
        }));
        cm.setGutterMarker(line - 1, 'CodeMirror-linenumbers', marker);
      }
      exposeHintNumbers();
      recordHint('locations');
      notify('黄色い枠の行番号からヒントを確認できます。編集すると通常の行番号に戻ります。');
    });
  }
  function activateTab(path, fragment = '') {
    const next = tabs.files.get(path);
    if (!next) return;
    if (next !== doc) {
      autoSave();
      clearDiagnostics();
      // 同じエディタに文書を付け替え、選択範囲・スクロール・取り消し履歴を保つ。
      replacing = true;
      try {
        cm.swapDoc(next.model);
        doc = next;
        issuedMarker = next.marker;
      } finally { replacing = false; }
      rememberFinalFile();
    }
    displayState();
    runPreview(fragment);
    setPane('center');
    pendingDialogFocus = tabs.activeButton() || cm.getInputField();
  }
  async function allowCloseTab(entry, restoring = false) {
    if (!entry?.modified) return true;
    autoSave();
    const choice = await modal(restoring ? '同じファイルの控えを開きますか？' : '変更を保存しますか？', (body, button) => {
      textNode(body, entry.fileName + ' に未保存の変更があります。');
      if (fs.isConnected()) button(restoring ? '保存して復旧する' : '保存して閉じる', 'save');
      else button('コピーをダウンロード', 'download', () => download(tabValue(entry), entry.fileName));
      button(restoring ? '保存せずに復旧する' : '保存せずに閉じる', 'discard');
      button('キャンセル', 'cancel');
    });
    if (choice === 'save') return saveToFile(entry.binding !== fs.dirHandle, entry);
    // コピーのダウンロードは完了を検証できないため、タブを残す。
    return choice === 'discard';
  }
  function clearProjectTabs() {
    if (!tabs) return;
    clearTimeout(autoTimer);
    clearDiagnostics();
    tabs.files.clear();
    doc = null; issuedMarker = null; cssTarget = '';
    cm.swapDoc(new CodeMirror.Doc('', 'htmlmixed'));
    preview.clear();
    runPreview();
    displayState();
  }
  async function closeTab(path) {
    const entry = tabs.files.get(path);
    if (!entry || !await allowCloseTab(entry)) return;
    const paths = [...tabs.files.keys()], index = paths.indexOf(path);
    if (paths.length === 1) {
      clearProjectTabs();
      pendingDialogFocus = $('practiceOpenBtn');
      return;
    }
    tabs.files.delete(path);
    if (entry === doc) activateTab(paths[index+1] || paths[index-1]);
    else {
      displayState();
      if (entry.modified || path === cssTarget) runPreview();
      pendingDialogFocus = tabs.activeButton() || cm.getInputField();
    }
  }
  async function saveModifiedTabs() {
    const targets = modifiedTabs();
    if (!targets.length) return true;
    if (!fs.isConnected()) throw Error('すべて保存するには書き込み可能な作品フォルダを接続してください。読み取り専用の場合は、各タブの「保存」でコピーをダウンロードしてください。');
    let count = 0;
    for (const entry of targets) {
      try {
        if (!await saveToFile(entry.binding !== fs.dirHandle, entry, true)) {
          notify(count + '件保存しました。' + entry.fileName + ' 以降の変更はタブに残っています。','warning');
          return false;
        }
        count++;
      } catch (error) {
        throw Error((count ? count + '件保存後、' : '') + entry.fileName + ' で保存を停止しました。' + errorMessage(error));
      }
    }
    notify('Macに ' + count + ' 件のファイルを保存しました。','success');
    return true;
  }
  async function allowProjectChange(disconnecting = false) {
    if (!tabs) return true;
    autoSave();
    const pending = modifiedTabs();
    if (!pending.length) return true;
    const choice = await modal(disconnecting ? 'フォルダの接続を解除しますか？' : '作品フォルダを切り替えますか？', (body, button) => {
      textNode(body, '続けるとすべてのタブが閉じます。未保存のファイルは次のとおりです。');
      const list = document.createElement('ul'); body.append(list);
      for (const entry of pending) textNode(list, entry.fileName, 'li');
      if (fs.isConnected()) button('すべて保存して続ける', 'save');
      else textNode(body, '変更を残すには、キャンセルして各タブの「保存」でコピーをダウンロードしてください。');
      button('保存せずに続ける', 'discard');
      button('キャンセル', 'cancel');
    });
    return choice === 'discard' || (choice === 'save' && await saveModifiedTabs());
  }
  async function loadFile(path, fragment = '') {
    if (tabs?.files.has(path)) return activateTab(path, fragment);
    let value = await fs.readFile(path); // 読取失敗は現在の文書に触れない。
    const hadChanges = !tabs && dirty();
    if (!tabs && !await allowReplace()) return;
    // 同じファイルを「保存して開く」場合、確認前に読んだ旧内容で戻さない。
    // 再読取に失敗しても、保存した現在の文書をそのまま保持する。
    if (hadChanges) value = await fs.readFile(path);
    autoSave();
    replaceDocument(value, path, {binding:fs.isConnected() ? fs.dirHandle : null,
      openedFrom:fs.isConnected() ? fs.dirHandle : null, diskContent:value, hasWork:true, fragment});
    if (editorMode === 'lesson' && Practice.taskForFile(path)) setLesson(doc.lessonId, Practice.taskForFile(path));
    setPane('center');
  }
  async function fileList() {
    if (editorMode !== 'lesson') {
      setPane(editorMode === 'final' && !doc && !fs.getFileList().some(editable) ? 'center' : 'left');
      renderFinalTree();
      return;
    }
    const files = fs.getFileList();
    const selected = await modal(fs.isConnected() ? '実習フォルダ内のファイル' : '読み込んだファイル', (body, button, finish) => {
      textNode(body, fs.isConnected() ? fs.getDirectoryName() + '：開くファイルを選んでください。' : '読み込んだファイルから選んでください。');
      if (!files.length) textNode(body, '開けるファイルがありません。Finderで実習ファイルを移動し、もう一度「開く」を押してください。フォルダの変更は「設定」から行えます。');
      for (const path of files) {
        if (editable(path)) {
          const item = document.createElement('button'); item.type = 'button'; item.className = 'file-entry btn';
          item.textContent = path; item.addEventListener('click', () => finish(path)); body.append(item);
        } else textNode(body, path + '（表示用の素材）');
      }
      button('閉じる', 'cancel');
    });
    if (selected && selected !== 'cancel') await loadFile(selected);
  }
  function folderFinderGuide(event) {
    const name = fs.getDirectoryName();
    if (!name || event.currentTarget.hidden) return;
    event.currentTarget.focus({preventScroll:true});
    return exclusive(() => modal('Finderで開く方法', (body,button) => {
      const steps = textNode(body,'','ol');
      textNode(steps,'DockのFinder（青と白の顔）をクリックします。','li');
      textNode(steps,'「書類」に作った場合は、⇧⌘O（Shift＋Command＋O）で「書類」を開きます。別の場所に作った場合は、その場所を開きます。','li');
      if (editorMode === 'final' && name === 'HTML最終課題') {
        textNode(steps,'「HTML実習」の中に作った場合は、先に「HTML実習」を開きます。','li');
      }
      textNode(steps,'「' + name + '」フォルダをダブルクリックします。','li');
      textNode(body,'サイドバーに登録する','h3');
      const sidebar = textNode(body,'','ol');
      textNode(sidebar,'フォルダを開いたら、⌘↑（Command＋上矢印）で1つ上のフォルダに戻ります。','li');
      textNode(sidebar,'「' + name + '」のフォルダアイコンを、Finder左側のサイドバーの「よく使う項目」へドラッグします。項目の間に線が出たら離します。','li');
      textNode(body,'次回からはサイドバーのフォルダ名をワンクリックで開けます。登録してもフォルダの保存場所は変わりません。');
      button('閉じる','close');
    }));
  }
  function renderFinalTree() {
    const root = $('finalFileTree'), final = editorMode === 'final', source = fs.dirHandle || fs;
    const current = final && inCurrentFolder() ? doc.fileName : '';
    const files = fs.getFileList(), directories = final ? fs.directoryPaths : [];
    const signature = JSON.stringify([fs.getDirectoryName(),directories,files]);
    const sameSource = treeState.source === source;
    if (!sameSource || treeState.signature !== signature) {
      if (!sameSource) cssTarget = '';
      const expanded = new Map();
      if (final && sameSource) {
        for (const group of root.querySelectorAll('details')) expanded.set(group.dataset.folder,group.open);
      }
      root.replaceChildren();
      buildFileList(root, files, directories, expanded, final);
    } else if (treeState.current === current && treeState.busy === busy) return;
    for (const button of root.querySelectorAll('button')) {
      button.disabled = busy;
      if (!final) continue;
      if (button.dataset.path === current) {
        button.setAttribute('aria-current','true');
        // 折りたたんだ子フォルダに新しく保存したときだけ、その枝を開く。
        if (current !== treeState.current) {
          for (let group = button.closest('details'); group; group = group.parentElement.closest('details')) group.open = true;
        }
      } else button.removeAttribute('aria-current');
    }
    treeState = {source,signature,current,busy};
  }
  function buildFileList(root, files, directories, expanded, final) {
    function row(parent, name, tag, icon) {
      if (!final) return textNode(parent, (icon === 'open' ? '📁 ' : '') + name, tag);
      const node = textNode(parent,'',tag);
      node.className = 'tree-row';
      if (icon === 'open' || icon === 'file') {
        const svg = window.JohoIcons?.create(icon,{size:18});
        if (svg) node.append(svg);
      } else {
        const glyph = textNode(node,'','span');
        glyph.className = 'file-glyph glyph-' + icon;
        glyph.setAttribute('aria-hidden','true');
      }
      textNode(node,name,'span');
      return node;
    }
    function childList(parent) {
      const list = textNode(parent,'','ul');
      list.className = 'project-tree';
      return list;
    }
    let top = root;
    if (final) {
      if (!fs.getDirectoryName()) return;
      top = childList(root);
    }
    const folders = new Map([['',top]]);
    const parentPath = path => path.slice(0, Math.max(0,path.lastIndexOf('/')));
    const baseName = path => path.slice(path.lastIndexOf('/') + 1);
    function listFor(path) {
      if (folders.has(path)) return folders.get(path);
      const parent = listFor(parentPath(path));
      const item = parent === root ? root : textNode(parent,'','li');
      const group = textNode(item,'','details');
      group.dataset.folder = path;
      const images = final && baseName(path).toLowerCase() === 'images';
      group.open = expanded.get(path) ?? !images;
      const summary = row(group,baseName(path),'summary','open');
      if (images) {
        const count = files.filter(file => file.startsWith(path + '/')).length;
        textNode(summary,'(' + count + ')','span').className = 'file-count';
      }
      const list = childList(group);
      folders.set(path,list);
      return list;
    }
    if (final) {
      // 読取専用のフォルダ選択では、ファイルの相対パスから親を補う。
      const paths = new Set(directories);
      for (const path of files) if (path.includes('/')) paths.add(parentPath(path));
      const byName = new Intl.Collator('ja',{numeric:true}).compare;
      files.sort(byName);
      for (const path of files.filter(path => !path.includes('/') && editable(path))) addFile(path);
      for (const path of [...paths].sort(byName)) listFor(path);
    }
    function addFile(path) {
      const parent = listFor(parentPath(path));
      const item = textNode(parent,'',parent === root ? 'div' : 'li');
      const image = final && isImage(path);
      const icon = image ? 'image' : isHtml(path) ? 'html' : editable(path) ? 'css' : 'file';
      const label = row(item,baseName(path),editable(path) || image ? 'button' : 'span',icon);
      if (editable(path) || image) {
        label.type = 'button';
        if (final) label.dataset.path = path;
        else label.className = 'btn';
        if (image) {
          label.setAttribute('aria-pressed','false');
          label.dataset.tip = '画像とサイズをプレビューします。編集中のファイルは変わりません。';
          label.addEventListener('click', () => showImage(path));
        } else label.addEventListener('click', () => exclusive(() => loadFile(path)));
      }
    }
    for (const path of files) if (!final || path.includes('/') || !editable(path)) addFile(path);
    if (!top.childElementCount) {
      textNode(top,'このフォルダにはファイルがありません。新しいHTML・CSSを作成するか、Finderでファイルを用意してください。',final ? 'li' : 'p');
    }
    if (final) for (const list of folders.values()) {
      if (!list.childElementCount) textNode(list,'空のフォルダ','li').className = 'tree-empty';
    }
  }
  function lessonPicker(event) {
    event?.currentTarget?.focus();
    return exclusive(() => modal('実習を選んで開く', (body,button) => {
      textNode(body,'教材と実習用のエディタを別タブで開きます。このタブの編集内容はそのままです。');
      const routes = window.HtmlEditorRouting.create(Modes.link(location.href,'free'));
      for (const lesson of catalog) {
        const link = textNode(body,lesson.title,'a');
        link.className = 'btn file-entry'; link.href = routes.editorUrl({lessonId:lesson.id});
        link.target = '_blank'; link.rel = 'noopener noreferrer';
      }
      button('閉じる','close');
    }));
  }
  function assignmentDocument(event) {
    event?.currentTarget?.focus();
    if (editorMode !== 'final') return;
    return exclusive(() => modal('最終課題の要項', (body,button) => {
      const urls = Modes.documentUrls(window.HTML_FINAL_PROJECT_CONFIG?.documentUrl);
      if (!urls) { textNode(body,'要項のリンクを準備しています。授業担当者の案内を確認してください。'); button('閉じる','close'); return; }
      const link = textNode(body,'別タブで開く','a'); link.className = 'btn';
      link.href = urls.open; link.target = '_blank'; link.rel = 'noopener noreferrer';
      const frame = document.createElement('iframe'); frame.title = '最終課題の要項（Googleドキュメント）';
      frame.className = 'assignment-document'; frame.referrerPolicy = 'no-referrer';
      const help = window.HtmlEditorDownload.loginHelp(body, () => {
        frame.src = urls.frame;
        help.say('要項だけを開き直しました。編集内容はそのままです。');
      }, 'assignment');
      textNode(body,'表示がうまくいかない場合は「別タブで開く」を使ってください。');
      frame.src = urls.frame;
      body.append(frame);
      button('閉じる','close');
    }));
  }
  function getFinalTemplate(event) {
    event.currentTarget.focus();
    if (editorMode !== 'final' || !finalTemplate || busy || $('actionDialog').open) return;
    const name = 'index.html';
    if (tabs?.files.has(name) && !fs.fileEntries.has(name)) {
      notify('index.html がタブで開いています。開いている内容を確認してください。','warning');
      return;
    }
    if (!fs.isSupported()) {
      download(finalTemplate, name, 'ダウンロードを開始しました。Finderで index.html を「書類／HTML最終課題」へ移動し、フォルダを読み込み直してください。同名ファイルがある場合は、すでにあるファイルを使ってください。');
      return;
    }
    if (!fs.isConnected()) {
      $('connectFolderBtn').focus();
      notify('先に上のボタンから「HTML最終課題」フォルダを接続してください。','warning');
      return;
    }
    return exclusive(async () => {
      const directory = await fs.requireWritePermission();
      try {
        await fs.writeNewFile(name, finalTemplate, directory);
      } catch (error) {
        if (error.name !== 'FileExistsError') throw error;
        if (!fs.getFileList().includes(name)) await fs.scanDirectory();
        setPane('left');
        const existing = fs.getFileList().find(path => path.toLowerCase() === name);
        notify(existing ? '作品フォルダに ' + existing + ' があります。一覧から開いてください。' :
          '同名の項目があります。Finderで作品フォルダを確認してください。','warning');
        return;
      }
      setPane('left');
      notify('作品フォルダに index.html を保存しました。一覧から開いてください。','success');
    });
  }
  function newProjectFile(event) {
    event?.currentTarget?.focus();
    if (editorMode === 'lesson') return;
    return exclusive(async () => {
      let name;
      const choice = await modal('新しいHTML・CSSを作成', (body,button) => {
        const label = textNode(body,'ファイル名','label'), input = document.createElement('input');
        input.id = 'newFileName'; input.type = 'text'; input.value = fs.getFileList().includes('index.html') || tabs?.files.has('index.html') ? '' : 'index.html';
        input.autocomplete = 'off'; input.spellcheck = false; label.htmlFor = input.id; body.append(input);
        textNode(body,'.html または .css の名前を付けます。新しいフォルダはFinderで作成してください。作成後に「保存」でMacへ保存します。');
        button('作成する','create', async () => {
          name = Modes.fileName(input.value);
          if (!name) throw Error('HTML・CSSの相対ファイル名を確認してください。');
          if (fs.getFileList().includes(name) || tabs?.files.has(name)) throw Error('同名のファイルがあります。一覧またはタブから開いてください。');
        });
        button('キャンセル','cancel');
      });
      if (choice !== 'create' || (!tabs && !await allowReplace())) return;
      autoSave();
      replaceDocument(Modes.initialSource(name),name,{restored:true,hasWork:true,message:'新しいファイルを作成しました。「保存」でMacへ保存してください。'});
      setPane('center');
    });
  }
  async function useFinalChildFolder() {
    if (editorMode !== 'final') return;
    return exclusive(async () => {
      if (!fs.isSupported()) throw Error('この操作にはフォルダ接続に対応したChromeを使ってください。');
      const changing = fs.isConnected() || fs.readOnly;
      if (changing && !await allowProjectChange()) return;
      const memory = window.HtmlEditorFolderMemory.create(indexedDB,{mode:'lesson'});
      const parent = await memory.load();
      if (!parent) throw Error('実習フォルダの接続先が記憶されていません。「フォルダを接続」から作品フォルダを選んでください。');
      if (!await fs.reconnectDirectory(parent,{requestPermission:true,childName:'HTML最終課題'})) throw Error('作品フォルダの利用許可を確認してください。');
      if (changing) clearProjectTabs();
      rememberedFolder = fs.dirHandle;
      try { await folderMemory?.save(rememberedFolder); folderMemoryIssue = ''; }
      catch { folderMemoryIssue = '今回は接続できましたが、記憶できませんでした。'; }
      if (doc) { doc.binding = null; doc.openedFrom = null; doc.verifiedSave = null; }
      displayState(); runPreview(); notify('実習フォルダ内の「HTML最終課題」を接続しました。','success');
    });
  }
  async function connectDirectory() {
      const changing = tabs && (fs.isConnected() || fs.readOnly);
      if (changing && !await allowProjectChange()) return false;
      await fs.openDirectory();
      if (changing) clearProjectTabs();
      rememberedFolder = fs.dirHandle;
      try {
        if (!folderMemory) throw Error('ブラウザの記憶領域を利用できません。');
        await folderMemory.save(rememberedFolder); folderMemoryIssue = '';
      } catch {
        folderMemoryIssue = 'フォルダの記憶に失敗しました。今回は使えますが、次回は再選択が必要な場合があります。';
        try { await folderMemory?.forget(); } catch { folderMemoryIssue += '以前の接続先が残っている可能性があります。'; }
      }
      if (doc) { doc.binding = null; doc.openedFrom = null; doc.verifiedSave = null; } // 同名ファイルが別フォルダにあっても自動上書きしない。
      displayState(); runPreview();
      notify(folderMemoryIssue || 'フォルダを接続・記憶しました。', folderMemoryIssue ? 'warning' : 'success');
  }
  async function openFolder() {
    if (!fs.isSupported()) { $('directoryInput').click(); return; }
    await exclusive(async () => {
      if (await connectDirectory() !== false) await fileList();
    });
  }
  function openSavedFile() {
    if (busy || $('actionDialog').open) return;
    if (editorMode === 'final') {
      if (!fs.getDirectoryName()) return rememberedFolder ? reconnectFolder(true) : openFolder();
      setPane('left');
      const tree = $('finalFileTree');
      (tree.querySelector('button[aria-current]') || tree.querySelector('button') || $('newProjectFileBtn')).focus();
      return;
    }
    if (!fs.isConnected() || typeof window.showOpenFilePicker !== 'function') {
      $('fileInput').click(); return;
    }
    return exclusive(async () => {
      const folder = fs.dirHandle;
      const [handle] = await window.showOpenFilePicker({
        multiple:false, startIn:folder, excludeAcceptAllOption:true,
        types:[{description:'HTML・CSSの実習ファイル', accept:{'text/html':['.html','.htm'], 'text/css':['.css']}}]
      });
      if (!handle) return;
      const relative = await folder.resolve(handle);
      if (!relative?.length) throw Error('接続した実習フォルダの外にあるファイルです。「設定」でフォルダを変更するか、実習フォルダ内のファイルを選んでください。編集中の内容は保持しています。');
      if (fs.dirHandle !== folder) throw Error('接続先が変わりました。もう一度ファイルを選んでください。');
      await fs.scanDirectory();
      await loadFile(relative.join('/'));
    });
  }
  function reconnectFolder(openList = false) {
    return exclusive(async () => {
      if (!rememberedFolder) return;
      const changing = tabs && (fs.isConnected() || fs.readOnly);
      if (changing && !await allowProjectChange()) return;
      if (!await fs.reconnectDirectory(rememberedFolder, {requestPermission:true})) {
        notify('フォルダの利用が許可されませんでした。内容は保持しています。「設定」から選び直すこともできます。', 'warning'); return;
      }
      if (changing) clearProjectTabs();
      if (doc) { doc.binding = null; doc.openedFrom = null; doc.verifiedSave = null; }
      displayState(); runPreview();
      notify('前回のフォルダへ再接続しました。', 'success');
      if (openList) await fileList();
    });
  }
  function restoreFolderConnection() {
    return exclusive(async () => {
      if (!folderMemory || !fs.isSupported()) return;
      try {
        rememberedFolder = await folderMemory.load();
        if (rememberedFolder) await fs.reconnectDirectory(rememberedFolder); // 起動時に許可を要求しない。
      } catch (error) {
        folderMemoryIssue = error.name === 'TimeoutError' ?
          '前回のフォルダが応答しなかったため、自動接続を中止しました。「設定」から接続先を変更・解除できます。' :
          '前回のフォルダに自動接続できませんでした。「設定」から再接続・選び直しができます。';
        notify(folderMemoryIssue, 'warning');
      }
      // 接続先だけを復元する。編集中のファイル・ブラウザの控えは開かない。
    });
  }
  async function importSelection(input, directory) {
    const files = [...input.files]; input.value = '';
    if (!files.length) return;
    await exclusive(async () => {
      const staged = new window.HtmlFileSystem({includeHidden:editorMode === 'final'});
      try {
        await staged.importFiles(files, {directory});
        if (tabs && !await allowProjectChange()) { staged.disconnect(); return; }
        const editingFiles = staged.getFileList().filter(editable);
        if (!directory && editingFiles.length === 1) {
          const path = editingFiles[0], value = await staged.readFile(path);
          const mayBeSame = dirty() && fs.isConnected() && (value === doc.diskContent ||
            path.split('/').pop().normalize().toLowerCase() === doc.fileName.split('/').pop().normalize().toLowerCase());
          if (!tabs && !await allowReplace()) { staged.disconnect(); return; }
          // Fileは保存前の内容で、ハンドルから同一性や最新の内容を確認できない。
          if (mayBeSame && !dirty()) {
            staged.disconnect();
            runPreview();
            notify('Macに保存した最新版を表示しています。別のファイルを開く場合はもう一度選んでください。');
            return;
          }
          autoSave(); clearProjectTabs(); fs.disconnect(); fs = staged; preview.fs = fs;
          replaceDocument(value, path, {hasWork:true, message:'読み取り専用で開きました。Macへの保存はダウンロードを使います。'});
          if (editorMode === 'lesson' && Practice.taskForFile(path)) setLesson(doc.lessonId, Practice.taskForFile(path));
          setPane('center');
        } else {
          clearProjectTabs();
          fs.disconnect(); fs = staged; preview.fs = fs;
          if (doc) { doc.binding = null; doc.openedFrom = null; doc.verifiedSave = null; }
          displayState(); runPreview(); await fileList();
        }
      } catch (error) { if (fs !== staged) staged.disconnect(); throw error; }
    });
  }
  async function saveToFile(explicit = false, target = doc, batch = false) {
    if (!target) return false;
    target.verifiedSave = null; // 取消・権限喪失・書込失敗を以前の成功で隠さない。
    if (!fs.isConnected()) throw Error('書き込み可能なフォルダを接続してください。このブラウザではダウンロードで保存することもできます。');
    if (target.binding !== fs.dirHandle && !explicit) throw Error('保存先を確認できません。「開く」から開き直すか、保存先フォルダを確認してください。');
    const saved = {docId:target.docId, fileName:target.fileName, content:tabValue(target), binding:fs.dirHandle,
      diskContent:target.diskContent, bound:target.binding === fs.dirHandle};
    if (target.issuedPrefix && !saved.content.startsWith(target.issuedPrefix)) {
      throw Error('配付情報が変わったため、上書き保存を中止しました。「設定」から編集中のファイルのコピーをダウンロードし、授業担当者に相談してください。');
    }
    const exists = fs.fileEntries.has(saved.fileName);
    // 利用者の確認待ちで他タブをロックしない。確認した内容が変わったら保存を止める。
    if (explicit && !saved.bound) {
      saved.diskContent = exists ? await fs.readFile(saved.fileName, {activate:false}) : null;
      const yes = await modal('保存先を確認', (body, button) => {
        textNode(body, fs.getDirectoryName() + '/' + saved.fileName);
        textNode(body, exists ? '同名ファイルがあります。内容を上書きします。' : 'この場所にファイルを作成します。');
        button(exists ? '上書き保存する' : '保存する', 'save');
        button('キャンセル', 'cancel');
      });
      if (yes !== 'save') return false;
    }
    await fs.withWriteLock(async () => {
      const current = () => (target === doc || tabs?.files.get(saved.fileName) === target) &&
        target.docId === saved.docId && tabValue(target) === saved.content && fs.dirHandle === saved.binding;
      if (!current()) throw Error('内容または保存先が変わりました。もう一度保存してください。');
      if (saved.bound || exists) {
        if (await fs.readFile(saved.fileName, {activate:false}) !== saved.diskContent) {
          throw Error('Mac上のファイルが別の操作で変更されています。上書きせず、編集中の内容をダウンロードして比較してください。');
        }
      } else if (await fs.hasFile(saved.fileName, saved.binding, {nested:editorMode !== 'lesson'}) && !fs.hasNewFileAttempt?.(saved.fileName,saved.content,saved.binding)) {
        throw Error('保存の確認後に同名ファイルが作成されました。上書きせず、' + (editorMode === 'final' ? 'ファイル一覧' : '「開く」') + 'から確認してください。');
      }
      if (!current()) throw Error('内容または保存先が変わりました。もう一度保存してください。');
      if (!saved.bound && !exists) await fs.writeNewFile(saved.fileName,saved.content,saved.binding,{nested:editorMode !== 'lesson',locked:true});
      else await fs.writeFile(saved.fileName, saved.content, {createParents:editorMode === 'lesson'});
      if (!current()) throw Error('内容または保存先が変わりました。保存内容を確認してください。');
      target.binding = saved.binding; target.diskContent = saved.content; target.savedContent = saved.content; target.hasWork = true;
      target.verifiedSave = {directory:saved.binding, content:saved.content}; // close後の読戻しまでロック内で確認済み。
    });
    target.saveMessage = 'Macのファイルに保存しました：' + saved.fileName;
    target.modified = false;
    if (target === doc) rememberFinalFile();
    displayState();
    if (!batch) notify(target.saveMessage, 'success');
    try {
      if (!recovery) throw Error('保存領域を利用できません。');
      recovery.save({...snapshot('manual', 'file', target), content:saved.content});
      target.backupFailed = false;
      recoverySaved('ファイル保存時の控え：' + new Date().toLocaleTimeString('ja-JP'));
    } catch (error) { target.backupFailed = true; recoveryFailed('Macへ保存できましたが、復旧用の控えは保存できませんでした。Macのファイルは保持されています。', error); }
    return tabValue(target) === saved.content;
  }
  function save() {
    return exclusive(async () => {
      if (!doc) return;
      if (fs.isConnected()) await saveToFile(doc.binding !== fs.dirHandle);
      else await modal('上書き保存できません', (body, button) => {
        textNode(body, 'フォルダ未接続、または読み取り専用で開いています。上書き保存するには「設定」で保存先フォルダを接続してください。編集中の内容は保持しています。');
        textNode(body, 'このままコピーをダウンロードすることもできます。元のファイルへの上書き保存ではないため、Finderで保存先・ファイル名・内容を確認してください。');
        button('コピーをダウンロード', 'download', () => { download(); });
        button('閉じる', 'close');
      });
      runPreview();
    });
  }
  function download(text = content(), name = doc?.fileName, message = 'ダウンロードを開始しました。保存先とファイル名を確認してください。') {
    if (!name) return;
    const blob = new Blob([text], {type:/\.css$/i.test(name) ? 'text/css;charset=utf-8' : 'text/html;charset=utf-8'});
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = name.split('/').pop(); document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    notify(message);
  }
  async function restore() {
    if (tabs) autoSave();
    let result;
    try {
      if (!recovery) throw Error('ブラウザの保存領域を利用できません。');
      result = recovery.list();
      result = {...result,items:result.items.filter(item=>item.mode === editorMode)};
    } catch (error) { $('recoveryState').textContent = errorMessage(error); notify(errorMessage(error), 'error'); return; }
    const choice = await modal('復旧候補', (body, button, finish) => {
      textNode(body, '日時とファイル名を確認して選んでください。選ぶと編集画面に取り出しますが、Macのファイルは上書きしません。選ばなかった控えも削除しません。');
      textNode(body, '自動保存は編集を止めた後の控え、ファイル保存時の控えは保存成功時の内容です。画像・フォルダ一式や編集履歴すべてのバックアップではありません。');
      textNode(body, $('recoveryState').textContent);
      if (!result.items.length) textNode(body, '復元できる控えがありません。');
      if (result.errors.length) textNode(body, '読み取れない控えが ' + result.errors.length + ' 件あります。元データは保持しています。');
      const list = document.createElement('div'); list.className = 'recovery-list'; body.append(list);
      result.items.forEach(item => {
        const label = (item.kind === 'auto' ? '自動保存' : 'ファイル保存時') + ' / ' + item.fileName + ' / ' +
          new Date(item.savedAt).toLocaleString('ja-JP') + (item.destination === 'file' ? ' / ファイル保存時の控え' : '');
        const node = textNode(list, label, 'button'); node.type = 'button'; node.className = 'btn file-entry';
        node.addEventListener('click', () => finish(item));
      });
      button('キャンセル', 'cancel');
    });
    if (!choice || choice === 'cancel') return;
    if (tabs ? !await allowCloseTab(tabs.files.get(choice.fileName), true) : !await allowReplace()) return;
    autoSave();
    replaceDocument(choice.content, choice.fileName, {lessonId:choice.lessonId, restored:true, hasWork:true,
      message:'控えから復旧しました。Macの保存先は再確認してください。'});
    if (editorMode === 'lesson') setLesson(doc.lessonId, Practice.taskForFile(choice.fileName) || '');
    setPane('center'); notify('控えを復旧しました。Macのファイルは変更していません。');
  }
  function finalSubmissionStatusLink(parent, href) {
    const receipt = textNode(parent, '提出状況を確認', 'a');
    receipt.className = 'btn'; receipt.href = href; receipt.target = '_blank'; receipt.rel = 'noopener noreferrer';
    return receipt;
  }
  async function confirmNewFinalSubmission(direct) {
    const since = direct.unconfirmedSince();
    if (!since) return true;
    const when = new Date(since).toLocaleString('ja-JP', {timeZone:'Asia/Tokyo'});
    const decision = await modal('前回の提出状況を確認', (body, button) => {
      textNode(body, `前回の送信（${when} 日本時間）の受付を確認できていません。先に提出状況で、今回の作品が受け付けられているか確認してください。`);
      textNode(body, '受付済みなら再提出は不要です。確認できない場合は教員に相談してください。');
      const link = finalSubmissionStatusLink(body, direct.statusUrl);
      const proceed = button('確認したので提出フォームへ', 'checked');
      proceed.disabled = true;
      link.addEventListener('click', () => { proceed.disabled = false; }, {once:true});
      button('閉じる', 'close');
    });
    if (decision !== 'checked') return false;
    direct.clearUnconfirmed();
    return true;
  }
  async function submitFinal() {
    const direct = window.HtmlFinalDirect;
    if (!direct?.available()) return;
    await exclusive(async () => {
      if (!await confirmNewFinalSubmission(direct)) return;
      if (!inCurrentFolder()) throw Error('作品フォルダを開き、フォルダ内の index.html を開いてから提出してください。');
      if (dirty() || modifiedTabs().length) throw Error('未保存の変更があります。作品フォルダへ保存してから提出してください。');
      const snapshot = await window.HtmlFinalProject.capture(fs);
      const dialog = $('actionDialog');
      let connection, phase = 'connecting', draft = false, embedded = true, startEmbedded;
      const inFlight = () => phase === 'preparing' || phase === 'submitting';
      function protectFormOnUnload(event) {
        event.preventDefault();
        event.returnValue = '';
      }
      function syncUnloadProtection() {
        if (inFlight() || phase === 'unknown' || (draft && phase !== 'accepted')) {
          window.addEventListener('beforeunload', protectFormOnUnload);
        } else window.removeEventListener('beforeunload', protectFormOnUnload);
      }
      const confirmLeave = () => {
        if (inFlight()) return false;
        if (phase === 'unknown') return window.confirm('まだ受付を確認できません。閉じた後は、再提出せず提出状況で確認してください。閉じますか？');
        return !draft || phase === 'accepted' || window.confirm('フォームに入力した内容はまだ送信されていません。入力を破棄しますか？');
      };
      dialog.classList.add('final-direct-open');
      try {
        await modal('HTML最終課題の提出', (body, button) => {
          const status = textNode(body, '提出フォームを読み込んでいます…');
          status.className = 'final-direct-status';
          status.setAttribute('role', 'status');
          const details = textNode(body, '', 'details');
          details.className = 'final-direct-details';
          textNode(details, `${snapshot.name} ／ ${snapshot.count}ファイル ／ ${snapshot.blob.size.toLocaleString('ja-JP')} バイト`, 'summary');
          const list = textNode(details, '', 'ul');
          for (const file of snapshot.files) textNode(list, file.path, 'li');
          const frame = document.createElement('iframe');
          frame.className = 'final-direct-frame';
          frame.title = 'HTML最終課題の提出フォーム';
          frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
          frame.referrerPolicy = 'no-referrer';
          frame.hidden = true;
          body.append(frame);

          const fallback = textNode($('actionButtons'), '', 'div');
          fallback.className = 'final-direct-actions';
          const separate = textNode(fallback, '別タブで提出', 'button');
          separate.className = 'btn'; separate.type = 'button';
          const save = textNode(fallback, 'ZIPを保存', 'button');
          save.className = 'btn'; save.type = 'button';
          const manual = textNode(fallback, 'フォームで手動添付', 'a');
          manual.className = 'btn'; manual.href = direct.manualUrl; manual.target = '_blank'; manual.rel = 'noopener noreferrer';
          const receipt = finalSubmissionStatusLink($('actionButtons'), direct.statusUrl);
          receipt.hidden = true;
          save.addEventListener('click', () => {
            const url = URL.createObjectURL(snapshot.blob), link = document.createElement('a');
            link.href = url; link.download = snapshot.name; body.append(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          });
          function update(next, message) {
            if (next === 'draft') { draft = true; syncUnloadProtection(); return; }
            phase = next;
            status.textContent = message;
            if (embedded && ['attached', 'unavailable'].includes(next)) frame.hidden = false;
            fallback.hidden = inFlight() || next === 'unknown' || next === 'accepted' || (!embedded && ['connecting','attached'].includes(next));
            closeButton.disabled = inFlight();
            receipt.hidden = next !== 'unknown';
            if (next === 'accepted') { draft = false; notify(message); status.focus(); }
            syncUnloadProtection();
          }
          status.tabIndex = -1;
          const closeButton = button('閉じる', 'close');
          startEmbedded = () => {
            try {
              connection = direct.open(snapshot, update, frame);
            } catch (error) { update('error', errorMessage(error)); }
            closeButton.focus();
          };
          separate.addEventListener('click', () => {
            if (!confirmLeave()) return;
            try {
              const popup = direct.open(snapshot, update);
              connection?.close();
              connection = popup;
              draft = false;
              embedded = false;
              frame.remove();
              update('connecting', '別タブの提出フォームに接続しています…');
              status.focus();
            } catch (error) {
              // Keep the existing frame and its draft if the browser blocked the popup.
              $('actionError').textContent = errorMessage(error);
              $('actionError').hidden = false;
            }
          });
          manual.addEventListener('click', event => {
            if (draft && !window.confirm('入力内容は別タブへ引き継がれません。同じ作品を両方のフォームで送信しないでください。手動添付のフォームを開きますか？')) event.preventDefault();
          });
        }, {canClose:confirmLeave, onShown:() => startEmbedded()});
      } finally {
        window.removeEventListener('beforeunload', protectFormOnUnload);
        connection?.close();
        $('actionBody').querySelector('iframe.final-direct-frame')?.remove();
        dialog.classList.remove('final-direct-open');
      }
    });
  }
  async function submit() {
    if (editorMode === 'final') return submitFinal();
    if (editorMode !== 'lesson') return;
    await exclusive(async () => {
      const state = submissionState();
      if (!state.ready) { notify(state.message, 'warning'); return; }
      const receipt = Practice.submission(window.pages, doc.fileName, content(), window.htmlPracticeLinks);
      const fixed = {docId:doc.docId, source:content(), fileName:doc.fileName, url:receipt.url};
      let hintSnapshot = HintUsage.missing('unavailable');
      try { if (hintUsage) hintSnapshot = hintUsage.snapshot(); } catch { /* 提出自体は継続 */ }
      let savedToFile = false;
      if (doc.binding && doc.binding === fs.dirHandle) {
        savedToFile = await saveToFile();
        if (!savedToFile) return;
      }
      try {
      await modal('実習ファイルの提出', (body, button, finish) => {
        function unchanged() {
          try {
            const preparation = preparationState();
            return (!preparation.active || preparation.ready) && catalogState() === 'ready' && doc.docId === fixed.docId && doc.fileName === fixed.fileName && content() === fixed.source &&
              Practice.submission(window.pages, doc.fileName, content(), window.htmlPracticeLinks).url === fixed.url;
          } catch { return false; }
        }
        function openForm() {
          submissionPanel = window.HtmlEditorSubmission.create({container:body, dialog:$('actionDialog'),
            url:fixed.url, targetId:receipt.proof.assignmentId, proof:receipt.proof, isCurrent:unchanged, requestClose:() => finish('close'),
            savedFile:savedToFile ? {fileName:receipt.proof.fileName, text:fixed.source, hintUsage:hintSnapshot} : null});
        }
        button('閉じる', 'close');
        // 接続先へ書込・読戻し確認済み。ダウンロード用の自己確認は重ねない。
        if (savedToFile) { openForm(); return; }
        textNode(body, receipt.fileName);
        textNode(body, 'まだ提出は完了していません。提出フォームでこの実習ファイルを選択して送信し、送信前の表と、送信後の受領を確認してください。');
        let downloaded = false;
        const down = textNode(body, '実習ファイルを保存する', 'button'); down.type = 'button'; down.className = 'btn'; down.id = 'submitDownload';
        if (!savedToFile) textNode(body, '通常は「ダウンロード」に保存されます。Finderで「書類／HTML実習」へ移動してください。同名の編集中ファイルを上書きせず、提出する最新版の名前と内容を確認します。');
        const label = document.createElement('label'); label.className = 'confirm-download';
        const check = document.createElement('input'); check.type = 'checkbox'; check.id = 'downloadConfirmed';
        label.append(check, document.createTextNode('保存したファイル名と保存先を確認しました。')); body.append(label);
        if (preparationState().active) { down.hidden = true; label.hidden = true; } // 導入課題は自己申告のダウンロード確認で代替しない。
        const link = textNode(body, '提出画面を開く', 'a'); link.className = 'btn primary'; link.id = 'submissionLink';
        link.href = fixed.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.hidden = !savedToFile;
        if (savedToFile) textNode(body, 'Macのファイルへの保存を確認しました。');
        down.addEventListener('click', () => {
          if (!unchanged()) { notify('内容または提出先が変わりました。確認画面を閉じて、もう一度提出を準備してください。', 'warning'); return; }
          download(fixed.source, fixed.fileName); downloaded = true; check.checked = false; link.hidden = !savedToFile;
        });
        check.addEventListener('change', () => { link.hidden = !savedToFile && !(downloaded && check.checked); });
        link.addEventListener('click', event => {
          if (!unchanged() || !(savedToFile || downloaded && check.checked)) {
            event.preventDefault(); link.hidden = true;
            $('actionError').textContent = '内容または提出先が変わりました。確認画面を閉じて保存し直してください。'; $('actionError').hidden = false;
            return;
          }
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openForm();
        });
      }, {canClose:() => !submissionPanel || submissionPanel.canClose()});
      } finally { submissionPanel?.dispose(); submissionPanel = null; }
    });
    // exclusive中は提出ボタンがdisabledなので、解除後にフォーカスを戻す。
    if (!$('actionDialog').open) $('submitBtn').focus();
  }
  function setFileDrawer(open) {
    const backdrop = $('fileDrawerBackdrop');
    if (open === !backdrop.hidden) return;
    backdrop.hidden = !open;
    $('fileDrawerBtn').setAttribute('aria-expanded', String(open));
    $('workspace').inert = open;
    positionNotice();
    if (open) $('projectPanelTitle').focus({preventScroll:true});
    else if (document.body.dataset.layout === 'split') $('fileDrawerBtn').focus({preventScroll:true});
  }
  function setPane(name) {
    const layout = document.body.dataset.layout;
    if (layout === 'split') {
      setFileDrawer(name === 'left');
      if (name === 'left') return;
    }
    document.body.dataset.pane = name;
    document.querySelectorAll('[data-pane]').forEach(node => { if (node.tagName === 'BUTTON') node.setAttribute('aria-pressed', String(node.dataset.pane === name)); });
    // 狭い最終課題画面のタブ選択では、列に戻ったときの開閉状態を変更しない。
    if (name !== 'center' && !(editorMode === 'final' && layout === 'tabs')) paneLayout?.setCollapsed(name, false);
    requestAnimationFrame(() => cm.refresh());
  }
  function initSplitters() {
    let storage = null;
    if (editorMode === 'final') {
      $('fileDrawerBtn').addEventListener('click', () => setFileDrawer($('fileDrawerBackdrop').hidden));
      $('closeFileDrawerBtn').addEventListener('click', () => setFileDrawer(false));
      $('fileDrawerBackdrop').addEventListener('click', () => setFileDrawer(false));
    }
    try { storage = window.localStorage; } catch { /* 記憶できなくても列の操作は利用できる。 */ }
    const layoutStorage = storage && editorMode !== 'lesson' ? {getItem:key=>storage.getItem(key+'.'+editorMode),setItem:(key,value)=>storage.setItem(key+'.'+editorMode,value),removeItem:key=>storage.removeItem(key+'.'+editorMode)} : storage;
    paneLayout = window.HtmlEditorLayout.mount({document, window, storage:layoutStorage,
      initialLeftWidth:editorMode === 'final' ? 250 : 0, leftLabel:editorMode === 'lesson' ? '解説' : 'ファイル一覧',
      onLayoutChange:() => setFileDrawer(false),
      onChange:() => { cm.refresh(); positionNotice(); },
      onStorageError:() => notify('列配置を記憶できませんでした。今回の表示・編集・保存は続けられます。', 'warning')});
  }
  function closeMenus(trigger = document.activeElement) {
    const owner = trigger?.closest('.menu-wrap[open]');
    document.querySelectorAll('.menu-wrap[open]').forEach(node => node.open = false);
    if (owner) owner.querySelector('summary').focus();
  }
  function disconnectFolder() {
    return exclusive(async () => {
      if (tabs && !await allowProjectChange(true)) return;
      if (folderMemory) await folderMemory.forget(); // 記憶の解除に失敗したら成功扱いせず、現状を保持。
      clearProjectTabs();
      rememberedFolder = null;
      folderMemoryIssue = folderMemory ? '' : 'この環境では記憶領域を使えません。今回の接続だけを解除しました。以前の記憶がある場合は削除できていません。';
      autoSave(); fs.disconnect(); if (doc) { doc.binding = null; doc.openedFrom = null; doc.verifiedSave = null; }
      displayState(); runPreview();
      notify(folderMemoryIssue || (tabs ? 'フォルダの接続と記憶を解除しました。' : 'フォルダの接続と記憶を解除しました。編集中の内容は保持しています。'), folderMemoryIssue ? 'warning' : 'info');
    });
  }
  function setupHelp() {
    const root = $('helpWindow'), opener = $('helpBtn');
    const helpMode = {lesson:'practice', final:'final'}[editorMode];
    const helpOptions = {
      title:'HTMLエディタの使い方', root, opener, isBusy:() => busy,
      returnToEditor:() => doc ? cm.focus() : $('practiceOpenBtn').focus(),
      bounds:() => ({top:$('toolbar').getBoundingClientRect().bottom + 8, bottom:innerHeight - 8})
    };
    if (helpMode && location.origin === 'https://joho.kaijo.ed.jp' && window.top === window &&
        $('helpDeskStyle')?.sheet && window.JohoToolHelpDesk?.create) {
      const about = root.querySelector('[data-help-topic="about"]');
      try {
        window.JohoToolHelpDesk.create({...helpOptions, appId:'htmleditor', mode:helpMode,
          appVersion:'0.11.4', guideRevision:helpMode === 'final' ? 12 : 3,
          storageKey:'joho.htmleditor.help.' + helpMode + '.v1',
          about, fallback:root.querySelector('[data-help-topic="' + (helpMode === 'final' ? 'intro' : 'save') + '"]'),
          createConsultation:window.HtmlEditorHelpConsultation?.create,
          bounds:() => document.documentElement.clientWidth <= 850
            ? {top:8, bottom:innerHeight - 8} : helpOptions.bounds(),
          returnToEditor:() => { setPane('center'); helpOptions.returnToEditor(); }});
        const credits = textNode(about, '使用ライブラリ：');
        for (const [label, href] of [['CodeMirror（MITライセンス）', 'vendor/LICENSE'], ['採点ライブラリのライセンス', 'grading/LICENSES.txt']]) {
          const link = textNode(credits, label, 'a');
          link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
          credits.append(document.createTextNode(' '));
        }
        document.addEventListener('keydown', event => {
          if (event.key !== '?' || event.defaultPrevented || event.isComposing || event.repeat ||
              event.metaKey || event.ctrlKey || event.altKey ||
              event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"]') ||
              busy || $('actionDialog').open) return;
          event.preventDefault();
          opener.click();
        });
        return;
      } catch { /* 埋め込みを準備できない場合は同梱ヘルプを使う。 */ }
    }
    try {
      if (!window.JohoToolHelp?.create) throw Error('help unavailable');
      window.JohoToolHelp.create({...helpOptions, storageKey:'joho.htmleditor.help.v1'});
    } catch {
      // 小窓の共通部品を取得できなくても、保存・復元の説明は読めるようにする。
      opener.addEventListener('click', event => {
        event.currentTarget.focus();
        exclusive(() => modal('HTMLエディタの使い方', (body, button) => {
          for (const section of root.querySelectorAll('[data-help-topic]')) {
            const copy = section.cloneNode(true); copy.hidden = false; body.append(copy);
          }
          button('閉じる', 'close');
        }));
      });
    }
  }
  function setupDisplay() {
    const api = window.siteDisplaySettings;
    if (api?.version === 1 && api.getState && api.setPreferences) {
      // 共有設定がまだない場合だけ、従来のエディタ専用表示値を引き継ぐ。
      try {
        const legacy = JSON.parse(localStorage.getItem('joho.htmleditor.ui.v1'));
        if (api.hasStoredPreferences?.() === false && legacy) {
          const patch = {};
          if (['auto','light','dark'].includes(legacy.theme)) patch.theme = legacy.theme === 'auto' ? 'system' : legacy.theme;
          if (['standard','large','largest'].includes(legacy.textSize)) patch.textScale = {standard:100,large:110,largest:120}[legacy.textSize];
          api.setPreferences(patch, {persist:false, source:'html-editor-legacy'});
        }
      } catch { /* 設定の記憶がなくても表示操作を利用できる。 */ }
      api.setContext({embeddedLesson:true});
      const apply = () => {
        const state = api.getState(), root = document.documentElement;
        const uiSize = 14 + (state.textScale - 100) * .2;
        root.dataset.editorDisplay = 'shared';
        root.style.setProperty('--ui-size', uiSize + 'px');
        root.style.setProperty('--ui-k', String(uiSize / 14));
        root.style.setProperty('--editor-code-line-height', state.lineSpacing === 'relaxed' ? '1.9' : '1.6');
        $('themeSelect').value = state.theme === 'system' ? 'auto' : state.theme;
        $('sizeSelect').value = state.textSize === 'xlarge' ? 'largest' : state.textSize;
        // 旧UIへのフォールバックにも、リセット後の古い設定を再適用しない。
        try {
          const legacy = JSON.stringify({theme:$('themeSelect').value, textSize:$('sizeSelect').value});
          if (localStorage.getItem('joho.htmleditor.ui.v1') !== legacy) localStorage.setItem('joho.htmleditor.ui.v1', legacy);
        } catch { /* 表示の変更だけを継続する。 */ }
        cm.refresh();
      };
      document.addEventListener('joho:display-settings-change', apply);
      $('themeSelect').addEventListener('change', event => api.setPreferences({theme:event.target.value === 'auto' ? 'system' : event.target.value}, {source:'ui'}));
      $('sizeSelect').addEventListener('change', event => api.setPreferences({textScale:{standard:100,large:110,largest:120}[event.target.value]}, {source:'ui'}));
      try {
        const panel = window.siteDisplaySettingsUI?.createPanel({idPrefix:'html-editor-display', controller:api});
        if (!panel) throw Error('display panel unavailable');
        $('editorDisplaySettings').append(panel.element);
        for (const [theme, icon] of [['system','theme-auto'],['light','theme-light'],['dark','theme-dark']]) {
          const svg = panel.element.querySelector('[data-value="' + theme + '"] svg');
          try { if (svg) window.JohoIcons?.apply(svg, icon); }
          catch { /* 教材サイト共通UIは変更せず、既存のテーマ操作を続ける。 */ }
        }
        $('editorDisplaySettings').hidden = false; $('legacyDisplaySettings').hidden = true;
      } catch {
        $('displayNotice').textContent = '表示パネルを読み込めませんでした。テーマと従来の文字サイズは変更できます。';
        $('displayNotice').hidden = false;
      }
      apply();
      return;
    }
    if (!window.JohoUI?.theme) throw Error('theme unavailable');
    window.JohoUI.theme({storageKey:'joho.htmleditor.ui.v1', themeSelect:$('themeSelect'), sizeSelect:$('sizeSelect'), onChange:() => cm.refresh()});
  }
  function showLessonExample({open, scrollX, scrollY}) {
    if (open && !expandedLesson) {
      const hiddenControls = ['workspace','paneNav','splitLeft'].map(id => ({node:$(id), inert:$(id).inert}));
      expandedLesson = {document:$('lessonIframe').contentDocument, hiddenControls};
      hiddenControls.forEach(({node}) => { node.inert = true; });
      document.body.classList.add('lesson-example-expanded');
      return;
    }
    if (!open && expandedLesson) {
      const previous = expandedLesson; expandedLesson = null;
      previous.hiddenControls.forEach(({node,inert}) => { node.inert = inert; });
      document.body.classList.remove('lesson-example-expanded');
      paneLayout?.refresh();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!expandedLesson && $('lessonIframe').contentDocument === previous.document && Number.isFinite(scrollX) && Number.isFinite(scrollY)) {
          $('lessonIframe').contentWindow.scrollTo(scrollX, scrollY);
        }
      }));
    }
  }
  function init() {
    editorMode = Modes.resolve(location.href);
    if (editorMode === 'lesson' && Modes.lessonLocation(location.href) !== location.href) history.replaceState(history.state,'',Modes.lessonLocation(location.href));
    if (editorMode === 'final' && !finalEnabled) throw Error('最終課題モードは準備中です。');
    selectedLesson = catalog.find(row=>row.id==='html12') || catalog[0];
    document.body.classList.remove('mode-lesson','mode-final','mode-free');
    document.body.classList.add('mode-' + editorMode);
    if (editorMode !== 'lesson') $('app').prepend($('editorHeader'));
    fs = new window.HtmlFileSystem({includeHidden:editorMode === 'final'});
    try { recovery = window.HtmlEditorRecovery.create(localStorage); } catch { recovery = null; }
    try { folderMemory = window.HtmlEditorFolderMemory.create(indexedDB,{mode:editorMode}); } catch { folderMemoryIssue = 'この環境ではフォルダを記憶できません。接続は今回のみ有効です。'; }
    preview = new window.HtmlPreview({iframe:$('previewIframe'), fs, onDiagnostics:receiveDiagnostics,
      readEditorPage:path => doc?.fileName === path ? content() : null,
      onLinkedPage:editorMode === 'final' ? path => {
        $('linkedFileName').textContent = path;
        $('previewNavigation').hidden = !path;
      } : null,
      onTitle:title => {
        const label = $('previewTitle');
        label.hidden = title === null || (!finalCss() && /\.css$/i.test(doc?.fileName || ''));
        label.textContent = label.hidden ? '' : title || 'タイトル未設定';
        label.dataset.tip = label.hidden ? '' : title ? 'HTMLのtitleタグ：' + title : 'HTMLのtitleタグがないか、中が空です。';
      },
      onNotice:message => { if (!finalCss() && /\.css$/i.test(doc?.fileName || '')) return; $('previewNotice').textContent = message; $('previewNotice').hidden = !message; }});
    cm = CodeMirror.fromTextArea($('codeEditor'), {
      mode:'htmlmixed', lineNumbers:true, gutters:['CodeMirror-linenumbers'], autoCloseTags:false, smartIndent:false, electricChars:false,
      indentUnit:2, tabSize:2, lineWrapping:true, readOnly:'nocursor',
      extraKeys:{Tab:editor => { if (doc && !busy) editor.replaceSelection('  ', 'end', '+input'); },
        Enter:editor => { if (doc && !busy) editor.replaceSelection('\n', 'end', '+input'); },
        'Cmd-S':save, 'Ctrl-S':save, 'Cmd-O':openSavedFile, 'Ctrl-O':openSavedFile,
        'Cmd-Enter':refreshPreview, 'Ctrl-Enter':refreshPreview}
    });
    window.HtmlEditorClipboard.install(cm, () => issuedMarker, notify);
    if (editorMode === 'final') {
      tabs = window.HtmlProjectTabs.create({
        activate:path => exclusive(() => activateTab(path)),
        close:path => exclusive(() => closeTab(path)),
        saveAll:() => exclusive(async () => {
          try { await saveModifiedTabs(); } finally { runPreview(); }
        })
      });
    }
    setupPaneHeaders();
    $('finalModeLink').href = Modes.link(location.href,'final');
    $('freeModeLink').href = Modes.link(location.href,'free');
    for (const id of ['finalModeLink','freeModeLink']) $(id).addEventListener('click',event=>closeMenus(event.currentTarget));
    $('lessonModeLink').addEventListener('click',event=>{ closeMenus(event.currentTarget); lessonPicker(); });
    $('lessonPickerBtn').addEventListener('click',event=>{ closeMenus(event.currentTarget); lessonPicker(); });
    $('assignmentDocBtn').addEventListener('click',assignmentDocument);
    $('finalTemplateBtn').addEventListener('click',getFinalTemplate);
    $('assignmentDocMenuBtn').addEventListener('click',event=>{ closeMenus(event.currentTarget); assignmentDocument(); });
    $('stepsModeLink').addEventListener('click',event=>{ closeMenus(event.currentTarget); $('practiceStepsBtn').click(); });
    $('newProjectFileBtn').addEventListener('click',newProjectFile);
    $('useFinalChildBtn').addEventListener('click',event=>{ closeMenus(event.currentTarget); useFinalChildFolder(); });
    $('folderFinderBtn').addEventListener('click', folderFinderGuide);
    $('projectRefreshBtn').addEventListener('click', () => exclusive(async () => {
      if (editorMode === 'final' && fs.readOnly) { $('directoryInput').click(); return; }
      if (fs.isConnected()) await fs.scanDirectory();
      renderFinalTree();
      if (imagePath && fs.fileEntries.has(imagePath)) showImage(imagePath);
      else runPreview();
    }));
    for (const lesson of catalog) {
      const option = document.createElement('option'); option.value = lesson.id; option.textContent = lesson.title; $('lessonSelect').append(option);
    }
    if (editorMode === 'lesson') navigation = window.HtmlEditorNavigationMount({iframe:$('lessonIframe'), onSelect:renderLesson, onError:message => notify(message, 'error'),
      beforeVisit:beforeLessonVisit, hasUnsaved:dirty, openExternal:externalLessonVisit, onImage:asset => distributionDialog(asset), onExampleExpanded:showLessonExample});
    // 起動時は空のまま。ローカルファイルも復旧候補も自動では開かない。
    displayState();
    cm.on('change', () => {
      if (replacing || !doc) return;
      clearDiagnostics();
      doc.hasWork = true; displayState(); clearTimeout(autoTimer); autoTimer = setTimeout(autoSave, 500);
    });
    cm.on('update', exposeHintNumbers);
    cm.on('viewportChange', () => requestAnimationFrame(exposeHintNumbers));
    $('lessonSelect').addEventListener('change', async event => {
      const value = event.target.value; event.target.value = selectedLesson.id;
      closeMenus(event.target);
      await navigation.request({lessonId:value});
    });
    $('taskSelect').addEventListener('change', async event => {
      const value = event.target.value; event.target.value = navigation.selection.taskId;
      closeMenus(event.target);
      await navigation.request({...navigation.selection, taskId:value});
    });
    $('taskDownloadBtn').addEventListener('click', event => { event.currentTarget.focus(); distributionDialog(); });
    $('practiceStepsBtn').addEventListener('click', event => {
      event.currentTarget.focus();
      if (editorMode === 'lesson') { practiceSteps(); return; }
      exclusive(() => modal(editorMode === 'final' ? '最終課題の手順' : '編集の手順', (body,button) => {
        textNode(body,editorMode === 'final' ? 'Finderで「書類／HTML最終課題」を作って接続します。中央の「テンプレートを取得」または上部の「テンプレート」で index.html を用意し、一覧から開きます。写真は自分で images へ移動します。' : 'HTML・CSSを開くか、左のファイル一覧で新しいファイルを作成します。フォルダを接続するとMacへ上書き保存できます。');
        if (editorMode === 'final') {
          textNode(body,'2列のときは「ファイル」で一覧を開きます。幅の狭い画面では「ファイル」「コード」「プレビュー」を切り替えます。フォルダ名で開閉し、ファイル名でHTML・CSSを開きます。画像を選ぶと大きさを確認できます。新しいファイルは「＋」、Finderで変更した後はその横の「一覧を読み直す」を使います。');
          textNode(body,'リンク先のファイル名はプレビューの青い帯に表示されます。「編集中のページに戻る」で、編集を続けたまま元のページを確認できます。');
          textNode(body,'「保存」（⌘S）で編集中のファイルを保存します。2つ以上開くとタブが表示されます。「すべて保存」で、未保存の印（●）が付いたタブをまとめて保存できます。');
          textNode(body,'CSSを編集するときは「表示するHTML」でページを選びます。⌘Enterで、保存前のHTMLとCSSを組み合わせて確認できます。');
        } else textNode(body,'作品フォルダを接続し、階層一覧からHTML・CSSを開いて編集・保存します。Finderで素材を変更したら、一覧やプレビューを更新します。');
        textNode(body,'保存は⌘S、プレビュー更新は⌘Enterです。ページやリンク、写真の見え方は自分でも確認します。');
        if (editorMode === 'final') {
          textNode(body,'要項は「課題を確認」、実習の参照は「表示」→「実習を開く…」から行えます。画面が狭いときは「設定」から開けます。');
          textNode(body, finalSubmissionHelp());
        }
        button('閉じる','close');
      }));
    });
    document.addEventListener('pages:ready', updateDistribution);
    document.addEventListener('html-editor:catalog-change', updateDistribution);
    $('openFilesBtn').addEventListener('click', event => { closeMenus(event.currentTarget); openSavedFile(); });
    $('practiceOpenBtn').addEventListener('click', event => {
      closeMenus(event.currentTarget);
      if (editorMode === 'final') finalStart().action(event);
      else openSavedFile();
    });
    $('openIndexBtn').addEventListener('click', () => {
      const path = finalStart().index;
      if (path) exclusive(() => loadFile(path));
    });
    $('openOtherFileBtn').addEventListener('click', event => { closeMenus(event.currentTarget); if (!busy) $('fileInput').click(); });
    $('fileInput').addEventListener('change', () => importSelection($('fileInput'), false));
    $('directoryInput').addEventListener('change', () => importSelection($('directoryInput'), true));
    $('settingsFolderBtn').addEventListener('click', event => { closeMenus(event.currentTarget); if (!busy) openFolder(); });
    $('connectFolderBtn').addEventListener('click', () => { if (!busy) rememberedFolder && !fs.readOnly ? reconnectFolder(true) : openFolder(); });
    $('reconnectFolderBtn').addEventListener('click', event => { closeMenus(event.currentTarget); reconnectFolder(true); });
    $('disconnectBtn').addEventListener('click', event => { closeMenus(event.currentTarget); disconnectFolder(); });
    $('saveBtn').addEventListener('click', save);
    $('folderSaveBtn').addEventListener('click', event => { closeMenus(event.currentTarget); exclusive(() => saveToFile(true)); });
    $('downloadBtn').addEventListener('click', event => { closeMenus(event.currentTarget); if (!busy) download(); });
    $('restoreBtn').addEventListener('click', event => { closeMenus(event.currentTarget); exclusive(() => restore()); });
    $('submitBtn').addEventListener('click', event => { event.currentTarget.focus(); submit(); });
    $('runBtn').addEventListener('click', refreshPreview);
    $('returnToEditorPageBtn').addEventListener('click', () => {
      $('runBtn').focus({preventScroll:true});
      runPreview();
    });
    $('previewPage').addEventListener('change', () => {
      if (!finalCss() || busy) return;
      cssTarget = $('previewPage').value;
      runPreview();
    });
    $('closeImageBtn').addEventListener('click', () => {
      const entry = $('finalFileTree').querySelector('[aria-pressed="true"]');
      clearImage();
      if (document.body.dataset.layout === 'tabs' || !doc) setPane('left');
      if (entry?.getClientRects().length) entry.focus();
      else if (doc) cm.focus();
      else $('practiceOpenBtn').focus();
    });
    $('findErrorsBtn').addEventListener('click', findErrors);
    $('openPreviewTabBtn').addEventListener('click', openProjectPreview);
    $('toggleLessonBtn').addEventListener('click', event => {
      paneLayout.toggle('left'); closeMenus(event.currentTarget);
    });
    $('togglePreviewBtn').addEventListener('click', event => { paneLayout.toggle('right'); closeMenus(event.currentTarget); });
    $('resetLayoutBtn').addEventListener('click', event => {
      paneLayout.reset(); closeMenus(event.currentTarget); notify('列配置を初期値に戻しました。編集内容や接続先は変更していません。');
    });
    document.querySelectorAll('#paneNav button').forEach(button => button.addEventListener('click', () => setPane(button.dataset.pane)));
    document.addEventListener('click', event => { if (!event.target.closest('.menu-wrap')) closeMenus(); });
    document.addEventListener('keydown', event => {
      // タブや一覧を選択した直後も、ブラウザの「ページを保存」に移らない。
      if (tabs && doc && !event.defaultPrevented && !event.isComposing && !$('actionDialog').open &&
          (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!event.repeat) save();
        return;
      }
      if (event.key === 'Escape' && !$('actionDialog').open) {
        const open = document.querySelector('.menu-wrap[open]');
        if (open) { closeMenus(); open.querySelector('summary').focus(); }
        else if (!$('fileDrawerBackdrop').hidden && !event.defaultPrevented) setFileDrawer(false);
      }
    });
    function positionMenus() {
      document.querySelectorAll('.menu-wrap[open]').forEach(details => {
        details.style.setProperty('--menu-top', (details.querySelector('summary').getBoundingClientRect().bottom + 6) + 'px');
      });
    }
    try {
      setupDisplay();
    } catch {
      $('themeSelect').disabled = true; $('sizeSelect').disabled = true; $('displayNotice').hidden = false;
    }
    if (editorMode !== 'lesson') {
      document.querySelectorAll('[data-lesson-help]').forEach(node=>node.remove());
      for (const topic of ['intro','layout','preview','about']) {
        const section = document.querySelector('[data-help-topic="'+topic+'"]');
        for (const paragraph of section?.querySelectorAll('p') || []) if (/実習|学校アカウント|提出記録/.test(paragraph.textContent)) paragraph.remove();
      }
      const hintHelp = document.querySelector('[data-hint-help]');
      if (hintHelp) hintHelp.textContent = 'まずは自分で見直してください。必要なときだけ「エラーを探す」を使い、黄色い枠の行番号からヒントを確認できます。編集すると通常の行番号に戻ります。';
      const panel = document.querySelector('[data-help-topic="intro"]');
      if (editorMode === 'final') {
        const layoutHelp = document.querySelector('[data-help-topic="layout"]');
        const previewHelp = document.querySelector('[data-help-topic="preview"]');
        if (layoutHelp) textNode(layoutHelp,'3列のときは左右の境界でファイル一覧とプレビューを開閉できます。2列のときは「ファイル」で一覧を開き、×またはEscで閉じます。狭い画面では「ファイル」「コード」「プレビュー」を切り替えます。');
        if (previewHelp) textNode(previewHelp,'作品内のリンクを開くと青い帯にファイル名が出ます。「編集中のページに戻る」で元のページに戻ります。CSSを編集中は「表示するHTML」で選んだページに戻ります。');
      }
      const note = document.createElement('p');
      note.textContent = editorMode === 'final' ? '作品フォルダを接続し、中央の「テンプレートを取得」または上部の「テンプレート」で index.html を保存します。中央のボタンかファイル一覧から開きます。フォルダ名で開閉し、画像を選ぶと大きさを確認できます。CSSを編集するときは「表示するHTML」でページを選びます。実習の参照は「表示」→「実習を開く…」から行えます。' : '自由編集では授業の解説・課題取得・提出を使いません。ファイル一覧の「新しいファイル」からHTML・CSSを作成できます。';
      panel?.append(note);
      if (panel && editorMode === 'final') textNode(panel, finalSubmissionHelp());
    }
    setupHelp();
    if(editorMode === 'lesson' && window.HTML_LOCAL_V3_CONFIG?.enabled===true) {
      const config=window.HTML_LOCAL_V3_CONFIG,box=document.createElement('section');box.setAttribute('aria-label','HTML実習の本人確認');
      box.className='identity-toolbar';$('toolbar').append(box);
      const status=textNode(box,'学校アカウントの確認状態を読み込んでいます…');status.setAttribute('role','status');status.className='identity-status';
      const warning=document.createElement('section');warning.className='identity-alert';warning.setAttribute('role','alert');
      const warningMessage=textNode(warning,'⚠ 学校アカウントが未確認です。実習ファイルの取得前に本人確認してください。');
      const warningButton=textNode(warning,'学校アカウントを確認する','button');warningButton.type='button';warningButton.className='btn';$('toolbar').after(warning);
      const accountMenu=textNode(box,'','details');accountMenu.className='menu-wrap identity-menu';const accountSummary=textNode(accountMenu,'⚠️未接続','summary');accountSummary.className='btn';const accountActions=textNode(accountMenu,'','div');accountActions.className='menu-dropdown identity-actions';
      const profileInfo=textNode(accountActions,'','div');profileInfo.className='identity-profile';profileInfo.hidden=true;
      const profileName=textNode(profileInfo,''),profileId=textNode(profileInfo,'');
      textNode(profileInfo,'このブラウザで最後に確認したアカウントです。Google側で切り替えた場合は、ここでも確認し直してください。');
      const confirmButton=textNode(accountActions,'学校アカウントを確認する','button');confirmButton.type='button';confirmButton.className='btn';
      const profileButton=textNode(accountActions,'氏名を取得して再確認','button');profileButton.type='button';profileButton.className='btn';profileButton.hidden=true;
      const switchButton=textNode(accountActions,'利用するアカウントを変更','button');switchButton.type='button';switchButton.className='btn';switchButton.hidden=true;
      const renewalButton=textNode(accountActions,'開いている実習ファイルの確認情報を更新','button');renewalButton.type='button';renewalButton.className='btn';
      async function register(switchAccount){
        if(busy || submissionPanel?.needsAttention() || dirty()){notify('未保存の変更を保存し、提出処理を終えてから本人確認してください。', 'warning');return;}
        if(switchAccount && !window.confirm('本人確認情報を切り替えます。保存済みファイルは変更しません。続けますか？'))return;
        const opener=document.activeElement;
        confirmButton.disabled=profileButton.disabled=switchButton.disabled=warningButton.disabled=true;accountMenu.open=false;status.hidden=false;status.textContent=switchAccount?'利用するアカウントを確認しています…':'学校アカウントを確認しています…';
        try {await localDownloads.register({switchAccount,safeToSwitch:true});await renderIdentity();}
        catch(e){status.textContent=e.message==='identity_confirmation_canceled'?'本人確認を中止しました。編集内容はそのままです。':e.message==='switch_confirmation_required'?'前回と異なるアカウントです。「学校アカウント」から「利用するアカウントを変更」を選んでください。':'本人確認を完了できませんでした。もう一度確認してください。（'+errorMessage(e)+'）';}
        finally{confirmButton.disabled=profileButton.disabled=switchButton.disabled=warningButton.disabled=false;(opener===warningButton && !warning.hidden ? warningButton : accountSummary).focus();}
      }
      let identityState=null,identityViewRevision=0;
      updateFileIdentity=()=>{
        const mismatch=Boolean(doc && localDownloads?.compareFileIdentity?.(identityState,content())==='mismatch');
        $('fileIdentityWarning').hidden=!mismatch;
      };
      async function renderIdentity(){
        const revision=++identityViewRevision,state=await localDownloads.load(),ready=state.status==='ready';
        if(revision!==identityViewRevision)return;
        identityState=state;
        accountSummary.textContent=ready ? state.displayName || state.label || '学校アカウント' : '⚠️未接続';
        accountSummary.setAttribute('aria-label',ready?'確認済みの学校アカウント：'+(state.displayName || state.label || ''):'学校アカウント未接続。本人確認する');
        accountSummary.dataset.tip=ready?'確認済みの氏名・ユーザーIDを表示します。アカウントの再確認・変更もできます。':'学校アカウントの本人確認を行います。';
        profileInfo.hidden=!ready;
        profileName.textContent='氏名：'+(state.displayName || '未取得（再確認すると取得できます）');
        profileId.textContent='ユーザーID：'+(state.label || '');
        profileButton.hidden=!ready || Boolean(state.displayName);
        status.hidden=ready;status.textContent=ready?'':state.status==='expired'?'学校アカウントの確認期限が切れています。':'学校アカウント未確認';
        confirmButton.hidden=ready;switchButton.hidden=!['ready','expired'].includes(state.status);warning.hidden=ready;
        warningMessage.textContent=state.status==='expired'?'⚠ 本人確認の期限が切れています。学校アカウントをもう一度確認してください。':'⚠ 学校アカウントが未確認です。実習ファイルの取得前に本人確認してください。';
        updateFileIdentity();
      }
      function identityReadFailed(){
        identityViewRevision++;identityState=null;accountSummary.textContent='⚠️未接続';accountSummary.setAttribute('aria-label','学校アカウントの確認情報を読み込めません');
        profileInfo.hidden=profileButton.hidden=true;confirmButton.hidden=false;switchButton.hidden=true;
        status.hidden=false;status.textContent='確認情報を読み込めません。既存のファイルは保持しています。';warning.hidden=false;
        warningMessage.textContent='⚠ 本人確認の状態を読み込めません。ページを開き直してください。既存の実習ファイルは保持しています。';updateFileIdentity();
      }
      async function bridge(ticket,oldToken='') {let response;const controller=new AbortController();try{await modal('学校アカウントの本人確認',(body,button,finish)=>{
        button('閉じる','close');window.HtmlEditorLocalDownloads.confirmationBridge({container:body,dialog:$('actionDialog'),url:config.identityUrl,ticket,oldToken,signal:controller.signal}).then(r=>{response=r;finish('confirmed');}).catch(e=>{if(e.message!=='identity_confirmation_canceled')notify(errorMessage(e), 'error');finish('failed');});
      });}finally{controller.abort();}if(!response)throw Error('identity_confirmation_canceled');return response;}
      try {
        localDownloads=window.HtmlEditorLocalDownloads.create({confirm:ticket=>bridge(ticket),availabilityUrl:config.identityUrl});
        confirmButton.addEventListener('click',()=>register(false));warningButton.addEventListener('click',()=>register(false));switchButton.addEventListener('click',()=>register(true));profileButton.addEventListener('click',()=>register(true));
        renewalButton.addEventListener('click',()=>exclusive(async()=>{
          if(submissionPanel?.needsAttention()){notify('提出処理を終えてから確認情報を更新してください。', 'warning');return;}
          if(!doc)return;const snapshot=content(),proof=Practice.inspect(snapshot);if(proof?.protocolVersion!==3){notify('この実習ファイルは確認情報の更新対象ではありません。', 'warning');return;}
          const ticket=await localDownloads.cache.beginConfirmation({refreshForFile:true,safeToSwitch:true});
          try {
          const reply=await bridge(ticket,proof.identity),replacement=await localDownloads.renewFile(snapshot,reply);
          if(content()!==snapshot)throw Error('編集中の内容が変わったため更新を止めました。');
          await localDownloads.cache.acceptConfirmation(ticket,{nonce:reply.nonce,token:reply.token,label:reply.label,...('displayName' in reply?{displayName:reply.displayName}:{})});
          const newProof=Practice.inspect(replacement);
          cm.operation(()=>{
            cm.getAllMarks().forEach(mark=>{const at=mark.find();if(at?.from.line===0 && at?.from.ch===0)mark.clear();});
            cm.replaceRange(newProof.marker,{line:0,ch:0},{line:0,ch:proof.marker.length},'+identity-update');
            protectIssuance(newProof);
          });
          displayState();await renderIdentity();notify('本文を保持して確認情報を更新しました。「保存」でMacの実習ファイルへ保存してください。');
          }catch(error){localDownloads.cache.cancelConfirmation();throw error;}
        }));
        renderIdentity().catch(identityReadFailed);
        // Reads local data only; another tab's change never triggers Google authentication.
        window.addEventListener('focus',()=>renderIdentity().catch(identityReadFailed));
        accountMenu.addEventListener('toggle',()=>{if(accountMenu.open)renderIdentity().catch(identityReadFailed);});
      }catch(e){status.textContent='新方式を準備できませんでした。既存の配付を利用してください。';warningMessage.textContent='⚠ 本人確認を準備できません。ページを開き直し、同じ表示が続く場合は授業担当者に知らせてください。';warningButton.disabled=true;localDownloads=null;}
    }
    // Include the dynamically created account menu in positioning and exclusive opening.
    document.querySelectorAll('.menu-wrap').forEach(details => details.addEventListener('toggle', () => {
      if (details.open) { document.querySelectorAll('.menu-wrap').forEach(other => { if (other !== details) other.open = false; }); positionMenus(); }
    }));
    document.querySelectorAll('[data-menu-hint]').forEach(node => { const label = node.textContent; node.replaceChildren(); menuHint(node, node.dataset.menuHint, label); });
    // iframe の title は読み上げ用に残し、直上のHTML選択欄にツールチップを重ねない。
    try { window.JohoUI?.tooltip({keyboard:true, skip:node => editorMode === 'final' && node.id === 'previewIframe'}); } catch { /* 説明が使えなくても編集は継続。 */ }
    initSplitters();
    // 先に列を切り替え、その後のツールバーを基準に開いている設定の位置を測る。
    window.addEventListener('resize', positionMenus);
    if (window.ResizeObserver) new ResizeObserver(positionMenus).observe($('toolbar'));
    window.addEventListener('beforeunload', event => { autoSave(); if (dirty() || (tabs && modifiedTabs().length) || submissionPanel?.needsAttention()) { event.preventDefault(); event.returnValue = ''; } });
    window.addEventListener('pagehide', autoSave);
    if (!window.HtmlEditorStartup.ready()) return;
    requestAnimationFrame(() => { paneLayout.refresh(); cm.refresh(); });
    restoreFolderConnection();
  }
  window.addEventListener('DOMContentLoaded', () => {
    try { init(); }
    catch (error) { console.error('HTMLエディタの初期化に失敗しました。', error); window.HtmlEditorStartup?.fail(); }
  });
})();
