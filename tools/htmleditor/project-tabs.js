/* 最終課題のファイルタブ。表示用の名前と作品内の相対パスを分ける。 */
(function () {
  'use strict';
  function create({activate, close, saveAll}) {
    const bar = document.getElementById('fileTabsBar'), list = document.getElementById('fileTabs');
    const panel = document.getElementById('editorContainer'), save = document.getElementById('saveAllBtn');
    const files = new Map(), nodes = new Map();
    let selected = null, serial = 0, lastModified = false, wasBusy = false;
    const fileLabel = document.getElementById('currentFileLabel');
    const heading = document.createElement('span');
    heading.className = 'current-project-file';
    fileLabel.before(heading);
    heading.append(fileLabel, document.getElementById('dirtyMark'));
    save.addEventListener('click', saveAll);
    function add(path) {
      const row = document.createElement('div'), tab = document.createElement('button');
      const label = document.createElement('span'), dot = document.createElement('span');
      const remove = document.createElement('button');
      row.className = 'file-tab';
      row.setAttribute('role', 'presentation');
      tab.type = remove.type = 'button';
      tab.id = 'project-tab-' + (++serial);
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', panel.id);
      tab.addEventListener('click', () => activate(path));
      tab.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const paths = [...files.keys()], i = paths.indexOf(path);
        const to = {ArrowLeft:(i + paths.length - 1) % paths.length, ArrowRight:(i + 1) % paths.length,
          Home:0, End:paths.length - 1}[event.key];
        if (to === undefined && event.key !== 'Delete') return;
        event.preventDefault();
        if (event.key === 'Delete') close(path);
        else activate(paths[to]);
      });
      dot.className = 'tab-modified'; dot.textContent = '●'; dot.setAttribute('aria-hidden','true');
      tab.append(label, dot);
      remove.className = 'close-file-tab';
      remove.setAttribute('aria-label', path + ' を閉じる');
      remove.dataset.tip = path + ' を閉じる';
      remove.append(window.JohoIcons?.create('close',{size:16}) || '×');
      remove.addEventListener('click', () => close(path));
      row.append(tab, remove); list.append(row);
      const node = {tab, row, label, dot, remove};
      nodes.set(path, node);
      return node;
    }
    function reveal() {
      const row = nodes.get(selected)?.row;
      if (!row || !list.clientWidth) return;
      const a = row.getBoundingClientRect(), b = list.getBoundingClientRect();
      if (a.left < b.left || a.right > b.right) list.scrollLeft += a.left < b.left ? a.left-b.left : a.right-b.right;
    }
    function render(active, busy) {
      // 入力のたびにタブ全体の属性やフォーカスを更新しない。
      if (!busy && !wasBusy && selected === active?.fileName && lastModified === active?.modified && nodes.size === files.size) return;
      wasBusy = busy;
      lastModified = active?.modified;
      bar.hidden = files.size < 2;
      if (bar.hidden) {
        panel.removeAttribute('role');
        panel.removeAttribute('aria-labelledby');
      } else panel.setAttribute('role', 'tabpanel');
      for (const [path, {row, remove}] of nodes) {
        if (!files.has(path)) { remove.remove(); row.remove(); nodes.delete(path); }
      }
      const names = new Set(), duplicates = new Set();
      for (const path of files.keys()) {
        const name = path.split('/').pop();
        if (names.has(name)) duplicates.add(name);
        names.add(name);
      }
      for (const [path, entry] of files) {
        const {tab, row, label, dot, remove} = nodes.get(path) || add(path);
        const name = path.split('/').pop(), current = active === entry;
        const text = duplicates.has(name) ? path : name;
        if (label.textContent !== text) label.textContent = text;
        dot.hidden = !entry.modified;
        row.classList.toggle('active', current);
        tab.tabIndex = remove.tabIndex = current ? 0 : -1;
        tab.setAttribute('aria-selected', String(current));
        tab.dataset.tip = path + (entry.modified ? '（未保存）' : '');
        tab.setAttribute('aria-label', tab.dataset.tip);
        // 1ファイルでも閉じられるよう、同じボタンをファイル名の横へ移す。
        const parent = bar.hidden ? heading : row;
        if (remove.parentNode !== parent) parent.append(remove);
        if (current && !bar.hidden) panel.setAttribute('aria-labelledby', tab.id);
      }
      save.disabled = busy || ![...files.values()].some(entry => entry.modified);
      if (selected !== active?.fileName) {
        selected = active?.fileName;
        requestAnimationFrame(reveal);
      }
    }
    if (window.ResizeObserver) new ResizeObserver(reveal).observe(list);
    return {files, render, activeButton:() => bar.hidden ? null : nodes.get(selected)?.tab};
  }
  window.HtmlProjectTabs = {create};
})();
