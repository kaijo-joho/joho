import { productionTestEditorURL } from './production-test.mjs?v=20261219-py31-reviewed1';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
