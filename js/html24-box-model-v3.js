(() => {
  for (const demo of document.querySelectorAll('[data-box-model-demo]')) {
    const status = demo.querySelector('[data-box-status]');
    let activeMeasure;

    function clearActive() {
      activeMeasure?.removeAttribute('data-active');
      activeMeasure = undefined;
      delete demo.dataset.active;
    }

    const resetInputs = [...demo.querySelectorAll('[data-box-property]')].map(row => {
      const name = row.dataset.boxProperty;
      const input = row.querySelector('input');
      const measure = demo.querySelector(`[data-box-measure="${name}"]`);
      const label = measure.querySelector('b');
      const buttons = [...row.querySelectorAll('[data-box-step]')];
      const min = Number(input.min);
      const max = Number(input.max);
      const initial = Number(input.defaultValue);
      let value = initial;

      function render(next, syncInput = true) {
        value = next;
        if (syncInput) input.value = String(value);
        demo.style.setProperty(`--box-${name}`, `${value}px`);
        if (label) label.textContent = String(value);
        else measure.style.setProperty('--edge-size', `${value}px`);
        measure.toggleAttribute('data-short', value < 8);
        measure.toggleAttribute('data-zero', value === 0);
        for (const button of buttons) {
          const limit = Number(button.dataset.boxStep) > 0 ? max : min;
          button.setAttribute('aria-disabled', String(value === limit));
        }
      }

      input.addEventListener('input', event => {
        if (!event.isComposing && input.validity.valid && /^\d+$/.test(input.value)) {
          render(input.valueAsNumber, false);
        }
      });
      const restoreInput = () => { input.value = String(value); };
      input.addEventListener('blur', restoreInput);
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.isComposing) restoreInput();
      });

      row.addEventListener('focusin', () => {
        clearActive();
        demo.dataset.active = name;
        measure.setAttribute('data-active', '');
        activeMeasure = measure;
      });
      row.addEventListener('focusout', event => {
        if (!row.contains(event.relatedTarget) && activeMeasure === measure) clearActive();
      });

      for (const button of buttons) {
        button.addEventListener('click', () => {
          const next = value + Number(button.dataset.boxStep);
          if (next < min || next > max) return;
          render(next);
          status.value = `${name}: ${next}px`;
        });
      }

      const reset = () => render(initial);
      reset();
      return reset;
    });

    demo.querySelector('[data-box-reset]').addEventListener('click', () => {
      resetInputs.forEach(reset => reset());
      clearActive();
      status.value = '余白を初期値に戻しました。';
    });

    demo.hidden = false;
  }

  const tablist = document.querySelector('[data-box-tabs]');
  if (!tablist) return;
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));

  function select(index) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
  }

  tabs.forEach((tab, i) => {
    const panel = panels[i];
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => select(i));
  });
  // The diagram has no interactive content; make its panel reachable by Tab.
  document.getElementById('box-panel-figure').tabIndex = 0;

  tablist.addEventListener('keydown', event => {
    const i = tabs.indexOf(event.target);
    if (i < 0) return;
    let next;
    if (event.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (i + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    select(next);
    tabs[next].focus();
  });

  select(Math.max(0, tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true')));
  tablist.hidden = false;
})();
