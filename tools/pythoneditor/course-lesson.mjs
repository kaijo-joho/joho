import { questionKey } from './core.mjs';
import { exampleLayout } from './example-spacing.mjs?v=practice-input1';
import { lessonCode, renderLessonBlocks } from './py21-lesson.mjs?v=20261220-stage2';
import { typesetLessonMath } from './course-math.mjs?v=math-1227';
import { reviseCourseLesson } from './course-lesson-revisions.mjs?v=flow-sync-1228';

const py22Examples = new Map([
  ['while文の例（ループ変数）', 'loop-counter'],
  ['while文の例（繰り返し条件①）', 'loop-condition-1'],
  ['while文の例（繰り返し条件②）', 'loop-condition-2']
]);
const practiceBlock = 'pre.python:not(.example, .error)';
const outputBlock = 'pre.result, div.result';
const flowchartDemo = '[data-flowchart-demo], [data-sort-flowchart-demo]';
const arrayDemos = new Map([
  ['py41', 'linear-search'],
  ['py42', 'binary-search'],
  ['py43', 'bubble-sort'],
  ['py44', 'selection-sort'],
  ['py45', 'insertion-sort'],
  ['py46', 'quick-sort']
]);

// 旧解説へのリンク・記録を、同じ内容を扱う新しいステップに対応させる。
const integratedReadings = new Map([
  ['demo-py12-step-be4cd6c8', 'demo-py12-step-44e9820c'],
  ['demo-py12-step-c27020a6', 'demo-py12-step-b5ffb3a2'],
  ['demo-py12-step-0dcdec66', 'demo-py12-step-b5ffb3a2'],
  ['demo-py12-step-7430b6a6', 'demo-py12-step-b5ffb3a2'],
  ['demo-py13-step-7d25ea22', 'demo-py13-step-6b846db0'],
  ['demo-py13-step-e5bf5e80', 'demo-py13-step-6b846db0'],
  ['demo-py13-step-43e03884', 'demo-py13-step-91bb05a0'],
  ['demo-py25-step-8977b831', 'demo-py25-step-6e29f483'],
  ['demo-py31-step-10b970de', 'demo-py31-step-1b683054'],
  ['demo-py31-step-1b206ab2', 'demo-py31-step-c7e790e0'],
  ['demo-py32-step-9af055f4', 'demo-py32-step-25c9ff7e'],
  ['demo-py32-step-4682cb2c', 'demo-py32-step-25c9ff7e'],
  ['demo-py32-step-b5f1ac7c', 'demo-py32-step-25c9ff7e'],
  ['demo-py34-step-2959ade6', 'demo-py34-step-8f26949a'],
  ['demo-py34-step-ac692180', 'demo-py34-step-8f26949a'],
  ['demo-py41-step-e248582a', 'demo-py41-step-0a4b91da'],
  ['demo-py42-step-a83b0d6b', 'demo-py42-step-fcfbccd1'],
  ['demo-py42-step-4d3d427d', 'demo-py42-step-1a3d3073'],
  ['demo-py42-step-a01cda1e', 'demo-py42-step-70d66c0c'],
  ['demo-py43-step-5c426f39', 'demo-py43-step-d8b433e9'],
  ['demo-py43-step-d0a07263', 'demo-py43-step-882720b1'],
  ['demo-py44-step-68e65620', 'demo-py44-step-79f76620'],
  ['demo-py44-step-d5593bfe', 'demo-py44-step-f3b0f600'],
  ['demo-py45-step-c4cd70a4', 'demo-py45-step-923a37b8'],
  ['demo-py45-step-dac508a2', 'demo-py45-step-c3234404'],
  ['demo-py46-step-8feddf2f', 'demo-py46-step-dc4e1fd3'],
  ['demo-py46-step-8bd227a1', 'demo-py46-step-6c51db87'],
  ['demo-py51-step-4301ec02', 'demo-py51-step-8a6f185c'],
  ['demo-py51-step-c7109666', 'demo-py51-step-8a6f185c'],
  ['demo-py51-step-ec2d256a', 'demo-py51-step-8a6f185c'],
  ['demo-py51-step-173ea24e', 'demo-py51-step-afc1f2ea']
]);
export const courseStepId = id => integratedReadings.get(id) ?? id;

// 以前の例文は別の答案。保存・復元・★のキーを統合せず、通常の順路からだけ外す。
const referenceExamples = new Map([
  ['demo-py13-step-def03745', 'demo-py13-step-1aea858b'],
  ['demo-py13-step-1af2d450', 'demo-py13-step-deedf8ae'],
  ['demo-py13-step-1ae18b2f', 'demo-py13-step-c42301cc']
]);
export const referenceParent = id => referenceExamples.get(id);

function stepDifficulty(text) {
  if (text.includes('‡')) return 'extension';
  if (text.includes('†')) return 'applied';
  return '';
}

export function createCourseStepBadge(difficulty) {
  if (!difficulty) return null;
  const badge = document.createElement('span');
  badge.className = 'course-step-badge';
  badge.dataset.difficulty = difficulty;
  const applied = difficulty === 'applied';
  badge.textContent = applied ? '応用' : '発展';
  badge.dataset.tip = applied ? '後の単元や演習で使う内容です。' : 'さらに学びたいときに取り組む任意のステップです。';
  return badge;
}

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

export function missingCommentHint(step, code) {
  if (!step?.requiredComment || exampleLayout(code, { ignoreComments: true }).commentPositions.has(step.requiredComment)) return '';
  const where = step.requiredComment === 'inline' ? '式と同じ行の右側' : '式より前の行';
  return where + 'に半角の「#」と、計算の説明を書きましょう。';
}

export function matchesCourseExample(step, code) {
  if (!step?.modelCode) return false;
  const { key, commentPositions } = exampleLayout(code, { ignoreComments: true });
  if (step.requiredComment && !commentPositions.has(step.requiredComment)) return false;
  return [step.modelCode, step.legacyModelCode, step.previousModelCode]
    .some(example => example && key === exampleLayout(example, { ignoreComments: true }).key);
}

export function matchesCourseExampleRun(step, code, result) {
  if (result.truncated || !matchesCourseExample(step, code)) return false;
  const expected = step.expectedException;
  if (!expected) return result.outcome === 'success' &&
    (step.expectedStdout === undefined || result.programStdout?.trimEnd() === step.expectedStdout);
  return result.outcome === 'error' && result.diagnostics?.name === expected.name &&
    result.diagnostics?.message === expected.message;
}

function loadArrayDemo(type, fallback, { arrayDemoGuide, arrayDemoFallbackGuide }) {
  const host = document.createElement('div');
  host.append(fallback);
  import('./course-bubble-sort.mjs?v=sort-1227')
    .then(({ createCourseAlgorithmDemo }) => createCourseAlgorithmDemo(type))
    .then(demo => {
      host.replaceChildren(demo);
      if (arrayDemoGuide) {
        const guide = document.createElement('p');
        guide.textContent = arrayDemoGuide;
        host.prepend(guide);
      }
    })
    .catch(() => {
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      status.textContent = '棒のデモを読み込めませんでした。' + (arrayDemoFallbackGuide ?? '');
      host.prepend(status);
    });
  return host;
}

export async function loadCourseLesson(unit) {
  if (unit.id === 'py47') {
    const { createPy47Lesson } = await import('./py47-lesson.mjs?v=sort-1227');
    return createPy47Lesson(unit, renderLessonBlocks);
  }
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
      const stepHeading = heading?.textContent.trim();
      const headingText = stepHeading || group.title;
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
        const sampleTitle = parts.length > 1 ? sample.dataset.title : '';
        const title = (sampleTitle || (parts.length > 1 ? headingText + ' ' + (index + 1) : headingText)).slice(0, 160);
        const oldId = unit.id === 'py22' && parts.length === 1 ? py22Examples.get(headingText) : undefined;
        const signature = hashText(JSON.stringify([group.title, headingText, title, index]));
        let id = oldId || 'step-' + signature;
        for (let suffix = 2; usedIds.has(id); suffix++) id = 'step-' + signature + '-' + suffix;
        usedIds.add(id);
        const usesPrintVariables = sample && (sample.dataset.title === '同じ行に複数の変数を表示' ||
          heading?.id === 'print_end' || heading?.id === 'print_sep');
        // 節見出しを流用した場合だけ、保存に使うIDは維持して表示から節番号を外す。
        const stepTitle = stepHeading || sampleTitle ? title : title.replace(/^[（(]\s*[0-9０-９]+\s*[）)]\s*/, '');
        const question = {
          questionId: setId + '-' + id,
          version: setId + '-v1',
          title: stepTitle, kind: sample ? 'code' : 'explanation', templateCode: '',
          setupCode: usesPrintVariables ? printVariables : '',
          prompt: sample ? '見本を入力して実行し、出力を確かめましょう。' : ''
        };
        const url = new URL(sourceURL);
        url.hash = interactive?.id || groupHeading?.id || groupHeading?.querySelector('[id]')?.id || '';
        const difficulty = stepDifficulty(headingText + title);
        steps.set(questionKey(question), { question, modelCode, url, sample, interactive, blocks: part.blocks, difficulty });
        if (integratedReadings.has(question.questionId)) continue;
        if (!referenceParent(question.questionId)) group.ids.push(question.questionId);
        questions.push(question);
      }
    }
    if (group.ids.includes('demo-py12-step-b5ffb3a2')) group.title = '(2) 変数の名前の付け方';
    if (group.ids.length) groups.push(group);
  }
  if (!questions.length) throw new Error('公開教材の構成を確認できませんでした。');
  reviseCourseLesson(unit.id, steps);
  // 見出しの記号を使って決まった既存のIDは維持し、表示名だけを整える。
  for (const step of steps.values()) {
    if (referenceParent(step.question.questionId)) {
      step.difficulty = '';
      const note = document.createElement('p');
      note.textContent = '以前の例文練習です。ここでの練習は任意です。';
      step.blocks.unshift(note);
    } else step.difficulty = stepDifficulty(step.question.title) || step.difficulty;
    if (step.difficulty) step.question.title = step.question.title.replace(/[†‡]/g, '').trim();
  }
  const priorReadings = [...steps.values()].map(step => step.question).filter(q => integratedReadings.has(q.questionId));
  // 手順の旧IDも既読記録に残し、図のステップで改訂済みの手順を表示する。
  for (const prior of priorReadings) {
    const target = steps.get(questionKey({ ...prior, questionId: courseStepId(prior.questionId) }));
    if (!target?.interactive?.matches(flowchartDemo)) continue;
    target.procedureBlocks = steps.get(questionKey(prior)).blocks;
  }
  for (const step of steps.values()) {
    if (step.procedureBlocks) step.question.title = '手順とフローチャート';
  }
  const arrayDemoId = arrayDemos.get(unit.id);
  // 元の見出しIDで再開した場合も、導入の中で同じデモに戻る。
  const demo = arrayDemoId && [...steps.values()].find(s => s.interactive?.id === arrayDemoId);
  const introduction = demo && courseStepId(demo.question.questionId);
  let arrayDemo;
  return {
    set: { setId, title: unit.title, questions },
    priorReadings,
    step: q => q ? steps.get(questionKey(q)) : undefined,
    groups,
    material: q => {
      const step = steps.get(questionKey(q));
      const fragment = renderLessonBlocks(step.blocks.filter(node => node !== step.interactive), sourceURL);
      const widget = q.questionId === introduction ? demo : step;
      const flow = widget.interactive?.matches(flowchartDemo);
      if (step.procedureBlocks) {
        // 図と手順を対で再利用し、ステップを行き来しても強調位置と開閉状態を保つ。
        if (!step.procedureView) {
          const details = document.createElement('details');
          details.className = 'flow-procedure';
          details.open = true;
          const summary = document.createElement('summary');
          const label = document.createElement('strong');
          label.textContent = '手順';
          summary.append(label);
          details.append(summary, renderLessonBlocks(step.procedureBlocks, sourceURL));
          step.procedureView = details;
        }
        const heading = document.createElement('h4');
        heading.textContent = 'フローチャート';
        fragment.prepend(step.procedureView, heading);
      }
      if (widget.interactive || widget.studyView) {
        const link = document.createElement('a');
        link.href = widget.url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = widget.interactiveLinkText ?? (flow ? '元の教材でフローチャートを操作する' :
          widget.studyView ? '元の教材で確認する' : '元の教材でデモを操作する');
        const paragraph = document.createElement('p');
        paragraph.append(link);
        if (widget === demo) {
          if (widget !== step) {
            fragment.append(renderLessonBlocks(widget.blocks.filter(node => node !== widget.interactive), sourceURL));
          }
          arrayDemo ??= loadArrayDemo(arrayDemoId, paragraph, widget);
          fragment.append(arrayDemo);
        } else if (flow || widget.studyView) {
          if (!widget.panel) {
            const panel = document.createElement('div');
            panel.setAttribute('aria-busy', 'true');
            widget.panel = panel;
            import('./algorithm-study.mjs?v=flow-sync-1228')
              .then(({ createStudyPanel }) => createStudyPanel(flow ? 'flow' : widget.studyView, widget.interactive, widget.procedureView))
              .then(view => panel.replaceChildren(view))
              .catch(() => panel.replaceChildren('教材を読み込めませんでした。', paragraph))
              .finally(() => panel.removeAttribute('aria-busy'));
          }
          if (widget.studyView === 'counts') fragment.querySelector('p').after(widget.panel);
          else fragment.append(widget.panel);
        } else {
          fragment.append(paragraph);
        }
      }
      typesetLessonMath(fragment);
      return fragment;
    }
  };
}
