import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile,mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,join,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../../../',import.meta.url)));
const engine=process.env.HTML_MODES_ENGINE||'chromium';
const evidence=process.env.HTML_MODES_EVIDENCE_DIR||'/private/tmp/html-three-modes-'+engine;
await mkdir(evidence,{recursive:true});
const fixture=await mkdtemp('/private/tmp/html-three-mode-files-');
const home='<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>作品</title><link rel="stylesheet" href="style.css"></head><body><h1>作品</h1><a href="pages/about.html">紹介</a><img src="images/photo.png" alt="写真"></body></html>';
const about='<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>紹介</title></head><body><h1>紹介</h1><a href="../index.html">戻る</a></body></html>';
await Promise.all(['images','pages'].map(p=>mkdir(join(fixture,p))));
await mkdir(join(fixture,'pages/archive'));
await writeFile(join(fixture,'pages/archive/about.html'),about.replaceAll('紹介','過去の紹介'));
await Promise.all([writeFile(join(fixture,'index.html'),home),writeFile(join(fixture,'style.css'),'body { color: navy; background-image: url("images/photo.png"); }'),writeFile(join(fixture,'pages/about.html'),about),writeFile(join(fixture,'html16-01.html'),home),writeFile(join(fixture,'images/photo.png'),await readFile(join(root,'html/images/seaside-park.png')))]);
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{const url=new URL(req.url,'http://localhost');let path=decodeURIComponent(url.pathname);if(path.endsWith('/'))path+='index.html';const file=resolve(root,'.'+path);if(!file.startsWith(root+sep))throw Error();const raw=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(raw);}catch{res.writeHead(404).end();}
});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
const origin='http://127.0.0.1:'+server.address().port,base=origin+'/tools/htmleditor/';
const browser=engine==='webkit'?await webkit.launch():await chromium.launch(existsSync('/Applications/Google Chrome.app')?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}:{});
const context=await browser.newContext({viewport:{width:1440,height:950},acceptDownloads:true});
const report={engine,checks:[],errors:[],gasRequests:[],documentRequests:[],blocked:[]};
context.on('page',page=>page.on('pageerror',error=>report.errors.push(error.message)));
await context.route('**/*',route=>{
 const url=new URL(route.request().url());
 if(url.origin===origin||['blob:','data:','about:'].includes(url.protocol))return route.continue();
 if(url.hostname==='docs.google.com'){report.documentRequests.push(url.href);return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><h1>要項の表示試験</h1></body></html>'});}
 if(/script\.google(?:usercontent)?\.com$/.test(url.hostname))report.gasRequests.push(url.href);
 report.blocked.push(url.origin);return route.abort();
});
if(engine==='chromium')await context.addInitScript(()=>{
 window.showDirectoryPicker=async()=>{
  const mode=new URL(location.href).searchParams.get('mode') || (new URL(location.href).searchParams.has('lesson')?'lesson':'free');
  return (await navigator.storage.getDirectory()).getDirectoryHandle(mode==='final'?'HTML最終課題':mode==='lesson'?'HTML実習':'自由編集',{create:true});
 };
 window.showOpenFilePicker=async()=>[(await window.showDirectoryPicker()).getFileHandle('index.html')];
});
const idle=async page=>{await page.waitForSelector('html[data-editor-ready="true"]');await page.waitForFunction(()=>!document.querySelector('#app').hasAttribute('aria-busy'));};
const current=page=>page.evaluate(()=>document.querySelector('.CodeMirror')?.CodeMirror.getValue());
const setCode=(page,value)=>page.evaluate(value=>document.querySelector('.CodeMirror').CodeMirror.setValue(value),value);
const currentMode=async page=>{assert.equal(await page.locator('#editorModeControl,#editorModeLabel').count(),0);return page.evaluate(()=>document.body.className.match(/\bmode-(lesson|final|free)\b/)?.[1]);};
const ok=name=>{report.checks.push(name);console.log(name);};
async function projectHeader(page){
 const boxes=await page.evaluate(()=>{
  const rect=id=>{const {x,y,width,bottom}=document.getElementById(id).getBoundingClientRect();return {x,y,width,bottom};};
  return {header:rect('editorHeader'),toolbar:rect('toolbar'),left:rect('leftPane'),main:rect('mainContainer'),viewport:innerWidth};
 });
 assert(Math.abs(boxes.toolbar.x)<1 && Math.abs(boxes.toolbar.width-boxes.viewport)<1,'共通ヘッダーは左列を含む全幅');
 assert(boxes.main.y>=boxes.header.bottom-1,'3列は共通ヘッダーの下');
 if(await page.locator('#leftPane').isVisible())assert(boxes.left.y>=boxes.header.bottom-1,'ファイル一覧もヘッダーの下');
 return boxes.toolbar;
}
const pages=[];
try{
 const free=await context.newPage();pages.push(free);await free.goto(base);await idle(free);
 assert.equal(await currentMode(free),'free');
 assert.equal(await free.locator('#submitBtn').isVisible(),false);assert.equal(await free.locator('#taskDownloadBtn').isVisible(),false);
 assert.equal(await free.locator('#finalTemplateBtn').isVisible(),false);
 assert(!await free.locator('#folderFinderBtn').isVisible());
 assert.equal(await free.locator('.identity-alert:visible').count(),0);assert.equal(await free.locator('.identity-toolbar').count(),0);
 assert.equal(await free.locator('#lessonIframe').getAttribute('src'),null);assert.equal(await current(free),'');
 await projectHeader(free);
 ok('通常URLは学校連携なしの空の自由編集で起動');
 for (const id of ['html11','html16']) {
  const entry=await context.newPage();pages.push(entry);await entry.goto(origin+'/'+id+'.html');await idle(entry);
  assert.equal(await currentMode(entry),'lesson');assert.match(entry.url(),new RegExp('lesson='+id));
  assert.equal(await entry.locator('#finalTemplateBtn').isVisible(),false);
  const boxes=await entry.evaluate(()=>['toolbar','leftPane','workspace'].map(id=>{const {x,y,width}=document.getElementById(id).getBoundingClientRect();return {x,y,width};}));
  assert(boxes[0].x>=boxes[1].x+boxes[1].width,'実習の解説パネルはヘッダーから独立');
  assert(Math.abs(boxes[0].x-boxes[2].x)<1);
 }
 ok('教材HTML11・16からの既存入口は実習モードで起動');
 const final=await context.newPage();pages.push(final);await final.goto(base+'?mode=final');await idle(final);
 assert.equal(await currentMode(final),'final');assert(await final.locator('#submitBtn').isDisabled());
 assert.equal(await final.locator('.identity-toolbar').count(),0);assert.equal(await final.locator('#lessonIframe').getAttribute('src'),null);
 const headerBefore=await projectHeader(final);
 assert(!await final.locator('#folderFinderBtn').isVisible());
 assert.equal(await final.locator('#leftPane').evaluate(el=>el.offsetWidth),250);
 assert.equal(await final.locator('#toolbar #finalModeStatus').innerText(),'最終課題');
 assert.equal(await final.locator('#openFilesBtn').isVisible(),false);
 assert.equal(await final.locator('#viewMenu #lessonPickerBtn').count(),1);
 await final.locator('#splitLeft').focus();await final.keyboard.press('Enter');assert(await final.locator('body').evaluate(n=>n.classList.contains('left-collapsed')));
 assert.deepEqual(await projectHeader(final),headerBefore);
 await final.keyboard.press('Enter');await final.keyboard.press('ArrowLeft');
 assert.deepEqual(await projectHeader(final),headerBefore);
 ok('作品の共通ヘッダーは全幅で、左列の折りたたみ・幅変更でも移動しない');
 await final.locator('#assignmentDocBtn').click();await final.frameLocator('.assignment-document').locator('h1').waitFor();
 assert.match(await final.locator('#actionBody').getByRole('link',{name:'別タブで開く',exact:true}).getAttribute('href'),/1zUbnH1Li4gzoSCc99tQWuHX2UJVbjM8AGcnZVvQNkUI\/edit\?tab=t.0#heading=/);
 assert.equal(report.documentRequests.length,1);assert.match(report.documentRequests[0],/\/preview\?tab=t.0$/);
 await final.locator('[data-choice="close"]').click();await idle(final);assert.equal(await final.locator('#assignmentDocBtn').evaluate(n=>n===document.activeElement),true);
 ok('最終課題は専用URL・要項モーダルと別タブの入口・提出停止');
 const templateButton = final.locator('#finalTemplateBtn');
 const startButton = final.locator('#practiceOpenBtn');
 const templateSource = await final.evaluate(() => window.HTML_FINAL_PROJECT_CONFIG.templateSource);
 if (engine === 'chromium') {
  await templateButton.click();
  assert.match(await final.locator('#toast').innerText(), /フォルダを接続/);
  assert.equal(await startButton.innerText(),'作品フォルダを接続…');
  await startButton.click();
  await idle(final);
  assert.equal(await startButton.innerText(),'テンプレートを取得');
  assert.equal(await final.locator('#projectPanelIntro').isVisible(),false);
  await final.setViewportSize({width:390,height:950});
  assert.equal(await final.locator('#centerPane').isVisible(),false);
  assert.equal(await final.locator('#rightPane').isVisible(),false);
  await startButton.click();
  await idle(final);
  const indexEntry = final.locator('#finalFileTree button').filter({hasText:/^index\.html$/});
  assert(await indexEntry.isVisible());
  assert.equal(await current(final),'');
  const notice = await final.locator('#toast').boundingBox();
  assert(notice.x >= 0 && notice.x + notice.width <= 391);
  assert.equal(await final.evaluate(async () => {
   const folder = await window.showDirectoryPicker();
   return (await (await folder.getFileHandle('index.html')).getFile()).text();
  }),templateSource);
  await final.locator('#paneNav button[data-pane="center"]').click();
  assert.equal(await startButton.innerText(),'index.htmlを開く');
  await startButton.click();
  await idle(final);
  assert.equal(await current(final),templateSource);
  await setCode(final,templateSource.replace('{観光地の名称}','編集中の作品'));
  await final.setViewportSize({width:1440,height:950});
  await final.evaluate(async rows=>{
   const dir=await window.showDirectoryPicker();
   const images=await dir.getDirectoryHandle('images',{create:true});
   const photo=await(await images.getFileHandle('photo.png',{create:true})).createWritable();
   await photo.write(await(await fetch('/html/images/seaside-park.png')).blob());
   await photo.close();
   for(const [path,body] of rows){
    let dest=dir;
    const parts=path.split('/');
    for(const part of parts.slice(0,-1)) dest=await dest.getDirectoryHandle(part,{create:true});
    const writable=await(await dest.getFileHandle(parts.at(-1),{create:true})).createWritable();
    await writable.write(body);
    await writable.close();
   }
  },[['index.html',home],['style.css','body{color:navy}'],['pages/about.html',about],['pages/archive/about.html',about.replaceAll('紹介','過去の紹介')]]);
  await templateButton.click();
  await idle(final);
  assert.match(await final.locator('#toast').innerText(), /index\.html があり/);
  assert.equal(await current(final),templateSource.replace('{観光地の名称}','編集中の作品'));
  assert.equal(await final.evaluate(async () => {
   const folder = await window.showDirectoryPicker();
   return (await (await folder.getFileHandle('index.html')).getFile()).text();
  }),home);
  await final.locator('#projectRefreshBtn').click();
  await idle(final);
  await indexEntry.click();
  await idle(final);
  assert.equal(await final.locator('#fileTabs [role=tab]').count(),1);
  assert.match(await current(final),/編集中の作品/);
  assert(!await final.locator('#fileTabsBar').isVisible());
  assert(await final.locator('#dirtyMark').isVisible());
  assert(await final.locator('#saveBtn').isEnabled());
  await final.locator('.current-project-file .close-file-tab').click();
  await final.locator('[data-choice="cancel"]').click();await idle(final);
  assert.match(await current(final),/編集中の作品/);
  await final.locator('.current-project-file .close-file-tab').click();
  await final.locator('[data-choice="discard"]').click();
  await idle(final);
  assert.equal(await final.locator('#fileTabsBar').isVisible(),false);
  assert.equal(await final.locator('.current-project-file .close-file-tab').count(),0);
  await indexEntry.click();await idle(final);
  ok('最終課題のテンプレートを接続先に保存し、作業中の内容と同名ファイルを保護');
 } else {
  const [downloaded] = await Promise.all([final.waitForEvent('download'),templateButton.click()]);
  assert.equal(downloaded.suggestedFilename(),'index.html');
  assert.equal(await readFile(await downloaded.path(),'utf8'),templateSource);
  await final.locator('#directoryInput').setInputFiles(fixture);
  await idle(final);
  await final.locator('#finalFileTree button').filter({hasText:/^index\.html$/}).click();
  await idle(final);
  ok('直接保存に未対応のブラウザでは index.html をダウンロード');
 }
 assert.equal(await current(final),home);await final.frameLocator('#previewIframe').locator('h1').waitFor();
 const tabBar=final.locator('#fileTabsBar'), editorPanel=final.locator('#editorContainer');
 const singleClose=final.locator('.current-project-file').getByRole('button',{name:'index.html を閉じる',exact:true});
 assert(!await tabBar.isVisible());
 assert(await singleClose.isVisible());
 assert.equal(await editorPanel.getAttribute('role'),null);
 const singleHeight=(await editorPanel.boundingBox()).height;
 const tree=final.locator('#finalFileTree');
 const finder=final.getByRole('button',{name:'Finderで開く方法',exact:true});
 const folderName=engine==='chromium'?'HTML最終課題':fixture.split('/').pop();
 assert.equal(await final.locator('#projectFolderName').innerText(),folderName);
 assert(await finder.isVisible());
 const branch=path=>tree.locator('details[data-folder="'+path+'"]');
 const activePath=()=>tree.locator('[aria-current="true"]').getAttribute('data-path');
 const nested=branch('pages/archive').getByRole('button',{name:'about.html',exact:true});
 assert.equal(await activePath(),'index.html');
 assert.deepEqual(await tree.locator(':scope > ul > li > details > summary').allTextContents(),['images(1)','pages']);
 assert.equal(await tree.locator(':scope > ul > li').first().innerText(),engine==='chromium'?'index.html':'html16-01.html');
 assert.equal(await branch('images').evaluate(node=>node.open),false);
 await branch('images').locator('summary').click();
 const photoEntry=branch('images').getByRole('button',{name:'photo.png',exact:true});
 await setCode(final,home+'<!--写真を確認-->');
 await finder.press('Enter');
 const finderDialog=final.getByRole('dialog',{name:'Finderで開く方法'});
 await finderDialog.waitFor({timeout:4000});
 const guide=await finderDialog.innerText();
 assert(guide.includes('「'+folderName+'」'));
 assert.match(guide,/⇧⌘O[\s\S]*サイドバーに登録[\s\S]*よく使う項目.*ドラッグ/);
 assert.equal(guide.includes('「HTML実習」'),engine==='chromium');
 await final.screenshot({path:join(evidence,'folder-finder.png')});
 await final.keyboard.press('Escape');await idle(final);
 assert(await finder.evaluate(n=>n===document.activeElement));
 assert(await branch('images').evaluate(n=>n.open));
 assert.equal(await current(final),home+'<!--写真を確認-->');
 ok('Finder案内は選択したフォルダ名とサイドバー登録手順を表示し、閉じた後もフォーカス、一覧、未保存の編集を保持');
 await photoEntry.click();
 await final.locator('#imageDetails').filter({hasText:/photo\.png\s+\d+ × \d+ px/}).waitFor({timeout:5000});
 assert.equal(await final.locator('#previewContainer').isVisible(),false);
 assert.equal(await activePath(),'index.html');
 assert.equal(await current(final),home+'<!--写真を確認-->');
 assert(await final.locator('#dirtyMark').isVisible());
 await final.screenshot({path:join(evidence,'final-image.png')});
 await final.locator('#closeImageBtn').click();
 assert.equal(await final.locator('#previewContainer').isVisible(),true);
 await setCode(final,home);
 ok('画像だけを表示して寸法を確認しても、編集中のファイルと未保存の内容を維持');
 assert.equal(await tree.locator('details[data-folder="pages"] details[data-folder="pages/archive"]').count(),1);
 const pagesToggle=branch('pages').locator(':scope > summary');
 // WebKitは閉じたdetails内の孫要素にも以前の矩形を返す。親の開閉状態と実際の高さを確認する。
 const pagesCollapsed=()=>pagesToggle.evaluate(el=>!el.parentElement.open && el.parentElement.offsetHeight===el.offsetHeight);
 await pagesToggle.focus();await final.keyboard.press('Enter');
 assert(await pagesCollapsed());
 if(engine==='chromium'){
  await final.evaluate(async()=>{await (await window.showDirectoryPicker()).getDirectoryHandle('styles',{create:true});});
 }
 await final.locator('#projectRefreshBtn').click();await idle(final);
 assert(await pagesCollapsed());
 if(engine==='chromium')assert(await branch('images').evaluate(node=>node.open));
 if(engine==='chromium')assert(await branch('styles').getByText('空のフォルダ').isVisible());
 await pagesToggle.click();
 await nested.click();await idle(final);
 assert(await tabBar.isVisible());
 assert.equal(await final.locator('#fileTabs [role=tab]:visible').count(),2);
 assert(!await singleClose.isVisible());
 assert(await final.locator('#saveAllBtn').isVisible());
 assert.equal(await editorPanel.getAttribute('role'),'tabpanel');
 assert((await editorPanel.boundingBox()).height<singleHeight);
 assert.equal(await activePath(),'pages/archive/about.html');
 assert.equal(await current(final),about.replaceAll('紹介','過去の紹介'));
 await setCode(final,about+'<!-- 未保存 -->');
 const fileTab=path=>final.locator('#fileTabs [role=tab]').filter({has:final.getByText(path,{exact:true})});
 const closeFile=path=>final.locator('#fileTabs').getByRole('button',{name:path+' を閉じる',exact:true});
 await final.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setCursor({line:0,ch:4}));
 await tree.locator('[data-path="pages/about.html"]').click();
 await idle(final);
 assert.equal(await activePath(),'pages/about.html');
 assert(await fileTab('pages/about.html').isVisible());
 assert(await fileTab('pages/archive/about.html').locator('.tab-modified').isVisible());
 await closeFile('pages/archive/about.html').click();
 await final.locator('[data-choice="cancel"]').click();await idle(final);
 assert.equal(await activePath(),'pages/about.html');
 await fileTab('pages/archive/about.html').click();await idle(final);
 assert.equal(await activePath(),'pages/archive/about.html');
 assert.equal(await current(final),about+'<!-- 未保存 -->');
 assert.equal(await final.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.getCursor().ch),4);
 await final.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.undo());
 assert.equal(await current(final),about.replaceAll('紹介','過去の紹介'));
 await final.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.redo());
 assert.equal(await current(final),about+'<!-- 未保存 -->');
 await tree.locator('[data-path="index.html"]').click();
 await idle(final);
 await closeFile('pages/archive/about.html').click();
 await final.locator('[data-choice="discard"]').click();await idle(final);
 assert.equal(await activePath(),'index.html');
 await closeFile('pages/about.html').click();await idle(final);
 assert(!await tabBar.isVisible());
 assert(await singleClose.isVisible());
 assert.equal(await editorPanel.getAttribute('aria-labelledby'),null);
 assert.equal(await current(final),home);
 assert.equal((await editorPanel.boundingBox()).height,singleHeight);
 ok('1ファイルでは閉じるボタンを残し、2ファイル目でタブバーを表示。1つに戻ると編集領域も復元');
 ok('同名タブの識別・カーソルと履歴の独立・非選択タブのキャンセルと破棄');
 const paneTops=await final.evaluate(()=>['leftPane','centerPane','rightPane'].map(id=>document.getElementById(id).getBoundingClientRect().top));
 assert(paneTops.every(top=>Math.abs(top-paneTops[0])<1),'ヘッダーの下に3列を揃える');
 await final.screenshot({path:join(evidence,'header-final-desktop.png'),fullPage:true});
 await final.frameLocator('#previewIframe').getByRole('link',{name:'紹介',exact:true}).click();await final.frameLocator('#previewIframe').getByRole('heading',{name:'紹介',exact:true}).waitFor();
 assert.equal(await current(final),home);assert.equal(new URL(final.url()).search,'?mode=final');
 ok('作品の階層HTMLを開き、リンクはプレビュー内だけ移動');
 const previewFrame=final.frameLocator('#previewIframe');
 const back=final.getByRole('button',{name:'編集中のページに戻る',exact:true});
 const linked=final.locator('#previewNavigation');
 const drawer=final.locator('#fileDrawerBtn');
 const layoutAt=async(width,mode)=>{
  await final.setViewportSize({width,height:950});
  await final.locator('body[data-layout="'+mode+'"]').waitFor();
  await final.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1);
 };
 const storedLayout=()=>final.evaluate(()=>localStorage.getItem('joho.htmleditor.layout.v1.final'));
 assert.equal(await linked.locator('#linkedFileName').innerText(),'pages/about.html');
 assert(!await final.locator('#previewNotice').isVisible());
 const draft=home.replace('<h1>作品','<h1>未保存の作品');
 await setCode(final,draft);
 await final.locator('#splitLeft').press('ArrowRight');
 const leftWidth=(await final.locator('#leftPane').boundingBox()).width;
 await final.locator('#splitLeft').press('Enter');
 const wideState=await storedLayout();
 for(const width of [1050,850,720,680]){
  await layoutAt(width,'split');
  assert(await drawer.isVisible() && await back.isVisible());
  assert(!await final.locator('#paneNav').isVisible() && !await final.locator('#leftPane').isVisible());
  const editorBox=await final.locator('#centerPane').boundingBox(),previewBox=await final.locator('#rightPane').boundingBox();
  assert(editorBox.width>=280 && previewBox.width>=240 && previewBox.x>editorBox.width);
 }
 await final.screenshot({path:join(evidence,'final-split-link.png')});
 await drawer.click();
 assert.equal(await drawer.getAttribute('aria-expanded'),'true');
 assert(await final.locator('#workspace').evaluate(node=>node.inert));
 const notice=await final.locator('#toast').boundingBox(),panelBox=await final.locator('#leftPane').boundingBox();
 if(notice)assert(notice.x>=panelBox.x+panelBox.width,'開いたファイル一覧に通知を重ねない');
 await final.screenshot({path:join(evidence,'final-drawer.png')});
 await finder.click();await finderDialog.waitFor();
 await final.keyboard.press('Escape');await idle(final);
 assert.equal(await drawer.getAttribute('aria-expanded'),'true');
 assert(await finder.evaluate(n=>n===document.activeElement));
 await final.keyboard.press('Escape');
 assert(await drawer.evaluate(node=>node===document.activeElement));
 await drawer.click();
 await final.locator('#fileDrawerBackdrop').click({position:{x:640,y:200}});
 assert.equal(await storedLayout(),wideState);
 const separator=await final.locator('#splitRight').boundingBox();
 const grip=separator.x+separator.width/2;
 await final.mouse.move(grip,300);
 await final.mouse.down();
 await final.mouse.move(grip+25,300,{steps:5});
 await final.mouse.up();
 assert((await final.locator('#splitRight').boundingBox()).x>separator.x+15);
 await final.locator('#splitRight').press('ArrowRight');
 assert(JSON.parse(await storedLayout()).rightRatio<.5);
 await final.locator('#splitRight').press('Enter');
 const collapsed=await storedLayout();
 assert(!await final.locator('#rightPane').isVisible());
 await drawer.click();
 await layoutAt(679,'tabs');
 assert(!await final.locator('#workspace').evaluate(node=>node.inert));
 await final.locator('#paneNav [data-pane="left"]').click();
 assert(await tree.isVisible());
 await layoutAt(390,'tabs');
 await finder.click();await finderDialog.waitFor();
 assert(await finderDialog.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 await final.screenshot({path:join(evidence,'folder-finder-390.png')});
 await finderDialog.getByRole('button',{name:'閉じる'}).click();await idle(final);
 await final.locator('#paneNav [data-pane="right"]').click();
 assert.equal(await linked.locator('#linkedFileName').innerText(),'pages/about.html');
 await back.click();
 await previewFrame.getByRole('heading',{name:'未保存の作品'}).waitFor();
 assert(!await linked.isVisible());
 await final.locator('#paneNav [data-pane="center"]').click();
 assert.equal(await current(final),draft);
 assert.equal(await storedLayout(),collapsed);
 await layoutAt(1440,'wide');
 assert(!await final.locator('#leftPane').isVisible() && !await final.locator('#rightPane').isVisible());
 await final.locator('#splitLeft').press('Enter');
 await final.locator('#splitRight').press('Enter');
 assert.equal((await final.locator('#leftPane').boundingBox()).width,leftWidth);
 assert(await final.locator('#dirtyMark').isVisible());
 await previewFrame.getByRole('link',{name:'紹介'}).click();
 await previewFrame.getByRole('link',{name:'戻る'}).click();
 await previewFrame.getByRole('heading',{name:'未保存の作品'}).waitFor();
 assert(!await linked.isVisible());
 await setCode(final,home);
 await layoutAt(900,'split');
 await drawer.click();
 ok('最終課題の3列・2列・タブを移動しても列設定と未保存内容を保持し、ボタンと作品内リンクで元のページへ戻る');
 const cssEntry=final.locator('#finalFileTree button').filter({hasText:/^style\.css$/});
 const cssCopies=()=>final.evaluate(()=>HtmlEditorRecovery.create(localStorage).list().items
  .filter(item=>item.mode==='final'&&item.fileName==='style.css'&&item.kind==='auto'));
 await cssEntry.click();await idle(final);
 assert.equal(await drawer.getAttribute('aria-expanded'),'false');
 assert.equal(await activePath(),'style.css');
 await layoutAt(1440,'wide');
 for(let i=0;i<4;i++){
  await closeFile('style.css').click();await idle(final);
  await cssEntry.click();await idle(final);
 }
 const pageSelect=final.locator('#previewPage');
 assert.equal(await pageSelect.inputValue(),'index.html');
 const pickerClear=async()=>{
  const tip=await final.locator('#toast').boundingBox(), picker=await pageSelect.boundingBox();
  assert(tip && picker && (tip.y+tip.height<=picker.y || tip.y>=picker.y+picker.height),'通知がHTML選択欄に重ならない');
  const view=await final.locator('#viewMenu').boundingBox(), settings=await final.locator('#displayMenuWrap').boundingBox();
  assert(tip.x>view.x+view.width && tip.x+tip.width<settings.x && tip.y+tip.height<=view.y+view.height+1,'広い画面では通知を上部の空きに収める');
 };
 await pickerClear();
 await final.locator('#previewIframe').hover();
 assert.equal(await final.locator('.joho-tip.show').count(),0);
 assert.equal(await final.locator('#previewIframe').getAttribute('title'),'Webページプレビュー');
 const checkColor=color=>final.waitForFunction(color=>{
  const page=document.querySelector('#previewIframe').contentDocument;
  return page?.querySelector('h1')?.textContent==='作品' && getComputedStyle(page.body).color===color;
 },color,{timeout:5000});
 await checkColor('rgb(0, 0, 128)');
 // WebKitで切り替え直後に空のページが残らないことも確認する。
 for(let round=0;round<4;round++){
  await pageSelect.selectOption('pages/about.html');
  await final.frameLocator('#previewIframe').getByRole('heading',{name:'紹介'}).waitFor({timeout:5000});
  assert.match(await final.locator('#previewNotice').innerText(),/style\.css を読み込んでいません/);
  assert.equal(await activePath(),'style.css');
  await pageSelect.selectOption('index.html');
  await checkColor('rgb(0, 0, 128)');
 }
 await final.screenshot({path:join(evidence,'final-css.png')});
 const copies=await cssCopies();
 assert.equal(copies.length,1);assert.equal(copies[0].content,await current(final));
 assert.equal(await final.locator('#recoveryWarning').isVisible(),false);
 await setCode(final,'body { color: blue; }');
 await final.locator('#runBtn').click();await idle(final);
 await checkColor('rgb(0, 0, 255)');
 assert(await final.locator('#dirtyMark').isVisible());
 await previewFrame.getByRole('link',{name:'紹介'}).click();
 await back.waitFor();
 assert.match(await final.locator('#previewNotice').innerText(),/style\.css を読み込んでいません/);
 await back.click();
 await checkColor('rgb(0, 0, 255)');
 assert.equal(await activePath(),'style.css');
 assert.equal(await pageSelect.inputValue(),'index.html');
 assert(!await linked.isVisible());
 ok('CSS編集中もリンク先の案内と警告を分け、選択中のHTMLと未保存CSSに戻る');
 if(engine==='chromium') {
  const diskCss=()=>final.evaluate(async()=> (await (await (await window.showDirectoryPicker()).getFileHandle('style.css')).getFile()).text());
  assert.equal(await diskCss(),'body{color:navy}');
  await setCode(final,'body { color: green; }');
  await final.locator('#saveBtn').click();await idle(final);
  await checkColor('rgb(0, 128, 0)');
  await pickerClear();
  assert.equal(await diskCss(),'body { color: green; }');
  assert.equal(await final.locator('#dirtyMark').isVisible(),false);
  await setCode(final,'body { color: blue; }');
 }
 ok('CSS編集中に対象HTMLを切替、更新で下書きを確認し、直接保存時は保存したCSSを反映');
 await final.locator('#finalFileTree button').filter({hasText:/^index\.html$/}).click();
 await idle(final);
 await checkColor('rgb(0, 0, 255)');
 assert(await fileTab('style.css').locator('.tab-modified').isVisible());
 const afterEdit=await cssCopies();
 assert.equal(afterEdit.length,2);assert(afterEdit.some(item=>item.content==='body { color: blue; }'));
 assert(afterEdit.some(item=>item.docId===copies[0].docId&&item.content===copies[0].content));
 ok('CSSを5回開いても未編集の控えは1件で、再読込後の未保存編集は別に保持');
 const edited=home.replace('</body>','<p>未保存の編集</p></body>');await setCode(final,edited);await final.waitForTimeout(650);
 await fileTab('index.html').press('ArrowRight');await idle(final);
 assert.equal(await current(final),'body { color: blue; }');
 await previewFrame.getByText('未保存の編集').waitFor({timeout:5000});
 await checkColor('rgb(0, 0, 255)');
 assert.equal(await final.locator('#fileTabs .tab-modified:visible').count(),2);
 const [project]=await Promise.all([context.waitForEvent('page'),final.locator('#openPreviewTabBtn').click()]);
 await project.frameLocator('#projectPreviewFrame').getByText('未保存の編集').waitFor({timeout:8000});
 assert(await project.locator('#projectPreviewUnsaved').isVisible());
 await project.waitForFunction(()=>{
  const frame=document.querySelector('#projectPreviewFrame').contentDocument;
  return frame?.body && getComputedStyle(frame.body).color==='rgb(0, 0, 255)';
 },null,{timeout:5000});
 await project.close();await idle(final);
 await fileTab('style.css').press('Home');await idle(final);
 assert.equal(await current(final),edited);
 ok('矢印とHomeでタブを切り替え、未保存のHTMLとCSSをプレビューと別タブの両方に反映');
 await final.locator('#viewMenu > summary').click();
 await final.locator('#lessonPickerBtn').click();
 const [lesson]=await Promise.all([context.waitForEvent('page'),final.locator('#actionBody a').filter({hasText:'1-6.'}).click()]);pages.push(lesson);await idle(lesson);
 assert.equal(await currentMode(lesson),'lesson');assert.match(await lesson.locator('#lessonIframe').getAttribute('src'),/html16\.html/);
 assert.equal(await current(lesson),'');assert.equal(await current(final),edited);assert(await final.locator('#dirtyMark').isVisible());
 await final.locator('[data-choice="close"]').click();await idle(final);
 ok('最終課題から実習は別タブ、元の未保存内容・作品フォルダを維持');
 await lesson.locator('#displayMenuWrap > summary').click();const [otherFinal]=await Promise.all([context.waitForEvent('page'),lesson.locator('#finalModeLink').click()]);pages.push(otherFinal);await idle(otherFinal);
 assert.equal(await currentMode(otherFinal),'final');assert.equal(await current(otherFinal),'');assert.match(lesson.url(),/lesson=html16/);
 if(engine==='chromium'){
  assert.equal(await otherFinal.locator('#practiceOpenBtn').innerText(),'前回のファイルを開く');
  assert.equal(await otherFinal.locator('#emptyStateMessage').innerText(),'index.html');
  await otherFinal.locator('#practiceOpenBtn').click();await idle(otherFinal);
  assert.equal(await current(otherFinal),home);
  await otherFinal.locator('[data-path="pages/about.html"]').click();await idle(otherFinal);
  await otherFinal.reload();await idle(otherFinal);
  assert.equal(await current(otherFinal),'');
  assert.equal(await otherFinal.locator('#emptyStateMessage').innerText(),'pages/about.html');
  assert.equal(await otherFinal.locator('#openIndexBtn').isVisible(),true);
  await otherFinal.locator('#openIndexBtn').click();await idle(otherFinal);
  assert.equal(await current(otherFinal),home);
  ok('前回のファイルはパスだけを示し、本人の操作で再開。index.htmlも直接開ける');
 }
 assert.equal(await lesson.locator('#displayMenuWrap').evaluate(n=>n.open),false);
 ok('実習から最終課題も別タブで開き、ファイルは自動で開かない');
 async function createFinalFile(name){
  await final.locator('#newProjectFileBtn').click();await final.locator('#newFileName').fill(name);await final.locator('[data-choice="create"]').click();
  await final.waitForFunction(name=>document.querySelector('#currentFileLabel').textContent===name,name);
  await idle(final);
 }
 async function discardTab(path){
  await closeFile(path).click();await final.locator('[data-choice="discard"]').click();await idle(final);
 }
 await createFinalFile('draft.css');
 await setCode(final,'body {color:purple}');
 await createFinalFile('draft.html');
 const unsavedPage=home.replace('style.css','draft.css').replace('紹介</a>','紹介</a>\n'+'<p>段落</p>\n'.repeat(130));
 await setCode(final,unsavedPage);
 await final.locator('#runBtn').click();await idle(final);
 await checkColor('rgb(128, 0, 128)');
 const scroll=()=>final.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.getScrollInfo().top);
 await final.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.scrollTo(null,600));
 const top=await scroll();assert(top>100);
 await fileTab('draft.css').click();await idle(final);
 assert.equal(await pageSelect.inputValue(),'draft.html');
 await checkColor('rgb(128, 0, 128)');
 assert.equal(await scroll(),0);
 await fileTab('draft.html').click();await idle(final);
 assert(Math.abs(await scroll()-top)<3);
 await layoutAt(390,'tabs');
 await final.locator('#paneNav button[data-pane="center"]').click();
 await final.waitForFunction(()=>{
  const list=document.querySelector('#fileTabs'), rect=list.getBoundingClientRect();
  const tab=list.querySelector('.active').getBoundingClientRect();
  return tab.left>=rect.left-1 && tab.right<=rect.right+1;
 },null,{timeout:4000});
 assert(await final.locator('#saveAllBtn').isVisible());
 await final.screenshot({path:join(evidence,'file-tabs-390.png')});
 await layoutAt(1440,'wide');
 await fileTab('index.html').click();await idle(final);
 await setCode(final,edited.replace('pages/about.html','draft.html'));
 await final.locator('#runBtn').click();await idle(final);
 await previewFrame.getByRole('link',{name:'紹介'}).click();
 await back.waitFor({timeout:5000});await checkColor('rgb(128, 0, 128)');
 assert.equal(await final.locator('#linkedFileName').innerText(),'draft.html');
 await back.click();await checkColor('rgb(0, 0, 255)');
 await setCode(final,edited);
 await discardTab('draft.css');await discardTab('draft.html');
 ok('作成直後のHTMLとCSS、リンク、スクロール位置と390px幅でのタブ表示を確認');
 if(engine==='chromium'){
  const readDisk=name=>final.evaluate(async name=>(await(await(await window.showDirectoryPicker()).getFileHandle(name)).getFile()).text(),name);
  await final.locator('.CodeMirror').click();await final.keyboard.press('Meta+s');await idle(final);
  assert.match(await final.locator('#toast').innerText(),/Macのファイルに保存しました/);
  const disk=await final.evaluate(async()=>await(await(await window.showDirectoryPicker()).getFileHandle('index.html')).getFile().then(f=>f.text()));assert.equal(disk,edited);
  assert.equal(await readDisk('style.css'),'body { color: green; }');
  await final.evaluate(()=>{
   window.previousPicker=window.showDirectoryPicker;
   window.showDirectoryPicker=async()=>{throw new DOMException('cancelled','AbortError');};
  });
  await final.locator('#displayMenuWrap > summary').click();await final.locator('#settingsFolderBtn').click();
  await final.locator('[data-choice="discard"]').click();await idle(final);
  await final.evaluate(()=>{window.showDirectoryPicker=window.previousPicker;});
  assert.equal(await current(final),edited);
  assert(await fileTab('style.css').locator('.tab-modified').isVisible());
  assert.equal(await final.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
  await final.locator('#displayMenuWrap > summary').click();await final.locator('#disconnectBtn').click();
  await final.locator('[data-choice="cancel"]').waitFor();
  assert.match(await final.locator('#actionBody').innerText(),/style\.css/);
  await final.keyboard.press('Escape');await idle(final);
  assert.equal(await current(final),edited);
  await setCode(final,home);
  await final.locator('#saveAllBtn').click();await idle(final);
  assert.equal(await readDisk('index.html'),home);
  assert.equal(await readDisk('style.css'),'body { color: blue; }');
  assert(await final.locator('#saveAllBtn').isDisabled());
  assert.equal(await final.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
  ok('⌘Sは選択中だけ保存。非選択の未保存タブも離脱警告・接続解除の確認・一括保存の対象');
  await fileTab('style.css').click();await idle(final);
  const cssDraft='body{color:teal}';
  await setCode(final,cssDraft);
  await fileTab('index.html').click();await idle(final);await setCode(final,edited);
  await final.evaluate(async()=>{
   const dir=await window.showDirectoryPicker();
   const writer=await(await dir.getFileHandle('style.css')).createWritable();
   await writer.write('body{color:orange}');await writer.close();
  });
  await final.locator('#saveAllBtn').click();await idle(final);
  assert.match(await final.locator('#toast').innerText(),/1件.*style\.css.*別の操作/);
  assert.equal(await readDisk('index.html'),edited);
  assert.equal(await readDisk('style.css'),'body{color:orange}');
  assert(await fileTab('style.css').locator('.tab-modified').isVisible());
  await fileTab('style.css').click();await idle(final);assert.equal(await current(final),cssDraft);
  await discardTab('style.css');
  await final.locator('#displayMenuWrap > summary').click();await final.locator('#restoreBtn').click();
  await final.locator('.recovery-list button').filter({hasText:/自動保存.*style\.css/}).first().click();await idle(final);
  assert.equal(await current(final),cssDraft);
  assert.equal(await readDisk('style.css'),'body{color:orange}');
  assert.equal(await final.locator('#fileTabs [role=tab]').count(),2);
  await discardTab('style.css');
  assert.equal(await current(final),edited);
  ok('一括保存の途中で外部変更を検出し、競合したタブは上書きせず残し、控えも個別に復旧');
  await createFinalFile('race.html');const raceSource=await current(final);
  await final.evaluate(()=>{const original=FileSystemDirectoryHandle.prototype.getFileHandle;FileSystemDirectoryHandle.prototype.getFileHandle=async function(name,options){
   if(name==='race.html'&&options?.create){FileSystemDirectoryHandle.prototype.getFileHandle=original;const handle=await original.call(this,name,options),w=await handle.createWritable();await w.write('別の操作で保存した内容');await w.close();return handle;}return original.call(this,name,options);
  };});
  for(let attempt=0;attempt<2;attempt++){
   await final.locator('#saveBtn').click();await final.locator('[data-choice="save"]').click();await idle(final);
   assert.match(await final.locator('#toast').innerText(),/同名/);assert(await final.locator('#dirtyMark').isVisible());assert.equal(await current(final),raceSource);
   assert.equal(await final.evaluate(async()=>await(await(await window.showDirectoryPicker()).getFileHandle('race.html')).getFile().then(f=>f.text())),'別の操作で保存した内容');
  }
  ok('新規保存直前の同名ファイルを上書きせず、再試行も元の編集内容を保持');
  await pagesToggle.click();
  await createFinalFile('pages/extra.html');
  await final.locator('#saveBtn').click();await final.locator('[data-choice="save"]').click();await idle(final);
  assert.match(await final.locator('#toast').innerText(),/Macのファイルに保存しました/);
  assert.equal(await activePath(),'pages/extra.html');
  assert(await tree.locator('[aria-current="true"]').isVisible());
  assert.match(await final.evaluate(async()=>await(await(await(await window.showDirectoryPicker()).getDirectoryHandle('pages')).getFileHandle('extra.html')).getFile().then(f=>f.text())),/<!doctype html>/);
  await createFinalFile('missing/new.css');
  await final.locator('#saveBtn').click();await final.locator('[data-choice="save"]').click();await idle(final);
  assert.match(await final.locator('#toast').innerText(),/Finder/);assert(await final.locator('#dirtyMark').isVisible());
  assert.equal(await final.evaluate(async()=>{try{await(await window.showDirectoryPicker()).getDirectoryHandle('missing',{create:false});return false;}catch(e){return e.name==='NotFoundError';}}),true);
  ok('既存子フォルダへ新規保存でき、未作成フォルダは自動作成せず未保存内容を保持');
  await free.locator('#connectFolderBtn').click();await idle(free);
  await free.locator('#folderFinderBtn').click();
  assert.match(await free.locator('#actionBody').innerText(),/「自由編集」/);
  await free.locator('[data-choice="close"]').click();await idle(free);
  await lesson.locator('#connectFolderBtn').click();await lesson.locator('#actionDialog[open]').waitFor();await lesson.locator('[data-choice="cancel"]').click();await idle(lesson);
  const keys=await final.evaluate(()=>new Promise((done,reject)=>{const req=indexedDB.open('joho.htmleditor.folder-memory.v1');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,r=db.transaction('handles').objectStore('handles').getAllKeys();r.onsuccess=()=>{done(r.result);db.close();};};}));
  assert.deepEqual(keys.sort(),['directory','final-directory','final-resume','free-directory']);
  await otherFinal.reload();await idle(otherFinal);assert.equal(await current(otherFinal),'');assert.match(await otherFinal.locator('#folderStatusText').textContent(),/HTML最終課題/);
  ok('Chrome合成フォルダへ保存・3つの接続先を別記憶・再読込で文書を自動復旧しない');
 }else{
  await final.locator('#saveBtn').click();assert.match(await final.locator('#actionTitle').innerText(),/上書き保存できません/);await final.locator('[data-choice="close"]').click();await idle(final);assert.equal(await current(final),edited);
  ok('WebKit読取専用では保存方法を案内し、編集内容を保持');
 }
 // 同名の実習ファイルを自由編集で開いても教材・本人確認を勝手に起動しない。
 await free.locator('#fileInput').setInputFiles(join(fixture,'html16-01.html'));await idle(free);
 assert(!await free.locator('#folderFinderBtn').isVisible());
 assert(!await lesson.locator('#folderFinderBtn').isVisible());
 assert.equal(await currentMode(free),'free');assert.equal(await free.locator('#lessonIframe').getAttribute('src'),null);assert.equal(await free.locator('.identity-toolbar').count(),0);
 await setCode(free,home+'<!-- free recovery -->');await free.waitForTimeout(650);
 await final.locator('#displayMenuWrap > summary').click();await final.locator('#restoreBtn').click();await final.locator('#actionTitle').filter({hasText:'復旧候補'}).waitFor();
 assert.doesNotMatch(await final.locator('#actionBody').innerText(),/html16-01\.html/);await final.locator('[data-choice="cancel"]').click();await idle(final);
 ok('実習名ファイルを自由編集で開いてもモード固定、復旧候補はモード別');
 await free.locator('#newProjectFileBtn').click();await free.locator('#newFileName').fill('../bad.html');await free.locator('[data-choice="create"]').click();assert(await free.locator('#actionError').isVisible());
 await free.locator('#newFileName').fill('new.html');await free.locator('[data-choice="create"]').click();await free.locator('[data-choice="discard"]').click();await idle(free);assert.equal(await free.locator('#currentFileLabel').innerText(),'new.html');assert(await free.locator('#dirtyMark').isVisible());
 for(const page of [free,lesson])assert(!await page.locator('#fileTabsBar').isVisible());
 assert.equal(await free.locator('.identity-toolbar').count(),0);ok('新規HTML作成は危険なパスを拒否し、保存前を未保存として表示');
 for(const page of [free,final,lesson]){
  for(const theme of ['light','dark']){
   await page.evaluate(theme=>window.siteDisplaySettings?.setPreferences({theme,textScale:120}),theme);
   for(const width of [1440,1050,720,390]){
    const split=page===final && width>=680 && width<=1050;
    const layout=split?'split':width<=1050?'tabs':'wide';
    await page.setViewportSize({width,height:950});
    await page.locator('body[data-layout="'+layout+'"]').waitFor({timeout:4000});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await page.locator('#paneNav').isVisible(),!split && width<=1050);
    assert.equal(await page.locator('#fileDrawerBtn').isVisible(),split);
    if(page!==final) assert(!await page.locator('#previewNavigation').isVisible());
    if(split){
     await drawer.click();
     assert(await final.locator('#leftPane').isVisible());
     await final.locator('#closeFileDrawerBtn').click();
     assert(!await final.locator('#leftPane').isVisible());
     assert(await final.locator('#toolbar').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    }
    if(page!==lesson){
     await projectHeader(page);
     if(width===390){
      await page.locator('#paneNav button[data-pane="left"]').click();assert(await page.locator('#toolbar').isVisible());await projectHeader(page);
      if (page===final) {
       assert(await page.locator('#finalProjectPanel').evaluate(el=>el.scrollWidth <= el.clientWidth+1));
       await page.locator('#finalProjectPanel').screenshot({path:join(evidence,'tree-390-'+theme+'.png')});
      }
      await page.locator('#displayMenuWrap > summary').click();assert(await page.locator('#editorDisplaySettings').isVisible());
      await page.locator('#stepsModeLink').click();await page.locator('#actionDialog[open]').waitFor();assert.match(await page.locator('#actionTitle').innerText(),/手順/);
      await page.locator('[data-choice="close"]').click();await idle(page);assert(await page.locator('#displayMenuWrap > summary').evaluate(n=>n===document.activeElement));
      if(page===final){
       await page.locator('#displayMenuWrap > summary').click();await page.locator('#assignmentDocMenuBtn').click();await page.frameLocator('.assignment-document').locator('h1').waitFor();
       await page.locator('[data-choice="close"]').click();await idle(page);
      }
      await page.locator('#paneNav button[data-pane="center"]').click();
     }
    }
   }
  }
  await page.screenshot({path:join(evidence,(await currentMode(page))+'.png'),fullPage:true});
 }
 ok('3モードのライト・ダーク・拡大文字を390～1440pxで確認。中幅の2列は最終課題だけに適用');
 const invalid=await context.newPage();pages.push(invalid);await invalid.goto(base+'?mode=final&lesson=html16');
 await invalid.locator('#startupMessage').filter({hasText:'起動できませんでした'}).waitFor();assert.equal(await invalid.locator('#app').isVisible(),false);
 ok('混在したモードURLは別の課題へ推測して開かない');
 assert.equal(report.gasRequests.length,0);assert.deepEqual(report.errors,[]);
 await otherFinal.setViewportSize({width:1440,height:950});
 const layoutKey='joho.htmleditor.layout.v1.final';
 await otherFinal.evaluate(key=>localStorage.setItem(key,JSON.stringify({v:1,leftRatio:.32,rightRatio:.5,leftCollapsed:true,rightCollapsed:false})),layoutKey);
 await otherFinal.reload();await idle(otherFinal);assert(await otherFinal.locator('body').evaluate(n=>n.classList.contains('left-collapsed')));
 await otherFinal.locator('#viewMenu > summary').click();await otherFinal.locator('#resetLayoutBtn').click();
 assert.equal(await otherFinal.evaluate(key=>localStorage.getItem(key),layoutKey),null);
 await otherFinal.reload();await idle(otherFinal);assert.equal(await otherFinal.locator('body').evaluate(n=>n.classList.contains('left-collapsed')),false);
 ok('最終課題の列配置の初期化が再読込後も保たれる');
 for(const page of [free,otherFinal]){
  await page.setViewportSize({width:1440,height:950});
  const dirty=await page.locator('#dirtyMark').isVisible();
  await page.locator('#fileInput').setInputFiles(join(fixture,'html16-01.html'));
  if(dirty)await page.locator('[data-choice="discard"]').click();
  await idle(page);
  await setCode(page,home.replace('</body>','<imgg></imgg></body>'));await page.locator('#runBtn').click();await idle(page);
  await page.locator('#findErrorsBtn').click();
  if(await page.locator('[data-choice="use"]').isVisible())await page.locator('[data-choice="use"]').click();
  await idle(page);const marker=page.locator('.error-hint-marker').first();await marker.waitFor();assert.doesNotMatch(await marker.getAttribute('data-tip'),/授業担当者|送信|記録/);
  await marker.click();assert.doesNotMatch(await page.locator('#actionBody').innerText(),/授業担当者|送信|利用記録/);await page.locator('[data-choice="close"]').click();await idle(page);
  const help=await page.locator('[data-hint-help]').textContent();assert.doesNotMatch(help,/送信|利用記録/);
 }
 ok('最終課題・自由編集の行番号ヒントとヘルプに記録送信の誤案内がない');
 await context.route('**/final-config.js*',route=>route.abort());
 await context.route('**/project-tabs.js*',route=>route.abort());
 for(const suffix of ['', '?lesson=html16']){
  const page=await context.newPage();pages.push(page);await page.goto(base+suffix);await idle(page);
 }
 ok('最終課題設定とタブ用スクリプトを取得できない場合も自由編集と既存実習を起動できる');
 assert.equal(report.gasRequests.length,0);assert.deepEqual(report.errors,[]);
 ok('実GAS接続・提出・Mac mini通信なし、ブラウザ例外なし');
}finally{
 await writeFile(join(evidence,'report.json'),JSON.stringify(report,null,2));
 for(const page of pages){await page.evaluate(()=>{document.querySelector('.CodeMirror')?.CodeMirror.setValue('');}).catch(()=>{});}
 await browser.close();server.close();
}
