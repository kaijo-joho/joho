(() => {
  'use strict';

  const components = {
    sound: {
      source: '/dr31.html',
      selector: '[data-sound-pcm][data-stage="1"]',
      ready: '.dr-stage-button[aria-pressed="true"]',
      title: '標本化・量子化・符号化の操作',
      attributes: { 'data-stage': '2' },
      styles: ['digital-representation'],
      scripts: ['sound-core', 'sound-renderer', 'sound-widgets', 'sound-lessons']
    },
    image: {
      source: '/dr41.html',
      selector: '[data-image-explorer]',
      ready: '[data-image-resolution]',
      title: '画像の解像度と階調の操作',
      styles: ['digital-representation', 'image-representation'],
      scripts: ['image-core', 'image-lessons'],
      omit: '.im-comparison > div > p'
    },
    video: {
      source: '/dr42.html',
      selector: '[data-video-size]',
      ready: '[data-video-size-fps]',
      title: '動画のフレームレート・解像度・色数の操作',
      svgDefinitions: '.vd-compression-defs',
      blobImages: true,
      styles: ['digital-representation', 'video-representation'],
      scripts: ['image-core', 'video-core', 'bird-frames', 'video-size-preview', 'video-lessons'],
      omit: '.vd-observation',
      initialize: initializeVideoDemo
    },
    css: {
      source: '/html26.html',
      selector: '[data-lab="page"]',
      ready: '#page-padding',
      title: 'CSSでページの幅と余白を変える操作',
      styles: ['html25'],
      scripts: ['html25'],
      omit: '.css-lab__search'
    },
    sort: {
      source: '/py43.html',
      selector: '#bubble-sort',
      ready: '#arycontainer .divValue',
      title: 'バブルソートのデモンストレーション',
      styles: ['sort'],
      scripts: ['algorithm_demo', 'bubble-sort-demo']
    },
    logic: {
      ready: '.logic-editor-port',
      title: '半加算回路の配線実習',
      styles: ['logic-circuits'],
      scripts: ['logic-core', 'logic-renderer', 'logic-editor'],
      initialize: initializeLogicDemo
    },
    molecule: {
      makeFrame: () => ({
        url: '../tools/bunshi/index.html?embed=workshop&v=3',
        ready: ({ data }) => data?.type === 'joho:bunshi-workshop' ? data.ready === true : undefined
      }),
      title: '分子模型エディタの3D模型'
    },
    helpDesk: {
      makeFrame: helpDeskFrame,
      sandbox: 'allow-scripts allow-popups allow-popups-to-escape-sandbox',
      title: 'HTMLエディタのヘルプ（実習モード）'
    }
  };

  const stylesheetUrl = document.querySelector('link[href^="./workshop.css"]').href;
  const canLoadComponents = ['http:', 'https:'].includes(location.protocol);
  let currentComponent = null;
  let updateSectionNavigation;

  function applyComponentTheme(root) {
    const theme = document.documentElement.dataset.theme;
    if (theme) root.dataset.theme = theme;
    else delete root.dataset.theme;
  }

  function closeHeaderMenu(menu) {
    menu.open = false;
    menu.querySelector('summary').focus({ preventScroll: true });
  }

  function setupHeaderMenus() {
    const header = document.getElementById('site-header');
    const closeOtherMenus = keep => {
      header.querySelectorAll('details[open]').forEach(menu => {
        if (menu !== keep) menu.open = false;
      });
    };
    const closeOutside = event => closeOtherMenus(event.target.closest?.('details'));

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    header.addEventListener('toggle', event => {
      if (event.target.matches('details[open]')) {
        document.dispatchEvent(new CustomEvent('joho:overlay-open', { detail: { source: event.target.id } }));
      }
    }, true);
    document.addEventListener('joho:overlay-open', event => {
      closeOtherMenus(document.getElementById(event.detail?.source || ''));
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const menu = header.querySelector('details[open]');
      if (!menu) return;
      event.preventDefault();
      event.stopPropagation();
      closeHeaderMenu(menu);
    });
  }

  function setupSectionNavigation(deck) {
    const navigation = document.querySelector('.workshop-sections');
    const actions = document.querySelector('.workshop-header-actions');
    const sectionLinks = Array.from(navigation.querySelectorAll('a'));

    const picker = document.createElement('details');
    picker.id = 'workshop-section-picker';
    picker.className = 'workshop-section-picker';
    const trigger = document.createElement('summary');
    const triggerLabel = document.createElement('span');
    trigger.appendChild(triggerLabel);
    const options = document.createElement('div');
    options.className = 'workshop-section-options';
    options.append(...sectionLinks);
    picker.append(trigger, options);

    navigation.replaceWith(deck.navigation);
    deck.previousButton.after(picker);
    deck.nextButton.before(actions);
    deck.slideSelect.setAttribute('aria-label', 'セクション内のページを選ぶ');
    deck.navigation.querySelectorAll('.lesson-slide-deck__button-label').forEach(label => {
      label.classList.add('workshop-icon-tooltip');
    });

    deck.choiceButtons.forEach((button, index) => {
      const shortTitle = deck.slides[index].dataset.workshopShortTitle;
      if (shortTitle) {
        const full = button.querySelector('.lesson-slide-deck__choice-title');
        const short = document.createElement('span');
        full.classList.add('workshop-page-full-title');
        short.className = 'lesson-slide-deck__choice-title workshop-page-short-title';
        short.textContent = shortTitle;
        full.after(short);
      }
      const tooltip = document.createElement('span');
      tooltip.className = 'workshop-icon-tooltip workshop-page-tooltip';
      tooltip.textContent = deck.titles[index];
      tooltip.setAttribute('aria-hidden', 'true');
      button.appendChild(tooltip);
      button.removeAttribute('title');
    });

    options.addEventListener('click', event => {
      if (!event.target.closest('a') || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      closeHeaderMenu(picker);
    });

    return slide => {
      const hash = '#' + slide.dataset.lessonSlideGroup;
      sectionLinks.forEach(link => {
        if (link.hash === hash) {
          const label = link.textContent.trim();
          triggerLabel.textContent = label;
          trigger.setAttribute('aria-label', label + '（セクションを選ぶ）');
          link.setAttribute('aria-current', 'location');
        } else {
          link.removeAttribute('aria-current');
        }
      });
      deck.chooser.classList.toggle('workshop-single-page-group', deck.currentNavigationGroup.indices.length === 1);
    };
  }

  function setupThemeMenu() {
    const picker = document.querySelector('#workshop-theme-picker');
    const theme = window.siteTheme;
    if (!picker || !theme) return;

    const trigger = picker.querySelector('summary');
    const icons = trigger.querySelectorAll('[data-workshop-theme-icon]');
    const tooltip = trigger.querySelector('.workshop-icon-tooltip');
    const options = Array.from(picker.querySelectorAll('[data-workshop-theme]'));

    function update() {
      const selected = options.find(option => option.dataset.workshopTheme === theme.preference);
      options.forEach(option => option.setAttribute('aria-pressed', String(option === selected)));
      const label = "配色（" + selected.textContent.trim() + "）";
      trigger.setAttribute('aria-label', label);
      tooltip.textContent = label;
      icons.forEach(icon => icon.toggleAttribute('hidden', icon.dataset.workshopThemeIcon !== theme.preference));

      const frame = currentComponent?.frame;
      if (frame?.hasAttribute('srcdoc') && frame.contentDocument?.body?.matches('.workshop-component')) {
        applyComponentTheme(frame.contentDocument.documentElement);
      }
    }

    picker.addEventListener('click', event => {
      const option = event.target.closest('[data-workshop-theme]');
      if (!option) return;
      theme.setPreference(option.dataset.workshopTheme);
      closeHeaderMenu(picker);
    });
    document.addEventListener('joho:theme-change', update);
    update();
    picker.hidden = false;
  }

  function initializeVideoDemo(doc) {
    const fps = doc.querySelector('label[for="vd-size-fps"]');
    fps.parentElement.prepend(fps);
    doc.querySelector('label[for="vd-size-bits"] > span').textContent = '色数';
  }

  function initializeLogicDemo(doc) {
    const starter = {
      inputNames: ['A', 'B'],
      inputValues: { A: 0, B: 0 },
      graph: {
        nodes: [
          { id: 'input-A', type: 'input', name: 'A', x: 110, y: 165 },
          { id: 'input-B', type: 'input', name: 'B', x: 110, y: 350 },
          { id: 'gate-or', type: 'OR', x: 324, y: 132 },
          { id: 'gate-carry', type: 'AND', x: 324, y: 350 },
          { id: 'gate-not', type: 'NOT', x: 503, y: 265 },
          { id: 'gate-sum', type: 'AND', x: 654, y: 156 },
          { id: 'output-sum', type: 'output', x: 802, y: 156 },
          { id: 'output-carry', type: 'output', x: 802, y: 350 }
        ],
        wires: [
          { id: 'preset-a', from: 'input-A', to: 'gate-carry', port: 0 },
          { id: 'preset-b', from: 'input-B', to: 'gate-carry', port: 1 }
        ]
      }
    };
    const editor = new doc.defaultView.LogicEditor(doc.querySelector('.workshop-logic-demo'), {
      allowMousePan: true,
      allowMultipleOutputs: true,
      onClearRequest: () => {
        editor.restore(starter);
        editor.commit('最初の状態に戻しました。');
      },
      onRender(instance, analysis) {
        instance.status.textContent = instance.notice || (analysis.valid
          ? '入力A・Bを切り替えて、和（F₁）と桁上がり（F₂）を確かめましょう。'
          : '出力側の端子（●）から、残りの配線を始めます。');
      }
    });
    editor.clearButton.textContent = '最初に戻す';
    editor.clearButton.classList.remove('logic-editor__action-button--danger');
    editor.restore(starter);
    editor.resetHistory();
  }

  async function getComponent(region, spec, signal) {
    if (!spec.source) return region.querySelector('template').content.firstElementChild.cloneNode(true);
    const response = await fetch(spec.source, { signal, mode: 'same-origin' });
    if (!response.ok) throw new Error('元教材を取得できませんでした。');

    // 元教材はテンプレートとして解析し、操作部品と必要な資産だけを別文書へ渡す。
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    const part = template.content.querySelector(spec.selector);
    if (!part) throw new Error('操作部品が見つかりませんでした。');
    if (spec.svgDefinitions) {
      const definitions = template.content.querySelector(spec.svgDefinitions);
      if (!definitions) throw new Error('描画に使う図形が見つかりませんでした。');
      part.prepend(definitions);
    }
    if (spec.omit) part.querySelectorAll(spec.omit).forEach(element => element.remove());
    for (const [name, value] of Object.entries(spec.attributes || {})) part.setAttribute(name, value);
    for (const image of part.querySelectorAll('img[src]')) {
      image.src = new URL(image.getAttribute('src'), response.url).href;
    }
    return part;
  }

  async function componentDocument(region, spec, signal) {
    const part = await getComponent(region, spec, signal);
    const doc = document.implementation.createHTMLDocument(spec.title);
    doc.documentElement.lang = 'ja';
    applyComponentTheme(doc.documentElement);
    const meta = doc.createElement('meta');
    meta.charset = 'utf-8';
    const viewport = doc.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, initial-scale=1';
    const policy = doc.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    // 動画は元教材のSVGから一時画像を作って、フレームを描画する。
    const imageSources = spec.blobImages ? "'self' data: blob:" : "'self' data:";
    policy.content = `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src ${imageSources}; base-uri 'none'; form-action 'none'`;
    doc.head.prepend(meta, viewport, policy);

    for (const href of [...spec.styles.map(name => '/css/' + name + '.css'), stylesheetUrl]) {
      const link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      doc.head.append(link);
    }

    for (const name of spec.scripts) {
      const script = doc.createElement('script');
      script.defer = true;
      script.src = '/js/' + name + '.js';
      doc.head.append(script);
    }

    doc.body.className = 'workshop-component';
    const section = doc.createElement('section');
    const article = doc.createElement('article');
    article.append(part);
    section.append(article);
    doc.body.append(section);
    return '<!doctype html>\n' + doc.documentElement.outerHTML;
  }

  function helpDeskFrame(region, signal) {
    const context = { app: 'htmleditor', mode: 'practice', appVersion: '0.11.4', guideRevision: 3 };
    const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const url = new URL('../help-desk/preview/embed.html', location.href);
    url.search = new URLSearchParams(context);
    url.hash = token;
    return {
      url: url.href,
      ready({ data, ports }) {
        if (data?.type !== 'joho-help-desk-embed-v1' || data.token !== token || data.appId !== context.app ||
          data.mode !== context.mode || data.appVersion !== context.appVersion || data.guideRevision !== context.guideRevision) return;
        if (data.state === 'unavailable') return false;
        if (data.state !== 'ready' || ports.length !== 1) return;
        const [port] = ports;
        const syncAppearance = () => port.postMessage({
          type: 'appearance',
          theme: document.documentElement.dataset.theme || 'auto',
          textScale: Math.min(150, Math.round((window.siteTextSize?.scale ?? 100) * 1.15))
        });
        syncAppearance();
        document.addEventListener('joho:display-settings-change', syncAppearance, { signal });
        port.onmessage = ({ data: message }) => {
          if (message?.type === 'close') region.closest('section').querySelector('h2').focus();
        };
        signal.addEventListener('abort', () => port.close(), { once: true });
        return true;
      }
    };
  }

  function waitForControls(frame, region, spec, signal, embeddedFrame) {
    return new Promise((resolve, reject) => {
      let observer;

      function cleanup() {
        observer?.disconnect();
        signal.removeEventListener('abort', abort);
        frame.removeEventListener('load', loaded);
        window.removeEventListener('message', receiveViewerStatus);
      }

      function abort() {
        cleanup();
        reject(signal.reason);
      }

      function loaded() {
        const doc = frame.contentDocument;
        if (!doc?.body?.matches('.workshop-component')) return;
        applyComponentTheme(doc.documentElement);
        try {
          spec.initialize?.(doc);
        } catch (error) {
          cleanup();
          reject(error);
          return;
        }
        function check() {
          if (!doc.querySelector(spec.ready)?.getClientRects().length) return;
          cleanup();
          resolve(doc);
        }
        observer = new MutationObserver(check);
        observer.observe(doc.body, { subtree: true, childList: true, attributes: true });
        check();
      }

      function receiveViewerStatus(event) {
        if (event.source !== frame.contentWindow || event.origin !== 'null') return;
        const ready = embeddedFrame.ready(event);
        if (ready === undefined) return;
        cleanup();
        if (ready) resolve(null);
        else reject(new Error('埋め込みを初期化できませんでした。'));
      }

      if (signal.aborted) {
        abort();
        return;
      }
      signal.addEventListener('abort', abort, { once: true });
      if (embeddedFrame) window.addEventListener('message', receiveViewerStatus);
      else frame.addEventListener('load', loaded);
      region.append(frame);
    });
  }

  function closeComponent() {
    if (!currentComponent) return;
    const { controller, frame, region } = currentComponent;
    currentComponent = null;
    controller.abort();
    frame.remove();
    region.hidden = true;
  }

  async function showComponent(region, spec) {
    const controller = new AbortController();
    const { signal } = controller;
    const frame = document.createElement('iframe');
    const status = region.querySelector('.workshop-embed-status');
    const component = { controller, frame, region };
    currentComponent = component;
    frame.title = spec.title;
    frame.referrerPolicy = 'no-referrer';
    // 教材部品はCanvas処理とサイズ計測に同一出所が必要。専用の埋め込みは別出所として動かす。
    frame.setAttribute('sandbox', spec.sandbox || (spec.makeFrame ? 'allow-scripts' : 'allow-scripts allow-same-origin'));
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.dataset.workshopLoading = '';
    region.hidden = false;
    status.textContent = '操作部品を読み込んでいます。';

    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const embeddedFrame = spec.makeFrame?.(region, signal);
      if (embeddedFrame) frame.src = embeddedFrame.url;
      else frame.srcdoc = await componentDocument(region, spec, signal);
      const doc = await waitForControls(frame, region, spec, signal, embeddedFrame);
      if (signal.aborted) return;
      status.textContent = '';
      delete frame.dataset.workshopLoading;
      frame.removeAttribute('aria-hidden');
      frame.removeAttribute('tabindex');

      if (doc) {
        const measure = () => {
          if (signal.aborted) return;
          const height = Math.ceil(doc.body.getBoundingClientRect().height) + 'px';
          if (frame.style.height === height) return;
          frame.style.height = height;
          notifyResize();
        };
        const observer = new ResizeObserver(measure);
        observer.observe(doc.body);
        signal.addEventListener('abort', () => observer.disconnect(), { once: true });
        measure();
      } else notifyResize();
    } catch (error) {
      if (currentComponent !== component) return;
      frame.remove();
      status.textContent = '操作部品を表示できませんでした。「別タブで開く」から試せます。';
      if (!signal.aborted) console.error('[ict-workshop] 操作部品を読み込めませんでした。', error);
      notifyResize();
    } finally {
      clearTimeout(timeout);
    }
  }

  function notifyResize() {
    document.dispatchEvent(new CustomEvent('joho:lesson-content-resize'));
  }

  function setupHtmlDemo(root) {
    const input = root.querySelector('textarea');
    const iframe = root.querySelector('iframe');
    if (!window.HtmlPreview) return;
    const slide = root.closest('[data-lesson-slide]');
    const button = root.querySelector('[data-workshop-html-apply]');
    const status = root.querySelector('[data-workshop-html-status]');
    const preview = new window.HtmlPreview({ iframe });
    let appliedSource = input.value;
    const render = () => {
      preview.update(input.value);
      appliedSource = input.value;
    };
    const apply = () => {
      render();
      status.textContent = 'プレビューに反映しました。';
    };

    input.addEventListener('input', () => {
      status.textContent = input.value === appliedSource ? '' : 'プレビューに未反映です。';
    });
    button.addEventListener('click', apply);
    document.addEventListener('keydown', event => {
      if (slide.hidden || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
        !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      if (!event.repeat) apply();
    });
    return () => {
      if (!iframe.hasAttribute('srcdoc')) render();
    };
  }

  function loadArcade(slide) {
    const frame = slide.querySelector('iframe[data-workshop-arcade]:not([src])');
    if (!frame) return;
    const startup = new AbortController();
    const { signal } = startup;
    const finishStartup = () => startup.abort();
    const timeout = setTimeout(finishStartup, 12000);
    signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    document.addEventListener('keydown', event => {
      if (event.key === 'Tab') finishStartup();
    }, { capture: true, signal });
    const restoreSlideFocus = () => {
      finishStartup();
      if (!slide.hidden && document.activeElement === frame) {
        slide.querySelector('h2').focus({ preventScroll: true });
      }
    };
    frame.addEventListener('load', () => {
      // 元のアプリを使い、外枠と開始前の案内幅を埋め込み用に調整する。
      const doc = frame.contentDocument;
      if (!doc?.getElementById('setupPanel')) return;
      const style = doc.createElement('style');
      style.textContent = `
        body[data-screen-state] { grid-template-rows: minmax(0, 1fr); }
        body > header, body > footer { display: none; }
        body[data-screen-state="countdown"] #romajiText {
          width: 100%;
          text-align: center;
        }
      `;
      doc.head.append(style);
      if (signal.aborted) return;
      // 起動時の自動フォーカスだけを戻し、クリックやTabで入ったあとの操作はゲームに任せる。
      doc.addEventListener('pointerdown', finishStartup, { capture: true, signal });
      doc.addEventListener('focusin', restoreSlideFocus, { signal });
      if (document.activeElement === frame) restoreSlideFocus();
    });
    frame.src = slide.querySelector('#typing-demo').href;
    frame.parentElement.hidden = false;
  }

  function trackPointerDrag(target, onStart) {
    let drag = null;

    target.addEventListener('pointerdown', event => {
      if (drag || !event.isPrimary || event.button !== 0) return;
      const onMove = onStart(event);
      if (!onMove) return;
      target.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, onMove };
      target.classList.add('is-dragging');
      event.preventDefault();
    });

    const move = event => {
      if (drag?.id === event.pointerId) drag.onMove(event);
    };

    const end = event => {
      if (drag?.id !== event.pointerId) return;
      drag = null;
      target.classList.remove('is-dragging');
    };

    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', event => {
      move(event);
      end(event);
    });
    target.addEventListener('pointercancel', end);
    target.addEventListener('lostpointercapture', end);
  }

  function diagramPoint(svg, clientX, clientY) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  function dragDiagramHandle(svg, handle, event, onDrag) {
    const bounds = handle.getBoundingClientRect();
    const offsetX = event.clientX - bounds.left - bounds.width / 2;
    const offsetY = event.clientY - bounds.top - bounds.height / 2;
    return move => {
      const point = diagramPoint(svg, move.clientX - offsetX, move.clientY - offsetY);
      if (point) onDrag(point.x, point.y);
    };
  }

  function placeDiagramHandle(svg, handle, x, y) {
    const viewBox = svg.viewBox.baseVal;
    handle.style.left = `${(x - viewBox.x) / viewBox.width * 100}%`;
    handle.style.top = `${(y - viewBox.y) / viewBox.height * 100}%`;
  }

  function setupQuadraticDemo(root) {
    const fields = root.querySelector('fieldset');
    const [opening, horizontal, vertical] = fields.querySelectorAll('.workshop-plot-controls input[type="range"]');
    const [openingValue, horizontalValue, verticalValue] = fields.querySelectorAll('[data-workshop-coefficient]');
    const pointNames = fields.querySelectorAll('[data-workshop-point-name]');
    const lineToggle = fields.querySelector('#workshop-line-visible');
    const lineInputs = fields.querySelector('#workshop-line-values');
    const [slope, intercept] = lineInputs.querySelectorAll('input');
    const [slopeValue, interceptValue] = lineInputs.querySelectorAll('[data-workshop-line-value]');
    const lineEquation = root.querySelector('.workshop-line-equation');
    const equation = root.querySelector('.workshop-plot-equation');
    const plot = root.querySelector('.workshop-quadratic-plot');
    const diagram = plot.querySelector('svg');
    const curve = diagram.querySelector('#workshop-parabola-shape');
    const line = diagram.querySelector('#workshop-line-shape');
    const lineStrokes = diagram.querySelectorAll('[data-workshop-plot-drag="line"]');
    const lineHint = root.querySelector('#workshop-line-drag-hint');
    const vertex = plot.querySelector('[data-workshop-vertex-handle]');
    const { width, height } = diagram.viewBox.baseVal;
    const originX = width / 2;
    const originY = height / 2;
    const position = root.querySelector('[data-workshop-vertex-position]');
    const format = value => String(value).replace('-', '−');
    const coefficient = value => value === 1 ? '' : value === -1 ? '−' : format(value);
    const signedTerm = value => value ? ` ${value > 0 ? '+' : '−'} ${Math.abs(value)}` : '';

    const update = () => {
      const a = opening.valueAsNumber;
      const h = horizontal.valueAsNumber;
      const k = vertical.valueAsNumber;
      const xTerm = h ? `(x${signedTerm(-h)})` : 'x';
      const coordinates = `(${format(h)}, ${format(k)})`;
      const pointName = a === 0 ? '基準点' : '頂点';
      openingValue.textContent = format(a);
      horizontalValue.textContent = format(h);
      verticalValue.textContent = format(k);
      for (const label of pointNames) label.textContent = pointName;
      const openingDirection = a === 0 ? '水平な直線' : `${a > 0 ? '上' : '下'}に開く`;
      opening.setAttribute('aria-valuetext', `係数${a}、${openingDirection}`);
      equation.value = a ? `y = ${coefficient(a)}${xTerm}²${signedTerm(k)}` : `y = ${format(k)}`;
      position.textContent = `${pointName} ${coordinates}`;

      // SVGの座標範囲を x = -6〜6、y = -4〜4 とし、二次ベジェ曲線で厳密に描く。
      const svgY = x => originY - (a * (x - h) ** 2 + k);
      const left = svgY(-originX);
      const right = svgY(originX);
      const control = 2 * svgY(0) - (left + right) / 2;
      curve.setAttribute('d', `M0 ${left} Q${originX} ${control} ${width} ${right}`);
      placeDiagramHandle(diagram, vertex, h + originX, originY - k);

      const m = slope.valueAsNumber;
      const b = intercept.valueAsNumber;
      const showLine = lineToggle.checked;
      for (const stroke of lineStrokes) stroke.toggleAttribute('hidden', !showLine);
      lineInputs.hidden = !showLine;
      lineEquation.hidden = !showLine;
      lineHint.hidden = !showLine;
      slopeValue.textContent = format(m);
      interceptValue.textContent = format(b);
      lineEquation.value = m ? `y = ${coefficient(m)}x${signedTerm(b)}` : `y = ${format(b)}`;
      line.setAttribute('y1', originY - (b - m * originX));
      line.setAttribute('y2', originY - (b + m * originX));
      const curveText = `${equation.value}。${pointName} ${coordinates}。`;
      plot.setAttribute('aria-label', showLine ? `${curveText} 直線 ${lineEquation.value} を表示中。` : curveText);
    };

    const moveVertex = (x, y) => {
      horizontal.valueAsNumber = x - originX;
      vertical.valueAsNumber = originY - y;
      update();
    };
    const graphPoint = event => {
      const point = diagramPoint(diagram, event.clientX, event.clientY);
      return point && { x: point.x - originX, y: originY - point.y };
    };
    trackPointerDrag(plot, event => {
      // タッチ時は、ブラウザーが近くの丸印に補正する前の座標で対象を選ぶ。
      const target = event.pointerType === 'touch'
        ? document.elementFromPoint(event.clientX, event.clientY) : event.target;
      if (target === vertex) return dragDiagramHandle(diagram, vertex, event, moveVertex);
      const kind = target?.closest('[data-workshop-plot-drag]')?.dataset.workshopPlotDrag;
      const start = graphPoint(event);
      if (!kind || !start) return null;

      // 線の周囲をつかんだ場合も、つかんだ位置と線のずれを保つ。
      let input;
      let valueAt;
      if (kind === 'opening') {
        const h = horizontal.valueAsNumber;
        const k = vertical.valueAsNumber;
        const distance = x => Math.max(.6, Math.abs(x - h));
        const offset = k + opening.valueAsNumber * distance(start.x) ** 2 - start.y;
        input = opening;
        valueAt = (x, y) => (y + offset - k) / distance(x) ** 2;
      } else {
        const m = slope.valueAsNumber;
        const b = intercept.valueAsNumber;
        const offset = m * start.x + b - start.y;
        const distanceFromIntercept = Math.abs(start.x) * Math.hypot(1, m);
        if (distanceFromIntercept <= 2.4) {
          input = intercept;
          valueAt = (x, y) => y + offset - m * x;
        } else {
          const side = Math.sign(start.x);
          input = slope;
          // 縦軸を横切っても傾きが急に反転しないよう、つかんだ側で計算する。
          valueAt = (x, y) => (y + offset - b) / (side * Math.max(.35, x * side));
        }
      }

      return move => {
        const point = graphPoint(move);
        if (!point) return;
        input.valueAsNumber = valueAt(point.x, point.y);
        update();
      };
    });
    fields.addEventListener('input', update);
    update();
    fields.disabled = false;
  }

  function setupReflectionDemo(root) {
    const fields = root.querySelector('fieldset');
    const slider = fields.querySelector('input');
    const incidentMedium = fields.querySelector('#workshop-incident-medium');
    const exitMedium = fields.querySelector('#workshop-exit-medium');
    const criticalAngle = fields.querySelector('#workshop-critical-angle');
    const diagram = root.querySelector('svg');
    const description = diagram.querySelector('desc');
    const normal = diagram.querySelector('[data-workshop-normal]');
    const mirror = diagram.querySelector('[data-workshop-mirror]');
    const incidentRay = diagram.querySelector('[data-workshop-incident-ray]');
    const incidentHandle = root.querySelector('[data-workshop-incident-handle]');
    const reflectedRay = diagram.querySelector('[data-workshop-reflected-ray]');
    const refractedRay = diagram.querySelector('[data-workshop-refracted-ray]');
    const incidentArc = diagram.querySelector('[data-workshop-incident-arc]');
    const reflectedArc = diagram.querySelector('[data-workshop-reflected-arc]');
    const refractedArc = diagram.querySelector('[data-workshop-refracted-arc]');
    const incidentAngle = root.querySelector('[data-workshop-incident-angle]');
    const reflectedAngle = root.querySelector('[data-workshop-reflected-angle]');
    const refractedAngle = root.querySelector('[data-workshop-refracted-angle]');
    const incidentLabel = diagram.querySelector('[data-workshop-incident-label]');
    const exitLabel = diagram.querySelector('[data-workshop-exit-label]');
    const originX = 220;
    const originY = 116;
    const arcRadius = 42;
    const origin = `${originX} ${originY}`;
    const degrees = (radians, decimals = 1) => Number((radians * 180 / Math.PI).toFixed(decimals));
    const rayLength = cosine => Math.min(152, 90 / cosine);

    const update = () => {
      const angle = slider.valueAsNumber;
      const radians = angle * Math.PI / 180;
      const sine = Math.sin(radians);
      const cosine = Math.cos(radians);
      const upperLength = rayLength(cosine);
      const upperPoint = (side, distance) => `${originX + side * distance * sine} ${originY - distance * cosine}`;
      const arcStart = `M${originX} ${originY - arcRadius}A${arcRadius} ${arcRadius} 0 0`;
      const incidentX = originX - upperLength * sine;
      const incidentY = originY - upperLength * cosine;

      const isMirror = exitMedium.value === 'mirror';
      const n1 = Number(incidentMedium.value);
      const n2 = Number(exitMedium.value);
      const showReflection = isMirror || n1 !== n2;
      const critical = !isMirror && n1 > n2 ? Math.asin(n2 / n1) : null;
      const refractedSine = isMirror ? 0 : n1 * sine / n2;
      const isTotalReflection = refractedSine > 1 + Number.EPSILON * 4;
      const showRefraction = !isMirror && !isTotalReflection;
      const incidentName = incidentMedium.selectedOptions[0].label;
      const exitName = exitMedium.selectedOptions[0].label;

      incidentRay.setAttribute('points', `${incidentX} ${incidentY} ${upperPoint(-1, upperLength * .55)} ${origin}`);
      reflectedRay.setAttribute('points', `${origin} ${upperPoint(1, upperLength * .72)} ${upperPoint(1, upperLength)}`);
      incidentArc.setAttribute('d', `${arcStart} 0 ${upperPoint(-1, arcRadius)}`);
      reflectedArc.setAttribute('d', `${arcStart} 1 ${upperPoint(1, arcRadius)}`);
      placeDiagramHandle(diagram, incidentHandle, incidentX, incidentY);
      diagram.classList.toggle('is-normal-incidence', angle === 0);
      reflectedRay.toggleAttribute('hidden', !showReflection);
      reflectedArc.toggleAttribute('hidden', !showReflection);
      refractedRay.toggleAttribute('hidden', !showRefraction);
      refractedArc.toggleAttribute('hidden', !showRefraction);
      mirror.toggleAttribute('hidden', !isMirror);
      normal.setAttribute('d', `M${originX} 18V${isMirror ? originY : 214}`);
      incidentLabel.textContent = `${incidentName} n=${incidentMedium.value}`;
      exitLabel.textContent = isMirror ? exitName : `${exitName} n=${exitMedium.value}`;

      incidentAngle.textContent = `${angle}°`;
      reflectedAngle.textContent = showReflection ? `${angle}°` : '—';
      slider.setAttribute('aria-valuetext', `${angle}度`);
      criticalAngle.hidden = critical === null;
      criticalAngle.textContent = critical === null ? '' : `臨界角 ${degrees(critical, 2)}°`;
      let transmitted = isTotalReflection ? '全反射し、屈折光はありません。' : '平面鏡で反射します。';
      if (showRefraction) {
        const refraction = Math.asin(Math.min(1, refractedSine));
        const refractionDegrees = degrees(refraction);
        const refractedCosine = Math.cos(refraction);
        const lowerLength = rayLength(refractedCosine);
        const lowerPoint = distance => `${originX + distance * refractedSine} ${originY + distance * refractedCosine}`;
        refractedRay.setAttribute('points', `${origin} ${lowerPoint(lowerLength * .55)} ${lowerPoint(lowerLength)}`);
        refractedArc.setAttribute('d', `M${originX} ${originY + arcRadius}A${arcRadius} ${arcRadius} 0 0 0 ${lowerPoint(arcRadius)}`);
        refractedAngle.textContent = `${refractionDegrees}°`;
        transmitted = showReflection ? `屈折角は${refractionDegrees}度です。` : '同じ媒質を光が直進します。';
      } else {
        refractedAngle.textContent = isTotalReflection ? '全反射' : '—';
      }
      const reflection = showReflection ? `反射角は${angle}度。` : '';
      description.textContent = `${incidentName}から${exitName}へ入射。入射角は${angle}度。${reflection}${transmitted}`;
    };

    const moveIncidentHandle = (x, y) => {
      const left = Math.max(0, originX - x);
      const above = Math.max(0, originY - y);
      slider.valueAsNumber = Math.atan2(left, above) * 180 / Math.PI;
      update();
    };
    trackPointerDrag(incidentHandle, event => dragDiagramHandle(diagram, incidentHandle, event, moveIncidentHandle));
    fields.addEventListener('input', update);
    update();
    fields.disabled = false;
  }

  function renderWardMap(root, { viewBox, wards }) {
    const metric = root.querySelector('#workshop-map-metric');
    const wardSelect = root.querySelector('#workshop-map-ward');
    const legend = root.querySelector('.workshop-map-legend');
    const map = root.querySelector('svg');
    const shapes = map.querySelector('[data-workshop-ward-shapes]');
    const name = root.querySelector('[data-workshop-ward-name]');
    const population = root.querySelector('[data-workshop-ward-population]');
    const area = root.querySelector('[data-workshop-ward-area]');
    const density = root.querySelector('[data-workshop-ward-density]');
    const densityFormat = new Intl.NumberFormat('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const areaFormat = new Intl.NumberFormat('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const scales = {
      population: {
        unit: '人', limits: [200000, 400000, 600000, Infinity],
        labels: ['20万未満', '20万以上40万未満', '40万以上60万未満', '60万以上']
      },
      density: {
        unit: '人/km²', limits: [10000, 15000, 20000, Infinity],
        labels: ['1万未満', '1万以上1.5万未満', '1.5万以上2万未満', '2万以上']
      }
    };

    map.setAttribute('viewBox', viewBox);
    const entries = new Map();
    for (const ward of wards) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', ward.path);
      path.dataset.wardCode = ward.code;
      const title = document.createElementNS(path.namespaceURI, 'title');
      title.textContent = ward.name;
      path.append(title);
      shapes.append(path);
      wardSelect.add(new Option(ward.name, ward.code));
      entries.set(ward.code, { ward, path });
    }

    const recolor = () => {
      const key = metric.value;
      const { unit, limits, labels } = scales[key];
      for (const { ward, path } of entries.values()) {
        path.dataset.tone = limits.findIndex(limit => ward[key] < limit);
      }
      legend.replaceChildren(...labels.map((label, index) => {
        const item = document.createElement('li');
        item.dataset.tone = index;
        item.textContent = label;
        return item;
      }));
      legend.setAttribute('aria-label', `${metric.selectedOptions[0].textContent}の凡例（${unit}）`);
    };

    const selectWard = () => {
      const { ward, path } = entries.get(wardSelect.value);
      shapes.querySelector('.is-selected')?.classList.remove('is-selected');
      path.classList.add('is-selected');
      shapes.append(path);
      name.textContent = ward.name;
      population.textContent = `${ward.population.toLocaleString('ja-JP')}人`;
      area.textContent = `${areaFormat.format(ward.area)}km²`;
      density.textContent = `${densityFormat.format(ward.density)}人/km²`;
    };

    metric.addEventListener('change', recolor);
    wardSelect.addEventListener('change', selectWard);
    shapes.addEventListener('click', event => {
      const path = event.target.closest('[data-ward-code]');
      if (!path) return;
      wardSelect.value = path.dataset.wardCode;
      selectWard();
    });

    wardSelect.value = '13104'; // 会場と同じ新宿区から始める。
    recolor();
    selectWard();
  }

  async function setupWardMap(root) {
    const status = root.querySelector('[data-workshop-map-status]');
    status.textContent = '地図を読み込んでいます。';
    try {
      const response = await fetch(root.dataset.workshopMapSource, { mode: 'same-origin' });
      if (!response.ok) throw new Error('東京23区の地図データを取得できませんでした。');
      renderWardMap(root, await response.json());
      root.querySelector('[data-workshop-map-content]').hidden = false;
      status.textContent = '';
      notifyResize();
    } catch (error) {
      status.textContent = '地図を読み込めませんでした。ページを再読み込みしてください。';
      console.error('[ict-workshop] 地図を読み込めませんでした。', error);
    }
  }

  function setupCreationPrompt(dialog) {
    const group = dialog.closest('[data-lesson-view-group]');
    const title = dialog.querySelector('#workshop-prompt-title');
    const starter = dialog.querySelector('[data-workshop-prompt-starter]');
    const decision = dialog.querySelector('[data-workshop-prompt-decision]');
    const prompts = Array.from(dialog.querySelectorAll('[data-workshop-prompt]'));
    const status = dialog.querySelector('[data-workshop-prompt-status]');

    function showPrompt(view) {
      const selected = prompts.find(prompt => prompt.dataset.workshopPrompt === view);
      if (!selected) return;
      title.textContent = selected.dataset.workshopPromptTitle;
      starter.textContent = selected.dataset.workshopPromptQuestion;
      decision.textContent = selected.dataset.workshopPromptRequirement;
      prompts.forEach(prompt => { prompt.hidden = prompt !== selected; });
      status.textContent = '';
    }

    showPrompt(group.dataset.lessonCurrentView || group.dataset.lessonDefaultView);
    document.addEventListener('joho:lesson-view-change', ({ detail }) => {
      if (detail.group === group) showPrompt(detail.value);
    });

    dialog.querySelector('[data-workshop-prompt-copy]').addEventListener('click', async () => {
      const selected = prompts.find(prompt => !prompt.hidden);
      try {
        await navigator.clipboard.writeText(selected.textContent.trim());
        if (dialog.open && !selected.hidden) status.textContent = 'プロンプトをコピーしました。';
      } catch {
        if (!dialog.open || selected.hidden) return;
        const range = document.createRange();
        range.selectNodeContents(selected);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = '本文を選択しました。端末のコピー操作を使ってください。';
      }
    });

    dialog.addEventListener('close', () => { status.textContent = ''; });
  }

  setupHeaderMenus();
  setupThemeMenu();
  const htmlContainer = document.querySelector('[data-workshop-html]');
  const showHtmlPreview = setupHtmlDemo(htmlContainer);
  const quadraticDemo = document.querySelector('[data-workshop-quadratic]');
  const reflectionDemo = document.querySelector('[data-workshop-reflection]');
  const mapDemo = document.querySelector('[data-workshop-map-source]');
  if (quadraticDemo) setupQuadraticDemo(quadraticDemo);
  if (reflectionDemo) setupReflectionDemo(reflectionDemo);
  if (mapDemo) setupWardMap(mapDemo);
  const creationPrompt = document.querySelector('#workshop-creation-prompt');
  if (creationPrompt) setupCreationPrompt(creationPrompt);

  document.addEventListener('joho:lesson-slide-change', event => {
    const { deck, slide } = event.detail || {};
    if (!deck || !slide) return;
    updateSectionNavigation ??= setupSectionNavigation(deck);
    updateSectionNavigation(slide);

    if (slide.contains(htmlContainer)) showHtmlPreview?.();
    loadArcade(slide);
    const preview = slide.querySelector('iframe[data-workshop-slide-preview]:not([src])');
    if (preview) preview.src = preview.dataset.workshopSlidePreview;

    const region = slide.querySelector('[data-workshop-embed]');
    if (region === currentComponent?.region) return;
    closeComponent();
    if (region && canLoadComponents) showComponent(region, components[region.dataset.workshopEmbed]);
  });
})();
