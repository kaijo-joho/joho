const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {TextEncoder} = require('node:util');
const targetId = 'html12-01';
const schoolAdvice = 'Chromeで学校のGoogleアカウントにログインしてください。学校用のChromeプロファイルでの利用がおすすめです。';
function setup(kind, options = {}) {
  const listeners = new Set(), timers = new Map(), sent = [], confirmations = [];
  let nonce = 0, timerId = 0, closed = 0, current = true, allowed = false, reloaded = 0;
  class Element {
    constructor(tag) {
      this.tag = tag; this.children = []; this.style = {}; this.dataset = {}; this.events = {};
      this.hidden = false; this.isConnected = true; this.attributes = {}; this.contentWindow = {};
      this.classes = new Set(); this.classList = {add:(...ns)=>ns.forEach(n=>this.classes.add(n)),remove:(...ns)=>ns.forEach(n=>this.classes.delete(n))};
    }
    append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
    replaceChildren(...nodes) { for (const n of [...this.children]) n.remove(); this.append(...nodes); }
    remove() { this.isConnected = false; if (this.parent) this.parent.children = this.parent.children.filter(n=>n!==this); for (const n of [...this.children]) n.remove(); }
    setAttribute(k,v) { this.attributes[k] = v; }
    addEventListener(k,f) { this.events[k] = f; }
    focus() { ctx.document.activeElement = this; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
  }
  const ctx = {URL,TextEncoder,Uint8Array,
    location:{origin:options.origin || 'https://joho.kaijo.ed.jp',reload(){reloaded++;}},
    crypto:{getRandomValues(a){if (options.noCrypto) throw Error('crypto unavailable'); return a.fill(++nonce);}},
    confirm(message){confirmations.push(message); return allowed;},
    setTimeout(f){timers.set(++timerId,f); return timerId;}, clearTimeout(id){timers.delete(id);},
    addEventListener(k,f){if (k === 'message') listeners.add(f);}, removeEventListener(k,f){listeners.delete(f);},
    document:{createElement:tag=>new Element(tag),documentElement:{dataset:{resolvedTheme:'dark',textSize:'largest'}},addEventListener(){},removeEventListener(){}}
  };
  ctx.window = ctx; ctx.top = ctx;
  if (options.review) ctx.HtmlEditorGradingReview = {create:() => ({snapshot:options.review})};
  vm.createContext(ctx);
  for (const f of ['download','submission']) vm.runInContext(fs.readFileSync(require.resolve('../' + f + '.js'),'utf8'),ctx);
  const container = new Element('div'), dialog = new Element('dialog');
  const walk = n=>[n,...n.children.flatMap(walk)];
  const find = text=>walk(container).find(n=>n.textContent === text);
  const savedFile = {fileName:targetId+'.html',text:'<html><body>保存済みの合成実習ファイル</body></html>'};
  const original = JSON.stringify(savedFile);
  let panel,finishLocal,localDisposed=false;
  if(options.local)ctx.HtmlEditorLocalGrading={create:()=>({}),panel(host,{input}){
    const section=new Element('section'),manual=!input.source;section.textContent=manual?'確認待ち':'合成の採点結果';host.append(section);
    return {completed:manual?Promise.resolve():new Promise(resolve=>{finishLocal=resolve;}),hasCompleteResult:()=>!manual&&options.local==='complete',dispose(){localDisposed=true;section.remove();}};
  }};
  if (kind === 'download') {
    panel = ctx.HtmlEditorDownload.create({container,dialog,lesson:{title:'合成課題',files:[{id:targetId,fileName:targetId+'.html',title:'合成課題'}]},
      stateFor:()=>({item:current?{url:'https://script.google.com/macros/s/SYNTHETIC/exec?type=htmlPractice&target='+targetId}:null}),requestClose(){closed++;}});
    walk(container).find(n=>n.dataset.taskDownload).events.click({button:0,preventDefault(){}});
  } else {
    panel = ctx.HtmlEditorSubmission.create({container,dialog,targetId,url:'https://script.google.com/macros/s/SYNTHETIC/exec?kind=html&flow=normal&kadai='+targetId,
      isCurrent:()=>current,requestClose(){closed++;},savedFile:options.manual?null:savedFile,proof:options.local?{assignmentId:targetId}:null});
  }
  const h = {ctx,container,dialog,panel,sent,timers,listeners,confirmations,savedFile,original,find,
    finishLocal:()=>finishLocal?.(),get localDisposed(){return localDisposed;},
    get localHost(){return walk(container).find(n=>n.className==='submission-local-results');},
    get formStage(){return walk(container).find(n=>n.className==='submission-form-stage');},
    get frame(){return walk(container).find(n=>n.tag === 'iframe');},
    get retry(){return find('フォームだけを開き直す');},
    get help(){return walk(container).find(n=>n.tag === 'details');},
    clickRetry(){this.retry.events.click();},
    setCurrent(v){current=v;},allow(v){allowed=v;},closed:()=>closed,reloaded:()=>reloaded,
    child(frame=this.frame){return {parent:frame.contentWindow,postMessage:(data,origin)=>sent.push({data,origin})};},
    event(child,data={},extra={}) {return {source:child,origin:'https://n-test-script.googleusercontent.com',data:{channel:'joho-html-'+(kind==='download'?'distribution':'submission')+'-v1',bridge:new URL(this.frame.src).searchParams.get('bridge'),targetId,...data},...extra};},
    message(event){for (const fn of [...listeners]) fn(event);},
    connect(child=this.child()){this.message(this.event(child,{type:'hello',fileTransfer:'saved-html-v1'}));return child;},
    state(child,phase){this.message(this.event(child,{type:'state',phase}));}
  };
  return h;
}
for (const kind of ['download','submission']) {
  test(kind + ': 共通設定の特大をGASの従来名largestへ変換し、本人・提出データは追加しない',()=>{
    const h=setup(kind);h.ctx.document.documentElement.dataset.textSize='xlarge';h.connect();
    assert.equal(h.sent[0].data.fontSize,'largest');assert.equal(h.sent[0].data.theme,'dark');
    assert.equal(h.ctx.document.documentElement.dataset.textSize,'xlarge');h.panel.dispose();
  });
  test(kind + ': 公式ログインリンク・学校案内・対処の注意。自動ログアウトなし',()=>{
    const h=setup(kind), login=h.find('Googleにログイン');
    assert.equal(login.href,'https://accounts.google.com/'); assert.equal(login.target,'_blank'); assert.equal(login.rel,'noopener noreferrer');
    assert.equal(login.events.click,undefined); assert.ok(h.find(schoolAdvice));
    assert.equal(h.find('Google公式のログアウト手順').href,'https://support.google.com/accounts/answer/1721977?hl=ja');
    const steps=h.help.children[1].children.find(n=>n.tag==='ol').children.map(n=>n.textContent);
    assert.equal(steps.length,4);
    assert.match(steps[0],/エディタのタブを開いたまま/);
    assert.match(steps[1],/Gmailなどからもログアウト/);
    assert.match(steps[2],/学校のGoogleアカウントだけ/);
    assert.match(steps[3],/フォームだけを開き直す/);
    const profileButton=h.find('学校用プロファイルの作り方');
    assert.equal(profileButton.attributes['aria-expanded'],'false');
    profileButton.events.click();
    assert.equal(profileButton.attributes['aria-expanded'],'true');
    assert.equal(h.help.open,true);
    assert.equal(h.ctx.document.activeElement.tag,'summary');
    assert.equal(h.ctx.document.activeElement.textContent,profileButton.textContent);
    assert.equal(h.find('Chrome公式のプロファイル管理').href,'https://support.google.com/chrome/answer/2364824?hl=ja');
    assert.equal(h.closed(),0); assert.equal(h.reloaded(),0);
  });
  test(kind + ': 開き直しは新bridge。古いiframe・source・応答・タイマーを破棄',()=>{
    const h=setup(kind), oldFrame=h.frame, child=h.connect(), oldEvent=h.event(child,{type:'state',phase:kind==='download'?'issuing':'sending'});
    const oldListener=[...h.listeners][0], oldBridge=new URL(oldFrame.src).searchParams.get('bridge');
    h.state(child,'ready'); h.clickRetry();
    assert.notEqual(h.frame,oldFrame); assert.equal(oldFrame.isConnected,false);
    assert.notEqual(new URL(h.frame.src).searchParams.get('bridge'),oldBridge);
    assert.equal(h.listeners.size,1); assert.equal(h.timers.size,1); assert.equal(h.closed(),0); assert.equal(h.reloaded(),0);
    h.message(oldEvent); oldListener(oldEvent);
    assert.equal(h.confirmations.length,0); assert.equal(h.panel.canClose(),true);
    const freshChild=h.connect(); h.state(freshChild,'ready');
    assert.equal(h.sent.at(-1).data.type,'connect'); assert.ok(!('text' in h.sent.at(-1).data));
    assert.equal(JSON.stringify(h.savedFile),h.original);
  });
  test(kind + ': 20秒の待機案内でログイン対処を展開。親子統合と終了操作を維持',()=>{
    const h=setup(kind); [...h.timers.values()][0](); assert.equal(h.help.open,true);
    const child=h.connect(); h.message(h.event(child,{type:'layout',layout:'integrated-v1'}));
    assert.equal(h.timers.size,0); assert.equal(h.find('Googleにログイン').isConnected,true);
    h.panel.dispose(); assert.equal(h.frame,undefined); assert.equal(h.listeners.size,0);
    h.clickRetry(); assert.equal(h.frame,undefined);
  });
  test(kind + ': nonce生成失敗・信頼外のページでは埋込を作らない',()=>{
    for (const options of [{noCrypto:true},{origin:'https://evil.invalid'}]) {
      const h=setup(kind,options); assert.equal(h.frame,undefined); assert.equal(h.listeners.size,0);
      h.clickRetry(); assert.equal(h.frame,undefined); assert.equal(h.reloaded(),0);
    }
  });
  test(kind + ': origin/source/bridge/target/channel違いを再接続後も拒否',()=>{
    for (const change of [e=>e.origin='https://evil.invalid',e=>e.source={},e=>e.data.bridge='bad',e=>e.data.targetId='html11-01',e=>e.data.channel='bad']) {
      const h=setup(kind); h.clickRetry(); const child=h.child(), bad=h.event(child,{type:'hello'}); change(bad); h.message(bad);
      assert.equal(h.sent.length,0); h.connect(child); bad.data.type='state'; bad.data.phase=kind==='download'?'issuing':'sending'; h.message(bad);
      assert.equal(h.panel.canClose(),true);
    }
    const h=setup(kind),child=h.connect(); h.message(h.event(child,{type:'hello'},{origin:'https://other-script.googleusercontent.com'}));
    assert.equal(h.sent.length,1);
  });
  test(kind + ': 文書・提出先が変わっていたら再接続しない',()=>{
    const h=setup(kind),frame=h.frame; h.setCurrent(false); h.clickRetry(); assert.equal(h.frame,frame); assert.equal(h.closed(),0);
  });
}
for (const phase of ['issuing','uncertain','issued']) {
  test('download: '+phase+' は開き直さず終了確認と保存リンクを維持',()=>{
    const h=setup('download'),child=h.connect(),frame=h.frame; h.state(child,phase); h.allow(true); h.clickRetry();
    assert.equal(h.frame,frame); assert.equal(h.confirmations.length,0); assert.equal(h.listeners.size,1);
    h.allow(false); assert.equal(h.panel.canClose(),false);
    h.state(child,'error'); h.clickRetry(); assert.equal(h.frame,frame); assert.equal(h.panel.canClose(),false);
    h.state(child,'download-started'); h.clickRetry(); assert.notEqual(h.frame,frame);
  });
}
for (const phase of ['sending','checking','uncertain','received','grading','downloading']) {
  test('submission: '+phase+' は再送せず既存の受領・採点・控え確認を維持',()=>{
    const h=setup('submission'),child=h.connect(),frame=h.frame; h.state(child,phase); h.allow(true); h.clickRetry();
    assert.equal(h.frame,frame); assert.equal(h.confirmations.length,0); assert.equal(h.listeners.size,1);
    h.allow(false);
    assert.equal(h.panel.canClose(),phase==='received');
    h.state(child,'error'); h.clickRetry(); assert.equal(h.frame,frame);
  });
}
test('submission: 未送信の選択済みファイルは確認後だけ再接続する',()=>{
  const h=setup('submission'),child=h.connect(),frame=h.frame; h.state(child,'selected'); h.clickRetry(); assert.equal(h.frame,frame);
  assert.match(h.confirmations[0],/まだ提出していません/); h.allow(true); h.clickRetry(); assert.notEqual(h.frame,frame);
});
test('submission: 再接続時も能力・要求ID・transferId・現在の文書を照合して保存内容を渡す',()=>{
  const h=setup('submission'); h.clickRetry(); const child=h.connect(), request={type:'file-request',requestId:'a'.repeat(32),transferId:1};
  h.message(h.event(child,request)); assert.equal(h.sent.at(-1).data.type,'saved-file'); assert.equal(h.sent.at(-1).data.text,h.savedFile.text);
  assert.equal(h.sent.at(-1).origin,'https://n-test-script.googleusercontent.com');
  const before=h.sent.length;
  for (const bad of [{...request,transferId:-1},{...request,requestId:'bad'}]) h.message(h.event(child,bad));
  assert.equal(h.sent.length,before);
  h.setCurrent(false); h.message(h.event(child,{...request,transferId:2})); assert.equal(h.sent.at(-1).data.type,'file-unavailable'); assert.ok(!('text' in h.sent.at(-1).data));
  const manual=setup('submission',{manual:true}),manualChild=manual.connect(); manual.message(manual.event(manualChild,request)); assert.equal(manual.sent.length,1);
});
test('前回の受領は今回の提出完了にせず、閉じるときに未提出を確認する',()=>{
 const h=setup('submission'),child=h.connect();h.state(child,'checking');h.state(child,'previous-received');
 assert.equal(h.panel.needsAttention(),true);assert.equal(h.panel.canClose(),false);assert.match(h.confirmations.at(-1),/今回のファイルはまだ提出/);
 h.allow(true);assert.equal(h.panel.canClose(),true);
 h.state(child,'sending');assert.equal(h.panel.needsAttention(),true);h.state(child,'received');assert.equal(h.panel.needsAttention(),false);
});
test('submission: 合意したiframeから提出要求を受けたときだけ理由の履歴を渡す',()=>{
  const review={v:1,events:[{checkId:'synthetic'}]};
  let snapshots=0;
  const h=setup('submission',{review:()=>{snapshots++;return review;}}),child=h.connect();
  const request={type:'file-request',requestId:'a'.repeat(32),transferId:1};
  assert.equal(h.sent.at(-1).data.gradingReview,'v1');
  h.message(h.event(child,{...request,intent:'submit'}));
  assert.equal(h.sent.at(-1).data.gradingReview,undefined);
  h.message(h.event(child,{type:'layout',layout:'integrated-v1',gradingReview:'v1'}));
  h.message(h.event(child,{...request,intent:'prepare'}));
  assert.equal(h.sent.at(-1).data.gradingReview,undefined);
  h.message(h.event(h.child(),{...request,intent:'submit'}));
  h.message(h.event(child,{...request,intent:'submit'},{origin:'https://example.com'}));
  assert.equal(snapshots,0);
  h.message(h.event(child,{...request,intent:'submit'}));
  assert.equal(h.sent.at(-1).data.gradingReview,review);
  assert.equal(snapshots,1);
  h.setCurrent(false);
  h.message(h.event(child,{...request,intent:'submit'}));
  assert.equal(h.sent.at(-1).data.type,'file-unavailable');
  assert.equal(h.sent.at(-1).data.gradingReview,undefined);
  assert.equal(snapshots,1);
  h.panel.dispose();
});
test('submission: 採点表示中もフォームを裏で準備し、結果表示後だけ操作部を見せる',async()=>{
  const h=setup('submission',{local:'complete'}),child=h.connect();
  assert.equal(h.formStage.hidden,true);assert.ok(h.frame);assert.equal(h.localHost.hidden,false);
  assert.equal(h.sent[0].data.localFeedback,'');
  h.message(h.event(child,{type:'layout',layout:'integrated-v1'}));
  assert.equal(h.formStage.hidden,true);h.finishLocal();await Promise.resolve();
  assert.equal(h.formStage.hidden,false);assert.equal(h.sent.at(-1).data.type,'local-feedback');
  assert.equal(h.sent.at(-1).data.localFeedback,'complete-v1');assert.ok(!('result' in h.sent.at(-1).data));
});
test('submission: 結果が先に出た場合は初回接続で表示済みを伝え、失敗やHTML11は省略しない',async()=>{
  for(const kind of ['complete','fallback','receipt-only']){
    const h=setup('submission',{local:kind});h.finishLocal();await Promise.resolve();h.connect();
    assert.equal(h.formStage.hidden,false);
    assert.equal(h.sent[0].data.localFeedback,kind==='complete'?'complete-v1':'');
  }
});
test('submission: 待機中に閉じた/内容が変わった場合は遅い採点応答でフォームを出さない',async()=>{
  for(const mode of ['dispose','stale']){
    const h=setup('submission',{local:'complete'}),stage=h.formStage;
    if(mode==='dispose')h.panel.dispose();else h.setCurrent(false);
    h.finishLocal();await Promise.resolve();assert.equal(stage.hidden,true);
    assert.equal(h.sent.length,0);assert.equal(h.localDisposed,mode==='dispose');
  }
});
test('submission: 信頼済みフォームの手動選択だけが旧結果を確認待ちへ置き換える',async()=>{
  const h=setup('submission',{local:'complete'}),child=h.connect();h.finishLocal();await Promise.resolve();
  const bad=h.event(child,{type:'file-mode',mode:'manual'});bad.data.bridge='bad';h.message(bad);assert.equal(h.localHost.hidden,false);
  h.message(h.event(child,{type:'file-mode',mode:'manual'}));assert.equal(h.localHost.hidden,false);assert(h.find('確認待ち'));
  const count=h.sent.length;h.message(h.event(child,{type:'file-request',requestId:'a'.repeat(32),transferId:1}));assert.equal(h.sent.length,count);
});
test('submission: 新しい受領情報表示指定は採点完了とは別に送り、受領後は上の表も隠す',async()=>{
  for(const local of ['complete','pending']){
    const h=setup('submission',{local}),child=h.connect();
    assert.equal(h.sent.find(m=>m.data.type==='connect').data.receiptDisplay,'receipt-only-v1');
    h.finishLocal();await Promise.resolve();assert.equal(h.localHost.hidden,false);
    h.message(h.event(child,{type:'layout',layout:'integrated-v1'}));
    assert.equal(h.sent.at(-1).data.localFeedback,local==='complete'?'complete-v1':'');
    h.state(child,'received');assert.equal(h.localHost.hidden,true);
  }
});
test('submission: 端末内採点の部品が読めない場合にも、提出前の確認待ち表を残す',async()=>{
  const h=setup('submission');await Promise.resolve();
  assert(h.find('確認待ち'));assert.equal(h.formStage.hidden,false);assert.equal(h.localHost.hidden,false);
});
test('submission: 受領後の照会が遅い・失敗しても親表を出し直さず、受領前の不明状態とは分ける',async()=>{
  const h=setup('submission',{local:'complete'}),child=h.connect();h.finishLocal();await Promise.resolve();
  h.state(child,'received');h.state(child,'checking');assert.equal(h.localHost.hidden,true);
  assert.equal(h.panel.canClose(),true);assert.equal(h.confirmations.length,0);
  h.state(child,'error');assert.equal(h.localHost.hidden,true);assert.equal(h.panel.canClose(),true);
  const pending=setup('submission',{local:'complete'}),other=pending.connect();pending.state(other,'checking');
  assert.equal(pending.panel.canClose(),false);assert.equal(pending.confirmations.length,1);
});
test('submission: 手動選択の通知が採点完了より先でも、後から表示済みへ戻さない',async()=>{
  const h=setup('submission',{local:'complete'}),child=h.connect();
  h.message(h.event(child,{type:'layout',layout:'integrated-v1'}));
  h.message(h.event(child,{type:'file-mode',mode:'manual'}));const count=h.sent.length;
  h.finishLocal();await Promise.resolve();assert.equal(h.localHost.hidden,false);assert(h.find('確認待ち'));assert.equal(h.formStage.hidden,false);
  assert.equal(h.sent.length,count);
});
test('submission: 専用通知のない旧フォームでも選択済みから未選択へ戻れば旧結果を隠す',async()=>{
  const h=setup('submission',{local:'complete'}),child=h.connect();
  h.message(h.event(child,{type:'layout',layout:'integrated-v1'}));h.finishLocal();await Promise.resolve();
  h.state(child,'ready');assert.equal(h.localHost.hidden,false,'最初の準備では隠さない');
  h.state(child,'loading');h.state(child,'selected');assert.equal(h.localHost.hidden,false);
  h.state(child,'ready');assert.equal(h.localHost.hidden,false);assert(h.find('確認待ち'));assert.equal(h.sent.at(-1).data.localFeedback,'');
});
