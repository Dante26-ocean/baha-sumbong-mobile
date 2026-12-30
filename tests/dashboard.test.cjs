const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const previous = require('./previous.cjs');
// Run the actual React components with native elements replaced by text-only hosts.
function Host({ children }) {
  return React.createElement('div', null, children);
}
const mocks = {
  'react-native': { View: Host, Text: Host, Pressable: Host, StyleSheet: { create: (x) => x } },
  'expo-symbols': { SymbolView: () => null },
  'expo-image': { Image: () => null },
};
function load(name) {
  const file = path.join(__dirname, '../src/screens/admin', name);
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const out = {};
  new Function('exports', 'require', js)(out, (key) => mocks[key] ?? require(key));
  return out;
}
const { monthIndex, summarize } = (mocks['./reportSummary'] = load('reportSummary.ts'));
const { Badge } = (mocks['./ui'] = load('ui.tsx'));
const { Dashboard } = load('Analytics.tsx');
const statuses = ['pending', 'in_progress', 'resolved', 'rejected'];
const boundary = Date.parse('2026-12-31T16:00:00Z');
const current = monthIndex(boundary);
const row = {
  id: 'sample',
  problem: 'Flooding',
  status: 'rejected',
  created: boundary,
  lat: 8.54,
  lng: 124.75,
};
const render = (component, props) =>
  renderToStaticMarkup(React.createElement(component, props))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
test('Function: Manila month boundary, missing dates and six-month cutoff', () => {
  const data = [boundary - 1, boundary, 0, Date.parse('2026-07-01'), Date.parse('2027-02-02')].map(
    (created) => ({ ...row, created }),
  );
  const result = summarize(data, current, statuses);
  assert.deepEqual(
    result.months.map((m) => m.count),
    [0, 0, 0, 0, 1, 1],
  );
  assert.equal(result.months[5].label, 'Jan 27');
  assert.deepEqual(result.counts, [0, 0, 0, 5]);
  assert.deepEqual(result.ranked, [['Flooding', 5]]);
});
test('Component: status badges display the correct user-facing labels', () => {
  assert.deepEqual(
    statuses.map((status) => render(Badge, { status })),
    ['Pending', 'In Progress', 'Resolved', 'Rejected'],
  );
});
const screen = (reports, state = '') =>
  render(Dashboard, {
    reports,
    state,
    pending: 2,
    select: () => {},
    expand: () => {},
    all: () => {},
    review: () => {},
  });
test('Screen: loading and error states hide stale reports', () => {
  for (const state of ['Loading reports…', 'Unable to load reports.']) {
    const output = screen([row], state);
    assert.ok(output.includes(state));
    assert.ok(!output.includes('Flooding'));
  }
});
test('Screen: empty dashboard and populated report list', () => {
  assert.match(screen([]), /No reports yet/);
  const output = screen([row]);
  assert.match(output, /Verification Requests \(2 pending\)/);
  assert.match(output, /Recent Reports.*Flooding.*Rejected/);
  assert.doesNotMatch(output, /No reports yet/);
});
test('Performance: compare previous and current chart computations on identical data', () => {
  const reports = Array.from({ length: 10000 }, (_, i) => ({
    ...row,
    status: statuses[i % 4],
    problem: ['Flooding', 'Others', 'Blocked Drainage'][i % 3],
    created: boundary - (i % 220) * 86400000,
  }));
  function visits(fn) {
    let count = 0;
    const input = new Proxy(reports, {
      get(array, key, receiver) {
        if (typeof key === 'string' && /^\d+$/.test(key)) count++;
        return Reflect.get(array, key, receiver);
      },
    });
    return { result: fn(input, current, statuses), count };
  }
  const before = visits(previous),
    after = visits(summarize);
  assert.deepEqual(before.result, after.result);
  assert.equal(before.count, 110000);
  assert.equal(after.count, 10000);
  console.log(
    'Chart row visits for 10,000 sample reports | Before',
    before.count,
    '| After',
    after.count,
    '| Outputs identical',
  );
});
