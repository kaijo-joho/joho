const assert = require('node:assert/strict');
const test = require('node:test');

let steps, core, practice, standalone, final;
test.before(async () => {
  [steps, core, { htmlPracticeGuide: practice }, { draftGuides: { htmleditor: standalone } }, { htmlFinalGuide: final }] = await Promise.all([
    import('../../../help-desk/preview/guide-steps.mjs'),
    import('../../../help-desk/preview/core.mjs'),
    import('../../../help-desk/preview/html-practice-guide.mjs'),
    import('../../../help-desk/preview/draft-guides.mjs'),
    import('../../../help-desk/preview/html-final-guide.mjs'),
  ]);
});

test('opening a file advances through the picker, the file and the editor', () => {
  for (const guide of [practice, standalone]) {
    const plan = steps.procedurePlan(guide, 'op-open');
    let progress = steps.startProcedure();
    for (const [text, answer] of [['［開く］を押します', '開いた'], ['HTML・CSSファイルを選びます', '選べた'], ['コードが編集欄に表示', '表示された']]) {
      const message = steps.procedureMessage(plan, progress);
      assert.ok(message.instruction.includes(text));
      assert.equal(message.options.find(item => item.action === 'next').label, answer);
      progress = steps.answerProcedure(plan, progress, 'next');
    }
    assert.equal(progress.branch, 'solved');
    assert.deepEqual(progress.history.map(row => row.answer), ['開いた', '選べた', '表示された']);
  }
});

test('blocked, uncertain and missing answers show distinct advice without skipping a step', () => {
  const plan = steps.procedurePlan(practice, 'op-open');
  const start = steps.startProcedure();
  const blocked = steps.answerProcedure(plan, start, 'blocked');
  const uncertain = steps.answerProcedure(plan, start, 'unknown');
  assert.equal(blocked.step, 0);
  assert.equal(uncertain.step, 0);
  assert.match(steps.procedureMessage(plan, blocked).instruction, /未保存.*⌘O/);
  assert.match(steps.procedureMessage(plan, uncertain).instruction, /ファイル一覧/);
  const picking = steps.answerProcedure(plan, blocked, 'next');
  const missing = steps.answerProcedure(plan, picking, 'missing');
  assert.equal(missing.step, 1);
  assert.match(steps.procedureMessage(plan, missing).instruction, /別の場所からファイルを開く/);
  assert.equal(steps.answerProcedure(plan, missing, 'retry').step, 1);
  assert.equal(steps.answerProcedure(plan, missing, 'next').step, 2);
  assert.equal(steps.answerProcedure(plan, missing, 'consult').history.at(-1).answer, 'まだ見つからない');
});

test('changing a recovery answer restores its choices and removes later answers', () => {
  const plan = steps.procedurePlan(practice, 'op-open');
  const progress = ['blocked', 'next', 'missing', 'consult'].reduce((state, action) =>
    steps.answerProcedure(plan, state, action), steps.startProcedure());
  assert.equal(progress.branch, 'consult');
  const previous = steps.revisitProcedure(progress, 1);
  assert.equal(previous.step, 0);
  assert.equal(previous.branch, 'blocked');
  assert.deepEqual(previous.history.map(row => row.answer), ['開けない']);
  assert.deepEqual(steps.procedureMessage(plan, previous).options.map(item => item.label), ['開いた', 'まだ開けない']);
});

test('other operations show the published instructions in order and verify the expected result', () => {
  const operation = final.operations['op-final-save'];
  const plan = steps.procedurePlan(final, 'op-final-save');
  assert.deepEqual(plan.map(row => row.instruction), [...operation.steps, operation.expected]);
  const start = steps.startProcedure();
  const first = steps.procedureMessage(plan, start);
  assert.deepEqual(first.options.map(item => item.label), ['できた', 'できない', 'わからない']);
  const last = plan.reduce(progress => steps.answerProcedure(plan, progress, 'next'), start);
  assert.equal(last.branch, 'solved');
  assert.equal(last.history.at(-1).answer, '確認できた');
});

test('procedural answers are omitted from the existing consultation handoff', () => {
  const flow = core.choose(practice, core.startFlow(practice, 'htmleditor', 'tr-start'), 'shown');
  const plan = steps.procedurePlan(practice, flow.guideId);
  const progress = ['blocked', 'consult'].reduce((state, action) => steps.answerProcedure(plan, state, action), steps.startProcedure());
  const handoff = core.makeHandoff(practice, { ...flow, procedure: progress }, ['htmleditor']);
  assert.equal(handoff.viewed_item_id, 'op-open');
  assert.deepEqual(handoff.answers, [{ item_id: 'tr-start', choice_id: 'shown' }]);
  assert.deepEqual(handoff, core.makeHandoff(practice, flow, ['htmleditor']));
});
