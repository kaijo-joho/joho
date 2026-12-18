import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareDraftLines } from '../draft-line-diff.mjs';

function parts(result) {
  return result.regions.map(({ cloudStart, cloudEnd, browserStart, browserEnd, changed }) => [
    result.cloud.slice(cloudStart, cloudEnd), result.browser.slice(browserStart, browserEnd), changed
  ]);
}

test('draft diff aligns common lines after an insertion, a deletion, and an indented replacement', () => {
  const cloud = ['if n > 0:', '    print(n)', 'print("common")', 'print("old")', 'print("end")'];
  const browser = ['# note', 'if n > 0:', '    print(n + 1)', 'print("common")', 'print("end")'];
  const result = compareDraftLines(cloud.join('\n'), browser.join('\n'));
  assert.equal(result.exact, true);
  assert.deepEqual(parts(result), [
    [[], ['# note'], true],
    [['if n > 0:'], ['if n > 0:'], false],
    [['    print(n)'], ['    print(n + 1)'], true],
    [['print("common")'], ['print("common")'], false],
    [['print("old")'], [], true],
    [['print("end")'], ['print("end")'], false]
  ]);
});

test('draft diff aligns repeated lines and detects a change in indentation alone', () => {
  const result = compareDraftLines('if x:\n    pass\nif x:\n    pass', 'if x:\n    pass\nif x:\n  pass');
  assert.deepEqual(parts(result), [
    [['if x:', '    pass', 'if x:'], ['if x:', '    pass', 'if x:'], false],
    [['    pass'], ['  pass'], true]
  ]);
  const repeated = compareDraftLines('a\nb\na\nb\na', 'a\na\nb\na\nb\na');
  assert.equal(repeated.regions.filter(region => region.changed).length, 1);
  assert.deepEqual(parts(repeated).find(part => part[2]), [[], ['a'], true]);
});

test('draft diff supports empty code and compares line endings without modifying the sources', () => {
  assert.deepEqual(parts(compareDraftLines('', 'pass\n')), [[[], ['pass', ''], true]]);
  assert.deepEqual(parts(compareDraftLines('a\r\nb\r', 'a\nb\n')), [[['a', 'b', ''], ['a', 'b', ''], false]]);
  assert.deepEqual(parts(compareDraftLines('pass', 'pass\n')), [[['pass'], ['pass'], false], [[], [''], true]]);
});

test('draft diff aligns a long common section between two edits', () => {
  const middle = Array.from({ length: 3000 }, (_, index) => `# common ${index}`);
  const result = compareDraftLines(['a', ...middle, 'b'].join('\n'), ['c', ...middle, 'd'].join('\n'));
  assert.equal(result.exact, true);
  assert.deepEqual(parts(result), [[['a'], ['c'], true], [middle, middle, false], [['b'], ['d'], true]]);
});

test('draft diff keeps both versions and common edges when its search limit is reached', () => {
  const cloud = Array.from({ length: 600 }, (_, index) => `# cloud ${index}`);
  const browser = Array.from({ length: 600 }, (_, index) => `# browser ${index}`);
  const result = compareDraftLines(['first', ...cloud, 'last'].join('\n'), ['first', ...browser, 'last'].join('\n'));
  assert.equal(result.exact, false);
  assert.deepEqual(parts(result), [[['first'], ['first'], false], [cloud, browser, true], [['last'], ['last'], false]]);
});
