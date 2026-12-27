import { productionTestEditorURL } from './production-test.mjs?v=py33-34-1227';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
