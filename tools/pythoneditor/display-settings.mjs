const legacyKey = 'joho.pythoneditor.view.v1';
const scales = { standard: 100, large: 110, largest: 120 };
const sharedTheme = value => value === 'auto' ? 'system' : value;

export function setupDisplaySettings(refreshEditor) {
  const root = document.documentElement;
  const theme = document.getElementById('theme');
  const size = document.getElementById('text-size');
  const icon = document.getElementById('theme-icon');
  const updateThemeIcon = () => {
    const id = 'theme-' + theme.value;
    if (globalThis.JohoIcons) JohoIcons.apply(icon, id);
    else icon.querySelector('use').setAttribute('href', '../shared/ui-icons.svg?v=20261113#' + id);
  };

  const controller = window.siteDisplaySettings;
  if (controller?.version !== 1) {
    try {
      JohoUI.theme({ storageKey: legacyKey, themeSelect: theme, sizeSelect: size,
        onChange: () => { updateThemeIcon(); refreshEditor(); } });
    } catch { /* 共通設定が読み込めなくても初期表示で作業できる。 */ }
    return;
  }

  if (!controller.hasStoredPreferences()) {
    try {
      const previous = JSON.parse(localStorage.getItem(legacyKey));
      if (previous) controller.setPreferences({
        theme: sharedTheme(previous.theme),
        textScale: scales[previous.textSize]
      }, { persist: false, source: 'python-editor-legacy' });
    } catch { /* 旧設定を読めない場合は初期値を使う。 */ }
  }

  const apply = (state, changed = ['textScale', 'lineSpacing']) => {
    const offset = state.textScale - 100;
    root.style.setProperty('--ui-size', (14 + offset * .2) + 'px');
    root.style.setProperty('--ui-k', String(1 + offset * .015));
    theme.value = state.theme === 'system' ? 'auto' : state.theme;
    size.value = state.textSize === 'xlarge' ? 'largest' : state.textSize;
    updateThemeIcon();
    // 旧版へ戻したときも、最後に選んだテーマと最も近いプリセットを使う。
    try {
      const saved = JSON.stringify({ theme: theme.value, textSize: size.value });
      if (saved !== localStorage.getItem(legacyKey)) localStorage.setItem(legacyKey, saved);
    } catch { /* 表示はこのタブで反映できる。 */ }
    if (changed.includes('textScale') || changed.includes('lineSpacing')) refreshEditor();
  };
  document.addEventListener('joho:display-settings-change', ({ detail }) => apply(detail.state, detail.changed));
  theme.addEventListener('change', () => controller.setPreferences({ theme: sharedTheme(theme.value) }, { source: 'ui' }));
  size.addEventListener('change', () => controller.setPreferences({ textScale: scales[size.value] }, { source: 'ui' }));
  apply(controller.getState());

  const panel = window.siteDisplaySettingsUI?.createPanel({ idPrefix: 'python-editor-display', controller });
  if (!panel) return;
  const percent = panel.element.querySelector('.site-display-settings__value');
  const legend = percent?.closest('fieldset')?.querySelector('legend');
  if (legend) {
    // 文字が大きい場合も見出しと割合を同じ行の中で折り返せるようにする。
    const label = document.createElement('span');
    label.textContent = legend.textContent;
    // スライダーが現在の値を読み上げるので、見出しの読み上げからは除く。
    percent.setAttribute('aria-hidden', 'true');
    legend.replaceChildren(label, percent);
  }
  for (const [value, id] of [['system', 'theme-auto'], ['light', 'theme-light'], ['dark', 'theme-dark']]) {
    const svg = panel.element.querySelector('[data-value="' + value + '"] svg');
    if (svg) globalThis.JohoIcons?.apply(svg, id);
  }
  const mount = document.getElementById('python-display-settings');
  mount.append(panel.element);
  mount.hidden = false;
  document.getElementById('python-legacy-display-settings').hidden = true;
}
