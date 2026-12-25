// トーナメント表エディタの計算（組み合わせ・シード・勝ち上がり・結果の整理）。
// 画面（DOM）には触らない。Node でも読み込んで試せる（dev/test.cjs）。
// 開発資料：docs/DEVELOPMENT.md（決定事項）・docs/design.md（設計）
(function (root){
'use strict';
const T = {};
T.APP = 'joho-tournament';
T.VERSION = 1;
T.MAX = 256;   // 参加者の上限（枠 256・8 回戦まで）

// ---------- 枠の大きさとシードの位置 ----------
// 参加者 n 人が入る 2 のべき乗の枠（2 人未満でも 2）
T.pow2 = n => { let s = 2; while (s < n) s *= 2; return s; };
T.rounds = size => Math.round(Math.log2(size));
// 標準的なシードの並び（上から何番目の位置に第何シードが入るか）。8 なら [1,8,4,5,2,7,3,6]。
// 第 1・第 2 シードは決勝まで、第 1〜4 シードは準決勝まで当たらない。
T.seedOrder = size => {
  let a = [1];
  while (a.length < size){ const m = a.length * 2 + 1; a = a.flatMap(x => [x, m - x]); }
  return a;
};
// 回戦の名前：最後から 決勝・準決勝・準々決勝、それより前は「◯回戦」
T.roundName = (r, R) => r === R ? '決勝' : r === R - 1 ? '準決勝' : r === R - 2 ? '準々決勝' : r + '回戦';

// ---------- 組み合わせを作る ----------
function shuffle(a, rng){
  for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// 同じ所属どうしが早い回戦で当たるほど大きくなる数（抽選で「同じ所属を離す」ときに小さい方を選ぶ）
T.affilPenalty = (slots, entries) => {
  const af = new Map(entries.map(e => [e.id, (e.affil || '').trim()]));
  let pen = 0;
  for (const [size, w] of [[2, 9], [4, 3], [8, 1]]){
    for (let p = 0; p < slots.length; p += size){
      const cnt = new Map();
      for (let q = p; q < p + size && q < slots.length; q++){
        const a = slots[q] ? af.get(slots[q]) : '';
        if (a) cnt.set(a, (cnt.get(a) || 0) + 1);
      }
      for (const c of cnt.values()) pen += w * c * (c - 1) / 2;
    }
  }
  return pen;
};
// entries の並び（上から）と opts から、枠の位置ごとの参加者 ID（空き＝null）を返す
// opts.mode：'order'（入力順に上から）・'random'（抽選）
// opts.seeds：上から何人をシードにするか（シードは標準の位置に置き、空き（不戦勝）は上位のシードに回る）
// opts.avoid：抽選のとき、同じ所属どうしが早く当たらないようにする
T.place = (entries, opts = {}, rng = Math.random) => {
  const n = entries.length, S = T.pow2(n), order = T.seedOrder(S);
  const slots = new Array(S).fill(null);
  const k = Math.max(0, Math.min(n, Math.floor(+opts.seeds || 0)));
  for (let s = 1; s <= k; s++) slots[order.indexOf(s)] = entries[s - 1].id;
  // 空き（不戦勝）は、シードの番号が n より大きい位置。残りの位置に上から入れる
  const free = [];
  for (let p = 0; p < S; p++) if (order[p] <= n && slots[p] === null) free.push(p);
  const rest = entries.slice(k);
  if (opts.mode === 'random'){
    const tries = opts.avoid ? 400 : 1;
    let best = null, bestPen = Infinity;
    for (let t = 0; t < tries; t++){
      const cand = shuffle(rest.slice(), rng), trial = slots.slice();
      free.forEach((p, i) => { trial[p] = cand[i].id; });
      const pen = opts.avoid ? T.affilPenalty(trial, entries) : 0;
      if (pen < bestPen){ bestPen = pen; best = trial; if (!pen) break; }
    }
    return best;
  }
  free.forEach((p, i) => { slots[p] = rest[i].id; });
  return slots;
};
// 参加者を足し引きしたあと、いまの組み合わせをなるべく保つ。
// いない人の位置は空きにし、増えた人は空きの位置（シードの番号の小さい順）に入れる。空きが足りなければ null（作り直しが必要）
T.fitSlots = (slots, entries) => {
  const ids = new Set(entries.map(e => e.id)), used = new Set();
  const s = slots.map(x => { if (x && ids.has(x) && !used.has(x)){ used.add(x); return x; } return null; });
  const missing = entries.filter(e => !used.has(e.id));
  if (!missing.length) return s;
  const order = T.seedOrder(s.length);
  const free = [];
  s.forEach((x, p) => { if (x === null) free.push(p); });
  free.sort((a, b) => order[a] - order[b]);
  if (free.length < missing.length) return null;
  missing.forEach((e, i) => { s[free[i]] = e.id; });
  return s;
};

// ---------- 抽選会 ----------
// 番号は、表の上から数えた参加者の番号（1〜人数）。人数が 2 のべき乗に足りない分は、シードの枠を 1 回戦なしにする（空きは番号に数えない）。
// 途中の様子は doc.lot = {seeds：シードの人数（一覧の上から）, draw：シードどうしでもくじを引くか, sep：シードの枠の番号を別に付けるか,
//   spots：シードの枠（上から数えた番号。並びは S1・S2…の順）, drawn：{参加者 ID: 番号}, prev：抽選会の前の組み合わせ}。
// drawn と '#番号' は、いつも上から数えた番号。人に見せる番号（くじに書く番号）は T.lotLabel で直す。
// まだ引かれていない番号の枠には '#番号' を入れておく（参加者 ID には # を使えないので、まぎれない）
T.isLotSpot = id => typeof id === 'string' && id[0] === '#';
// 番号 → 枠の位置（[0] が 1 番）
// spots（シードの枠の番号）を渡すと、1 回戦のない枠をシードの枠に合わせる。渡さなければ標準の位置
T.lotPos = (n, spots) => {
  const std = []; T.seedOrder(T.pow2(n)).forEach((s, p) => { if (s <= n) std.push(p); });
  const S = T.pow2(n), b = S - n; if (!b || !spots || !spots.length) return std;
  // 1 回戦を上から「2 人の試合」か「1 人だけ（1 回戦なし）」に分ける。1 人だけがちょうど b 組になる分け方のうち、
  // シードがなるべく多く 1 人だけになり、残りはなるべく標準の位置に近いものを選ぶ（動的計画法）
  const seed = new Set(spots), stdBye = std.map((p, i) => std.includes(p ^ 1) ? 0 : i + 1).filter(Boolean);
  const far = no => Math.min(...stdBye.map(x => Math.abs(x - no))), BIG = 1e5, W = b + 1;
  const cost = new Array((n + 1) * W).fill(Infinity), from = new Array((n + 1) * W).fill(0); cost[0] = 0;
  for (let i = 0; i < n; i++) for (let s = 0; s <= b; s++){
    const c = cost[i * W + s]; if (c === Infinity) continue;
    if (s < b){ const c1 = c + far(i + 1), k = (i + 1) * W + s + 1; if (c1 < cost[k]){ cost[k] = c1; from[k] = 1; } }
    if (i + 2 <= n){ const m = (seed.has(i + 1) ? 1 : 0) + (seed.has(i + 2) ? 1 : 0), c2 = c + m * BIG, k = (i + 2) * W + s; if (c2 < cost[k]){ cost[k] = c2; from[k] = 2; } }
  }
  const sizes = []; for (let i = n, s = b; i > 0;){ const t = from[i * W + s]; sizes.push(t); i -= t; if (t === 1) s--; }
  const out = []; sizes.reverse().forEach((t, q) => { out.push(2 * q); if (t === 2) out.push(2 * q + 1); });
  return out;
};
// 1 回戦のない（2 回戦から出る）枠の番号
T.lotByes = (n, spots) => { const pos = T.lotPos(n, spots), on = new Set(pos); return pos.map((p, i) => on.has(p ^ 1) ? 0 : i + 1).filter(Boolean); };
T.lotSlots = (n, drawn, spots) => {
  const slots = new Array(T.pow2(n)).fill(null), pos = T.lotPos(n, spots);
  pos.forEach((p, i) => { slots[p] = '#' + (i + 1); });
  for (const id of Object.keys(drawn)) slots[pos[drawn[id] - 1]] = id;
  return slots;
};
// 標準のシードの枠（第 1 シードから順に、上から数えた番号）
T.seedSpots = (n, k) => {
  const pos = T.lotPos(n), order = T.seedOrder(T.pow2(n)), out = [];
  for (let j = 1; j <= Math.min(k, n); j++) out.push(pos.indexOf(order.indexOf(j)) + 1);
  return out;
};
const okSpots = (a, n, k) => Array.isArray(a) && a.length === k && new Set(a).size === k && a.every(x => Number.isInteger(x) && x >= 1 && x <= n);
// 抽選会の決め方をととのえる。o は人数だけでもよい（くじを引かずに標準の枠へ、通し番号）
T.lotRule = (n, o) => {
  if (!o || typeof o !== 'object') o = {seeds: o};
  const seeds = Math.max(0, Math.min(n - 1, Math.floor(+o.seeds) || 0));   // 少なくとも 1 人は、シードでない人にする
  const draw = seeds > 0 && o.draw === true, sep = seeds > 0 && o.sep === true, std = T.seedSpots(n, seeds);
  // シードどうしで引くときは、標準の枠を上から順に S1・S2… とする
  return {seeds, draw, sep, spots: okSpots(o.spots, n, seeds) ? o.spots.slice() : draw ? std.sort((a, b) => a - b) : std};
};
// 引かないシードの人は、はじめから番号が決まっている
const lotFixed = (entries, L) => { const d = {}; if (!L.draw) L.spots.forEach((no, i) => { d[entries[i].id] = no; }); return d; };
T.lotStart = (doc, o) => {
  const L = T.lotRule(doc.entries.length, o);
  doc.lot = {seeds: L.seeds, draw: L.draw, sep: L.sep, spots: L.spots, drawn: lotFixed(doc.entries, L), prev: doc.slots.slice()};
  doc.slots = T.lotSlots(doc.entries.length, doc.lot.drawn, L.spots);
  doc.results = {};
};
T.lotIsSeed = (doc, id) => { const i = doc.entries.findIndex(e => e.id === id); return i >= 0 && i < doc.lot.seeds; };
// 残っている番号。id を渡すと、その人が引ける番号だけ（シードの人はシードの枠、ほかの人はそれ以外）
T.lotRest = (doc, id) => {
  const a = doc.slots.filter(T.isLotSpot).map(x => +x.slice(1)).sort((x, y) => x - y);
  if (id === undefined) return a;
  const seed = T.lotIsSeed(doc, id); return a.filter(no => doc.lot.spots.includes(no) === seed);
};
T.lotWaiting = doc => doc.entries.filter(e => !(e.id in doc.lot.drawn));
// くじに書く番号。別に付けるときは、シードの枠が S1・S2…、ほかの枠が上から 1・2…（抜けなし）
T.lotLabel = (doc, no) => {
  const L = doc.lot; if (!L.sep) return String(no);
  const i = L.spots.indexOf(no); return i >= 0 ? 'S' + (i + 1) : String(no - L.spots.filter(x => x < no).length);
};
// 打ちこまれた番号を、上から数えた番号に直す（id：引いた人）。番号として読めない・範囲にないときは 0。
// 別に付けているとき、シードの人は 3 でも S3 でもよい
T.lotFind = (doc, text, id) => {
  const L = doc.lot, m = /^(s?)0*(\d{1,3})$/i.exec(String(text).normalize('NFKC').trim()); if (!m) return 0;
  const n = doc.entries.length, seed = T.lotIsSeed(doc, id);
  if (m[1] && !(L.sep && seed)) return 0;
  const want = (L.sep && seed ? 'S' : '') + m[2];
  for (let no = 1; no <= n; no++) if (T.lotLabel(doc, no) === want) return no;
  return 0;
};
// id の人が no 番（上から数えた番号）を引いた。全員が引き終わったら抽選会を終える。引けない番号なら何もせず false
T.lotPut = (doc, id, no) => {
  if (!doc.lot || id in doc.lot.drawn || !doc.entries.some(e => e.id === id) || !T.lotRest(doc, id).includes(no)) return false;
  doc.slots[doc.slots.indexOf('#' + no)] = id; doc.lot.drawn[id] = no;
  if (!T.lotRest(doc).length){
    doc.draw = {mode: 'lot', seeds: doc.lot.seeds, avoid: doc.draw.avoid};
    // 別に付けた番号は、終わったあとも表に残す（配ったくじの番号と表の番号をそろえるため）
    if (doc.lot.sep){ const pos = T.lotPos(doc.entries.length, doc.lot.spots); doc.draw.spots = doc.lot.spots.map(x => pos[x - 1]); doc.draw.size = doc.slots.length; }
    doc.lot = null;
  }
  return true;
};
// 引いたくじを取り消して、番号を戻す（くじを引かないシードの人は戻せない）
T.lotBack = (doc, id) => {
  if (!doc.lot || !(id in doc.lot.drawn) || (!doc.lot.draw && T.lotIsSeed(doc, id))) return false;
  delete doc.lot.drawn[id];
  doc.slots = T.lotSlots(doc.entries.length, doc.lot.drawn, doc.lot.spots);
  return true;
};
// 表に出す番号（枠ごと。だれも来ない枠は ''）
T.slotNos = doc => {
  const d = doc.draw, sp = !doc.lot && d.mode === 'lot' && Array.isArray(d.spots) && d.size === doc.slots.length ? d.spots : [];
  let k = 0, no = 0;
  return doc.slots.map((id, p) => { if (!id) return ''; no++; if (doc.lot) return T.lotLabel(doc, no); const i = sp.indexOf(p); return i >= 0 ? 'S' + (i + 1) : String(++k); });
};
T.lotQuit = doc => { doc.slots = T.fitSlots(doc.lot.prev, doc.entries) || T.place(doc.entries, {mode: 'order'}); doc.lot = null; };

// ---------- 勝ち上がりを計算する ----------
// 対戦の両側の値：参加者 ID（文字）・null（だれも来ない＝空き）・undefined（まだ決まっていない）
// kind：'match'（試合をする）・'pass'（片方が空きで、もう片方がそのまま勝ち上がる）・'empty'（両方とも空き）
function makeMatch(id, r, i, a, b, res){
  const m = {id, r, i, a, b, w: undefined, l: undefined, res: res || null, no: 0,
    kind: a === null && b === null ? 'empty' : (a === null || b === null) ? 'pass' : 'match'};
  if (m.kind === 'empty'){ m.w = null; m.l = null; }
  else if (m.kind === 'pass'){ m.w = a === null ? b : a; m.l = null; }
  else if (a !== undefined && b !== undefined && m.res && m.res.w && (m.res.w === a || m.res.w === b)){
    m.w = m.res.w; m.l = m.w === a ? b : a;
  }
  return m;
}
T.compute = doc => {
  const slots = doc.slots, S = slots.length, R = T.rounds(S), res = doc.results || {};
  const rounds = [];
  let prev = slots.slice();
  for (let r = 1; r <= R; r++){
    const cur = [];
    for (let i = 0; i < prev.length / 2; i++) cur.push(makeMatch(r + '-' + i, r, i, prev[2 * i], prev[2 * i + 1], res[r + '-' + i]));
    rounds.push(cur);
    prev = cur.map(m => m.w);
  }
  const final = rounds[R - 1][0];
  let third = null;
  if (doc.third && R >= 2){
    const semis = rounds[R - 2];
    third = makeMatch('3rd', R, -1, semis[0].l, semis[1].l, res['3rd']);
  }
  // 試合番号：1 回戦から順に。3 位決定戦は決勝の前
  const all = [];
  for (let r = 0; r < R - 1; r++) for (const m of rounds[r]) if (m.kind === 'match') all.push(m);
  if (third && third.kind === 'match') all.push(third);
  if (final.kind === 'match') all.push(final);
  all.forEach((m, i) => { m.no = i + 1; });
  const byId = new Map();
  for (const rr of rounds) for (const m of rr) byId.set(m.id, m);
  if (third) byId.set(third.id, third);
  const n = doc.entries.length;
  return {S, R, n, rounds, final, third, all, byId,
    done: all.filter(m => m.w).length,
    champion: final.w || null,
    runnerUp: final.kind === 'match' && final.w ? final.l : null,
    thirdPlace: third ? (third.w || null) : null,
    oversize: S > 2 && n <= S / 2};   // 枠が大きすぎる（参加者が減った）
};
// 勝ち上がりが変わって合わなくなった結果を消す。消した試合の数を返す
T.prune = doc => {
  const st = T.compute(doc), res = doc.results;
  let n = 0;
  for (const id of Object.keys(res)){
    const m = st.byId.get(id), r = res[id];
    const ok = m && m.kind === 'match' && m.a !== undefined && m.b !== undefined;
    // p：結果を入れたときの対戦の 2 人。相手が変わったら、勝った人が同じでもその結果は使わない
    const same = !Array.isArray(r.p) || (r.p.includes(m.a) && r.p.includes(m.b));
    if (!ok || !same || (r.w && r.w !== m.a && r.w !== m.b)){ delete res[id]; n++; continue; }
    // 得点は参加者 ID ごとに持つ。いまの両者でない人の得点は捨てる
    if (r.sc) for (const k of Object.keys(r.sc)) if (k !== m.a && k !== m.b) delete r.sc[k];
    if (!r.w && !(r.sc && Object.keys(r.sc).length) && !r.note) delete res[id];
  }
  // 1 つ消すと、その先の試合の両者が変わることがある。変わらなくなるまで繰り返す
  return n ? n + T.prune(doc) : 0;
};
// 組み合わせの変更 fn(文書) をすると消える結果の試合 ID（番号の順）。文書そのものは変えない
T.wouldLose = (doc, fn) => {
  const had = T.compute(doc).all.filter(m => doc.results[m.id]).map(m => m.id);
  const d = JSON.parse(JSON.stringify(doc));
  fn(d); T.prune(d);
  return had.filter(id => !d.results[id]);
};

// ---------- 文書 ----------
T.blankDoc = () => ({app: T.APP, version: T.VERSION, name: '無題', title: '', sub: '', entries: [], slots: [null, null], results: {}, third: false,
  lot: null,   // 抽選会の途中の様子（していなければ null）
  phase: 'draw',   // 段階：'draw' ① 組み合わせを決める・'result' ② 結果を入れる（組み合わせは動かせない）
  draw: {mode: 'order', seeds: 0, avoid: true},
  view: {layout: 'h', nums: true, affil: true, red: true}});
// 組み合わせの作り方：入力順・ランダム・直接編集・CSV・抽選会（表示のためだけ。並べ方は T.place が order と random を使い分ける）
T.DRAW_MODES = ['order', 'random', 'direct', 'csv', 'lot'];
T.newId = used => { let i = used.size + 1; while (used.has('e' + i)) i++; used.add('e' + i); return 'e' + i; };
const str = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, max) : '';
T.LIMIT = {name: 40, affil: 30, title: 80, sub: 120, score: 12, note: 40, docName: 60};
const okPrev = (s, n) => s.length >= 2 && s.length <= T.MAX && (s.length & (s.length - 1)) === 0 && s.length >= n;
// 読み込んだ内容を確かめて、足りないところを補う（ファイル・ブラウザの保存・元に戻すから読むとき）
T.sanitize = o => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('トーナメント表のデータではありません');
  if (o.app !== undefined && o.app !== T.APP) throw new Error('別のアプリのファイルです');
  if (typeof o.version === 'number' && o.version > T.VERSION) throw new Error('新しい版のアプリで作ったファイルです。アプリを再読み込みしてください');
  const L = T.LIMIT, d = T.blankDoc();
  d.name = str(o.name, L.docName).trim() || '無題';
  d.title = str(o.title, L.title); d.sub = str(o.sub, L.sub);
  const used = new Set();
  for (const e of Array.isArray(o.entries) ? o.entries.slice(0, T.MAX) : []){
    if (!e || typeof e !== 'object') continue;
    let id = str(e.id, 24);
    if (!/^[A-Za-z0-9_-]+$/.test(id) || used.has(id)) id = T.newId(used); else used.add(id);
    d.entries.push({id, name: str(e.name, L.name), affil: str(e.affil, L.affil)});
  }
  const dr = o.draw && typeof o.draw === 'object' ? o.draw : {};
  d.draw = {mode: T.DRAW_MODES.includes(dr.mode) ? dr.mode : 'order', seeds: Math.max(0, Math.min(T.MAX, Math.floor(+dr.seeds) || 0)), avoid: dr.avoid !== false};
  const sp = Array.isArray(dr.spots) && d.draw.mode === 'lot' ? dr.spots : [];
  if (sp.length && sp.length <= T.MAX && new Set(sp).size === sp.length && Number.isInteger(dr.size) && dr.size <= T.MAX && sp.every(x => Number.isInteger(x) && x >= 0 && x < dr.size)){ d.draw.spots = sp.slice(); d.draw.size = dr.size; }
  const v = o.view && typeof o.view === 'object' ? o.view : {};
  d.view = {layout: ['h', 'both', 'v'].includes(v.layout) ? v.layout : 'h', nums: v.nums !== false, affil: v.affil !== false, red: v.red !== false};
  d.third = o.third === true;
  // 組み合わせ：大きさが 2 のべき乗で、参加者がちょうど 1 回ずつ入っていればそのまま使う
  const sl = Array.isArray(o.slots) ? o.slots : null;
  const okSize = sl && sl.length >= 2 && sl.length <= T.MAX && (sl.length & (sl.length - 1)) === 0 && sl.length >= d.entries.length;
  d.slots = (okSize && T.fitSlots(sl.map(x => typeof x === 'string' ? x : null), d.entries)) || T.place(d.entries, {mode: 'order'});
  const res = o.results && typeof o.results === 'object' ? o.results : {};
  for (const id of Object.keys(res)){
    if (!/^(\d{1,2}-\d{1,3}|3rd)$/.test(id)) continue;
    const r = res[id]; if (!r || typeof r !== 'object') continue;
    const x = {w: str(r.w, 24), sc: {}, note: str(r.note, L.note)};
    if (Array.isArray(r.p) && r.p.length === 2) x.p = r.p.map(v => str(v, 24));
    if (r.sc && typeof r.sc === 'object') for (const k of Object.keys(r.sc).slice(0, 4)) { const s = str(r.sc[k], L.score); if (s) x.sc[k] = s; }
    d.results[id] = x;
  }
  T.prune(d);
  // 抽選会の途中：引いた番号から枠を作り直す。重なった番号・いない人・範囲外は捨てる
  if (o.lot && typeof o.lot === 'object' && d.entries.length >= 2){
    const n = d.entries.length, L = T.lotRule(n, o.lot);
    const drawn = lotFixed(d.entries, L), taken = new Set(Object.values(drawn));
    const src = o.lot.drawn && typeof o.lot.drawn === 'object' ? o.lot.drawn : {};
    for (const id of Object.keys(src)){
      const no = src[id];
      if (id in drawn || !d.entries.some(e => e.id === id) || !Number.isInteger(no) || no < 1 || no > n || taken.has(no) || L.spots.includes(no) !== (d.entries.findIndex(e => e.id === id) < L.seeds)) continue;
      drawn[id] = no; taken.add(no);
    }
    const prev = Array.isArray(o.lot.prev) && okPrev(o.lot.prev, n) ? o.lot.prev.map(x => typeof x === 'string' ? x : null) : T.place(d.entries, {mode: 'order'});
    d.slots = T.lotSlots(n, drawn, L.spots); d.results = {};
    d.lot = {seeds: L.seeds, draw: L.draw, sep: L.sep, spots: L.spots, drawn, prev: T.fitSlots(prev, d.entries) || T.place(d.entries, {mode: 'order'})};
    if (taken.size === n) d.lot = null;
    d.phase = 'draw';
    if (d.lot) return d;
  }
  // 段階。書いていない前の版（0.2 まで）のファイルは、結果が入っていれば ②
  d.phase = o.phase === 'draw' || o.phase === 'result' ? o.phase : Object.keys(d.results).length ? 'result' : 'draw';
  if (d.entries.length < 2) d.phase = 'draw';
  return d;
};

// ---------- まとめて入力 ----------
// 1 行に 1 人。「名前,所属」「名前<タブ>所属」「名前（所属）」のどれでも読む。空の行はとばす
T.parseBulk = text => {
  const out = [];
  for (let line of String(text).split(/\r?\n/)){
    line = line.trim(); if (!line) continue;
    let name = line, affil = '';
    const cut = line.match(/^(.*?)\s*[\t,，]\s*(.*)$/);
    const par = line.match(/^(.+?)\s*[（(]([^（()）]*)[）)]$/);
    if (cut){ name = cut[1]; affil = cut[2]; }
    else if (par){ name = par[1]; affil = par[2]; }
    out.push({name: name.trim().slice(0, T.LIMIT.name), affil: affil.trim().slice(0, T.LIMIT.affil)});
    if (out.length >= T.MAX) break;
  }
  return out;
};
T.bulkText = entries => entries.map(e => e.affil ? e.name + ',' + e.affil : e.name).join('\n');
// まとめて入力した行を、いまの参加者と結び付ける（同じ名前 → 同じ人。残りは上から順に名前を直したものとみなす）
T.matchEntries = (old, lines) => {
  const pool = old.slice(), used = new Set();
  const out = lines.map(l => {
    const k = pool.findIndex(e => e.name === l.name);
    if (k < 0) return Object.assign({id: null}, l);
    const e = pool.splice(k, 1)[0]; used.add(e.id);
    return {id: e.id, name: l.name, affil: l.affil};
  });
  for (const x of out) if (!x.id && pool.length){ const e = pool.shift(); x.id = e.id; used.add(e.id); }
  const all = new Set(old.map(e => e.id));
  for (const x of out) if (!x.id) x.id = T.newId(all);
  return out;
};

// ---------- 組み合わせの CSV ----------
// CSV・タブ区切りを行と列に分ける（"…" の中のカンマ・改行・"" も読む）。区切りは 1 行目で見分ける
T.parseCSV = text => {
  const s = String(text).replace(/^﻿/, ''), first = s.split(/\r?\n/).find(l => l.trim()) || '';
  const sep = first.includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false, line = 1, start = 1;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); if (row.some(c => c)) rows.push({line: start, cells: row}); row = []; };
  for (let i = 0; i < s.length; i++){
    const c = s[i];
    if (c === '\n') line++;
    if (q){ if (c === '"'){ if (s[i + 1] === '"'){ cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()){ q = true; cell = ''; }
    else if (c === sep) endCell();
    else if (c === '\n'){ endRow(); start = line; }
    else if (c !== '\r') cell += c;
  }
  endRow();
  return rows;
};
const HEAD = {no: /^(番号|no\.?|№|#|くじ|くじ番号|位置|枠)$/i, name: /名前|氏名|選手|チーム|団体|参加者|出場者|^name$/i, affil: /所属|学校|クラス|学年|^組$|^affiliation$/i};
const BYE = /^[（(]?(不戦勝?|bye|空き)[）)]?$/i;
const half = s => s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
// CSV を、表の上からの並びとして読む。list：上からの {name, affil}（null＝不戦勝の枠）、full：不戦勝の行も書いてあり、行がそのまま枠になる
// 列は「番号・名前・所属」。見出しの行があれば見出しで、なければ「1 列目がぜんぶ数字か」で見分ける。番号がなければ行の順
T.readBracketCSV = text => {
  const errors = [], warns = [];
  let rows = T.parseCSV(text);
  if (!rows.length) return {list: [], full: false, errors, warns};
  const h = rows[0].cells;
  let col = {no: h.findIndex(c => HEAD.no.test(c)), name: -1, affil: -1};
  h.forEach((c, i) => { if (i === col.no) return; if (col.affil < 0 && HEAD.affil.test(c)) col.affil = i; else if (col.name < 0 && HEAD.name.test(c)) col.name = i; });
  // 見出しとみなすのは、番号か 2 つ以上の列が見出しの言葉のとき、または 1 列だけでちょうど見出しの言葉のとき（「チームA」という名前の行と間違えない）
  const hits = [col.no, col.name, col.affil].filter(i => i >= 0).length;
  const exact = h.some(c => /^(名前|氏名|チーム名?|団体名?|参加者名?|出場者名?|出場団体|学校名?|所属)$/.test(c));
  if ((col.no >= 0 && hits >= 2) || exact){
    if (col.name < 0){ col.name = col.affil >= 0 ? col.affil : h.findIndex((c, i) => i !== col.no); col.affil = -1; }
    rows = rows.slice(1);
  } else {
    const num = rows.every(r => r.cells.length > 1 && /^\d+$/.test(half(r.cells[0])));
    col = num ? {no: 0, name: 1, affil: 2} : {no: -1, name: 0, affil: 1};
  }
  const at = (r, i) => i >= 0 ? r.cells[i] || '' : '';
  const items = rows.map(r => {
    const name = at(r, col.name), bye = BYE.test(name);
    return {line: r.line, no: half(at(r, col.no)), bye, name: name.slice(0, T.LIMIT.name), affil: at(r, col.affil).slice(0, T.LIMIT.affil)};
  });
  if (col.no >= 0){
    const seen = new Map();
    for (const x of items){
      if (!/^\d{1,4}$/.test(x.no) || +x.no < 1){ errors.push(x.line + ' 行目：番号「' + x.no + '」が正しくありません'); continue; }
      x.k = +x.no;
      if (seen.has(x.k)) errors.push(x.line + ' 行目：番号 ' + x.k + ' が ' + seen.get(x.k) + ' 行目と重なっています'); else seen.set(x.k, x.line);
    }
    const miss = []; for (let k = 1; k <= items.length; k++) if (!seen.has(k)) miss.push(k);
    if (!errors.length && miss.length) errors.push('番号 ' + miss.slice(0, 5).join('・') + (miss.length > 5 ? ' など' : '') + ' がありません（1 から順に、抜けなく付けます）');
    if (!errors.length) items.sort((a, b) => a.k - b.k);
  }
  const people = items.filter(x => !x.bye), full = people.length < items.length;
  const blank = people.filter(x => !x.name).length;
  if (blank) warns.push('名前のない行が ' + blank + ' 行あります（「名前なし」で入れます）');
  if (people.length < 2) errors.push('参加者が 2 人以上必要です');
  if (items.length > T.MAX) errors.push(T.MAX + ' 行までです（いま ' + items.length + ' 行）');
  else if (full && T.pow2(items.length) !== items.length) errors.push('「空き」の行を書くときは、全部で 2・4・8・16… 行にします（いま ' + items.length + ' 行）');
  return {list: items.map(x => x.bye ? null : {name: x.name, affil: x.affil}), full, errors, warns, hasNo: col.no >= 0};
};
// 読んだ並びを文書に入れる（参加者と結果はすべて入れ替わる）
T.applyBracket = (doc, list, full) => {
  const used = new Set(), slots = list.map(x => x ? T.newId(used) : null);
  doc.entries = []; list.forEach((x, i) => { if (x) doc.entries.push({id: slots[i], name: x.name, affil: x.affil}); });
  if (full) doc.slots = slots;
  else { doc.slots = new Array(T.pow2(list.length)).fill(null); T.lotPos(list.length).forEach((p, i) => { doc.slots[p] = slots[i]; }); }
  doc.results = {}; doc.lot = null;
  doc.draw = {mode: 'csv', seeds: 0, avoid: doc.draw.avoid};
};
// いまの組み合わせを、同じ形の表にする（そのまま流し込める）。不戦勝が標準の位置なら書かない
T.bracketRows = doc => {
  const by = new Map(doc.entries.map(e => [e.id, e])), n = doc.entries.length;
  const std = doc.slots.length === T.pow2(n) && T.lotPos(n).every(p => doc.slots[p]);
  const ids = std ? doc.slots.filter(Boolean) : doc.slots;
  return [['番号', '名前', '所属']].concat(ids.map((id, i) => { const e = by.get(id); return [String(i + 1), e ? e.name : id ? '' : '空き', e ? e.affil : '']; }));
};

// ---------- 結果の表（コピー・CSV） ----------
T.resultRows = (doc, st) => {
  st = st || T.compute(doc);
  const nm = new Map(doc.entries.map(e => [e.id, e.name || '（名前なし）']));
  const who = x => x ? nm.get(x) || '' : '';
  const rows = [['試合番号', '回戦', '参加者1', '得点1', '得点2', '参加者2', '勝ち', 'メモ']];
  for (const m of st.all){
    const sc = (m.res && m.res.sc) || {};
    rows.push([String(m.no), m.id === '3rd' ? '3位決定戦' : T.roundName(m.r, st.R), who(m.a), m.a ? sc[m.a] || '' : '', m.b ? sc[m.b] || '' : '', who(m.b), who(m.w), (m.res && m.res.note) || '']);
  }
  return rows;
};
T.toTSV = rows => rows.map(r => r.map(c => String(c).replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
T.toCSV = rows => rows.map(r => r.map(c => /[",\n]/.test(c) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\r\n');

if (typeof module !== 'undefined' && module.exports) module.exports = T;
else root.Tournament = T;
})(this);
