(() => {
  'use strict';

  const components = {
    sound: {
      source: '/dr31.html',
      selector: '[data-sound-pcm][data-stage="1"]',
      ready: '[id^="dr-pcm-sample-rate-"]',
      title: '標本化周波数と波形の操作',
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
      selector: '[data-video-rate]',
      ready: '[data-video-rate-input]',
      title: '動画のフレームレートの比較',
      styles: ['digital-representation', 'video-representation'],
      scripts: ['image-core', 'video-core', 'bird-frames', 'video-lessons'],
      omit: '.vd-observation, :scope > .vd-hint'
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
    logic: {
      ready: '.logic-editor-port',
      title: '半加算回路の配線実習',
      styles: ['logic-circuits'],
      scripts: ['logic-core', 'logic-renderer', 'logic-editor'],
      initialize: initializeLogicDemo
    },
    molecule: {
      frameUrl: '../tools/bunshi/index.html?embed=workshop&v=2',
      title: '分子模型エディタの3D模型'
    }
  };

  const stylesheetUrl = document.querySelector('link[href^="./workshop.css"]').href;
  const sectionLinks = document.querySelectorAll('.workshop-sections a');
  const canLoadComponents = ['http:', 'https:'].includes(location.protocol);
  let currentComponent = null;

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
    doc.documentElement.className = 'workshop-component-root';
    const meta = doc.createElement('meta');
    meta.charset = 'utf-8';
    const viewport = doc.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, initial-scale=1';
    const policy = doc.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'";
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

  function waitForControls(frame, region, spec, signal) {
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
        if (event.data?.type !== 'joho:bunshi-workshop') return;
        cleanup();
        if (event.data.ready === true) resolve(null);
        else reject(new Error('3D表示を初期化できませんでした。'));
      }

      if (signal.aborted) {
        abort();
        return;
      }
      signal.addEventListener('abort', abort, { once: true });
      if (spec.frameUrl) window.addEventListener('message', receiveViewerStatus);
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
    // 教材部品はCanvas処理とサイズ計測に同一出所が必要。分子模型は別出所として動かす。
    frame.setAttribute('sandbox', spec.frameUrl ? 'allow-scripts' : 'allow-scripts allow-same-origin');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.dataset.workshopLoading = '';
    region.hidden = false;
    status.textContent = '操作部品を読み込んでいます。';

    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      if (spec.frameUrl) frame.src = spec.frameUrl;
      else frame.srcdoc = await componentDocument(region, spec, signal);
      const doc = await waitForControls(frame, region, spec, signal);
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
    const preview = new window.HtmlPreview({ iframe });
    let updateTimer = 0;
    const update = () => preview.update(input.value);

    input.addEventListener('input', event => {
      clearTimeout(updateTimer);
      if (!event.isComposing) updateTimer = setTimeout(update, 180);
    });
    return () => {
      if (!iframe.hasAttribute('srcdoc')) update();
    };
  }

  function setupLineDemo(root) {
    const fields = root.querySelector('fieldset');
    const [slope, intercept] = fields.querySelectorAll('input');
    const [slopeValue, interceptValue] = fields.querySelectorAll('[data-workshop-coefficient]');
    const equation = root.querySelector('output');
    const plot = root.querySelector('.workshop-line-plot');

    const update = () => {
      const a = slope.valueAsNumber;
      const b = intercept.valueAsNumber;
      slopeValue.textContent = a;
      interceptValue.textContent = b;
      equation.value = `y = ${a}x ${b < 0 ? '−' : '+'} ${Math.abs(b)}`;
      plot.style.setProperty('--workshop-slope-angle', `${-Math.atan(a) * 180 / Math.PI}deg`);
      plot.style.setProperty('--workshop-intercept-offset', `${b * 100 / 6}%`);
      plot.setAttribute('aria-label', `傾き${a}、y切片${b}の直線`);
    };

    fields.addEventListener('input', update);
    update();
    fields.disabled = false;
  }

  function setupCountDemo(root) {
    const fields = root.querySelector('fieldset');
    const rows = Array.from(fields.querySelectorAll('.workshop-count-row'), row => ({
      input: row.querySelector('input'),
      bar: row.querySelector('.workshop-count-bar')
    }));
    const guide = root.querySelector('.workshop-count-range');
    const averageLabel = fields.querySelector('output span');
    const averageValue = fields.querySelector('output strong');
    const format = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });
    const rangeText = guide.textContent;

    const update = () => {
      let count = 0;
      let total = 0;
      let hasError = false;
      for (const { input, bar } of rows) {
        const invalid = !input.validity.valid;
        const value = input.valueAsNumber;
        const included = !invalid && Number.isFinite(value);
        input.setAttribute('aria-invalid', String(invalid));
        bar.style.setProperty('--workshop-count', included ? value : 0);
        hasError ||= invalid;
        if (included) {
          count += 1;
          total += value;
        }
      }
      guide.textContent = hasError ? '0〜30回の整数を入力してください。' : rangeText;
      guide.classList.toggle('has-error', hasError);
      averageLabel.textContent = count ? `${count}班の平均` : '集計できる値を入力';
      averageValue.textContent = count ? `${format.format(total / count)}回` : '—';
    };

    fields.addEventListener('input', update);
    fields.querySelector('button').addEventListener('click', () => {
      for (const { input } of rows) input.value = input.defaultValue;
      update();
    });
    update();
    fields.disabled = false;
  }

  const htmlContainer = document.querySelector('[data-workshop-html]');
  const showHtmlPreview = setupHtmlDemo(htmlContainer);
  const lineDemo = document.querySelector('[data-workshop-line]');
  const countDemo = document.querySelector('[data-workshop-counts]');
  if (lineDemo) setupLineDemo(lineDemo);
  if (countDemo) setupCountDemo(countDemo);

  document.addEventListener('joho:lesson-slide-change', event => {
    const slide = event.detail?.slide;
    if (!slide) return;
    const group = slide.dataset.lessonSlideGroup;
    sectionLinks.forEach(link => {
      if (link.hash === `#${group}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });

    if (slide.contains(htmlContainer)) showHtmlPreview?.();
    const region = slide.querySelector('[data-workshop-embed]');
    if (region === currentComponent?.region) return;
    closeComponent();
    if (region && canLoadComponents) showComponent(region, components[region.dataset.workshopEmbed]);
  });
})();
