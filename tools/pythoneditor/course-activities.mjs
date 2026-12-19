import { exampleActivities } from './course-activities-data.mjs?v=20261220-stage4';
import { createSandbox } from './course-sandbox.mjs?v=20261220-stage4';

const $ = id => document.getElementById(id);
const labels = { example:'例文練習', exercise:'演習', review:'確認テストの復習' };
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(label, click) {
  const action = el('button', label);
  action.type = 'button';
  action.addEventListener('click', click);
  return action;
}
function link(text, href) {
  const a = el('a', text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

// 配付先はサイトの公開メニューと共通。リンクがない単元のファイルIDは推測しない。
export function legacyLinks(page, id) {
  if (!page || page.release !== true || page.id !== id || page.fileName !== id + '.html') return [];
  const links = [{ label:'旧教材ページ', href:'../../' + page.fileName }];
  for (const [field, label] of [['practiceFile','ノートブック'], ['questionFile','演習問題']]) {
    if (!Array.isArray(page[field])) continue;
    for (const item of page[field]) {
      if (item?.release !== true || !item.id?.startsWith(id) || !/\.ipynb$/i.test(item.fileName)) continue;
      let url;
      try { url = new URL(item.url); } catch { continue; }
      if (url.origin !== 'https://script.google.com' || url.searchParams.get('type') !== 'file' ||
          url.searchParams.get('target') !== item.id) continue;
      links.push({ label:label + (field === 'questionFile' ? item.id.slice(id.length).toUpperCase() : ''), href:url.href });
    }
  }
  return links;
}

export function unitPractice(unit, authorized, quizzes) {
  const items = [...(exampleActivities[unit.id] ?? [])];
  for (const x of authorized ?? []) {
    if (!x?.id?.startsWith(unit.id + '-') || !['exercise','review'].includes(x.kind) ||
        !Array.isArray(x.choices) || typeof x.code !== 'string') continue;
    const locked = x.kind === 'review' && unit.quizzes.length > 0 && !quizzes.some(q => q.score);
    items.push({...x, locked});
  }
  return items.sort((a,b) => Number(a.optional) - Number(b.optional) || a.step - b.step);
}

export class CourseActivities {
  constructor(course) {
    this.course = course;
    this.finished = new Set();
    const box = el('div', '', 'supplement-actions');
    const choose = button('追加練習', () => this.list());
    const old = button('旧版 Colab', () => this.legacy());
    choose.id = 'practice-more';
    old.id = 'legacy-colab';
    for (const action of [choose, old]) action.setAttribute('aria-haspopup','dialog');
    box.append(choose, old);
    $('course-list-note').after(box);
    this.place = el('div', '', 'practice-suggestions');
    $('course-next-activity').before(this.place);
  }
  reset() {
    this.dialog?.close();
    this.finished.clear();
    this.place.replaceChildren();
  }
  modal(title) {
    const d = el('dialog', '', 'practice-dialog');
    const heading = el('h2', title);
    heading.id = 'practice-heading';
    d.setAttribute('aria-labelledby',heading.id);
    const head = el('div', '', 'practice-heading');
    const close = button('閉じる', () => this.dismiss());
    head.append(heading,close);
    d.append(head);
    this.dialog = d;
    this.dirty = false;
    let sandbox;
    d.addEventListener('cancel', e => { e.preventDefault(); this.dismiss(); });
    d.addEventListener('close', () => {
      sandbox?.dispose();
      d.remove();
      if (this.dialog === d) this.dialog = null;
    }, {once:true});
    document.body.append(d);
    return { d, open:() => this.course.host.openDialog(d), setSandbox:value => { sandbox = value; } };
  }
  dismiss() {
    if (!this.dirty || confirm('練習用のコードやメモは閉じると消えます。閉じますか？')) this.dialog?.close();
  }
  async legacy() {
    const { d, open } = this.modal('旧版 Colab を使う');
    const info = el('p','旧教材の配付状況を確認しています。');
    d.append(info);
    open();
    const unit = this.course.unit;
    try {
      if (!window.pages) await import('../../js/pages.js');
      if (!d.open) return;
      const options = legacyLinks(window.pages?.[unit.id],unit.id);
      info.textContent = unit.title;
      const nav = el('div','','practice-menu');
      for (const entry of options) nav.append(link(entry.label,entry.href));
      d.append(el('p',options.length > 1 ?
        '以前の実習を開きたい人は、学校アカウントで配付先を開いてください。別のタブで開きます。' :
        '現在、この単元の配付ファイルへのリンクはありません。以前に保存したファイルはGoogle ドライブから開けます。'),
        nav,link('Google ドライブを開く','https://drive.google.com/drive/'),
        el('p','この画面の下書きや成績と、Colab の内容は別々に管理されます。','muted'));
    } catch { info.textContent = '旧教材のメニューを読み込めませんでした。通信を確認して、開き直してください。'; }
  }
  items() {
    return unitPractice(this.course.unit,this.course.host.practice(),this.course.host.quizzes());
  }
  suggest(tab, index) {
    this.context = {tab,index};
    this.place.replaceChildren();
    const kind = {lesson:'example',exercises:'exercise',quiz:'review'}[tab];
    const items = this.items().filter(x => x.kind === kind && !x.locked && (tab !== 'lesson' || x.step === index));
    this.place.hidden = !items.length;
    for (const item of items) {
      const action = button(this.label(item), () => this.solve(item));
      action.setAttribute('aria-haspopup','dialog');
      this.place.append(action);
    }
  }
  label(x) {
    return (this.finished.has(x.id) ? '確認済み　' : '') + (x.optional ? '発展・復習' : '追加練習') +
      '　' + x.title + '（約' + x.minutes + '分）';
  }
  list() {
    const { d, open } = this.modal('追加練習');
    d.append(el('p','予想を立ててからコードを試しましょう。ここでの実行や答え合わせは、提出・★・成績には影響しません。'));
    const menu = el('div','','practice-menu');
    for (const x of this.items()) {
      const item = button('', () => { d.close(); this.solve(x); });
      item.append(el('small',labels[x.kind] + (x.locked ? '　採点後に開けます' : '')),el('span',this.label(x)));
      item.disabled = x.locked;
      menu.append(item);
    }
    d.append(menu);
    if (this.course.host.needsConnection()) d.append(el('p','学校アカウントに接続すると、利用できる演習や確認テストの復習がここに加わります。','muted'));
    else if (!menu.childElementCount) d.append(el('p','現在、開ける追加練習はありません。'));
    open();
  }
  solve(x) {
    const {d,open,setSandbox} = this.modal(x.title);
    const intro = el('p',labels[x.kind]+'　約'+x.minutes+'分　／　提出なし・閉じると入力内容は消えます。','muted');
    const first = el('label',x.predict);
    const guess = el('textarea');
    guess.rows = 2;
    guess.placeholder = '予想を書こう。外れても大丈夫です。';
    first.append(guess);
    const play = el('section');
    const area = el('div');
    const history = el('div','','practice-log');
    const ref = el('pre',x.code,'practice-sample');
    const start = button('予想を残して試す', () => {
      if (!guess.value.trim()) { guess.focus(); return; }
      this.dirty = true;
      guess.readOnly = true;
      ref.remove();
      start.remove();
      play.hidden = false;
      const sandbox = createSandbox(area, { code:x.code, onFinish:result => {
        if (result.outcome !== 'success') return;
        const row = el('details');
        const out = result.text.trim() || '文字出力なし';
        row.append(el('summary','試行 '+(++runs)+'　'+out.slice(0,50)),
          el('pre',result.code),el('pre',out.slice(0,2000)+(out.length > 2000 ? '…' : '')));
        history.prepend(row);
        if (history.childElementCount > 12) history.lastElementChild.remove();
        check.hidden = false;
      }});
      setSandbox(sandbox);
      sandbox.focus();
    });
    start.className = 'primary';
    let runs = 0;
    play.hidden = true;
    play.append(el('h3','② 実行して比較しよう'),el('p',x.compare),area,history);
    const check = el('section');
    check.hidden = true;
    const field = el('fieldset');
    field.append(el('legend',x.question));
    const feedback = el('p');
    feedback.setAttribute('role','status');
    const reflection = el('label','④ 予想と比べて、どこで違いが生まれましたか？');
    const reason = el('textarea');
    reason.rows = 2;
    reason.placeholder = '根拠になった行や値を一つ挙げよう。';
    reflection.append(reason);
    reflection.hidden = true;
    for (const [index,text] of x.choices.entries()) {
      const label = el('label');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'answer';
      radio.value = String(index);
      label.append(radio,document.createTextNode(text));
      field.append(label);
    }
    const finish = button('振り返りを終える', () => {
      if (!reason.value.trim()) { reason.focus(); return; }
      this.finished.add(x.id);
      this.suggest(this.context.tab,this.context.index);
      d.close();
      this.list();
    });
    finish.hidden = true;
    const reveal = button('答え合わせ', () => {
      const choice = field.querySelector('input:checked');
      if (!choice) {
        feedback.textContent = '選択肢を一つ選んでください。';
        return;
      }
      feedback.textContent = (Number(choice.value) === x.answer ? '正解です。' : 'もう一度比べてみましょう。')+
        '　答えは「'+x.choices[x.answer]+'」。'+x.why;
      reveal.hidden = true;
      for (const option of field.querySelectorAll('input')) option.disabled = true;
      reflection.hidden = finish.hidden = false;
      reason.focus();
    });
    check.append(el('h3','③ 結果を確かめよう'),field,reveal,feedback,reflection,finish,
      el('small','確認済みの表示は、このページを開いている間だけ残ります。','muted'));
    d.append(intro,el('p',x.task),el('h3','① 結果を予想しよう'),ref,first,start,play,check);
    open();
  }
}
