// 4-1〜4-6の図と棒のデモは、従来教材のステップ生成処理を共有する。
import '../../js/flowchart_demo.js?v=course-array-demos1';
import '../../js/sort_flowchart_demo.js?v=py43-bars1';

const flow = globalThis.FlowchartDemo;
const sort = globalThis.SortFlowchartDemo;
const sortSteps = { bubble: sort.buildBubbleSteps, selection: sort.buildSelectionSteps,
  insertion: sort.buildInsertionSteps, quick: sort.buildQuickSteps };

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}
function button(label, action) {
  const node = element('button', '', label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function svg(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

// 解説のHTML全体を挿入せず、2つの探索図の図形・ラベル・同一図中の矢印だけを採用。
function searchDrawing(source, type) {
  const markup = source.querySelector('svg.flowchart').outerHTML;
  const diagram = DOMPurify.sanitize(markup, {
    RETURN_DOM_FRAGMENT: true, ALLOW_DATA_ATTR: false,
    ALLOWED_TAGS: ['svg', 'title', 'desc', 'defs', 'marker', 'path', 'rect', 'text', 'tspan'],
    ALLOWED_ATTR: ['class', 'id', 'role', 'viewBox', 'x', 'y', 'width', 'height', 'rx', 'dy', 'd',
      'data-flow-edge', 'data-flow-node', 'marker-end', 'markerWidth', 'markerHeight', 'markerUnits', 'refX', 'refY', 'orient']
  }).querySelector('svg.flowchart');
  for (const line of diagram.querySelectorAll('[marker-end]')) {
    if (line.getAttribute('marker-end') !== 'url(#' + type + '-flow-arrow)') line.removeAttribute('marker-end');
  }
  if (!diagram.querySelector('[data-flow-node="prepare"]')) throw new Error('探索図の構成を確認してください。');
  return diagram;
}

// ソートの図形と分岐の座標は元の教材の graphConfigs に従う。
function sortDrawing(type) {
  const config = sort.graphConfigs[type], marker = 'study-' + type + '-arrow';
  // 共有の経路と節点IDを保ち、縦方向だけ詰める。文字は変形しない。
  const compression = .8;
  const box = config.viewBox.split(' ').map(Number);
  box[3] *= compression;
  const diagram = svg('svg', { class: 'flowchart', viewBox: box.join(' '), role: 'img',
    'aria-label': config.label + 'のフローチャート' }, svg('title', {}, config.label), svg('desc', {}, config.description),
    svg('defs', {}, svg('marker', { id: marker, viewBox: '0 0 12 12', markerWidth: 12, markerHeight: 12,
      refX: 10, refY: 6, markerUnits: 'userSpaceOnUse', orient: 'auto' },
    svg('path', { class: 'flowchart__arrow', d: 'M0 0 L12 6 L0 12Z' }))));
  for (const edge of config.edges) {
    const key = { 'data-flow-edge': edge.id };
    diagram.append(svg('path', { ...key, d: edge.d, transform: 'scale(1 ' + compression + ')', class: 'flowchart__path', 'marker-end': 'url(#' + marker + ')',
      ...(edge.dashed ? { 'stroke-dasharray': '10 8' } : {}) }));
    if (edge.label) diagram.append(svg('text', { ...key, class: 'flowchart__branch-label', x: edge.labelX, y: edge.labelY * compression }, edge.label));
  }
  for (const node of config.nodes) {
    const { id, x, width, kind } = node;
    const y = node.y * compression, height = node.height * compression;
    let lines = node.lines;
    if (type === 'quick' && id === 'swap') lines = ['交換して左を1増やし', '右を1減らす'];
    if (type === 'bubble' && id === 'next') lines = ['次の組へ。未整列部分の先頭', '（j = i）の組を調べたら1巡終了'];
    const key = { 'data-flow-node': id };
    const cx = x + width / 2, cy = y + height / 2, end = x + width;
    const d = kind === 'decision' ? ['M',cx,y,'L',end,cy,cx,y+height,x,cy,'Z'] :
      kind === 'loop' ? ['M',x+25,y,'H',end-25,'L',end,cy,end-25,y+height,'H',x+25,'L',x,cy,'Z'] : null;
    diagram.append(svg(d ? 'path' : 'rect', { ...key, class: 'flowchart__' + kind,
      ...(d ? {d:d.join(' ')} : {x,y,width,height,rx:kind === 'terminal' ? 28 : 0}) }));
    const label = svg('text', { ...key, class: 'flowchart__text' + (lines.length > 1 ? ' flowchart__text--small' : '') });
    lines.forEach((line,i) => label.append(svg('tspan', {x:cx, y:cy + (i - (lines.length - 1) / 2) * 22 + 7,
      class:line.code ? 'flowchart__code' : ''}, (line.text ?? line).replace('i += 1', 'i = i + 1'))));
    diagram.append(label);
  }
  return diagram;
}

function flowchart(source) {
  const type = source.dataset.flowchartDemo || source.dataset.sortFlowchartDemo;
  const search = type === 'linear' || type === 'binary';
  const diagram = search ? searchDrawing(source, type) : sortDrawing(type);
  const root = element('div', 'algorithm-study study-flow');
  root.dataset.flowchartDemo = type;
  root.dataset.flowArray = source.dataset.flowArray;
  const form = element('form', 'flowchart-demo__form');
  if (search) {
    const input = element('input');
    Object.assign(input, {type:'number', step:'1', required:true, value:source.querySelector('[data-flow-target]').value});
    input.dataset.flowTarget = '';
    form.append(element('label', '', '探索値 ', input));
  }
  const start = element('button', '', search ? 'この値で開始' : 'この配列で開始');
  start.type = 'submit';
  start.dataset.flowApply = '';
  form.append(start);
  const actions = element('div', 'study-actions');
  const panel = element('div', 'study-status');
  const figure = element('figure', 'flowchart-figure', diagram);
  const view = diagram.viewBox.baseVal;
  figure.style.setProperty('--flow-ratio', view.width / view.height);
  figure.tabIndex = 0;
  figure.setAttribute('aria-label', 'フローチャート。全体が収まらない場合は図の中をスクロールできます');
  for (const [name,label] of [['restart','最初に戻す'],['back','戻る'],['next','次へ']]) {
    const action = element('button', name === 'next' ? 'primary' : '', label);
    action.type = 'button';
    action.setAttribute('data-flow-' + name,'');
    actions.append(action);
  }
  for (const name of ['progress','description','state']) {
    const row = element('div');
    row.setAttribute('data-flow-' + name,'');
    if (name === 'description') row.setAttribute('role','status');
    panel.append(row);
  }
  const setup = element('div', 'study-setup',
    element('code', '', 'arr = [' + root.dataset.flowArray.split(',').join(', ') + ']'), form);
  root.append(element('div', 'study-layout',
    element('div', 'study-controls', setup, actions, panel), figure));
  flow.mount(root, sortSteps[type]);
  return root;
}

export function searchPath(n, target) {
  const data = Array.from({length:n}, (_,i) => i);
  return flow.buildBinarySteps(data,target).filter(s => s.node === 'mid').map(s => s.state);
}
export function binaryMaximum(n) {
  return n === 0 ? 0 : Math.floor(Math.log2(n)) + 1;
}

function searchCounts() {
  const sizes = element('div','study-actions','要素数');
  const choices = element('div','count-targets');
  const label = element('strong');
  label.setAttribute('role','status');
  const table = element('table','count-path');
  const head = table.createTHead().insertRow();
  for (const text of ['回','left','right','mid','arr[mid]']) {
    const th = element('th','',text);
    th.scope = 'col';
    head.append(th);
  }
  const rows = table.createTBody();
  const root = element('div','algorithm-study study-counts', sizes,
    element('div','study-instruction','ボタンの上段は探索値、下段は見つかるまでの回数です。値を選び、探索範囲と中央の位置の変化を見てみましょう。'),
    choices,label,table);
  function choose(target, path) {
    [...choices.children].forEach((item,i) => item.setAttribute('aria-pressed',i === target));
    label.textContent = target + ' を探すときの中央の添字　' + path.map(s=>s.mid).join(' → ') + '（' + path.length + '回）';
    rows.replaceChildren();
    for (const s of path) {
      const row = rows.insertRow();
      for (const value of [rows.rows.length,s.left,s.right,s.mid,s['arr[mid]']]) row.insertCell().textContent = value;
    }
  }
  function selectSize(n) {
    for (const item of sizes.children) item.setAttribute('aria-pressed',item.value === String(n));
    const paths = Array.from({length:n},(_,i) => searchPath(n,i));
    choices.replaceChildren(...paths.map((path,i) => {
      const item = button(String(i), () => choose(i,path));
      item.append(element('span','',path.length + '回'));
      item.setAttribute('aria-label','探索値 ' + i + '、' + path.length + '回');
      return item;
    }));
    choose(n-1,paths[n-1]);
  }
  for (const n of [8,15,16]) {
    const option = button(n + '個', () => selectSize(n));
    option.value = n;
    sizes.append(option);
  }
  selectSize(8);
  return root;
}

function comparison() {
  const readout = element('output');
  const input = element('input');
  Object.assign(input,{type:'range',min:'0',max:'32',step:'1',value:'16'});
  input.setAttribute('aria-label','比較する要素数');
  const x = n => 49 + 15 * n, y = count => 277 - 7.75 * count;
  const graph = svg('svg',{viewBox:'0 0 559 330',role:'img','aria-label':'要素数と最大探索回数の比較'},
    svg('title',{},'最大探索回数'), svg('desc',{},'0から32個まで。リニアサーチは直線、バイナリサーチは2のべき乗で1段ずつ上がります。'),
    svg('text',{x:12,y:17},'回'),svg('text',{x:289,y:325,'text-anchor':'middle'},'要素数'));
  for (let i=0;i<=32;i+=4) {
    graph.append(svg('line',{x1:x(0),x2:x(32),y1:y(i),y2:y(i),class:'study-grid'}),
      svg('text',{x:36,y:y(i)+5,'text-anchor':'end'},String(i)),
      svg('text',{x:x(i),y:299,'text-anchor':'middle'},String(i)));
  }
  let stairs='M'+x(0)+' '+y(0);
  const tick = svg('line',{y1:y(32),y2:y(0),class:'study-cursor'});
  const dots = svg('g',{});
  for (let n=0;n<=32;n++) {
    const height = y(binaryMaximum(n));
    if (n) stairs += ' H'+x(n)+' V'+height;
    dots.append(svg('circle',{cx:x(n),cy:height,r:3,class:'study-binary'}));
  }
  const markers = ['study-linear','study-binary'].map(name=>svg('circle',{class:name,r:6}));
  graph.append(tick,svg('path',{d:'M49 277 L529 29',class:'study-linear'}),
    svg('path',{d:stairs,class:'study-binary'}), dots, ...markers);
  function set(n) {
    input.value = n;
    const count = binaryMaximum(n);
    const text = n + '個　リニア ' + n + '回　バイナリ ' + count + '回';
    input.setAttribute('aria-valuetext',text);
    readout.textContent = text;
    tick.setAttribute('x1',x(n));
    tick.setAttribute('x2',x(n));
    markers.forEach((node,i)=>{
      node.setAttribute('cx',x(n));
      node.setAttribute('cy',y(i ? count : n));
    });
  }
  function point(event) {
    const pt = new DOMPoint(event.clientX,event.clientY).matrixTransform(graph.getScreenCTM().inverse());
    set(Math.max(0,Math.min(32,Math.round((pt.x-x(0))/15))));
  }
  graph.addEventListener('pointermove', e=>{ if (e.pointerType==='mouse') point(e); });
  graph.addEventListener('click',point);
  input.oninput=()=>set(input.valueAsNumber);
  const options = element('div','study-actions','要素数', ...[8,15,16,32].map(n=>button(n+'個',()=>set(n))));
  set(16);
  return element('div','algorithm-study study-graph',
    element('div','study-actions',element('span','study-linear','直線　リニアサーチ'),element('span','study-binary','階段　バイナリサーチ')),
    graph,readout,input,options);
}

let ready;
export async function createStudyPanel(view, source) {
  ready ??= new Promise((resolve,reject)=>{
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('algorithm-study.css?v=sort-1227',import.meta.url).href;
    link.onload=resolve;
    link.onerror=reject;
    document.head.append(link);
  });
  await ready;
  return view==='flow' ? flowchart(source) : view==='counts' ? searchCounts() : comparison();
}
