import { productionTestEditorURL } from './production-test.mjs?v=error-guide-1228';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
