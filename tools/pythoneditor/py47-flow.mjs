import { procedureLabel } from './course-procedure.mjs?v=py47-stage1-1228';
import { button, choice, el } from './py47-elements.mjs?v=py47-lab3-1228';

const titles = {
  jump: ['区間の長さを設定', '区間の末尾を決定', '末尾の値と比較', '区間内を順に探索', '探索結果を返す'],
  hash: ['空の箱を用意', '元の添字を登録', '探索する箱を決定', '箱の中を順に探索', '探索結果を返す'],
  shell: ['最初の間隔を設定', '挿入する値を退避', '比較と右への移動', '値を挿入', '間隔の更新と終了判定'],
  merge: ['範囲と終了条件を確認', '左右に分割して整列', '先頭を比較して結合', '残った値を追加', '元の範囲に書き戻す'],
  count: ['集計用リストを用意', '出現回数を集計', '個数分だけ書き出す', '個数が0の値を飛ばす']
};

// コマ番号に依存せず、分岐先・再帰から戻った範囲・個数が0の箱も区別する。
const procedures = {
  jump: { start: 1, more: s => s.range ? 2 : 3, edge: 3, skip: 3, probe: 4, match: 4, past: 4, hit: 5, miss: 5 },
  hash: { start: 1, more: 2, register: 2, lookup: 3, probe: 4, match: 4, hit: 5, miss: 5 },
  shell: { start: 1, gap: (_, next, prev) => prev?.node === 'start' ? 1 : 5, pick: 2,
    check: (_, next) => next.node === 'shift' ? 3 : 4, shift: 3, insert: 4,
    again: (_, next) => next.node === 'pick' ? 2 : 5, half: 5, done: 5 },
  merge: { start: 1, base: 1, split: 2, left: 2, right: 2, join: 3,
    both: (_, next) => next.node === 'rest' ? 4 : 3, compare: 3, takeLeft: 3, takeRight: 3,
    rest: 4, copy: 5, return: (_, next, prev) => prev.node === 'base' ? 1 : 5, done: 5 },
  count: { start: 1, more: 2, add: 2, next: s => s.counts[s.box] ? 3 : 4,
    repeat: s => s.counts[s.box] ? 3 : 4, write: 3, done: 4 }
};

export function frameProcedure(name, frames, index) {
  const frame = frames[index];
  const rule = procedures[name][frame.node];
  const n = typeof rule === 'function' ? rule(frame, frames[index + 1], frames[index - 1]) : rule;
  const numbers = [n];
  let title = titles[name][n - 1];
  if (frame.node === 'return') title = '呼び出し元へ戻る';
  if (frame.node === 'done' || name === 'count' && frame.node === 'next' && frame.box == null) title = '整列完了';
  return { numbers, label: procedureLabel(numbers, title) };
}

// 行は「処理ID、ラベル、次（分岐では はい）、いいえ」。戻り線は左、飛び越す線は右。
const hit = ['hit', '一致した添字を返す'];
const miss = ['miss', '−1 を返す'];
const done = ['done', '整列完了'];
const diagrams = {
  jump: [
    ['start', '先頭の区間から開始', 'more'],
    ['more', '区間が残る？', 'edge', 'miss'],
    ['edge', '末尾 ＜ 探索値？', 'skip', 'probe'],
    ['skip', '次の区間へ', 'more'],
    ['probe', '区間内の次の値を調べる', 'match'],
    ['match', '値が一致？', 'hit', 'past'],
    hit,
    ['past', '値 ＞ 探索値？', 'miss', 'probe'],
    miss
  ],
  hash: [
    ['start', '空の箱を用意', 'more'],
    ['more', '未登録の値がある？', 'register', 'lookup'],
    ['register', '余りが示す箱に添字を追加', 'more'],
    ['lookup', '探索値の余りで箱を選択', 'probe'],
    ['probe', '箱に未確認の値？', 'match', 'miss'],
    ['match', '値が一致？', 'hit', 'probe'],
    hit, miss
  ],
  shell: [
    ['start', 'gap = n // 2', 'gap'],
    ['gap', 'gap ＞ 0？', 'pick', 'done'],
    ['pick', '次の値を tmp に退避', 'check'],
    ['check', '左に候補があり\n値 ＞ tmp？', 'shift', 'insert'],
    ['shift', '右に gap ずらし、j を戻す', 'check'],
    ['insert', 'arr[j] = tmp', 'again'],
    ['again', '次の要素がある？', 'pick', 'half'],
    ['half', 'gap = gap // 2', 'gap'],
    done
  ],
  count: [
    ['start', '個数をすべて 0 にする', 'more'],
    ['more', '未集計の値がある？', 'add', 'next'],
    ['add', 'counts[x] = counts[x] + 1', 'more'],
    ['next', '次の箱がある？', 'repeat', 'done'],
    ['repeat', 'この値がまだ必要？', 'write', 'next'],
    ['write', '結果の末尾に x を追加', 'repeat'],
    done
  ],
  merge: [
    ['start', '配列全体から開始', 'base'],
    ['base', '要素が 2 個以上？', 'split', 'return'],
    ['split', '中央で左右に分割', 'left'],
    ['left', '左を再帰的に整列', 'right'],
    ['right', '右を再帰的に整列', 'join'],
    ['join', '左右を結合（下の図）', 'return'],
    ['return', '呼び出し元へ戻る', 'done'],
    done
  ],
  combine: [
    ['both', '左右とも値が残る？', 'compare', 'rest'],
    ['compare', '左の値 ≦ 右の値？', 'takeLeft', 'takeRight'],
    ['takeLeft', '左から作業用リストへ', 'both'],
    ['takeRight', '右から作業用リストへ', 'both'],
    ['rest', '残りを順に追加', 'copy'],
    ['copy', '元の範囲に書き戻す']
  ]
};
const ns = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, label) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (label) node.textContent = label;
  return node;
}

function drawing(name, label) {
  const rows = diagrams[name], cx = 206;
  let top = 14;
  const nodes = rows.map(([id, text, yes, no], index) => {
    const h = no ? (text.includes('\n') ? 84 : 60) : 34, w = no ? 282 : 236;
    const y = top + h / 2;
    top += h + (no || id === 'return' ? 29 : 19);
    return { id, text, yes, no, index, y, h, w };
  });
  const graph = svg('svg', { viewBox: '0 0 412 ' + (top - 11), role: 'img', 'aria-label': label });
  const caption = id => nodes.find(n => n.id === id)?.text;
  graph.append(svg('title', {}, label), svg('desc', {}, nodes.map(n => {
    if (n.no) return n.text + ' はいなら「' + caption(n.yes) + '」、いいえなら「' + caption(n.no) + '」。';
    return n.text + (n.yes && n.id !== 'return' ? 'から「' + caption(n.yes) + '」へ。' : '。');
  }).join(' ')));
  for (const n of nodes) {
    const { id, text, no, yes, y, w, h, index } = n;
    const l = cx - w / 2, r = cx + w / 2, t = y - h / 2, b = y + h / 2;
    for (const dest of [yes, no].filter(Boolean)) {
      const target = nodes.find(v => v.id === dest);
      const edge = svg('g', { class: 'p47-edge', 'data-from': id, 'data-to': dest });
      // 計数ソートの書き出しは右を通り、「次の箱へ」の戻り線と分ける。
      const side = id === 'write' ? 1 : Math.sign(target.index - index);
      const direct = target.index === index + 1;
      // 外側のループほど遠い経路を通す。入る線と出る線が同じ辺に集まる場合は上から入る。
      const distance = Math.abs(target.index - index);
      const lane = cx + side * (152 + Math.min(6, distance) * 8);
      const enterAbove = !direct && [target.yes, target.no].some(to => {
        const out = nodes.find(other => other.id === to);
        return out && out.index !== target.index + 1 && Math.sign(out.index - target.index) === side;
      });
      const endX = direct || enterAbove ? cx : cx + side * target.w / 2;
      const endY = direct || enterAbove ? target.y - target.h / 2 : target.y;
      const path = direct ? 'M206 ' + b + ' V' + endY :
        'M' + (side < 0 ? l : r) + ' ' + y + ' H' + lane + ' V' + (enterAbove ? endY - 13 : endY) +
        ' H' + endX + (enterAbove ? ' V' + endY : '');
      edge.append(svg('path', { d: path, fill: 'none' }),
        svg('polygon', { points: '0,0 -10,-5 -10,5', transform: 'translate(' + endX + ' ' + endY + ') rotate(' +
          (direct || enterAbove ? 90 : side > 0 ? 180 : 0) + ')' }));
      if (no) edge.append(svg('text', { x: direct ? cx + 31 : cx + side * 171, y: direct ? b + 21 : y - 9 },
        dest === yes ? 'はい' : 'いいえ'));
      if (id === 'return') edge.append(svg('text', { x: cx + 78, y: b + 18 }, '最初の呼び出しのみ'));
      graph.append(edge);
    }
    const group = svg('g', { class: 'p47-node', 'data-node': id });
    group.append(no
      ? svg('polygon', { points: [cx, t, r, y, cx, b, l, y].join(' ') })
      : svg('rect', { x: l, y: t, width: w, height: h, rx: id === 'start' || !yes ? 22 : 5 }));
    const lines = text.split('\n');
    lines.forEach((line, i) => group.append(svg('text', { x: cx, y: y + 5 + (i * 2 - lines.length + 1) * 10 }, line)));
    graph.append(group);
  }
  return graph;
}

export function createFlow(name, controls) {
  const pane = el('div', 'chart'), tools = el('div', 'chart-tools');
  const zoom = choice(tools, 'zoom', '倍率', {
    auto: '自動', x100: '100%', x125: '125%', x150: '150%', x200: '200%'
  }, 'auto', () => {
    if (zoom.value === 'auto') frame.style.removeProperty('--p47-zoom-width');
    else frame.style.setProperty('--p47-zoom-width', (412 * Number(zoom.value.slice(1)) / 100) + 'px');
    follow(true);
  });
  zoom.setAttribute('aria-label', 'フローチャートの倍率');
  const all = button('全体図', () => {
    const full = pane.classList.toggle('p47-full');
    all.setAttribute('aria-pressed', String(full));
    all.textContent = full ? '現在地を追う' : '全体図';
    follow(true);
  });
  all.setAttribute('aria-pressed', 'false');
  const frame = el('div', 'chart-view');
  frame.tabIndex = 0;
  frame.setAttribute('role', 'region');
  frame.setAttribute('aria-label', 'フローチャートをスクロール');
  const merge = name === 'merge';
  frame.append(drawing(name, merge ? '分割と再帰呼び出し' : '処理の流れ'));
  if (merge) {
    const heading = document.createElement('strong');
    heading.textContent = '結合の手順（merge）';
    frame.append(heading, drawing('combine', '左右の列を結合する流れ'));
  }
  // 拡大時に左右の経路が枠外でも、現在の分岐は読めるようにする。
  const direction = el('strong', 'branch');
  tools.append(direction, all);
  pane.append(tools, frame);
  function follow(operated = false) {
    const current = frame.querySelector('.is-current');
    if (!current || !frame.isConnected || pane.classList.contains('p47-full')) return;
    const box = current.getBoundingClientRect(), border = frame.getBoundingClientRect();
    // 図の中だけを動かす。拡大して処理枠の幅が表示域を超えても、文字の中心を追う。
    frame.scrollLeft += box.left - border.left - (frame.clientWidth - box.width) / 2;
    if (box.top < border.top + 6 || box.bottom > border.top + frame.clientHeight - 36) {
      frame.scrollTop += box.top - border.top - (frame.clientHeight - box.height) * .42;
    }
    // 最初の操作時にボタンと現在地が離れている場合だけ、ページの位置もそろえる。
    if (operated) {
      const area = controls.getBoundingClientRect();
      const top = document.getElementById('editor-header')?.getBoundingClientRect().bottom ?? 0;
      if (area.top < top || border.bottom > innerHeight || border.top < top)
        controls.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
  new ResizeObserver(() => follow()).observe(frame);
  function show(s, next, operated) {
    // 再帰の呼び出し／復帰時は、別の呼び出しへの通常の矢印を点灯させない。
    for (const node of frame.querySelectorAll('[data-node]')) {
      node.classList.toggle('is-current', node.dataset.node === s.node);
    }
    for (const link of frame.querySelectorAll('[data-from]')) {
      link.classList.toggle('is-route', link.dataset.from === s.node && link.dataset.to === next?.node);
    }
    const branch = frame.querySelector('.is-route text')?.textContent;
    direction.textContent = branch === 'はい' || branch === 'いいえ' ? branch : '';
    follow(operated);
  }
  return { pane, show };
}
