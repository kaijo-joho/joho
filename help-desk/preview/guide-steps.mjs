// 操作文は公開済みのガイドから読み、結果を確かめながらブラウザ内で次の案内を選ぶ。
import { documentedSteps, documentedEntry, option, consult, retry } from './guide-step-checks.mjs?v=html-final-fm2-class-20261224-r1';

function openFileSteps(operation, practice) {
  return [
    {
      instruction: operation.steps[0],
      question: 'ファイルを選ぶ画面は開きましたか？',
      note: { label: '始める前の確認', text: 'いまの編集内容を残したい場合は、保存してからファイルを切り替えます。' },
      success: '開いた',
      failure: '開けない',
      recovery: {
        blocked: {
          instruction: practice
            ? '未保存の確認が出ていたら、その内容を確認します。反応がなければ、編集画面に戻って⌘Oでも開けます。'
            : '未保存の確認が出ていたら、その内容を確認します。確認後に［開く］をもう一度試します。',
          question: '確認後、ファイルを選ぶ画面は開きましたか？',
          options: [option('next', '開いた'), option('consult', 'まだ開けない')],
        },
        unknown: {
          instruction: 'ファイルを選ぶ画面か、接続したフォルダのファイル一覧が出ているか確認します。',
          question: 'どちらかが表示されていますか？',
          options: [option('next', '表示されている'), retry, consult],
        },
      },
    },
    {
      instruction: '保存済みのHTML・CSSファイルを選びます。接続中は、接続したフォルダの中を確認します。',
      question: '開きたいファイルは選べましたか？',
      success: '選べた',
      failure: '選べない',
      recovery: {
        missing: {
          label: '見つからない',
          instruction: practice
            ? '開きたいファイルを保存した場所を確認します。別の場所にある場合は、［設定］→［保存の補助操作］→［別の場所からファイルを開く…］を使えます。'
            : '開きたいファイルを保存した場所を確認します。接続したフォルダの外にある場合は、設定で接続先を確認します。',
          question: 'ファイルは見つかりましたか？',
          options: [option('retry', '見つかった'), option('next', '見つかって選べた'), option('consult', 'まだ見つからない')],
        },
        blocked: {
          instruction: 'フォルダを接続する画面では、HTMLファイルは選べません。ファイルを開くには、エディタの［開く］を使います。',
          question: 'HTML・CSSファイルは選べましたか？',
          options: [option('next', '選べた'), retry, consult],
        },
        unknown: {
          instruction: '開きたいHTML・CSSのファイル名を、Finderで確認します。',
        },
      },
    },
    {
      instruction: operation.expected,
      question: '選んだファイル名とコードは表示されましたか？',
      success: '表示された',
      failure: '表示されない',
      recovery: {
        blocked: {
          instruction: '切り替え前の確認が残っていないか確かめます。今の編集内容を残す必要があるときは、保存を確認してから切り替えます。',
          question: '確認後、ファイル名とコードは表示されましたか？',
          options: [option('next', '表示された'), retry, consult],
        },
        unknown: {
          instruction: '編集欄の上でファイル名を確認し、その下にコードが出ているか見ます。',
          question: '選んだファイル名とコードを確認できましたか？',
          options: [option('next', '確認できた'), retry, consult],
        },
      },
    },
  ];
}

export function procedurePlan(guide, operationId) {
  // 照合済みの版では、OSの選択画面と接続先の一覧を同じ段階の選択経路として案内する。
  if (guide.app_id === 'htmleditor' && operationId === 'op-open' && [2, 3].includes(guide.guide_revision)) {
    return openFileSteps(guide.operations[operationId], guide.guide_revision === 3);
  }
  return documentedSteps(guide, operationId);
}

export function startProcedure(guide, flow) {
  const entry = documentedEntry(guide, flow) || { step: 0, branch: 'step' };
  return { ...entry, history: [] };
}

export function procedureMessage(plan, { step, branch }) {
  const current = plan[step];
  if (branch !== 'step') {
    const fallback = branch === 'unknown'
      ? 'いまの手順と画面を見比べて確認してください。判断がつかないときは、ここから相談できます。'
      : '操作が止まった画面で、表示された案内を確認してください。下の選択肢から手順を見直したり、相談したりできます。';
    return { instruction: fallback, options: [retry, consult], ...current.recovery?.[branch] };
  }
  const { instruction, question, note } = current;
  if (current.options) return { instruction, question, note, options: current.options };
  const followups = Object.entries(current.recovery || {}).filter(([, followup]) => followup.label)
    .map(([action, followup]) => option(action, followup.label));
  return {
    instruction,
    question,
    note,
    options: [
      option('next', current.success),
      option('blocked', current.failure),
      ...followups,
      ...(current.routes || []),
      ...(current.skip ? [option('skip', current.skip)] : []),
      ...(current.stop ? [option('stop', current.stop)] : []),
      option('unknown', 'わからない'),
    ],
  };
}

export function answerProcedure(plan, progress, action) {
  const { instruction, question, note, options } = procedureMessage(plan, progress);
  const answer = options.find(item => item.action === action);
  if (!answer) throw new RangeError('この手順で選べない回答です。');
  const history = [...progress.history, {
    step: progress.step, branch: progress.branch, instruction, question, note, answer: answer.label,
  }];
  const current = plan[progress.step];
  if (action === 'stop' || (action === 'next' && current.complete)) {
    return { step: progress.step, branch: 'solved', history };
  }
  if (answer.to !== undefined || action === 'next' || action === 'skip') {
    const step = answer.to ?? current.after ?? (progress.step + 1);
    return { step, branch: step === plan.length ? 'solved' : 'step', history };
  }
  return { step: progress.step, branch: action === 'retry' ? 'step' : action, history };
}

export function revisitProcedure(progress, index) {
  const { step, branch } = progress.history[index];
  return { step, branch, history: progress.history.slice(0, index) };
}
