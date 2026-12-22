import { productionTestEditorURL } from './production-test.mjs?v=20261222-course-examples';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
