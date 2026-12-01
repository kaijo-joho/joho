(() => {
  'use strict';

  const publicOrigin = 'https://joho.kaijo.ed.jp';
  const embeds = {
    sound: {
      path: '/dr31.html', hash: '#headline_3',
      surface: '[data-sound-pcm][data-stage="1"]', control: 'input[type="range"]',
      title: '音のデジタル表現の操作'
    },
    image: {
      path: '/dr41.html', hash: '#headline_2',
      surface: '[data-image-explorer]', control: '[data-image-resolution]',
      title: '画像の解像度と階調の操作'
    },
    video: {
      path: '/dr42.html', hash: '#headline_2',
      surface: '[data-video-rate]', control: '[data-video-rate-input]',
      title: '動画のフレームレートの操作'
    },
    css: {
      path: '/html26.html', hash: '#headline_2',
      surface: '[data-lab="page"]', control: '#page-padding',
      title: 'CSSでページの幅と余白を変える操作'
    },
    typing: {
      path: '/typing/', hash: '',
      surface: 'main', control: '#modeDetailPanel .detailStartBtn',
      title: 'Typing Quest公開版のプレイ'
    }
  };

  const stylesheetUrl = new URL('./workshop.css', document.baseURI);

  function findSurface(frame, spec) {
    const doc = frame.contentDocument;
    if (doc?.readyState !== 'complete' || doc.location.pathname !== spec.path) return null;
    const surface = doc.querySelector(spec.surface);
    const control = surface?.querySelector(spec.control);
    if (!control?.getClientRects().length) return null;
    return surface;
  }

  function prepareSurface(surface, key) {
    const doc = surface.ownerDocument;
    surface.dataset.workshopFocusTarget = '';
    // 要素は移動しない。元のイベント処理を保ち、選んだ操作部への経路を表示する。
    for (let element = surface; element && element !== doc.documentElement; element = element.parentElement) {
      element.dataset.workshopFocusPath = '';
    }
    doc.documentElement.dataset.workshopFrame = key;
    const style = doc.createElement('link');
    style.rel = 'stylesheet';
    style.href = stylesheetUrl.href;
    return style;
  }

  function mount(container) {
    const key = container.dataset.workshopDemo;
    const spec = embeds[key];
    if (!spec) return null;
    const source = new URL(container.querySelector('[data-workshop-source]').href);
    if (source.origin !== publicOrigin || source.pathname !== spec.path ||
        source.hash !== spec.hash || source.search) return null;

    const button = container.querySelector('[data-workshop-open]');
    const region = container.querySelector('[data-workshop-frame-region]');
    const status = region.querySelector('[data-workshop-status]');
    const initialLabel = button.textContent;
    const slide = container.closest('[data-lesson-slide]');
    const frameUrl = new URL(spec.path + spec.hash, location.origin);
    let frame = null;
    let retry = 0;
    let timeout = 0;

    function clearTimers() {
      clearTimeout(retry);
      clearTimeout(timeout);
    }

    function close() {
      clearTimers();
      frame?.remove();
      frame = null;
      region.hidden = true;
      status.textContent = '';
      button.textContent = initialLabel;
      button.setAttribute('aria-expanded', 'false');
    }

    function open() {
      const current = document.createElement('iframe');
      frame = current;
      current.title = spec.title;
      current.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      current.referrerPolicy = 'no-referrer';
      current.setAttribute('aria-hidden', 'true');
      current.tabIndex = -1;
      current.dataset.workshopLoading = '';
      current.src = frameUrl.href;
      region.hidden = false;
      status.textContent = '操作画面を読み込んでいます。';
      button.setAttribute('aria-expanded', 'true');
      button.textContent = '埋め込みを閉じる';

      function fail() {
        if (frame !== current) return;
        close();
        region.hidden = false;
        status.textContent = 'ページ内で操作画面を開けませんでした。「別タブで開く」から操作できます。';
      }

      function locate() {
        if (frame !== current) return;
        const surface = findSurface(current, spec);
        if (!surface) {
          retry = setTimeout(locate, 120);
          return;
        }
        const style = prepareSurface(surface, key);
        style.addEventListener('load', () => {
          if (frame !== current) return;
          clearTimers();
          current.removeAttribute('aria-hidden');
          current.removeAttribute('tabindex');
          delete current.dataset.workshopLoading;
          status.textContent = '';
          document.dispatchEvent(new CustomEvent('joho:lesson-content-resize'));
        }, { once: true });
        style.addEventListener('error', fail, { once: true });
        surface.ownerDocument.head.append(style);
      }

      timeout = setTimeout(fail, 14000);
      region.append(current);
      locate();
    }

    button.addEventListener('click', () => {
      if (frame) close();
      else open();
    });
    button.hidden = false;
    return { slide, close };
  }

  const activeEmbeds = ['http:', 'https:'].includes(location.protocol)
    ? Array.from(document.querySelectorAll('[data-workshop-demo]'), mount).filter(Boolean)
    : [];
  const sectionLinks = document.querySelectorAll('[data-workshop-section]');

  document.addEventListener('joho:lesson-slide-change', event => {
    const slide = event.detail?.slide;
    if (!slide) return;
    const group = slide.dataset.workshopGroup || 'main';
    sectionLinks.forEach(link => {
      if (link.dataset.workshopSection === group) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    // 他のスライドに移ると、動画やタイピングを含む実演を停止する。
    activeEmbeds.forEach(embed => {
      if (embed.slide !== slide) embed.close();
    });
  });
})();
