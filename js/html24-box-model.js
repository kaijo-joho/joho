(() => {
  const demo = document.querySelector('[data-box-model-demo]');
  const reference = document.querySelector('[data-box-model-reference]');
  if (!demo || !reference) return;

  const status = demo.querySelector('[data-box-status]');
  const editors = [...demo.querySelectorAll('[data-box-property]')].map(row => {
    const name = row.dataset.boxProperty;
    const input = row.querySelector('input');
    const measure = demo.querySelector(`[data-box-measure="${name}"]`);
    const label = measure.querySelector('b');
    const buttons = [...row.querySelectorAll('[data-box-step]')];
    const min = Number(input.min);
    const max = Number(input.max);
    let value = Number(input.defaultValue);

    function render(next, { write = true, announce = false } = {}) {
      value = next;
      if (write) input.value = String(value);
      demo.style.setProperty(`--box-${name}`, `${value}px`);
      label.textContent = String(value);
      measure.toggleAttribute('data-short', value < 8);
      measure.toggleAttribute('data-zero', value === 0);
      buttons.forEach(button => {
        const atLimit = Number(button.dataset.boxStep) < 0 ? value === min : value === max;
        button.setAttribute('aria-disabled', String(atLimit));
      });
      if (announce) status.value = `${name}: ${value}px`;
    }

    function read() {
      return input.validity.valid && /^\d+$/.test(input.value) ? input.valueAsNumber : null;
    }

    input.addEventListener('input', event => {
      if (event.isComposing) return;
      const next = read();
      if (next !== null) render(next, { write: false });
    });
    input.addEventListener('blur', () => render(read() ?? value));
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) render(read() ?? value);
    });
    row.addEventListener('focusin', () => { demo.dataset.active = name; });

    buttons.forEach(button => button.addEventListener('click', () => {
      const next = value + Number(button.dataset.boxStep);
      if (next >= min && next <= max) render(next, { announce: true });
    }));

    const reset = () => render(Number(input.defaultValue));
    reset();
    return reset;
  });

  demo.querySelector('[data-box-reset]').addEventListener('click', () => {
    editors.forEach(reset => reset());
    delete demo.dataset.active;
    status.value = 'paddingとmarginを初期値に戻しました。';
  });

  demo.addEventListener('focusout', event => {
    if (!demo.contains(event.relatedTarget)) delete demo.dataset.active;
  });

  demo.hidden = false;
  reference.open = false;
})();
