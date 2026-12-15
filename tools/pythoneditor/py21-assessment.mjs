import { assessmentCanonical, assessmentCodeHash, assessmentEvidenceHash } from './local-assessment.mjs?v=20261017-local-assessment1';

export const PY21_VERSION = 'py21-pilot-v1';
export const PY21_ENGINE = 'python-py21-cases-v1';
export const PY21_SET_IDS = ['py21nb', 'py21a', 'py21b'];
const digest = /^[a-f0-9]{64}$/;
const testId = /^[a-z][a-z0-9-]{0,63}$/;
const variableName = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const literal = /^(?:[+-]?\d+|True|False)$/;
const keywords = ['logic', '<', '>', '%', 'if', 'and', 'or', 'not', 'elif'];

function onlyFields(value, names) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(name => names.includes(name));
}

function validDigests(value) {
  const values = Array.isArray(value) ? value : [value];
  return values.length > 0 && values.length <= 16 && values.every(hash => typeof hash === 'string' && digest.test(hash));
}

function validOpponent(spec, ids) {
  if (!onlyFields(spec, ['capture', 'scan', 'result', 'values', 'firstInput', 'cells']) ||
      typeof spec.capture !== 'string' || !spec.capture.length || spec.capture.length > 180 ||
      !['text', 'last-line-match'].includes(spec.scan) || !['line', 'phrase'].includes(spec.result) ||
      !Number.isSafeInteger(spec.firstInput) || !Array.isArray(spec.values) || spec.values.length < 1 || spec.values.length > 12 ||
      !spec.values.every(value => typeof value === 'string' && value.length > 0 && value.length <= 30) ||
      new Set(spec.values).size !== spec.values.length || !Array.isArray(spec.cells) || spec.cells.length < 1 || spec.cells.length > 12)
    return false;
  try { new RegExp(spec.capture, 'u'); } catch { return false; }
  return spec.cells.every(row => Array.isArray(row) && row.length === spec.values.length &&
    row.every(cell => onlyFields(cell, ['id', 'output']) && ids.has(cell.id) && validDigests(cell.output)));
}

function validPy21Rule(rule) {
  if (!onlyFields(rule, ['required', 'keyword', 'cases', 'distinctOutputs', 'opponent']) ||
      typeof rule.required !== 'boolean' || rule.keyword != null && !keywords.includes(rule.keyword) ||
      !Array.isArray(rule.cases) || rule.cases.length < 1 || rule.cases.length > 16 ||
      rule.distinctOutputs !== undefined && rule.opponent !== undefined) return false;
  const ids = new Set();
  for (const test of rule.cases) {
    if (!onlyFields(test, ['id', 'label', 'input', 'variables', 'output']) ||
        typeof test.id !== 'string' || !testId.test(test.id) || ids.has(test.id) ||
        typeof test.label !== 'string' || !test.label.length || test.label.length > 200 ||
        test.input !== undefined && !Number.isSafeInteger(test.input) ||
        test.variables !== undefined && (!test.variables || typeof test.variables !== 'object' || Array.isArray(test.variables) ||
          Object.entries(test.variables).some(([name, value]) => !variableName.test(name) || typeof value !== 'string' || !literal.test(value))) ||
        (rule.distinctOutputs !== undefined || rule.opponent !== undefined ? test.output !== undefined : !validDigests(test.output))) return false;
    ids.add(test.id);
  }
  if (rule.distinctOutputs !== undefined) return Array.isArray(rule.distinctOutputs) && validDigests(rule.distinctOutputs);
  if (rule.opponent !== undefined) return validOpponent(rule.opponent, ids);
  return true;
}

export function outputHash(value) {
  return assessmentCodeHash(String(value).normalize('NFKC').replace(/[\s,、。．]/gu, ''));
}

function literalAssignment(code, name) {
  const pattern = new RegExp('^(' + name + '[\\t ]*=[\\t ]*)([+-]?\\d+|True|False)(?=[\\t ]*(?:[;#]|\\r?$))', 'm');
  return pattern.exec(code);
}

export function variantCode(code, cases) {
  const names = new Set(cases.flatMap(test => Object.keys(test.variables || {})));
  for (const name of names) {
    const assigned = literalAssignment(code, name);
    if (assigned) {
      const start = assigned.index + assigned[1].length;
      code = code.slice(0, start) + '<値>' + code.slice(start + assigned[2].length);
    }
  }
  return code;
}

function logicMatches(code, keyword) {
  if (!keyword) return true;
  const stripped = code.replace(/#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '');
  if (keyword === 'logic') return /\b(?:and|or|not)\b/.test(stripped);
  return /^[<>%]$/.test(keyword) ? stripped.includes(keyword) : new RegExp('\\b' + keyword + '\\b').test(stripped);
}

function lastLine(trial) {
  return trial.stdout.trim().split(/\r?\n/).pop().trim();
}

function integerInput(trial) {
  const input = trial.inputs?.[0];
  const value = input?.value?.normalize('NFKC').trim();
  return !input?.eof && /^[-+]?\d+$/.test(value || '') && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}

function classifiedOutcome(trial, spec, pattern) {
  const player = integerInput(trial);
  if (player === null) return null;
  const stdout = trial.stdout.normalize('NFKC').trim();
  const search = spec.scan === 'text' ? [stdout] : stdout.split(/\r?\n/).slice(0, -1).reverse();
  const match = search.map(line => pattern.exec(line.trim())).find(Boolean);
  const cell = spec.cells[player - spec.firstInput]?.[spec.values.indexOf(match?.[1])];
  if (!cell) return null;
  const last = lastLine(trial);
  const hash = spec.result === 'phrase'
    ? assessmentCodeHash(last.normalize('NFKC').split(/[。!]/u, 1)[0].replace(/\s/gu, ''))
    : outputHash(last);
  return [cell.output].flat().includes(hash) ? cell.id : null;
}

export function progressForPy21(q, journal, code, rule) {
  if (!rule) return null;
  const program = typeof code === 'string' ? variantCode(code, rule.cases) : null;
  const trials = (journal?.trials || []).filter(trial =>
    trial.source.questionId === q.questionId && trial.source.version === q.version &&
    trial.outcome === 'success' && !trial.truncated && (program === null || program === variantCode(trial.code, rule.cases)));
  const opponent = rule.opponent, distinct = rule.distinctOutputs;
  const pattern = opponent && new RegExp(opponent.capture, 'u');
  const categories = opponent && new Set(trials.map(trial => classifiedOutcome(trial, opponent, pattern)));
  const drawings = distinct ? new Set(trials.map(trial => outputHash(lastLine(trial))).filter(hash => distinct.includes(hash))).size : 0;
  const cases = rule.cases.map((test, index) => {
    const matching = trials.filter(trial => (test.input === undefined || test.input === integerInput(trial)) &&
      Object.entries(test.variables || {}).every(([name, value]) => literalAssignment(trial.code, name)?.[2] === value));
    const passed = distinct ? drawings > index
      : categories ? categories.has(test.id)
      : matching.some(trial => [test.output].flat().includes(outputHash(lastLine(trial))) && logicMatches(trial.code, rule.keyword));
    return { id: test.id, label: test.label, passed, attempted: passed || (!distinct && !opponent && matching.length > 0) };
  });
  const confirmed = cases.filter(test => test.passed).length;
  return { cases, confirmed, total: cases.length, cleared: confirmed === cases.length, required: rule.required };
}

export function policyForPy21(q, rule) {
  if (!rule || q?.version !== PY21_VERSION || !/^py21[ab]_[0-9]+-[0-9]+$/.test(q.questionId)) return null;
  const policy = {
    schema: 1, engineVersion: PY21_ENGINE, rubricVersion: PY21_VERSION, kind: 'code',
    questionId: q.questionId, version: q.version,
    checks: rule.cases.map(test => ({ id: test.id, label: test.label, kind: 'output', points: 1 }))
  };
  return { ...policy, policyHash: assessmentCodeHash(assessmentCanonical({ policy, rule })), rule };
}

export function validatePy21Policy(raw) {
  const expected = validPy21Rule(raw?.rule) && policyForPy21(raw, raw.rule);
  if (!expected || assessmentCanonical(raw) !== assessmentCanonical(expected)) throw new Error('py21の試用判定版が一致しません。');
  return expected;
}

export function py21Evidence(q, journal, code, rule) {
  const trials = [];
  let confirmed = 0;
  for (const trial of [...journal.trials].reverse()) {
    if (trial.source.questionId !== q.questionId || trial.source.version !== q.version || trial.code !== code) continue;
    const result = progressForPy21(q, { trials: [...trials, trial] }, code, rule);
    if (result.confirmed <= confirmed) continue;
    trials.push(trial); confirmed = result.confirmed;
    if (confirmed === rule.cases.length) break;
  }
  return { schema: 1, trials: trials.reverse(), responses: {} };
}

export function evaluatePy21(policy, input) {
  const expected = validatePy21Policy(policy);
  const evidence = input.evidence;
  if (!evidence || !Array.isArray(evidence.trials) || Object.keys(evidence.responses || {}).length ||
      evidence.trials.length > expected.checks.length || evidence.trials.some(trial =>
    trial.source.questionId !== expected.questionId || trial.source.version !== expected.version || trial.code !== input.code))
    throw new Error('提出コードとpy21の試行記録が一致しません。');
  const progress = progressForPy21(expected, evidence, input.code, expected.rule);
  return {
    schema: 1, engineVersion: PY21_ENGINE, rubricVersion: expected.rubricVersion, policyHash: expected.policyHash,
    questionId: expected.questionId, version: expected.version,
    codeHash: assessmentCodeHash(input.code), evidenceHash: assessmentEvidenceHash(input),
    checks: progress.cases.map(test => ({ id: test.id, passed: test.passed, points: 1, eligible: true })),
    diagnostics: [], score: progress.confirmed / progress.total, earned: progress.confirmed, total: progress.total,
    starEarned: progress.confirmed, starTotal: progress.total
  };
}

// 同じ版の取得記録を端末間でまとめるための回答ID。
export function py21AcquisitionKey(setId) {
  if (!PY21_SET_IDS.includes(setId)) throw new Error('py21のセットIDを確認できません。');
  return PY21_VERSION + '/received-' + setId;
}
