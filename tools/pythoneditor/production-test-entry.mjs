import { productionTestEditorURL } from './production-test.mjs?v=course-checks-1231';

try {
  location.replace(productionTestEditorURL(location.href));
} catch (error) {
  document.getElementById('production-test-entry-status').textContent = error.message;
}
