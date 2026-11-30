(() => {
  const sides = ['top', 'right', 'bottom', 'left'];

  for (const demo of document.querySelectorAll('[data-box-model-demo]')) {
    const picker = demo.querySelector('[data-box-sides]');
    const status = demo.querySelector('[data-box-status]');
    let side = picker?.querySelector('input:checked')?.value ?? '';

    const editors = [...demo.querySelectorAll('[data-box-property]')].map(row => {
      const name = row.dataset.boxProperty;
      const input = row.querySelector('input');
      const measure = demo.querySelector(`[data-box-measure="${name}"]`);
      const edgeLabel = demo.querySelector(`[data-box-label="${name}"]`);
      const combinedValue = measure.querySelector('b');
      const buttons = [...row.querySelectorAll('[data-box-step]')];
      const min = Number(input.min);
      const max = Number(input.max);
      const initialValue = Number(input.defaultValue);
      const values = new Map((picker ? sides : ['']).map(edge => [edge, initialValue]));
      const property = (edge = side) => edge ? `${name}-${edge}` : name;

      function render() {
        const value = values.get(side);
        if (edgeLabel) {
          const prop = property();
          row.querySelector('label').textContent = `${prop}:`;
          edgeLabel.textContent = `${prop}: ${value}px`;
          measure.style.setProperty('--edge-size', `${value}px`);
        } else {
          combinedValue.textContent = String(value);
        }
        measure.toggleAttribute('data-short', value < 8);
        measure.toggleAttribute('data-zero', value === 0);
        for (const button of buttons) {
          const increase = Number(button.dataset.boxStep) > 0;
          button.setAttribute('aria-label', `${property()}を1px${increase ? '増やす' : '減らす'}`);
          button.setAttribute('aria-disabled', String(value === (increase ? max : min)));
        }
      }

      function updateInput() {
        input.value = String(values.get(side));
        render();
      }

      function set(next) {
        values.set(side, next);
        demo.style.setProperty(`--box-${property()}`, `${next}px`);
        render();
      }

      function read() {
        return input.validity.valid && /^\d+$/.test(input.value) ? input.valueAsNumber : null;
      }

      input.addEventListener('input', event => {
        if (event.isComposing) return;
        const next = read();
        if (next !== null) set(next);
      });
      input.addEventListener('blur', updateInput);
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.isComposing) updateInput();
      });
      row.addEventListener('focusin', () => { demo.dataset.active = name; });

      for (const button of buttons) {
        button.addEventListener('click', () => {
          const next = values.get(side) + Number(button.dataset.boxStep);
          if (next < min || next > max) return;
          set(next);
          input.value = String(next);
          status.value = `${property()}: ${next}px`;
        });
      }

      function reset() {
        for (const edge of values.keys()) {
          values.set(edge, initialValue);
          demo.style.setProperty(`--box-${property(edge)}`, `${initialValue}px`);
        }
        updateInput();
      }

      reset();
      return { reset, updateInput };
    });

    picker?.addEventListener('change', event => {
      if (!event.target.checked || !sides.includes(event.target.value)) return;
      side = event.target.value;
      demo.dataset.side = side;
      editors.forEach(editor => editor.updateInput());
      delete demo.dataset.active;
      status.value = '';
    });

    demo.querySelector('[data-box-reset]').addEventListener('click', () => {
      editors.forEach(editor => editor.reset());
      delete demo.dataset.active;
      status.value = picker ? '上下左右の余白を初期値に戻しました。' : 'paddingとmarginを初期値に戻しました。';
    });

    demo.addEventListener('focusout', event => {
      if (!demo.contains(event.relatedTarget)) delete demo.dataset.active;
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
  panels.at(-1).tabIndex = 0;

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

  select(0);
  tablist.hidden = false;
})();
