import { productionTestEditorURL } from './production-test.mjs?v=checks-1226';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
