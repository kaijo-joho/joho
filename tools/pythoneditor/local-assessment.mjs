// ブラウザの取組評価。署名済み受付は実行・正答の真正性を証明しない。
import { legacyAssessmentHelpers as H } from './local-assessment-helpers.mjs?v=20261017-local-assessment1';
export const LOCAL_ASSESSMENT_ENGINE = 'python-local-rules-hash-20261017-v1';
const HASH = /^[a-f0-9]{64}$/, ID = /^[A-Za-z][A-Za-z0-9_.-]{0,119}$/;
const SUBSTRINGS = ['text', 'compact', 'quoted'];
const FEATURES = [...SUBSTRINGS, 'assignmentExact', 'assignmentCommutative', 'assignmentExpanded', 'comparison', 'excludedComparison', 'boolean', 'printAny', 'printEnd', 'function', 'numericOutput', 'forRange', 'swap', 'outputTokens', 'outputShape', 'printEndSpace', 'fibonacciUpdate', 'numpyGrid', 'printIndex', 'nonnegativeTest', 'integerTest', 'statement'];
const OUTPUT_SHAPES = {
  'output-rows': 'rows', 'output-list-rows': 'list-rows', 'output-tabs': 'tabs', 'output-coordinates': 'coordinates',
  'output-after-input': 'after-input'
};
const plain = x => x && Object.prototype.toString.call(x) === '[object Object]';
function need(test, message) { if (!test) throw new Error('ローカル評価: ' + message); }
function only(value, fields) { need(plain(value) && Object.keys(value).every(key => fields.includes(key)), '形式を確認してください。'); }
function boundedText(value, limit = 200000) { need(typeof value === 'string' && value.length <= limit, '本文の長さを確認してください。'); return value; }
function safeId(value) { need(typeof value === 'string' && ID.test(value), '問題・版のIDを確認してください。'); return value; }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
export function assessmentCanonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(assessmentCanonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + assessmentCanonical(value[key])).join(',') + '}';
}
function utf8(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    let cp = text.codePointAt(i); if (cp > 0xffff) i++; else if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | cp >>> 6, 0x80 | cp & 63);
    else if (cp < 0x10000) bytes.push(0xe0 | cp >>> 12, 0x80 | cp >>> 6 & 63, 0x80 | cp & 63);
    else bytes.push(0xf0 | cp >>> 18, 0x80 | cp >>> 12 & 63, 0x80 | cp >>> 6 & 63, 0x80 | cp & 63);
  }
  return bytes;
}
// 同じ実装をGASにも生成する。substringの候補だけをSHA-256で照合し、秘密鍵は使わない。
export function assessmentCodeHash(text) {
  boundedText(text, 4000000);
  const bytes = utf8(text), bitLength = bytes.length * 8, K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const state = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  bytes.push(128); while (bytes.length % 64 !== 56) bytes.push(0);
  const high = Math.floor(bitLength / 4294967296), low = bitLength >>> 0;
  for (let i = 3; i >= 0; i--) bytes.push(high >>> (i * 8) & 255);
  for (let i = 3; i >= 0; i--) bytes.push(low >>> (i * 8) & 255);
  const rotate = (x, n) => x >>> n | x << (32 - n), w = Array(64);
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[offset+i*4] << 24 | bytes[offset+i*4+1] << 16 | bytes[offset+i*4+2] << 8 | bytes[offset+i*4+3]) >>> 0;
    for (let i = 16; i < 64; i++) {
      const a = w[i-15], b = w[i-2], s0 = rotate(a,7) ^ rotate(a,18) ^ a >>> 3, s1 = rotate(b,17) ^ rotate(b,19) ^ b >>> 10;
      w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
    }
    let [a,b,c,d,e,f,g,h] = state;
    for (let i = 0; i < 64; i++) {
      const s1 = rotate(e,6) ^ rotate(e,11) ^ rotate(e,25), ch = e & f ^ ~e & g;
      const t1 = (h + s1 + ch + K[i] + w[i]) >>> 0, s0 = rotate(a,2) ^ rotate(a,13) ^ rotate(a,22), maj = a & b ^ a & c ^ b & c, t2 = (s0 + maj) >>> 0;
      h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
    }
    for (const [i,value] of [a,b,c,d,e,f,g,h].entries()) state[i]=(state[i]+value)>>>0;
  }
  return state.map(value => value.toString(16).padStart(8,'0')).join('');
}
export function assessmentEvidenceHash(input) {
  need(plain(input) && plain(input.run), '実行記録を確認してください。');
  const value = { code: boundedText(input.code), stdin: boundedText(input.stdin ?? ''), run: clone(input.run), evidence: clone(input.evidence ?? null) };
  const text = assessmentCanonical(value); boundedText(text, 3000000); return assessmentCodeHash(text);
}
function filterHash(value) { let hash = 0; for (let i=0;i<value.length;i++) hash = (Math.imul(hash,257)+value.charCodeAt(i))>>>0; return hash; }
function fingerprint(kind, value) {
  const text = typeof value === 'string' ? value : assessmentCanonical(value);
  return { kind, digest: assessmentCodeHash(kind+'\0'+text), ...(SUBSTRINGS.includes(kind) ? { length: text.length, filter: filterHash(text) } : {}) };
}
function expressionForms(value) {
  const raw = H.normalizePowerNotation_(H.stripOuterParens_(value)), out = [['raw',raw],['quote',H.normalizeSimpleStringLiterals_(raw)]];
  if (!H.hasSimpleStringLiteral_(raw)) {
    const terms = H.splitTopLevel_(raw,'+');
    if (!H.hasTopLevelOperator_(raw,'-') && terms.length>1) out.push(['sum',terms.map(H.canonicalExpressionTerm_).sort()]);
    const factors = H.multiplicationFactorTerms_(raw); if (factors.length>1) out.push(['mul',factors]);
  }
  return out;
}
function expandedForms(value) {
  const out = expressionForms(value), terms = H.splitTopLevelAddSub_(value);
  if (terms.length>=2) out.push(['signed',terms.map(term=>term.sign+':'+H.canonicalProductTerm_(term.expr)).sort()]);
  return out;
}
function printForms(call) {
  if (!call.firstArg) return [];
  const raw = H.compactCodeOutsideStringLiterals_(call.firstArg), out = [['raw',H.normalizeSimpleStringLiterals_(raw)]];
  if (!H.hasSimpleStringLiteral_(raw)) out.push(['mul',H.multiplicationFactorTerms_(H.normalizePowerNotation_(H.stripOuterParens_(raw)))]);
  return out;
}
function endValue(call) { return call.endValue !== null ? ['value',call.endValue] : ['raw',H.normalizeSimpleStringLiterals_(call.endRaw)]; }
function functionForms(call) {
  const raw = H.compactCodeOutsideStringLiterals_(call.args[0]);
  const forms = [['quote',H.normalizeSimpleStringLiterals_(raw)], ...(H.isSimpleCommutativeFunctionArgument_(raw) ? expressionForms(raw).map(form=>['equivalent',form]) : [])];
  return forms.map(form=>[call.kind,call.name,call.receiver,call.args.length,form,call.args.slice(1).map(arg=>H.normalizeSimpleStringLiterals_(H.compactCodeOutsideStringLiterals_(arg)))]);
}
function comparisonForms(comparison) {
  const out=[];
  for(const left of expressionForms(comparison.left)) for(const right of expressionForms(comparison.right)) {
    const a=assessmentCanonical([left,comparison.op,right]), b=assessmentCanonical([right,H.reverseComparisonOp_(comparison.op),left]);out.push(a<b?a:b);
  }
  return out;
}
// Only the indicated for-range calls are inspected. No student expression is executed.
function rangeInteger(argument, bindings, depth = 0) {
  if (depth > 8 || argument.length > 512) return undefined;
  const expression = H.stripOuterParens_(argument.trim());
  if (/^[+-]?\d(?:_?\d)*$/.test(expression)) {
    const value = Number(expression.replaceAll('_', ''));
    return Number.isSafeInteger(value) ? value : undefined;
  }
  if (bindings.has(expression)) return bindings.get(expression);
  const terms = H.splitTopLevelAddSub_(expression);
  if (terms.length < 2) return undefined;
  let value = 0;
  for (const term of terms) {
    const part = rangeInteger(term.expr, bindings, depth + 1);
    if (part === undefined) return undefined;
    value += term.sign * part;
    if (!Number.isSafeInteger(value)) return undefined;
  }
  return value;
}

// NumPy配列の範囲は、採点区間内の定数と呼び出しの引数から照合する。
function gridNumber(argument, bindings = new Map()) {
  if (typeof argument !== 'string') return undefined;
  const value = H.stripOuterParens_(argument.trim()).replace(/\s/g, '');
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return Number(value);
  if (/^[+-]?np\.pi$/.test(value)) return value.startsWith('-') ? -Math.PI : Math.PI;
  return rangeInteger(value, bindings);
}

function numpyGridValues(kind, argumentsText, bindings) {
  const linspace = kind === 'linspace';
  const names = linspace ? ['start','stop','num','endpoint'] : ['start','stop','step','dtype'];
  const values = new Map();
  const args = H.splitTopLevel_(argumentsText, ',');
  if (!args.at(-1)?.trim()) args.pop();
  if (args.length === 1 && !linspace && !args[0].includes('=')) values.set('stop',args[0]);
  else {
    let named = false;
    for (const [index, arg] of args.entries()) {
      const keyword = /^\s*([a-z]+)\s*=(?!=)\s*(.+)$/s.exec(arg);
      if (!keyword && named) return;
      if (keyword) named = true;
      const name = keyword?.[1] ?? names[index];
      if (![...names, 'dtype'].includes(name) || values.has(name)) return;
      values.set(name, keyword?.[2] ?? arg);
    }
  }
  const start = gridNumber(values.get('start') ?? (linspace ? undefined : '0'), bindings);
  const stop = gridNumber(values.get('stop'), bindings);
  const size = gridNumber(values.get('num') ?? '50', bindings);
  const endpoint = values.get('endpoint')?.trim() ?? 'True';
  if (!Number.isFinite(start) || !Number.isFinite(stop) || start >= stop) return;
  if (linspace && (!Number.isSafeInteger(size) || size < 2 || !['True','False'].includes(endpoint))) return;
  const step = linspace ? (stop-start)/(endpoint === 'True' ? size-1 : size) : gridNumber(values.get('step') ?? '1', bindings);
  const points = linspace ? size : Math.ceil((stop-start)/step);
  if (!(step > 0) || !Number.isSafeInteger(points) || points < 2) return;
  const dtype = values.get('dtype')?.trim() ?? 'None';
  const integers = ['int','np.int32','np.int64','np.int_'].includes(dtype);
  if ((integers && (!Number.isInteger(start) || !Number.isInteger(step))) ||
      (!integers && !['None','float','np.float64'].includes(dtype))) return;
  const spacing = linspace ? step : start + step - start;
  const last = linspace && endpoint === 'True' ? stop : start + (points - 1) * spacing;
  if (spacing > 0 && Number.isFinite(last)) return [start,last,spacing];
}

const roundedGrid = value => Number(value.toPrecision(12));
function numpyGridSignatures(source) {
  const code = maskPythonStringsAndComments(source), bindings = new Map(), series = new Map();
  for (const statement of code.matchAll(/^[ \t]*([A-Za-z_]\w*)[ \t]*=(?!=)[ \t]*/gm)) {
    const name = statement[1], tail = code.slice(statement.index+statement[0].length, statement.index+statement[0].length+1024);
    series.delete(name);
    const call = /^np\s*\.\s*(arange|linspace)\s*\(/.exec(tail);
    if (!call) {
      bindings.set(name,gridNumber(tail.split(/[;\r\n]/,1)[0], bindings));
      continue;
    }
    bindings.delete(name);
    const start = call[0].length;
    let end = start, depth = 1;
    while (end < tail.length && depth > 0) {
      if (tail[end] === '(') depth++;
      if (tail[end] === ')') depth--;
      end++;
    }
    if (depth !== 0 || !/^[ \t]*(?:[;\r\n]|$)/.test(tail.slice(end))) continue;
    const values = numpyGridValues(call[1],tail.slice(start,end-1),bindings);
    if (values) series.set(name,[name,call[1],...values.map(roundedGrid)]);
  }
  return [...series.values()].flatMap(signature=>[signature.slice(0,-1),signature]);
}


function maskPythonStringsAndComments(source) {
  return source.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|#[^\r\n]*/g,
    token => token.replace(/[^\r\n]/g, ' '));
}

function forRangeSignatures(source) {
  const code = maskPythonStringsAndComments(source);
  const statements = /^[ \t]*(?:for[ \t]+[_\p{ID_Start}][_\p{ID_Continue}]*[ \t]+in[ \t]+range[ \t]*\(|([_\p{ID_Start}][_\p{ID_Continue}]*(?:[ \t]*,[ \t]*[_\p{ID_Start}][_\p{ID_Continue}]*)*)[ \t]*=(?!=)[ \t]*([^;\r\n]*))/gmu;
  const bindings = new Map(), signatures = [];
  for (const statement of code.matchAll(statements)) {
    const [, targets, expression] = statement;
    if (targets) {
      const names = targets.split(',').map(name => name.trim());
      const values = names.length === 1 ? [expression] : H.splitTopLevel_(H.stripOuterParens_(expression.trim()), ',');
      const resolved = names.map((name, index) => values.length === names.length
        ? rangeInteger(values[index], bindings) : undefined);
      names.forEach((name, index) => bindings.set(name, resolved[index]));
      continue;
    }
    const start = statement.index + statement[0].length;
    let end = start, depth = 1;
    while (end < code.length && end - start < 1024 && depth > 0) {
      if (code[end] === '(') depth++;
      if (code[end] === ')') depth--;
      end++;
    }
    if (depth !== 0 || !/^[ \t]*:/.test(code.slice(end, end + 64))) continue;
    const args = H.splitTopLevel_(code.slice(start, end - 1), ',');
    if (!args.length || args.length > 3 || args.some(arg => !arg || /^\*/.test(arg))) continue;
    const arity = args.length;
    signatures.push([arity]);
    const [first, stop, step] = args.map(arg => rangeInteger(arg, bindings));
    const lower = arity === 1 ? 0 : first;
    const upper = arity === 1 ? first : stop;
    const increment = arity === 3 ? step : 1;
    if (!Number.isSafeInteger(increment) || increment === 0) continue;
    signatures.push([arity, increment]);
    const distance = upper - lower;
    if (!Number.isSafeInteger(distance) || distance / increment <= 0) continue;
    const last = lower + (Math.ceil(distance / increment) - 1) * increment;
    if (Number.isSafeInteger(last)) signatures.push([arity, lower, last, increment]);
  }
  return signatures;
}

const SWAP_TARGET = /^[A-Za-z_]\w*(?:\[(?:[+-]?\d+|[A-Za-z_]\w*(?:[+-]\d+)?)\])?$/;

// 直前までの単純代入を同じブロックの関数引数に1段だけ展開する。
// for の直下では range の両端とループ変数 (@) を文に対応付ける。
function statementSignatures(source) {
  const result = new Set(), bindings = new Map(), latest = new Map();
  const names = /[_\p{ID_Start}][_\p{ID_Continue}]*/gu;
  let loop;
  function flush() {
    for (const values of latest.values()) for (const value of values) result.add(value);
    latest.clear();
    bindings.clear();
  }
  for (const line of maskPythonStringsAndComments(source).split(/\r?\n/)) {
    if (result.size + latest.size > 4096) break;
    if (!line.trim()) continue;
    if (line.length > 1024) { flush(); loop = undefined; continue; }
    const indent = line.length - line.trimStart().length;
    if (!indent) {
      const header = /^for\s+([_\p{ID_Start}][_\p{ID_Continue}]*)\s+in\s+range\s*\((.+)\)\s*:\s*$/u.exec(line);
      if (loop || header) flush();
      loop = undefined;
      if (header && header[2].length <= 128) {
        const bounds = H.splitTopLevel_(header[2], ',');
        if (bounds.length === 1) bounds.unshift('0');
        if (bounds.length === 3 && bounds[2] === '1') bounds.pop();
        loop = { variable: header[1], prefix: 'range(' + bounds.join(',') + '):', indent: null };
        result.add(loop.prefix);
        continue;
      }
    } else {
      if (!loop) continue;
      if (loop.indent === null) loop.indent = indent;
      if (indent !== loop.indent) continue;
    }
    const prefix = loop?.prefix ?? '';
    for (const raw of H.splitTopLevel_(line, ';')) {
      const text = loop ? raw.replace(names, name => name === loop.variable ? '@' : name) : raw;
      const parts = H.splitTopLevel_(text, '=');
      if (parts.length !== 2) { result.add(prefix + text); continue; }
      const targets = H.splitTopLevel_(H.stripOuterParens_(parts[0]), ',');
      const values = H.splitTopLevel_(H.stripOuterParens_(parts[1]), ',');
      if (targets.length !== values.length) continue;
      const updates = [];
      for (const [index, target] of targets.entries()) {
        const name = target.replace(/[+*/%-]$/, '');
        const value = H.stripOuterParens_(values[index]);
        const forms = [prefix + target + '=' + value];
        if (name === target) forms.push(prefix + '*=' + value);
        // 変数名全体が一引数の場合だけ。式の一部や文字列には置換しない。
        const call = /^([\w.]+)\(([_\p{ID_Start}][_\p{ID_Continue}]*)\)$/u.exec(value);
        if (call && bindings.has(call[2])) forms.push(prefix + target + '=' + call[1] + '(' + bindings.get(call[2]) + ')');
        updates.push([name, target === name ? value : undefined, forms]);
      }
      for (const [name, value, forms] of updates) {
        if (value === undefined) bindings.delete(name);
        else bindings.set(name, value);
        latest.set(name, forms);
      }
    }
  }
  flush();
  return result;
}

function swapSignatures(source) {
  const statements = maskPythonStringsAndComments(source).split(/\r?\n/)
    .flatMap(line => H.splitTopLevel_(line, ';')).map(line => line.trim()).filter(Boolean);
  const assignments = statements.map(statement => {
    const parts = H.splitTopLevel_(statement, '=');
    if (parts.length !== 2) return null;
    const [targets, values] = parts.map(part => H.splitTopLevel_(H.stripOuterParens_(part), ',').map(H.stripOuterParens_));
    if (targets.length !== values.length || targets.length < 1 || targets.length > 2 ||
        ![...targets, ...values].every(operand => SWAP_TARGET.test(operand))) return null;
    return { targets, values };
  });
  const signatures = [];
  for (const [index, first] of assignments.entries()) {
    if (!first) continue;
    const [left, secondTarget] = first.targets;
    const [right, secondValue] = first.values;
    if (left === right) continue;
    if (first.targets.length === 2) {
      if (secondTarget === right && secondValue === left) signatures.push([left, right].sort());
      continue;
    }
    const second = assignments[index + 1];
    const third = assignments[index + 2];
    if (!/^[A-Za-z_]\w*$/.test(left) || second?.targets.length !== 1 || third?.targets.length !== 1) continue;
    const [other] = second.values;
    if (right === other || left === other || second.targets[0] !== right ||
        third.targets[0] !== other || third.values[0] !== left) continue;
    const pair = [right, other].sort();
    signatures.push(pair, [...pair, left]);
  }
  return signatures;
}

function updatesFibonacci(source) {
  const rows = source.split(/\r?\n/).map(line=>H.stripPythonCommentChunk_(line).trim()).filter(Boolean);
  const isSum = value => ['a+b','b+a'].includes(H.stripOuterParens_(value));
  const matches = (row, name, value) => row?.op === '=' && row.lhs === name && H.stripOuterParens_(row.rhs) === value;
  const parsed = rows.map(row=>H.parseSimpleAssignment_(row));
  for (const [index, raw] of rows.entries()) {
    const tuple = H.compactKeywordText_(raw).match(/^(?:a,b|\(a,b\))=(.+)$/);
    if (tuple) {
      const pair = H.splitTopLevel_(H.stripOuterParens_(tuple[1]), ',');
      if (pair.length === 2 && H.stripOuterParens_(pair[0]) === 'b' && isSum(pair[1])) return true;
    }
    const [first, second, third] = parsed.slice(index, index + 3);
    if (!first || !second || !third || first.op !== '=' || ['a','b'].includes(first.lhs)) continue;
    const keptPrevious = matches(first,first.lhs,'b') && second.op === '=' && second.lhs === 'b' &&
      isSum(second.rhs) && matches(third,'a',first.lhs);
    const keptNext = isSum(first.rhs) && matches(second,'a','b') && matches(third,'b',first.lhs);
    if (keptPrevious || keptNext) return true;
  }
  return false;
}

function outputTokens(value) {
  return value.normalize('NFKC').trim().split(/\s+/).filter(Boolean);
}

function outputShape(mode, value, inputEcho) {
  const text = value.replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
  if (!text.trim()) return null;
  const rows = text.split('\n');
  if (mode === 'rows') return [mode, rows.map(outputTokens)];
  if (mode === 'list-rows') {
    const lists = rows.map(row => row.trim()).filter(row => /^\[.*\]$/.test(row));
    return lists.length ? [mode, lists.map(row => row.replace(/\s/g, ''))] : null;
  }
  if (mode === 'tabs') return [mode, rows.map(row => row.trimEnd().split('\t').map(outputTokens))];
  if (mode === 'after-input') {
    const [prompt, ...output] = rows;
    const entered = (inputEcho ?? prompt).trim();
    const number = Number(entered);
    if (!/^[+-]?\d+$/.test(entered) || !Number.isSafeInteger(number) ||
        !prompt.trimEnd().endsWith(entered) || !output.length) return null;
    return [mode, number, output.map(outputTokens)];
  }
  const coordinates = rows.map(row => row.trim().match(/^\(\s*([+-]?\d+)\s*,\s*([+-]?\d+)\s*\)$/));
  if (coordinates.some(point => !point || !point.slice(1).every(value => Number.isSafeInteger(Number(value))))) return null;
  // 順序をそろえて照合し、同じ座標の重複表示は残す。
  return [mode, coordinates.map(point => point.slice(1).map(Number).join(',')).sort()];
}

// 整数の比較は条件式全体を照合し、数値の先頭や複合条件の一部だけでは一致させない。
// 添字には直前までの単純な整数代入だけを用いる。分岐や未知の代入を越えて値を推測しない。
function printIndexSignatures(source) {
  const values = new Map(), result = [];
  const assignment = /^([_\p{ID_Start}][_\p{ID_Continue}]*)\s*=(?!=)\s*(.+)$/u;
  const access = /^([_\p{ID_Start}][_\p{ID_Continue}]*)\[([^\]]+)\]$/u;
  for (const line of maskPythonStringsAndComments(source).split('\n')) {
    if (!line.trim()) continue;
    if (/^\s/.test(line) || line.length > 1024) { values.clear(); continue; }
    for (const part of line.split(';')) {
      const text = part.trim();
      const bound = assignment.exec(text);
      if (bound) {
        values.set(bound[1], rangeInteger(bound[2], values));
        continue;
      }
      const call = /^print\s*\((.*)\)$/.exec(text);
      const [first, ...rest] = call ? H.splitTopLevel_(call[1], ',') : [];
      const match = first && rest.every(arg => !arg || /^(?:sep|end|flush)=/.test(arg)) &&
        access.exec(H.stripOuterParens_(first));
      if (!match) { values.clear(); continue; }
      const index = rangeInteger(match[2], values);
      if (index !== undefined && !values.has(match[1])) result.push([match[1], index]);
    }
  }
  return result;
}

function integerTest(text) {
  const header = text.trim().match(/^(if|while)\b(.+):\s*$/);
  if (!header) return null;
  const expression = header[2].trim();
  if (expression.length > 512) return null;
  const unwrap = value => {
    let text = value.trim();
    while (text.startsWith('(') && text.endsWith(')')) {
      text = text.slice(1,-1).trim();
    }
    return text;
  };
  let test = unwrap(expression);
  const negate = /^not\b/.test(test);
  if (negate) test = unwrap(test.slice(3));
  const match = test.match(/^(\w+)\s*(<=|>=|==|!=|<|>)\s*(\w+)$/);
  if (!match) return null;
  let [, name, op, number] = match;
  if (/^\d/.test(name)) [name, op, number] = [number, H.reverseComparisonOp_(op), name];
  if (!/^[a-zA-Z_]\w*$/.test(name) || !/^\d(?:_?\d)*$/.test(number)) return null;
  if (negate) op = {'<':'>=', '>':'<=', '==':'!=', '!=':'==', '>=':'<', '<=':'>'}[op];
  return [header[1],name,op,number.replaceAll('_','')];
}

// 非負の整数を前提にする設問では、0 以上の確認が付いていても同じ境界として扱う。
function nonnegativeTest(line) {
  const header = /^\s*(if|while)\b([^:]+):/.exec(line);
  if (!header || header[2].length > 512) return null;
  const expression = header[2].trim().replace(/\b(\d+)\.0+\b/g, '$1');
  const simple = integerTest(header[1] + ' ' + expression + ':');
  if (simple) return simple;
  // 0 <= x < k と、下限を and で結ぶ書き方に限定する。
  const chain = /^0\s*<=\s*([a-zA-Z_]\w*)\s*(<=?)\s*(\d+)$/.exec(H.stripOuterParens_(expression));
  if (chain) return [header[1], ...chain.slice(1)];
  const terms = expression.split(/\band\b/).map(term => integerTest(header[1] + ' ' + term + ':'));
  if (terms.length !== 2 || !terms.every(Boolean) || terms[0][1] !== terms[1][1]) return null;
  const lower = terms.findIndex(t => t[2] === '>=' && t[3] === '0');
  return lower < 0 ? null : terms[1 - lower];
}

function add(features, kind, value) { features.push(fingerprint(kind,value)); }
function addLiteral(features, word) {
  const assignment=H.parseSimpleAssignment_(word);
  if(assignment) add(features,'assignmentExact',[assignment.lhs,assignment.op,H.normalizeExactAssignmentRhs_(assignment.rhs)]);
  else { if(H.hasKeywordWhitespace_(word)) add(features,'text',H.normalizeKeywordWhitespace_(word));
    if(!H.hasKeywordWhitespace_(word)||!H.hasSimpleStringLiteralWhitespace_(word)) add(features,'compact',H.compactKeywordText_(word)); }
}
function compileAtom(raw, target) {
  const word=H.normalizeKeywordWhitespace_(raw), features=[];
  need(word && !word.startsWith('re:'), '正規表現の非公開条件はこのローカル判定版に対応していません。');
  if (target === 'code' && word.startsWith('statement:')) {
    const text = word.slice('statement:'.length).replace(/\s/g, '');
    need(text.length > 0 && text.length <= 1024, '照合する文を確認してください。');
    return [fingerprint('statement', text)];
  }
  if (target === 'code' && word.startsWith('print-index:')) {
    const parts = /^print-index:\s*([_\p{ID_Start}][_\p{ID_Continue}]*)\s+(-?\d+)$/u.exec(word);
    need(parts && Number.isSafeInteger(Number(parts[2])), '表示する添字を確認してください。');
    return [fingerprint('printIndex', [parts[1], Number(parts[2])])];
  }
  if (target === 'code' && word.startsWith('nonnegative-test:')) {
    const test = nonnegativeTest(word.slice('nonnegative-test:'.length));
    need(test, '整数を比較する条件式を確認してください。');
    return [fingerprint('nonnegativeTest', test)];
  }
  if (target === 'code' && word.startsWith('integer-test:')) {
    const test = integerTest(word.slice('integer-test:'.length));
    need(test, '整数を比較する条件式を確認してください。');
    return [fingerprint('integerTest', test)];
  }
  if (target === 'code' && word.startsWith('numpy-series:')) {
    const [name, kind, ...args] = word.slice('numpy-series:'.length).trim().split(/\s+/);
    const values = args.map(arg=>gridNumber(arg));
    need(/^[A-Za-z_]\w*$/.test(name ?? '') && ['arange','linspace'].includes(kind) &&
      [2,3].includes(values.length) && values.every(Number.isFinite), 'NumPyの配列範囲を確認してください。');
    return [fingerprint('numpyGrid',[name,kind,...values.map(roundedGrid)])];
  }
  if (target === 'code' && word.startsWith('for-range:')) {
    const args = word.slice('for-range:'.length).trim().split(/\s+/).map(Number);
    need([1, 2, 4].includes(args.length) && [1, 2, 3].includes(args[0]) &&
      args.every(Number.isSafeInteger), 'for 文の range 条件を確認してください。');
    return [fingerprint('forRange',args)];
  }
  if (target === 'code' && word === 'print-end-space') return [fingerprint('printEndSpace',true)];
  if (target === 'code' && word === 'fibonacci-update') return [fingerprint('fibonacciUpdate',true)];
  if (target === 'code' && word.startsWith('swap:')) {
    const [left, right, ...temporary] = word.slice('swap:'.length).trim().split(/\s+/);
    need(SWAP_TARGET.test(left ?? '') && SWAP_TARGET.test(right ?? '') && left !== right &&
      temporary.length <= 1 && temporary.every(name => /^[A-Za-z_]\w*$/.test(name) && name !== left && name !== right),
    '交換する2つの値と一時変数を確認してください。');
    return [fingerprint('swap', [...[left, right].sort(), ...temporary])];
  }
  if (target === 'code' && word.startsWith('exclude-comparison:')) {
    const operands = word.slice('exclude-comparison:'.length).trim().split(/\s+/);
    need(operands.length === 2 && operands.every(name => /^[A-Za-z_]\w*$/.test(name)), '比較から除く2つの変数名を確認してください。');
    return [fingerprint('excludedComparison',operands.sort())];
  }
  if (target === 'output' && word.startsWith('exact-output:')) {
    const expected = outputTokens(word.slice('exact-output:'.length));
    need(expected.length > 0, '出力の照合条件を確認してください。');
    return [fingerprint('outputTokens',expected)];
  }
  if (target === 'output') {
    const prefix = Object.keys(OUTPUT_SHAPES).find(key => word.startsWith(key + ':'));
    if (prefix) {
      const rows = word.slice(prefix.length + 1).trim().replaceAll('⏎', '\n').replaceAll('␉', '\t');
      const expected = outputShape(OUTPUT_SHAPES[prefix], rows);
      need(expected, '出力の行・座標の照合条件を確認してください。');
      return [fingerprint('outputShape', expected)];
    }
  }
  if(target==='output') {
    const compact=H.compactKeywordText_(word), numeric=compact.match(/^([A-Za-z_]\w*)=([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/);
    if(numeric)add(features,'numericOutput',[numeric[1],numeric[2]]);else add(features,'compact',compact);
  } else {
    const calls=H.extractPrintCallSignatures_(word), print=calls.length===1?calls[0]:null;
    if(print) for(const form of printForms(print)) add(features,print.hasEnd?'printEnd':'printAny',print.hasEnd?[form,endValue(print)]:form);
    if(!(print&&print.hasEnd)) {
      addLiteral(features,word);
      const variants=[...H.buildEquivalentKeywordVariants_(word),...H.buildAugmentedAssignmentVariants_(word),...H.buildReversedComparisonVariants_(word)];
      for(const variant of variants) { const value=variant.value??variant, assignment=H.parseSimpleAssignment_(value);
        if(assignment)add(features,'assignmentExact',[assignment.lhs,assignment.op,H.normalizeExactAssignmentRhs_(assignment.rhs)]); else add(features,'compact',H.compactKeywordText_(value)); }
      if(H.hasSimpleStringLiteral_(H.compactCodeOutsideStringLiterals_(word))) add(features,'quoted',H.normalizeSimpleStringLiterals_(H.compactCodeOutsideStringLiterals_(word)));
      const comparison=H.parseComparisonForOperandEquivalence_(word);if(comparison)for(const form of comparisonForms(comparison))add(features,'comparison',form);
      const boolean=H.canonicalLimitedBooleanCondition_(word);if(boolean)add(features,'boolean',boolean);
      for(const assignment of H.getEquivalentPlainAssignments_(word)) {
        for(const form of expressionForms(assignment.rhs))add(features,'assignmentCommutative',[assignment.lhs,form]);
        const forms=H.buildExpandedRhsForms_(assignment.rhs);if(forms.length>1)for(const candidate of forms)for(const form of expandedForms(candidate.value))add(features,'assignmentExpanded',[assignment.lhs,form]);
      }
      const functions=H.extractFunctionArgumentEquivalenceCalls_(word);if(functions.length===1)for(const form of functionForms(functions[0]))add(features,'function',form);
    }
  }
  return [...new Map(features.map(feature=>[assessmentCanonical(feature),feature])).values()];
}
function compileExpression(keyword,target) { return H.parseKeywordString(keyword).map(andBlocks=>andBlocks.map(orBlock=>orBlock.map(atom=>compileAtom(atom,target)))); }
function policyDigest(policy) { const copy={...policy};delete copy.policyHash;return assessmentCodeHash(assessmentCanonical(copy)); }
export function compileAssessment(snapshot) {
  need(plain(snapshot)&&snapshot.schema===1&&plain(snapshot.question)&&snapshot.question.kind==='code'&&snapshot.graded===true, 'この問題には既存のコード採点設定がありません。');
  const q=snapshot.question; safeId(q.questionId);safeId(q.version);safeId(snapshot.gradingVersion);
  need(Array.isArray(snapshot.ranges)&&snapshot.ranges.length>0&&snapshot.ranges.length<=30&&plain(snapshot.rules), '採点区間を確認してください。');
  const checks=[],ranges=[];
  for(const [index,range] of snapshot.ranges.entries()) {
    const rule=snapshot.rules[range.scoringId];need(rule&&rule.schemaVersion===2,'このローカル判定版はv2の既存テキスト基準だけに対応しています。');
    const regionId=safeId(range.regionId), lineId='r'+(index+1)+'-line';checks.push({id:lineId,kind:'line',points:1});const conditions=[];
    for(const [groupIndex,group] of H.groupPyRulesById_(rule.rules||[]).entries()) {
      const points=Math.max(...group.rows.map(row=>row.points));if(!(points>0))continue;
      need(group.ruleType==='match','得点付き構造条件はこのローカル判定版に対応していません。');
      const id='r'+(index+1)+'-c'+(groupIndex+1), target=group.target==='output'?'output':'code';checks.push({id,kind:target,points});
      conditions.push({id,target,steps:H.groupPyRuleRowsByStep_(group.rows).map(step=>({mode:step.stepMode,expressions:step.rows.map(row=>compileExpression(row.keyword,target))}))});
    }
    need(range.startMarker===null||typeof range.startMarker==='string'&&range.startMarker.length>0&&range.startMarker.length<=300,'開始マーカーを確認してください。');
    need(range.endMarker===null||typeof range.endMarker==='string'&&range.endMarker.length>0&&range.endMarker.length<=300,'終了マーカーを確認してください。');
    ranges.push({regionId,startMarker:range.startMarker,endMarker:range.endMarker,minLines:Number(rule.minLines)||1,lineId,conditions});
  }
  const policy={schema:1,engineVersion:LOCAL_ASSESSMENT_ENGINE,rubricVersion:snapshot.gradingVersion,questionId:q.questionId,version:q.version,kind:'code',checks,ranges};
  policy.policyHash=policyDigest(policy);return validateAssessmentPolicy(policy);
}
function validateFeatures(raw) {
  need(Array.isArray(raw)&&raw.length<=1000,'照合条件の件数を確認してください。');
  return raw.map(feature=>{only(feature,['kind','digest','length','filter']);need(FEATURES.includes(feature.kind)&&HASH.test(feature.digest),'照合条件を確認してください。');
    if(SUBSTRINGS.includes(feature.kind))need(Number.isInteger(feature.length)&&feature.length>0&&feature.length<=400000&&Number.isInteger(feature.filter)&&feature.filter>=0&&feature.filter<=4294967295,'文字列条件を確認してください。');
    else need(feature.length===undefined&&feature.filter===undefined,'照合条件の形式を確認してください。');return clone(feature);});
}
function validateExpression(raw) {
  need(Array.isArray(raw)&&raw.length<=100,'照合式を確認してください。');
  return raw.map(block=>{need(Array.isArray(block)&&block.length<=100,'照合式を確認してください。');return block.map(or=>{need(Array.isArray(or)&&or.length<=100,'照合式を確認してください。');return or.map(validateFeatures);});});
}
function validStudyInput({value, values, inputs}) {
  if (inputs !== undefined) return value === undefined && values === undefined &&
    Array.isArray(inputs) && inputs.length > 0 && inputs.length <= 16 &&
    inputs.every(input => typeof input === 'string' && input.length <= 80 && !/[\r\n\0]/u.test(input));
  if (values === undefined) return Number.isSafeInteger(value);
  return value === undefined && Array.isArray(values) && values.length === 2 && values.every(Number.isSafeInteger);
}

function matchingStudyInput(item, run) {
  if (item.inputs !== undefined) return Array.isArray(run.inputs) && item.inputs.length === run.inputs.length &&
    item.inputs.every((value, index) => value === run.inputs[index]);
  if (run.inputs !== undefined) return false;
  if (item.values === undefined) return item.value === run.value;
  return Array.isArray(run.values) && item.values.every((value, index) => value === run.values[index]);
}

// 全行を照合する設問だけ、末尾2行を超える実行記録を保持する。
const maxStudyLines = 6;

function validateStudy(study, checks) {
  only(study, ['cases', 'credit', 'starter', 'compatiblePolicyHashes']);
  const hashes = study.compatiblePolicyHashes;
  need(hashes === undefined || (Array.isArray(hashes) && hashes.length > 0 && hashes.length <= 16 &&
    new Set(hashes).size === hashes.length && hashes.every(hash => typeof hash === 'string' && HASH.test(hash))),
    '旧採点基準の設定を確認してください。');
  need(study.starter === undefined || typeof study.starter === 'string' && HASH.test(study.starter), '雛形の設定を確認してください。');
  need(Array.isArray(study.cases) && study.cases.length > 0 && study.cases.length <= 16 &&
    Array.isArray(study.credit) && study.credit.length <= checks.length, '動作確認の設定を確認してください。');
  const ids = new Set(), practiceOnly = new Set();
  for (const item of study.cases) {
    only(item, ['id', 'value', 'values', 'inputs', 'label', 'seed', 'lines', 'stdoutLine', 'preservePunctuation', 'spacing']);
    safeId(item.id);
    need(!ids.has(item.id) && validStudyInput(item) && boundedText(item.label, 180).length &&
      (item.seed === undefined || item.values === undefined && item.inputs === undefined && Number.isInteger(item.seed) && item.seed >= 0 && item.seed <= 10000) &&
      (item.spacing === undefined || ['spaces', 'single-space', 'lines'].includes(item.spacing) &&
        item.preservePunctuation === undefined && item.stdoutLine === undefined && item.seed === undefined) &&
      (item.preservePunctuation === undefined || item.preservePunctuation === true) &&
      (item.stdoutLine === undefined || item.seed === undefined && Number.isInteger(item.stdoutLine) &&
        item.stdoutLine >= 1 && item.stdoutLine <= 100) &&
      Array.isArray(item.lines) && (item.spacing === 'lines'
        ? item.inputs !== undefined && item.lines.length >= 1 && item.lines.length <= maxStudyLines
        : (item.lines.length === 2 && !item.spacing) || (item.seed === undefined && item.lines.length === 1)) &&
      (item.stdoutLine === undefined || item.lines.length === 1) &&
      item.lines.every(line => Array.isArray(line) && line.length > 0 && line.length <= 40 && line.every(hash => typeof hash === 'string' && HASH.test(hash))),
      '動作確認の入力と出力の設定を確認してください。');
    ids.add(item.id);
    if (item.stdoutLine !== undefined) practiceOnly.add(item.id);
  }
  const credited = new Set();
  for (const rule of study.credit) {
    only(rule, ['id', 'mode', 'cases', 'label']);
    const check = checks.find(check => check.id === rule.id);
    need(check && !credited.has(rule.id) && ['any-output', 'all-output', 'all-alternative', 'all-results'].includes(rule.mode) &&
      (['any-output', 'all-output'].includes(rule.mode) ? check.kind === 'output' : ['code','line'].includes(check.kind)) &&
      (rule.label === undefined || boundedText(rule.label, 100).trim().length) &&
      Array.isArray(rule.cases) && rule.cases.length > 0 && new Set(rule.cases).size === rule.cases.length &&
      rule.cases.every(id => ids.has(id) && !practiceOnly.has(id)), '動作確認と配点の対応を確認してください。');
    credited.add(rule.id);
  }
  return clone(study);
}

export function studyOutputHash(value, {preservePunctuation = false, spacing} = {}) {
  // 空白区切りの数列は、指定した問題だけ項の境目・順序・符号を残す。行末の空白は許す。
  if (spacing) {
    const line = value.trim();
    return assessmentCodeHash(spacing === 'spaces' ? line.replace(/ +/g, ' ') : line);
  }
  // 数値を含む出力では、小数点を残して 12.0 と 120 を区別する。
  const ignored = preservePunctuation ? /\s/gu : /[\s,、。．.!！]/gu;
  return assessmentCodeHash(value.normalize('NFKC').replace(ignored, ''));
}

function studyMatches(item, run) {
  if (item.spacing && run.lines.length !== item.lines.length) return false;
  const tail = run.lines.slice(-item.lines.length);
  return matchingStudyInput(item, run) && tail.length === item.lines.length &&
    item.lines.every((expected, index) => expected.includes(studyOutputHash(tail[index],item)));
}

// 比較する配列を切り替える確認では、指定された初期化の1行だけを照合から除く。
// 提出用と動作確認用のどちらの配列が実行されたかも照合する。
function studySource(code, alternate) {
  const lines = code.split('\n');
  const target = alternate ? 'arr=list(range(0,128,2))' : 'arr=list(range(64))';
  const index = lines.findIndex(line => H.stripPythonCommentChunk_(line).replace(/[ \t]/g,'') === target);
  if (index < 0) return null;
  lines[index] = '';
  return lines.join('\n');
}

function sameStudySource(review, actual, current) {
  if (review?.rule !== 'index') return actual === current;
  const tested = studySource(actual, true);
  return tested !== null && (actual === current || tested === studySource(current, false));
}

function measurementMatches(review, run) {
  const observation = run.observation;
  if (typeof observation !== 'string' || !observation || observation.length > 240) return false;
  if (review.series) {
    if (assessmentCodeHash(observation) !== review.series) return false;
    if (review.rule === 'interest') {
      const balance = Number(observation.split(',').at(-1));
      const amounts = run.stdout.replace(/(\d),(?=\d{3}\b)/g, '$1').match(/[+-]?\d+(?:\.\d+)?/g);
      return Number(amounts?.at(-1)) === balance;
    }
    return true;
  }
  if (review.rule === 'volume') {
    const count = Number(observation);
    const displayed = run.stdout.trim().match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi)?.at(-1);
    if (!displayed || !Number.isInteger(count) || count < 0 || count > 10000) return false;
    const places = displayed.split('.')[1]?.length ?? 0;
    const tolerance = 0.5 * 10 ** -Math.max(2, places) + 1e-10;
    return Math.abs(Number(displayed) - 8 * count / 10000) <= tolerance;
  }
  return observation === '1';
}

function applyMeasuredGoal(policy, completed, passed, statuses) {
  const review = policy.review;
  if (!review) return;
  let ok;
  switch (review.rule) {
    case 'bounds':
    case 'index':
      ok = policy.study.cases.every(item => passed.has(item.id));
      break;
    case 'interest': case 'firstYear': case 'growth': case 'means':
    case 'volume': case 'walk': case 'endpoints':
      ok = measurementMatches(review, completed);
      break;
    default: return;
  }
  // 課題の最後の条件にのみ反映。コード点・出力点・★の総数は従来どおり。
  if (!ok) statuses.get(policy.checks.at(-1).id).passed = false;
}

// 保存済みの試行から、同じコードで得た必要な実行結果だけを提出に含める。
export function studyResults(study, trials, code, review) {
  const cases = study.cases.map(({id, value, values, inputs, label, seed}) => ({
    id, ...(inputs !== undefined ? {inputs} : values === undefined ? {value} : {values}), label, seed, attempted:false, passed:false
  }));
  const runs = [];
  for (const trial of trials) {
    if (!sameStudySource(review, trial.code, code) || trial.outcome !== 'success' || trial.truncated || trial.inputs.some(input => input.eof)) continue;
    const inputs = trial.inputs.map(input => input.value);
    const validInputs = validStudyInput({inputs});
    const values = inputs.length <= 2 ? inputs.map(value => {
      const entered = value?.normalize('NFKC').trim();
      return /^[+-]?\d+$/.test(entered ?? '') ? Number(entered) : NaN;
    }) : [];
    const validNumbers = values.length > 0 && values.every(Number.isSafeInteger);
    if (!validInputs && !validNumbers) continue;
    const output = trial.stdout.split(/\r?\n/).filter(line => line.trim());
    const lines = output.slice(-2);
    const textRun = validInputs ? {inputs, lines} : null;
    const numberRun = validNumbers ? { ...(values.length === 1 ? {value:values[0]} : {values}), lines } : null;
    const matchedRuns = new Set();
    for (const [index, item] of study.cases.entries()) {
      const run = item.inputs === undefined ? numberRun : textRun;
      if (!run || !matchingStudyInput(item, run) || cases[index].passed) continue;
      if (['exchange','predicate','count'].includes(review?.rule) && trial.observed !== true ||
          review?.rule === 'exchange' && !lines.every(line => /\d\s+\d/.test(line))) {
        cases[index].attempted = true;
        continue;
      }
      if (item.spacing === 'lines') {
        // print の最後の改行だけ取り除き、先頭の余分な行、途中の空行も判定する。
        cases[index].attempted = true;
        const all = trial.stdout.replace(/\r?\n$/, '').split(/\r?\n/, maxStudyLines + 1);
        if (all.length !== item.lines.length || all.some(line => line.length > 500)) continue;
        const full = {inputs, lines:all};
        if (studyMatches(item, full)) {
          cases[index].passed = true;
          matchedRuns.add(full);
        }
        continue;
      }
      if (item.stdoutLine !== undefined) {
        // 指定行だけの確認は画面の練習用。提出の配点は通常の実行結果で照合する。
        cases[index].attempted = true;
        const selected = output[item.stdoutLine - 1];
        cases[index].passed = selected !== undefined && selected.length <= 500 &&
          studyMatches(item, {...run, lines:[selected]});
        continue;
      }
      if (lines.some(line => line.length > 500)) continue;
      if (item.seed === undefined || lines.length === 2 && item.lines[0].includes(studyOutputHash(lines[0],item))) cases[index].attempted = true;
      if (studyMatches(item, run)) {
        cases[index].passed = true;
        matchedRuns.add(run);
      }
    }
    runs.push(...matchedRuns);
  }
  return { cases, evidence:{runs} };
}

function passedStudyCases(study, evidence) {
  only(evidence, ['runs']);
  need(Array.isArray(evidence.runs) && evidence.runs.length <= study.cases.length, '提出する動作確認の件数を確認してください。');
  for (const run of evidence.runs) {
    only(run, ['value', 'values', 'inputs', 'lines']);
    const valid = validStudyInput(run) && Array.isArray(run.lines);
    need(valid && (run.lines.length <= 2 || study.cases.some(item =>
      item.spacing === 'lines' && matchingStudyInput(item, run) && item.lines.length === run.lines.length)) &&
      run.lines.every(line => typeof line === 'string' && line.length <= 500), '提出する動作確認の内容を確認してください。');
  }
  return new Set(study.cases.filter(item => evidence.runs.some(run => studyMatches(item, run))).map(item => item.id));
}

export function validateAssessmentPolicy(raw) {
  only(raw,['schema','engineVersion','rubricVersion','policyHash','questionId','version','kind','checks','ranges','study','integerExpression','codeRules','review']);
  need(raw.schema===1&&raw.engineVersion===LOCAL_ASSESSMENT_ENGINE&&raw.kind==='code'&&HASH.test(raw.policyHash),'判定版を確認してください。');
  safeId(raw.questionId);safeId(raw.version);safeId(raw.rubricVersion);
  need(Array.isArray(raw.checks)&&raw.checks.length>0&&raw.checks.length<=2000&&Array.isArray(raw.ranges)&&raw.ranges.length<=30,'評価項目を確認してください。');
  const seen=new Set(), checks=raw.checks.map(check=>{only(check,['id','kind','points']);safeId(check.id);need(!seen.has(check.id)&&['line','code','output'].includes(check.kind)&&Number.isFinite(check.points)&&check.points>0&&check.points<=1000,'配点を確認してください。');seen.add(check.id);return clone(check);});
  const used=new Set(), regionIds=new Set(), ranges=raw.ranges.map(range=>{
    only(range,['regionId','startMarker','endMarker','minLines','lineId','conditions','work']);safeId(range.regionId);need(!regionIds.has(range.regionId),'区間が重複しています。');regionIds.add(range.regionId);
    for(const marker of [range.startMarker,range.endMarker])need(marker===null||typeof marker==='string'&&marker.length>0&&marker.length<=300,'採点マーカーを確認してください。');
    need(Number.isInteger(range.minLines)&&range.minLines>=1&&range.minLines<=200000&&Array.isArray(range.conditions)&&range.conditions.length<=2000,'区間条件を確認してください。');
    const line=checks.find(check=>check.id===range.lineId);need(line&&line.kind==='line'&&line.points===1&&!used.has(line.id),'行数項目を確認してください。');used.add(line.id);
    const conditions=range.conditions.map(condition=>{only(condition,['id','target','steps']);const check=checks.find(check=>check.id===condition.id);need(check&&check.kind===condition.target&&check.kind!=='line'&&!used.has(check.id),'照合対象を確認してください。');used.add(check.id);
      need(Array.isArray(condition.steps)&&condition.steps.length>0&&condition.steps.length<=100,'確認段階を確認してください。');
      return {id:condition.id,target:condition.target,steps:condition.steps.map(step=>{only(step,['mode','expressions']);need(['single','any','all'].includes(step.mode)&&Array.isArray(step.expressions)&&step.expressions.length>0&&step.expressions.length<=100,'確認段階の条件を確認してください。');return {mode:step.mode,expressions:step.expressions.map(validateExpression)};})};});
    const result = {regionId:range.regionId,startMarker:range.startMarker,endMarker:range.endMarker,minLines:range.minLines,lineId:range.lineId,conditions};
    if (range.work !== undefined) {
      only(range.work, ['starter', 'blanks', 'requires']);
      const { starter, blanks, requires } = range.work;
      need(Array.isArray(starter) && starter.length <= 200 && starter.every(x => typeof x === 'string' && HASH.test(x)) &&
        Array.isArray(blanks) && blanks.length <= 20 && blanks.every(x => typeof x === 'string' && /^[\p{L}_]{1,40}$/u.test(x)) &&
        Array.isArray(requires) && requires.length > 0 && requires.length <= conditions.length &&
        requires.every(id => conditions.some(c => c.target === 'code' && c.id === id)), '解答欄の判定条件を確認してください。');
      result.work = clone(range.work);
    }
    return result;
  });
  const study = raw.study === undefined ? undefined : validateStudy(raw.study, checks);
  const coversCases = !ranges.length && checks.every(check => check.kind === 'code') &&
    study?.credit.length === checks.length && study.credit.every(rule => rule.mode === 'all-results');
  // 単一の数式だけで答える課題。演算子ごとに1項目、最後に実行結果を1項目とする。
  const expression = raw.integerExpression;
  if (expression !== undefined) {
    only(expression, ['operand', 'operators', 'resultHash']);
    need(!ranges.length && !study && typeof expression.operand === 'string' && /^[1-9][0-9]{0,14}$/.test(expression.operand) &&
      Array.isArray(expression.operators) && expression.operators.length > 0 &&
      new Set(expression.operators).size === expression.operators.length && expression.operators.every(op => ['//', '%', '*'].includes(op)) &&
      HASH.test(expression.resultHash) && checks.length === expression.operators.length + 1 && checks.every(c => c.kind === 'code'),
      '数式の判定条件を確認してください。');
  }
  need((ranges.length ? used.size === checks.length : coversCases || expression !== undefined) &&
    checks.reduce((sum,check)=>sum+check.points,0)<=100000,'評価項目の対応を確認してください。');
  const policy={schema:1,engineVersion:raw.engineVersion,rubricVersion:raw.rubricVersion,policyHash:raw.policyHash,questionId:raw.questionId,version:raw.version,kind:'code',checks,ranges};
  if (study) policy.study = study;
  if (expression) policy.integerExpression = clone(expression);
  if (raw.codeRules !== undefined) {
    only(raw.codeRules, ['version', 'previousHash']);
    need(ranges.length && raw.codeRules.version === 2 && raw.codeRules.previousHash === policyDigest(policy),
      '変更前の判定設定を確認してください。');
    policy.codeRules = clone(raw.codeRules);
  }
  if (raw.review !== undefined) {
    const review = raw.review;
    only(review, ['previousHash','rule','check','alternatives','series']);
    need(review.previousHash === policyDigest(policy) && assessmentRefinements.has(review.rule) &&
      (review.rule === 'arithmetic') === !!policy.integerExpression, '新しい判定基準を確認してください。');
    need(['interest','firstYear','growth'].includes(review.rule) ? HASH.test(review.series) : review.series === undefined,
      '数列の確認条件を確認してください。');
    if (['curve','axis','firstYear'].includes(review.rule)) {
      need(seen.has(review.check) && Array.isArray(review.alternatives) && review.alternatives.length > 0 &&
        review.alternatives.length <= 32 && review.alternatives.every(hash => HASH.test(hash)), '照合条件を確認してください。');
    } else need(!review.check && !review.alternatives, '追加の判定条件を確認してください。');
    policy.review = clone(review);
  }
  need(policyDigest(policy)===raw.policyHash,'判定設定のhashが一致しません。');return policy;
}
function allFeatures(conditions) { return conditions.flatMap(c=>c.steps.flatMap(s=>s.expressions.flatMap(e=>e.flatMap(a=>a.flatMap(o=>o.flatMap(f=>f)))))); }
function assignments(source) { return H.normalizeKeywordText_(source).split(/[\r\n;]+/).flatMap(line=>line.split(':')).map(H.stripPythonCommentChunk_).map(H.parseSimpleAssignment_).filter(Boolean); }
function featureCandidates(kind,source,run) {
  const out=[];
  if(kind==='assignmentExact')for(const a of assignments(source))out.push([a.lhs,a.op,H.normalizeExactAssignmentRhs_(a.rhs)]);
  else if(kind==='assignmentCommutative')for(const a of assignments(source).filter(a=>a.op==='='))for(const form of expressionForms(a.rhs))out.push([a.lhs,form]);
  else if(kind==='assignmentExpanded')for(const a of assignments(source).filter(a=>a.op==='='))for(const candidate of H.buildExpandedRhsForms_(a.rhs))for(const form of expandedForms(candidate.value))out.push([a.lhs,form]);
  else if (kind === 'printIndex') return printIndexSignatures(source);
  else if (kind === 'nonnegativeTest') {
    for (const line of maskPythonStringsAndComments(source).split('\n')) {
      const test = nonnegativeTest(line);
      if (test) out.push(test);
    }
  }
  else if(kind==='integerTest') {
    for (const line of source.split('\n')) {
      const test = integerTest(line);
      if (test) out.push(test);
    }
  }
  else if(kind==='comparison')for(const candidate of H.extractConditionExpressionCandidates_(source)){const c=H.parseComparisonForOperandEquivalence_(candidate);if(c)out.push(...comparisonForms(c));}
  else if (kind === 'excludedComparison') {
    for (const candidate of H.extractConditionExpressionCandidates_(source)) {
      const comparison = H.parseComparisonForOperandEquivalence_(H.stripOuterParens_(candidate));
      if (comparison) out.push([comparison.left,comparison.right].map(H.stripOuterParens_).sort());
    }
  }
  else if(kind==='swap')out.push(...swapSignatures(source));
  else if(kind==='boolean')for(const candidate of H.extractConditionExpressionCandidates_(source)){const c=H.canonicalLimitedBooleanCondition_(candidate);if(c)out.push(c);}
  else if(kind==='printAny'||kind==='printEnd')for(const call of H.extractPrintCallSignatures_(source))for(const form of printForms(call)){if(kind==='printAny')out.push(form);else if(call.hasEnd)out.push([form,endValue(call)]);}
  else if(kind==='printEndSpace'&&H.extractPrintCallSignatures_(source).some(call=>call.hasEnd&&call.endValue===' '))out.push(true);
  else if(kind==='statement')return Array.from(statementSignatures(source));
  else if(kind==='numpyGrid')out.push(...numpyGridSignatures(source));
  else if(kind==='forRange')out.push(...forRangeSignatures(source));
  else if(kind==='fibonacciUpdate'&&updatesFibonacci(source))out.push(true);
  else if(kind==='outputTokens')out.push(outputTokens(source));
  else if(kind==='outputShape') {
    out.push(...Object.values(OUTPUT_SHAPES).map(mode =>
      mode === 'after-input' ? outputShape(mode,run.outputText ?? '',run.inputEcho ?? '') : outputShape(mode,source)
    ).filter(Boolean));
  }
  else if(kind==='function')for(const call of H.extractFunctionArgumentEquivalenceCalls_(source))out.push(...functionForms(call));
  else if(kind==='numericOutput') {const pattern=/(?:^|[^A-Za-z0-9_])([A-Za-z_]\w*)\s*=\s*([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![A-Za-z0-9_.])/g;let match;while((match=pattern.exec(H.normalizeKeywordWhitespace_(source))))out.push([match[1],match[2]]);}
  return out;
}
function matcher(source,features,run = {}, codeRules) {
  let words;
  function matchesToken(text) {
    // 「import」の中の or や文字列中の論理演算子は、コード条件を満たさない。
    if (!codeRules || !/^(and|or|not)$/.test(text)) return true;
    if (!words) words = new Set(maskPythonStringsAndComments(source).match(/[\p{L}\p{N}_]+/gu) ?? []);
    return words.has(text);
  }
  const cache=new Map(), groups=new Map();
  for(const f of features.filter(f=>SUBSTRINGS.includes(f.kind))){const key=f.kind+'/'+f.length;if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(f.filter);}
  return feature=>{
    if(SUBSTRINGS.includes(feature.kind)) {
      const key=feature.kind+'/'+feature.length;
      if(!cache.has(key)) {
        const text=feature.kind==='text'?H.normalizeKeywordWhitespace_(source):feature.kind==='compact'?H.compactKeywordText_(source):H.normalizeSimpleStringLiterals_(H.compactCodeOutsideStringLiterals_(source));
        const length=feature.length,filters=groups.get(key),digests=new Set();let rolling=0,power=1;
        if(length<=text.length){for(let i=0;i<length;i++){rolling=(Math.imul(rolling,257)+text.charCodeAt(i))>>>0;if(i<length-1)power=Math.imul(power,257)>>>0;}
          for(let i=0;i<=text.length-length;i++){
            if (filters.has(rolling)) {
              const part = text.slice(i,i+length);
              if (matchesToken(part)) digests.add(assessmentCodeHash(feature.kind+'\0'+part));
            }
            if(i<text.length-length)rolling=(Math.imul((rolling-Math.imul(text.charCodeAt(i),power))>>>0,257)+text.charCodeAt(i+length))>>>0;}}
        cache.set(key,digests);
      }
      return cache.get(key).has(feature.digest);
    }
    if(!cache.has(feature.kind))cache.set(feature.kind,new Set(featureCandidates(feature.kind,
      ['outputTokens','outputShape'].includes(feature.kind)?run.stdout ?? '':source,run).map(value=>fingerprint(feature.kind,value).digest)));
    const found = cache.get(feature.kind).has(feature.digest);
    return feature.kind === 'excludedComparison' ? !found : found;
  };
}
function expressionPass(expression,hit){return expression.some(andBlocks=>andBlocks.every(orBlock=>orBlock.some(features=>features.some(hit))));}
function conditionPass(condition,hit){return condition.steps.every(step=>{const values=step.expressions.map(expression=>expressionPass(expression,hit));return step.mode==='any'?values.some(Boolean):step.mode==='all'?values.every(Boolean):values.length===1&&values[0];});}
function extractRanges(code,ranges) {
  const lines=code.replace(/\r\n?/g,'\n').split('\n'),used=[],out=[];
  for(const range of ranges){let start=0,end=lines.length;
    if(range.startMarker!==null){const positions=lines.flatMap((line,i)=>line.trim()===range.startMarker.trim()?[i]:[]);need(positions.length===1,'markers_invalid');start=positions[0]+1;}
    if(range.endMarker!==null){const positions=lines.flatMap((line,i)=>line.trim()===range.endMarker.trim()?[i]:[]);need(positions.length===1,'markers_invalid');end=positions[0];}
    need(start<=end&&!used.some(previous=>start<previous.end&&end>previous.start),'markers_invalid');used.push({start,end});out.push(lines.slice(start,end).join('\n'));}
  return out;
}
// 新基準の区間だけ、行数に代えて指定した処理の有無を見る。旧基準の判定は保持する。
function answerLines(source) {
  return source.split('\n').map(line => H.stripPythonCommentChunk_(line).trimEnd()).filter(line => line.trim());
}
export function studyStarterHash(code) {
  return assessmentCodeHash(answerLines(code).join('\n'));
}
// 既配付の判定設定と履歴を維持し、複合代入を展開した新しい雛形も未記入とする。
// 照合用にだけ旧表記へ寄せる。実行・採点の証拠には元のコードをそのまま使う。
export function isStudyStarter(study, code, questionId) {
  if (!study?.starter) return false;
  if (study.starter === studyStarterHash(code)) return true;
  // 天気の表示用ループ。旧版の雛形と同じく、集計部分の編集前は未記入。
  if (questionId === 'py53c_1-01' && study.starter === '17a756a1005f801f4609302e4b8c7ea3afe3facc56fb688a391cc4c82e75d661')
    return studyStarterHash(code) === '7145e1e819f8bcbe47ea197375dbe5579b4ee3657e247e1d28e0043e90860afc';
  if (questionId !== 'py23c_1-01' && questionId !== 'py45c_1-01') return false;
  const lines = answerLines(code).join('\n');
  const prior = lines.replace(/^( *)([a-z]+) = \2 ([-+]) (1|[a-z]+)$/gm, '$1$2 $3= $4');
  return prior !== lines && study.starter === assessmentCodeHash(prior);
}
function starterKey(line) {
  return assessmentCodeHash(H.normalizeSimpleStringLiterals_(H.compactCodeOutsideStringLiterals_(line)));
}
export function compileAnswerWork(template, range, blanks, requires) {
  const [source] = extractRanges(template, [range]);
  return { starter: answerLines(source).map(starterKey), blanks, requires };
}
function answerWork(source, rule) {
  const lines = answerLines(source), starter = new Set(rule.starter), edited = [];
  let unfinished = false;
  for (const line of lines) {
    const text = line.trim();
    const field = text.match(/^(?:if|while)\b(.*):$/)?.[1] ?? text.match(/^[a-zA-Z_]\w*\s*=(?!=)(.*)$/)?.[1];
    const value = field?.replace(/[()\s]/g, '');
    const missing = value === '' || rule.blanks.includes(value);
    if (missing) unfinished = true;
    if (!missing && (!starter.size || !starter.has(starterKey(line)))) edited.push(line);
  }
  // 未記入欄が残る場合も、本人が記入した行は部分点の対象にする。
  const attempted = edited.length > 0, complete = attempted && !unfinished;
  return { attempted, complete, code: (complete ? lines : edited).join('\n') };
}

// 実行そのものはエディタが行う。ここでは整数の式と、同じコードの実行記録だけを照合する。
function checkIntegerExpression(rule, code, run, additive) {
  const source = answerLines(code).join('\n').trim();
  const tokens = source.match(/\d(?:_?\d)*|\/\/|\*\*|\S/g) ?? [];
  let depth = 0, operand = true, valid = !!tokens.length;
  const operations = new Set();
  let includesValue = false;
  for (const token of tokens) {
    if (operand && token === '(') depth++;
    else if (operand && /^\d/.test(token)) {
      if (token.replace(/_/g, '') === rule.operand) includesValue = true;
      operand = false;
    } else if (!operand && token === ')' && depth > 0) depth--;
    else if (!operand && (['//', '%', '*', '**'].includes(token) || additive && (token === '+' || token === '-'))) {
      operations.add(token);
      operand = true;
    } else { valid = false; break; }
  }
  const matched = valid && !depth && !operand && includesValue && run.outcome === 'success';
  return [...rule.operators.map(op => matched && operations.has(op)),
    matched && assessmentCodeHash((run.outputText ?? '').trim()) === rule.resultHash];
}

// 設問と配点を維持し、旧基準のハッシュを明示して判定だけを更新する。
// 既存の署名・再送を再現できるよう、旧基準のコンパイルは変更しない。
export function fixedExercisePolicy(raw) {
  const policy = validateAssessmentPolicy(raw);
  if (!policy.ranges.length || policy.codeRules) return policy;
  policy.codeRules = { version: 2, previousHash: policy.policyHash };
  policy.policyHash = policyDigest(policy);
  return policy;
}

// 採点範囲を切り出した後に使用する。文字列の中の # や改行は残し、
// 保存・実行・署名用のコードには手を加えない。
function withoutPythonComments(source) {
  let delimiter = '';
  const lines = [];
  for (const line of source.split(/\r\n?|\n/)) {
    let end = line.length;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (delimiter) {
        if (ch === '\\') {
          if (++i === line.length) break;
        } else if (line.startsWith(delimiter, i)) {
          i += delimiter.length - 1;
          delimiter = '';
        }
      } else if (ch === '#') {
        end = i;
        break;
      } else if (ch === '"' || ch === "'") {
        delimiter = line.startsWith(ch.repeat(3), i) ? ch.repeat(3) : ch;
        i += delimiter.length - 1;
      }
    }
    const code = delimiter ? line : line.slice(0, end).trimEnd();
    if (code || delimiter) lines.push(code);
    if (delimiter.length === 1 && !line.endsWith('\\')) delimiter = '';
  }
  return lines.join('\n');
}

// 同じ問題の旧答案は保存時の基準で再現する。新しい基準は配付した設定だけに適用する。
const assessmentRefinements = new Set(['arithmetic', 'logical', 'remainder', 'divisor', 'guess',
  'iteration', 'displayLoop', 'sequence', 'bounds', 'curve', 'axis', 'firstYear',
  'exchange', 'predicate', 'count', 'index', 'interest', 'growth', 'means', 'volume', 'walk', 'endpoints']);

export function refineAssessmentPolicy(raw, settings) {
  const policy = validateAssessmentPolicy(raw);
  need(!policy.review, '変更済みの判定基準です。');
  policy.review = { ...settings, previousHash: policy.policyHash };
  policy.policyHash = policyDigest(policy);
  return validateAssessmentPolicy(policy);
}

// 識別子の変更は採点区間内の一つの束縛に限定し、文字列・コメント・属性は触らない。
function boundName(source, pattern, canonical) {
  const masked = maskPythonStringsAndComments(source);
  const bindings = [...masked.matchAll(pattern)];
  if (!bindings.length || bindings.some(m => m[1] !== bindings[0][1])) return source;
  const name = bindings[0][1];
  if (name === canonical) return source;
  const words = [...masked.matchAll(/[_\p{ID_Start}][_\p{ID_Continue}]*/gu)];
  if (words.some(([word]) => word === canonical)) return source;
  let result = '', start = 0;
  for (const {0: word, index} of words) {
    if (word !== name || masked[index-1] === '.') continue;
    result += source.slice(start,index) + canonical;
    start = index + word.length;
  }
  return result + source.slice(start);
}

function equivalentSource(rule, source, index) {
  switch (rule) {
    case 'iteration':
    case 'displayLoop':
      if (rule === 'displayLoop' && index !== 1) return source;
      return boundName(source, /^\s*for\s+([_\p{ID_Start}][_\p{ID_Continue}]*)\s+in\s+range\s*\(/gmu, 'i');
    case 'guess':
      return boundName(source, /^\s*([_\p{ID_Start}][_\p{ID_Continue}]*)\s*=\s*int\s*\(\s*input\s*\(/gmu, 'guess');
    case 'divisor':
      return boundName(source, /^\s*([_\p{ID_Start}][_\p{ID_Continue}]*)\s*=\s*2[ \t]*$/gmu, 'i');
    case 'remainder': {
      const code = boundName(source, /^\s*([_\p{ID_Start}][_\p{ID_Continue}]*)\s*=\s*a\s*%\s*b[ \t]*$/gmu, 'r');
      return code.replace(/^([ \t]*)a *, *b *= *b *, *a *% *b *$/gm, '$1r=a%b\n$1a=b\n$1b=r');
    }
    case 'logical':
      return source.replace(/^([ \t]*while\s+)([^\n:]+):/gm, (_, prefix, condition) =>
        prefix + condition.replace(/\(\s*(\w+\s*%\s*\d+\s*(?:==|!=)\s*\d+)\s*\)/g, '$1') + ':');
    case 'bounds':
      return source.replace(/^([ \t]*)left *, *right *= *0 *, *n *- *1 *$/gm, '$1left=0\n$1right=n-1');
    case 'sequence': {
      const loop = /^\s*for\s+([_\p{ID_Start}][_\p{ID_Continue}]*)\s+in\s+numbers\s*:/gmu;
      const code = boundName(source, loop, 'element');
      return code.replace(/^([ \t]*)for +element +in +numbers *:\n([ \t]+)((?:sum|total) *(?:\+=|= *(?:sum|total) *\+) *)element *$/gm,
        '$1for i in range(n):\n$2$3numbers[i]');
    }
    default: return source;
  }
}

function alternateAssignment(review, source, id) {
  if (!review?.alternatives || id !== review.check) return false;
  const name = review.rule === 'curve' ? 'y' : 'x';
  const lines = maskPythonStringsAndComments(source).split('\n').map(line => line.trim().match(/^([xy])\s*=(?!=)(.+)$/))
    .filter(m => m && m[1] === name);
  return lines.length === 1 && review.alternatives.includes(assessmentCodeHash(H.stripOuterParens_(lines[0][2].replace(/\s/g,''))));
}

function singleYear(review, stdout) {
  const text = stdout?.trim();
  if (!text || /[\r\n]/.test(text)) return false;
  const match = text.match(/^[^0-9]*?([0-9]+)\s*(?:年(?:後|目)?)?(?:です)?[。！!]?\s*$/);
  return !!match && review.alternatives.includes(assessmentCodeHash(match[1]));
}

export function evaluateAssessment(rawPolicy,input) {
  const policy=validateAssessmentPolicy(rawPolicy);need(plain(input)&&plain(input.run),'実行記録を確認してください。');
  const code=boundedText(input.code),codeHash=assessmentCodeHash(code),run=input.run;
  need(['success','error','stopped','not_run','environment_error'].includes(run.outcome)&&typeof run.truncated==='boolean','実行状態を確認してください。');boundedText(run.outputText??'',100000);
  const usable=['success','error'].includes(run.outcome)&&!run.truncated&&run.codeHash===codeHash, diagnostics=[], statuses=new Map();let parts;
  try{parts=extractRanges(code,policy.ranges);}catch(error){if(!error.message.endsWith('markers_invalid'))throw error;diagnostics.push('markers_invalid');}
  const completed = usable && run.outcome === 'success' && typeof run.stdout === 'string' ? run : {};
  if(!usable)diagnostics.push(run.codeHash&&run.codeHash!==codeHash?'stale_output':'output_unavailable');
  const work = new Map(), emptyRanges = [];
  for(const [index,range] of policy.ranges.entries()) {
    const original = parts?.[index] ?? '';
    const rawSource = policy.codeRules ? withoutPythonComments(original) : original;
    if (policy.codeRules && !rawSource.trim()) emptyRanges.push(range);
    const answer = range.work && answerWork(rawSource, range.work);
    if (answer) work.set(range, answer);
    const source = answer ? answer.code : rawSource;
    // 新版の出力判定の有無は設問定義で固定する。乱数を使う旧版の再送だけ従来の判定を行う。
    const random = !policy.codeRules && /\bimport\s+random\b|\brandom\./i.test(source), output = usable ? run.outputText ?? '' : '';
    const revised = equivalentSource(policy.review?.rule, source, index);
    const enoughLines = !answer && !!parts && revised.split('\n').filter(line => line.trim()).length >= range.minLines;
    statuses.set(range.lineId, { passed:enoughLines, eligible:true });
    const codeConditions=range.conditions.filter(c=>c.target==='code'),outputConditions=range.conditions.filter(c=>c.target==='output');
    const codeHit=matcher(source,allFeatures(codeConditions),{},policy.codeRules),outputHit=matcher(H.normalizeKeywordWhitespace_(output),allFeatures(outputConditions),completed);
    const alternative = revised !== source && matcher(revised, allFeatures(codeConditions), {}, policy.codeRules);
    for (const condition of range.conditions) {
      const { id, target } = condition;
      const eligible = !(target === 'output' && random);
      let passed = conditionPass(condition, target === 'output' ? outputHit : codeHit);
      if (!passed && target === 'code') {
        passed = !!(alternative && conditionPass(condition, alternative)) || alternateAssignment(policy.review, source, id);
      }
      if (policy.review?.rule === 'firstYear' && id === policy.review.check) {
        passed = singleYear(policy.review, completed.stdout);
      }
      statuses.set(id, {passed:eligible ? !!parts && passed : null, eligible});
    }
  }
  let passed;
  if (policy.study) {
    const evidence = input.evidence ?? {runs:[]};
    passed = passedStudyCases(policy.study, evidence);
    if (policy.review?.rule === 'exchange') {
      passed = passedStudyCases(policy.study, {runs:evidence.runs.filter(run =>
        run.lines.length === 2 && run.lines.every(line => /\d\s+\d/.test(line)))});
    }
    if (policy.review?.rule === 'index' && studySource(code, false) === null) passed.clear();
    for (const rule of policy.study.credit) {
      const matched = rule.mode === 'any-output' ? rule.cases.some(id => passed.has(id)) :
        rule.cases.every(id => passed.has(id));
      const previous = rule.mode === 'all-alternative' && statuses.get(rule.id)?.passed;
      statuses.set(rule.id, {passed: !!parts && (matched || !!previous), eligible:true});
    }
  }
  for (const range of emptyRanges) {
    for (const id of [range.lineId, ...range.conditions.map(c => c.id)]) {
      statuses.set(id, {passed:false, eligible:true});
    }
  }
  for (const [range, answer] of work) {
    if (!answer.attempted) {
      for (const { id } of range.conditions) statuses.set(id, { passed:false, eligible:true });
    }
    const passed = answer.complete && range.work.requires.every(id => statuses.get(id).passed);
    statuses.set(range.lineId, { passed, eligible:true });
  }
  if (policy.integerExpression) {
    const results = checkIntegerExpression(policy.integerExpression, code, completed, policy.review?.rule === 'arithmetic');
    policy.checks.forEach(({id}, index) => statuses.set(id, { passed:results[index], eligible:true }));
    if (!answerLines(code).length) diagnostics.push('answer_empty');
  }
  applyMeasuredGoal(policy, completed, passed, statuses);
  const emptyStudy = !policy.ranges.length && policy.study && (!answerLines(code).length || isStudyStarter(policy.study, code, policy.questionId));
  if (emptyStudy || parts && work.size > 0 && work.size === policy.ranges.length &&
      ![...work.values()].some(answer => answer.attempted)) {
    if (emptyStudy) for (const check of policy.checks) statuses.set(check.id, {passed:false,eligible:true});
    diagnostics.push('answer_empty');
  }
  const checks=policy.checks.map(check=>({id:check.id,passed:statuses.get(check.id).passed,points:check.points,eligible:statuses.get(check.id).eligible}));
  const total=checks.reduce((sum,check)=>sum+(check.eligible?check.points:0),0),earned=checks.reduce((sum,check)=>sum+(check.eligible&&check.passed?check.points:0),0);
  const stars=policy.checks.filter(check=>check.kind==='code'),starEarned=stars.filter(check=>statuses.get(check.id).passed).length;
  return {schema:1,engineVersion:policy.engineVersion,rubricVersion:policy.rubricVersion,policyHash:policy.policyHash,questionId:policy.questionId,version:policy.version,
    codeHash,evidenceHash:assessmentEvidenceHash(input),score:total?earned/total:0,earned,total,checks,diagnostics,starEarned,starTotal:stars.length};
}
