// 比較画面を開く操作で長い完全書き換えの探索に時間をかけない。
const MAX_DISTANCE = 512;
const MAX_WORK = 1000000;

function splitLines(code) {
  return code === '' ? [] : code.split(/\r\n|\r|\n/);
}

function previousDiagonal(frontier, offset, diagonal, distance) {
  const index = offset + diagonal;
  return diagonal === -distance ||
    (diagonal !== distance && frontier[index - 1] < frontier[index + 1])
    ? diagonal + 1 : diagonal - 1;
}

function matchedRuns(trace, offset, start, cloudIndex, browserIndex) {
  const matches = [];
  for (let distance = trace.length - 1; distance >= 0; distance--) {
    const frontier = trace[distance];
    const diagonal = cloudIndex - browserIndex;
    const previous = previousDiagonal(frontier, offset, diagonal, distance);
    const cloudBefore = frontier[offset + previous];
    const browserBefore = cloudBefore - previous;
    const count = Math.min(cloudIndex - cloudBefore, browserIndex - browserBefore);
    if (count > 0) {
      matches.push({ cloud: start + cloudIndex - count, browser: start + browserIndex - count, count });
    }
    cloudIndex = cloudBefore;
    browserIndex = browserBefore;
  }
  return matches.reverse();
}

function findMatches(cloud, browser, start, cloudEnd, browserEnd) {
  const cloudLength = cloudEnd - start, browserLength = browserEnd - start;
  if (!cloudLength || !browserLength) return [];
  const limit = Math.min(MAX_DISTANCE, cloudLength + browserLength);
  const offset = limit + 1;
  // Myersの行差分。各対角線で、挿入・削除を所定回行って到達できる位置を記録する。
  const frontier = new Int32Array(2 * limit + 3).fill(-1);
  frontier[offset + 1] = 0;
  const trace = [];
  let work = MAX_WORK;
  for (let distance = 0; distance <= limit; distance++) {
    trace.push(frontier.slice());
    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      if (--work < 0) return null;
      const previous = previousDiagonal(frontier, offset, diagonal, distance);
      let x = frontier[offset + previous] + (previous < diagonal ? 1 : 0);
      let y = x - diagonal;
      while (x < cloudLength && y < browserLength && cloud[start + x] === browser[start + y]) {
        if (--work < 0) return null;
        x++;
        y++;
      }
      frontier[offset + diagonal] = x;
      if (x >= cloudLength && y >= browserLength) return matchedRuns(trace, offset, start, x, y);
    }
  }
  return null;
}

export function compareDraftLines(cloudCode, browserCode) {
  const cloud = splitLines(cloudCode);
  const browser = splitLines(browserCode);
  let start = 0, cloudEnd = cloud.length, browserEnd = browser.length;
  while (start < cloudEnd && start < browserEnd && cloud[start] === browser[start]) start++;
  while (cloudEnd > start && browserEnd > start && cloud[cloudEnd - 1] === browser[browserEnd - 1]) {
    cloudEnd--;
    browserEnd--;
  }
  const middle = findMatches(cloud, browser, start, cloudEnd, browserEnd);
  const matches = middle ?? [];
  if (start) matches.unshift({ cloud: 0, browser: 0, count: start });
  const tail = cloud.length - cloudEnd;
  if (tail) matches.push({ cloud: cloudEnd, browser: browserEnd, count: tail });
  matches.push({ cloud: cloud.length, browser: browser.length, count: 0 });

  const regions = [];
  let cloudStart = 0, browserStart = 0;
  for (const match of matches) {
    if (cloudStart < match.cloud || browserStart < match.browser) {
      regions.push({ cloudStart, cloudEnd: match.cloud, browserStart, browserEnd: match.browser, changed: true });
    }
    cloudStart = match.cloud + match.count;
    browserStart = match.browser + match.count;
    if (match.count) {
      regions.push({ cloudStart: match.cloud, cloudEnd: cloudStart, browserStart: match.browser, browserEnd: browserStart, changed: false });
    }
  }
  return { cloud, browser, regions, exact: middle !== null };
}
