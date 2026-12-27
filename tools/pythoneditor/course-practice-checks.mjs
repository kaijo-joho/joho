// 公開ページでは固定。URLやブラウザの保存内容からは変更しない。
export const allowCheckPreview = false;

export function bindCheckKeys(practiceTabs) {
  practiceTabs.addEventListener('keydown', event => {
    const tabs = [...practiceTabs.querySelectorAll('button:not(:disabled)')];
    const current = tabs.indexOf(event.target), last = tabs.length - 1;
    const next = { ArrowLeft: current === 0 ? last : current - 1, ArrowRight: current === last ? 0 : current + 1,
      Home: 0, End: last }[event.key];
    if (current < 0 || !Number.isInteger(next)) return;
    event.preventDefault();
    for (const tab of tabs) tab.tabIndex = tab === tabs[next] ? 0 : -1;
    tabs[next].focus();
  });
  practiceTabs.addEventListener('focusout', event => {
    if (practiceTabs.contains(event.relatedTarget)) return;
    for (const tab of practiceTabs.children) tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
  });
}

const isText = value => typeof value === 'string' && value.length > 0;

function validOutputQuestion(question) {
  return isText(question?.prompt) && isText(question.explanation) && Array.isArray(question.choices) &&
    question.choices.length >= 2 && question.choices.length <= 5 && question.choices.every(isText) &&
    new Set(question.choices).size === question.choices.length && question.choices.includes(question.answer);
}

export function practiceQuestions(item) {
  const questions = item.questions;
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 12) return [];
  return questions.every(validOutputQuestion) ? questions : [];
}

export function practiceSteps(item) {
  const steps = item.steps;
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 12) return [];
  return steps.every(step => isText(step?.label) &&
    (step.statistic === undefined ? isText(step.output) : step.output === undefined && step.statistic === 'pi-estimates') &&
    (step.tail === undefined || step.tail === true && step.statistic === undefined) &&
    (step.head === undefined || step.head === true && step.tail === undefined && step.statistic === undefined) &&
    (step.inputs === undefined || Array.isArray(step.inputs) && step.inputs.every(input => typeof input === 'string')) &&
    (step.codeLines === undefined || Array.isArray(step.codeLines) && step.codeLines.every(isText))) ? steps : [];
}

function outputLines(text) {
  return text.trim().split(/\r?\n/).map(line => line.trim().replace(/[ \t]+/g, ' '));
}

const compactLine = line => line.replace(/[ \t]/g, '');

function matchesCode(code, expected) {
  const rows = code.split(/\r?\n/).map(compactLine);
  return expected.every(line => {
    const target = compactLine(line);
    // 配列と早期終了の設定を重ね書きしたときは、最初の設定だけで確認済みにしない。
    const setting = /^(a=\[|early=)/.exec(target);
    if (setting && rows.filter(row => row.startsWith(setting[1])).length !== 1) return false;
    return rows.some(row => row === target || row.startsWith(target + '#'));
  });
}

export const piSampleCounts = Object.freeze([100, 1000, 10000]);

// 判定と「まとめ」で、実行時の表示値を共通の形式で取り出す。
export function piEstimateRows(output) {
  const rows = outputLines(output);
  if (rows.length !== piSampleCounts.length) return;
  const samples = [];
  const numeric = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;
  for (const [index, count] of piSampleCounts.entries()) {
    const parts = /^(\d+) \[([^\]]+)\] (\S+)$/.exec(rows[index]);
    if (!parts || Number(parts[1]) !== count || !numeric.test(parts[3])) return;
    const estimates = parts[2].split(',').map(value => value.trim());
    if (estimates.length !== 3 || !estimates.every(value => numeric.test(value))) return;
    const values = estimates.map(Number);
    const validSamples = values.every(value => {
      const hits = value * count / 4;
      return value <= 4 && Math.abs(hits - Math.round(hits)) < 1e-8;
    });
    const spread = Math.max(...values) - Math.min(...values);
    if (!validSamples || Math.abs(spread - Number(parts[3])) > 0.0000501) return;
    samples.push({ count, estimates, spread: parts[3] });
  }
  return samples;
}

// 「文字列の一致」では引用符の中の半角スペースも検証の対象。
function matchesWordComparison(step, result) {
  const rows = result.code.split(/\r?\n/).map(row => row.trim()).filter(row => row && !row.startsWith('#'));
  const value = /^word\s*=\s*(["'])([^"']*)\1\s*(?:#.*)?$/.exec(rows[0]);
  const comparison = /^if\s+word\s*(==|!=)\s*(["'])blue\2\s*:\s*(?:#.*)?$/.exec(rows[2]);
  return value?.[2] === step.word && comparison?.[1] === step.operator &&
    result.programStdout.replace(/\r\n/g, '\n').trimEnd() === step.output;
}

export function matchesPracticeStep(step, result) {
  if (result.outcome !== 'success' || result.truncated) return false;
  const inputs = step.inputs ?? [];
  if (inputs.length !== result.inputs.length ||
      !inputs.every((value, index) => !result.inputs[index].eof && result.inputs[index].value === value)) return false;
  if (step.word !== undefined) return matchesWordComparison(step, result);
  if (step.codeLines && !matchesCode(result.code, step.codeLines)) return false;
  if (step.statistic === 'pi-estimates') return !!piEstimateRows(result.programStdout);
  const actual = outputLines(result.programStdout);
  const expected = outputLines(step.output);
  const lines = step.tail ? actual.slice(-expected.length) : step.head ? actual.slice(0, expected.length) : actual;
  return lines.length === expected.length && expected.every((text, index) => lines[index] === text);
}
