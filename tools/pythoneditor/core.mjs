import { validateConfirmationQuestion, validateReferenceGraph } from './confirmation.mjs';
import { validateJournal } from './confirmation-store.mjs?v=course-checks-1231';
// 画面・実行・保存で共有する契約。正式採点の結果を生成しない。
export const APP = 'kaijo-python-editor';
export const FORMAT = 1;
export const DRAFT_FILE_LIMITS = Object.freeze({ entries: 2000, bytes: 6000000 });
export const LIMITS = Object.freeze({ code: 200000, prompt: 200000, output: 100000, figures: 12, figureBytes: 4000000, runMs: 120000 });
export const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/';
const idPattern = /^[A-Za-z][A-Za-z0-9_.-]{0,119}$/;
export function validId(value) { return typeof value === 'string' && idPattern.test(value); }
const workVersionPattern = /^work-(\d{13})-([0-9a-f]{32})\.(.+)$/;

export function readWorkVersion(value) {
  const match = typeof value === 'string' && workVersionPattern.exec(value);
  if (!match || !validId(match[3]) || workVersionPattern.test(match[3])) return null;
  return { materialVersion: match[3], createdAt: Number(match[1]), id: match[2] };
}
export function newWorkVersion(materialVersion, now = Date.now(), id = crypto.randomUUID().replaceAll('-', '')) {
  const version = 'work-' + now + '-' + id + '.' + materialVersion;
  if (!readWorkVersion(version)) throw new Error('新しい作業版を作成できませんでした。');
  return version;
}
export function validDraftVersion(value) { return validId(value) || !!readWorkVersion(value); }
function text(value, max, name) {
  if (typeof value !== 'string' || value.length > max) throw new Error(`${name}の形式または長さを確認してください。`);
  return value;
}
export function questionKey(q) { return `${q.version}/${q.questionId}`; }
// 配信内容は許可した項目だけへ投影する。模範解答・教員メモは受け入れない。
export function validateCatalog(raw) {
  if (!['python-editor-catalog-v1','python-editor-catalog-v2'].includes(raw?.schema) || !Array.isArray(raw.sets) || raw.sets.length > 100) throw new Error('問題データの形式が対応していません。');
  const sets = [], keys = new Set(), setIds = new Set();
  for (const set of raw.sets) {
    if (!validId(set.setId) || setIds.has(set.setId) || !Array.isArray(set.questions) || set.questions.length > 300) throw new Error('問題セットのIDを確認してください。');
    setIds.add(set.setId);
    const questions = set.questions.map(q => {
      if (!validId(q.questionId) || !validId(q.version)) throw new Error('問題または版のIDを確認してください。');
      const key = questionKey(q);
      if (keys.has(key)) throw new Error('同じ版の問題IDが重複しています。');
      keys.add(key);
      if (q.kind !== undefined && !['code','observation','confirmation','explanation'].includes(q.kind)) throw new Error('問題種別を確認してください。');
      const result = { questionId: q.questionId, setId: set.setId, version: q.version,
        title: text(q.title, 300, '問題名'), prompt: text(q.prompt, LIMITS.prompt, '問題文'),
        templateCode: text(q.templateCode, LIMITS.code, '雛形'), setupCode: text(q.setupCode || '', LIMITS.code, '準備コード'),
        kind: q.kind ?? 'code' };
      if (q.kind === 'explanation' && (result.templateCode || result.setupCode || q.useExistingQuestionCode))
        throw new Error('解説ステップに実行するコードは指定できません。');
      if (q.kind === 'confirmation') {
        if (result.templateCode || result.setupCode || q.useExistingQuestionCode) throw new Error('確認問題は参照元のコードを使用します。');
        Object.assign(result, validateConfirmationQuestion(q));
      } else if (q.codeRefs !== undefined || q.checkType !== undefined || q.checkConfig !== undefined) throw new Error('確認設定と問題種別を確認してください。');
      if (q.useExistingQuestionCode) {
        if (!validId(q.useExistingQuestionCode)) throw new Error('参照する問題IDを確認してください。');
        result.useExistingQuestionCode = q.useExistingQuestionCode;
      }
      return result;
    });
    for (const q of questions) if (q.useExistingQuestionCode && !questions.some(p => p.questionId === q.useExistingQuestionCode && p.version === q.version && p !== q)) throw new Error('参照元の問題が同じ版にありません。');
    validateReferenceGraph(questions);
    sets.push({ setId: set.setId, title: text(set.title, 300, 'セット名'), questions });
  }
  return { schema: raw.schema, label: typeof raw.label === 'string' ? raw.label.slice(0, 300) : '', sets };
}
export function stdinLines(value) {
  if (value === '') return [];
  const lines = value.replace(/\r\n?/g, '\n').split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
}
export function validateDraft(raw) {
  if (raw?.app !== APP || raw.version !== FORMAT || !Array.isArray(raw.entries) || raw.entries.length > DRAFT_FILE_LIMITS.entries) throw new Error('このエディタの保存ファイルではありません。');
  const seen = new Set();
  const entries = raw.entries.map(e => {
    if (!validId(e.questionId) || !validDraftVersion(e.version)) throw new Error('保存データの問題ID・版を確認してください。');
    const key = questionKey(e);
    if (seen.has(key)) throw new Error('保存データの問題が重複しています。');
    seen.add(key);
    return { questionId: e.questionId, version: e.version,
      code: text(e.code, LIMITS.code, 'コード'), stdin: text(e.stdin || '', LIMITS.code, '入力値'),
      updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt.slice(0, 40) : '',
      practiced: e.practiced === true };
  });
  return { app: APP, version: FORMAT, entries, savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
    ...(raw.confirmationJournal === undefined ? {} : { confirmationJournal: validateJournal(raw.confirmationJournal) }) };
}
