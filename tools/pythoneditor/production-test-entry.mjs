import { productionTestEditorURL } from './production-test.mjs?v=20261220-work-versions';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
