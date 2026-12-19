import { productionTestEditorURL } from './production-test.mjs?v=20261220-py11-13-reviewed1';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
