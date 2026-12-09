export const loginUrl='https://script.google.com/a/macros/gfe.kaijo.ed.jp/s/AKfycbzypkAyvoQEHOEvtl3wSob3H6pcheKQQTWGygKP539w1NqNO8lsInO9aQ0uypx3QyVS/exec?home=1';
export const pairGatewayUrl='https://script.google.com/macros/s/AKfycbyPClzS6qn65sTffk99bwTS45zSyiErpTJR-RxQoCiA1uGXh8fduKzLlGnsOM7n7Ran/exec';
let pairFrame,pairPeer,pairOrigin,pairChannel,pairReadyPromise;
const pairPending=new Map();
function resetPairConnection(){
  pairFrame?.remove();pairFrame=pairPeer=pairOrigin=pairChannel=pairReadyPromise=null;
  for(const p of pairPending.values()){clearTimeout(p.timer);p.reject(Error('NETWORK_RETRYABLE'));}pairPending.clear();
}
let frame,popup,peer,peerOrigin,channel,readyPromise,readyResolve,readyTimer;const pending=new Map();
const schoolRequestTimeout=60000;
export const isNativeGas=!!globalThis.google?.script?.run;
const googleOrigin=value=>{try{const u=new URL(value);return u.protocol==='https:'&&(u.hostname==='script.googleusercontent.com'||/^[a-z0-9-]+-script\.googleusercontent\.com$/.test(u.hostname));}catch{return false;}};
// Google can relay replies through another sandbox window in WebKit. Pin the
// entire chain to the iframe/popup we opened, as well as origin/channel/request.
function ownedWindow(source,owner){
  if(!source||!owner)return false;
  for(let depth=0;depth<8;depth++){
    if(source===owner)return true;
    try{const parent=source.parent;if(!parent||parent===source)return false;source=parent;}catch{return false;}
  }
  return false;
}
const schoolWindow=source=>ownedWindow(source,frame?.contentWindow)||ownedWindow(source,popup);
const pairingWindow=source=>ownedWindow(source,pairFrame?.contentWindow);
export async function config(){return {mode:'LIMITED_HOME_PILOT',productionAdaptersEnabled:true,loginUrl};}
export function resetConnection(){clearTimeout(readyTimer);frame?.remove();frame=peer=null;readyPromise=readyResolve=null;for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('NETWORK_RETRYABLE'));}pending.clear();}
export function openConnection(){resetConnection();channel=crypto.randomUUID();popup=window.open(loginUrl+'&channel='+channel+'&popup=1','ws-home-school-login');return popup;}
window.addEventListener('message',event=>{
  const v=event.data;if(!v||v.channel!==channel||!googleOrigin(event.origin))return;
  if(v.type==='WS_HOME_READY'&&(frame||popup)&&!peer){if(!schoolWindow(event.source))return;peer=event.source;peerOrigin=event.origin;clearTimeout(readyTimer);readyResolve?.();frame?._ready?.();return;}
  if(v.type!=='WS_HOME_RESPONSE'||!schoolWindow(event.source)||event.origin!==peerOrigin||typeof v.id!=='string')return;
  const entry=pending.get(v.id);if(!entry)return;clearTimeout(entry.timer);pending.delete(v.id);
  if(!v.result?.ok){const error=Error(v.result?.code||'HOME_UNAVAILABLE');error.status=error.message==='NOT_FOUND'?404:error.message==='HOME_FORBIDDEN'?403:400;entry.reject(error);}else entry.resolve(v.result.data||v.result);
});
async function ready(){
  if(peer&&(frame?.isConnected||popup&&!popup.closed))return;
  if(peer)resetConnection();
  if(location.origin!=='https://joho.kaijo.ed.jp')throw Error('HOME_ORIGIN_REQUIRED');
  if(popup&&!popup.closed){if(!readyPromise)readyPromise=new Promise((resolve,reject)=>{readyResolve=resolve;readyTimer=setTimeout(()=>{readyPromise=null;reject(Error('AUTH_REQUIRED'));},30000);});return readyPromise;}
  if(!readyPromise){channel=crypto.randomUUID();readyPromise=new Promise((resolve,reject)=>{
    frame=document.createElement('iframe');frame.title='学校アカウントで提出';frame.hidden=true;frame.referrerPolicy='no-referrer';
    const timer=setTimeout(()=>{resetConnection();reject(Error('AUTH_REQUIRED'));},12000);
    frame._ready=()=>{clearTimeout(timer);resolve();};frame.src=loginUrl+'&channel='+encodeURIComponent(channel);document.body.append(frame);
  });}return readyPromise;
}
export async function api(path,body,pairing=null){
  if(pairing||path==='/api/pairs/claim')return pairApi(path,body,pairing);
  if(!/^\/api\/(me|pairs(?:\/[a-f0-9-]{36}\/(?:status|approve|cancel))?|submissions(?:\/(?:by-request\/)?(?:home-)?[a-f0-9-]{36}(?:\/cancel)?)?)$/.test(path))throw Error('HOME_INVALID');
  if(isNativeGas)return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('NETWORK_RETRYABLE')),schoolRequestTimeout);
    google.script.run.withSuccessHandler(r=>{
      clearTimeout(timer);
      if(r?.ok)resolve(r.data||r);
      else {const e=Error(r?.code||'HOME_UNAVAILABLE');e.status=e.message==='NOT_FOUND'?404:e.message==='HOME_FORBIDDEN'?403:400;reject(e);}
    }).withFailureHandler(()=>{clearTimeout(timer);reject(Error('NETWORK_RETRYABLE'));}).worksheetHomeRpc(path,body);
  });
  await ready();const id=crypto.randomUUID();return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('NETWORK_RETRYABLE'));},schoolRequestTimeout);pending.set(id,{resolve,reject,timer});
    peer.postMessage({type:'WS_HOME_REQUEST',channel,id,path,body},peerOrigin);
  });
}
window.addEventListener('message',event=>{
  const v=event.data;if(!v||v.channel!==pairChannel||!googleOrigin(event.origin))return;
  if(v.type==='WS_PAIR_READY'&&pairFrame&&!pairPeer){if(!pairingWindow(event.source))return;pairPeer=event.source;pairOrigin=event.origin;pairFrame._ready();return;}
  if(v.type!=='WS_PAIR_RESPONSE'||!pairingWindow(event.source)||event.origin!==pairOrigin||typeof v.id!=='string')return;
  const p=pairPending.get(v.id);if(!p)return;clearTimeout(p.timer);pairPending.delete(v.id);
  if(v.result?.ok)p.resolve(v.result.data);else {const e=Error(v.result?.code||'HOME_UNAVAILABLE');e.status=e.message==='NOT_FOUND'?404:400;p.reject(e);}
});
async function pairReady(){
  if(pairPeer)return;if(pairReadyPromise)return pairReadyPromise;
  if(location.origin!=='https://joho.kaijo.ed.jp'||!pairGatewayUrl.startsWith('https://script.google.com/'))throw Error('PAIR_NOT_OPEN');
  pairChannel=crypto.randomUUID();
  pairReadyPromise=new Promise((resolve,reject)=>{
    pairFrame=document.createElement('iframe');pairFrame.hidden=true;pairFrame.title='Macとの一時接続';pairFrame.referrerPolicy='no-referrer';
    const timer=setTimeout(()=>{pairFrame?.remove();pairFrame=pairPeer=pairReadyPromise=null;reject(Error('NETWORK_RETRYABLE'));},20000);
    pairFrame._ready=()=>{clearTimeout(timer);resolve();};pairFrame.src=pairGatewayUrl+'?channel='+pairChannel;document.body.append(pairFrame);
  });return pairReadyPromise;
}
async function pairRequest(path,body,pairing){
  const proof=pairing?{pairId:pairing.pairId,deviceId:pairing.deviceId,capability:pairing.capability}:null;
  const timeout=path==='/api/submissions'&&body?90000:15000;
  if(isNativeGas)return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('NETWORK_RETRYABLE')),timeout);
    google.script.run.withSuccessHandler(r=>{clearTimeout(timer);if(r?.ok)resolve(r.data);else {const e=Error(r?.code||'HOME_UNAVAILABLE');e.status=e.message==='NOT_FOUND'?404:400;reject(e);}}).withFailureHandler(()=>{clearTimeout(timer);reject(Error('NETWORK_RETRYABLE'));}).worksheetHomePairRpc(path,body??null,proof);
  });
  await pairReady();const id=crypto.randomUUID();
  return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pairPending.delete(id);reject(Error('NETWORK_RETRYABLE'));},timeout);pairPending.set(id,{timer,resolve,reject});pairPeer.postMessage({type:'WS_PAIR_REQUEST',channel:pairChannel,id,path,body,proof},pairOrigin);});
}
async function pairApi(path,body,pairing){
  try{return await pairRequest(path,body,pairing);}
  catch(e){
    // Only reads and an idempotent claim may reconnect automatically. A lost
    // image-upload response is resolved by receipt lookup using the same ID.
    if(e.message!=='NETWORK_RETRYABLE')throw e;
    resetPairConnection();
    if(body!=null&&path!=='/api/pairs/claim')throw e;
    return pairRequest(path,body,pairing);
  }
}
export async function blobBase64(blob){const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(binary);}
export function messageFor(code){return {
  AUTH_REQUIRED:'学校アカウントでログインし、元の撮影画面で送信してください。画像は保持しています。',
  AUTH_CHANGED:'アカウントが変わりました。元の本人でログインし直してください。',
  HOME_FORBIDDEN:'学校のGoogleアカウントでログインしてください。',
  HOME_NOT_READY:'管理者による保存先の準備が必要です。画像は保持しています。',
  HOME_ROSTER_SCOPE:'対象の年度・学年・名簿情報を確認できません。',
  ACCOUNT_NOT_REGISTERED:'このアカウントの名簿情報を確認できません。',
  HOME_TASK_NOT_ELIGIBLE:'この用紙はログインした本人の提出対象として確認できません。',
  HOME_IMAGE_INVALID:'画像の形式・ハッシュを確認できません。補正して再試行してください。',
  HOME_OPERATION_CONFLICT:'同じ受付の画像が変更されています。画像を保持し、受付を確認してください。',
  HOME_PRIVATE_STORAGE:'非公開保存先を確認できません。管理者へお知らせください。',
  HOME_ORIGIN_REQUIRED:'学校教材サイトの撮影ページから開いてください。',
  HOME_LIMIT:'受付が混み合っているか、このアカウントの受付件数が上限に達しています。教員へお知らせください。',
  HOME_FINALIZING:'最終登録を確認しています。受付結果を確認してから、必要なら取消をやり直してください。',
  PAIR_NOT_OPEN:'Macとの接続を準備できません。ページを再読み込みしてください。',
  PAIR_INVALID:'接続用QRを確認できません。Macで新しいQRを発行してください。',
  PAIR_EXPIRED:'QRの期限を過ぎました。Macで新しいQRを発行してください。撮影画像は保持しています。',
  PAIR_CANCELLED:'Macとの接続は取り消されました。新しいQRで接続してください。',
  PAIR_ALREADY_CLAIMED:'このQRは別の接続で使用されています。Macで新しいQRを発行してください。',
  PAIR_NOT_APPROVED:'スマホとMacの確認コードが同じことを確かめ、Macで接続を承認してください。',
  PAIR_MAC_OFFLINE:'Macの接続画面を開いたままにして、接続状態を更新してください。',
  PAIR_USED:'このQRは別の提出に使用済みです。Macで新しいQRを発行してください。',
  HOME_MARK_MISMATCH:'写真の組・番号がMacでログインした本人と一致しません。マークとログイン先を確認してください。',
  DRAFT_CONFLICT:'別のタブで撮影内容が更新されました。必要な画像を保存してから、このページを再読み込みしてください。',
  NETWORK_RETRYABLE:'通信結果を確認できません。受付照会後に同じ提出を再試行できます。',
  BUSY:'受付が混み合っています。画像を保持して再試行してください。'
}[code]||'操作を完了できません。撮影画像を保持しています。接続と受付状態を確認してください。';}
