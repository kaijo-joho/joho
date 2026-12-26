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
    return rows.some(row => row === target || row.startsWith(target + '#'));
  });
}

function matchesPiEstimates(rows) {
  const counts = [100, 1000, 10000];
  const numeric = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;
  return rows.length === counts.length && counts.every((count, index) => {
    const parts = /^(\d+) \[([^\]]+)\] (\S+)$/.exec(rows[index]);
    if (!parts || Number(parts[1]) !== count || !numeric.test(parts[3])) return false;
    const estimates = parts[2].split(',').map(value => value.trim());
    if (estimates.length !== 3 || !estimates.every(value => numeric.test(value))) return false;
    const values = estimates.map(Number);
    const validSamples = values.every(value => {
      const hits = value * count / 4;
      return value <= 4 && Math.abs(hits - Math.round(hits)) < 1e-8;
    });
    const spread = Math.max(...values) - Math.min(...values);
    return validSamples && Math.abs(spread - Number(parts[3])) <= 0.0000501;
  });
}

export function matchesPracticeStep(step, result) {
  if (result.outcome !== 'success' || result.truncated) return false;
  const inputs = step.inputs ?? [];
  if (inputs.length !== result.inputs.length ||
      !inputs.every((value, index) => !result.inputs[index].eof && result.inputs[index].value === value)) return false;
  if (step.codeLines && !matchesCode(result.code, step.codeLines)) return false;
  const actual = outputLines(result.programStdout);
  if (step.statistic === 'pi-estimates') return matchesPiEstimates(actual);
  const expected = outputLines(step.output);
  const lines = step.tail ? actual.slice(-expected.length) : step.head ? actual.slice(0, expected.length) : actual;
  return lines.length === expected.length && expected.every((text, index) => lines[index] === text);
}
