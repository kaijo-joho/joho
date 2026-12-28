import { productionTestEditorURL } from './production-test.mjs?v=py47-study-1229';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
