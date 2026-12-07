import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const CLIENT_PATH = path.resolve('lib/client.js');

function loadFormatHelpers() {
  const React = {
    Component: class {},
    createElement: (t, p, ...c) => ({ type: t, props: p || {}, children: c }),
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useRef: (v) => ({ current: v })
  };
  let captured = null;
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(spec) {
          captured = spec.factory((id) => {
            assert.equal(id, 'react');
            return React;
          });
        }
      },
      location: { hash: '', search: '' },
      matchMedia: () => ({ matches: false })
    },
    document: { getElementById: () => null },
    URLSearchParams,
    console
  };
  const source = fs.readFileSync(CLIENT_PATH, 'utf8').replace(
    'exports.apply = apply;',
    'exports.__helpers = __PANEL_HELPERS__; exports.apply = apply;'
  );
  vm.runInNewContext(source, sandbox, { filename: 'lib/client.js' });
  return captured.__helpers;
}

test('fmtNumber, fmtMoney, fmtPercent handle normal values and NaN/null safely', () => {
  const h = loadFormatHelpers();
  assert.equal(h.fmtNumber(0), '0');
  assert.equal(h.fmtNumber(1234567), '1,234,567');
  assert.equal(h.fmtNumber(NaN), '0');
  assert.equal(h.fmtNumber(null), '0');

  assert.equal(h.fmtMoney(1.2), '¥1.200');
  assert.equal(h.fmtMoney(0.0046, '$'), '$0.005');
  assert.equal(h.fmtMoney('bad'), '¥0.000');

  assert.equal(h.fmtPercent(0.256), '25.6%');
  assert.equal(h.fmtPercent(0.5, 0), '50%');
  assert.equal(h.fmtPercent(-0.2), '0.0%');
  assert.equal(h.fmtPercent(undefined), '0.0%');
});

test('fmtBytes & fmtDuration cover all units and boundary cases', () => {
  const h = loadFormatHelpers();
  assert.equal(h.fmtBytes(0), '0 B');
  assert.equal(h.fmtBytes(-10), '0 B');
  assert.equal(h.fmtBytes(512), '512 B');
  assert.equal(h.fmtBytes(2048), '2 KB');
  assert.equal(h.fmtBytes(5 * 1024 * 1024), '5.00 MB');
  assert.equal(h.fmtBytes(2.5 * 1024 * 1024 * 1024), '2.50 GB');

  assert.equal(h.fmtDuration(0), '0s');
  assert.equal(h.fmtDuration(-5), '0s');
  assert.equal(h.fmtDuration(42), '42s');
  assert.equal(h.fmtDuration(60), '1m');
  assert.equal(h.fmtDuration(135), '2m 15s');
});

test('fmtRelativeTime & fmtTime format timestamps cleanly', () => {
  const h = loadFormatHelpers();
  const now = 1_780_000_000_000;
  assert.equal(h.fmtRelativeTime(0, now), '—');
  assert.equal(h.fmtRelativeTime('invalid', now), '—');
  assert.equal(h.fmtRelativeTime(now - 10_000, now), '刚刚');
  assert.equal(h.fmtRelativeTime(now - 5 * 60_000, now), '5 分钟前');
  assert.equal(h.fmtRelativeTime(now - 3 * 3_600_000, now), '3 小时前');
  assert.equal(h.fmtRelativeTime(now - 4 * 86_400_000, now), '4 天前');
  assert.match(h.fmtRelativeTime(now - 45 * 86_400_000, now), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(h.fmtTime(0), '—');
  assert.match(h.fmtTime(now), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test('buildSanitizedDiagnostics strips local paths, long hex tokens, and numeric IDs', () => {
  const h = loadFormatHelpers();
  const summary = h.buildSanitizedDiagnostics({
    at: '2026-12-06T12:00:00Z',
    ports: [
      { port: 8765, state: 'open' },
      { port: 3001, state: 'refused' }
    ],
    lease: { owner: 'dsmp', live: true, mine: true },
    locks: [],
    transient: [{ label: 'session /home/alice/sessions/1234567890 waiting' }],
    selfCheck: [
      { ok: true, label: 'D:\\Private\\User\\memory-dir writable token=abcdef0123456789abcdef0123456789' },
      { ok: false, label: 'account 987654321 offline' }
    ]
  });

  assert.match(summary, /Lumielle 诊断摘要（脱敏）/);
  assert.match(summary, /8765=open/);
  assert.match(summary, /3001=refused/);
  assert.match(summary, /owner=dsmp/);
  assert.ok(!summary.includes('D:\\Private\\User\\memory-dir'), 'Windows path must be redacted');
  assert.ok(!summary.includes('/home/alice/sessions'), 'POSIX path must be redacted');
  assert.ok(!summary.includes('abcdef0123456789abcdef0123456789'), 'Long hex token must be redacted');
  assert.ok(!summary.includes('1234567890'), 'Long numeric ID must be redacted');
  assert.ok(!summary.includes('987654321'), 'Numeric account ID must be redacted');
  assert.match(summary, /<PATH>/);
  assert.match(summary, /<REDACTED>/);
  assert.match(summary, /<ID>/);
});
