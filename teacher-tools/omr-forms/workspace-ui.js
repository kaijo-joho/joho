(function(){
 'use strict';var $=function(id){return document.getElementById(id);},store,editor,client=new OMRBridge.Client(window.OMRCloudConfig,window),applying=false,sequence=0,sessions=new Map(),activeId=null,dialogOrigin=null,applyQueued=false;
 function tell(message,error){OMRUI.notice(message,error);}
 function run(fn){return async function(event){try{if(editor&&editor.isComposing&&editor.isComposing()&&event&&event.type==='click')throw Error('日本語入力を確定してから操作してください');await fn.call(this,event);}catch(e){tell(e.message,true);}};}
 function button(text,fn){var b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',run(fn));return b;}
 function hideMenu(){if(window.OMRMenus)window.OMRMenus.closeAll();else{$('file-menu').hidden=true;$('file-menu-button').setAttribute('aria-expanded','false');}}
 function dialog(title){dialogOrigin=document.activeElement;var menu=dialogOrigin&&dialogOrigin.closest&&dialogOrigin.closest('.popup-menu');if(menu&&menu.id){var trigger=document.querySelector('[aria-controls="'+menu.id+'"]');if(trigger)dialogOrigin=trigger;}hideMenu();$('dialog-title').textContent=title;$('dialog-body').replaceChildren();$('document-dialog').showModal();return $('dialog-body');}
 var connectionOrigin=null,connectionSequence=0;
 function cancelledConnection(){var e=new Error('ログイン確認を取り消しました。');e.code='CANCELLED';return e;}
 function cancelConnectionAttempt(){++connectionSequence;if(client.connecting)client.disconnect(cancelledConnection());}
 async function ensureConnected(options){
  options=options||{};if(store.busy)throw Error('前回の保存結果を確認してから再試行してください');client.validate();if(client.connecting)throw Error('ログイン確認中です。完了するか取り消してから再試行してください。');
  var own=++connectionSequence,report=options.onStatus||function(){},host=options.host;
  function active(){if(own!==connectionSequence)throw cancelledConnection();}
  report('学校アカウントのGoogleログインを確認しています…','busy');
  try{
   if(host&&client.peer&&(!client.frame||client.frame.parentNode!==host)){client.disconnect(new Error('モーダル内でログイン状態を再確認します。'));active();}
   if(!client.peer){if(!host)throw Error('ログイン確認画面を用意できません');host.replaceChildren();var frame=document.createElement('iframe');frame.title='Googleログインの確認結果';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');host.append(frame);await client.connect({frame:frame});active();}
   var session=await store.connect();active();if(!store.storeConfigured)throw Error('用紙管理の保存先が未設定です。管理者へ確認してください。');
   report('Googleログインを確認しました。','connected');renderState();return session;
  }catch(e){if(own===connectionSequence){store.actor=null;store.storeConfigured=false;if(client.peer&&(e.code==='FORBIDDEN'||e.code==='DISCONNECTED'))client.disconnect(e);report(e.code==='TIMEOUT'?'ログインを確認できませんでした。学校アカウントでログインし、もう一度実行してください。':e.message,'error');renderState();}throw e;}
 }
 function connectionStatus(message,state){$('connection-status').textContent=message;$('connection-status').dataset.state=state||'';$('connection-status').hidden=state==='connected'&&!!$('connection-frame-host').querySelector('iframe');$('connection-login-help').hidden=state==='connected'||!!(store&&store.actor);}
 function showConnection(){if(!$('connection-dialog').open){connectionOrigin=document.activeElement;if(!connectionOrigin||connectionOrigin===document.body||$('file-menu').contains(connectionOrigin))connectionOrigin=getComputedStyle($('file-menu-button')).display==='none'?$('open-menu-button'):$('file-menu-button');hideMenu();$('connection-dialog').showModal();}}
 async function startConnection(mode){if(store.busy)throw Error('保存結果の確認が終わってから利用状態を変更してください');client.validate();var own=++connectionSequence;client.disconnect();$('connection-frame-host').replaceChildren();$('connection-help').open=false;connectionStatus('学校アカウントのログイン状態を確認しています…');
  var options={};if(mode==='iframe'){var frame=document.createElement('iframe');frame.title='用紙管理のログイン状態';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');$('connection-frame-host').append(frame);options.frame=frame;}
  try{var pending=client.connect(options);renderState();await pending;if(own!==connectionSequence)return;await store.connect();if(own!==connectionSequence)return;connectionStatus(store.storeConfigured?'版の確定保存・確定済みの版の読み込みができます。':'用紙管理の保存先は未設定です。',store.storeConfigured?'connected':'error');renderState();}
  catch(e){if(own!==connectionSequence||e.code==='CANCELLED')return;connectionStatus(e.code==='FORBIDDEN'?'学校アカウントでログインしてください。':e.code==='TIMEOUT'?'ログインを確認できませんでした。学校アカウントでログイン後、ログイン状態を再確認してください。':e.message,'error');$('connection-help').open=true;renderState();}
 }
 function saveFile(name,value){var url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);}
 var presetKey='omr-editor-presets/1',presets={subjects:['情報','国語','数学','理科','地理歴史','公民','英語','保健体育','芸術','技術・家庭','総合','教科外'],classifications:['授業WS','小テスト','マーク式試験','参加申込','アンケート','授業記録','交換採点'],defaults:{usage:'worksheet',subject:'',classification:''}};
 try{var saved=JSON.parse(localStorage.getItem(presetKey));if(saved&&['subjects','classifications'].every(function(k){return Array.isArray(saved[k])&&saved[k].length<=100&&saved[k].every(function(v){return typeof v==='string'&&v.length<=500;});})&&saved.defaults&&['worksheet','application','quiz','survey','record','other'].includes(saved.defaults.usage)&&['subject','classification'].every(function(k){return typeof saved.defaults[k]==='string'&&saved.defaults[k].length<=500;}))presets=saved;}catch(_){}
 function presetLists(){[['subject-presets',presets.subjects],['classification-presets',presets.classifications]].forEach(function(pair){$(pair[0]).replaceChildren();pair[1].forEach(function(value){var option=document.createElement('option');option.value=value;$(pair[0]).append(option);});});}presetLists();
 $('edit-presets').addEventListener('click',run(function(){var body=dialog('入力候補・新規用紙の初期値'),fields={};[['subjects','教科の候補（1行に1つ）'],['classifications','分類の候補（1行に1つ）']].forEach(function(pair){var label=document.createElement('label'),input=document.createElement('textarea');label.textContent=pair[1];input.rows=7;input.value=presets[pair[0]].join('\n');fields[pair[0]]=input;label.append(input);body.append(label);});var usage=$('usage').cloneNode(true);usage.id='default-usage';usage.value=presets.defaults.usage;var usageLabel=document.createElement('label');usageLabel.textContent='新規用紙の用途';usageLabel.append(usage);body.append(usageLabel);['subject','classification'].forEach(function(k){var label=document.createElement('label'),input=document.createElement('input');label.textContent=k==='subject'?'新規用紙の教科':'新規用紙の分類';input.value=presets.defaults[k];input.maxLength=500;fields[k]=input;label.append(input);body.append(label);});body.append(button('このブラウザに設定を保存',function(){var next={defaults:{usage:usage.value,subject:fields.subject.value,classification:fields.classification.value}};['subjects','classifications'].forEach(function(k){next[k]=Array.from(new Set(fields[k].value.split('\n').map(function(v){return v.trim();}).filter(Boolean)));if(next[k].length>100||next[k].some(function(v){return v.length>500;}))throw Error('候補は100個以内、各500文字以内です');});var serialized=JSON.stringify(next);localStorage.setItem(presetKey,serialized);if(localStorage.getItem(presetKey)!==serialized)throw Error('入力候補を保存できません');presets=next;presetLists();$('document-dialog').close();tell('入力候補と新規用紙の初期値を保存しました。');}));}));
 var basicTemplates=[['generic','汎用'],['camp','参加申込'],['quiz','交換採点用 小テスト']];
 function templateName(id){
  var exam=OMRExamTemplates.find(id),basic=basicTemplates.find(function(pair){return pair[0]===id;});
  return exam?OMRExamTemplates.name(exam):basic?basic[1]:id;
 }
 function documentFrom(definition,template){
  var exam=OMRExamTemplates.find(template);
  var usage=(exam||template==='quiz')?'quiz':template==='camp'?'application':presets.defaults.usage;
  definition.purpose=usage==='quiz'?'scores':usage==='application'?'applications':'attendance';
  if(exam)OMRExamTemplates.populate(definition,exam);
  return {schema:'omr-editor-document/1',definition:definition,metadata:{
   usage:usage,subject:presets.defaults.subject,classification:presets.defaults.classification||(exam?'マーク式試験':''),
   templateId:template,tags:[]
  }};
 }
 function freshDefinition(d){d=OMRDesigner.prepare(d);d.form_id='f-'+crypto.randomUUID().replace(/-/g,'').slice(0,14);d.layout_version=OMRDesigner.version();return d;}
 function capture(){if(activeId&&editor)sessions.set(activeId,editor.getSession());}
 function apply(){if(editor&&editor.isComposing&&editor.isComposing()){if(!applyQueued){applyQueued=true;window.addEventListener('omr-composition-end',function(){applyQueued=false;capture();apply();},{once:true});}return;}var d=store.current();if(!d)return;applying=true;try{var prepared=OMRDesigner.prepare(d.document.definition);if(OMRDesigner.canonical(prepared)!==OMRDesigner.canonical(d.document.definition)){var value=OMRDesigner.clone(d.document);value.definition=prepared;store.update(value);}editor.replace(d.document.definition,sessions.get(d.localId),store.getView(),d.localId);activeId=d.localId;['usage','subject','classification'].forEach(function(k){$(k).value=d.document.metadata[k];});$('tags').value=d.document.metadata.tags.join(', ');$('template-name').textContent='テンプレート：'+templateName(d.document.metadata.templateId);}finally{applying=false;}renderState();}
 function revealTab(id){var row=$('document-tabs').querySelector('[data-local-id="'+id+'"]');if(row&&row.scrollIntoView)row.scrollIntoView({block:'nearest',inline:'nearest'});}
 function choose(id){capture();store.select(id);apply();revealTab(id);}
 function rename(id){if(store.currentId!==id)choose(id);var doc=store.documents.find(function(d){return d.localId===id;});if(!doc)return;var body=dialog('用紙の名前を変更'),input=document.createElement('input');input.value=doc.document.definition.title;input.maxLength=160;input.setAttribute('aria-label','用紙名');body.append(input,button('変更',function(){var value=input.value.trim();if(!value)throw Error('用紙名を入力してください');if(store.currentId!==id)throw Error('別の用紙に切り替わりました。変更する用紙を選び直してください');editor.rename(value);$('document-dialog').close();}));dialogOrigin=$('document-tabs').querySelector('[data-more="'+id+'"]')||dialogOrigin;input.focus();input.select();}
 function fieldDraftKeys(id){var found=[];for(var i=0;i<localStorage.length;i++){var key=localStorage.key(i);if(key&&(key.indexOf('omr-editor-field-drafts/1/'+id+'/')===0||key.indexOf('omr-editor-rich-drafts/1/'+id+'/')===0))found.push(key);}return found;}
 function isBusy(){return !!(store.busy||window.OMRRegistrationUI&&window.OMRRegistrationUI.isBusy&&window.OMRRegistrationUI.isBusy());}
 async function freshGenericDocument(){var response=await fetch('template-generic.json');if(!response.ok)throw Error('新しい汎用用紙を準備できません。元のタブは開いたままです。');var definition=await response.json(),value=documentFrom(freshDefinition(definition),'generic');OMRWorkspace.validate(value);return value;}
 function closeDocument(id){if(isBusy())throw Error('保存結果の確認またはQR処理が終わってからタブを閉じてください');var target=store.documents.find(function(d){return d.localId===id;});if(!target)throw Error('閉じる用紙が見つかりません');capture();if(id===store.currentId)flush();var session=sessions.get(id),dirty=store.isExplicitDirty(id)||!!(session&&session.dirty)||fieldDraftKeys(id).length>0,body=dialog('タブを閉じる');body.classList.add('omr-storage-dialog');var p=document.createElement('p');p.textContent=dirty?'明示保存後の変更、未適用の入力控えがある可能性があります。閉じても自動保存と未適用入力控えはブラウザに保持され、保存候補から同じ用紙を開き直せます。クラウド保存結果が未確認の場合も控えを残します。':'このタブを閉じます。ブラウザ内の自動保存データは保持します。';body.append(p);var actions=document.createElement('div');actions.className='storage-actions';async function finish(save){if(isBusy())throw Error('保存結果の確認またはQR処理が終わってからタブを閉じてください');var fallback=store.documents.length===1?await freshGenericDocument():null;if(fallback)store.add(fallback);if(save){if(store.currentId!==id)store.select(id);store.saveBrowser();}store.close(id);sessions.delete(id);$('document-dialog').close();apply();var activeTab=$('document-tabs').querySelector('[data-tab="'+store.currentId+'"]');if(activeTab)activeTab.focus();tell(save?'ブラウザへ明示保存してタブを閉じました。':'タブを閉じました。自動保存と未適用入力控えは保持しています。');}
  if(dirty)actions.append(button('保存して閉じる',function(){return finish(true);}));actions.append(button('保存せずに閉じる',function(){return finish(false);}));actions.append(button('キャンセル',function(){$('document-dialog').close();}));body.append(actions);}
 function copySnapshot(documentValue){var value=OMRDesigner.clone(documentValue);value.definition=freshDefinition(value.definition);value.definition.title+=' のコピー';return value;}
 function openRecovery(localId,candidate){if(candidate.state.pending){var restored=store.restoreRecovery(candidate.key,localId,candidate.raw);if(restored.existing)tell('開いている用紙を選択しました。未確認の保存要求は同じ用紙で再開できます。');else tell('未確認の保存要求を含む用紙を同じIDで復元しました。結果を確認してください。');}else{store.add(copySnapshot(candidate.state.document));tell('古い控えをクラウド状態を引き継がない別タブのコピーとして開きました。');}$('document-dialog').close();apply();}
 function openExplicit(documentValue){store.add(copySnapshot(documentValue));$('document-dialog').close();apply();tell('明示保存した内容を同期状態なしの別タブのコピーとして開きました。');}
 function deleteLocalData(entry){if(isBusy())throw Error('保存結果の確認またはQR処理が終わってから削除してください');if(entry.hasUnknownPending)throw Error('クラウド保存結果が未確認の用紙は削除できません。同じ要求の確認後に再度実行してください。');if(store.documents.some(function(d){return d.localId===entry.localId;}))throw Error('開いているタブの保存データは削除できません。先にタブを閉じてください。');var body=$('dialog-body');body.replaceChildren();var p=document.createElement('p');p.textContent='「'+entry.title+'」のブラウザ内自動保存、明示保存、未適用入力控え、競合復旧控えを削除します。別ファイル、クラウド保存、QR登録原本は削除しません。削除確認後に変更が見つかった場合は処理を中止します。';body.append(p);var actions=document.createElement('div');actions.className='storage-actions';actions.append(button(entry.deletionPending?'削除を再試行':'削除する',function(){try{var count=store.deleteBrowserData(entry.localId,entry);$('document-dialog').close();tell('ブラウザ内の用紙データを削除しました（'+count+'件）。');}catch(e){body.replaceChildren();var message=document.createElement('p');message.textContent=e.message;var retry=button('候補一覧へ戻る',function(){$('document-dialog').close();$('browser-recoveries').click();});body.append(message,retry);}}));actions.append(button('キャンセル',function(){$('document-dialog').close();}));body.append(actions);}
 function renderTabs(){
  var host=$('document-tabs');Array.from(host.children).forEach(function(n){if(!store.documents.some(function(d){return d.localId===n.dataset.localId;}))n.remove();});
  store.documents.forEach(function(doc){
   var row=Array.from(host.children).find(function(n){return n.dataset.localId===doc.localId;});
   if(!row){row=document.createElement('div');row.className='document-tab';row.dataset.localId=doc.localId;
    var tab=button('',function(){choose(doc.localId);});tab.setAttribute('role','tab');tab.dataset.tab=doc.localId;
    tab.addEventListener('dblclick',function(){rename(doc.localId);});tab.addEventListener('keydown',function(e){if(e.key==='F2'){e.preventDefault();rename(doc.localId);}});
    row.addEventListener('click',function(e){if(e.target===row)choose(doc.localId);});
    var more=button('︙',function(){choose(doc.localId);if(window.OMRMenus)window.OMRMenus.openTabMenu(doc.localId,more);});more.className='tab-more';more.dataset.more=doc.localId;more.setAttribute('aria-label','この用紙のメニュー');more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-controls','tab-menu');more.setAttribute('aria-expanded','false');
    row.append(tab,more);host.append(row);
   }
   var active=doc.localId===store.currentId,tab=row.querySelector('[role=tab]'),dirty=store.isExplicitDirty(doc.localId);
   row.dataset.active=String(active);row.classList.toggle('active',active);tab.textContent=doc.document.definition.title+(dirty?' •':'');tab.title=doc.document.definition.title;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
  });
 }
 async function renderState(){if(!store||!store.current())return;var own=++sequence,d=store.current();renderTabs();$('environment').textContent=window.OMRCloudConfig.localMock?'架空データ・ローカル検証':!window.OMRCloudConfig.enabled?'用紙管理は未設定':!store.actor?'用紙管理：未確認':store.storeConfigured?'用紙管理：ログイン済み':'用紙管理の保存先は未設定';
  var unknownPending=!!(d.pending&&!d.pending.rejected),rejected=!!(d.pending&&d.pending.rejected);
  $('local-status').textContent=(store.error||store.lastLocalError)?'ブラウザ自動保存に失敗':'ブラウザ自動保存済み'+(store.isExplicitDirty()?' · 明示保存後の変更あり':' · 明示保存済み');$('local-status').classList.toggle('unsaved',!!(store.error||store.lastLocalError));
  $('cloud-save').disabled=store.busy||!!store.error;$('cloud-save').textContent='下書きを保存（ブラウザ内）';
  $('cloud-bind').disabled=store.busy||!store.actor||!store.storeConfigured||unknownPending;
  $('cloud-list').disabled=store.busy||!store.actor||!store.storeConfigured;$('cloud-save-menu').disabled=store.busy;
  $('connect').textContent=store.actor?'ログイン状態':'用紙管理にログイン';['connection-retry','connection-popup'].forEach(function(id){$(id).disabled=store.busy||!!client.connecting;});$('connection-disconnect').disabled=store.busy||(!client.peer&&!client.connecting);
  var hash=await OMRDesigner.hash(d.document);if(own!==sequence)return;var cloud=d.sync.formId?'用紙番号 '+d.sync.paperNumber:'クラウド未登録';
  $('cloud-status').textContent=!store.actor?'ログイン未確認':unknownPending?'前回の保存結果は未確認 · 確定処理を再開できます':rejected?(d.pending.rejected.code==='CONFLICT'?'保存競合 · 最新版を確認して保存先を更新してください':'保存先の確認が必要'):cloud+' · 版は未確定';window.dispatchEvent(new Event('omr-workspace-state'));

 }
 function listCloud(){
  var registration=window.OMRRegistrationUI,modal=$('document-dialog');
  return loadDocumentDialog('確定済みの版を開く（クラウド）','確定済みの版を確認中…',function(){
   if(!registration)throw Error('版の一覧を準備できません。画面を再読み込みしてください');
   return registration.catalog();
  },function(body,entries){
   body.replaceChildren();
   if(!entries.length){body.textContent='確定済みの版はありません。作成途中のデータはこの一覧には表示しません。';return;}
   var opening=false;
   entries.forEach(function(entry){
    var f=entry.form,v=entry.version,b=button(f.title+'　'+v.academicYear+'年度 版'+v.releaseVersion+'（用紙番号 '+v.paperNumber+'）',async function(){
     function isCurrent(){return modal.open&&b.parentNode===body;}
     if(opening||!isCurrent())return;
     opening=true;
     var result;
     try{capture();result=await registration.openVersion(entry,isCurrent);}
     catch(error){if(!isCurrent())return;throw error;}
     finally{opening=false;}
     if(!result||!isCurrent())return;
     modal.close();apply();tell('確定済みの版を別タブで開きました。編集すると新しい下書きになり、元の確定版は保持します。');
    });
    b.dataset.cloudVersion=v.registrationId;body.append(b);
   });
  });
 }
 async function loadDocumentDialog(title,message,request,show){
  var body=dialog(title),loading=document.createElement('p');
  loading.textContent=message;loading.setAttribute('role','status');body.append(loading);
  // 開き直すたびに要素を交換し、以前の取得結果を新しい画面へ反映させない。
  function isCurrent(){return $('document-dialog').open&&loading.parentNode===body;}
  var result;
  try{result=await request();}
  catch(error){if(!isCurrent())return;loading.textContent=error.message;throw error;}
  if(isCurrent())show(body,result);
 }
 function bindRegistered(){
  var original=store.current(),localId=original.localId,editorFormId=original.document.definition.form_id;
  function sameDocument(){if(store.current()!==original||store.currentId!==localId||original.document.definition.form_id!==editorFormId)throw Error('用紙が切り替わりました。保存先を選び直してください');}
  function showComparison(confirmBody,record){
    sameDocument();confirmBody.replaceChildren();
    var local=original.document,remote=record.document,description=document.createElement('p');description.textContent='用紙番号 '+record.paperNumber+'・保存更新'+record.revision+'。保存先を更新しても現在の下書き本文は置き換えません。次の版確定で現在の下書きを新しい版として保存し、以前の版も履歴に保持します。';confirmBody.append(description);
    var table=document.createElement('table');table.className='cloud-comparison';var header=table.createTHead().insertRow();['項目','現在の下書き','クラウドの内容'].forEach(function(text){var cell=document.createElement('th');cell.textContent=text;header.append(cell);});var rows=table.createTBody();
    function paper(doc){return doc.definition.paper.size+'・'+(doc.definition.paper.orientation==='portrait'?'縦':'横');}
    function count(doc){return doc.definition.pages.reduce(function(n,page){return n+page.elements.length;},0);}
    [['用紙名',local.definition.title,remote.definition.title],['年度',local.definition.academic_year,remote.definition.academic_year],['用紙',paper(local),paper(remote)],['ページ数',local.definition.pages.length,remote.definition.pages.length],['部品数',count(local),count(remote)],['教科',local.metadata.subject,remote.metadata.subject],['分類',local.metadata.classification,remote.metadata.classification]].forEach(function(values){var row=rows.insertRow();values.forEach(function(value){row.insertCell().textContent=value===''||value===null||value===undefined?'—':String(value);});});confirmBody.append(table);
    var comparison=document.createElement('p');comparison.textContent=OMRDesigner.canonical(local)===OMRDesigner.canonical(remote)?'下書きとクラウドの本文・設定は一致しています。':'下書きとクラウドの本文または設定が異なります。必要に応じてクラウドの内容を別タブで開き、比較してください。';confirmBody.append(comparison);
    var open=button('比較したクラウドの内容を別タブで開く',function(){sameDocument();capture();store.add(record.document,record);$('document-dialog').close();apply();tell('比較したクラウドの内容を別タブで開きました。元の下書きも保持しています。');});open.id='open-cloud-comparison';
    var cancel=document.createElement('button');cancel.type='button';cancel.id='cancel-cloud-bind';cancel.textContent='キャンセル';cancel.addEventListener('click',function(){$('document-dialog').close();});
    var confirm=button('下書きを保持して保存先を更新',async function(){sameDocument();var result=await store.bindExisting(record.formId,record.versionId,function(){return store.current()===original&&$('document-dialog').open&&confirm.isConnected;});$('document-dialog').close();renderState();tell('用紙番号 '+result.paperNumber+' の保存先を更新しました。現在の下書きは保持しています。「版を確定して保存（クラウド）」で新しい版を作成できます。');});confirm.id='confirm-cloud-bind';confirmBody.append(open,cancel,confirm);
  }
  return loadDocumentDialog('保存済みの用紙を指定','同じ用紙の保存先を確認中…',function(){return store.matchRegistered();},function(body,candidates){
   sameDocument();body.replaceChildren();
   if(!candidates.length){body.textContent='同じ用紙の保存先は見つかりませんでした。';return;}
   var note=document.createElement('p');note.textContent='クラウドの内容と現在の下書きを比較して、保存先を確認します。確認だけでは保存・QR発行は行いません。';body.append(note);
   candidates.forEach(function(candidate){
    var option=button(candidate.title+'　用紙番号 '+candidate.paperNumber+'　保存更新'+candidate.revision,function(){
     sameDocument();
     return loadDocumentDialog('下書きとクラウドの内容を確認','クラウドの最新版を読み戻しています…',function(){return store.inspectRegistered(candidate.formId);},showComparison);
    });option.dataset.bindForm=candidate.formId;body.append(option);
   });
  });
 }
 function templates(){
  var body=dialog('新しい用紙のテンプレート'),modal=$('document-dialog'),loading=false;
  var basic=document.createElement('div'),exams=document.createElement('div'),heading=document.createElement('h3');
  var hint=document.createElement('p'),status=document.createElement('p');
  basic.className='basic-templates';exams.className='exam-templates';
  heading.textContent='マーク式試験';
  hint.className='template-hint';
  hint.textContent='新しいタブで設問数・選択肢・段組を変更できます。楕円の自動読み取りは未対応です。';
  status.setAttribute('role','status');status.className='template-status';status.hidden=true;
  function current(){return modal.open&&body.contains(exams);}
  function option(id){
   var b=button(templateName(id),async function(){
    if(loading||!current())return;
    loading=true;
    status.hidden=false;status.classList.remove('error');status.textContent='用紙を準備しています…';
    body.querySelectorAll('[data-template]').forEach(function(item){item.disabled=true;});
    try{
     var file=OMRExamTemplates.find(id)?'generic':id;
     var response=await fetch('template-'+file+'.json');
     if(!response.ok)throw Error('テンプレートを取得できません。もう一度選択してください。');
     var source=await response.json();
     if(!current())return;
     var value=documentFrom(freshDefinition(source),id);
     capture();store.add(value);
    }catch(e){
     if(!current())return;
     loading=false;
     body.querySelectorAll('[data-template]').forEach(function(item){item.disabled=false;});
     status.textContent=e.message;status.classList.add('error');b.focus();return;
    }
    // The QR button may change width when leaving a registered sheet.
    var createdId=store.currentId;
    window.addEventListener('omr-workspace-state',function(){
     if(store.currentId===createdId)revealTab(createdId);
    },{once:true});
    modal.close();apply();tell('新しい用紙を開きました。');
   });
   b.dataset.template=id;
   return b;
  }
  basicTemplates.forEach(function(pair){basic.append(option(pair[0]));});
  OMRExamTemplates.presets.forEach(function(p){
   var b=option(p.id),title=document.createElement('strong'),detail=document.createElement('span');
   title.textContent=b.textContent;detail.textContent=OMRExamTemplates.description(p);
   b.replaceChildren(title,detail);exams.append(b);
  });
  body.append(basic,heading,hint,exams,status);
 }
 window.addEventListener('omr-connection-closed',function(event){$('connection-frame-host').replaceChildren();if(store){store.actor=null;store.storeConfigured=false;}connectionStatus(event.detail||'用紙管理の利用を終了しました。');if(store)renderState();});
 window.addEventListener('omr-editor-change',function(event){if(!store||applying||!store.current())return;try{var value=OMRDesigner.clone(store.current().document);value.definition=event.detail;store.update(value,event.view);if(event.persistence)event.persistence.ok=true;renderState();}catch(e){if(event.persistence){event.persistence.ok=false;event.persistence.error=e.message;}$('local-status').textContent='ブラウザ未保存';tell(e.message,true);}});
 window.addEventListener('omr-editor-view',function(event){if(!store||applying)return;try{store.setView(event.detail);}catch(e){tell(e.message,true);renderState();}});
 window.addEventListener('omr-editor-ready',run(async function(){editor=window.OMREditorAPI;store=new OMRWorkspace.Workspace({storage:localStorage,uuid:function(){return crypto.randomUUID();},hash:OMRDesigner.hash,rpc:function(op,data){return client.call(op,data);},changed:renderState});window.OMRWorkspaceUI={store:store,client:client,apply:apply,renderState:renderState,ensureConnected:ensureConnected,cancelConnectionAttempt:cancelConnectionAttempt};
  if(!store.current()){var first=documentFrom(freshDefinition(editor.getDefinition()),'generic');try{store.add(first);}catch(e){tell(e.message,true);}}
  if(store.current())apply();if(store.error)tell(store.error.message,true);
 }));
 $('new-document').addEventListener('click',run(templates));$('duplicate-document').addEventListener('click',run(function(){var d=OMRDesigner.clone(store.current().document);d.definition=freshDefinition(d.definition);d.definition.title+=' のコピー';capture();store.add(d);apply();hideMenu();}));
 $('browser-recoveries').addEventListener('click',run(function(){var body=dialog('下書きを開く（ブラウザ内）'),files=store.fileSnapshots();body.classList.add('omr-storage-dialog');if(!files.length){body.textContent='保存候補はありません。';return;}files.forEach(function(entry){var row=document.createElement('section');row.className='storage-file';row.dataset.localId=entry.localId;var heading=document.createElement('strong');heading.textContent=entry.title;var idHint=document.createElement('small');idHint.textContent='ID末尾 '+entry.localId.slice(-6);var status=document.createElement('p');status.textContent=entry.deletionPending?'削除未完了 · 保存データの整理を再試行できます':entry.auto?'自動保存 · '+(entry.auto.at?new Date(entry.auto.at).toLocaleString('ja-JP'):'日時不明')+(entry.auto.state.pending&&!entry.auto.state.pending.rejected?' · クラウド保存結果未確認':''):'自動保存なし · 旧控えのみ';row.append(heading,idHint,status);
   var actions=document.createElement('div');actions.className='storage-actions';if(!entry.deletionPending&&entry.auto){var open=button(store.documents.some(function(d){return d.localId===entry.localId;})?'開いている用紙を選択':'この用紙を開く',function(){capture();var result;if(entry.auto.kind==='file')result=store.openSaved(entry.localId,entry);else result=store.restoreRecovery(entry.auto.key,entry.localId,entry.auto.raw);$('document-dialog').close();if(result&&result.existing)tell('開いている用紙を選択しました。現在の編集は置き換えていません。');apply();});open.dataset.openSaved=entry.localId;open.classList.add('storage-copy');actions.append(open);}var remove=button(entry.deletionPending?'削除を再試行':'保存データを削除',function(){deleteLocalData(entry);});remove.dataset.deleteLocal=entry.localId;remove.classList.add('storage-copy');var currentlyOpen=store.documents.some(function(d){return d.localId===entry.localId;});remove.disabled=currentlyOpen||entry.hasUnknownPending;remove.title=currentlyOpen?'先にタブを閉じてください':entry.hasUnknownPending?'クラウド保存結果の確認後に削除できます':'';actions.append(remove);row.append(actions);
   var extras=entry.copies.filter(function(c){return c!==entry.auto;});if(extras.length||entry.explicit.length){var details=document.createElement('details');details.className='storage-details';var summary=document.createElement('summary');summary.textContent='以前の控え・明示保存（'+(extras.length+entry.explicit.length)+'件）';details.append(summary);extras.forEach(function(candidate){var item=document.createElement('div');item.className='storage-copy';var label=document.createElement('span');label.textContent=(candidate.kind==='writer'?'画面復旧控え':'自動保存控え')+' · '+(candidate.at?new Date(candidate.at).toLocaleString('ja-JP'):'日時不明')+' · '+candidate.key.slice(-6);item.append(label);if(!candidate.state.pending){var copyButton=button('別タブのコピーとして開く',function(){capture();openRecovery(entry.localId,candidate);});copyButton.dataset.openRecovery=entry.localId;item.append(copyButton);}else{var resume=button(store.documents.some(function(d){return d.localId===entry.localId;})?'同じ用紙を選択':'未確認要求を同じIDで再開',function(){capture();var restored=store.restoreRecovery(candidate.key,entry.localId,candidate.raw);$('document-dialog').close();if(restored.existing)tell('開いている用紙を選択しました。未確認要求はその用紙に残しています。');else tell('未確認要求を同じIDで復元しました。要求結果を確認してください。');apply();});resume.dataset.openRecovery=entry.localId;item.append(resume);}details.append(item);});entry.explicit.forEach(function(saved){var item=document.createElement('div');item.className='storage-copy';var label=document.createElement('span');label.textContent='明示保存 · '+(saved.at?new Date(saved.at).toLocaleString('ja-JP'):'日時不明');var copyButton=button('別タブのコピーとして開く',function(){capture();openExplicit(saved.document);});copyButton.dataset.openExplicit=entry.localId;item.append(label,copyButton);details.append(item);});row.append(details);}body.append(row);});}));
 $('save-browser').addEventListener('click',run(function(){store.saveBrowser();hideMenu();tell('ブラウザへ明示保存しました。自動保存とは別に控えを保持します。');renderState();}));
 $('save').addEventListener('click',run(function(){var d=store.current();saveFile(d.document.definition.form_id+'.omr.json',d.document);hideMenu();tell('用紙ファイルのダウンロードを開始しました。保存先を確認してください。');}));
 $('export-definition').addEventListener('click',run(function(){var d=store.current();saveFile(d.document.definition.form_id+'-definition.json',d.document.definition);hideMenu();tell('開発用のレイアウト定義JSONを保存します。用紙登録・QR発行は行っていません。');}));
 $('load').addEventListener('click',function(){hideMenu();$('file').click();});$('file').addEventListener('change',run(async function(){var f=this.files[0];if(!f)return;if(f.size>250000)throw Error('用紙ファイルが大きすぎます');var doc=JSON.parse(await f.text());OMRWorkspace.validate(doc);capture();store.add(doc);apply();this.value='';tell('用紙ファイルを別タブで開きました。');}));
 $('connect').addEventListener('click',run(async function(){client.validate();showConnection();if(!client.peer&&!client.connecting)await startConnection('iframe');}));
 if(window.OMRCloudConfig.enabled){var loginUrl=new URL(window.OMRCloudConfig.gasUrl);loginUrl.searchParams.set('view','login');$('connection-login').href=loginUrl.href;}
 $('connection-login').addEventListener('click',function(){if(client.connecting){++connectionSequence;var reason=new Error('別タブでログインを確認します。');reason.code='CANCELLED';client.disconnect(reason);}connectionStatus('別タブで学校アカウントにログイン後、「ログイン状態を再確認」を押してください。');});
 $('connection-retry').addEventListener('click',run(function(){return startConnection('iframe');}));$('connection-popup').addEventListener('click',run(function(){return startConnection('popup');}));
 $('connection-disconnect').addEventListener('click',run(function(){if(store.busy)throw Error('保存結果の確認が終わってから利用を終了してください');++connectionSequence;client.disconnect();}));
 ['connection-close','connection-return'].forEach(function(id){$(id).addEventListener('click',function(){$('connection-dialog').close();});});
 $('connection-dialog').addEventListener('close',function(){if(client.connecting){++connectionSequence;var reason=new Error('接続を取り消しました。');reason.code='CANCELLED';client.disconnect(reason);}if(connectionOrigin&&connectionOrigin.isConnected)connectionOrigin.focus();});
 $('cloud-save').addEventListener('click',function(){$('save-browser').click();});
 $('connect-menu').addEventListener('click',function(){hideMenu();$('connect').click();});$('cloud-save-menu').addEventListener('click',function(){hideMenu();$('qr-action').click();});$('cloud-list').addEventListener('click',run(listCloud));$('cloud-bind').addEventListener('click',run(bindRegistered));['usage','subject','classification','tags'].forEach(function(k){$(k).addEventListener(k==='usage'?'change':'input',run(function(event){if(event.isComposing)return;var d=OMRDesigner.clone(store.current().document);d.metadata[k]=k==='tags'?this.value.split(',').map(function(s){return s.trim();}).filter(Boolean):this.value;store.update(d);if(k==='usage'){$('purpose').value=d.metadata.usage==='quiz'?'scores':d.metadata.usage==='application'?'applications':'attendance';$('purpose').dispatchEvent(new Event('change',{bubbles:true}));}}));});
 function panel(id,open){$(id).hidden=!open;$(id==='help-panel'?'help-button':'settings-button').setAttribute('aria-expanded',String(open));}
 $('settings-button').addEventListener('click',function(){panel('settings-panel',$('settings-panel').hidden);});$('settings-close').addEventListener('click',function(){panel('settings-panel',false);$('settings-button').focus();});$('help-button').addEventListener('click',function(){panel('help-panel',$('help-panel').hidden);});['help-close','help-edit'].forEach(function(id){$(id).addEventListener('click',function(){panel('help-panel',false);$('help-button').focus();});});
 ['theme','ui-size'].forEach(function(k){try{$(k).value=localStorage.getItem('omr-editor-'+k)||$(k).value;}catch(_){}document.documentElement.dataset[k==='ui-size'?'uiSize':'theme']=$(k).value;$(k).addEventListener('change',run(function(){document.documentElement.dataset[k==='ui-size'?'uiSize':'theme']=this.value;localStorage.setItem('omr-editor-'+k,this.value);}));});
 document.addEventListener('keydown',function(event){if(event.isComposing||event.defaultPrevented)return;if(event.key==='F2'&&!event.target.closest('input,textarea,[contenteditable=true]')){event.preventDefault();rename(store.currentId);return;}if(event.key==='Escape'){if($('help-panel').contains(event.target)){panel('help-panel',false);$('help-button').focus();}else if(!$('settings-panel').hidden){panel('settings-panel',false);$('settings-button').focus();}}
  if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'){event.preventDefault();$('save-browser').click();}if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='o'){event.preventDefault();$('load').click();}
 });
 $('rename-document').addEventListener('click',run(function(){rename(window.OMRMenus&&window.OMRMenus.targetLocalId()||store.currentId);}));$('close-document').addEventListener('click',run(function(){closeDocument(window.OMRMenus&&window.OMRMenus.targetLocalId()||store.currentId);}));$('documents-menu').addEventListener('click',run(function(){var body=dialog('開いている用紙');store.documents.forEach(function(d){body.append(button(d.document.definition.title+(d.localId===store.currentId?'（編集中）':''),function(){choose(d.localId);$('document-dialog').close();}));});}));
 $('document-dialog').addEventListener('close',function(){if(dialogOrigin&&dialogOrigin.isConnected)dialogOrigin.focus();});
 function flush(){if(!store||applying||!store.current())return;try{var view=editor.getView();if(JSON.stringify(view)!==JSON.stringify(store.getView()))store.setView(view);}catch(e){tell(e.message,true);renderState();}}
 window.addEventListener('pagehide',flush);document.addEventListener('visibilitychange',function(){if(document.hidden)flush();});
 window.addEventListener('beforeunload',function(event){if(store&&(store.busy||store.error||store.lastLocalError)){event.preventDefault();event.returnValue='';}});
})();
