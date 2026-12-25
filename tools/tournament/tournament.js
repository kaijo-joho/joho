// トーナメント表エディタ（index.html）の画面の処理。組み合わせと勝ち上がりの計算は tournament-core.js。
// 開発資料は docs/design.md（設計）・docs/DEVELOPMENT.md（決定事項・更新の記録）。
(() => {
'use strict';
const T = window.Tournament;
const $ = id => document.getElementById(id);
const hasUI = typeof JohoUI !== 'undefined';
// 抽選会だけを見せる表示（index.html?view=lottery）。デモのページ（koukouyakyuu-demo.html）が中に読み込んで使う。
// ファイル・タブ・結果の段階などは出さず、この端末の保存（ふだんの表）には読み書きしない
const LOTTERY = new URLSearchParams(location.search).get('view') === 'lottery';
// モード（競技ごとの言葉と最初の値）。引数 ?mode=… があればそれ、なければこの端末の「設定」で選んだもの。中身は mode-….js に書く
const MODE_KEY = 'joho.tournament.mode', MODES = window.TournamentModes || {};
const modeArg = new URLSearchParams(location.search).get('mode');
const modeId = (() => { let id = modeArg; if (id === null && !LOTTERY) try { id = localStorage.getItem(MODE_KEY); } catch {} return id && Object.hasOwn(MODES, id) ? id : ''; })();
const MODE = modeId ? MODES[modeId] : null;
// モードの言葉に言いかえる。「」の中（名前など、使う人が入れた言葉）はそのまま
const say = !MODE || !MODE.words ? s => s : s => String(s).split(/(「[^」]*」)/).map((t, i) => i % 2 ? t : MODE.words.reduce((x, [a, b]) => x.replace(a, b), t)).join('');
const toast = (msg, ms) => { if (hasUI) JohoUI.toast(say(msg), ms); else console.log(msg); };
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const KEY = {tabs: 'joho.tournament.tabs', saves: 'joho.tournament.saves', view: 'joho.tournament.view', lotZoom: 'joho.tournament.lotZoom', lotScreen: 'joho.tournament.lotScreen', cup: 'joho.tournament.cup',
  side: 'joho.tournament.side', sideW: 'joho.tournament.sideW', help: 'joho.tournament.help.v1', print: 'joho.tournament.print'};
const memo = new Map();   // LOTTERY のときの、このページだけの覚え書き
const lsGet = k => { if (LOTTERY) return memo.has(k) ? JSON.parse(memo.get(k)) : null; try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const lsSet = (k, v) => { if (LOTTERY){ memo.set(k, JSON.stringify(v)); return true; } try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
function el(tag, cls, attrs){ const n = document.createElement(tag); if (cls) n.className = cls; if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); return n; }
const ICON = {
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  rename: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12 4 4L8 20l-5 1zM14 6l4 4"/></svg>'
};


// モードの言葉を、はじめから書いてある画面の文字に使う（使い方の説明はそのまま）
if (MODE) for (const box of [$('app'), ...document.querySelectorAll('dialog')]){
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (!w.currentNode.parentElement.closest('[data-help-topic]')) w.currentNode.data = say(w.currentNode.data);
  for (const n of box.querySelectorAll('[title], [aria-label], [placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) if (n.hasAttribute(a) && !n.closest('[data-help-topic]')) n.setAttribute(a, say(n.getAttribute(a)));
}
// 「設定」→「使い方」。選ぶとこの端末で覚えて、開き直す（表は自動保存してあるので、そのまま続けられる）
for (const id of Object.keys(MODES)) $('modeSel').append(new Option(MODES[id].name + 'モード', id));
$('modeSel').value = modeId;
$('modeArgNote').hidden = modeArg === null;
$('modeSel').onchange = () => {
  if (doc !== undefined && !LOTTERY) autoSave();
  try { localStorage.setItem(MODE_KEY, $('modeSel').value); } catch { return toast('設定を保存できませんでした'); }
  const u = new URL(location.href); u.searchParams.delete('mode');
  if (u.href === location.href) location.reload(); else location.replace(u.href);
};

const SCHED = T.schedForm(MODE && MODE.sched);   // 日程の項目（名前・並び・表での行の組み方）

// ===================== 文書 =====================
// doc の形は tournament-core.js の blankDoc（参加者・組み合わせ slots・結果 results・表の形 view）
let doc = T.blankDoc();
let st = T.compute(doc);   // いまの勝ち上がり（描くたびに計算し直す）
const contentJSON = d => JSON.stringify(d);
function sampleDoc(){   // ［見本を入れて試す］で入れる、架空の大会
  const d = T.blankDoc();
  d.title = '見本の大会'; d.date = '10月8日'; d.place = '第1体育館';
  const list = [['あおば', '1年'], ['さくら', '2年'], ['ひまわり', '3年'], ['もみじ', '1年'], ['すずらん', '2年'], ['つばき', '3年'], ['かえで', '1年']];
  const used = new Set();
  d.entries = list.map(([name, affil]) => ({id: T.newId(used), name, affil}));
  T.resetDraw(d);
  return d;
}

// ===================== 変更・元に戻す =====================
// 変更はいつも edit() を通す。変更がなければ履歴を増やさない。同じ欄に打ち続ける間は 1 回の変更にまとめる
const hist = {undo: [], redo: []};
let typing = null;
function edit(fn, o = {}){
  const before = contentJSON(doc);
  fn();
  const pruned = T.prune(doc);
  const lostSched = T.pruneSched(doc);
  if (contentJSON(doc) === before) return false;
  if (!(o.typing && typing === o.typing)){ hist.undo.push(before); if (hist.undo.length > 300) hist.undo.shift(); }
  hist.redo.length = 0;
  typing = o.typing || null;
  // 知らせは 1 つずつしか出せないので、呼び出し元の知らせ（o.msg）と、消した結果の知らせをまとめる
  const prunedMsg = pruned ? '勝ち上がりが変わったので、' + pruned + ' 試合の結果を消しました（元に戻すで戻せます）' : '';
  const schedMsg = lostSched ? '表の形が変わったので、' + lostSched + ' 試合の' + SCHED.name + 'を消しました（元に戻すで戻せます）' : '';
  if (o.msg || prunedMsg || schedMsg) toast([o.msg, prunedMsg, schedMsg].filter(Boolean).join('。'), prunedMsg || schedMsg ? 5000 : undefined);
  refresh(o.keep);
  changed();
  return true;
}
function stepHist(from, to){
  if (!from.length) return;
  if (lot.spin){ stopSpin(); syncLot(); return; }   // くじが回っている間は、それを止めるだけ
  lot.last = null; lot.pick = '';
  const was = doc.phase;
  to.push(contentJSON(doc)); doc = T.sanitize(JSON.parse(from.pop())); typing = null; closePops(); refresh(); changed();
  if (doc.phase !== was) toast('「' + PHASE_NAME[doc.phase] + '」に戻りました');   // 段階の切り替えも 1 回の変更として戻る
}
function undo(){ stepHist(hist.undo, hist.redo); }
function redo(){ stepHist(hist.redo, hist.undo); }
function syncUndo(){ $('btnUndo').disabled = !hist.undo.length; $('btnRedo').disabled = !hist.redo.length; }
// 描き直し。keep：いま打っている欄を壊さないよう、描き直さない場所（'entries'）
function refresh(keep){
  st = T.compute(doc);
  if (!doc.lot && zoom.area !== null) zoom.fit = true;   // 抽選会を離れたら（終わったあとの操作・元に戻す・やめる）全体表示へ
  if (keep !== 'entries') renderEntries(); else syncEntryMeta();
  syncPhase(); syncLot(); renderSheet(); renderInfo(); renderSide(); syncView(); syncUndo(); syncTabs();
  document.title = doc.name + ' – トーナメント表エディタ';
}
// 日本語の変換中は確定させない（共通仕様 6 章）
function onText(input, apply){
  input.addEventListener('input', e => { if (!e.isComposing) apply(input.value); });
  input.addEventListener('compositionend', () => apply(input.value));
}

// ===================== 段階：① 大会と参加者 → ② 組み合わせ → ③ 結果 =====================
// 上の大きな段階の列で、いまどこかを見せる。その段階ですることだけを画面に出す。
// 先へ進むのは右の大きなボタン。戻るときは、何が残って何が消えるかを、必ず 1 回知らせる
const STEPS = ['setup', 'draw', 'result'], STEP_NAME = Object.assign({setup: '大会と参加者', draw: '組み合わせ', result: '結果'}, MODE && MODE.phases);
const PHASE_NAME = {setup: '① ' + STEP_NAME.setup, draw: '② ' + STEP_NAME.draw, result: '③ ' + STEP_NAME.result};
const drawing = () => doc.phase !== 'result';            // 組み合わせを変えられる
const undecided = () => doc.draw.mode === 'yet';         // 組み合わせをまだ決めていない（抽選会の途中もふくむことがある）
const decided = () => !undecided() && !doc.lot;
// 抽選会で引いた人の数（はじめる前から番号が決まっていた人と、くじを引かないシードは数えない）
const lotDrawnN = () => doc.lot ? doc.entries.filter((e, i) => doc.lot.drawn[e.id] && doc.lot.drawn[e.id] !== e.fix && (doc.lot.draw || i >= doc.lot.seeds)).length : 0;
const canStep = p => p === 'setup' || doc.entries.length >= 2 && (p === 'draw' || decided());
async function setPhase(p){
  if (p === doc.phase) return;
  if (!canStep(p)) return toast(doc.entries.length < 2 ? '参加者を 2 人以上入れると、進めます' : doc.lot ? '全員の番号が決まると、進めます' : '組み合わせが決まると、進めます');
  closePops();
  const d = doc, from = doc.phase, back = STEPS.indexOf(p) < STEPS.indexOf(from), n = Object.keys(doc.results).length;
  if (back && !(from === 'draw' && undecided() && !doc.lot)){
    const t = [];
    if (doc.lot) t.push(lotDrawnN() ? 'いまは抽選会の途中です。戻ると、これまでに引いた ' + lotDrawnN() + ' 人分の番号は消えます。' : '抽選会をはじめる前に戻ります。');
    else {
      t.push(n ? 'すでに ' + n + ' 試合の結果が入っています。戻っただけでは、組み合わせも結果も消えません。' : '戻っただけでは、決めた組み合わせは消えません。');
      t.push(p === 'setup' ? '参加者を増やしたり減らしたりして、消えるものがあるときは、その前にもう一度知らせます。' : '組み合わせを変えると、合わなくなった試合の結果は消えます。');
    }
    t.push('名前の書き間違いだけなら、戻らずに、左の一覧で直せます。');
    const v = await confirmDialog('「' + PHASE_NAME[p] + '」に戻りますか', t.join('\n'), [['戻らない', null], [doc.lot && lotDrawnN() ? '番号を消して戻る' : '戻る', 'ok', true]]);
    if (v !== 'ok' || doc !== d || doc.phase !== from) return;
  }
  const blank = from === 'setup' && undecided() ? doc.entries.filter(e => !e.name.trim()).length : 0;
  if (blank){
    const v = await confirmDialog('名前が空欄のところがあります', '名前が空欄の参加者が ' + blank + ' 人分あります。このまま進みますか。名前は、あとからでも入れられます。', [['もどって入れる', null], ['このまま進む', 'ok', true]]);
    if (v !== 'ok' || doc !== d){ const f = [...document.querySelectorAll('#entryList input.nm')].find(i => !i.value.trim()); if (f) f.focus(); return; }
  }
  stopSpin(); zoom.fit = true;
  edit(() => { if (doc.lot){ lot.last = null; lot.pick = ''; T.lotQuit(doc); if (p === 'setup') T.resetDraw(doc); } doc.phase = p; }, {msg: '「' + PHASE_NAME[p] + '」に' + (back ? '戻りました' : '進みました')});
  openTools(false); fitBar(); $('tools').scrollTop = 0;
  // ③では、試合を選んで入れられる一覧を出しておく（大きな表では、線が細くて押しにくい）
  if (p === 'result' ? !openPane && !narrow() : openPane === 'list') openSide('list');
  (p === 'draw' && $('sheet').querySelector('[data-make]') || document.querySelector('#stepList [data-phase="' + p + '"]')).focus({preventScroll: true});
}
function stepNote(){
  const n = doc.entries.length, next = '［' + $('btnNext').textContent + '］';
  if (doc.phase === 'setup') return n < 2 ? '大会の名前と、参加者を入れてください。' : '入れ終わったら、' + next + 'を押してください。';
  if (doc.lot) return '引いたくじの番号を入れてください。全員の番号が決まると、次へ進めます（残り ' + T.lotRest(doc).length + ' 人）。';
  if (doc.phase === 'draw') return undecided() ? (MODE && MODE.main === 'lot' ? '下の［抽選会をはじめる］を押してください。' : '組み合わせの作り方を、下から 1 つ選んでください。') : '組み合わせが決まりました。' + (XL ? '番号は、左の［Excel に書きこむ…］で Excel に入れられます。' : '') + '表を確かめて、よければ' + next + 'を押してください。';
  return st.champion ? '優勝は「' + nameOf(st.champion) + '」です。左の［印刷・画像…］で、表を印刷できます。' : '試合が終わったら、右の「試合の一覧」でその試合を押して、勝った人と得点を入れてください。表の線を押しても、勝ちを入れられます。';
}
function syncPhase(){
  const a = $('app').dataset, cur = STEPS.indexOf(doc.phase), nx = STEPS[cur + 1];
  a.phase = doc.phase;                      // 出す・隠すは CSS の .setup-only・.draw-only・.result-only・.work-only（②と③）
  a.lot = doc.lot ? '1' : '0';              // 抽選会の途中だけ：.lot-only を出し、.lot-hide を隠す
  a.decided = decided() ? '1' : '0';        // 組み合わせが決まっているときだけ：.decided-only
  a.sheet = doc.phase === 'setup' || undecided() && !doc.lot ? '0' : '1';   // 表が出ているか
  document.querySelectorAll('#stepList [data-phase]').forEach((b, i) => {
    const p = b.dataset.phase, s = i === cur ? 'いまここ' : i < cur ? 'すんだ' : i === 1 && decided() ? '決めてある' : i === 2 && hasResults() ? '結果あり' : 'これから';
    b.className = i === cur ? 'now' : i < cur ? 'done' : '';
    if (i === cur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    b.disabled = !canStep(p);
    b.querySelector('.n').textContent = i < cur ? '✓' : i + 1;
    b.querySelector('b').textContent = STEP_NAME[p]; b.querySelector('small').textContent = s;
    b.title = i < cur ? '「' + PHASE_NAME[p] + '」に戻る（戻る前に、確認が出ます）' : i === cur ? 'いまの段階' : '「' + PHASE_NAME[p] + '」に進む';
  });
  $('btnNext').hidden = !nx;
  if (nx){ $('btnNext').textContent = (doc.phase === 'draw' ? '決定して次へ：' : '次へ：') + STEP_NAME[nx] + ' →'; $('btnNext').disabled = !canStep(nx); }
  $('stepNote').textContent = say(stepNote());
}
$('stepList').onclick = e => { const b = e.target.closest('[data-phase]'); if (b) setPhase(b.dataset.phase); };
$('btnNext').onclick = () => setPhase(STEPS[STEPS.indexOf(doc.phase) + 1]);
$('btnRemake').onclick = async () => {
  const d = doc, v = await confirmDialog('組み合わせをやり直しますか', 'いまの組み合わせ' + (hasResults() ? 'と、入れてある結果' : '') + 'を消して、はじめから決め直します（元に戻すで戻せます）。', [['やめる', null], ['消してやり直す', 'ok', true]]);
  if (v !== 'ok' || doc !== d || doc.phase !== 'draw') return;
  lot.last = null; lot.pick = ''; edit(() => T.resetDraw(doc), {msg: '組み合わせを消しました'});
  const b = $('sheet').querySelector('[data-make]'); if (b) b.focus();
};
// ---- 日程をまとめて入れる ----
// 試合ごとの欄を回戦別にならべる。［反映する］まで表は変えず、反映は 1 回の変更にする
let schedIn = new Map();   // 試合 ID → {項目: 入力欄}
const schedDirty = () => [...schedIn].some(([id, f]) => SCHED.order.some(k => f[k].value.trim() !== (T.schedAt(doc, id)[k] || '')));
function openSched(){
  closePops(); schedLists(); schedIn = new Map();
  const box = $('schedRows'), field = (k, label) => el('input', '', {type: 'text', maxlength: T.LIMIT.sched, list: 'dl-' + k, 'data-k': k, autocomplete: 'off', 'aria-label': label + 'の' + SCHED.labels[k], placeholder: SCHED.labels[k]});
  const groups = []; for (const m of st.all){ const h = m.id === '3rd' ? '3位決定戦' : T.roundName(m.r, st.R), g = groups[groups.length - 1]; if (g && g.h === h) g.ms.push(m); else groups.push({h, ms: [m]}); }
  box.replaceChildren(...groups.map(g => {
    const sec = el('section', 'sc-round'), h = el('h3'); h.textContent = g.h + '（' + g.ms.length + ' 試合）'; sec.append(h);
    if (g.ms.length > 1){   // 回戦の全部に同じことを入れる
      const r = el('div', 'sc-row sc-all'), t = el('span', 'sc-who'), b = el('button', 'sbtn', {type: 'button'}), f = SCHED.order.map(k => field(k, g.h + 'の全部'));
      f.forEach(i => { i.placeholder = SCHED.examples[i.dataset.k] || SCHED.labels[i.dataset.k]; }); t.textContent = '同じことをまとめて入れる'; b.textContent = g.ms.length + ' 試合ぜんぶに入れる';
      b.onclick = () => {
        const on = f.filter(i => i.value.trim()); if (!on.length){ schedInfo('先に、上の欄に書いてください'); return f[0].focus(); }
        for (const m of g.ms) for (const i of on) schedIn.get(m.id)[i.dataset.k].value = i.value.trim();
        schedInfo(g.h + 'の ' + g.ms.length + ' 試合に入れました（ちがう試合は、下で直せます）');
      };
      const cells = el('div', 'sc-cells'); cells.append(...f); r.append(t, cells, b); sec.append(r);
    }
    for (const m of g.ms){
      const r = el('div', 'sc-row'), no = el('span', 'sc-no'), who = el('span', 'sc-who'), cells = el('div', 'sc-cells'), f = {};
      no.textContent = m.no; const nm = p => p === undefined || T.isLotSpot(p) ? '未定' : nameOf(p);
      who.textContent = m.a === undefined && m.b === undefined ? '対戦は未定' : nm(m.a) + ' 対 ' + nm(m.b); who.title = who.textContent;
      for (const k of SCHED.order){ f[k] = field(k, '試合 ' + m.no); f[k].value = T.schedAt(doc, m.id)[k] || ''; cells.append(f[k]); }
      schedIn.set(m.id, f); r.append(no, who, cells); sec.append(r);
    }
    return sec;
  }));
  schedInfo(''); $('dlgSched').showModal(); box.scrollTop = 0; const first = box.querySelector('input'); if (first) first.focus();
}
const schedInfo = t => { $('schedInfo').textContent = say(t); };
$('btnSched').onclick = openSched;
$('schedOk').onclick = () => {
  $('dlgSched').close();
  edit(() => { for (const [id, f] of schedIn) T.setSched(doc, id, Object.fromEntries(SCHED.order.map(k => [k, f[k].value]))); }, {msg: SCHED.name + 'を入れました'});
};
async function schedCancel(){
  if (schedDirty() && await confirmDialog('書いた' + SCHED.name + 'を捨てますか', '［反映する］を押していないので、いま書いたことは表に入っていません。', [['書くのを続ける', null], ['捨てて閉じる', 'ok', true]]) !== 'ok') return;
  $('dlgSched').close();
}
$('schedNo').onclick = schedCancel;
$('dlgSched').addEventListener('cancel', e => { if (e.target === $('dlgSched')){ e.preventDefault(); schedCancel(); } });
// Enter は下の試合の同じ欄へ。Excel などの表を貼り付けると、その欄から右と下へ順に入る
$('schedRows').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT') return;
  e.preventDefault(); const col = [...schedIn.values()].map(f => f[e.target.dataset.k]), n = col[col.indexOf(e.target) + 1];
  if (col.includes(e.target)) (n || $('schedOk')).focus(); else e.target.closest('.sc-all').querySelector('button').focus();
});
$('schedRows').addEventListener('paste', e => {
  const t = (e.clipboardData ? e.clipboardData.getData('text/plain') : '').replace(/\r/g, '').replace(/\n+$/, ''), rows = [...schedIn.values()], at = rows.findIndex(f => Object.values(f).includes(e.target));
  if (at < 0 || !/[\t\n]/.test(t)) return;
  e.preventDefault(); const c = SCHED.order.indexOf(e.target.dataset.k), src = t.split('\n'); let n = 0;
  src.forEach((l, i) => { if (rows[at + i]){ n++; l.split('\t').forEach((v, j) => { const k = SCHED.order[c + j]; if (k) rows[at + i][k].value = v.trim().slice(0, T.LIMIT.sched); }); } });
  schedInfo(n + ' 試合に貼り付けました' + (src.length > n ? '（残りの ' + (src.length - n) + ' 行は、試合がないので入れていません）' : ''));
});
$('btnOut').onclick = () => { openTools(false); if (openPane !== 'exp') openSide('exp'); };
// 組み合わせの変更（fn は文書を受け取って変える）。③ ではできない。消える結果があれば、変える前に確かめる
async function drawEdit(fn, o){
  if (!drawing()){ toast('組み合わせは「' + PHASE_NAME.draw + '」に戻ると変えられます'); return false; }
  if (doc.lot){ toast('抽選会の途中は変えられません。終わるか、［やめる…］を押してからにします'); return false; }
  const lost = T.wouldLose(doc, fn);
  if (lost.length){
    const nos = lost.map(id => st.byId.get(id).no);
    const which = '試合 ' + nos.slice(0, 8).join('・') + (nos.length > 8 ? ' など ' + nos.length + ' 試合' : '');
    const v = await confirmDialog('入れてある結果が消えます', 'この変更をすると、' + which + ' の結果が消えます（元に戻すで戻せます）。', [['やめる', null], ['変更する', 'ok', true]]);
    if (v !== 'ok') return false;
  }
  return edit(() => fn(doc), o);
}

// ===================== 左：大会の情報・参加者 =====================
const nameOf = id => { if (T.isLotSpot(id)) return '（くじ ' + lotLbl(+id.slice(1)) + ' 番）'; const e = doc.entries.find(x => x.id === id); return e && e.name.trim() ? e.name.trim() : '（名前なし）'; };
const INFO = [['inTitle', 'title'], ['inDate', 'date'], ['inPlace', 'place'], ['inSub', 'sub']];
function renderEntries(){
  for (const [id, k] of INFO) if (document.activeElement !== $(id)) $(id).value = doc[k];
  const box = $('entryList'); box.replaceChildren();
  if (!doc.entries.length){
    const p = el('p', 'empty-note'); p.textContent = say('まだ参加者がいません。' + (XL ? '［Excel から読む…］か' : '') + '［まとめて入力…］で入れます。1 人ずつ入れるときは［＋ 参加者を追加］を押します。');
    box.append(p);
    if (!MODE && doc.phase === 'setup'){ const b = el('button', 'sbtn'); b.textContent = '見本を入れて試す'; b.onclick = () => { const s = sampleDoc(); edit(() => { for (const k of ['title', 'date', 'place', 'entries']) doc[k] = s[k]; T.resetDraw(doc); }, {msg: '見本を入れました（元に戻すで消せます）'}); }; box.append(b); }
  }
  doc.entries.forEach((e, i) => {
    const row = el('div', 'entry'); row.dataset.id = e.id;
    const no = el('span', 'no'); no.textContent = i + 1;
    const nm = el('input', 'nm', {type: 'text', maxlength: T.LIMIT.name, 'aria-label': (i + 1) + ' 番目の参加者の名前', placeholder: '名前'}); nm.value = e.name;
    const af = el('input', 'af', {type: 'text', maxlength: T.LIMIT.affil, 'aria-label': (i + 1) + ' 番目の参加者の所属', placeholder: '所属'}); af.value = e.affil;
    const del = el('button', 'del setup-only', {title: '「' + (e.name || '名前なし') + '」を外す', 'aria-label': (i + 1) + ' 番目の参加者を外す'}); del.textContent = '×';
    onText(nm, v => edit(() => { e.name = v.slice(0, T.LIMIT.name); }, {typing: 'n:' + e.id, keep: 'entries'}));
    onText(af, v => edit(() => { e.affil = v.slice(0, T.LIMIT.affil); }, {typing: 'a:' + e.id, keep: 'entries'}));
    nm.addEventListener('keydown', ev => {   // Enter で次の人へ。最後の人なら 1 人増やす
      if (ev.key !== 'Enter' || ev.isComposing) return;
      ev.preventDefault();
      const next = box.querySelectorAll('input.nm')[i + 1];
      if (next) next.focus(); else if (doc.phase === 'setup') addEntry();
    });
    del.onclick = () => removeEntry(e.id);
    if (doc.lot){   // 抽選会の途中：引いた番号か、次に引く人を選ぶボタンを出す
      const n = doc.lot.drawn[e.id], c = el(n ? 'span' : 'button', n ? 'lot-got' : 'lot-pick' + (lotNext() === e ? ' on' : ''));
      c.textContent = n ? lotLbl(n) + '番' : lotNext() === e ? '次' : '選ぶ';
      if (!n){ c.title = '「' + nameOf(e.id) + '」が次に引く'; c.setAttribute('aria-pressed', String(lotNext() === e)); c.onclick = () => { if (lot.spin) return; lot.pick = e.id; refresh(); lotFocus(); }; }
      row.append(no, nm, af, c);
    } else row.append(no, nm, af, del);
    if (e.fix && doc.phase === 'setup'){ const fx = el('span', 'fix'); fx.textContent = e.fix + ' 番に決まっています'; row.append(fx); }
    box.append(row);
  });
  syncEntryMeta();
}
// 参加者の一覧を描き直さずに、数・シードの印・組み合わせの説明だけを合わせる
function syncEntryMeta(){
  const n = doc.entries.length, k = Math.min(doc.lot ? doc.lot.seeds : doc.draw.seeds, n);
  $('entryCount').textContent = say('参加者（' + n + (n >= T.MAX ? '・上限' : '') + '）');
  // シードは一覧の先頭から k 人。見出しで分け、行にも印を付ける
  document.querySelectorAll('#entryList .entry-group').forEach(x => x.remove());
  document.querySelectorAll('#entryList .entry').forEach((row, i) => {
    const seed = i < k, no = row.querySelector('.no');
    row.classList.toggle('seed', seed); no.classList.toggle('seed', seed);
    no.title = seed ? '第 ' + (i + 1) + ' シード' : '';
    if (!k || (i !== 0 && i !== k)) return;
    const h = el('div', 'entry-group' + (seed ? ' seed' : '')); h.textContent = say(seed ? 'シード（' + k + ' 人）' : 'シード以外（' + (n - k) + ' 人）');
    row.before(h);
  });
  if (undecided() && !doc.lot){ $('drawInfo').textContent = say(n + ' 人・組み合わせは、まだ決まっていません'); $('btnNumbers').disabled = $('btnXlWrite').disabled = true; $('optThird').checked = doc.third; $('drawNotice').hidden = true; $('btnAddEntry').disabled = n >= T.MAX; return; }
  const enter = (doc.lot || doc.draw).enter, g1 = st.rounds[0].filter(m => m.kind === 'match').length;   // 3 回戦からの形は枠が人数の 2 倍ほどになるので、枠の数でなく試合の数で書く
  const parts = [!n ? 'まだ参加者がいません' : n + ' 人・' + (enter === 3 ? '1 回戦 ' + g1 + ' 試合' : st.S + ' 枠' + (n > 2 * g1 ? '（1 回戦なし ' + (n - 2 * g1) + ' 人）' : ''))];
  if (n) parts.push(doc.lot ? '抽選会の途中（残り ' + T.lotRest(doc).length + '）' : doc.draw.mode === 'random' ? 'ランダム' + (doc.draw.avoid ? '（同じ所属を離す）' : '') : {order: '入力順', direct: '直接編集', csv: 'CSV', lot: '抽選会'}[doc.draw.mode]);
  if (k) parts.push('シード ' + k + ' 人' + (enter ? '（' + enter + ' 回戦から）' : ''));
  if (doc.third && !drawing()) parts.push('3位決定戦あり');
  $('drawInfo').textContent = say(parts.join('・'));
  $('btnNumbers').disabled = $('btnXlWrite').disabled = n < 2 || !!doc.lot;
  $('optThird').checked = doc.third;
  const nt = $('drawNotice');
  nt.hidden = !st.oversize || !!doc.lot;
  if (st.oversize) nt.innerHTML = say('<b>枠が大きすぎます</b>：参加者が減ったので、試合のない回戦があります。［組み合わせをやり直す…］で作り直すと詰まります。');
  $('btnAddEntry').disabled = n >= T.MAX;
}
for (const [id, k] of INFO) onText($(id), v => edit(() => { doc[k] = v.slice(0, T.LIMIT[k]); }, {typing: k, keep: 'entries'}));
if (MODE && MODE.examples) for (const id of Object.keys(MODE.examples)) $(id).placeholder = MODE.examples[id];

// 参加者を入れ替える（まとめて入力・追加・外す）。いまの組み合わせをなるべく保ち、枠が足りなければ作り直す
async function setEntries(next, msg){
  if (doc.phase === 'result' || doc.lot) return drawEdit(() => {});
  if (next.length === doc.entries.length && next.every((e, i) => e.id === doc.entries[i].id)) return edit(() => { doc.entries = next; }, {msg});   // 名前と所属だけの変更
  if (undecided()) return edit(() => { doc.entries = next; T.resetDraw(doc); }, {msg});
  if (doc.draw.mode === 'lot'){   // くじで決めた位置は、参加者が変わると意味がなくなる
    const v = await confirmDialog('抽選の結果が消えます', '参加者を増やす・減らす・順番を変えると、くじで決まった番号' + (hasResults() ? 'と、入れてある結果' : '') + 'は消えて、抽選からやり直しになります（元に戻すで戻せます）。', [['やめる', null], ['消して変更する', 'ok', true]]);
    return v === 'ok' && edit(() => { doc.entries = next; T.resetDraw(doc); }, {msg});
  }
  const fit = T.fitSlots(doc.slots, next);
  if (fit) return drawEdit(d => { d.entries = next; d.slots = fit; }, {msg});
  if (Object.keys(doc.results).length){
    const v = await confirmDialog('組み合わせを作り直します', '参加者が ' + st.S + ' 枠に入りきらないので、' + T.pow2(next.length) + ' 枠で組み合わせを作り直します。入れてある試合の結果は消えます（元に戻すで戻せます）。',
      [['やめる', null], ['作り直す', 'ok', true]]);
    if (v !== 'ok') return false;
  }
  const was = doc.entries.length;
  return edit(() => {
    doc.entries = next; doc.slots = T.place(next, doc.draw); doc.results = {}; delete doc.draw.spots; delete doc.draw.size; delete doc.draw.enter;
  }, {msg: [msg, was > 1 && '枠が足りなくなったので、' + T.pow2(next.length) + ' 枠で組み合わせを作り直しました'].filter(Boolean).join('。')});
}
async function addEntry(){
  if (doc.entries.length >= T.MAX) return toast('参加者は ' + T.MAX + ' 人までです');
  const used = new Set(doc.entries.map(e => e.id));
  const e = {id: T.newId(used), name: '', affil: ''};
  if (await setEntries(doc.entries.concat([e]))){
    const inp = document.querySelector('#entryList .entry[data-id="' + e.id + '"] input.nm');
    if (inp){ inp.focus(); inp.scrollIntoView({block: 'nearest'}); }
  }
}
async function removeEntry(id){
  const name = nameOf(id);
  hideLeafPop();
  await setEntries(doc.entries.filter(e => e.id !== id), '「' + name + '」を外しました（元に戻すで戻せます）');
}
$('btnAddEntry').onclick = addEntry;
$('optThird').onchange = async e => { const on = e.target.checked; await drawEdit(d => { d.third = on; }); $('optThird').checked = doc.third; };

// まとめて入力
function syncBulkInfo(){
  const list = T.parseBulk($('bulkText').value);
  $('bulkInfo').textContent = say(list.length + ' 人' + (list.length ? '（' + T.pow2(list.length) + ' 枠）' : '') + (list.length >= T.MAX ? '。' + T.MAX + ' 人より後は入りません' : ''));
}
$('btnBulk').onclick = () => { $('bulkText').value = T.bulkText(doc.entries); syncBulkInfo(); $('dlgBulk').showModal(); $('bulkText').focus(); };
$('bulkText').addEventListener('input', syncBulkInfo);
// ダミーの名前を、決めた数になるまで足す（反映するまでは、この欄の中だけ）
$('btnDummy').onclick = () => {
  const n = Math.floor(+$('dummyN').value) || 0, have = T.parseBulk($('bulkText').value).length, info = t => { $('bulkInfo').textContent = say(t); };
  if (n < 2 || n > T.MAX){ info('ダミーの数は、2〜' + T.MAX + ' で決めてください'); return $('dummyN').select(); }
  if (n <= have){ info('もう ' + have + ' 人分あります。足すときは、それより大きい数にしてください'); return $('dummyN').select(); }
  $('bulkText').value = T.dummyBulk($('bulkText').value, n, MODE && MODE.dummy); syncBulkInfo();
  info('ダミーを ' + (n - have) + ' 人分足して、全部で ' + n + ' 人にしました。［反映する］を押すと入ります'); $('bulkOk').focus();
};
$('dummyN').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); $('btnDummy').click(); } });
$('bulkOk').onclick = async () => {
  const lines = T.parseBulk($('bulkText').value);
  $('dlgBulk').close();
  const next = T.matchEntries(doc.entries, lines);
  const before = doc.entries.length;
  await setEntries(next, next.length + ' 人にしました' + (next.length !== before ? '（' + (next.length > before ? '+' : '') + (next.length - before) + ' 人）' : ''));
};

// ===================== 組み合わせの作り方：直接編集・CSV 流し込み・抽選会 =====================
const hasResults = () => Object.keys(doc.results).length > 0;
const MAKE = {direct: openDirect, csv: openCSV, lot: openLot, auto: openAuto};
for (const b of $('makeBtns').querySelectorAll('[data-make=direct], [data-make=csv]')) $('setupMake').append(b.cloneNode(true));
$('setupMore').hidden = !!(MODE && MODE.main);
document.addEventListener('click', e => {   // 左の一覧と、空の表のまん中のボタン
  const b = e.target.closest('[data-make]'); if (!b) return;
  if (!drawing() || doc.lot) return drawEdit(() => {});
  closePops(); MAKE[b.dataset.make]();
});
const isNamed = e => !!(e.name.trim() || e.affil.trim());

// ---- 直接編集：人数を決めて、表の名前を上から書きこむ ----
const directN = () => { const v = Math.floor(+$('directN').value); return v >= 2 && v <= T.MAX ? v : 0; };
function syncDirect(){
  const n = directN(), named = doc.entries.filter(isNamed).length;
  $('directInfo').textContent = say(!n ? '2〜' + T.MAX + ' の数を入れます' : T.pow2(n) + ' 枠' + (T.pow2(n) > n ? '（1 回戦なし ' + (T.pow2(n) - n) + ' 人）' : ''));
  $('directWarn').hidden = !n || named <= n;
  $('directWarn').textContent = say('名前の入っている参加者が、下から ' + (named - n) + ' 人外れます（元に戻すで戻せます）。');
  $('directOk').disabled = !n;
}
function openDirect(){ $('directN').value = doc.entries.length >= 2 ? doc.entries.length : 8; syncDirect(); $('dlgDirect').showModal(); $('directN').select(); }
$('directN').addEventListener('input', syncDirect);
$('directN').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); $('directOk').click(); } });
$('directOk').onclick = async () => {
  const n = directN(); if (!n) return;
  $('dlgDirect').close();
  const next = doc.entries.slice(), used = new Set(next.map(e => e.id));
  while (next.length < n) next.push({id: T.newId(used), name: '', affil: ''});
  for (let i = next.length - 1; i >= 0 && next.length > n; i--) if (!isNamed(next[i])) next.splice(i, 1);   // 減らすときは、名前のない人から
  next.length = n;
  // 枠の大きさが同じなら、いまの位置を保つ。変わるとき・まだだれも書いていないときは、上から並べ直す
  const keep = doc.entries.some(isNamed) && (T.pow2(n) === doc.slots.length || doc.draw.enter === 3 && n <= doc.slots.length && n > doc.slots.length / 4) && T.fitSlots(doc.slots, next);
  await drawEdit(d => { d.entries = next; d.phase = 'draw'; d.slots = keep || T.place(next, {mode: 'order'}); const en = d.draw.enter; d.draw = {mode: 'direct', seeds: keep ? Math.min(d.draw.seeds, n) : 0, avoid: d.draw.avoid}; if (keep && en) d.draw.enter = en; });
  if (doc.entries.length !== n) return;   // 確認で「やめる」を選んだ
  openTools(false);
  const first = doc.slots.filter(Boolean).find(id => !isNamed(doc.entries.find(e => e.id === id)));
  if (first) openLeafPop(first); else toast('表の名前をクリックして書き直し、ドラッグして入れ替えます', 3500);
};
// 表の上から数えた番号と、その次の人
const leafNo = id => doc.slots.filter(Boolean).indexOf(id) + 1;
const leafAfter = id => doc.slots.filter(Boolean)[leafNo(id)] || null;

// ---- CSV 流し込み ----
let csvRead = null;
function syncCSV(){
  const r = csvRead = T.readBracketCSV($('csvText').value), n = r.list.filter(Boolean).length;
  const box = $('csvPrev'); box.replaceChildren();
  if (r.list.length){
    const t = el('table'), h = el('tr'); for (const x of ['番号', '名前', '所属']){ const c = el('th'); c.textContent = x; h.append(c); } t.append(h);
    r.list.forEach((x, i) => { const tr = el('tr', x ? '' : 'bye'); for (const v of [i + 1, x ? x.name || '（名前なし）' : '（空き）', x ? x.affil : '']){ const c = el('td'); c.textContent = v; tr.append(c); } t.append(tr); });
    box.append(t);
  }
  const bad = !r.list.length || r.errors.length > 0;   // 間違いがあるうちは、並べ直した見本を出さない
  box.hidden = bad;
  $('csvInfo').textContent = bad ? '' : say(n + ' 人・' + T.pow2(r.list.length) + ' 枠。' + (r.hasNo ? '「番号」の順に、表の上から入れます。' : '行の順に、表の上から入れます。'));
  const er = $('csvErr'); er.hidden = !r.errors.length && !r.warns.length;
  er.textContent = r.errors.slice(0, 6).concat(r.errors.length > 6 ? ['ほか ' + (r.errors.length - 6) + ' 件'] : [], r.warns).join('\n');
  $('csvOk').disabled = bad;
}
function openCSV(){
  $('csvText').value = ''; $('csvFile').value = ''; $('csvWarn').hidden = !doc.entries.length;
  $('csvWarn').textContent = say('いまの参加者と組み合わせ' + (hasResults() ? '、入れてある結果' : '') + 'は、流し込んだ内容に置き換わります（元に戻すで戻せます）。');
  syncCSV(); $('dlgCSV').showModal(); $('btnCsvFile').focus();
}
// 文字コードは UTF-8 → だめなら Shift_JIS（日本語の Excel の「CSV」）。UTF-16 は先頭の印で見分ける
function decodeText(buf){
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', {fatal: true}).decode(buf); } catch { return new TextDecoder('shift_jis').decode(buf); }
}
async function loadCSVFile(f){
  if (!f) return;
  const ng = t => { $('csvText').value = ''; syncCSV(); $('csvErr').textContent = t; $('csvErr').hidden = false; };   // 知らせはダイアログの後ろに隠れるので、中に出す
  if (/\.(xlsx?|numbers|ods)$/i.test(f.name)) return ng('Excel などのファイルは、CSV に書き出してから選びます。表をコピーして、下に貼り付けることもできます。');
  if (f.size > 1e6) return ng('ファイルが大きすぎます（1MB まで）。');
  try { $('csvText').value = decodeText(await f.arrayBuffer()).replace(/^\uFEFF/, ''); syncCSV(); }
  catch (e){ ng('ファイルを読めませんでした：' + e.message); }
}
$('btnCsvFile').onclick = () => { $('csvFile').value = ''; $('csvFile').click(); };   // 同じファイルを直して選び直せるように
$('csvFile').onchange = e => loadCSVFile(e.target.files[0]);
$('csvText').addEventListener('input', syncCSV);
$('dlgCSV').addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
$('dlgCSV').addEventListener('drop', e => { if (e.dataTransfer.files.length){ e.preventDefault(); loadCSVFile(e.dataTransfer.files[0]); } });
$('btnCsvSample').onclick = () => {
  const has = doc.entries.length > 0;
  const rows = has ? T.bracketRows(doc) : [['番号', '名前', '所属'], ['1', 'あおば', '1年'], ['2', 'さくら', '2年'], ['3', 'ひまわり', '3年'], ['4', 'もみじ', '1年']];
  download(new Blob(['\uFEFF' + T.toCSV(rows)], {type: 'text/csv'}), has ? safeName(doc.name) + '_組み合わせ.csv' : '組み合わせの見本.csv');
  toast(has ? 'いまの組み合わせを CSV にして、ダウンロードのフォルダに保存しました' : '見本をダウンロードのフォルダに保存しました');
};
$('csvOk').onclick = () => {
  if (!csvRead || csvRead.errors.length || !csvRead.list.length) return;
  const r = csvRead; $('dlgCSV').close();
  edit(() => { T.applyBracket(doc, r.list, r.full); if (doc.entries.length >= 2) doc.phase = 'draw'; }, {msg: r.list.filter(Boolean).length + ' 人の組み合わせを流し込みました'});
  openTools(false);
};

// ---- 抽選会 ----
const lot = {pick: '', spin: null, last: null};   // pick：次に引く人（選んだとき）、spin：番号が回っている間、last：直前に決まった {id, no, doc}
// くじに書く番号（シードの枠を別に付けたときは S1・S2…）。中では、いつも表の上から数えた番号で持つ
const lotLbl = no => doc.lot ? T.lotLabel(doc, no) : String(no);
const lotNext = () => { if (!doc.lot) return null; const w = T.lotWaiting(doc); return w.find(e => e.id === lot.pick) || w[0] || null; };
// 残りの番号から同じ確率で 1 つ選ぶ
function fairPick(a){
  const lim = Math.floor(0x100000000 / a.length) * a.length, u = new Uint32Array(1);
  do crypto.getRandomValues(u); while (u[0] >= lim);
  return a[u[0] % a.length];
}
const lotSeedN = () => Math.max(0, Math.min(doc.entries.length - 1, Math.floor(+$('lotSeeds').value) || 0));
// 設定の画面。シードの枠と 1 回戦の置き方は、手で書きかえるまでは標準のものを入れておく
let spotsTouched = false, firstTouched = false;
const lotOpt = name => $('dlgLot').querySelector('input[name=' + name + ']:checked').value;
const setLotOpt = (name, v) => { $('dlgLot').querySelector('input[name=' + name + '][value="' + v + '"]').checked = true; };
// モードに大会の設定があれば、それを最初の値にする
const lotCup = () => (MODE && MODE.cups || []).find(c => c.key === $('lotCup').value) || {};
function applyCup(){
  const c = lotCup(); if (!c.key) return;
  lsSet(KEY.cup, c.key);
  const kn = c.known && c.known[doc.entries.length];
  $('lotSeeds').value = kn ? kn.seeds : doc.entries.length >= c.seeds * 2 ? c.seeds : 0;   // 数校だけで試すときは、シードなしから
  setLotOpt('lotEnter', c.enter); setLotOpt('lotDraw', c.draw ? 'draw' : 'fixed'); setLotOpt('lotSep', c.sep ? 'sep' : 'serial');
  spotsTouched = firstTouched = false;
}
if (MODE && MODE.cups){ for (const c of MODE.cups) $('lotCup').append(new Option(c.name, c.key)); $('lotCupRow').hidden = false; const s = lsGet(KEY.cup); if (MODE.cups.some(c => c.key === s)) $('lotCup').value = s; }
$('lotCup').onchange = () => { applyCup(); syncLotForm(); };
function readSpots(n, k){
  const a = ($('lotSpots').value.normalize('NFKC').match(/\d+/g) || []).map(Number);
  const out = a.filter(x => x < 1 || x > n), dup = a.filter((x, i) => a.indexOf(x) !== i);
  const err = a.length !== k ? 'シードの枠は ' + k + ' 個書きます（いま ' + a.length + ' 個）' : out.length ? '枠の番号は 1〜' + n + ' です（' + out.join('・') + '）' : dup.length ? '同じ枠があります（' + [...new Set(dup)].join('・') + '）' : '';
  return {spots: a, err};
}
// 選んでいる「シードが出る回戦」。自動なら、いまの数から決める（0：そろえない）
function lotEnter(n, k){ const v = lotOpt('lotEnter'); return !k ? 0 : v === 'auto' ? T.enterAuto(n, k, lotCup().field) : +v; }
// 1 回戦の置き方の欄を読む。3 回戦から：「29-30」のような試合の組、2 回戦から：1 回戦のない枠の番号
function readFirst(n, r, spots){
  const a = [];
  for (const m of $('lotFirst').value.normalize('NFKC').matchAll(/(\d+)(?:\s*[-‐-―−ー~〜]\s*(\d+))?/g)){
    if (r === 3 && m[2] && +m[2] !== +m[1] + 1) return {first: a, err: '試合は、となりどうしの枠で書きます（' + m[0] + '）'};
    if (r === 2 && m[2]) return {first: a, err: '枠の番号を 1 つずつ書きます（' + m[0] + '）'};
    a.push(+m[1]);
  }
  a.sort((x, y) => x - y);
  return {first: a, err: T.enterCheck(n, {spots, enter: r, first: a})};
}
function planText(n, k, r){
  const P = T.enterPlan(n, k, r);
  if (r === 1) return '全員が 1 回戦から出ます。1 回戦は ' + P.games1 + ' 試合です。';
  return '1 回戦は ' + P.games1 + ' 試合' + (r === 3 ? '、2 回戦は ' + P.games2 + ' 試合' : '') + 'です。シードの ' + k + ' 人は、' + r + ' 回戦（残り ' + P.M + ' 人）から出ます。' +
    (P.free ? 'シードでない人のうち ' + P.free + ' 人も 1 回戦がなく、2 回戦から出ます。' : '');
}
// 標準の置き方：大会の設定に、この人数の分かっている置き方があればそれ、なければ計算で決める
function stdSeats(n, k, r, draw){
  const c = lotCup(), kn = c.known && c.known[n];
  if (kn && r === kn.enter && k <= kn.spots.length && k + T.enterPlan(n, k, r).free === kn.spots.length + kn.first.length){
    const sp = kn.spots.slice(0, k); return {spots: draw ? sp.sort((a, b) => a - b) : sp, first: kn.first.concat(kn.spots.slice(k)).sort((a, b) => a - b)};
  }
  const L = T.lotRule(n, {seeds: k, draw, enter: r, mirror: !!c.mirror}); return {spots: L.spots, first: L.first};
}
function syncLotForm(){
  const n = doc.entries.length, k = lotSeedN(), blank = doc.entries.filter(e => !e.name.trim()).length, draw = lotOpt('lotDraw') === 'draw', sep = lotOpt('lotSep') === 'sep';
  $('lotSeedBox').hidden = !k;
  // シードが出る回戦：組めないものは押せなくして、理由を書く
  if (k) for (const v of [1, 2, 3]){
    const P = T.enterPlan(n, k, v), i = $('dlgLot').querySelector('input[name=lotEnter][value="' + v + '"]');
    if (P.why && i.checked) setLotOpt('lotEnter', 'auto');
    i.disabled = !!P.why; i.closest('label').classList.toggle('off', !!P.why);
    $('lotEnterEx' + v).textContent = say(P.why || '1 回戦は ' + P.games1 + ' 試合');
  }
  const r = lotEnter(n, k), au = k ? T.enterAuto(n, k, lotCup().field) : 0, mirror = !!lotCup().mirror;
  $('lotEnterExA').textContent = au ? 'いまの数では ' + au + ' 回戦から' : 'いまの数では、そろえられません';
  const seats = stdSeats(n, k, r, draw), sorted = a => a.slice().sort((x, y) => x - y).join();
  if (!spotsTouched) $('lotSpots').value = seats.spots.join(', ');
  const q = k ? readSpots(n, k) : {spots: [], err: ''};
  // 1 回戦の置き方
  let f = {first: [], err: ''};
  const P = r > 1 ? T.enterPlan(n, k, r) : null, showFirst = !!P && !q.err && (r === 3 || P.free > 0);
  if (P && !q.err){
    const std = seats.first && sorted(q.spots) === sorted(seats.spots) ? seats.first : T.enterFirst(n, q.spots, r, mirror);
    if (!firstTouched || !showFirst){
      $('lotFirst').value = (std || []).map(x => r === 3 ? x + '-' + (x + 1) : x).join(', ');
      if (!std) q.err = 'このシードの枠では、シードを全員 ' + r + ' 回戦からにできません。枠を 1 つずつずらしてみてください';
      else f.first = std;
    } else f = readFirst(n, r, q.spots);
  }
  $('lotFirstBox').hidden = !showFirst || !!q.err;
  if (P){
    $('lotFirstLbl').textContent = r === 3 ? '1 回戦を置く枠' : 'シードのほかに、1 回戦のない枠';
    $('lotFirstNote').textContent = say(r === 3 ? '1 回戦の ' + P.games1 + ' 試合を「29-30」のように、上から数えた番号で書きます。' : P.free + ' 人分の枠を、上から数えた番号で書きます。');
  }
  $('lotSpotsErr').hidden = !q.err; $('lotSpotsErr').textContent = say(q.err);
  $('lotFirstErr').hidden = !f.err; $('lotFirstErr').textContent = say(f.err); if (q.err || f.err) $('lotSeedBox').open = true; $('lotOk').disabled = !!(q.err || f.err);
  const s1 = [...q.spots].sort((x, y) => x - y), few = a => a.length > 4 ? a.slice(0, 3).join('・') + '…' + a[a.length - 1] : a.join('・');
  $('lotSepEx').textContent = 'シードは S1〜S' + k + '、ほかは 1〜' + (n - k) + '（抜けなし）';
  $('lotSerEx').textContent = q.err ? 'シードの番号は、ほかのくじから抜いておきます' : 'シードは ' + few(s1) + '、ほかは 1〜' + n + ' からそれを除いた番号';
  $('lotSpotsNote').textContent = draw && sep ? '左から順に S1・S2… になります。' : draw ? 'シードの人は、この番号のどれかを引きます。' : '一覧の上の人から順に、左の枠から入ります。';
  $('lotCount').textContent = '出場者は ' + n + ' 人（団体）です。' + (!k ? '一覧の上から順に、1〜' + n + ' 番のくじを引きます。' :
    draw ? '先にシードの ' + k + ' 人どうしがくじを引き、続けて、残りの ' + (n - k) + ' 人が一覧の順に引きます。' : 'シードの ' + k + ' 人は決まった枠に先に入り、残りの ' + (n - k) + ' 人が一覧の順に引きます。');
  // 人数が 2・4・8… に足りない分は、1 回戦のない枠（2 回戦から）になる。だれの枠がそうなるかを見せる
  const lack = T.pow2(n) - n, by = T.lotByes(n, k && !q.err ? q.spots : []), nm = no => { const i = q.spots.indexOf(no); return draw && sep && i >= 0 ? 'S' + (i + 1) : no + ' 番'; };
  $('lotByeNote').hidden = r ? !!(q.err || f.err) : !lack || !!q.err;
  const sd = q.spots.filter(x => by.includes(x)), ot = by.filter(x => !q.spots.includes(x)), un = q.spots.filter(x => !by.includes(x));
  if (r) $('lotByeNote').textContent = planText(n, k, r);
  else $('lotByeNote').textContent = T.pow2(n) + ' 枠に ' + lack + ' 人足りないので、' + lack + ' 人は 1 回戦がなく、2 回戦から出ます。' +
    (!k ? 'ふつうはシードの人の枠にします。シードを ' + lack + ' 人にすると、1 回戦のない枠が、ちょうどシードだけになります。' :
      !un.length ? 'シードの ' + k + ' 人は、全員 1 回戦がありません。' : !sd.length ? 'ただし、いまのシードの枠では、シードに 1 回戦があります。' : 'シードのうち 1 回戦がないのは ' + sd.map(nm).join('・') + ' です。') +
    (k && ot.length ? 'ほかに、表の上から ' + ot.join('・') + ' 番目の枠も 1 回戦がありません。' : '') +
    (un.length && ot.length ? '全員をそろえるには、シードの枠を 1 つずらしてみてください。' : '');
  const fx = doc.entries.filter(e => e.fix);
  $('lotFixRow').hidden = !fx.length;
  $('lotFixEx').textContent = fx.slice(0, 6).map(e => '「' + (e.name || '名前なし') + '」' + e.fix + ' 番').join('、') + (fx.length > 6 ? ' など ' + fx.length + ' 件' : '');
  $('lotBlank').hidden = !blank; $('lotBlank').textContent = '名前のない参加者が ' + blank + ' 人います。';
  for (const id of ['lotSpotsNote', 'lotCount', 'lotByeNote', 'lotBlank']) $(id).textContent = say($(id).textContent);
}
function openLot(){
  if (doc.entries.length < 2) return toast('先に、参加者を 2 人以上入れてください');
  const kc = (MODE && MODE.cups || []).find(c => c.known && c.known[doc.entries.length]); if (kc) $('lotCup').value = kc.key;   // この数の置き方が分かっている大会
  $('lotSeedBox').open = false;
  $('lotSeeds').max = doc.entries.length - 1; $('lotSeeds').value = LOTTERY ? (doc.lot || doc.draw).seeds : 0; spotsTouched = firstTouched = false; applyCup(); $('lotWarn').hidden = !hasResults();
  syncLotForm(); $('dlgLot').showModal(); $('lotOk').focus();
}
$('lotSeeds').addEventListener('input', () => { spotsTouched = firstTouched = false; syncLotForm(); });
$('lotSpots').addEventListener('input', () => { spotsTouched = true; syncLotForm(); });
$('btnSpotsStd').onclick = () => { spotsTouched = firstTouched = false; syncLotForm(); };
$('lotFirst').addEventListener('input', () => { firstTouched = true; syncLotForm(); });
$('btnFirstStd').onclick = () => { firstTouched = false; syncLotForm(); };
$('dlgLot').addEventListener('change', e => { if (e.target.type !== 'radio') return; if (e.target.name === 'lotEnter') spotsTouched = firstTouched = false; syncLotForm(); });
$('lotOk').onclick = () => {
  const n = doc.entries.length, k = lotSeedN(); syncLotForm(); if ($('lotOk').disabled) return;
  const q = readSpots(n, k), r = lotEnter(n, k);
  const rule = {seeds: k, draw: lotOpt('lotDraw') === 'draw', sep: lotOpt('lotSep') === 'sep', spots: q.spots};
  if (r) Object.assign(rule, {enter: r, first: r > 1 ? readFirst(n, r, q.spots).first : []});
  $('dlgLot').close();
  lot.pick = ''; lot.last = null;
  zoom.fit = true;
  rule.useFix = $('lotFix').checked;
  let no = [];
  edit(() => { no = T.lotStart(doc, rule); }); openTools(false);
  if (doc.lot) lotFocus();
  if (no.length) toast('先に決まっている番号のうち、入れられないものがありました：' + no.map(e => '「' + e.name + '」' + e.fix + ' 番').join('、') + '。シードの枠を確かめてください', 8000);
};
// ふだんは会場で実物のくじを引き、出た番号を入れる。画面でくじを引くボタンは、選んだときだけ出す（この端末で覚える）
$('lotScreen').checked = lsGet(KEY.lotScreen) === true;
const syncLotScreen = () => { $('app').dataset.lotScreen = $('lotScreen').checked ? '1' : '0'; };
$('lotScreen').onchange = () => { lsSet(KEY.lotScreen, $('lotScreen').checked); if (!$('lotScreen').checked && lot.spin){ stopSpin(); syncLot(); } syncLotScreen(); };
syncLotScreen();
const lotFocus = () => $($('lotScreen').checked ? 'btnLot' : 'lotNo').focus();
// 引いた人のまわりを拡大するか（この端末で覚える。文書の変更ではない）
$('lotZoom').checked = lsGet(KEY.lotZoom) !== false;
$('lotZoom').onchange = () => {
  lsSet(KEY.lotZoom, $('lotZoom').checked);
  if (!$('lotZoom').checked) return fitNow();
  const p = lot.last ? doc.slots.indexOf(lot.last.id) : -1;
  if (p >= 0) focusSlot(p, true);
};
function syncLot(){
  if (!doc.lot){ stopSpin(); return; }
  const nx = lotNext(), seed = !!nx && T.lotIsSeed(doc, nx.id), rest = nx ? T.lotRest(doc, nx.id) : [], last = lot.last && doc.lot.drawn[lot.last.id] === lot.last.no ? lot.last : null;
  if (!lot.spin) $('lotNum').textContent = last ? lotLbl(last.no) : '？';
  $('lotNum').classList.toggle('got', !!last && !lot.spin);
  $('lotLast').textContent = last ? '「' + nameOf(last.id) + '」は ' + lotLbl(last.no) + ' 番' : '';
  $('lotWho').textContent = nx ? nameOf(nx.id) : '';
  $('lotAf').textContent = nx && nx.affil.trim() ? '（' + nx.affil.trim() + '）' : '';
  $('lotKind').textContent = doc.lot.draw && seed ? 'シードの抽選・' : '';
  $('lotLeft').textContent = doc.lot.draw && seed ? 'シードの残り ' + rest.length + '（ほか ' + (T.lotRest(doc).length - rest.length) + '）' : '残り ' + rest.length;
  $('lotNo').maxLength = doc.lot.sep && seed ? 4 : 3;
  for (const id of ['btnLot', 'lotNo', 'btnLotNo', 'btnLotRest', 'btnLotQuit']) $(id).disabled = !!lot.spin;
}
function stopSpin(){ if (lot.spin){ clearInterval(lot.spin); lot.spin = null; } }
// 番号を決めて表に入れる
function lotDecide(id, no){
  stopSpin();
  const name = nameOf(id), lbl = lotLbl(no), wasSeed = doc.lot.draw && T.lotIsSeed(doc, id);
  lot.last = {id, no}; lot.pick = '';
  const d = doc;
  if (!edit(() => T.lotPut(doc, id, no))){ lot.last = null; refresh(); return false; }
  if ($('lotZoom').checked) focusSlot(d.slots.indexOf(id), true);
  if (!d.lot){ const g = $('sheet').querySelector('.leaf[data-id="' + id + '"]'); if (g) g.classList.add('just'); }   // 最後の 1 人も、次に描き直すまで目立たせる
  const nx = $('entryList').querySelector('.lot-pick.on'); if (nx) nx.scrollIntoView({block: 'nearest'});   // 一覧も次の人が見えるところへ
  if (d.lot && wasSeed && !T.lotRest(d, id).length) toast('シードの位置がすべて決まりました。続けて、ほかの ' + T.lotRest(d).length + ' 人が引きます', 4500);
  if (!d.lot) toast('「' + name + '」は ' + lbl + ' 番。全員の位置が決まり、抽選会が終わりました', 5000);
  return true;
}
$('btnLot').onclick = () => {
  const nx = lotNext(); if (!nx || lot.spin) return;
  closePops();
  const rest = T.lotRest(doc, nx.id), no = fairPick(rest), id = nx.id, d = doc, t0 = Date.now();
  const done = () => { if (doc !== d || !doc.lot) return stopSpin(); lotDecide(id, no); if (doc.lot) $('btnLot').focus(); else $('btnNext').focus(); };
  if (rest.length === 1 || matchMedia('(prefers-reduced-motion:reduce)').matches) return done();
  // 番号が回って見えるのは演出だけ。番号は押したときに決まっている
  let k = 0;
  lot.spin = setInterval(() => { if (Date.now() - t0 > 1100) return done(); $('lotNum').textContent = lotLbl(rest[k++ % rest.length]); }, 70);
  lot.last = null; syncLot();
};
// 会場で本物のくじを引いたときは、番号を入れる
$('lotForm').onsubmit = e => {
  e.preventDefault();
  const v = $('lotNo').value, nx = lotNext(); if (!nx || lot.spin) return;
  const no = T.lotFind(doc, v, nx.id), L = doc.lot, n = doc.entries.length, seed = T.lotIsSeed(doc, nx.id);
  const range = L.sep ? (seed ? 'シードの番号は S1〜S' + L.seeds + ' です（S は書かなくてもかまいません）' : '1〜' + (n - L.seeds) + ' の番号を入れます') : '1〜' + n + ' の番号を入れます';
  if (!no){ toast(range); return $('lotNo').select(); }
  const who = doc.slots[T.lotPos(n, L.spots, L)[no - 1]];
  if (!T.isLotSpot(who)){ toast(lotLbl(no) + ' 番は「' + nameOf(who) + '」に決まっています'); return $('lotNo').select(); }
  if (!T.lotRest(doc, nx.id).includes(no)){ toast(no + ' 番は' + (seed ? 'シードの枠ではありません。シードの枠：' + T.lotRest(doc, nx.id).join('・') : 'シードの枠です。シードでない人は入れません'), 4500); return $('lotNo').select(); }
  $('lotNo').value = '';
  lotDecide(nx.id, no);
  if (doc.lot) $('lotNo').focus(); else $('btnNext').focus();
};
$('btnLotRest').onclick = async () => {
  const n = T.lotRest(doc).length, d = doc;
  const v = await confirmDialog('残りをまとめて引く', '残りの ' + n + ' 人の番号を、いちどに決めます（元に戻すで戻せます）。', [['やめる', null], ['まとめて引く', 'ok', true]]);
  if (v !== 'ok' || doc !== d || !doc.lot) return;
  lot.last = null; lot.pick = '';
  edit(() => { while (doc.lot) T.lotPut(doc, T.lotWaiting(doc)[0].id, fairPick(T.lotRest(doc, T.lotWaiting(doc)[0].id))); }, {msg: '残りの ' + n + ' 人の位置が決まり、抽選会が終わりました'});
  $('btnNext').focus();
};
$('btnLotQuit').onclick = async () => {
  const n = lotDrawnN(), d = doc;
  const v = await confirmDialog('抽選会をやめますか', (n ? 'これまでに引いた ' + n + ' 人分の番号を取り消して、' : '') + '抽選会をはじめる前に戻ります（元に戻すで戻せます）。', [['続ける', null], ['抽選会をやめる', 'ok', true]]);
  if (v !== 'ok' || doc !== d || !doc.lot) return;
  edit(() => T.lotQuit(doc), {msg: '抽選会をやめました'});
};
// 表の空いている番号を押したとき：引いた人を選んで入れる
function openSpotPop(spot){
  if (!doc.lot || lot.spin) return;
  hideMatchPop(); hideLeafPop();
  const no = +spot.slice(1), g = $('sheet').querySelector('.leaf[data-id="' + spot + '"]');
  selLeaf = spot; if (g) g.classList.add('sel');
  const pop = $('leafPop'); pop.replaceChildren();
  pop.append(popHead('くじ ' + lotLbl(no) + ' 番', hideLeafPop));
  const r = el('div', 'fp-row'), l = el('label'), s = el('select'); l.textContent = say('引いた人'); s.id = 'spotWho'; l.htmlFor = 'spotWho';
  const can = T.lotWaiting(doc).filter(e => T.lotRest(doc, e.id).includes(no));   // シードの枠はシードの人だけ、ほかの枠はほかの人だけ
  for (const e of can) s.append(new Option(nameOf(e.id) + (e.affil.trim() ? '（' + e.affil.trim() + '）' : ''), e.id));
  s.value = (can.includes(lotNext()) ? lotNext() : can[0]).id; r.append(l, s);
  const f = el('div', 'fp-foot end'), ok = el('button', 'sbtn primary'); ok.textContent = 'この番号に入れる';
  ok.onclick = () => { const id = s.value; hideLeafPop(); lotDecide(id, no); };
  f.append(ok); pop.append(r, f); placePop(pop, g); ok.focus();
}

// 自動で並べる
function openAuto(){
  const f = $('dlgDraw');
  f.querySelectorAll('input[name=drawMode]').forEach(r => { r.checked = r.value === (doc.draw.mode === 'random' ? 'random' : 'order'); });
  $('drawAvoid').checked = doc.draw.avoid;
  $('drawSeeds').value = Math.min(doc.draw.seeds, doc.entries.length);
  $('drawSeeds').max = doc.entries.length;
  $('drawWarn').hidden = !Object.keys(doc.results).length;
  syncDrawForm();
  f.showModal();
}
function syncDrawForm(){ $('drawAvoid').disabled = !$('dlgDraw').querySelector('input[value=random]').checked; }
$('dlgDraw').addEventListener('change', syncDrawForm);
$('drawOk').onclick = () => {
  const mode = $('dlgDraw').querySelector('input[name=drawMode]:checked').value;
  // 入力途中の空欄・範囲外は丸めてから使う
  const seeds = Math.max(0, Math.min(doc.entries.length, Math.floor(+$('drawSeeds').value) || 0));
  $('dlgDraw').close();
  edit(() => { doc.draw = {mode, seeds, avoid: $('drawAvoid').checked}; doc.slots = T.place(doc.entries, doc.draw); doc.results = {}; },
    {msg: mode === 'random' ? 'ランダムに並べました' : '組み合わせを作り直しました'});
};

// ===================== 中央：トーナメント表を描く =====================
const FONT = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, sans-serif';
const SZ = {name: 13, affil: 11, num: 9.5, score: 12, when: 8.5, round: 11.5, title: 18, sub: 12.5, champ: 14};
const mctx = document.createElement('canvas').getContext('2d');
const tw = (s, px, bold) => { mctx.font = (bold ? '700 ' : '') + px + 'px ' + FONT; return mctx.measureText(String(s)).width; };
const f1 = v => Math.round(v * 10) / 10;
// 縦書き：字を 1 つずつ縦に積む。のばす棒・かっこは縦向きの字に置きかえる
const VMAP = {'ー': '｜', '－': '｜', '-': '｜', '―': '｜', '—': '｜', '‐': '｜', '〜': '≀', '~': '≀', '（': '︵', '(': '︵', '）': '︶', ')': '︶', '「': '﹁', '」': '﹂', '…': '︙'};
const vChars = s => Array.from(s).map(c => VMAP[c] || c);

// 表の部品を集めて SVG の文字列にする。o.screen：画面用（クリックの当たり・CSS の色）、o.pal：色
function buildSheet(o){
  const v = doc.view, R = st.R, pal = o.pal, screen = o.screen;
  const ents = new Map(doc.entries.map(e => [e.id, e]));
  const spot = T.isLotSpot, showNo = v.nums || !!doc.lot;   // spot：まだ引かれていないくじの番号。抽選会の途中は、いつも番号を出す
  const nm = id => { if (spot(id)) return ''; const e = ents.get(id); return e && e.name.trim() ? e.name.trim() : '（名前なし）'; };
  const af = id => { const e = ents.get(id); return v.affil && e ? e.affil.trim() : ''; };
  const bg = [], norm = [], win = [], txt = [];
  const seg = (p, q, w) => { if (Math.abs(p[0] - q[0]) < .01 && Math.abs(p[1] - q[1]) < .01) return; (w ? win : norm).push('M' + f1(p[0]) + ' ' + f1(p[1]) + 'L' + f1(q[0]) + ' ' + f1(q[1])); };
  const text = (x, y, s, t = {}) => txt.push('<text x="' + f1(x) + '" y="' + f1(y) + '" dy=".35em" font-size="' + (t.size || SZ.name) + '"' +
    (t.anchor ? ' text-anchor="' + t.anchor + '"' : '') + (t.bold ? ' font-weight="700"' : '') + ' fill="' + (t.fill || pal.ink) + '">' + s + '</text>');
  const label = id => esc(nm(id)) + (af(id) ? '<tspan font-size="' + SZ.affil + '" fill="' + pal.mute + '">（' + esc(af(id)) + '）</tspan>' : '');
  const labelW = id => spot(id) ? 60 : tw(nm(id), SZ.name) + (af(id) ? tw('（' + af(id) + '）', SZ.affil) : 0);
  // 名前の欄の幅：抽選会の途中は全員の名前が入る幅にしておく（引くたびに表の大きさが変わらないように）
  const nameWs = () => leaves.map(l => labelW(l.id)).concat(doc.lot ? doc.entries.map(e => labelW(e.id)) : []);
  const numMark = (x, y, no, anchor) => {   // 試合番号：小さな丸（3 けたは横長）
    const s = String(no), w = Math.max(15, tw(s, SZ.num) + 7);
    const cx = anchor === 'start' ? x + w / 2 : anchor === 'end' ? x - w / 2 : x;
    txt.push('<rect x="' + f1(cx - w / 2) + '" y="' + f1(y - 7.5) + '" width="' + f1(w) + '" height="15" rx="7.5" fill="none" stroke="' + pal.mute + '" stroke-width=".9"/>');
    text(cx, y, s, {size: SZ.num, anchor: 'middle', fill: pal.mute});
  };
  const hit = (m, pts) => {   // pts：当たりの形（多角形の角の並び）
    if (!screen || drawing()) return;   // 結果を入れるのは ③ だけ
    const ready = m.a !== undefined && m.b !== undefined;
    const who = s => s ? nm(s) : 'まだ決まっていない';
    const lbl = (m.id === '3rd' ? '3位決定戦' : T.roundName(m.r, R)) + (m.no ? '・試合 ' + m.no : '') + '：' + who(m.a) + ' 対 ' + who(m.b) + (m.w ? '。勝ち：' + nm(m.w) : '');
    bg.push('<path class="mhit' + (m.id === selMatch ? ' sel' : '') + (ready ? '' : ' wait') + '" data-m="' + m.id + '" d="M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') +
      'Z" tabindex="0" role="button" aria-label="' + esc(lbl) + '"/>');
  };
  // 得点の字の大きさ：長いとき（「3(PK4)」など）は、となりに重ならないように小さくする
  const scOf = m => { const r = (m.res && m.res.sc) || {}; return [m.a, m.b].map(p => v.scores && p && r[p] || ''); };
  const scSize = t => Math.max(7.5, Math.min(SZ.score, SZ.score * 28 / Math.max(1, tw(t, SZ.score, true))));
  const scText = (m, s, t, x, y, anchor) => { const p = s ? m.b : m.a; text(x, y, esc(t), {size: f1(scSize(t)), anchor, fill: m.w ? (m.w === p ? pal.win : pal.mute) : pal.ink, bold: m.w === p}); };
  // 日程：二股の線のあいだ、試合番号の手前に小さく出す。長いときは字を小さくする
  const whenOf = m => v.sched && m.kind === 'match' ? T.schedLines(T.schedAt(doc, m.id), SCHED) : [];
  const wSize = t => Math.max(5, Math.min(SZ.when, SZ.when * 84 / Math.max(1, tw(t, SZ.when)))), wW = t => tw(t, wSize(t));
  const whens = st.all.map(whenOf), whenW = Math.max(0, ...whens.flat().map(wW)), whenN = Math.max(0, ...whens.map(l => l.length)), WH = 10.5;
  const whenText = (m, x, y, anchor) => whenOf(m).forEach((t, i) => text(x, y + i * WH, esc(t), {size: f1(wSize(t)), anchor, fill: pal.mute}));
  // 線の当たり：試合 m の側 s（0＝a・1＝b）の線を押すと、その人の勝ちにする（もう一度で取り消す）
  const sideHit = (m, s, p1, p2) => {
    if (!screen || drawing() || !m || m.kind !== 'match' || m.a === undefined || m.b === undefined) return;
    const pid = s ? m.b : m.a, T0 = 7, B = 9;
    const horiz = Math.abs(p1[1] - p2[1]) < .01;
    const k = horiz ? 0 : 1, dir = Math.sign(p2[k] - p1[k]) || 1;
    const a = p1[k] + dir * T0, b = p2[k] - dir * T0;   // 両端の試合のつなぎ目は、試合の当たりに残す
    if ((b - a) * dir < 6) return;
    const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
    const rc = horiz ? [lo, p1[1] - B, hi - lo, 2 * B] : [p1[0] - B, lo, 2 * B, hi - lo];
    const won = m.w === pid;
    bg.push('<rect class="shit' + (won ? ' won' : '') + '" data-m="' + m.id + '" data-s="' + s + '" x="' + f1(rc[0]) + '" y="' + f1(rc[1]) + '" width="' + f1(rc[2]) + '" height="' + f1(rc[3]) + '" rx="4">' +
      '<title>' + esc(won ? '押すと「' + nm(pid) + '」の勝ちを取り消す' : '押すと「' + nm(pid) + '」の勝ち') + '</title></rect>');
  };
  const leafHit = (n, x1, y1, x2, y2) => {
    if (!screen || n.pseudo) return;
    bg.push('<g class="leaf' + (n.id === selLeaf ? ' sel' : '') + (spot(n.id) ? ' spot' : doc.lot && lot.last && lot.last.id === n.id ? ' just' : '') + '" data-p="' + n.p + '" data-id="' + n.id + '" tabindex="0" role="button" aria-label="' + esc((showNo ? n.no + '番 ' : '') + (spot(n.id) ? 'まだ引かれていないくじ' : nm(n.id)) + (af(n.id) ? '（' + af(n.id) + '）' : '')) + (spot(n.id) ? '。Enter で引いた人を選ぶ' : '。Enter で名前の変更' + (drawing() && !doc.lot ? '・入れ替え' : '')) + '">' +
      '<rect class="lhit" x="' + f1(Math.min(x1, x2)) + '" y="' + f1(Math.min(y1, y2)) + '" width="' + f1(Math.abs(x2 - x1)) + '" height="' + f1(Math.abs(y2 - y1)) + '" rx="5"/></g>');
  };

  // 木を作る：葉（参加者）と、両側に人が来るつなぎ目（試合）。片方が空きの試合は、来る側の線をそのまま上へのばす
  const tree = (r, i, leaves) => {
    if (r === 0){ const id = doc.slots[i]; if (!id) return null; const n = {leaf: true, p: i, id, d: 0}; leaves.push(n); return n; }
    const a = tree(r - 1, 2 * i, leaves), b = tree(r - 1, 2 * i + 1, leaves);
    if (a && b) return {m: st.rounds[r - 1][i], kids: [a, b], d: r};
    return a || b;
  };
  const setB = n => n.leaf ? n.b : (n.b = (setB(n.kids[0]) + setB(n.kids[1])) / 2);
  const won = (P, side) => !!(P.m.w && P.m.w === (side ? P.m.b : P.m.a));
  // 線を引く：n の線を toD の深さまでのばし、つなぎ目 P の横（縦）棒の半分まで。勝った側は太い線
  const walk = (n, toD, map, P, side, rootWin, leafLabel) => {
    const w = P ? won(P, side) : rootWin;
    seg(map.pt(n.b, n.d), map.pt(n.b, toD), w);
    if (P){ seg(map.pt(n.b, P.d), map.pt(P.b, P.d), w); sideHit(P.m, side, map.pt(n.b, n.d), map.pt(n.b, P.d)); }
    if (n.leaf) leafLabel(n, map);
    else { walk(n.kids[0], n.d, map, n, 0, false, leafLabel); walk(n.kids[1], n.d, map, n, 1, false, leafLabel); deco(n, map); }
  };
  // 試合の得点・番号・クリックの当たり
  // 日程を出すときは、番号や手前の得点と重ならないように、線の間を広げる
  const COL = whenN ? Math.max(74, whenW + (v.scores ? 52 : 24) + (v.nums ? Math.max(15, tw(String(st.all.length), SZ.num) + 7) : 0)) : 74;
  const U = v.layout !== 'v' ? 30 : Math.max(34, whenN ? whenW + 8 : 0), ROW = 58 + (whenN > 1 ? 6 : 0);
  const deco = (n, map) => {
    const m = n.m, [jx, jy] = map.pt(n.b, n.d), sc = scOf(m), no = v.nums && m.no;
    const nw = no ? Math.max(15, tw(String(m.no), SZ.num) + 7) : 0, sw = Math.max(0, ...sc.map(t => t ? tw(t, scSize(t), true) : 0));
    const vert = map.kind === 'v', dir = map.kind === 'm' ? -1 : 1;
    // 番号は二股の線のあいだ（合流する手前）。得点は合流したあとの線の両わきで、上（左）の人は上（左）に
    if (no){ if (vert) numMark(jx, jy + 12, m.no, 'middle'); else numMark(jx - dir * 5, jy, m.no, dir > 0 ? 'end' : 'start'); }
    const wh = whenOf(m), ww = Math.max(0, ...wh.map(wW));
    if (vert) whenText(m, jx, jy + (no ? 27.5 : 11), 'middle'); else whenText(m, jx - dir * (no ? nw + 10 : 6), jy - (wh.length - 1) * WH / 2, dir > 0 ? 'end' : 'start');
    sc.forEach((t, s) => {
      if (!t) return;
      if (vert) scText(m, s, t, jx + (s ? 5 : -5), jy - 10, s ? 'start' : 'end');
      else scText(m, s, t, jx + dir * 5, jy + (s ? 9.5 : -9.5), dir > 0 ? 'start' : 'end');
    });
    // 試合の当たりは、つなぎ目・番号・得点のところ。手前の線は「勝ち」の当たり（sideHit）
    // p(u, w)：u は勝ち上がる向き、w はそれと直角の向きの、つなぎ目からの長さ
    const p = (u, w) => vert ? [jx + w, jy - u] : [jx + dir * u, jy + w];
    const k = Math.abs(map.pt(n.kids[1].b, n.d)[vert ? 0 : 1] - (vert ? jx : jy)) + 7, C = 7;
    const L = Math.max(C, (no ? (vert ? 22 : nw + 8) : 5) + (ww ? (vert ? wh.length * WH + 2 : ww + 6) : 0)), lw = Math.min(k, vert ? Math.max(nw, ww) / 2 + 2 : ww ? 12 : 9);
    const Rr = Math.max(C, sw ? (vert ? 18 : sw + 8) : 0), rw = Math.min(k, vert ? sw + 8 : 17);
    hit(m, [p(-C, -k), p(C, -k), p(C, -rw), p(Rr, -rw), p(Rr, rw), p(C, rw), p(C, k), p(-C, k), p(-C, lw), p(-L, lw), p(-L, -lw), p(-C, -lw)]);
  };

  const pad = 16, title = doc.title.trim(), sub = T.subLine(doc);
  let y0 = pad;
  const titleY = y0 + 11, subY = y0 + (title ? 34 : 9);
  y0 += (title ? 30 : 0) + (sub ? 22 : 0) + (title || sub ? 10 : 0);
  const nos = T.slotNos(doc), numW = showNo ? Math.max(...nos.map(x => tw(x, SZ.num + 1))) + 12 : 0;
  const champText = st.champion ? esc(nm(st.champion)) : '';
  const champW = st.champion ? tw(nm(st.champion), SZ.champ, true) : 0;
  const roundsWithMatch = st.rounds.map(rr => rr.some(m => m.kind === 'match'));
  let W = 0, bottom = 0;
  const leaves = [];
  // ---- 横向き・左右から：名前は横書き ----
  const hLeaf = (n, map) => {
    const [x, y] = map.pt(n.b, 0), right = map.kind === 'm';
    if (n.pseudo){
      text(x + (right ? 6 : -6), y, n.text, {anchor: right ? 'start' : 'end', fill: n.id ? pal.ink : pal.mute, size: n.id ? SZ.name : SZ.affil});
      return;
    }
    n.no = nos[n.p];
    text(x + (right ? 6 : -6), y, label(n.id), {anchor: right ? 'start' : 'end'});
    if (showNo) text(right ? x + o.nameW + 8 : x - o.nameW - 8, y, String(n.no), {size: SZ.num + 1, anchor: right ? 'start' : 'end', fill: pal.mute});
    if (right) leafHit(n, x - 2, y - U / 2 + 2, x + o.nameW + numW + 4, y + U / 2 - 2);
    else leafHit(n, x - o.nameW - numW - 4, y - U / 2 + 2, x + 2, y + U / 2 - 2);
  };
  const thirdBlock = (xName, yTop) => {   // 3 位決定戦（準決勝で負けた 2 人）
    const m = st.third;
    const semis = st.rounds[R - 2];
    const ph = s => semis[s].no ? '（試合 ' + semis[s].no + ' の負け）' : '（準決勝の負け）';
    const kids = [0, 1].map(s => { const id = s ? m.b : m.a; return {leaf: true, pseudo: true, b: s, d: 0, id, text: id ? label(id) : ph(s)}; });
    const node = {m, kids, d: 1, b: .5};
    text(xName - o.nameW, yTop, '3位決定戦', {size: SZ.round, bold: true, fill: pal.mute});
    const X = d => xName + d * COL, Y = b => yTop + 22 + b * U;
    const map = {pt: (b, d) => [X(d), Y(b)], kind: 'h'};
    walk(node, 1.45, map, null, 0, !!m.w, hLeaf);
    if (m.w) text(X(1.45) + 6, Y(.5), esc(nm(m.w)), {size: SZ.champ, bold: true, fill: pal.win});
    text(X(1.45) + 6, Y(.5) - 17, '3位', {size: SZ.round, fill: pal.mute});
    return {bottom: Y(1) + U / 2, right: X(1.45) + 6 + Math.max(m.w ? tw(nm(m.w), SZ.champ, true) : 0, 30)};
  };
  const thirdNameW = () => { const m = st.third; return Math.max(...[m.a, m.b].map(id => id ? labelW(id) : tw('（試合 99 の負け）', SZ.affil))) + 10; };

  if (!doc.entries.length) return null;
  if (v.layout === 'h'){
    const root = tree(R, 0, leaves); leaves.forEach((l, k) => { l.b = k; }); setB(root);
    o.nameW = Math.max(40, ...nameWs()) + 10;
    if (st.third) o.nameW = Math.max(o.nameW, thirdNameW());
    const x0 = pad + numW + o.nameW, roundY = y0 + 8, top = y0 + 34;
    const X = d => x0 + d * COL, Y = b => top + b * U;
    const map = {pt: (b, d) => [X(d), Y(b)], kind: 'h'};
    for (let r = 1; r <= R; r++) if (roundsWithMatch[r - 1]) text(X(r - .5), roundY, T.roundName(r, R), {size: SZ.round, anchor: 'middle', fill: pal.mute});
    text(X(R + .45) + 6, roundY, '優勝', {size: SZ.round, fill: pal.mute});
    walk(root, R + .45, map, null, 0, !!st.champion, hLeaf);
    if (champText) text(X(R + .45) + 6, Y(root.b), champText, {size: SZ.champ, bold: true, fill: pal.win});
    W = X(R + .45) + 6 + Math.max(champW, 30) + pad;
    bottom = Y(leaves.length - 1) + U / 2;
    if (st.third){ const t = thirdBlock(x0, bottom + 22); bottom = t.bottom; W = Math.max(W, t.right + pad); }
  } else if (v.layout === 'both'){
    const lL = [], lR = [];
    const rootL = tree(R - 1, 0, lL), rootR = tree(R - 1, 1, lR);
    lL.forEach((l, k) => { l.b = k; }); lR.forEach((l, k) => { l.b = k; });
    if (rootL) setB(rootL); if (rootR) setB(rootR);
    leaves.push(...lL, ...lR);
    o.nameW = Math.max(40, ...nameWs()) + 10;
    if (st.third) o.nameW = Math.max(o.nameW, thirdNameW());
    const xL0 = pad + numW + o.nameW, XL = d => xL0 + d * COL, cx = XL(R), XR = d => 2 * cx - XL(d);
    const champLY = y0 + 4, champY = y0 + 22, stubY = y0 + 36, roundY = y0 + 52, top = y0 + 72;
    const maxN = Math.max(lL.length, lR.length);
    const YL = b => top + (maxN - lL.length) * U / 2 + b * U, YR = b => top + (maxN - lR.length) * U / 2 + b * U;
    const mapL = {pt: (b, d) => [XL(d), YL(b)], kind: 'h'}, mapR = {pt: (b, d) => [XR(d), YR(b)], kind: 'm'};
    for (let r = 1; r < R; r++) if (roundsWithMatch[r - 1]){
      text(XL(r - .5), roundY, T.roundName(r, R), {size: SZ.round, anchor: 'middle', fill: pal.mute});
      text(XR(r - .5), roundY, T.roundName(r, R), {size: SZ.round, anchor: 'middle', fill: pal.mute});
    }
    const fm = st.final;
    // 決勝の線の当たりは先に置く（準決勝のつなぎ目の当たりを上に重ねるため）
    if (rootL) sideHit(fm, 0, mapL.pt(rootL.b, rootL.d), [cx - 10, YL(rootL.b)]);
    if (rootR) sideHit(fm, 1, mapR.pt(rootR.b, rootR.d), [cx + 10, YR(rootR.b)]);
    if (rootL) walk(rootL, R, mapL, null, 0, !!(fm.w && fm.w === fm.a), hLeaf);
    if (rootR) walk(rootR, R, mapR, null, 0, !!(fm.w && fm.w === fm.b), hLeaf);
    const yA = rootL ? YL(rootL.b) : null, yB = rootR ? YR(rootR.b) : null;
    const ys = [yA, yB].filter(y => y !== null), yT = Math.min(...ys), yM = Math.max(...ys);
    if (yA !== null) seg([cx, yA], [cx, yT], !!(fm.w && fm.w === fm.a));
    if (yB !== null) seg([cx, yB], [cx, yT], !!(fm.w && fm.w === fm.b));
    seg([cx, yT], [cx, stubY], !!st.champion);
    if (fm.kind === 'match'){
      const sc = scOf(fm);   // 決勝は左右から合流するので、得点はまん中の線の左と右
      [yA, yB].forEach((y, s) => { if (sc[s]) scText(fm, s, sc[s], cx + (s ? 6 : -6), y - 10, s ? 'start' : 'end'); });
      if (v.nums && fm.no) numMark(cx, yM + 15, fm.no, 'middle');
      text(cx, yM + (v.nums ? 33 : 16), '決勝', {size: SZ.round, anchor: 'middle', fill: pal.mute});
      const wn = whenOf(fm).length; whenText(fm, cx, yM + (v.nums ? 48 : 31), 'middle');
      const [hl, hr] = sc.map(t => Math.max(17, t ? tw(t, scSize(t), true) + 9 : 0)), hy = yT - (sc[0] || sc[1] ? 18 : 8), hb = yM + (v.nums ? 42 : 24) + (wn ? wn * WH + 2 : 0);
      hit(fm, [[cx - hl, hy], [cx + hr, hy], [cx + hr, hb], [cx - hl, hb]]);
    }
    text(cx, champLY, '優勝', {size: SZ.round, anchor: 'middle', fill: pal.mute});
    if (champText) text(cx, champY, champText, {size: SZ.champ, bold: true, anchor: 'middle', fill: pal.win});
    W = 2 * cx;
    if (champW + 2 * pad > W){ W = champW + 2 * pad; }
    bottom = top + Math.max(maxN - 1, 0) * U + U / 2 + (fm.kind === 'match' ? 30 + whenOf(fm).length * WH : 0);
    if (st.third){
      const bw = o.nameW + COL * 1.45 + 6 + 90;
      const t = thirdBlock(Math.max(pad + o.nameW, (W - bw) / 2 + o.nameW), bottom + 22);
      bottom = t.bottom; W = Math.max(W, t.right + pad);
    }
  } else {
    // ---- 縦向き：名前は縦書きで下に並べ、上へ勝ち上がる ----
    const root = tree(R, 0, leaves); leaves.forEach((l, k) => { l.b = k; }); setB(root);
    const lineH = 15, labelColW = Math.max(tw('優勝', SZ.round), ...Array.from({length: R}, (_, i) => tw(T.roundName(i + 1, R), SZ.round))) + 14;
    const left = pad + labelColW, X = b => left + U / 2 + b * U;
    const champLY = y0 + 4, champY = y0 + 22, stubY = y0 + 36;
    const Y = d => stubY + (R + .45 - d) * ROW;
    const map = {pt: (b, d) => [X(b), Y(d)], kind: 'v'};
    for (let r = 1; r <= R; r++) if (roundsWithMatch[r - 1]) text(pad, Y(r - .5), T.roundName(r, R), {size: SZ.round, fill: pal.mute});
    // 抽選会の途中は、全員の名前が入る高さにしておく（引くたびに表の大きさが変わらないように）
    const vLen = e => (showNo ? 22 : 8) + Array.from(e.name.trim() || '（名前なし）').length * lineH + (v.affil && e.affil.trim() ? 5 + Array.from(e.affil.trim()).length * 12.5 : 0);
    let maxLen = doc.lot ? Math.max(...doc.entries.map(vLen)) : 0;
    const vLeaf = (n, mp) => {
      const [x, y] = mp.pt(n.b, 0);
      n.no = nos[n.p];
      let yy = y + (showNo ? 22 : 8);
      if (showNo) text(x, y + 10, String(n.no), {size: SZ.num + 1, anchor: 'middle', fill: pal.mute});
      const startY = yy;
      const tsp = [];
      for (const c of vChars(nm(n.id))){ yy += c === ' ' || c === '　' ? lineH / 2 : lineH; if (c.trim()) tsp.push('<tspan x="' + f1(x) + '" y="' + f1(yy - lineH / 2) + '" dy=".35em">' + esc(c) + '</tspan>'); }
      if (af(n.id)){
        yy += 5;
        for (const c of vChars(af(n.id))){ yy += 12.5; if (c.trim()) tsp.push('<tspan x="' + f1(x) + '" y="' + f1(yy - 6) + '" dy=".35em" font-size="' + SZ.affil + '" fill="' + pal.mute + '">' + esc(c) + '</tspan>'); }
      }
      txt.push('<text font-size="' + SZ.name + '" text-anchor="middle" fill="' + pal.ink + '">' + tsp.join('') + '</text>');
      maxLen = Math.max(maxLen, yy - y);
      leafHit(n, x - U / 2 + 2, y - 4, x + U / 2 - 2, spot(n.id) ? y + maxLen : Math.max(yy + 4, startY + 30));
    };
    text(pad, champLY, '優勝', {size: SZ.round, fill: pal.mute});
    walk(root, R + .45, map, null, 0, !!st.champion, vLeaf);
    const rx = X(root.b);
    if (champText) text(rx, champY, champText, {size: SZ.champ, bold: true, anchor: 'middle', fill: pal.win});
    W = Math.max(X(leaves.length - 1) + U / 2 + pad, rx + champW / 2 + pad);
    bottom = Y(0) + maxLen + 6;
    if (st.third){
      o.nameW = thirdNameW();
      const bw = o.nameW + COL * 1.45 + 6 + 90;
      const t = thirdBlock(Math.max(pad + o.nameW, (W - bw) / 2 + o.nameW), bottom + 22);
      bottom = t.bottom; W = Math.max(W, t.right + pad);
    }
  }
  // 大会の名前（いちばん上のまん中）
  if (title){ W = Math.max(W, tw(title, SZ.title, true) + 2 * pad); txt.push('<text x="' + f1(W / 2) + '" y="' + f1(titleY) + '" dy=".35em" font-size="' + SZ.title + '" font-weight="700" text-anchor="middle" fill="' + pal.ink + '">' + esc(title) + '</text>'); }
  if (sub){ W = Math.max(W, tw(sub, SZ.sub) + 2 * pad); txt.push('<text x="' + f1(W / 2) + '" y="' + f1(subY) + '" dy=".35em" font-size="' + SZ.sub + '" text-anchor="middle" fill="' + pal.mute + '">' + esc(sub) + '</text>'); }
  const H = Math.ceil(bottom + pad);
  W = Math.ceil(W);
  const winW = v.red ? 2.6 : 3.2;
  const body = (o.paper ? '<rect width="' + W + '" height="' + H + '" fill="' + o.paper + '"/>' : '') + bg.join('') +
    '<path d="' + norm.join('') + '" fill="none" stroke="' + pal.ink + '" stroke-width="1.3" stroke-linecap="square"/>' +
    '<path d="' + win.join('') + '" fill="none" stroke="' + pal.win + '" stroke-width="' + winW + '" stroke-linecap="square" stroke-linejoin="miter"/>' +
    '<g font-family="' + esc(FONT) + '">' + txt.join('') + '</g>';
  return {W, H, body};
}
const PAL_SCREEN = () => ({ink: 'var(--ink)', mute: 'var(--ink-mute)', win: doc.view.red ? 'var(--win)' : 'var(--ink)'});
const PAL_PRINT = () => ({ink: '#1f2933', mute: '#5f6873', win: doc.view.red ? '#d61f1f' : '#1f2933'});

// ===================== 表示の倍率 =====================
// fit：全体表示。area：抽選会で拡大している枠の位置（そのまわりを見せる。なければ null）
const zoom = {z: 1, fit: true, area: null};
let sheetSize = {W: 0, H: 0};
// ② で、まだ組み合わせを決めていないとき：作り方を選ぶ画面。モードに決まった作り方（main）があれば、それを大きく出す
function renderStart(box){
  const key = String(doc.entries.length), old = box.querySelector('.start'); if (old && old.dataset.n === key) return;   // 大きさが変わっただけなら、選んでいるボタンをそのままにする
  const w = el('div', 'start'), h = el('h2'), p = el('p'), mk = el('div', 'make'), main = MODE && MODE.main;
  for (const b of $('makeBtns').children) if (b.dataset.make !== main) mk.append(b.cloneNode(true));
  if (main === 'lot'){
    const b = el('button', 'sbtn primary start-main', {'data-make': 'lot'}), more = el('details'), s = el('summary');
    h.textContent = STEP_NAME.draw + 'をします'; b.textContent = '抽選会をはじめる';
    p.textContent = say('会場でくじを引き、出た番号を入れると、参加者がトーナメント表に入ります。参加者は ' + doc.entries.length + ' 人です。');
    s.textContent = 'くじを使わずに決めるとき'; more.append(s, mk); w.append(h, p, b, more);
  } else { h.textContent = '組み合わせの作り方を選びます'; p.textContent = say('参加者は ' + doc.entries.length + ' 人です。'); w.append(h, p, mk); }
  w.dataset.n = key; box.replaceChildren(w);
}
function renderSheet(){
  const box = $('sheet'), cut = stopZoomAnim();
  if (doc.phase === 'setup'){ box.replaceChildren(); sheetSize = {W: 0, H: 0}; setHint(''); return; }
  if (zoom.fit) zoom.area = null;
  const s = undecided() && !doc.lot ? null : buildSheet({screen: true, pal: PAL_SCREEN()});
  if (!s){
    renderStart(box);
    sheetSize = {W: 0, H: 0}; syncZoom(); setHint(); return;
  }
  sheetSize = {W: s.W, H: s.H};
  if (zoom.fit) zoom.z = fitZoom();
  box.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s.W + ' ' + s.H + '" width="' + f1(s.W * zoom.z) + '" height="' + f1(s.H * zoom.z) + '" role="group" aria-label="トーナメント表">' + s.body + '</svg>';
  if (cut && zoom.area !== null) focusSlot(zoom.area, false);   // 拡大の途中で描き直したら、行き先まで進める
  syncZoom();
  setHint();
}
// ---- 引いた人のまわりを拡大（抽選会）：その人のいる 8 枠（3 回戦までに当たりうる相手。3 回戦からの形では 16 枠）を、画面いっぱいに見せる ----
const AREA_MAX = 3.2;
const areaR = () => (doc.lot || doc.draw).enter === 3 ? 4 : 3;   // 何回戦までに当たりうる相手を入れるか（シードが 3 回戦から出る形では、枠がまばらなので 4）
let zoomAnim = 0;
function stopZoomAnim(){ if (!zoomAnim) return false; cancelAnimationFrame(zoomAnim); zoomAnim = 0; return true; }
// 拡大したときの倍率と、まん中にする点（表の座標）。全体表示とほとんど変わらない小さな表では null
function areaView(p){
  const R = areaR(), AREA = 2 ** R; if (doc.slots.length <= AREA) return null;
  const from = Math.floor(p / AREA) * AREA, lay = doc.view.layout;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const g of $('sheet').querySelectorAll('.leaf')){
    const q = +g.dataset.p; if (q < from || q >= from + AREA) continue;
    const r = g.querySelector('.lhit'), x = +r.getAttribute('x'), y = +r.getAttribute('y');
    x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x + +r.getAttribute('width')); y2 = Math.max(y2, y + +r.getAttribute('height'));
  }
  if (x1 === Infinity) return null;
  // 名前から先の、R 回戦までの線も入れる（線の向きは表の形で決まる）
  if (lay === 'v') y1 -= R * 58 + 20;
  else if (lay === 'both' && p >= doc.slots.length / 2) x1 -= R * 74 + 20;
  else x2 += R * 74 + 20;
  const b = $('sheet').getBoundingClientRect();
  const z = Math.max(.15, Math.min(AREA_MAX, (b.width - 36) / (x2 - x1), (b.height - 36) / (y2 - y1)));
  return z < fitZoom() * 1.2 ? null : {z, x: (x1 + x2) / 2, y: (y1 + y2) / 2};
}
// 表の点 (x, y) を、表示範囲のまん中から (dx, dy) ずらしたところに置く
function placeAt(z, x, y, dx, dy){
  const box = $('sheet'), svg = box.querySelector('svg'); if (!svg) return;
  zoom.z = z;
  svg.setAttribute('width', f1(sheetSize.W * z)); svg.setAttribute('height', f1(sheetSize.H * z));
  const r = svg.getBoundingClientRect(), b = box.getBoundingClientRect();
  box.scrollLeft += r.left + x * z - (b.left + b.width / 2 + dx);
  box.scrollTop += r.top + y * z - (b.top + b.height / 2 + dy);
}
// anim：全体表示から寄っていく（表のどのあたりかが分かるように）。動きを減らす設定のときは、すぐに拡大する
function focusSlot(p, anim){
  stopZoomAnim();
  const to = p >= 0 ? areaView(p) : null;
  if (!to){ if (!zoom.fit) fitNow(); return; }
  zoom.fit = false; zoom.area = p;
  if (!anim || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches){ placeAt(to.z, to.x, to.y, 0, 0); syncZoom(); return; }
  const z0 = fitZoom(), dx = (to.x - sheetSize.W / 2) * z0, dy = (to.y - sheetSize.H / 2) * z0, HOLD = 250, MOVE = 850;
  let t0 = 0;
  const step = now => {
    if (!t0) t0 = now;
    const t = Math.max(0, Math.min(1, (now - t0 - HOLD) / MOVE)), e = t * t * (3 - 2 * t);
    if (t >= 1){ zoomAnim = 0; return focusSlot(p, false); }
    placeAt(z0 * Math.pow(to.z / z0, e), to.x, to.y, dx * (1 - e), dy * (1 - e));
    zoomAnim = requestAnimationFrame(step);
  };
  placeAt(z0, to.x, to.y, dx, dy); syncZoom();
  zoomAnim = requestAnimationFrame(step);
}
// 表の範囲の大きさが変わったとき
function refit(){
  if (zoom.fit) renderSheet();
  else if (zoom.area !== null && !zoomAnim) focusSlot(zoom.area, false);
}
function fitZoom(){
  const r = $('sheet').getBoundingClientRect();   // 上の段階のバーを除いた範囲
  if (!sheetSize.W || r.width < 50) return 1;
  return Math.max(.15, Math.min(1.6, (r.width - 36) / sheetSize.W, (r.height - 36) / sheetSize.H));
}
function setZoom(z, at){
  const svg = $('sheet').querySelector('svg'); if (!svg) return;
  const box = $('sheet'), r0 = svg.getBoundingClientRect();
  const px = at ? (at.x - r0.left) / zoom.z : 0, py = at ? (at.y - r0.top) / zoom.z : 0;
  stopZoomAnim();
  zoom.z = Math.max(.15, Math.min(4, z)); zoom.fit = false; zoom.area = null;
  svg.setAttribute('width', f1(sheetSize.W * zoom.z)); svg.setAttribute('height', f1(sheetSize.H * zoom.z));
  if (at){ const r1 = svg.getBoundingClientRect(); box.scrollLeft += r1.left + px * zoom.z - at.x; box.scrollTop += r1.top + py * zoom.z - at.y; }
  syncZoom();
}
function fitNow(){ zoom.fit = true; renderSheet(); }
function syncZoom(){
  $('hint').hidden = zoom.area !== null;   // 拡大中は、下の案内が名前に重ならないように隠す
  $('zoomVal').textContent = Math.round(zoom.z * 100) + '%'; $('btnFit').classList.toggle('on', zoom.fit); $('btnFit').setAttribute('aria-pressed', String(zoom.fit)); }
const ZSTEPS = [.25, .33, .5, .67, .75, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
$('btnZoomIn').onclick = () => setZoom(ZSTEPS.find(s => s > zoom.z + .001) || 4);
$('btnZoomOut').onclick = () => setZoom([...ZSTEPS].reverse().find(s => s < zoom.z - .001) || .15);
$('btnFit').onclick = fitNow;
$('sheet').addEventListener('wheel', e => {
  if (!(e.ctrlKey || e.metaKey)) return;   // ピンチ・⌘＋ホイールで拡大縮小。ふつうのスクロールは表を動かす
  e.preventDefault();
  setZoom(zoom.z * Math.exp(-e.deltaY * (e.ctrlKey && !e.metaKey ? .01 : .0025)), {x: e.clientX, y: e.clientY});
}, {passive: false});
let gestZ = 1;   // Safari のピンチ
$('sheet').addEventListener('gesturestart', e => { e.preventDefault(); gestZ = zoom.z; });
$('sheet').addEventListener('gesturechange', e => { e.preventDefault(); setZoom(gestZ * e.scale, {x: e.clientX, y: e.clientY}); });

// ===================== 表の操作：試合をクリック・名前をドラッグ・何もないところで表を動かす =====================
let selMatch = null, selLeaf = null;
let drag = null;
function setHint(t){
  $('hint').textContent = say(t !== undefined ? t : undecided() && !doc.lot ? '' :
    doc.lot ? '空いている番号を押して、引いた人を入れることもできます' : LOTTERY ? '抽選が終わりました' : drawing() && doc.draw.mode !== 'lot' ? '名前をドラッグして入れ替える　名前をクリックしてシードを変える' : '');
}
$('sheet').addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('button')) return;
  const leaf = e.target.closest('.leaf'), mh = e.target.closest('.mhit, .shit');
  if (mh) return;   // 試合・線は click で
  const box = $('sheet');
  // tap：動かさずに離したら小窓を開く名前。leaf：つかんで動かす名前（② だけ。③ では名前の上からでも表を動かす）
  drag = {x: e.clientX, y: e.clientY, sl: box.scrollLeft, st: box.scrollTop, tap: leaf, leaf: drawing() && !doc.lot && !LOTTERY ? leaf : null, moved: false, id: e.pointerId, over: null};
  box.setPointerCapture(e.pointerId);
  if (!leaf) box.classList.add('panning');
});
$('sheet').addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  if (!drag.moved){ drag.moved = true; if (drag.leaf){ drag.leaf.classList.add('dragging'); hideLeafPop(); setHint('入れ替える相手の名前の上で離します（Esc でやめる）'); } }
  if (!drag.leaf){ stopZoomAnim(); zoom.area = null; $('sheet').scrollLeft = drag.sl - dx; $('sheet').scrollTop = drag.st - dy; return; }
  const t = document.elementFromPoint(e.clientX, e.clientY), over = t && t.closest ? t.closest('.leaf') : null;
  if (drag.over && drag.over !== over) drag.over.classList.remove('drop');
  drag.over = over && over !== drag.leaf ? over : null;
  if (drag.over) drag.over.classList.add('drop');
});
function endDrag(e, cancel){
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const d = drag; drag = null;
  $('sheet').classList.remove('panning');
  if (d.leaf) d.leaf.classList.remove('dragging');
  if (d.over) d.over.classList.remove('drop');
  setHint();
  if (cancel || !d.tap) return;
  if (!d.moved){ openLeafPop(d.tap.dataset.id); return; }
  if (d.leaf && d.over) swapSlots(+d.leaf.dataset.p, +d.over.dataset.p);
}
$('sheet').addEventListener('pointerup', e => endDrag(e, false));
$('sheet').addEventListener('pointercancel', e => endDrag(e, true));
$('sheet').addEventListener('lostpointercapture', e => { if (drag && e.pointerId === drag.id) endDrag(e, true); });
$('sheet').addEventListener('click', e => {
  const mh = e.target.closest('.mhit'), sh = e.target.closest('.shit');
  if (mh) openMatchPop(mh.dataset.m);
  else if (sh) toggleWin(sh.dataset.m, +sh.dataset.s);
});
// 線を押したとき：その側の人を勝ちにする。すでに勝ちならもとに戻す（得点・メモは残す）
function toggleWin(id, s){
  const m = st.byId.get(id); if (!m || m.kind !== 'match' || drawing()) return;
  const pid = s ? m.b : m.a; if (!pid) return;
  const was = doc.results[id] && doc.results[id].w === pid;
  const where = m.no ? '（試合 ' + m.no + '）' : '';
  edit(() => { const r = ensureRes(id); r.w = was ? '' : pid; if (!r.w && !Object.keys(r.sc).length && !r.note) delete doc.results[id]; },
    {msg: was ? '「' + nameOf(pid) + '」の勝ちを取り消しました' + where : '「' + nameOf(pid) + '」の勝ち' + where});
  if (!was) openMatchPop(id, null, true);   // 続けて得点を書けるように
}
$('sheet').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const mh = e.target.closest('.mhit'), leaf = e.target.closest('.leaf');
  if (mh){ e.preventDefault(); openMatchPop(mh.dataset.m); }
  else if (leaf){ e.preventDefault(); openLeafPop(leaf.dataset.id); }
});
// 2 つの枠を入れ替える。相手の枠が空き（不戦）なら、そこへ移す
async function swapSlots(p, q, msg){
  if (p === q || !doc.slots[p] || q < 0 || q >= doc.slots.length) return;
  const a = nameOf(doc.slots[p]), b = doc.slots[q] ? nameOf(doc.slots[q]) : '';
  if (drawing() && doc.draw.mode === 'lot'){   // くじで決まった位置は、うっかり動かさない
    const d = doc, v = await confirmDialog('くじで決まった位置を変えますか', '「' + a + '」' + (b ? 'と「' + b + '」を入れ替えます' : 'を動かします') + '。', [['やめる', null], ['変える', 'ok', true]]);
    if (v !== 'ok' || doc !== d) return;
  }
  return drawEdit(d => { [d.slots[p], d.slots[q]] = [d.slots[q], d.slots[p]]; },
    {msg: msg || (b ? '「' + a + '」と「' + b + '」を入れ替えました' : '「' + a + '」を移しました')});
}
// シード：枠の上から何番目かで決まる番号（標準の並び。第 1 と第 2 は反対の山）。
// 出す数は、組み合わせで決めたシードの数・不戦勝の数・4 のうち大きい方（参加者の数まで）
function seedInfo(){
  const S = doc.slots.length, n = doc.entries.length, order = T.seedOrder(S);
  const K = Math.min(n, Math.max(doc.draw.seeds, S - n, Math.min(4, S / 2)));
  const slotOf = j => order.indexOf(j);
  const bye = q => !doc.slots[q ^ 1];
  return {K, order, slotOf, bye, seedAt: q => order[q] <= K ? order[q] : 0};
}

// ===================== 小窓：試合の結果・参加者 =====================
function placePop(pop, anchor){
  pop.hidden = false;
  const r = anchor ? anchor.getBoundingClientRect() : $('wrap').getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
  let x = r.right + 10, y = r.top + r.height / 2 - ph / 2;
  if (x + pw > vw - 8) x = r.left - pw - 10;   // 右に入らなければ左
  if (x < 8){ x = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), vw - pw - 8); y = r.bottom + 8; if (y + ph > vh - 8) y = r.top - ph - 8; }
  pop.style.left = Math.round(x) + 'px';
  pop.style.top = Math.round(Math.max(8, Math.min(vh - ph - 8, y))) + 'px';
}
function popHead(title, onClose){
  const h = el('div', 'fp-head'), t = el('div', 'fp-title'); t.textContent = say(title);
  const x = el('button', 'fp-x', {title: '閉じる (Esc)', 'aria-label': '閉じる'}); x.innerHTML = ICON.close; x.onclick = onClose;
  h.append(t, x); return h;
}
const matchTitle = m => (m.id === '3rd' ? '3位決定戦' : T.roundName(m.r, st.R)) + (m.no ? '・試合 ' + m.no : '');
// 結果を書くときは、いまの対戦の 2 人（p）も記録する。あとで組み合わせが変わったら、その結果は自動で消える
const ensureRes = id => {
  const m = st.byId.get(id), r = doc.results[id] = doc.results[id] || {w: '', sc: {}, note: ''};
  if (m) r.p = [m.a, m.b];
  return r;
};
function openMatchPop(id, from, toScore){
  const m = st.byId.get(id); if (!m || m.kind !== 'match') return;
  if (drawing()) return toast('結果は、組み合わせを決めて「' + PHASE_NAME.result + '」に進むと入れられます');
  hideLeafPop();
  selMatch = id; popReturn = from || null;
  document.querySelectorAll('#sheet .mhit.sel').forEach(n => n.classList.remove('sel'));
  const hitEl = $('sheet').querySelector('.mhit[data-m="' + id + '"]');
  if (hitEl) hitEl.classList.add('sel');
  const pop = $('matchPop'); pop.replaceChildren();
  pop.append(popHead(matchTitle(m), hideMatchPop));
  const ready = m.a !== undefined && m.b !== undefined;
  for (const pid of [m.a, m.b]){
    const row = el('div', 'fp-side');
    const wb = el('button', 'win-btn', {'aria-pressed': 'false'}); wb.textContent = '勝ち';
    const nmEl = el('div', 'fp-name' + (pid ? '' : ' tbd'));
    const sc = el('input', 'sc', {type: 'text', maxlength: T.LIMIT.score, placeholder: '得点'});
    if (pid){
      const e = doc.entries.find(x => x.id === pid);
      nmEl.innerHTML = esc(nameOf(pid)) + (e && e.affil.trim() ? ' <small>（' + esc(e.affil.trim()) + '）</small>' : '');
      wb.dataset.pid = pid;   // 説明は読み上げ用の名前だけ（ツールチップがもう一方の行を隠さないように）
      wb.setAttribute('aria-label', nameOf(pid) + 'の勝ちにする（もう一度押すと取り消す）');
      sc.value = (m.res && m.res.sc && m.res.sc[pid]) || '';
      sc.setAttribute('aria-label', nameOf(pid) + 'の得点');
      wb.onclick = () => { edit(() => { const r = ensureRes(id); r.w = r.w === pid ? '' : pid; }, {keep: 'pop'}); syncMatchPop(); };
      onText(sc, v => edit(() => { const r = ensureRes(id); const t = v.trim().slice(0, T.LIMIT.score); if (t) r.sc[pid] = t; else delete r.sc[pid]; }, {typing: 'sc:' + id + ':' + pid}));
      sc.addEventListener('input', syncMatchPop);
      sc.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing){ ev.preventDefault(); const two = pop.querySelectorAll('.sc'); if (sc === two[0]) two[1].select(); else if (noWin()) pop.querySelector('.win-btn').focus(); else hideMatchPop(); } });
    } else {
      nmEl.textContent = '（まだ決まっていません）'; wb.disabled = true; sc.disabled = true;
    }
    row.append(wb, nmEl, sc); pop.append(row);
  }
  const nr = el('div', 'fp-row'), nl = el('label'); nl.textContent = 'メモ';
  const note = el('input', '', {type: 'text', maxlength: T.LIMIT.note, placeholder: '不戦勝・延長・棄権など'}); note.value = (m.res && m.res.note) || '';
  note.id = 'popNote'; nl.htmlFor = 'popNote';
  note.disabled = !ready;
  onText(note, v => edit(() => { const r = ensureRes(id); r.note = v.slice(0, T.LIMIT.note); }, {typing: 'note:' + id}));
  note.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing){ ev.preventDefault(); hideMatchPop(); } });
  nr.append(nl, note); pop.append(nr);
  // この試合の日程（対戦する 2 人が決まる前でも書ける）
  const sg = el('div', 'fp-sched');
  for (const k of SCHED.order){
    const lb = el('label'), sp = el('span'), i = el('input', '', {type: 'text', maxlength: T.LIMIT.sched, list: 'dl-' + k, 'data-sched': k, autocomplete: 'off'});
    sp.textContent = SCHED.labels[k]; i.placeholder = SCHED.examples[k] || ''; i.value = T.schedAt(doc, id)[k] || ''; lb.append(sp, i); sg.append(lb);
    onText(i, v => edit(() => T.setSched(doc, id, {[k]: v}), {typing: 'sched:' + id + ':' + k}));
    i.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing){ ev.preventDefault(); hideMatchPop(); } });
  }
  schedLists(); pop.append(sg);
  if (!ready){ const p = el('p', 'fp-note'); p.textContent = say('前の試合の結果が入ると、対戦する 2 人が決まります。'); pop.append(p); }
  const ask = el('p', 'fp-ask', {role: 'status'}); ask.id = 'popAsk'; ask.textContent = '勝ったほうの［勝ち］も押してください。'; ask.hidden = true; pop.append(ask);
  const foot = el('div', 'fp-foot');
  const clr = el('button', 'sbtn danger', {title: 'この試合の勝ち・得点・メモを消す'}); clr.textContent = '結果を消す'; clr.id = 'popClear';
  clr.onclick = () => { edit(() => { delete doc.results[id]; }); hideMatchPop(); };
  const ok = el('button', 'sbtn primary'); ok.textContent = '閉じる'; ok.onclick = hideMatchPop;
  foot.append(clr, ok); pop.append(foot);
  placePop(pop, hitEl);
  syncMatchPop();
  syncListSel();
  const first = (toScore && pop.querySelector('.sc:not(:disabled)')) || pop.querySelector('.win-btn:not(:disabled)') || ok;
  first.focus();
}
// 日程の欄に出す候補（もう書いてある言葉。同じ会場などを選ぶだけで入れられる）
function schedLists(){
  for (const k of SCHED.order){
    let d = $('dl-' + k); if (!d){ d = el('datalist'); d.id = 'dl-' + k; document.body.append(d); }
    d.replaceChildren(...[...new Set(Object.values(doc.sched.at).map(x => x[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ja', {numeric: true})).slice(0, 40).map(v => new Option('', v)));
  }
}
// 勝ちのボタンと「結果を消す」を、いまの結果に合わせる（打っている欄は描き直さない）
function syncMatchPop(){
  const pop = $('matchPop'); if (pop.hidden || !selMatch) return;
  const r = doc.results[selMatch];
  pop.querySelectorAll('.win-btn[data-pid]').forEach(b => b.setAttribute('aria-pressed', String(!!(r && r.w === b.dataset.pid))));
  const c = $('popClear'); if (c) c.disabled = !r;
  const k = $('popAsk'); if (k) k.hidden = !noWin();
}
// 得点だけ入っていて、勝ちがまだのとき（勝ちを選ばないと次の試合へ進まない）
function noWin(id = selMatch){ const r = doc.results[id]; return !!(r && !r.w && Object.keys(r.sc).length); }
let popReturn = null;
function hideMatchPop(){
  const pop = $('matchPop'); if (pop.hidden) return;
  const id = selMatch, back = popReturn; popReturn = null;
  pop.hidden = true; selMatch = null; typing = null;
  document.querySelectorAll('#sheet .mhit.sel').forEach(n => n.classList.remove('sel'));
  syncListSel();
  const f = back && back.isConnected ? back : $('sheet').querySelector('.mhit[data-m="' + id + '"]');
  if (f) f.focus({preventScroll: true});
}
function openLeafPop(id){
  if (T.isLotSpot(id)) return openSpotPop(id);
  if (LOTTERY && !doc.lot) return;   // 抽選が終わったあとは見るだけ
  const p = doc.slots.indexOf(id), e = doc.entries.find(x => x.id === id); if (p < 0 || !e) return;
  hideMatchPop();
  selLeaf = id;
  document.querySelectorAll('#sheet .leaf.sel').forEach(n => n.classList.remove('sel'));
  const g = $('sheet').querySelector('.leaf[data-id="' + id + '"]'); if (g) g.classList.add('sel');
  const pop = $('leafPop'); pop.replaceChildren();
  const direct = drawing() && !doc.lot;   // 位置も変えられるとき。Enter で表の次の人へ進み、続けて書ける
  pop.append(popHead(T.slotNos(doc)[p] + ' 番の参加者', hideLeafPop));
  const mk = (label, key, max, ph) => {
    const r = el('div', 'fp-row'), l = el('label'); l.textContent = label;
    const inp = el('input', '', {type: 'text', maxlength: max, placeholder: ph}); inp.value = e[key]; inp.id = 'leaf_' + key; l.htmlFor = inp.id;
    onText(inp, v => edit(() => { e[key] = v.slice(0, max); }, {typing: key[0] + ':' + id}));
    inp.addEventListener('keydown', ev => { if (ev.key !== 'Enter' || ev.isComposing) return; ev.preventDefault(); const nx = direct && leafAfter(id); if (nx) openLeafPop(nx); else hideLeafPop(); });
    r.append(l, inp); pop.append(r); return inp;
  };
  const first = mk('名前', 'name', T.LIMIT.name, '名前');
  mk('所属', 'affil', T.LIMIT.affil, '学校・クラス・チームなど');
  if (doc.lot){
    const no = lotLbl(doc.lot.drawn[id]), seed = !doc.lot.draw && T.lotIsSeed(doc, id);
    const nt = el('p', 'fp-note'); nt.textContent = seed ? 'シードなので、くじを引かずに ' + no + ' 番に決まっています。' : 'くじで ' + no + ' 番に決まりました。';
    const ft = el('div', 'fp-foot'), bk = el('button', 'sbtn danger', {title: 'この番号を戻して、引き直せるようにする'}), cl = el('button', 'sbtn primary');
    bk.textContent = 'くじを取り消す'; bk.disabled = seed; bk.onclick = () => { hideLeafPop(); lot.pick = id; lot.last = null; edit(() => T.lotBack(doc, id), {msg: '「' + nameOf(id) + '」の ' + no + ' 番を取り消しました'}); };
    cl.textContent = '閉じる'; cl.onclick = hideLeafPop;
    ft.append(bk, cl); pop.append(nt, ft); placePop(pop, g); first.focus(); first.select();
    return;
  }
  if (!drawing()){   // ③ では名前と所属の書き間違いだけを直せる
    const nt = el('p', 'fp-note'); nt.textContent = '位置・シードの変更は「' + PHASE_NAME.draw + '」に戻るとできます。当日の棄権は、相手を勝ちにしてメモに「棄権」と書きます。';
    const ft = el('div', 'fp-foot end'), cl = el('button', 'sbtn primary'); cl.textContent = '閉じる'; cl.onclick = hideLeafPop;
    ft.append(cl); pop.append(nt, ft);
    placePop(pop, g); first.focus(); first.select();
    return;
  }
  // シード：選んだ番号の位置へ移す（そこにいた人と入れ替える）
  const si = seedInfo(), cur = si.seedAt(p);
  const dr = el('div', 'fp-row'), dl = el('label'); dl.textContent = 'シード';
  const ds = el('select', '', {'aria-label': 'シードの番号'}); ds.id = 'leafSeed'; dl.htmlFor = 'leafSeed';
  if (!cur) ds.append(new Option('なし', ''));
  for (let j = 1; j <= si.K; j++){
    const q = si.slotOf(j), who = doc.slots[q];
    const t = '第' + j + 'シード' + (si.bye(q) ? '（1 回戦なし）' : '') + (who && who !== id ? '　いま：' + nameOf(who) : '');
    ds.append(new Option(t, String(j)));
  }
  ds.value = cur ? String(cur) : '';
  ds.onchange = async () => {
    const j = +ds.value; if (!j || j === cur) return;
    const q = si.slotOf(j), who = doc.slots[q];
    await swapSlots(p, q, '「' + nameOf(id) + '」を第' + j + 'シードにしました' + (who ? '（「' + nameOf(who) + '」と入れ替え）' : ''));
    openLeafPop(id); const d2 = $('leafSeed'); if (d2) d2.focus();
  };
  // 出る回戦をそろえた抽選会のあとは、標準の並びと枠がちがうので「第◯シード」は出さない（入れ替えはできる）
  if (!doc.draw.enter){ dr.append(dl, ds); pop.append(dr); }
  // 入れ替え（ドラッグの代わりにキーボードでもできるように）
  const sr = el('div', 'fp-row'), sl = el('label'); sl.textContent = '入れ替え';
  const sel = el('select', '', {'aria-label': '入れ替える相手'}); sel.id = 'leafSwap'; sl.htmlFor = 'leafSwap';
  sel.append(new Option('相手を選ぶ…', ''));
  let k = 0;
  doc.slots.forEach((x, q) => { if (!x) return; k++; if (x !== id) sel.append(new Option(k + '番　' + nameOf(x), String(q))); });
  const sb = el('button', 'sbtn'); sb.textContent = '入れ替える';
  sb.onclick = async () => { if (sel.value === '') return sel.focus(); await swapSlots(p, +sel.value); hideLeafPop(); };
  sr.append(sl, sel, sb); pop.append(sr);
  const hint = el('p', 'fp-note'); hint.textContent = 'Enter で次の番号の人へ進みます。表の名前を、ほかの名前の上へドラッグしても入れ替えられます（1 回戦のない人と入れ替えると、シードが入れ替わります）。'; pop.append(hint);
  const foot = el('div', 'fp-foot');
  const ok = el('button', 'sbtn primary'); ok.textContent = '閉じる'; ok.onclick = hideLeafPop;
  foot.classList.add('end'); foot.append(ok); pop.append(foot);
  placePop(pop, g);
  first.focus(); first.select();
}
function hideLeafPop(){
  const pop = $('leafPop'); if (pop.hidden) return;
  const id = selLeaf; pop.hidden = true; selLeaf = null; typing = null;
  document.querySelectorAll('#sheet .leaf.sel').forEach(n => n.classList.remove('sel'));
  const g = $('sheet').querySelector('.leaf[data-id="' + id + '"]'); if (g) g.focus({preventScroll: true});
}
function closePops(){ const a = document.activeElement; hideMatchPop(); hideLeafPop(); if (a && a.isConnected && !a.closest('.float-pop')) a.focus({preventScroll: true}); }
// 小窓の外を押したら閉じる（表の中の別の試合・名前を押したときは、そちらを開く）
document.addEventListener('pointerdown', e => {
  if (e.target.closest('.float-pop, dialog, .tool-help')) return;
  if (!$('matchPop').hidden && !e.target.closest('.mhit')) hideMatchPop();
  if (!$('leafPop').hidden && !e.target.closest('.leaf')) hideLeafPop();
}, true);
// 左の一覧の名前を選んでいる間は、表のその名前を強調する
$('entryList').addEventListener('focusin', e => {
  const row = e.target.closest('.entry'); document.querySelectorAll('#sheet .leaf.sel').forEach(n => n.classList.remove('sel'));
  if (row){ const g = $('sheet').querySelector('.leaf[data-id="' + row.dataset.id + '"]'); if (g) g.classList.add('sel'); }
});
$('entryList').addEventListener('focusout', () => { if (!selLeaf) document.querySelectorAll('#sheet .leaf.sel').forEach(n => n.classList.remove('sel')); });

// ===================== 下：状態 =====================
function renderInfo(){
  const c = $('chips'); c.replaceChildren();
  const chip = (t, cls, title) => { const s = el('span', 'chip' + (cls ? ' ' + cls : '')); s.textContent = say(t); if (title) s.title = say(title); c.append(s); };
  if (!doc.entries.length){ chip('参加者 0'); return; }
  chip('参加者 ' + doc.entries.length);
  if (doc.phase === 'setup' || undecided()) return;
  chip('試合 ' + st.done + ' / ' + st.all.length, 'opt', '結果を入れた試合 / 全部の試合');
  if (st.champion) chip('優勝 ' + nameOf(st.champion), 'win');
  if (st.runnerUp) chip('準優勝 ' + nameOf(st.runnerUp), 'opt');
  if (st.thirdPlace) chip('3位 ' + nameOf(st.thirdPlace), 'opt');
  else if (!st.third && st.R >= 2 && st.champion){
    const ls = st.rounds[st.R - 2].map(m => m.l).filter(Boolean);
    if (ls.length) chip('3位 ' + ls.map(nameOf).join('・'), 'opt');
  }
}

// ===================== 上：表の形 =====================
const LAYOUT_NAME = {h: '横向き', both: '左右から', v: '縦向き'};
function syncView(){
  const v = doc.view;
  $('viewName').textContent = LAYOUT_NAME[v.layout];
  document.querySelectorAll('#layoutSeg [data-layout]').forEach(b => { b.classList.toggle('on', b.dataset.layout === v.layout); b.setAttribute('aria-pressed', String(b.dataset.layout === v.layout)); });
  $('optNums').checked = v.nums; $('optScores').checked = v.scores; $('optSched').checked = v.sched; $('optAffil').checked = v.affil; $('optRed').checked = v.red;
}
$('layoutSeg').onclick = e => { const b = e.target.closest('[data-layout]'); if (b){ zoom.fit = true; edit(() => { doc.view.layout = b.dataset.layout; }); } };
$('optNums').onchange = e => edit(() => { doc.view.nums = e.target.checked; });
$('optScores').onchange = e => edit(() => { doc.view.scores = e.target.checked; });
$('optSched').onchange = e => edit(() => { doc.view.sched = e.target.checked; });
$('optAffil').onchange = e => edit(() => { doc.view.affil = e.target.checked; });
$('optRed').onchange = e => edit(() => { doc.view.red = e.target.checked; });

// ===================== 右：試合の一覧・書き出し・印刷 =====================
let openPane = '';
function openSide(p){
  openPane = openPane === p ? '' : p;
  $('sidePanel').classList.toggle('open', !!openPane);
  $('paneList').hidden = openPane !== 'list'; $('paneExp').hidden = openPane !== 'exp';
  document.querySelectorAll('.side-tab').forEach(t => { t.classList.toggle('on', t.dataset.pane === openPane); t.setAttribute('aria-selected', String(t.dataset.pane === openPane)); });
  try { localStorage.setItem(KEY.side, openPane); } catch {}
  renderSide();
  requestAnimationFrame(refit);
}
document.querySelectorAll('.side-tab').forEach(t => { t.onclick = () => openSide(t.dataset.pane); });
document.querySelectorAll('.side-close').forEach(b => { b.onclick = () => openSide(''); });
function setSideW(w){ w = Math.max(240, Math.min(620, w)); document.documentElement.style.setProperty('--side-w', w + 'px'); return w; }
$('sideResize').addEventListener('pointerdown', e => {
  const r = $('sideResize'); r.classList.add('drag'); r.setPointerCapture(e.pointerId);
  const x0 = e.clientX, w0 = $('sidePanel').querySelector('.side-main').getBoundingClientRect().width;
  const mv = ev => { setSideW(w0 + (x0 - ev.clientX)); };
  const up = ev => { r.classList.remove('drag'); r.removeEventListener('pointermove', mv); r.removeEventListener('pointerup', up);
    try { localStorage.setItem(KEY.sideW, String(Math.round(setSideW(w0 + (x0 - ev.clientX))))); } catch {} refit(); };
  r.addEventListener('pointermove', mv); r.addEventListener('pointerup', up);
});
function renderSide(){ if (openPane === 'list') renderList(); if (openPane === 'exp') drawExportPreview(); }
function renderList(){
  const box = $('matchList'); box.replaceChildren();
  if (!st.all.length){ const p = el('p', 'muted'); p.textContent = doc.entries.length < 2 ? '参加者が 2 人以上になると、試合が並びます。' : '試合がありません。'; box.append(p); return; }
  let lastHead = '';
  for (const m of st.all){
    const head = m.id === '3rd' ? '3位決定戦' : T.roundName(m.r, st.R);
    if (head !== lastHead){ const h = el('div', 'ml-round'); h.textContent = head; box.append(h); lastHead = head; }
    const b = el('button', 'ml-item' + (m.id === selMatch ? ' sel' : '')); b.dataset.m = m.id;
    const no = el('span', 'ml-no'); no.textContent = m.no;
    const vs = el('span', 'ml-vs');
    const sc = (m.res && m.res.sc) || {};
    for (const pid of [m.a, m.b]){
      const s = el('span', pid === undefined ? 'tbd' : m.w && m.w === pid ? 'w' : '');
      s.textContent = pid === undefined ? '（未定）' : nameOf(pid);
      const p = el('span', 'ml-pt' + (m.w && m.w === pid ? ' w' : '')); p.textContent = (pid && sc[pid]) || '';
      vs.append(s, p);
    }
    const wl = T.schedLines(T.schedAt(doc, m.id), SCHED); if (wl.length){ const w = el('span', 'ml-when'); w.textContent = wl.join('　'); vs.append(w); }
    const right = el('span', 'ml-sc');
    right.textContent = m.w || m.a === undefined || m.b === undefined ? '' : noWin(m.id) ? '勝ちがまだ' : '未入力';
    if (m.res && m.res.note){ const n = el('div', 'ml-state'); n.textContent = m.res.note; right.append(n); }
    b.append(no, vs, right);
    b.title = matchTitle(m) + (drawing() ? '：結果は「' + PHASE_NAME.result + '」で入れる' : '：クリックで結果を入れる');
    b.onclick = () => {
      const hitEl = $('sheet').querySelector('.mhit[data-m="' + m.id + '"]');
      if (hitEl) hitEl.scrollIntoView({block: 'nearest', inline: 'nearest'});
      openMatchPop(m.id, b);
    };
    box.append(b);
  }
}
function syncListSel(){ document.querySelectorAll('#matchList .ml-item').forEach(b => b.classList.toggle('sel', b.dataset.m === selMatch)); }
// 一覧の順に、番号・名前・決まった枠の番号をコピーする（表計算の番号の列へ貼り付けられる）
$('btnNumbers').onclick = async () => {
  try { await navigator.clipboard.writeText(T.toTSV(T.numberRows(doc))); toast('一覧の順に「順番・名前・番号」をコピーしました（Excel・スプレッドシートに貼り付けられます）', 3500); }
  catch { toast('コピーできませんでした。もう一度押してください', 4000); }
};
// ---- Excel の名簿（モードの設定 excel があるときだけ）：参加者を読む・決まった番号を書きこむ。ファイルはこの画面の中だけで扱う ----
const XL = MODE && MODE.excel; $('btnXlRead').hidden = $('btnXlWrite').hidden = !XL; if (XL) $('btnXlRead').classList.add('primary');
let xlJob = '', xlThen = null;
const names = (a, f) => a.slice(0, 5).map(f).join('、') + (a.length > 5 ? ' など' : '');
const rowName = r => '「' + (r.name || r.tag) + '」';
function openXl(title, lead, notes, ok, then){
  $('xlTitle').textContent = say(title); $('xlLead').textContent = say(lead); $('xlNotes').replaceChildren();
  for (const [t, warn] of notes.filter(Boolean)){ const li = el('li', warn ? 'warn' : ''); li.textContent = say(t); $('xlNotes').append(li); }
  $('xlOk').hidden = !ok; $('xlOk').textContent = ok || ''; $('xlNo').textContent = ok ? 'やめる' : '閉じる'; xlThen = then;
  $('dlgXl').showModal(); if (ok) $('xlOk').focus();
}
$('xlOk').onclick = () => { const f = xlThen; $('dlgXl').close(); if (f) f(); };
$('dlgXl').addEventListener('close', () => { xlThen = null; });
$('btnXlRead').onclick = () => { xlJob = 'read'; $('xlFile').value = ''; $('xlFile').click(); };
$('btnXlWrite').onclick = () => { xlJob = 'write'; $('xlFile').value = ''; $('xlFile').click(); };
$('xlFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const book = await TournamentXlsx.open(await f.arrayBuffer()), list = TournamentXlsx.findList(book, XL);
    await (xlJob === 'read' ? xlRead : xlWrite)(f, book, list);
  } catch (err){ if (!err.forUser) console.error(err); openXl('Excel を使えませんでした', err.forUser ? err.message : 'ファイルを読めませんでした。Excel で開いて保存し直すと、読めることがあります。', [], '', null); }
};
function xlRead(f, book, list){
  const r = T.readRoster(list.rows), sl = TournamentXlsx.slots(book, list, XL.tag), L = XL.label, probe = T.blankDoc();
  T.applyRoster(probe, r.use, sl.tags, XL.tagName);
  const n = probe.entries.length, extra = n - r.use.length, fits = !sl.sizes.length || sl.sizes.includes(n);
  if (n < 2) return openXl('Excel から読む', '「' + list.sheet.name + '」のシートに、名前が 2 人以上見つかりませんでした。', [], '', null);
  if (n > T.MAX) return openXl('Excel から読む', n + ' 人あります。' + T.MAX + ' 人までです。', [], '', null);
  openXl('Excel から読む', '「' + list.sheet.name + '」のシートから、' + r.use.length + ' 人を読みこみます。', [
    extra && [XL.tagName + 'の枠（' + names([...sl.tags.values()], x => x) + '）が ' + extra + ' あります。その番号に先に入れて、合わせて ' + n + ' 人にします。'],
    !fits && ['Excel の表は ' + sl.sizes[0] + ' 枠ですが、読みこむのは ' + n + ' 人です。このまま抽選すると、表と合いません。名簿を確かめてください。', true],
    r.fixed.length && ['先に' + L + 'が決まっている：' + names(r.fixed, x => rowName(x) + x.place + ' 番') + (r.fixed.length > 5 ? '（全部で ' + r.fixed.length + '）' : '')],
    r.noName.length && ['「' + XL.name + '」がまだない行が ' + r.noName.length + ' 行あります。「' + XL.no + '」の区分（' + names(r.noName, x => x.tag) + '）を、名前の代わりに入れます。'],
    r.dup.length && ['同じ名前が 2 回あります：' + names(r.dup, rowName) + '（' + r.dup.length + ' 行）。上の行だけを使います。', true],
    r.blank.length && ['途中に、名前のない行があります（' + names(r.blank, x => x.row + ' 行目') + '）。とばします。', true],
    doc.entries.length && ['いまの参加者と組み合わせ' + (hasResults() ? '、入れてある結果' : '') + 'は、置き換わります（元に戻すで戻せます）。']
  ], '読みこむ', () => {
    edit(() => T.applyRoster(doc, r.use, sl.tags, XL.tagName), {msg: n + ' 人を読みこみました。一覧を確かめてください'});
    $('btnNext').focus({preventScroll: true});
  });
}
async function xlWrite(f, book, list){
  const m = T.matchRoster(doc, list.rows), L = XL.label, sl = TournamentXlsx.slots(book, list, XL.tag), no = T.placeNos(doc);
  // 代表の枠として入れた参加者は、名簿に行がなくてよい（番号が表の印と合っているとき）
  m.extra = m.extra.filter(e => sl.tags.get(no.get(e.id)) !== e.name);
  const clash = list.rows.filter(r => sl.tags.has(m.nums.get(r.row)));
  if (!m.count) return openXl('Excel に書きこむ', '「' + list.sheet.name + '」のシートに、この表と同じ名前が 1 つもありません。別の大会のファイルではないか、確かめてください。', [], '', null);
  const cleared = m.miss.concat(m.dup).filter(r => r.place);
  const {blob, unseen} = await TournamentXlsx.fill(book, list, m.nums), name = f.name.replace(/\.xls[xm]$/i, '') + '_' + L + '入り' + (/\.xlsm$/i.test(f.name) ? '.xlsm' : '.xlsx');
  openXl('Excel に書きこむ', '「' + list.sheet.name + '」のシートに、' + m.count + ' 人の' + L + 'を書きこみます。もとのファイルは変えずに、「' + name + '」という名前で保存します。', [
    doc.draw.mode === 'order' && ['抽選会ではなく、一覧の順に自動で並べた番号です。', true],
    sl.sizes.length && !sl.sizes.includes(doc.entries.length) && ['Excel の表は ' + sl.sizes[0] + ' 枠ですが、この表は ' + doc.entries.length + ' 人です。番号の位置が合わないので、確かめてください。', true],
    clash.length && [XL.tagName + 'の枠に入る：' + names(clash, r => rowName(r) + m.nums.get(r.row) + ' 番') + '（' + clash.length + '）', true],
    m.extra.length && ['この表にあって、Excel にない（書きこめません）：' + names(m.extra, e => '「' + (e.name || '名前なし') + '」') + '（' + m.extra.length + '）', true],
    m.miss.length && ['Excel にあって、この表にない（' + L + 'は空にします）：' + names(m.miss, rowName) + '（' + m.miss.length + '）', true],
    m.moved.length && ['もとの' + L + 'と変わる：' + names(m.moved, r => rowName(r) + r.place + ' → ' + m.nums.get(r.row)) + '（' + m.moved.length + '）', true],
    cleared.length && ['もとの' + L + 'を消す：' + names(cleared, r => rowName(r) + r.place) + '（' + cleared.length + '）', true],
    m.dup.length && ['同じ名前が 2 回あるので、上の行だけに書きます：' + names(m.dup, rowName) + '（' + m.dup.length + '）'],
    m.noName.length && ['「' + XL.name + '」がまだない行が ' + m.noName.length + ' 行あります。Excel の表では「0」と出るので、名前を入れてから渡してください。', true],
    unseen.length && ['Excel の表に出てこない番号があります：' + names(unseen, r => rowName(r) + m.nums.get(r.row) + ' 番') + '（' + unseen.length + '）。表の大きさが合っているか、確かめてください。', true]
  ], '保存する', () => { download(blob, name); toast('「' + name + '」を、ダウンロードのフォルダに保存しました', 4500); });
}
$('btnCopyTable').onclick = async () => {
  const tsv = T.toTSV(T.resultRows(doc, st, SCHED));
  try { await navigator.clipboard.writeText(tsv); toast('試合の結果を表としてコピーしました（Excel・スプレッドシートに貼り付けられます）', 3500); }
  catch { toast('コピーできませんでした。［CSV に保存］を使ってください', 4000); }
};
$('btnSaveCSV').onclick = () => {
  const csv = '﻿' + T.toCSV(T.resultRows(doc, st, SCHED));   // 先頭の BOM：Excel で文字化けしないように
  download(new Blob([csv], {type: 'text/csv'}), safeName(doc.name || 'トーナメント') + '_試合結果.csv');
  toast('ダウンロードのフォルダに保存しました');
};

// 書き出し
function exportSheet(trans){
  const s = buildSheet({screen: false, pal: PAL_PRINT(), paper: trans ? '' : '#ffffff'});
  if (!s) return null;
  return {W: s.W, H: s.H, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s.W + ' ' + s.H + '" width="' + s.W + '" height="' + s.H + '">' + s.body + '</svg>'};
}
function drawExportPreview(){
  const s = exportSheet(false);
  $('expPrev').innerHTML = s ? s.svg : '<p class="muted">参加者を入れると、ここに表の見本が出ます。</p>';
  if (!$('expName').value || $('expName').dataset.auto === '1'){ $('expName').value = safeName(doc.title.trim() || doc.name); $('expName').dataset.auto = '1'; }
}
$('expName').addEventListener('input', () => { $('expName').dataset.auto = ''; });
async function pngBlob(s, scale){
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.svg);
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = Math.round(s.W * scale); cv.height = Math.round(s.H * scale);
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('画像を作れませんでした')), 'image/png'));
}
$('expSave').onclick = async () => {
  const s = exportSheet($('expTrans').checked); if (!s) return toast('参加者がいないので、書き出すものがありません');
  const name = safeName($('expName').value.trim() || 'トーナメント表');
  try {
    if ($('expFmt').value === 'svg') download(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + s.svg], {type: 'image/svg+xml'}), name + '.svg');
    else download(await pngBlob(s, +$('expScale').value), name + '.png');
    toast('ダウンロードのフォルダに保存しました');
  } catch (e){ toast('書き出せませんでした：' + e.message, 4000); }
};
$('expCopy').onclick = async () => {
  const s = exportSheet($('expTrans').checked); if (!s) return toast('参加者がいないので、コピーするものがありません');
  try {
    await navigator.clipboard.write([new ClipboardItem({'image/png': pngBlob(s, +$('expScale').value)})]);
    toast('画像をコピーしました（Word・PowerPoint に貼り付けられます）');
  } catch (e){ toast('コピーできませんでした：' + e.message, 4000); }
};
// 印刷：表だけを 1 枚に収める。向きは自動なら表の縦横の長い方に合わせる
const prPref = Object.assign({paper: 'A4', orient: 'auto'}, lsGet(KEY.print) || {});
$('prPaper').value = ['A4', 'A3', 'B4'].includes(prPref.paper) ? prPref.paper : 'A4';
$('prOrient').value = ['auto', 'landscape', 'portrait'].includes(prPref.orient) ? prPref.orient : 'auto';
$('prPaper').onchange = $('prOrient').onchange = () => lsSet(KEY.print, {paper: $('prPaper').value, orient: $('prOrient').value});
// 用紙の大きさ（mm、縦向き）。余白 10mm を除いた範囲に、表の縦横比を保って収める（印刷の vh は用紙の高さにならないので、mm で指定する）
const PAPER = {A4: [210, 297], A3: [297, 420], B4: [257, 364]}, MARGIN = 10;
function printLayout(W, H, paper, orient){
  const [pw, ph] = PAPER[paper] || PAPER.A4;
  const fit = o => { const cw = (o === 'landscape' ? ph : pw) - 2 * MARGIN - 1, ch = (o === 'landscape' ? pw : ph) - 2 * MARGIN - 1;
    const k = Math.min(cw / W, ch / H); return {orient: o, w: W * k, h: H * k, k}; };
  if (orient !== 'auto') return fit(orient);
  const a = fit('portrait'), b = fit('landscape');
  return b.k > a.k ? b : a;   // 大きく印刷できる向き
}
$('btnPrint').onclick = () => {
  const s = exportSheet(false); if (!s) return toast('参加者がいないので、印刷するものがありません');
  const L = printLayout(s.W, s.H, $('prPaper').value, $('prOrient').value);
  $('printStyle').textContent = '@page{size:' + $('prPaper').value + ' ' + L.orient + ';margin:' + MARGIN + 'mm}';
  $('printArea').innerHTML = s.svg.replace(/ width="\d+" height="\d+"/, ' style="width:' + L.w.toFixed(1) + 'mm;height:' + L.h.toFixed(1) + 'mm"');
  window.print();
};
addEventListener('afterprint', () => { $('printArea').replaceChildren(); });

// ===================== 保存・タブ =====================
// 1 タブ = 1 つのトーナメント表（共通仕様 4.5）。いま選んでいるタブの中身が doc・hist・save に入っていて、切り替えるときにタブへ書き戻す。
// save.mark：最後に明示的に保存したときの中身。いまの中身と違えば「保存していない変更あり」
const save = {mark: '', where: '', time: 0, fileHandle: null, autoFile: false, fileTimer: 0, autoTimer: 0};
const tabs = []; let cur = 0, tabSeq = 1;
const newTabObj = (d, o = {}) => ({id: Date.now().toString(36) + (tabSeq++), doc: d, hist: {undo: [], redo: []}, zoom: {z: 1, fit: true},
  mark: typeof o.mark === 'string' ? o.mark : contentJSON(d), where: o.where || '', time: o.time || 0, fileHandle: o.fileHandle || null, autoFile: false});
function stashTab(){
  const t = tabs[cur]; if (!t) return;
  t.doc = doc; t.hist = {undo: hist.undo, redo: hist.redo}; t.zoom = {z: zoom.z, fit: zoom.fit, area: zoom.area};
  Object.assign(t, {mark: save.mark, where: save.where, time: save.time, fileHandle: save.fileHandle, autoFile: save.autoFile});
}
function showTab(){
  const t = tabs[cur];
  clearTimeout(save.fileTimer);
  closePops(); stopSpin(); lot.last = null; lot.pick = '';
  doc = t.doc; hist.undo = t.hist.undo; hist.redo = t.hist.redo; stopZoomAnim(); zoom.z = t.zoom.z; zoom.fit = t.zoom.fit; zoom.area = t.zoom.area ?? null;
  Object.assign(save, {mark: t.mark, where: t.where, time: t.time, fileHandle: t.fileHandle, autoFile: t.autoFile});
  typing = null;
  refresh(); if (zoom.area !== null) focusSlot(zoom.area, false);
  syncAutoItem(); syncSaveStatus();
}
// タブを切り替える前に、書きかけの内容を保存先へ出しておく
function flushTab(){
  if (save.autoFile && save.fileHandle){ clearTimeout(save.fileTimer); writeFile(save.fileHandle, true); }
  stashTab();
}
function switchTab(i){
  if (i === cur || !tabs[i]) return syncTabs();
  flushTab(); cur = i; showTab(); autoSave();
}
function addTab(d, o = {}){
  flushTab();
  const t = newTabObj(d, o); tabs.push(t); cur = tabs.length - 1;
  showTab(); autoSave();
  return t;
}
// 同じ名前のタブがあるときは「名前 2」のようにして見分ける
function uniqueName(base){
  stashTab();
  const used = new Set(tabs.map(t => t.doc.name));
  if (!used.has(base)) return base;
  let n = 2; while (used.has(base + ' ' + n)) n++;
  return base + ' ' + n;
}
const isBlank = d => !d.entries.length && !d.title.trim() && !d.sub.trim();
const dirty = () => contentJSON(doc) !== save.mark;
const tabDirty = i => i === cur ? dirty() : contentJSON(tabs[i].doc) !== tabs[i].mark;
async function closeTab(i){
  const t = tabs[i]; if (!t) return;
  stashTab();
  if (tabDirty(i) && !isBlank(t.doc)){
    if (i !== cur) switchTab(i);   // 保存の対象が見えるように、そのタブを表示する
    const v = await confirmDialog('保存していない変更があります', '「' + doc.name + '」を閉じる前に、どうしますか。',
      [['キャンセル', null], ['保存せずに閉じる', 'drop'], ['保存して閉じる', 'save', true]]);
    if (v === null) return;
    if (v === 'save' && !await saveMain()) return;   // 保存できなければ閉じない
  }
  stashTab();
  i = tabs.indexOf(t); if (i < 0) return;
  const wasCur = i === cur;
  clearTimeout(save.fileTimer);
  tabs.splice(i, 1);
  if (!tabs.length){ tabs.push(newTabObj(Object.assign(T.blankDoc(), {name: '無題'}))); cur = 0; }
  else if (wasCur) cur = Math.min(i, tabs.length - 1);
  else if (i < cur) cur--;
  showTab(); autoSave();
}
function syncTabs(){
  const name = i => i === cur ? doc.name : tabs[i].doc.name;
  $('tabStrip').innerHTML = tabs.map((t, i) => {
    const d = tabDirty(i), on = i === cur;
    return '<button class="dtab' + (on ? ' on' : '') + '" role="tab" aria-selected="' + on + '" data-tab="' + i + '" title="' + esc(name(i)) + (d ? '（保存していない変更があります）' : '') + (on ? '　ダブルクリック・F2 で名前を変更' : '') + '">' +
      '<span class="nm">' + esc(name(i)) + '</span>' + (d ? '<span class="dot" aria-label="保存していない変更あり"></span>' : '') +
      (on ? '<span class="rn" role="button" tabindex="0" data-rename-tab aria-label="名前を変更…" title="名前を変更…">' + ICON.rename + '</span>' : '') +
      '<span class="x" role="button" tabindex="0" data-close-tab="' + i + '" aria-label="「' + esc(name(i)) + '」を閉じる" title="閉じる">×</span></button>';
  }).join('');
  $('tabList').innerHTML = tabs.map((t, i) =>
    '<button class="mi" data-tab="' + i + '"><span class="dot" style="' + (tabDirty(i) ? '' : 'visibility:hidden') + '"></span><span>' + esc(name(i)) + '</span><kbd>' + (i === cur ? '表示中' : '') + '</kbd></button>').join('') +
    '<button class="mi" id="tabListRename"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12 4 4L8 20l-5 1zM14 6l4 4"/></svg><span>表示中の表の名前を変更…</span><kbd></kbd></button>';
  const on = $('tabStrip').querySelector('.dtab.on'); if (on) on.scrollIntoView({block: 'nearest', inline: 'nearest'});
}
$('tabStrip').addEventListener('click', e => {
  const x = e.target.closest('[data-close-tab]');
  if (x){ e.stopPropagation(); closeTab(+x.dataset.closeTab); return; }
  if (e.target.closest('[data-rename-tab]')){ e.stopPropagation(); rename(e.target.closest('[data-rename-tab]')); return; }
  const b = e.target.closest('[data-tab]'); if (b) switchTab(+b.dataset.tab);
});
$('tabStrip').addEventListener('keydown', e => {
  const x = e.target.closest('[data-close-tab]'), rn = e.target.closest('[data-rename-tab]');
  if ((x || rn) && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); e.stopPropagation(); if (x) closeTab(+x.dataset.closeTab); else rename(rn); return; }
  const b = e.target.closest('[data-tab]');
  if (b && e.key === 'F2'){ e.preventDefault(); switchTab(+b.dataset.tab); rename($('tabStrip').querySelector('.dtab.on')); }
});
$('tabStrip').addEventListener('dblclick', e => { const b = e.target.closest('[data-tab]'); if (b && !e.target.closest('[data-close-tab]')){ switchTab(+b.dataset.tab); rename($('tabStrip').querySelector('.dtab.on')); } });
$('tabList').addEventListener('click', e => {
  if (e.target.closest('#tabListRename')){ rename($('btnFile')); return; }
  const b = e.target.closest('[data-tab]'); if (b) switchTab(+b.dataset.tab);
});
$('btnNewTab').onclick = () => newDoc();

function changed(){
  clearTimeout(save.autoTimer); save.autoTimer = setTimeout(autoSave, 300);
  if (save.autoFile){ clearTimeout(save.fileTimer); save.fileTimer = setTimeout(() => writeFile(save.fileHandle, true), 1200); }
  syncSaveStatus(); syncTabs();
}
// 開いているタブぜんぶを、このブラウザへ自動で保存する（次に開いたときの続き）
function autoSave(){
  stashTab();
  const ok = lsSet(KEY.tabs, {cur, at: Date.now(), tabs: tabs.map(t => ({id: t.id, doc: t.doc, mark: t.mark, where: t.where, time: t.time}))});
  syncSaveStatus(ok); syncTabs();
}
const timeText = t => { const d = new Date(t); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
function syncSaveStatus(okAuto = true){
  const s = $('saveStatus');
  s.classList.toggle('warn', !okAuto);
  if (!okAuto){ s.textContent = 'ブラウザに自動保存できません（保存の容量・設定を確かめます）'; return; }
  if (save.autoFile) s.textContent = 'ファイル「' + save.fileHandle.name + '」に自動保存中';
  else if (!dirty() && save.time) s.textContent = (save.where || '保存') + '済み（' + timeText(save.time) + '）';
  else s.textContent = '自動保存済み・' + (save.time ? '保存後に変更あり' : 'まだ保存していません');
}
function markSaved(where){ save.mark = contentJSON(doc); save.where = where; save.time = Date.now(); autoSave(); }
function saveBrowser(){
  const list = lsGet(KEY.saves) || [];
  const i = list.findIndex(x => x.name === doc.name);
  const item = {name: doc.name, time: Date.now(), doc};
  if (i >= 0) list.splice(i, 1);
  list.unshift(item);
  if (list.length > 30) list.length = 30;
  if (!lsSet(KEY.saves, list)){ toast('ブラウザに保存できませんでした（容量がいっぱいかもしれません）。ファイルに保存してください', 4500); return false; }
  markSaved('ブラウザに保存');
  toast('ブラウザに「' + doc.name + '」を保存しました');
  return true;
}
const safeName = s => String(s || '').replace(/[\\/:*?"<>|]/g, '_').trim() || 'トーナメント表';
const fileName = () => safeName(doc.name) + '.json';
async function writeFile(h, quiet){
  const t = tabs[cur], body = JSON.stringify(doc, null, 1), snap = contentJSON(doc);   // 書き始めの内容と、そのタブを覚えておく
  try {
    const w = await h.createWritable(); await w.write(body); await w.close();
    if (tabs[cur] === t){ Object.assign(save, {fileHandle: h, where: 'ファイルに保存', time: Date.now(), mark: snap}); autoSave(); }   // 書いている間に打った分は、まだ「保存していない変更」のまま
    else { t.fileHandle = h; t.mark = snap; t.where = 'ファイルに保存'; t.time = Date.now(); autoSave(); }
    if (!quiet) toast('ファイル「' + h.name + '」に保存しました');
    return true;
  } catch (e){
    if (tabs[cur] === t && save.autoFile){ save.autoFile = false; syncAutoItem(); }
    toast('ファイルに保存できませんでした：' + e.message + '（ほかの保存先を選んでください）', 5000); return false;
  }
}
const FILE_TYPES = [{description: 'トーナメント表（JSON）', accept: {'application/json': ['.json']}}];
async function saveFile(){
  if (window.showSaveFilePicker){
    try { return await writeFile(await showSaveFilePicker({suggestedName: fileName(), types: FILE_TYPES})); }
    catch (e){ if (e.name !== 'AbortError') toast('保存できませんでした：' + e.message); return false; }
  }
  download(new Blob([JSON.stringify(doc, null, 1)], {type: 'application/json'}), fileName());
  markSaved('ファイルに保存'); toast('ダウンロードのフォルダに保存しました');
  return true;
}
async function saveMain(){ return save.fileHandle ? writeFile(save.fileHandle) : saveBrowser(); }
function download(blob, name){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function toggleAutoFile(){
  if (save.autoFile){ save.autoFile = false; syncAutoItem(); syncSaveStatus(); return toast('ファイルへの自動保存を止めました'); }
  if (!window.showSaveFilePicker) return toast('このブラウザでは、ファイルへの自動保存は使えません（Chrome で使えます）', 4000);
  try {
    const h = await showSaveFilePicker({suggestedName: fileName(), types: FILE_TYPES});
    if (await writeFile(h, true)){ save.autoFile = true; syncAutoItem(); syncSaveStatus(); toast('ファイル「' + h.name + '」への自動保存を始めました'); }
  } catch (e){ if (e.name !== 'AbortError') toast('始められませんでした：' + e.message); }
}
function syncAutoItem(){
  $('miAutoLabel').textContent = save.autoFile ? 'ファイルへの自動保存を停止' : 'ファイルへの自動保存を開始…';
  $('icAutoStart').hidden = save.autoFile; $('icAutoStop').hidden = !save.autoFile;
}
function confirmDialog(title, text, buttons){
  return new Promise(res => {
    const dlg = $('dlgConfirm'), back = document.activeElement;
    $('cfTitle').textContent = say(title); $('cfText').textContent = say(text);
    const row = $('cfRow'); row.replaceChildren();
    for (const [label, val, primary] of buttons){
      const b = el('button', 'sbtn' + (primary ? ' primary' : '')); b.textContent = label;
      b.onclick = () => { dlg.onclose = null; dlg.close(); if (back && back.isConnected) back.focus(); res(val); }; row.append(b);
    }
    dlg.onclose = () => { if (dlg.open) return;   // 前の確認の「閉じた」が遅れて届いたとき、いまの確認を取り消さない
      if (back && back.isConnected) back.focus(); res(null); };
    dlg.showModal();
  });
}
// 新規作成・読み込みは、いつも新しいタブで開く（共通仕様 4.5）。いまのタブの内容は置き換えない
function newDoc(){
  addTab(Object.assign(T.blankDoc(), {name: uniqueName('無題')}));
  if (narrow()) openTools(true);
  $('inTitle').focus();
}
async function openFile(){
  try {
    let text, handle = null;
    if (window.showOpenFilePicker){
      [handle] = await showOpenFilePicker({types: FILE_TYPES});
      text = await (await handle.getFile()).text();
    } else {
      text = await new Promise((res, rej) => {
        const inp = el('input', '', {type: 'file', accept: '.json,application/json'});
        inp.onchange = () => inp.files[0] ? inp.files[0].text().then(res, rej) : rej(Object.assign(new Error(''), {name: 'AbortError'}));
        inp.click();
      });
    }
    const d = T.sanitize(JSON.parse(text)); d.name = uniqueName(d.name);
    addTab(d, {where: 'ファイルから開いた', time: Date.now(), fileHandle: handle && handle.createWritable ? handle : null});
    toast('「' + doc.name + '」を新しいタブで開きました');
  } catch (e){
    if (e.name !== 'AbortError') toast('開けませんでした：' + (e instanceof SyntaxError ? 'ファイルの形式が違います' : e.message), 4500);
  }
}
function openSavedDialog(){
  const list = lsGet(KEY.saves) || [];
  const box = $('openList'); box.replaceChildren();
  const fmt = t => new Date(t).toLocaleString('ja-JP', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'});
  list.forEach((it, i) => {
    const c = el('div', 'cand'), d = el('div'), b = el('b'), s = el('span');
    b.textContent = it.name; s.textContent = fmt(it.time) + '・明示保存' + (it.doc && Array.isArray(it.doc.entries) ? '・参加者 ' + it.doc.entries.length : '');
    d.append(b, s);
    const ob = el('button', 'sbtn primary'); ob.textContent = '開く';
    ob.onclick = () => {
      $('dlgOpen').close();
      try { const x = T.sanitize(it.doc); x.name = uniqueName(x.name); addTab(x, {where: 'ブラウザに保存', time: it.time}); toast('「' + it.name + '」を新しいタブで開きました'); }
      catch (e){ toast('開けませんでした：' + e.message, 4000); }
    };
    const db = el('button', 'sbtn'); db.textContent = '消す'; db.title = 'ブラウザから消す';
    db.onclick = async () => {
      const v = await confirmDialog('ブラウザから消す', '「' + it.name + '」を消します。元に戻せません。', [['やめる', null], ['消す', 'del', true]]);
      if (v === 'del'){ const l = lsGet(KEY.saves) || []; l.splice(i, 1); lsSet(KEY.saves, l); }
      openSavedDialog();
    };
    c.append(d, ob, db); box.append(c);
  });
  if (!list.length){ const p = el('p', 'dlg-note'); p.textContent = 'ブラウザに保存した内容はまだありません。いま開いている表は、自動で保存されています。'; box.append(p); }
  if (!$('dlgOpen').open) $('dlgOpen').showModal();
}
let renameFrom = null;
function rename(from){
  renameFrom = from || document.activeElement;
  $('nameInput').value = doc.name;
  $('dlgName').showModal(); $('nameInput').select();
}
$('dlgName').addEventListener('close', () => { const f = renameFrom; renameFrom = null; const t = f && f.isConnected ? f : $('tabStrip').querySelector('.dtab.on'); if (t) t.focus(); });
$('nameOk').onclick = () => {
  const v = $('nameInput').value.trim().slice(0, 60);
  if (v && v !== doc.name) edit(() => { doc.name = v; });
  $('dlgName').close();
};
$('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); $('nameOk').click(); } });
document.querySelectorAll('dialog [data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

$('miNew').onclick = newDoc; $('miRename').onclick = () => rename($('btnFile'));
$('miSave').onclick = saveMain; $('miSaveBrowser').onclick = saveBrowser; $('miSaveFile').onclick = saveFile;
$('miOpenSaved').onclick = openSavedDialog; $('miOpen').onclick = openFile; $('miAuto').onclick = toggleAutoFile;
$('saveStatus').onclick = openSavedDialog;
$('kbSave').textContent = isMac ? '⌘S' : 'Ctrl+S'; $('kbOpen').textContent = isMac ? '⌘O' : 'Ctrl+O';
$('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
if (!isMac){ $('btnUndo').title = '元に戻す (Ctrl+Z)'; $('btnRedo').title = 'やり直し (Ctrl+Shift+Z)'; }
// メニューの項目を押したら、いったん閉じる（ホバーで開いたままにしない）。Esc で閉じて入口へ戻る
document.querySelectorAll('.hmenu').forEach(m => {
  const opener = m.querySelector(':scope > button');
  m.addEventListener('click', e => { if (e.target.closest('.mi')){ m.classList.add('closed'); document.activeElement && document.activeElement.blur(); } });
  m.addEventListener('mouseleave', () => m.classList.remove('closed'));
  opener.addEventListener('click', () => { m.classList.remove('closed'); opener.setAttribute('aria-expanded', 'true'); });
  m.addEventListener('focusout', () => setTimeout(() => { if (!m.contains(document.activeElement)) opener.setAttribute('aria-expanded', 'false'); }));
  m.addEventListener('keydown', e => {
    const items = [...m.querySelectorAll('.menu button:not([disabled]), .menu input')].filter(x => x.offsetParent);
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); m.classList.add('closed'); opener.focus(); opener.setAttribute('aria-expanded', 'false'); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      e.preventDefault(); m.classList.remove('closed');
      const i = items.indexOf(document.activeElement);
      const n = e.key === 'ArrowDown' ? items[(i + 1) % items.length] : items[(i - 1 + items.length) % items.length];
      if (n) n.focus();
    }
  });
});

// ===================== 狭い画面：左の一覧を引き出しにする =====================
const narrow = () => matchMedia('(max-width:900px)').matches;
function openTools(on){ $('app').classList.toggle('tools-open', on); $('btnTools').setAttribute('aria-expanded', String(on)); }
$('btnTools').onclick = () => openTools(!$('app').classList.contains('tools-open'));
$('toolsBack').onclick = () => openTools(false);
// 上部のバーは、文字を大きくしても 1 行に保つ（共通仕様 2.1）。入りきらないときは、アプリ名 → 表示の名前 → タブの列の順に隠す
function fitBar(){
  const bar = $('topBar');
  bar.classList.remove('tight', 'tighter', 'tightest');
  for (const c of ['tight', 'tighter', 'tightest']){
    if (bar.scrollWidth <= bar.clientWidth + 1) return;
    bar.classList.add(c);
  }
}
let resizeTimer = 0;
function onResize(){
  fitBar();
  document.documentElement.style.setProperty('--top-h', $('topBar').getBoundingClientRect().height + 'px');
  if (!narrow()) openTools(false);
  clearTimeout(resizeTimer); resizeTimer = setTimeout(refit, 60);
}
addEventListener('resize', onResize);
new ResizeObserver(() => { if (zoom.fit && sheetSize.W){ const z = fitZoom(); if (Math.abs(z - zoom.z) > .005) renderSheet(); } else refit(); }).observe($('sheet'));

// ===================== キーボード =====================
let help = null;
const helpArea = () => $(doc.phase === 'setup' ? 'tools' : 'wrap').getBoundingClientRect();   // ①では表の場所がない
document.addEventListener('keydown', e => {
  if (help && help.root.contains(e.target)) return;
  const mod = isMac ? e.metaKey : e.ctrlKey;
  const k = e.key.toLowerCase();
  const inField = e.target.matches && e.target.matches('input, textarea, select');
  if (LOTTERY && mod && (k === 's' || k === 'o')){ e.preventDefault(); return; }
  if (mod && k === 's'){ e.preventDefault(); saveMain(); return; }
  if (mod && k === 'o'){ e.preventDefault(); openFile(); return; }
  if (e.isComposing || document.querySelector('dialog[open]')) return;
  if (mod && k === 'z' && !inField){ e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && k === 'y' && !inField && !isMac){ e.preventDefault(); redo(); return; }
  if (!inField && !mod && e.key === '?' && !LOTTERY){ e.preventDefault(); $('btnHelp').click(); return; }
  if (e.key === 'Escape' && drag){ endDrag(null, true); return; }
  if (e.key === 'Escape' && !$('matchPop').hidden){ e.preventDefault(); hideMatchPop(); return; }
  if (e.key === 'Escape' && !$('leafPop').hidden){ e.preventDefault(); hideLeafPop(); return; }
  if (e.key === 'Escape' && $('app').classList.contains('tools-open')) openTools(false);
});

// ===================== 起動 =====================
// アイコンだけのボタンに、読み上げ用の短い名前を付ける（title の先頭）
for (const b of document.querySelectorAll('button[title]')){
  if (b.getAttribute('aria-label') || b.textContent.trim()) continue;
  const t = b.getAttribute('title').split(/[（(：:]/)[0].trim(); if (t) b.setAttribute('aria-label', t);
}
if (hasUI) JohoUI.tooltip({keyboard: true, skip: n => n.closest('.tool-help') || n.closest('#sheet')});
try { $('favicon').href = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString($('appIcon'))); } catch {}
try {
  help = JohoToolHelp.create({
    root: $('operation-help'), opener: $('btnHelp'), title: 'トーナメント表エディタの使い方', storageKey: KEY.help,
    bounds: () => ({top: $('topBar').getBoundingClientRect().bottom + 8, bottom: helpArea().bottom - 8}),
    initialRight: () => helpArea().right - 12,
    returnToEditor: () => { const f = $('sheet').querySelector('.mhit, .leaf, [data-make]') || $('inTitle'); f.focus(); }
  });
} catch {   // ヘルプが読めなくても、表を作る・保存はできるようにする
  $('operation-help').hidden = true;
  $('btnHelp').onclick = () => toast('使い方を読み込めませんでした（../shared/help-panel.js が必要です）');
}
let view = null;
function syncSetMenu(v){
  document.querySelectorAll('#themeSeg [data-theme]').forEach(b => { b.classList.toggle('on', b.dataset.theme === v.theme); b.setAttribute('aria-pressed', String(b.dataset.theme === v.theme)); });
  document.querySelectorAll('#sizeSeg [data-size]').forEach(b => { b.classList.toggle('on', b.dataset.size === v.textSize); b.setAttribute('aria-pressed', String(b.dataset.size === v.textSize)); });
}
try {
  view = JohoUI.theme({storageKey: KEY.view, onChange: v => { syncSetMenu(v); onResize(); }});
  $('themeSeg').onclick = e => { const b = e.target.closest('[data-theme]'); if (b) view.set({theme: b.dataset.theme}); };
  $('sizeSeg').onclick = e => { const b = e.target.closest('[data-size]'); if (b) view.set({textSize: b.dataset.size}); };
} catch { document.querySelectorAll('#themeSeg, #sizeSeg').forEach(n => { n.previousElementSibling.hidden = true; n.hidden = true; }); }

// 直前に開いていたタブ（自動保存）をそのまま表示する（共通仕様 4.2・4.5）。はじめての人には、①の空の画面を出す
if (LOTTERY) $('app').dataset.show = 'lottery';
const savedTabs = lsGet(KEY.tabs);
if (savedTabs && Array.isArray(savedTabs.tabs)){
  for (const x of savedTabs.tabs.slice(0, 30)){
    let mark = x.mark;   // 前の版で保存した印も、いまの形にそろえて比べる（段階が増えただけで「変更あり」にしない）
    try { mark = contentJSON(T.sanitize(JSON.parse(mark))); } catch {}
    try { tabs.push(newTabObj(T.sanitize(x.doc), {mark, where: x.where, time: x.time})); } catch { toast('読めないタブがあったので、とばしました'); }
  }
}
if (!tabs.length) tabs.push(newTabObj(T.blankDoc()));
cur = savedTabs && isFinite(savedTabs.cur) && savedTabs.cur >= 0 && savedTabs.cur < tabs.length ? savedTabs.cur : 0;
try { const w = +localStorage.getItem(KEY.sideW); if (w) setSideW(w); } catch {}
let savedPane = ''; try { savedPane = localStorage.getItem(KEY.side) || ''; } catch {}
showTab();
if (['list', 'exp'].includes(savedPane) && !narrow() && !LOTTERY) openSide(savedPane);
onResize();
if (!hasUI) setTimeout(() => alert('共通部品（../shared/ui-kit.js）を読み込めませんでした。ページを再読み込みしてください。'), 200);

// 抽選会だけの表示を、外側のページから動かす入口。start：この表（抽選会の途中の文書）ではじめる、setup：シードの設定を開く
if (LOTTERY) window.TournamentLottery = {T, mode: MODE,
  start(d){ if ($('dlgLot').open) $('dlgLot').close(); tabs[cur] = newTabObj(T.sanitize(d)); showTab(); openTools(false); $('lotNo').value = ''; $('lotNo').focus(); },
  setup(){ stopSpin(); syncLot(); closePops(); openLot(); }};

// 検証用（最後まで読み込めたことの印にもする）
window.__tournament = {T, get doc(){ return doc; }, get st(){ return st; }, get tabs(){ return tabs; }, get cur(){ return cur; }, get zoom(){ return zoom; },
  edit, undo, redo, setPhase, setEntries, printLayout, swapSlots, openMatchPop, openLeafPop, buildSheet, exportSheet, addTab, switchTab, closeTab, sampleDoc};
})();
