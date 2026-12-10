const assert = require('node:assert/strict');
const test = require('node:test');

let steps, core, practice, draftGuides, final;
test.before(async () => {
  [steps, core, { htmlPracticeGuide: practice }, { draftGuides }, { htmlFinalGuide: final }] = await Promise.all([
    import('../../../help-desk/preview/guide-steps.mjs'),
    import('../../../help-desk/preview/core.mjs'),
    import('../../../help-desk/preview/html-practice-guide.mjs'),
    import('../../../help-desk/preview/draft-guides.mjs'),
    import('../../../help-desk/preview/html-final-guide.mjs'),
  ]);
});

test('opening a file advances through the picker, the file and the editor', () => {
  for (const guide of [practice, draftGuides.htmleditor]) {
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

test('other apps use their own operation terms and published instructions', () => {
  const guide = draftGuides.pythoneditor;
  const operation = guide.operations['op-save-file'];
  const plan = steps.procedurePlan(guide, 'op-save-file');
  assert.deepEqual(plan.map(row => row.instruction), [...operation.steps, operation.expected]);
  const start = steps.startProcedure();
  const first = steps.procedureMessage(plan, start);
  assert.deepEqual(first.options.map(item => item.label), ['選べた', '選べない', '操作する場所が見つからない', 'わからない']);
  const missing = steps.answerProcedure(plan, start, 'missing');
  assert.equal(missing.step, 0);
  assert.match(steps.procedureMessage(plan, missing).instruction, /［ファイルに保存…］/);
  const last = plan.reduce(progress => steps.answerProcedure(plan, progress, 'next'), start);
  assert.equal(last.branch, 'solved');
  assert.equal(last.history.at(-1).answer, '保存結果を確認した');
});

test('saving allows the optional confirmation and distinguishes a copy from direct save', () => {
  const plan = steps.procedurePlan(practice, 'op-save');
  const copy = ['next', 'skip', 'copy'].reduce((progress, action) => steps.answerProcedure(plan, progress, action), steps.startProcedure());
  assert.equal(copy.step, 2);
  assert.equal(copy.branch, 'copy');
  assert.equal(copy.history.at(-1).answer, 'コピーの案内が出た');
  const message = steps.procedureMessage(plan, copy);
  assert.match(message.instruction, /Finderで保存先/);
  assert.equal(message.options.find(item => item.action === 'next').label, 'Finderでコピーを確認した');
  assert.equal(steps.answerProcedure(plan, copy, 'next').branch, 'solved');
});

test('the pending submission branch waits for a receipt or consultation', () => {
  for (const [guide, actions] of [[practice, ['next', 'skip', 'next']], [draftGuides.htmleditor, ['next', 'next']]]) {
    const plan = steps.procedurePlan(guide, 'op-submit');
    const sending = actions.reduce((progress, action) => steps.answerProcedure(plan, progress, action), steps.startProcedure());
    const waiting = steps.answerProcedure(plan, sending, 'pending');
    assert.equal(waiting.step, sending.step);
    assert.match(steps.procedureMessage(plan, waiting).instruction, /もう一度送信せず/);
    assert.deepEqual(steps.procedureMessage(plan, waiting).options.map(item => item.action), ['next', 'consult']);
    assert.equal(steps.answerProcedure(plan, waiting, 'consult').branch, 'consult');
    assert.equal(steps.answerProcedure(plan, waiting, 'next').branch, 'solved');
  }
});

test('version-scoped options distinguish an existing template, login and permission issues', () => {
  const template = steps.procedurePlan(final, 'op-final-template');
  const folderReady = steps.answerProcedure(template, steps.startProcedure(), 'next');
  const existing = steps.answerProcedure(template, folderReady, 'skip');
  assert.equal(existing.history.at(-1).answer, 'index.html はすでにある');
  assert.match(steps.procedureMessage(template, existing).instruction, /index\.html を開きます/);
  const assignment = steps.procedurePlan(final, 'op-final-assignment');
  const login = steps.answerProcedure(assignment, steps.startProcedure(), 'login');
  assert.match(steps.procedureMessage(assignment, login).instruction, /学校用Chromeプロファイル/);
  const drive = steps.procedurePlan(draftGuides['google-drive'], 'op-drive-open');
  const permission = steps.answerProcedure(drive, steps.startProcedure(), 'access');
  assert.match(steps.procedureMessage(drive, permission).instruction, /Driveの右上/);
  assert.equal(permission.step, 0);
});

test('declining optional hints finishes the guide and allows the answer to be changed', () => {
  const plan = steps.procedurePlan(practice, 'op-hints');
  const reviewed = steps.answerProcedure(plan, steps.startProcedure(), 'next');
  const stop = steps.answerProcedure(plan, reviewed, 'stop');
  assert.equal(stop.history.at(-1).answer, '今回はヒントを使わない');
  assert.equal(stop.branch, 'solved');
  assert.deepEqual(steps.revisitProcedure(stop, 1), reviewed);
});

test('the first procedural reply respects known outcomes from diagnosis', () => {
  const cases = [
    [practice, 'tr-save', 'download', 'copyStarted', /Finderでダウンロード先/],
    [practice, 'tr-save', 'saved', 'saved', /未保存の印/],
    [practice, 'tr-submit', 'sending', 'pending', /もう一度送信せず/],
    [draftGuides.htmleditor, 'tr-submit', 'accepted', 'step', /［詳細］/],
    [final, 'tr-final-template', 'exists', 'step', /一覧に出た index\.html/],
    [final, 'tr-final-template', 'downloaded', 'downloaded', /ダウンロードした index\.html/],
  ];
  for (const [guide, root, choice, branch, expected] of cases) {
    const flow = core.choose(guide, core.startFlow(guide, 'htmleditor', root), choice);
    const progress = steps.startProcedure(guide, flow);
    const reply = steps.procedureMessage(steps.procedurePlan(guide, flow.guideId), progress);
    assert.equal(progress.branch, branch);
    assert.match(reply.instruction, expected);
    assert.deepEqual(progress.history, []);
  }
});

test('HTML downloads offer separate preparation for files, images and resuming work', () => {
  for (const guide of [practice, draftGuides.htmleditor]) {
    const plan = steps.procedurePlan(guide, 'op-get');
    const start = steps.startProcedure();
    const first = steps.procedureMessage(plan, start);
    assert.equal(first.question, '何をしたいですか？');
    assert.deepEqual(first.options.map(item => item.action), ['file', 'image', 'resume', 'unknown']);

    const file = steps.answerProcedure(plan, start, 'file');
    const opening = steps.procedureMessage(plan, file);
    assert.equal(opening.note.label, '始める前の確認');
    assert.match(opening.note.text, /学校アカウント.*HTML実習/);
    const downloading = steps.answerProcedure(plan, file, 'next');
    assert.equal(downloading.history.at(-1).note.text, opening.note.text);
    assert.match(steps.procedureMessage(plan, downloading).instruction, /［新しくダウンロード］/);
    const fileResult = steps.answerProcedure(plan, downloading, 'next');
    assert.equal(steps.answerProcedure(plan, fileResult, 'next').branch, 'solved');

    const image = steps.answerProcedure(plan, steps.revisitProcedure(fileResult, 0), 'image');
    assert.deepEqual(image.history.map(answer => answer.answer), ['教材画像を取得する']);
    const imageOpening = steps.procedureMessage(plan, image);
    assert.equal(imageOpening.note.text, '教材に画像の案内があるときに使えます。');
    const storingImage = steps.answerProcedure(plan, image, 'next');
    assert.match(steps.procedureMessage(plan, storingImage).instruction, /［imagesへ保存］/);
    assert.equal(steps.answerProcedure(plan, storingImage, 'next').step, fileResult.step);

    const resume = steps.answerProcedure(plan, downloading, 'resume');
    const resumeReply = steps.procedureMessage(plan, resume);
    assert.equal(resumeReply.note.label, '補足');
    assert.match(resumeReply.instruction, /［開く］/);
    assert.equal(steps.answerProcedure(plan, resume, 'next').branch, 'solved');
  }
});

test('a download already in progress starts at the result and shows retry advice on request', () => {
  const flow = core.choose(practice, core.startFlow(practice, 'htmleditor', 'tr-get'), 'save');
  const plan = steps.procedurePlan(practice, flow.guideId);
  const progress = steps.startProcedure(practice, flow);
  assert.match(steps.procedureMessage(plan, progress).instruction, /保存先とファイル名/);
  const retry = steps.answerProcedure(plan, progress, 'retrySave');
  const reply = steps.procedureMessage(plan, retry);
  assert.equal(reply.note.label, '補足');
  assert.match(reply.instruction, /［保存を再試行］/);
  assert.equal(steps.answerProcedure(plan, retry, 'next').branch, 'solved');
});

test('all paths into a procedure have unique choices and a way to leave recovery', () => {
  for (const guide of [...Object.values(draftGuides), practice, final]) {
    const operations = new Set(Object.values(guide.nodes).flatMap(node => node.choices
      .filter(choice => choice.next === 'guide' && choice.ref !== '-').map(choice => choice.ref)));
    for (const operation of operations) {
      const plan = steps.procedurePlan(guide, operation);
      const pending = [steps.startProcedure()];
      const visited = new Set();
      while (pending.length) {
        const progress = pending.pop();
        const position = progress.step + '/' + progress.branch;
        if (visited.has(position)) continue;
        visited.add(position);
        if (['solved', 'consult'].includes(progress.branch)) continue;
        const message = steps.procedureMessage(plan, progress);
        const label = guide.app_id + '/' + operation + '/' + position;
        assert.ok(message.instruction || message.question, label);
        assert.equal(new Set(message.options.map(item => item.action)).size, message.options.length, label);
        assert.equal(new Set(message.options.map(item => item.label)).size, message.options.length, label);
        if (progress.branch !== 'step') {
          assert.ok(message.options.some(item => item.action === 'consult'), label);
        }
        for (const choice of message.options) pending.push(steps.answerProcedure(plan, progress, choice.action));
      }
      assert.ok([...visited].some(position => position.endsWith('/solved')), operation);
    }
    for (const [id, node] of Object.entries(guide.nodes)) {
      for (const choice of node.choices.filter(row => operations.has(row.ref))) {
        const plan = steps.procedurePlan(guide, choice.ref);
        const progress = steps.startProcedure(guide, { history: [{ item_id: id, choice_id: choice.id }] });
        assert.ok(progress.step < plan.length);
        assert.ok(progress.branch === 'step' || plan[progress.step].recovery[progress.branch]);
      }
    }
  }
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
