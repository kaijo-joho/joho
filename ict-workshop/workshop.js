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
      ready: '.logic-input-controls button',
      title: '複合回路と真理値表の操作',
      styles: ['logic-circuits'],
      scripts: ['logic-core', 'logic-renderer', 'logic-widgets', 'logic-lessons']
    }
  };

  const stylesheetUrl = document.querySelector('link[href^="./workshop.css"]').href;
  const sectionLinks = document.querySelectorAll('[data-workshop-section]');
  const canLoadComponents = ['http:', 'https:'].includes(location.protocol);
  let currentComponent = null;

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

  function waitForControls(frame, region, selector, signal) {
    return new Promise((resolve, reject) => {
      let observer;

      function cleanup() {
        observer?.disconnect();
        signal.removeEventListener('abort', abort);
        frame.removeEventListener('load', loaded);
      }

      function abort() {
        cleanup();
        reject(signal.reason);
      }

      function loaded() {
        const doc = frame.contentDocument;
        if (!doc?.body?.matches('.workshop-component')) return;
        function check() {
          if (!doc.querySelector(selector)?.getClientRects().length) return;
          cleanup();
          resolve(doc);
        }
        observer = new MutationObserver(check);
        observer.observe(doc.body, { subtree: true, childList: true, attributes: true });
        check();
      }

      if (signal.aborted) {
        abort();
        return;
      }
      signal.addEventListener('abort', abort, { once: true });
      frame.addEventListener('load', loaded);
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
    // 同一出所は画像のCanvas処理と表示サイズの計測に使う。
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.dataset.workshopLoading = '';
    region.hidden = false;
    status.textContent = '操作部品を読み込んでいます。';

    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      frame.srcdoc = await componentDocument(region, spec, signal);
      const doc = await waitForControls(frame, region, spec.ready, signal);
      if (signal.aborted) return;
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
      status.textContent = '';
      delete frame.dataset.workshopLoading;
      frame.removeAttribute('aria-hidden');
      frame.removeAttribute('tabindex');
      measure();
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

  function setupTypingDemo(root) {
    // 公開版「ホーム列」(AR-STEP1) の出題データから、研修用に選んだ5語。
    const words = [['朝', 'asa'], ['坂', 'saka'], ['笹', 'sasa'], ['傘', 'kasa'], ['母', 'haha']];
    const input = root.querySelector('input');
    const word = root.querySelector('[data-typing-word]');
    const matched = root.querySelector('[data-typing-matched]');
    const remaining = root.querySelector('[data-typing-remaining]');
    const progress = root.querySelector('[data-typing-progress]');
    const feedback = root.querySelector('[data-typing-feedback]');
    const reset = root.querySelector('[data-typing-reset]');
    let completed = 0;

    function update() {
      const target = words[completed];
      word.textContent = target?.[0] || '練習完了';
      matched.textContent = '';
      remaining.textContent = target?.[1] || '';
      progress.textContent = completed + ' / ' + words.length + '語';
      input.value = '';
      input.disabled = !target;
      input.removeAttribute('aria-invalid');
      feedback.textContent = target ? '' : '5語を入力できました。';
    }

    input.addEventListener('input', event => {
      if (event.isComposing || completed >= words.length) return;
      const expected = words[completed][1];
      const value = input.value.toLowerCase();
      if (value === expected) {
        completed += 1;
        update();
        if (input.disabled) reset.focus({ preventScroll: true });
        return;
      }
      let correct = 0;
      while (correct < value.length && value[correct] === expected[correct]) correct += 1;
      matched.textContent = expected.slice(0, correct);
      remaining.textContent = expected.slice(correct);
      const invalid = correct < value.length;
      input.setAttribute('aria-invalid', String(invalid));
      feedback.textContent = invalid ? '表示された綴りを確認してください。' : '';
    });

    reset.addEventListener('click', () => {
      completed = 0;
      update();
      input.focus({ preventScroll: true });
    });

    reset.disabled = false;
    update();
  }

  function setupMoleculeDemo(root) {
    const canvas = root.querySelector('canvas');
    const context = canvas.getContext('2d');
    const model = window.BUNSHI_COORDS?.OCCO;
    if (!context || !model) {
      root.querySelector('[data-molecule-feedback]').textContent = '模型を表示できませんでした。「別タブで開く」から確認できます。';
      return;
    }

    const [horizontal, vertical] = root.querySelectorAll('input[type="range"]');
    const { width, height } = canvas;
    const center = [0, 1, 2].map(axis =>
      model.a.reduce((total, atom) => total + atom[axis + 1], 0) / model.a.length);
    const atoms = model.a.map(([element, ...xyz]) => ({
      element,
      xyz: xyz.map((value, axis) => value - center[axis])
    }));
    const scale = (Math.min(width, height) / 2 - 65) / Math.max(...atoms.map(atom => Math.hypot(...atom.xyz)));
    const colors = { C: '#384452', O: '#bd3638', H: '#edf1f3' };

    function draw() {
      const yaw = Number(horizontal.value) * Math.PI / 180;
      const pitch = Number(vertical.value) * Math.PI / 180;
      horizontal.setAttribute('aria-valuetext', horizontal.value + '度');
      vertical.setAttribute('aria-valuetext', vertical.value + '度');

      const positions = atoms.map(({ element, xyz: [x, y, z] }) => {
        const zRotated = z * Math.cos(yaw) - x * Math.sin(yaw);
        return {
          element,
          x: width / 2 + (x * Math.cos(yaw) + z * Math.sin(yaw)) * scale,
          y: height / 2 - (y * Math.cos(pitch) - zRotated * Math.sin(pitch)) * scale,
          depth: y * Math.sin(pitch) + zRotated * Math.cos(pitch)
        };
      });

      context.clearRect(0, 0, width, height);
      context.lineCap = 'round';
      context.lineWidth = 13;
      context.strokeStyle = '#87939b';
      for (const [start, end] of model.b) {
        context.beginPath();
        context.moveTo(positions[start].x, positions[start].y);
        context.lineTo(positions[end].x, positions[end].y);
        context.stroke();
      }

      context.font = 'bold 22px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 2;
      for (const { x, y, element } of positions.sort((a, b) => a.depth - b.depth)) {
        context.beginPath();
        context.arc(x, y, element === 'H' ? 17 : 24, 0, Math.PI * 2);
        context.fillStyle = colors[element];
        context.fill();
        context.stroke();
        context.fillStyle = element === 'H' ? '#25323c' : '#fff';
        context.fillText(element, x, y);
      }
    }

    for (const input of [horizontal, vertical]) {
      input.disabled = false;
      input.addEventListener('input', draw);
    }
    draw();
  }

  const htmlContainer = document.querySelector('[data-workshop-html]');
  const showHtmlPreview = setupHtmlDemo(htmlContainer);
  setupTypingDemo(document.querySelector('[data-workshop-typing]'));
  setupMoleculeDemo(document.querySelector('[data-workshop-molecule]'));

  document.addEventListener('joho:lesson-slide-change', event => {
    const slide = event.detail?.slide;
    if (!slide) return;
    const group = slide.dataset.workshopGroup || 'main';
    sectionLinks.forEach(link => {
      if (link.dataset.workshopSection === group) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });

    if (slide.contains(htmlContainer)) showHtmlPreview?.();
    const region = slide.querySelector('[data-workshop-embed]');
    if (region === currentComponent?.region) return;
    closeComponent();
    if (region && canLoadComponents) showComponent(region, components[region.dataset.workshopEmbed]);
  });
})();
