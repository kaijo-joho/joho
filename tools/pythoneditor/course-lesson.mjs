import { questionKey } from './core.mjs';
import { lessonCode, renderLessonBlocks } from './py21-lesson.mjs?v=20261219-py43-reviewed1';
import { reviseCourseLesson } from './course-lesson-revisions.mjs?v=20261220-py11-13-reviewed1';

const py22Examples = new Map([
  ['while文の例（ループ変数）', 'loop-counter'],
  ['while文の例（繰り返し条件①）', 'loop-condition-1'],
  ['while文の例（繰り返し条件②）', 'loop-condition-2']
]);
const practiceBlock = 'pre.python:not(.example, .error)';
const outputBlock = 'pre.result, div.result';

function hashText(text) {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function splitNodes(nodes, headingSelector) {
  const parts = [{ heading: null, blocks: [] }];
  for (const node of nodes) {
    if (node.nodeType === 1 && node.matches(headingSelector)) parts.push({ heading: node, blocks: [] });
    else if (node.nodeType === 1 || node.textContent.trim()) parts.at(-1).blocks.push(node);
  }
  return parts.filter(part => part.blocks.length);
}

function readOnlyCode(block, code) {
  return block.classList.contains('error') || /^\s*(?:!|%|>>>)/m.test(code) ||
    /\bgoogle\.colab\b/.test(code);
}

function normalizeExample(code) {
  // コメントは判定から外す。引用符内の # や字下げはそのまま扱う。
  const stringsAndComments = /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g;
  return code.replace(stringsAndComments, token => token.startsWith('#') ? '' : token)
    .split(/\r?\n/).map(line => line.trimEnd()).filter(line => line.trim()).join('\n');
}

export function matchesCourseExample(step, code) {
  if (!step?.modelCode) return false;
  const normalized = normalizeExample(code);
  return normalized === normalizeExample(step.modelCode) ||
    !!step.legacyModelCode && normalized === normalizeExample(step.legacyModelCode);
}

export function matchesCourseExampleRun(step, code, result) {
  if (result.truncated || !matchesCourseExample(step, code)) return false;
  const expected = step.expectedException;
  if (!expected) return result.outcome === 'success' &&
    (step.expectedStdout === undefined || result.programStdout?.trimEnd() === step.expectedStdout);
  return result.outcome === 'error' && result.diagnostics?.name === expected.name &&
    result.diagnostics?.message === expected.message;
}

export async function loadCourseLesson(unit) {
  const sourceURL = new URL('../../' + unit.lesson, import.meta.url);
  const response = await fetch(sourceURL, {
    cache: 'no-cache', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  if (!response.ok || !globalThis.DOMPurify) throw new Error('公開教材を読み込めませんでした。');
  const source = document.createElement('template');
  source.innerHTML = await response.text();
  // py12のprint練習は、直前の見本と同じ変数を各ステップで使う。
  const printVariables = unit.id === 'py12'
    ? lessonCode(source.content.querySelector('pre.python[data-title="１行ずつ表示"] > code'))
      .split(/\n(?=[ \t]*print[ \t]*\()/, 1)[0].trimEnd()
    : '';
  const setId = 'demo-' + unit.id;
  const questions = [], steps = new Map(), groups = [];
  const usedIds = new Set();
  for (const article of source.content.querySelectorAll('section > article')) {
    const groupHeading = article.querySelector(':scope > h2, :scope > .article_header > h2');
    const group = { title: groupHeading?.textContent.trim() || '実習の前に', ids: [] };
    const sectionNodes = [...article.childNodes].filter(node => node !== groupHeading && !node.contains(groupHeading));
    for (const { heading, blocks } of splitNodes(sectionNodes, 'h3')) {
      const headingText = heading?.textContent.trim() || group.title;
      const candidates = blocks.filter((node, index) => {
        if (node.nodeType !== 1 || !node.matches(practiceBlock)) return false;
        const code = lessonCode(node.querySelector('code'));
        return code && !readOnlyCode(node, code) &&
          (node.dataset.title || (blocks[index + 1]?.nodeType === 1 && blocks[index + 1].matches(outputBlock)));
      });
      const parts = candidates.length <= 1 ? [{ blocks, sample: candidates[0] }] : candidates.map((sample, index) => ({
        sample, blocks: blocks.slice(index ? blocks.indexOf(sample) : 0, index + 1 < candidates.length ? blocks.indexOf(candidates[index + 1]) : blocks.length)
      }));
      for (const [index, part] of parts.entries()) {
        const interactive = part.blocks.find(node => node.nodeType === 1 &&
          (node.matches('.demo, [data-sort-flowchart-demo]') || node.querySelector('button, input, iframe')));

        const sample = part.sample;
        const modelCode = sample ? lessonCode(sample.querySelector('code')) : '';
        const title = (parts.length > 1
          ? sample.dataset.title || headingText + ' ' + (index + 1)
          : headingText).slice(0, 160);
        const oldId = unit.id === 'py22' && parts.length === 1 ? py22Examples.get(headingText) : undefined;
        const signature = hashText(JSON.stringify([group.title, headingText, title, index]));
        let id = oldId || 'step-' + signature;
        for (let suffix = 2; usedIds.has(id); suffix++) id = 'step-' + signature + '-' + suffix;
        usedIds.add(id);
        const usesPrintVariables = sample && (sample.dataset.title === '同じ行に複数の変数を表示' ||
          heading?.id === 'print_end' || heading?.id === 'print_sep');
        const question = {
          questionId: setId + '-' + id,
          version: setId + '-v1',
          title, kind: sample ? 'code' : 'explanation', templateCode: '',
          setupCode: usesPrintVariables ? printVariables : '',
          prompt: sample ? '見本を入力して実行し、出力を確かめましょう。' : ''
        };
        const url = new URL(sourceURL);
        url.hash = interactive?.id || groupHeading?.id || groupHeading?.querySelector('[id]')?.id || '';
        steps.set(questionKey(question), { question, modelCode, url, sample, interactive, blocks: part.blocks });
        group.ids.push(question.questionId);
        questions.push(question);
      }
    }
    if (group.ids.length) groups.push(group);
  }
  if (!questions.length) throw new Error('公開教材の構成を確認できませんでした。');
  reviseCourseLesson(unit.id, steps);
  return {
    set: { setId, title: unit.title, questions },
    step: q => q ? steps.get(questionKey(q)) : undefined,
    groups,
    material: q => {
      const step = steps.get(questionKey(q));
      const fragment = renderLessonBlocks(step.blocks.filter(node => node !== step.interactive), sourceURL);
      if (step.interactive) {
        const link = document.createElement('a');
        link.href = step.url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = step.interactiveLinkText ?? '元の教材でデモを操作する';
        const paragraph = document.createElement('p');
        paragraph.append(link);
        fragment.append(paragraph);
      }
      return fragment;
    }
  };
}
