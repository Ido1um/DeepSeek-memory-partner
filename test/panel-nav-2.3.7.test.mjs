import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const CLIENT_PATH = path.resolve('lib/client.js');

const plain = (v) => JSON.parse(JSON.stringify(v));

function createMinimalReact() {
  let states = [];
  let cursor = 0;

  class Component {
    constructor(props) {
      this.props = props || {};
      this.state = {};
    }
    setState(patch) {
      const next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      this.state = Object.assign({}, this.state, next);
    }
  }

  const React = {
    Component,
    createElement(type, props, ...children) {
      const flat = [];
      const push = (item) => {
        if (item == null || item === false || item === true) return;
        if (Array.isArray(item)) item.forEach(push);
        else flat.push(item);
      };
      push(children);
      return { type, props: props || {}, children: flat };
    },
    useState(init) {
      const idx = cursor++;
      if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init;
      return [states[idx], (v) => {
        states[idx] = typeof v === 'function' ? v(states[idx]) : v;
      }];
    },
    useEffect() {},
    useCallback(fn) { return fn; },
    useMemo(fn) { return fn(); },
    useRef(init) {
      const idx = cursor++;
      if (!(idx in states)) states[idx] = { current: init };
      return states[idx];
    }
  };

  return {
    React,
    resetHooks() {
      states = [];
      cursor = 0;
    },
    renderOnce(ComponentFn, props = {}) {
      states = [];
      cursor = 0;
      return ComponentFn(props);
    }
  };
}

function loadClientModule() {
  const { React, renderOnce, resetHooks } = createMinimalReact();
  let captured = null;
  const storage = new Map();
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(spec) {
          captured = spec.factory((id) => {
            assert.equal(id, 'react', `client.js must only require('react'), got ${id}`);
            return React;
          });
        }
      },
      location: { hash: '', search: '' },
      history: { replaceState() {} },
      addEventListener() {},
      removeEventListener() {},
      matchMedia: () => ({ matches: false }),
      fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) })
    },
    document: {
      head: { appendChild() {} },
      body: { style: {} },
      getElementById: () => null,
      createElement: () => ({ id: '', textContent: '' }),
      documentElement: { style: {} },
      visibilityState: 'visible',
      addEventListener() {},
      removeEventListener() {}
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    URLSearchParams,
    console,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => fn(),
    performance: { now: () => 0 }
  };

  const source = fs.readFileSync(CLIENT_PATH, 'utf8').replace(
    'exports.apply = apply;',
    'exports.__helpers = __PANEL_HELPERS__; exports.DsmpPanel = DsmpPanel; exports.MemoryTab = MemoryTab; exports.QqChannelTab = QqChannelTab; exports.SettingsTab = SettingsTab; exports.ChatTab = ChatTab; exports.PanelErrorBoundary = PanelErrorBoundary; exports.apply = apply;'
  );
  vm.runInNewContext(source, sandbox, { filename: 'lib/client.js' });
  assert.ok(captured && captured.__helpers, 'client factory should export __helpers');
  return { mod: captured, helpers: captured.__helpers, renderOnce, resetHooks, React };
}

function collectText(node, out = []) {
  if (node == null || typeof node === 'boolean') return out;
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((n) => collectText(n, out));
    return out;
  }
  if (typeof node === 'object') {
    if (Array.isArray(node.children)) node.children.forEach((c) => collectText(c, out));
    if (node.props && node.props.children) collectText(node.props.children, out);
  }
  return out;
}

function expandTree(node, depth = 0) {
  if (depth > 8 || node == null || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.map((n) => expandTree(n, depth + 1));
  if (typeof node.type === 'function' && !(node.type.prototype && node.type.prototype.render)) {
    const name = node.type.name || '';
    const isPrimitive = /^(Button|IconButton|Input|Select|Textarea|Field|Card|Section|Chip|Stat|KV|Banner|EmptyState|Skeleton|Tabs|Table|Drawer|Lightbox|Row)$/.test(name);
    if (isPrimitive) {
      try {
        const rendered = node.type({ ...(node.props || {}), children: node.children });
        return expandTree(rendered, depth + 1);
      } catch {
        return node;
      }
    }
  }
  return {
    ...node,
    children: (node.children || []).map((c) => expandTree(c, depth + 1))
  };
}

test('LEGACY_VIEW_MAP covers all 20 legacy 2.3.6 memory views plus aliases and safe fallback', () => {
  const { helpers } = loadClientModule();
  const legacy236 = [
    'graph', 'facts', 'card', 'review', 'claims', 'disputes',
    'window', 'episodes', 'topics', 'monthly', 'media', 'export',
    'overview', 'config', 'context', 'sessions', 'folds', 'activation',
    'recall', 'usage'
  ];
  const validGroups = new Set(['星图', '记忆库', '运行', '高级']);
  for (const id of legacy236) {
    const mapped = helpers.resolveMemoryView(id);
    assert.equal(mapped.view, id, `legacy view ${id} must map to canonical view`);
    assert.ok(validGroups.has(mapped.group), `legacy view ${id} group ${mapped.group} must be valid`);
    assert.ok(mapped.label && mapped.label.length > 0, `legacy view ${id} must have a label`);
  }
  assert.equal(helpers.resolveMemoryView('starmap').view, 'graph');
  assert.equal(helpers.resolveMemoryView('billing').view, 'usage');
  assert.equal(helpers.resolveMemoryView('USAGE').view, 'usage');
  assert.equal(helpers.resolveMemoryView('non-existent-view').view, 'graph');
  assert.equal(helpers.resolveMemoryView('').view, 'graph');
});

test('parsePanelHash & formatPanelHash support legacy entrypoints and deep links', () => {
  const { helpers } = loadClientModule();

  assert.deepEqual(plain(helpers.parsePanelHash('#dsmp-memory', '')), {
    tab: 'memory', memoryView: 'graph', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: false
  });
  assert.deepEqual(plain(helpers.parsePanelHash('', '?dsmp=memory')), {
    tab: 'memory', memoryView: 'graph', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: false
  });
  assert.deepEqual(plain(helpers.parsePanelHash('', '?dsmp=memory&view=disputes')), {
    tab: 'memory', memoryView: 'disputes', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: true
  });
  assert.deepEqual(plain(helpers.parsePanelHash('#dsmp-memory/claims', '')), {
    tab: 'memory', memoryView: 'claims', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: true
  });
  assert.deepEqual(plain(helpers.parsePanelHash('#dsmp-memory/billing', '')), {
    tab: 'memory', memoryView: 'usage', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: true
  });
  assert.deepEqual(plain(helpers.parsePanelHash('#dsmp-qq/access', '')), {
    tab: 'qq', memoryView: 'graph', qqSection: 'access', settingsGroup: '', explicit: true, hasSubView: true
  });
  assert.deepEqual(plain(helpers.parsePanelHash('#dsmp-qq/unknown', '')), {
    tab: 'qq', memoryView: 'graph', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: true
  });
  assert.deepEqual(plain(helpers.parsePanelHash('#dsmp-settings/persona', '')), {
    tab: 'settings', memoryView: 'graph', qqSection: 'overview', settingsGroup: 'persona', explicit: true, hasSubView: true
  });
  assert.equal(helpers.parsePanelHash('', '').tab, 'chat');
  assert.equal(helpers.parsePanelHash('', '').explicit, false);

  assert.equal(helpers.formatPanelHash({ tab: 'chat' }), '#dsmp-chat');
  assert.equal(helpers.formatPanelHash({ tab: 'memory', memoryView: 'graph' }), '#dsmp-memory');
  assert.equal(helpers.formatPanelHash({ tab: 'memory', memoryView: 'facts' }), '#dsmp-memory/facts');
  assert.equal(helpers.formatPanelHash({ tab: 'qq', qqSection: 'overview' }), '#dsmp-qq');
  assert.equal(helpers.formatPanelHash({ tab: 'qq', qqSection: 'ops' }), '#dsmp-qq/ops');
  assert.equal(helpers.formatPanelHash({ tab: 'settings', settingsGroup: 'memory' }), '#dsmp-settings/memory');
});

test('searchCommands ranks exact/prefix matches above keyword matches and supports multi-term', () => {
  const { helpers } = loadClientModule();
  const items = [
    { id: '1', title: '模型消费账单', subtitle: 'Token 用量', keywords: 'usage cost', group: '运行' },
    { id: '2', title: '长期事实', subtitle: '记忆事实列表', keywords: 'facts search', group: '记忆库' },
    { id: '3', title: 'QQ 白名单与权限', subtitle: '访问控制', keywords: 'qq access whitelist', group: '连接' },
    { id: '4', title: '消费提醒测试', subtitle: '其他', keywords: 'usage', group: '高级' }
  ];
  assert.equal(helpers.searchCommands('', items).length, 4);
  const res1 = helpers.searchCommands('模型消费账单', items);
  assert.equal(res1[0].id, '1');
  const res2 = helpers.searchCommands('qq whitelist', items);
  assert.deepEqual(plain(res2.map((x) => x.id)), ['3']);
  const res3 = helpers.searchCommands('不存在的命令', items);
  assert.equal(res3.length, 0);
});

test('filterAndSortFacts filters by grade, tier, topic, query and sorts accurately', () => {
  const { helpers } = loadClientModule();
  const rows = [
    { id: 'f1', value: '喜欢喝热拿铁', grade: 'hard', tier: 'hard', topicTitle: '饮食偏好', score: 0.92, hits: 10, lastMentionAt: 2000, status: 'active' },
    { id: 'f2', value: '周五下午去健身', grade: 'long', tier: 'long', topicTitle: '日常计划', score: 0.70, hits: 4, lastMentionAt: 4000, status: 'active' },
    { id: 'f3', value: '旧的临时安排', grade: 'temp', tier: 'temp', topicTitle: '日常计划', score: 0.30, hits: 1, lastMentionAt: 1000, expired: true },
    { id: 'f4', value: '已作废的旧喜好', grade: 'hard', tier: 'hard', topicTitle: '饮食偏好', score: 0.99, hits: 20, lastMentionAt: 5000, invalidated: true }
  ];

  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { grade: 'hard' }).map((r) => r.id)), ['f1']);
  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { grade: 'expired' }).map((r) => r.id)), ['f3']);
  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { grade: 'invalidated' }).map((r) => r.id)), ['f4']);
  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { topic: '日常计划' }).map((r) => r.id)), ['f2', 'f3']);
  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { query: '拿铁' }).map((r) => r.id)), ['f1']);
  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { sort: 'recent' }).map((r) => r.id)), ['f4', 'f2', 'f1', 'f3']);
  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { sort: 'hits' }).map((r) => r.id)), ['f4', 'f1', 'f2', 'f3']);
  assert.deepEqual(plain(helpers.filterAndSortFacts(rows, { sort: 'score' }).map((r) => r.id)), ['f4', 'f1', 'f2', 'f3']);
});

test('structural smoke test: DsmpPanel, MemoryTab, QqChannelTab, SettingsTab, ChatTab and ErrorBoundary render cleanly', () => {
  const { mod, renderOnce, React } = loadClientModule();

  // 1. DsmpPanel primary nav
  const panelTree = expandTree(renderOnce(mod.DsmpPanel, {}));
  const panelText = collectText(panelTree).join(' ');
  assert.match(panelText, /聊天/);
  assert.match(panelText, /记忆/);
  assert.match(panelText, /连接/);
  assert.match(panelText, /设置/);

  // 2. MemoryTab 4 workspace groups (高级 collapsed by default)
  const memTree = expandTree(renderOnce(mod.MemoryTab, { active: true }));
  const memText = collectText(memTree).join(' ');
  assert.match(memText, /星图/);
  assert.match(memText, /记忆库/);
  assert.match(memText, /运行/);
  assert.match(memText, /高级/);
  assert.match(memText, /记忆星图/);
  assert.match(memText, /长期事实/);
  assert.match(memText, /运行概览/);

  // 3. QqChannelTab renders status bar and 4 group tabs
  const qqTree = expandTree(renderOnce(mod.QqChannelTab, { active: true, initialSection: 'overview' }));
  const qqText = collectText(qqTree).join(' ');
  assert.match(qqText, /总览与运维/);
  assert.match(qqText, /消息/);
  assert.match(qqText, /账号与权限/);
  assert.match(qqText, /仿真/);

  // 4. SettingsTab renders 6 groups and danger zone notice
  const setTree = expandTree(renderOnce(mod.SettingsTab, { scale: 100, onScale: () => {} }));
  const setText = collectText(setTree).join(' ');
  assert.match(setText, /外观/);
  assert.match(setText, /模型/);
  assert.match(setText, /角色/);
  assert.match(setText, /记忆与数据/);
  assert.match(setText, /数据危险区/);
  assert.match(setText, /服务与诊断/);
  assert.match(setText, /关于/);

  // 5. ChatTab renders composer and session rail
  const chatTree = expandTree(renderOnce(mod.ChatTab, { active: true }));
  const chatText = collectText(chatTree).join(' ');
  assert.match(chatText, /会话/);

  // 6. PanelErrorBoundary catches error and renders retry fallback
  const boundary = new mod.PanelErrorBoundary({ name: '测试页签', children: React.createElement('div', null, 'ok') });
  const derived = mod.PanelErrorBoundary.getDerivedStateFromError(new Error('模拟崩溃'));
  boundary.state = derived;
  const errTree = expandTree(boundary.render());
  const errText = collectText(errTree).join(' ');
  assert.match(errText, /渲染出错/);
  assert.match(errText, /模拟崩溃/);
  assert.match(errText, /重试视图/);
});
