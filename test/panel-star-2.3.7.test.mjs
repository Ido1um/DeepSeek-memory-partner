import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const CLIENT_PATH = path.resolve('lib/client.js');

function loadStarHelpers() {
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
    console,
    performance: { now: () => 0 }
  };
  const source = fs.readFileSync(CLIENT_PATH, 'utf8').replace(
    'exports.apply = apply;',
    'exports.__helpers = __PANEL_HELPERS__; exports.apply = apply;'
  );
  vm.runInNewContext(source, sandbox, { filename: 'lib/client.js' });
  return captured.__helpers;
}

function makeSampleGraph() {
  const now = 1_780_000_000_000;
  const nodes = [
    { id: 'p:owner', type: 'person', label: '主人', score: 1 },
    { id: 'p:assistant', type: 'person', label: '助手', score: 1 },
    { id: 't:coffee', type: 'topic', label: '咖啡偏好', score: 0.9 },
    { id: 't:work', type: 'topic', label: '工作计划', score: 0.8 },
    { id: 'd:2026-12-10', type: 'date', label: '2026-12-10', score: 0.5 },
    { id: 'f:1', type: 'fact', tier: 'hard', label: '只喝热美式', value: '只喝热美式', score: 0.95, lastMentionAt: now - 2 * 86_400_000 },
    { id: 'f:2', type: 'fact', tier: 'long', label: '周五待办交周报', value: '周五待办交周报', score: 0.72, lastMentionAt: now - 10 * 86_400_000 },
    { id: 'f:3', type: 'fact', tier: 'temp', label: '已过期旧计划', value: '已过期旧计划', score: 0.40, expired: true, lastMentionAt: now - 40 * 86_400_000 },
    { id: 'f:4', type: 'fact', tier: 'general', label: '作废的测试事实', value: '作废的测试事实', score: 0.30, invalid: true, lastMentionAt: now - 3 * 86_400_000 }
  ];
  const links = [
    { a: 'f:1', b: 'p:owner', kind: 'about' },
    { a: 'f:1', b: 't:coffee', kind: 'topic' },
    { a: 'f:2', b: 'p:assistant', kind: 'about' },
    { a: 'f:2', b: 't:work', kind: 'topic' },
    { a: 'f:2', b: 'd:2026-12-10', kind: 'due' },
    { a: 'f:3', b: 't:work', kind: 'topic' },
    { a: 'f:4', b: 'p:owner', kind: 'about' }
  ];
  return { nodes, links, now };
}

test('starBuildAdjacency & starNeighbors return symmetric 1-hop neighbor sets (including self)', () => {
  const h = loadStarHelpers();
  const { links } = makeSampleGraph();
  const adj = h.starBuildAdjacency(links);
  const f1Neighbors = h.starNeighbors(adj, 'f:1');
  assert.ok(f1Neighbors.has('f:1'));
  assert.ok(f1Neighbors.has('p:owner'));
  assert.ok(f1Neighbors.has('t:coffee'));
  assert.ok(!f1Neighbors.has('t:work'));
  assert.ok(h.starNeighbors(adj, 't:coffee').has('f:1'));
  assert.equal(h.starNeighbors(adj, 'unknown').size, 1);
  assert.ok(h.starNeighbors(adj, 'unknown').has('unknown'));
});

test('starFilterNodes supports tier, status, about, days, types, and hiddenClusters combinations', () => {
  const h = loadStarHelpers();
  const { nodes, links, now } = makeSampleGraph();

  // Hard tier only -> keeps f:1 and its adjacent p:owner & t:coffee, drops unrelated t:work & d:2026-12-10
  const hardOnly = h.starFilterNodes(nodes, links, { tier: 'hard' }, now);
  assert.equal(hardOnly.matchFactCount, 1);
  assert.ok(hardOnly.visibleIds.has('f:1'));
  assert.ok(hardOnly.visibleIds.has('p:owner'));
  assert.ok(hardOnly.visibleIds.has('t:coffee'));
  assert.ok(!hardOnly.visibleIds.has('t:work'));

  // Status: task -> matches f:2 (待办) and f:3 (计划)
  const taskOnly = h.starFilterNodes(nodes, links, { status: 'task' }, now);
  assert.equal(taskOnly.matchFactCount, 2);
  assert.ok(taskOnly.visibleIds.has('f:2'));
  assert.ok(taskOnly.visibleIds.has('f:3'));
  assert.ok(taskOnly.visibleIds.has('d:2026-12-10'));

  // Status: active excludes expired & invalid
  const activeOnly = h.starFilterNodes(nodes, links, { status: 'active' }, now);
  assert.equal(activeOnly.matchFactCount, 2);
  assert.ok(!activeOnly.visibleIds.has('f:3'));
  assert.ok(!activeOnly.visibleIds.has('f:4'));

  // Status: invalid / expired
  assert.equal(h.starFilterNodes(nodes, links, { status: 'invalid' }, now).matchFactCount, 1);
  assert.equal(h.starFilterNodes(nodes, links, { status: 'expired' }, now).matchFactCount, 1);

  // About person filter
  const aboutOwner = h.starFilterNodes(nodes, links, { about: 'p:owner' }, now);
  assert.equal(aboutOwner.matchFactCount, 2);
  assert.ok(aboutOwner.visibleIds.has('f:1'));
  assert.ok(aboutOwner.visibleIds.has('f:4'));
  assert.ok(!aboutOwner.visibleIds.has('f:2'));

  // Days window filter (last 7 days -> f:1 and f:4)
  const recent7 = h.starFilterNodes(nodes, links, { days: 7 }, now);
  assert.equal(recent7.matchFactCount, 2);
  assert.ok(recent7.visibleIds.has('f:1'));
  assert.ok(recent7.visibleIds.has('f:4'));

  // Hide cluster t:work -> hides t:work, f:2, f:3
  const hidden = h.starFilterNodes(nodes, links, { hiddenClusters: ['t:work'] }, now);
  assert.ok(!hidden.visibleIds.has('t:work'));
  assert.ok(!hidden.visibleIds.has('f:2'));
  assert.ok(!hidden.visibleIds.has('f:3'));
  assert.ok(hidden.visibleIds.has('f:1'));

  // Types filter excluding date
  const noDates = h.starFilterNodes(nodes, links, { types: ['fact', 'person', 'topic'] }, now);
  assert.ok(!noDates.visibleIds.has('d:2026-12-10'));
});

test('starSearchNodes ranks exact > prefix > substring matches', () => {
  const h = loadStarHelpers();
  const { nodes } = makeSampleGraph();
  const res = h.starSearchNodes(nodes, '咖啡偏好');
  assert.equal(res[0].id, 't:coffee');
  const res2 = h.starSearchNodes(nodes, '美式');
  assert.equal(res2[0].id, 'f:1');
  assert.equal(h.starSearchNodes(nodes, '').length, 0);
});

test('starBuildSpatialGrid creates valid cell buckets and centroids', () => {
  const h = loadStarHelpers();
  const pts = [
    { x: 10, y: 10, z: 10 },
    { x: 15, y: 12, z: 11 },
    { x: 200, y: -150, z: 90 }
  ];
  const grid = h.starBuildSpatialGrid(pts, 40);
  const buckets = Array.from(grid.cells.values());
  assert.equal(buckets.length, 2);
  const big = buckets.find((b) => b.count === 2);
  assert.ok(big);
  assert.ok(Math.abs(big.mx - 12.5) < 1e-6);
  assert.ok(Math.abs(big.my - 11.0) < 1e-6);
});

test('buildStarSim lays out 600 nodes with finite coordinates, outer date shell, and bounded runtime', () => {
  const h = loadStarHelpers();
  const nodes = [
    { id: 'p:owner', type: 'person', label: '主人', score: 1 },
    { id: 'p:assistant', type: 'person', label: '助手', score: 1 }
  ];
  const links = [];
  for (let t = 0; t < 18; t += 1) {
    nodes.push({ id: `t:${t}`, type: 'topic', label: `主题${t}`, score: 0.8 });
  }
  for (let d = 0; d < 10; d += 1) {
    nodes.push({ id: `d:${d}`, type: 'date', label: `2026-12-${String(d + 1).padStart(2, '0')}`, score: 0.5 });
  }
  const tiers = ['hard', 'long', 'general', 'temp'];
  for (let i = 0; i < 570; i += 1) {
    const id = `f:${i}`;
    nodes.push({ id, type: 'fact', tier: tiers[i % 4], label: `事实${i}`, score: 0.3 + (i % 7) * 0.1 });
    links.push({ a: id, b: i % 2 === 0 ? 'p:owner' : 'p:assistant', kind: 'about' });
    links.push({ a: id, b: `t:${i % 18}`, kind: 'topic' });
    if (i % 60 === 0) links.push({ a: id, b: `d:${(i / 60) % 10}`, kind: 'due' });
  }
  assert.equal(nodes.length, 600);

  const t0 = Date.now();
  const sim = h.buildStarSim({ nodes, links });
  const elapsed = Date.now() - t0;

  assert.equal(sim.nodes.length, 600);
  assert.equal(sim.links.length, links.length);
  for (const n of sim.nodes) {
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z), `node ${n.id} must have finite coords`);
  }
  // Date nodes stay pushed toward outer shell (0.88 * maxR)
  const dateRadii = sim.nodes.filter((n) => n.type === 'date').map((n) => Math.hypot(n.x, n.y, n.z));
  assert.ok(dateRadii.every((r) => r >= sim.maxR * 0.8), `date nodes should sit on outer shell (maxR=${sim.maxR}, min=${Math.min(...dateRadii)})`);
  // Generous CI ceiling while confirming spatial-hash fast path
  assert.ok(elapsed < 1500, `600-node layout should finish well under 1500ms, got ${elapsed}ms`);
});
