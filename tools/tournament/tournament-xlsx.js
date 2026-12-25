// Excel ファイル（.xlsx・.xlsm）の、決まった列だけを読み書きする。画面（DOM）には触らない。Node でも試せる（dev/test-xlsx.cjs）。
// 変えるのは番号の列・その番号から計算される値・「開いたら計算し直す」の印だけ。罫線・書式・印刷の設定などは、もとのまま写す
(function (root){
'use strict';
const X = {};
const dec = new TextDecoder(), enc = new TextEncoder();
const bad = msg => Object.assign(new Error(msg), {forUser: true});   // forUser：そのまま画面に出してよい文

// ---------- ZIP（xlsx の入れもの） ----------
const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function readZip(buf){
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 8 && v.getUint32(0) === 0xD0CF11E0) throw bad('古い形式（.xls）か、パスワードの付いたファイルです。Excel で「Excel ブック（.xlsx）」として保存し直してから選んでください');
  let e = b.length - 22; while (e >= 0 && e > b.length - 66000 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw bad('Excel（.xlsx）のファイルではありません');
  const n = v.getUint16(e + 10, true), out = []; let p = v.getUint32(e + 16, true);
  for (let i = 0; i < n; i++){
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw bad('ファイルがこわれているようです');
    const g = o => v.getUint16(p + o, true), G = o => v.getUint32(p + o, true), nl = g(28), at = G(42);
    if (at === 0xFFFFFFFF || G(20) === 0xFFFFFFFF) throw bad('大きすぎるファイルです');
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    out.push({nameBytes: b.slice(p + 46, p + 46 + nl), name: dec.decode(b.subarray(p + 46, p + 46 + nl)), flag: g(8), method: g(10), time: g(12), date: g(14), crc: G(16), size: G(24), ext: G(38), data: b.subarray(from, from + G(20))});
    p += 46 + nl + g(30) + g(32);
  }
  return out;
}
const inflate = async f => f.method === 0 ? f.data : f.method === 8 ? pipe(f.data, new DecompressionStream('deflate-raw')) : Promise.reject(bad('読めない形式で圧縮されています'));
async function setFile(f, text){ const b = enc.encode(text); f.crc = crc32(b); f.size = b.length; f.method = 8; f.data = await pipe(b, new CompressionStream('deflate-raw')); }
function writeZip(files){
  const parts = [], dir = []; let at = 0, dirLen = 0;
  for (const f of files){
    const h = new Uint8Array(30), v = new DataView(h.buffer), c = new Uint8Array(46), w = new DataView(c.buffer), flag = f.flag & ~8;   // 大きさは見出しに書くので、後ろに付ける印（8）は外す
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true);
    for (const [d, o] of [[v, 6], [w, 8]]){
      d.setUint16(o, flag, true); d.setUint16(o + 2, f.method, true); d.setUint16(o + 4, f.time, true); d.setUint16(o + 6, f.date, true);
      d.setUint32(o + 8, f.crc, true); d.setUint32(o + 12, f.data.length, true); d.setUint32(o + 16, f.size, true); d.setUint16(o + 20, f.nameBytes.length, true);
    }
    w.setUint32(38, f.ext, true); w.setUint32(42, at, true);
    parts.push(h, f.nameBytes, f.data); dir.push(c, f.nameBytes);
    at += 30 + f.nameBytes.length + f.data.length; dirLen += 46 + f.nameBytes.length;
  }
  const e = new Uint8Array(22), v = new DataView(e.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, dirLen, true); v.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

// ---------- シートの中身 ----------
const unesc = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, (m, h, d, n) => n ? {lt: '<', gt: '>', amp: '&', quot: '"', apos: "'"}[n.toLowerCase()] : String.fromCodePoint(h ? parseInt(h, 16) : +d));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s, k) => { const m = new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(s); return m ? unesc(m[1]) : null; };
const texts = s => [...s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unesc(m[1])).join('');   // ふりがな（rPh）は読まない
const colNo = c => [...c].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0);
const colName = n => { let s = ''; while (n > 0){ s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
const CELL = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
// {参照: {v：値（文字・数・null）, f：式, si：共有の式の番号, col, row}}
function readCells(xml, strings){
  const cells = new Map(), shared = new Map();
  for (const m of xml.matchAll(CELL)){
    const ref = attr(m[1], 'r'), k = /^([A-Z]+)(\d+)$/.exec(ref || ''); if (!k) continue;
    const t = attr(m[1], 't'), body = m[2] || '', vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body), fm = /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(body);
    const raw = vm ? unesc(vm[1]) : null, c = {col: colNo(k[1]), row: +k[2], v: null};
    c.v = t === 's' ? strings[+raw] || '' : t === 'inlineStr' ? texts(body) : t === 'str' || t === 'e' ? raw || '' : raw === null || raw === '' ? null : +raw;
    if (fm){
      const si = attr(fm[1], 't') === 'shared' ? attr(fm[1], 'si') : null, text = unesc(fm[2] || '');
      if (attr(fm[1], 't') && si === null) c.f = {none: true};   // 配列数式などは計算しない
      else if (si !== null){ if (text) shared.set(si, {text, col: c.col, row: c.row}); c.f = {si}; }
      else c.f = {text, col: c.col, row: c.row};
    }
    cells.set(ref, c);
  }
  return {cells, shared};
}
X.open = async buf => {
  if (typeof DecompressionStream === 'undefined') throw bad('このブラウザでは Excel を読めません。新しい Chrome・Edge・Safari で開いてください');
  const files = readZip(buf), by = new Map(files.map(f => [f.name, f])), text = async n => by.has(n) ? dec.decode(await inflate(by.get(n))) : '';
  const wb = await text('xl/workbook.xml'), rels = await text('xl/_rels/workbook.xml.rels'); if (!wb) throw bad('Excel（.xlsx）のファイルではありません');
  const strings = [...(await text('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(m => texts(m[1] || ''));
  const to = new Map([...rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)].map(m => [attr(m[1], 'Id'), attr(m[1], 'Target')])), sheets = [];
  for (const m of wb.matchAll(/<sheet\b([^>]*?)\/?>/g)){
    const t = to.get(attr(m[1], 'r:id')); if (!t) continue;
    const path = t[0] === '/' ? t.slice(1) : 'xl/' + t, xml = await text(path);
    if (/<sheetData/.test(xml)) sheets.push(Object.assign({name: attr(m[1], 'name'), path, xml}, readCells(xml, strings)));
  }
  return {files, by, wb, sheets};
};

// ---------- 番号の列をさがす ----------
// cfg：見出しの言葉 {no, name, place}。同じ行に 3 つともある最初のシートを使う。
// rows：{row, tag（no の列が数でないときの区分。「1A」など）, name, place（入っている番号か null）}。3 つの列がどれも空の行で終わり
X.findList = (book, cfg) => {
  for (const s of book.sheets) for (const h of s.cells.values()){
    if (h.v === null || String(h.v).trim() !== cfg.place) continue;
    const col = {place: h.col};
    for (const k of ['no', 'name']) for (const c of s.cells.values()) if (c.row === h.row && typeof c.v === 'string' && c.v.trim() === cfg[k]) col[k] = c.col;
    if (!col.no || !col.name) continue;
    const at = (k, r) => { const c = s.cells.get(colName(col[k]) + r); return c && c.v !== null && c.v !== '' ? c.v : null; }, rows = [];
    for (let r = h.row + 1; ; r++){
      const no = at('no', r), name = at('name', r), place = at('place', r);
      if (no === null && name === null && place === null) break;
      rows.push({row: r, tag: typeof no === 'string' ? no.trim() : '', name: name === null ? '' : String(name).trim(), place: Number.isInteger(+place) && +place > 0 ? +place : null});
    }
    return {sheet: s, col, rows};
  }
  throw bad('「' + [cfg.no, cfg.name, cfg.place].join('」「') + '」の見出しがならんだシートが見つかりません');
};

// ---------- 式の計算（番号の列から表へ校名を送る式だけ） ----------
// 分かるのは、セルの参照・文字・数・「&」・「=」・IF だけ。ほかの式は計算せず、入っている値をそのまま使う
const NO = {};   // 計算できない印（throw する）
const asts = new Map();
function parse(text){
  if (asts.has(text)) return asts.get(text);
  let i = 0; const ws = () => { while (text[i] === ' ' || text[i] === '\n' || text[i] === '\r') i++; }, eat = c => { ws(); if (text[i] !== c) return false; i++; return true; }, need = c => { if (!eat(c)) throw NO; };
  const re = r => { ws(); r.lastIndex = i; const m = r.exec(text); if (m) i = r.lastIndex; return m; };
  const cmp = () => { const a = cat(); return eat('=') ? {k: '=', a, b: cat()} : a; };
  const cat = () => { const a = [prim()]; while (eat('&')) a.push(prim()); return a.length > 1 ? {k: '&', a} : a[0]; };
  const prim = () => {
    let m;
    if ((m = re(/"((?:[^"]|"")*)"/y))) return {k: 'v', v: m[1].replace(/""/g, '"')};
    if (re(/IF\(/iy)){ const c = cmp(); need(','); const a = cmp(); need(','); const b = cmp(); need(')'); return {k: 'if', c, a, b}; }
    if (eat('(')){ const a = cmp(); need(')'); return a; }
    if ((m = re(/(?:(?:'((?:[^']|'')+)'|([^\s'"!&=(),$+\-*\/:]+))!)?(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(:!])/y))) return {k: 'r', s: m[1] ? m[1].replace(/''/g, "'") : m[2] || '', ac: !!m[3], c: colNo(m[4]), ar: !!m[5], r: +m[6]};
    if ((m = re(/\d+(?:\.\d+)?/y))) return {k: 'v', v: +m[0]};
    throw NO;
  };
  let a = null; try { a = cmp(); ws(); if (i < text.length) a = null; } catch (e){ if (e !== NO) throw e; a = null; }
  asts.set(text, a); return a;
}
// すべての式を計算して、入っている値と変わったものを返す：[{sheet, ref, v}]
X.recalc = book => {
  const by = new Map(book.sheets.map(s => [s.name, s])), out = [], done = new Map();
  const value = (s, ref) => {
    const c = s.cells.get(ref); if (!c) return null; if (!c.f) return c.v;
    if (done.has(c)){ const v = done.get(c); return v === NO ? c.v : v; }   // 計算中にまた来た（循環）ときも、入っている値
    done.set(c, NO);
    const f = c.f.si !== undefined ? s.shared.get(c.f.si) : c.f, a = f && !f.none ? parse(f.text) : null; if (!a) return c.v;
    const dc = c.col - f.col, dr = c.row - f.row, str = v => v === null ? '' : String(v);
    const ev = n => {
      if (n.k === 'v') return n.v;
      if (n.k === '&') return n.a.map(x => str(ev(x))).join('');
      if (n.k === 'if') return ev(n.c) ? ev(n.a) : ev(n.b);
      if (n.k === '='){ let x = ev(n.a), y = ev(n.b); if (x === null) x = typeof y === 'string' ? '' : 0; if (y === null) y = typeof x === 'string' ? '' : 0; return typeof x === 'string' && typeof y === 'string' ? x.toLowerCase() === y.toLowerCase() : x === y; }
      const t = n.s ? by.get(n.s) : s; if (!t) throw NO;
      return value(t, colName(n.c + (n.ac ? 0 : dc)) + (n.r + (n.ar ? 0 : dr)));
    };
    let v; try { v = ev(a); } catch (e){ if (e !== NO) throw e; return c.v; }
    if (typeof v === 'boolean') return c.v;
    if (v === null) v = 0;   // 空のセルをそのまま出す式は、Excel でも 0 になる
    done.set(c, v); return v;
  };
  for (const s of book.sheets) for (const [ref, c] of s.cells) if (c.f){ const v = value(s, ref); if (v !== c.v && !(v === '' && c.v === null)) out.push({sheet: s, ref, v}); }
  return out;
};

// ほかのシート（表）が使っている番号を調べる。表の式を「作業場の列 → 見出しの行の番号」までたどる。
// sizes：シートごとの、1 から抜けなくならんでいる数（＝表の枠の数）、tags：Map(番号 → となりのセルの印)。印は tag（正規表現）に合うものだけ
X.slots = (book, list, tag) => {
  const S = list.sheet, by = new Map(book.sheets.map(s => [s.name, s])), sizes = [], tags = new Map(), head = list.rows.length ? list.rows[0].row - 1 : 0;
  const trace = (s, c, deep) => {
    if (!c || deep > 6) return 0;
    if (s === S && c.row < head && c.col > list.col.place){ const h = S.cells.get(colName(c.col) + head); return h && Number.isInteger(h.v) ? h.v : 0; }
    const f = c.f && (c.f.si !== undefined ? s.shared.get(c.f.si) : c.f), a = f && !f.none && parse(f.text); if (!a || a.k !== 'r') return 0;
    const t = a.s ? by.get(a.s) : s; return t ? trace(t, t.cells.get(colName(a.c + (a.ac ? 0 : c.col - f.col)) + (a.r + (a.ar ? 0 : c.row - f.row))), deep + 1) : 0;
  };
  for (const s of book.sheets) if (s !== S){ const nos = new Set(); for (const c of s.cells.values()){
    if (!c.f) continue;
    const no = trace(s, c, 0); if (!no) continue; nos.add(no);
    for (const d of [-1, 1]){ const x = c.col + d > 0 && s.cells.get(colName(c.col + d) + c.row), v = x && typeof x.v === 'string' ? x.v.normalize('NFKC').replace(/\s+/g, '') : ''; if (tag && v && tag.test(v)) tags.set(no, v); }
  }
  let size = 0; while (nos.has(size + 1)) size++; if (size > 1) sizes.push(size); }
  return {sizes: [...new Set(sizes)].sort((a, b) => a - b), tags: new Map([...tags].sort((a, b) => a[0] - b[0]))};
};

// ---------- 書きこむ ----------
function setCells(xml, change){   // change：Map(参照 → {v, keep：式を残すか})
  const left = new Map(change);
  xml = xml.replace(CELL, (all, at, body) => {
    const ref = attr(at, 'r'); if (!left.has(ref)) return all;
    const {v, keep} = left.get(ref); left.delete(ref);
    const f = keep ? (/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/.exec(body || '') || [''])[0] : '', a = at.replace(/\s+t="[^"]*"/, '').trimEnd();
    return v === null && !f ? '<c' + a + '/>' : '<c' + a + (typeof v === 'string' ? ' t="str"' : '') + '>' + f + (v === null ? '' : '<v>' + esc(v) + '</v>') + '</c>';
  });
  for (const [ref, {v}] of left){   // まだセルがない（書式もない）ところ
    if (v === null) continue;
    const [, c, r] = /^([A-Z]+)(\d+)$/.exec(ref); let ok = false;
    xml = xml.replace(new RegExp('<row\\b([^>]*\\sr="' + r + '"[^>]*?)(?:/>|>([\\s\\S]*?)</row>)'), (all, at, body = '') => {
      ok = true; let pos = body.length;
      for (const m of body.matchAll(CELL)) if (colNo(/^[A-Z]+/.exec(attr(m[1], 'r'))[0]) > colNo(c)){ pos = m.index; break; }
      return '<row' + at + '>' + body.slice(0, pos) + '<c r="' + ref + '"><v>' + esc(v) + '</v></c>' + body.slice(pos) + '</row>';
    });
    if (!ok) throw bad(ref + ' に書きこめませんでした');
  }
  return xml;
}
// nums：Map(行 → 番号か null（空にする）)。
// {blob：新しいファイル, unseen：番号を入れたのに、ほかのシート（表）に出てこない学校の行}。もとの book は使い捨て
X.fill = async (book, list, nums) => {
  const change = new Map(book.sheets.map(s => [s, new Map()])), c = colName(list.col.place), S = list.sheet;
  for (const [row, v] of nums){
    const ref = c + row, old = S.cells.get(ref); if (old && old.f) throw bad(ref + ' に式が入っているので、書きこめません');
    if ((old ? old.v : null) === v) continue;
    if (old) old.v = v; else S.cells.set(ref, {col: list.col.place, row, v});
    change.get(S).set(ref, {v});
  }
  for (const x of X.recalc(book)) change.get(x.sheet).set(x.ref, {v: x.v, keep: true});
  for (const [s, m] of change) if (m.size) await setFile(book.by.get(s.path), setCells(s.xml, m));
  // Excel で開いたときに、必ず計算し直す
  let wb = book.wb;
  if (/<calcPr\b/.test(wb)) wb = wb.replace(/<calcPr\b([^>]*?)(\/?)>/, (all, a, e) => '<calcPr' + a.replace(/\s+fullCalcOnLoad="[^"]*"/, '') + ' fullCalcOnLoad="1"' + e + '>');
  else wb = wb.replace(/<\/definedNames>|<\/sheets>(?![\s\S]*<\/definedNames>)/, t => t + '<calcPr fullCalcOnLoad="1"/>');
  await setFile(book.by.get('xl/workbook.xml'), wb);
  const shown = new Set();
  for (const s of book.sheets) for (const [ref, x] of s.cells) if (s !== S && x.f){ const t = change.get(s).get(ref); shown.add(String(t ? t.v : x.v)); }
  return {blob: writeZip(book.files), unseen: list.rows.filter(r => r.name && nums.get(r.row) && !shown.has(r.name))};
};

if (typeof module !== 'undefined' && module.exports) module.exports = X;
else root.TournamentXlsx = X;
})(this);
