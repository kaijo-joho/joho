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
  graph.style.setProperty('--p47-ratio', 412 / (top - 11));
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

export function createFlow(name) {
  const pane = document.createElement('div');
  pane.className = 'p47-chart';
  const all = document.createElement('button');
  all.type = 'button';
  all.textContent = '全体図';
  all.setAttribute('aria-pressed', 'false');
  const frame = document.createElement('div');
  frame.className = 'p47-chart-view';
  frame.tabIndex = 0;
  frame.setAttribute('aria-label', 'フローチャートをスクロール');
  const merge = name === 'merge';
  frame.append(drawing(name, merge ? '分割と再帰呼び出し' : '処理の流れ'));
  if (merge) {
    const heading = document.createElement('strong');
    heading.textContent = '結合の手順（merge）';
    frame.append(heading, drawing('combine', '左右の列を結合する流れ'));
  }
  pane.append(all, frame);
  function follow() {
    const current = frame.querySelector('.is-current');
    if (!current || !frame.isConnected || pane.classList.contains('p47-full')) return;
    const box = current.getBoundingClientRect(), border = frame.getBoundingClientRect();
    if (box.top < border.top + 5 || box.bottom > border.bottom - 52) {
      frame.scrollTop += box.top - border.top - (border.height - box.height) * .42;
    }
  }
  all.onclick = () => {
    const full = pane.classList.toggle('p47-full');
    all.setAttribute('aria-pressed', String(full));
    all.textContent = full ? '現在地を追う' : '全体図';
    follow();
  };
  function show(s, next) {
    // 再帰の呼び出し／復帰時は、別の呼び出しへの通常の矢印を点灯させない。
    for (const node of frame.querySelectorAll('[data-node]')) {
      node.classList.toggle('is-current', node.dataset.node === s.node);
    }
    for (const link of frame.querySelectorAll('[data-from]')) {
      link.classList.toggle('is-route', link.dataset.from === s.node && link.dataset.to === next?.node);
    }
    follow();
  }
  return { pane, show };
}
