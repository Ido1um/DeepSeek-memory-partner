window.__ModuleLoader__.load({
  id: '@local/dsmp',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    const React = require('react');
    const h = React.createElement;
    const inject = ['slots', 'layout'];

    function DsmpIcon(props) {
      const size = Number(props && props.size) || 18;
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true'
      },
        h('path', { d: 'M12 3.2c-3.6 0-6.2 2.4-6.2 5.5 0 1.5.6 2.6 1.5 3.5-1 .6-1.7 1.7-1.7 3 0 1.9 1.6 3.3 3.9 3.3h.7c.6 1.3 1.9 2.2 3.5 2.2 2.1 0 3.7-1.5 3.7-3.5 0-.6-.2-1.2-.4-1.7 1.2-.9 2-2.4 2-4.1 0-1.6-.8-3-2-3.9' }),
        h('path', { d: 'M9.5 9.5h.01M14.5 9.5h.01M9.2 14.2c.8.9 1.7 1.3 2.8 1.3s2-.4 2.8-1.3' })
      );
    }

    // 统一走 DSH 主题令牌：所有页签的底色/文字/边框都继承系统主题，
    // 只有「记忆」页签的 .dsmp-wb 容器再覆盖同名变量（同样映射到 DSH 令牌）。
    const colors = {
      accent: 'var(--wb-accent, var(--dsw-alias-brand-primary, #4c8dff))',
      accentSoft: 'var(--wb-accent-soft, var(--dsw-alias-interactive-bg-hover-accent, rgba(76,141,255,.14)))',
      border: 'var(--wb-line, var(--dsw-alias-border-l1, rgba(127,127,127,.20)))',
      borderStrong: 'var(--wb-line-strong, var(--dsw-alias-border-l2, rgba(127,127,127,.34)))',
      soft: 'var(--wb-soft, var(--dsw-alias-fill-muted, rgba(127,127,127,.06)))',
      bubble: 'var(--wb-panel2, var(--dsw-alias-bg-layer-2, rgba(127,127,127,.10)))',
      userBubble: 'var(--wb-accent-soft, var(--dsw-alias-interactive-bg-hover-accent, rgba(76,141,255,.16)))',
      danger: 'var(--wb-bad, var(--dsw-alias-state-error-primary, #e06c75))',
      ok: 'var(--wb-ok, var(--dsw-alias-state-success-primary, #3fb950))',
      warn: 'var(--wb-warn, var(--dsw-alias-state-warn-primary, #d29922))'
    };

    const monoFont = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    /** Shell-level names shared by every tab; filled from /api/dsmp/status. */
    const shell = { label: '记忆面板', role: '' };

    // Electron/custom-protocol renderers do not always send Sec-Fetch-Site, so
    // the host cannot accept "same-origin" alone. Fetch the write token once and
    // attach it to every mutating DSMP call; GETs stay untouched.
    const nativeFetch = (input, init) => window.fetch(input, init);
    let writeTokenValue = '';
    let writeTokenPending = null;
    function loadWriteToken() {
      if (writeTokenValue) return Promise.resolve(writeTokenValue);
      if (!writeTokenPending) {
        writeTokenPending = nativeFetch('/api/dsmp/status', { cache: 'no-store' })
          .then((res) => res.json())
          .then((data) => { writeTokenValue = (data && data.writeToken) || ''; return writeTokenValue; })
          .catch(() => '')
          .finally(() => { writeTokenPending = null; });
      }
      return writeTokenPending;
    }
    async function apiFetch(input, init) {
      const opts = init ? { ...init } : {};
      const method = String(opts.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
        const token = await loadWriteToken();
        if (token) opts.headers = { ...(opts.headers || {}), 'x-dsmp-token': token };
      }
      return nativeFetch(input, opts);
    }

    // Uncaught client errors otherwise blank the whole panel with no trace.
    // Report them to the host so the next reproduction leaves a log we can read.
    let clientErrorHooksInstalled = false;
    function reportClientError(kind, err, extra) {
      try {
        let message = '';
        let stack = '';
        if (err && typeof err === 'object') {
          message = String(err.message || err);
          stack = String(err.stack || '');
        } else {
          message = String(err || '');
        }
        const body = JSON.stringify({
          kind: String(kind || 'error'),
          message: message.slice(0, 2000),
          stack: stack.slice(0, 8000),
          at: Date.now(),
          href: (typeof location !== 'undefined' ? String(location.href) : ''),
          extra: extra || null
        });
        apiFetch('/api/dsmp/client-error', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body
        }).catch(() => {});
      } catch {
        /* reporting must never throw */
      }
    }
    function installClientErrorHooks() {
      if (clientErrorHooksInstalled || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
      clientErrorHooksInstalled = true;
      window.addEventListener('error', (ev) => {
        reportClientError('window.error', (ev && ev.error) || (ev && ev.message), {
          filename: ev && ev.filename, lineno: ev && ev.lineno, colno: ev && ev.colno
        });
      });
      window.addEventListener('unhandledrejection', (ev) => {
        reportClientError('unhandledrejection', ev && ev.reason);
      });
    }

    // ---- 2.3.7 Phase 1 地基：纯函数、路由/状态持久化、轮询控制、图标与统一 UI 组件 ----
    const STORAGE_VERSION = 'v237';
    const STORAGE_KEYS = {
      memoryView: `dsmp.${STORAGE_VERSION}.memory.view`,
      memoryAdvOpen: `dsmp.${STORAGE_VERSION}.memory.advOpen`,
      memorySideCollapsed: `dsmp.${STORAGE_VERSION}.memory.sideCollapsed`,
      memoryHealthOpen: `dsmp.${STORAGE_VERSION}.memory.healthOpen`,
      memoryFactsPrefs: `dsmp.${STORAGE_VERSION}.memory.factsPrefs`,
      starPrefs: `dsmp.${STORAGE_VERSION}.star.prefs`,
      chatPinned: `dsmp.${STORAGE_VERSION}.chat.pinned`,
      chatDrafts: `dsmp.${STORAGE_VERSION}.chat.drafts`,
      qqSection: `dsmp.${STORAGE_VERSION}.qq.section`,
      settingsOpen: `dsmp.${STORAGE_VERSION}.settings.open`
    };

    function storageGet(key, fallback) {
      try {
        if (typeof localStorage === 'undefined') return fallback;
        const raw = localStorage.getItem(key);
        return raw == null ? fallback : raw;
      } catch {
        return fallback;
      }
    }
    function storageSet(key, value) {
      try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(key, String(value));
      } catch { /* ignore storage quota or private mode */ }
    }
    function storageGetJson(key, fallback) {
      const raw = storageGet(key, null);
      if (raw == null) return fallback;
      try { return JSON.parse(raw); } catch { return fallback; }
    }
    function storageSetJson(key, value) {
      try { storageSet(key, JSON.stringify(value)); } catch { /* ignore */ }
    }

    function prefersReducedMotion() {
      try {
        return Boolean(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      } catch {
        return false;
      }
    }

    // 统一格式化纯函数
    function fmtNumber(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return '0';
      return n.toLocaleString('en-US');
    }
    function fmtMoney(value, symbol = '¥') {
      const n = Number(value);
      if (!Number.isFinite(n)) return `${symbol}0.000`;
      return `${symbol}${n.toFixed(3)}`;
    }
    function fmtPercent(ratio, digits = 1) {
      const n = Number(ratio);
      if (!Number.isFinite(n)) return `0.${'0'.repeat(Math.max(0, digits))}%`;
      const pct = Math.max(0, n) * 100;
      return `${pct.toFixed(digits)}%`;
    }
    function fmtBytes(bytes) {
      const n = Number(bytes);
      if (!Number.isFinite(n) || n <= 0) return '0 B';
      if (n < 1024) return `${Math.round(n)} B`;
      if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
      if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
      return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }
    function fmtDuration(seconds) {
      const n = Number(seconds);
      if (!Number.isFinite(n) || n <= 0) return '0s';
      const s = Math.round(n);
      if (s < 60) return `${s}s`;
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return rem ? `${m}m ${rem}s` : `${m}m`;
    }
    function fmtRelativeTime(value, now = Date.now()) {
      const t = typeof value === 'number' ? value : Date.parse(String(value || ''));
      if (!Number.isFinite(t) || !t) return '—';
      const diff = Math.max(0, now - t);
      if (diff < 60_000) return '刚刚';
      if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
      if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
      if (diff < 86_400_000 * 30) return `${Math.floor(diff / 86_400_000)} 天前`;
      return fmtTime(t).slice(0, 10);
    }

    // 2.3.7 记忆视图映射：全部旧 view id → 新分组 + 唯一规范视图
    const LEGACY_VIEW_MAP = {
      graph: { view: 'graph', group: '星图', label: '记忆星图', advanced: false },
      starmap: { view: 'graph', group: '星图', label: '记忆星图', advanced: false },
      facts: { view: 'facts', group: '记忆库', label: '长期事实', advanced: false },
      card: { view: 'card', group: '记忆库', label: '事实卡', advanced: false },
      review: { view: 'review', group: '记忆库', label: '日终复习', advanced: false },
      claims: { view: 'claims', group: '记忆库', label: '待确认', advanced: false },
      disputes: { view: 'disputes', group: '记忆库', label: '待裁决', advanced: false },
      topics: { view: 'topics', group: '记忆库', label: '主题簇', advanced: false },
      episodes: { view: 'episodes', group: '记忆库', label: '情境索引', advanced: false },
      media: { view: 'media', group: '记忆库', label: '媒体墙', advanced: false },
      overview: { view: 'overview', group: '运行', label: '运行概览', advanced: false },
      context: { view: 'context', group: '运行', label: '上下文与轮转', advanced: false },
      sessions: { view: 'sessions', group: '运行', label: '记忆会话策略', advanced: false },
      usage: { view: 'usage', group: '运行', label: '模型消费账单', advanced: false },
      billing: { view: 'usage', group: '运行', label: '模型消费账单', advanced: false },
      activation: { view: 'activation', group: '运行', label: '激活开关', advanced: false },
      folds: { view: 'folds', group: '运行', label: '折叠记录', advanced: false },
      config: { view: 'config', group: '高级', label: '生效配置', advanced: true },
      recall: { view: 'recall', group: '高级', label: '检索调试', advanced: true },
      export: { view: 'export', group: '高级', label: '记忆导出', advanced: true },
      window: { view: 'window', group: '高级', label: '原始窗口回放', advanced: true },
      monthly: { view: 'monthly', group: '高级', label: '月摘要', advanced: true }
    };

    const QQ_SECTION_IDS = ['overview', 'sessions', 'persona', 'sim', 'slang', 'access', 'usage', 'ops'];
    const SETTINGS_GROUP_IDS = ['appearance', 'model', 'persona', 'memory', 'services', 'about'];

    function resolveMemoryView(raw) {
      const key = String(raw || '').trim().toLowerCase();
      return LEGACY_VIEW_MAP[key] || LEGACY_VIEW_MAP.graph;
    }

    function parsePanelHash(hash = '', search = '') {
      const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
      const qTab = String(params.get('dsmp') || '').trim().toLowerCase();
      const qView = String(params.get('view') || '').trim().toLowerCase();
      const cleanHash = String(hash || '').replace(/^#/, '').trim();
      const lower = cleanHash.toLowerCase();
      if (lower.startsWith('dsmp-memory')) {
        const sub = lower.slice('dsmp-memory'.length).replace(/^[/:#?]+/, '');
        const mapped = resolveMemoryView(sub || qView || '');
        return { tab: 'memory', memoryView: mapped.view, qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: Boolean(sub || qView) };
      }
      if (lower.startsWith('dsmp-qq')) {
        const sub = lower.slice('dsmp-qq'.length).replace(/^[/:#?]+/, '');
        const qqSection = QQ_SECTION_IDS.includes(sub) ? sub : 'overview';
        return { tab: 'qq', memoryView: 'graph', qqSection, settingsGroup: '', explicit: true, hasSubView: Boolean(sub) };
      }
      if (lower.startsWith('dsmp-settings')) {
        const sub = lower.slice('dsmp-settings'.length).replace(/^[/:#?]+/, '');
        const settingsGroup = SETTINGS_GROUP_IDS.includes(sub) ? sub : '';
        return { tab: 'settings', memoryView: 'graph', qqSection: 'overview', settingsGroup, explicit: true, hasSubView: Boolean(sub) };
      }
      if (lower.startsWith('dsmp-chat')) {
        return { tab: 'chat', memoryView: 'graph', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: false };
      }
      if (qTab === 'memory') {
        const mapped = resolveMemoryView(qView || '');
        return { tab: 'memory', memoryView: mapped.view, qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: Boolean(qView) };
      }
      if (qTab === 'qq' || qTab === 'settings' || qTab === 'chat') {
        return { tab: qTab, memoryView: 'graph', qqSection: 'overview', settingsGroup: '', explicit: true, hasSubView: false };
      }
      return { tab: 'chat', memoryView: 'graph', qqSection: 'overview', settingsGroup: '', explicit: false, hasSubView: false };
    }

    function formatPanelHash({ tab, memoryView, qqSection, settingsGroup }) {
      if (tab === 'memory') return memoryView && memoryView !== 'graph' ? `#dsmp-memory/${memoryView}` : '#dsmp-memory';
      if (tab === 'qq') return qqSection && qqSection !== 'overview' ? `#dsmp-qq/${qqSection}` : '#dsmp-qq';
      if (tab === 'settings') return settingsGroup ? `#dsmp-settings/${settingsGroup}` : '#dsmp-settings';
      return '#dsmp-chat';
    }

    // 事实列表筛选与排序纯函数
    function filterAndSortFacts(rows, opts = {}) {
      const list = Array.isArray(rows) ? rows : [];
      const gradeFilter = opts.grade || 'all';
      const tierFilter = opts.tier || 'all';
      const topicFilter = opts.topic || 'all';
      const query = String(opts.query || '').trim().toLowerCase();
      const sort = opts.sort || 'score';
      const filtered = list.filter((row) => {
        if (!row) return false;
        if (gradeFilter === 'expired') {
          if (!(row.expired && !row.invalidated)) return false;
        } else if (gradeFilter === 'invalidated') {
          if (!row.invalidated) return false;
        } else if (gradeFilter !== 'all') {
          if (row.expired || row.invalidated || (row.status && row.status !== 'active')) return false;
          if (row.grade !== gradeFilter) return false;
        }
        if (tierFilter !== 'all' && row.tier !== tierFilter) return false;
        if (topicFilter !== 'all') {
          const topic = row.topicTitle || row.topicId || '';
          if (topic !== topicFilter) return false;
        }
        if (query) {
          const hay = [
            row.value, row.text, row.slotLabel, row.slot, row.topicTitle, row.topicId, row.author, row.id
          ].filter(Boolean).join(' ').toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
      const copy = filtered.slice();
      copy.sort((a, b) => {
        if (sort === 'recent') {
          const ta = Number(a.lastMentionAt || Date.parse(a.at || '') || 0);
          const tb = Number(b.lastMentionAt || Date.parse(b.at || '') || 0);
          return tb - ta || (Number(b.score) || 0) - (Number(a.score) || 0);
        }
        if (sort === 'name') {
          return String(a.value || a.text || a.id || '').localeCompare(String(b.value || b.text || b.id || ''), 'zh-CN');
        }
        if (sort === 'hits') {
          return (Number(b.hits) || 0) - (Number(a.hits) || 0) || (Number(b.score) || 0) - (Number(a.score) || 0);
        }
        return (Number(b.score) || 0) - (Number(a.score) || 0);
      });
      return copy;
    }

    // 命令面板搜索纯函数
    function searchCommands(query, items) {
      const list = Array.isArray(items) ? items : [];
      const q = String(query || '').trim().toLowerCase();
      if (!q) return list.slice(0, 30);
      const terms = q.split(/\s+/).filter(Boolean);
      const scored = [];
      for (const item of list) {
        if (!item) continue;
        const title = String(item.title || '').toLowerCase();
        const sub = String(item.subtitle || '').toLowerCase();
        const kw = String(item.keywords || '').toLowerCase();
        const group = String(item.group || '').toLowerCase();
        const hay = `${title} ${sub} ${kw} ${group}`;
        if (!terms.every((t) => hay.includes(t))) continue;
        let score = 10;
        if (title === q) score += 100;
        else if (title.startsWith(q)) score += 60;
        else if (title.includes(q)) score += 35;
        else if (kw.includes(q)) score += 20;
        scored.push({ item, score });
      }
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, 30).map((entry) => entry.item);
    }

    // 统一 Toast 总线（成功 2s 自动消失，失败常驻可重试；彻底替代 alert）
    const toastBus = (() => {
      let nextId = 1;
      let list = [];
      const listeners = new Set();
      const timers = new Map();
      const emit = () => { for (const fn of listeners) fn(list); };
      const dismiss = (id) => {
        if (timers.has(id)) {
          if (typeof clearTimeout === 'function') clearTimeout(timers.get(id));
          timers.delete(id);
        }
        list = list.filter((item) => item.id !== id);
        emit();
      };
      const push = ({ tone = 'info', message, retry = null, duration } = {}) => {
        if (!message) return 0;
        const id = nextId++;
        const item = { id, tone, message: String(message), retry: typeof retry === 'function' ? retry : null };
        list = [...list.slice(-3), item];
        emit();
        const ms = duration !== undefined ? duration : (tone === 'ok' ? 2000 : tone === 'error' ? 0 : 3500);
        if (ms > 0 && typeof setTimeout === 'function') timers.set(id, setTimeout(() => dismiss(id), ms));
        return id;
      };
      return {
        subscribe(fn) { listeners.add(fn); fn(list); return () => listeners.delete(fn); },
        dismiss,
        push,
        ok(message) { return push({ tone: 'ok', message, duration: 2000 }); },
        info(message) { return push({ tone: 'info', message, duration: 3200 }); },
        warn(message) { return push({ tone: 'warn', message, duration: 4500 }); },
        error(message, retry) { return push({ tone: 'error', message, retry, duration: 0 }); }
      };
    })();

    // 统一二次确认弹层总线（替代 window.confirm）
    const confirmBus = (() => {
      let current = null;
      const listeners = new Set();
      const emit = () => { for (const fn of listeners) fn(current); };
      return {
        subscribe(fn) { listeners.add(fn); fn(current); return () => listeners.delete(fn); },
        ask(options) {
          return new Promise((resolve) => {
            current = { ...(options || {}), resolve };
            emit();
          });
        },
        close(result) {
          const item = current;
          current = null;
          emit();
          if (item && typeof item.resolve === 'function') item.resolve(Boolean(result));
        }
      };
    })();

    // 页面可见性与页签活跃感知轮询控制器（切 tab / 隐藏时暂停，回到前台立即刷新一次）
    function useVisibilityPoll(fn, intervalMs, active = true) {
      const fnRef = React.useRef(fn);
      fnRef.current = fn;
      React.useEffect(() => {
        if (!active || !intervalMs) return undefined;
        let timer = null;
        let inFlight = false;
        const run = async () => {
          if (inFlight) return;
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          inFlight = true;
          try { await fnRef.current(); } catch { /* caller handles */ }
          finally { inFlight = false; }
        };
        const start = () => {
          if (timer) clearInterval(timer);
          timer = setInterval(run, intervalMs);
        };
        const stop = () => {
          if (timer) { clearInterval(timer); timer = null; }
        };
        const onVis = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
            stop();
          } else {
            run();
            start();
          }
        };
        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
          start();
        }
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', onVis);
        }
        return () => {
          stop();
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', onVis);
          }
        };
      }, [intervalMs, active]);
    }

    // 统一内联 SVG 图标集（currentColor，16/18/20 三档，无 emoji）
    function SvgIcon({ size = 16, children, className }) {
      const s = size === 20 ? 20 : size === 18 ? 18 : 16;
      return h('svg', {
        width: s,
        height: s,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.75,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        className
      }, children);
    }
    const Icons = {
      search: (size = 16) => h(SvgIcon, { size }, h('circle', { cx: 11, cy: 11, r: 7 }), h('path', { d: 'M20 20l-3.8-3.8' })),
      close: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M6 6l12 12M18 6L6 18' })),
      refresh: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M20 11a8 8 0 1 0 2 5.3' }), h('path', { d: 'M20 4v7h-7' })),
      plus: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M12 5v14M5 12h14' })),
      chevLeft: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M14.5 6.5L9 12l5.5 5.5' })),
      chevRight: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M9.5 6.5L15 12l-5.5 5.5' })),
      chevDown: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M6.5 9.5L12 15l5.5-5.5' })),
      chevUp: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M6.5 14.5L12 9l5.5 5.5' })),
      pin: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M15 4l5 5-4 4v4l-3-3-5 5-1-1 5-5-3-3h4l2-6z' })),
      copy: (size = 16) => h(SvgIcon, { size }, h('rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }), h('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' })),
      check: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M5 12.5l4.5 4.5L19 7.5' })),
      alert: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M12 3L2.5 20h19L12 3z' }), h('path', { d: 'M12 9.5v4.5M12 17h.01' })),
      info: (size = 16) => h(SvgIcon, { size }, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'M12 11v5M12 8h.01' })),
      history: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }), h('path', { d: 'M3 3v5h5M12 7v5l3 2' })),
      arrowDown: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M12 5v14M6 13l6 6 6-6' })),
      external: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M14 4h6v6M10 14L20 4M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5' })),
      star: (size = 16) => h(SvgIcon, { size }, h('circle', { cx: 12, cy: 12, r: 2.5 }), h('circle', { cx: 5, cy: 7, r: 1.5 }), h('circle', { cx: 19, cy: 8, r: 1.5 }), h('circle', { cx: 17, cy: 18, r: 1.5 }), h('path', { d: 'M6.3 7.8L10 10.6M17.7 8.8L14 10.8M15.8 16.8L13.5 13.8' })),
      sidebar: (size = 16) => h(SvgIcon, { size }, h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }), h('path', { d: 'M9 4v16' })),
      keyboard: (size = 16) => h(SvgIcon, { size }, h('rect', { x: 2.5, y: 5.5, width: 19, height: 13, rx: 2.5 }), h('path', { d: 'M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10' })),
      download: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19h16' })),
      trash: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13' })),
      edit: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M4 20h4l10.5-10.5-4-4L4 16v4z' })),
      maximize: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' })),
      minimize: (size = 16) => h(SvgIcon, { size }, h('path', { d: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' })),
      target: (size = 16) => h(SvgIcon, { size }, h('circle', { cx: 12, cy: 12, r: 7 }), h('circle', { cx: 12, cy: 12, r: 2 }), h('path', { d: 'M12 2v3M12 19v3M2 12h3M19 12h3' }))
    };

    // 统一状态组件库（UI）
    const UI = {
      Button({ variant = 'secondary', size = 'md', type = 'button', className = '', active = false, ...rest }) {
        const cls = ['dsmp-btn', `dsmp-btn-${variant}`, `dsmp-btn-${size}`, active ? 'is-active' : '', className].filter(Boolean).join(' ');
        return h('button', { type, className: cls, ...rest }, rest.children);
      },
      IconButton({ label, title, variant = 'ghost', size = 'sm', className = '', active = false, children, ...rest }) {
        const ariaLabel = label || title || '操作';
        const cls = ['dsmp-btn', 'dsmp-icon-btn', `dsmp-btn-${variant}`, `dsmp-btn-${size}`, active ? 'is-active' : '', className].filter(Boolean).join(' ');
        return h('button', { type: 'button', 'aria-label': ariaLabel, title: title || ariaLabel, className: cls, ...rest }, children);
      },
      Input({ className = '', ...rest }) {
        return h('input', { className: ['dsmp-input', className].filter(Boolean).join(' '), ...rest });
      },
      Select({ className = '', children, ...rest }) {
        return h('select', { className: ['dsmp-select', className].filter(Boolean).join(' '), ...rest }, children);
      },
      Textarea({ className = '', ...rest }) {
        return h('textarea', { className: ['dsmp-textarea', className].filter(Boolean).join(' '), ...rest });
      },
      Field({ label, htmlFor, hint, error, required, className = '', children }) {
        return h('div', { className: ['dsmp-field', className].filter(Boolean).join(' ') },
          label ? h('label', { className: 'dsmp-field-label', htmlFor }, label, required ? h('span', { className: 'dsmp-field-req' }, ' *') : null) : null,
          children,
          error ? h('div', { className: 'dsmp-field-error', role: 'alert' }, error) : null,
          hint && !error ? h('div', { className: 'dsmp-field-hint' }, hint) : null
        );
      },
      Card({ title, subtitle, actions, className = '', style, children }) {
        return h('section', { className: ['dsmp-card', className].filter(Boolean).join(' '), style },
          (title || actions) ? h('div', { className: 'dsmp-card-head' },
            h('div', { className: 'dsmp-card-titles' },
              title ? h('h3', { className: 'dsmp-card-title' }, title) : null,
              subtitle ? h('div', { className: 'dsmp-card-sub' }, subtitle) : null
            ),
            actions ? h('div', { className: 'dsmp-card-actions' }, actions) : null
          ) : null,
          children
        );
      },
      Section({ title, subtitle, badge, open = true, onToggle, actions, className = '', children }) {
        return h('section', { className: ['dsmp-section', open ? 'is-open' : 'is-closed', className].filter(Boolean).join(' ') },
          h('div', { className: 'dsmp-section-bar' },
            onToggle
              ? h('button', {
                  type: 'button',
                  className: 'dsmp-section-toggle',
                  'aria-expanded': Boolean(open),
                  onClick: onToggle
                },
                open ? Icons.chevDown(16) : Icons.chevRight(16),
                h('span', { className: 'dsmp-section-title' }, title),
                badge ? h('span', { className: 'dsmp-chip dsmp-chip-neutral' }, badge) : null,
                subtitle ? h('span', { className: 'dsmp-section-sub' }, subtitle) : null
              )
              : h('div', { className: 'dsmp-section-toggle' },
                h('span', { className: 'dsmp-section-title' }, title),
                badge ? h('span', { className: 'dsmp-chip dsmp-chip-neutral' }, badge) : null,
                subtitle ? h('span', { className: 'dsmp-section-sub' }, subtitle) : null
              ),
            actions ? h('div', { className: 'dsmp-card-actions' }, actions) : null
          ),
          open ? h('div', { className: 'dsmp-section-body' }, children) : null
        );
      },
      Chip({ tone = 'neutral', className = '', title, children }) {
        return h('span', { className: ['dsmp-chip', `dsmp-chip-${tone}`, className].filter(Boolean).join(' '), title }, children);
      },
      Stat({ label, value, hint, tone = 'neutral', className = '' }) {
        return h('div', { className: ['dsmp-stat', `dsmp-stat-${tone}`, className].filter(Boolean).join(' ') },
          h('div', { className: 'dsmp-stat-label' }, label),
          h('div', { className: 'dsmp-stat-value' }, value),
          hint ? h('div', { className: 'dsmp-stat-hint' }, hint) : null
        );
      },
      KV({ label, value, mono = false, copyText, className = '', children }) {
        const display = children !== undefined ? children : value;
        const doCopy = () => {
          const text = String(copyText || value || '');
          if (!text) return;
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => toastBus.ok('已复制到剪贴板')).catch(() => toastBus.error('复制失败'));
          }
        };
        return h('div', { className: ['dsmp-kv', className].filter(Boolean).join(' ') },
          h('span', { className: 'dsmp-kv-label' }, label),
          h('span', { className: ['dsmp-kv-value', mono ? 'dsmp-mono' : ''].filter(Boolean).join(' ') }, display),
          copyText ? h(UI.IconButton, { label: `复制${label}`, onClick: doCopy }, Icons.copy(16)) : null
        );
      },
      Banner({ tone = 'info', title, children, onRetry, retryLabel = '重试', onDismiss, className = '' }) {
        return h('div', {
          className: ['dsmp-banner', `dsmp-banner-${tone}`, className].filter(Boolean).join(' '),
          role: tone === 'danger' ? 'alert' : 'status'
        },
          h('span', { className: 'dsmp-banner-icon' }, tone === 'danger' || tone === 'warn' ? Icons.alert(16) : tone === 'ok' ? Icons.check(16) : Icons.info(16)),
          h('div', { className: 'dsmp-banner-body' },
            title ? h('strong', { className: 'dsmp-banner-title' }, title) : null,
            h('div', { className: 'dsmp-banner-text' }, children)
          ),
          onRetry ? h(UI.Button, { size: 'sm', variant: 'secondary', onClick: onRetry }, retryLabel) : null,
          onDismiss ? h(UI.IconButton, { label: '关闭提示', onClick: onDismiss }, Icons.close(16)) : null
        );
      },
      EmptyState({ title, description, actionLabel, onAction, secondaryLabel, onSecondary, className = '' }) {
        return h('div', { className: ['dsmp-empty', className].filter(Boolean).join(' ') },
          h('div', { className: 'dsmp-empty-title' }, title || '暂无内容'),
          description ? h('div', { className: 'dsmp-empty-desc' }, description) : null,
          (actionLabel && onAction) || (secondaryLabel && onSecondary)
            ? h('div', { className: 'dsmp-empty-actions' },
                actionLabel && onAction ? h(UI.Button, { variant: 'primary', size: 'sm', onClick: onAction }, actionLabel) : null,
                secondaryLabel && onSecondary ? h(UI.Button, { variant: 'secondary', size: 'sm', onClick: onSecondary }, secondaryLabel) : null
              )
            : null
        );
      },
      Skeleton({ rows = 4, height = 16, className = '' }) {
        const items = [];
        for (let i = 0; i < rows; i += 1) {
          items.push(h('div', {
            key: i,
            className: 'dsmp-skel-line',
            style: { height, width: `${i === rows - 1 ? 64 : i % 2 ? 86 : 100}%` }
          }));
        }
        return h('div', { className: ['dsmp-skel', className].filter(Boolean).join(' '), 'aria-busy': 'true', 'aria-label': '加载中' }, ...items);
      },
      Tabs({ items = [], value, onChange, ariaLabel = '切换视图', className = '' }) {
        return h('div', { className: ['dsmp-tabs', className].filter(Boolean).join(' '), role: 'tablist', 'aria-label': ariaLabel },
          items.map((item) => h('button', {
            key: item.id,
            type: 'button',
            role: 'tab',
            'aria-selected': value === item.id,
            className: ['dsmp-tab-btn', value === item.id ? 'is-active' : ''].filter(Boolean).join(' '),
            onClick: () => onChange && onChange(item.id)
          },
            item.label,
            item.count != null ? h('span', { className: 'dsmp-tab-count' }, String(item.count)) : null
          ))
        );
      },
      Table({ columns = [], rows = [], sortKey = '', sortDir = 'desc', onSort, emptyText = '暂无记录', compact = false, className = '' }) {
        if (!rows.length) return h(UI.EmptyState, { title: emptyText });
        return h('div', { className: ['dsmp-table-wrap', compact ? 'is-compact' : '', className].filter(Boolean).join(' ') },
          h('table', { className: 'dsmp-table' },
            h('thead', null, h('tr', null, columns.map((col) => h('th', {
              key: col.key,
              className: [col.align === 'right' ? 'is-num' : '', col.sortable ? 'is-sortable' : ''].filter(Boolean).join(' '),
              onClick: col.sortable && onSort ? () => onSort(col.key) : undefined
            },
              col.label,
              col.sortable && sortKey === col.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : null
            )))),
            h('tbody', null, rows.map((row, ri) => h('tr', {
              key: row._key != null ? row._key : ri,
              className: row._onClick ? 'is-clickable' : '',
              onClick: row._onClick
            }, columns.map((col) => h('td', {
              key: col.key,
              'data-label': col.label,
              className: col.align === 'right' ? 'is-num' : ''
            }, col.render ? col.render(row) : (row[col.key] != null ? row[col.key] : '—'))))))
          )
        );
      },
      Drawer({ open, title, subtitle, onClose, width = 440, headerActions, children }) {
        const panelRef = React.useRef(null);
        React.useEffect(() => {
          if (!open || typeof window === 'undefined') return undefined;
          const prev = typeof document !== 'undefined' ? document.activeElement : null;
          const onKey = (ev) => { if (ev.key === 'Escape' && onClose) { ev.stopPropagation(); onClose(); } };
          window.addEventListener('keydown', onKey);
          requestAnimationFrame(() => { if (panelRef.current && panelRef.current.focus) panelRef.current.focus(); });
          return () => {
            window.removeEventListener('keydown', onKey);
            if (prev && typeof prev.focus === 'function') try { prev.focus(); } catch { /* ignore */ }
          };
        }, [open, onClose]);
        if (!open) return null;
        return h('div', {
          className: 'dsmp-overlay',
          onClick: (ev) => { if (ev.target === ev.currentTarget && onClose) onClose(); }
        },
          h('div', {
            ref: panelRef,
            tabIndex: -1,
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': title || '详情抽屉',
            className: 'dsmp-drawer',
            style: { '--dsmp-drawer-w': `${width}px` }
          },
            h('div', { className: 'dsmp-drawer-head' },
              h('div', { className: 'dsmp-drawer-titles' },
                h('h3', { className: 'dsmp-drawer-title' }, title || '详情'),
                subtitle ? h('div', { className: 'dsmp-drawer-sub' }, subtitle) : null
              ),
              headerActions ? h('div', { className: 'dsmp-card-actions' }, headerActions) : null,
              h(UI.IconButton, { label: '关闭', onClick: onClose }, Icons.close(16))
            ),
            h('div', { className: 'dsmp-drawer-body' }, children)
          )
        );
      },
      Lightbox({ images = [], index = 0, onClose, onIndex }) {
        const list = Array.isArray(images) ? images : [];
        const cur = list[index] || null;
        React.useEffect(() => {
          if (!cur || typeof window === 'undefined') return undefined;
          const onKey = (ev) => {
            if (ev.key === 'Escape' && onClose) onClose();
            if (ev.key === 'ArrowLeft' && list.length > 1 && onIndex) onIndex((index - 1 + list.length) % list.length);
            if (ev.key === 'ArrowRight' && list.length > 1 && onIndex) onIndex((index + 1) % list.length);
          };
          window.addEventListener('keydown', onKey);
          return () => window.removeEventListener('keydown', onKey);
        }, [cur, index, list.length, onClose, onIndex]);
        if (!cur) return null;
        return h('div', {
          className: 'dsmp-overlay dsmp-lightbox-bg',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '图片预览',
          onClick: (ev) => { if (ev.target === ev.currentTarget && onClose) onClose(); }
        },
          h('div', { className: 'dsmp-lightbox' },
            h('div', { className: 'dsmp-lightbox-bar' },
              h('span', { className: 'dsmp-lightbox-name' }, `${cur.name || cur.alt || '图片'}${list.length > 1 ? ` (${index + 1}/${list.length})` : ''}`),
              h('div', { className: 'dsmp-card-actions' },
                h('a', { className: 'dsmp-btn dsmp-btn-secondary dsmp-btn-sm', href: cur.src, download: cur.name || 'image' }, Icons.download(16), '下载'),
                h('a', { className: 'dsmp-btn dsmp-btn-secondary dsmp-btn-sm', href: cur.src, target: '_blank', rel: 'noopener' }, Icons.external(16), '新标签打开'),
                h(UI.IconButton, { label: '关闭预览', onClick: onClose }, Icons.close(16))
              )
            ),
            h('div', { className: 'dsmp-lightbox-stage' },
              list.length > 1 ? h(UI.IconButton, {
                label: '上一张',
                className: 'dsmp-lightbox-nav is-prev',
                onClick: () => onIndex && onIndex((index - 1 + list.length) % list.length)
              }, Icons.chevLeft(20)) : null,
              h('img', { src: cur.src, alt: cur.name || cur.alt || '图片', className: 'dsmp-lightbox-img' }),
              list.length > 1 ? h(UI.IconButton, {
                label: '下一张',
                className: 'dsmp-lightbox-nav is-next',
                onClick: () => onIndex && onIndex((index + 1) % list.length)
              }, Icons.chevRight(20)) : null
            )
          )
        );
      }
    };

    function ToastHost() {
      const [items, setItems] = React.useState([]);
      React.useEffect(() => toastBus.subscribe(setItems), []);
      if (!items.length) return null;
      return h('div', { className: 'dsmp-toast-stack', 'aria-live': 'polite' },
        items.map((item) => h('div', {
          key: item.id,
          className: `dsmp-toast dsmp-toast-${item.tone}`,
          role: item.tone === 'error' ? 'alert' : 'status'
        },
          h('span', { className: 'dsmp-toast-icon' }, item.tone === 'ok' ? Icons.check(16) : item.tone === 'error' || item.tone === 'warn' ? Icons.alert(16) : Icons.info(16)),
          h('span', { className: 'dsmp-toast-msg' }, item.message),
          item.retry ? h(UI.Button, {
            size: 'sm',
            variant: 'secondary',
            onClick: () => { toastBus.dismiss(item.id); item.retry(); }
          }, '重试') : null,
          h(UI.IconButton, { label: '关闭通知', onClick: () => toastBus.dismiss(item.id) }, Icons.close(16))
        ))
      );
    }

    function ConfirmDialogHost() {
      const [req, setReq] = React.useState(null);
      const [typed, setTyped] = React.useState('');
      const boxRef = React.useRef(null);
      React.useEffect(() => confirmBus.subscribe((next) => { setReq(next); setTyped(''); }), []);
      React.useEffect(() => {
        if (!req || typeof window === 'undefined') return undefined;
        const onKey = (ev) => { if (ev.key === 'Escape') confirmBus.close(false); };
        window.addEventListener('keydown', onKey);
        requestAnimationFrame(() => { if (boxRef.current && boxRef.current.focus) boxRef.current.focus(); });
        return () => window.removeEventListener('keydown', onKey);
      }, [req]);
      if (!req) return null;
      const needText = String(req.requireText || '');
      const canConfirm = !needText || typed.trim() === needText;
      return h('div', {
        className: 'dsmp-overlay',
        onClick: (ev) => { if (ev.target === ev.currentTarget) confirmBus.close(false); }
      },
        h('div', {
          ref: boxRef,
          tabIndex: -1,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': req.title || '确认操作',
          className: 'dsmp-modal'
        },
          h('div', { className: 'dsmp-modal-head' },
            h('h3', { className: 'dsmp-modal-title' }, req.title || '确认操作'),
            h(UI.IconButton, { label: '取消', onClick: () => confirmBus.close(false) }, Icons.close(16))
          ),
          h('div', { className: 'dsmp-modal-body' },
            req.message ? h('p', { className: 'dsmp-modal-msg' }, req.message) : null,
            req.impact ? h('div', { className: 'dsmp-banner dsmp-banner-warn' },
              h('span', { className: 'dsmp-banner-icon' }, Icons.alert(16)),
              h('div', { className: 'dsmp-banner-text' }, req.impact)
            ) : null,
            needText ? h(UI.Field, { label: `请输入「${needText}」以确认` },
              h(UI.Input, { value: typed, onChange: (e) => setTyped(e.target.value), placeholder: needText, autoFocus: true })
            ) : null
          ),
          h('div', { className: 'dsmp-modal-foot' },
            h(UI.Button, { variant: 'secondary', onClick: () => confirmBus.close(false) }, req.cancelLabel || '取消'),
            h(UI.Button, {
              variant: req.danger ? 'danger' : 'primary',
              disabled: !canConfirm,
              onClick: () => confirmBus.close(true)
            }, req.confirmLabel || '确认')
          )
        )
      );
    }

    const styles = {
      page: {
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        padding: '20px 26px 16px',
        color: 'inherit',
        boxSizing: 'border-box',
        overflow: 'hidden'
      },
      header: { display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 2 },
      title: { fontSize: 19, fontWeight: 650, margin: 0, letterSpacing: '.01em' },
      hint: { fontSize: 12, opacity: .55 },
      chips: { display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0 2px' },
      chip: {
        fontSize: 11,
        padding: '2px 8px',
        borderRadius: 999,
        border: `1px solid ${colors.border}`,
        background: colors.soft,
        opacity: .9
      },
      tabs: { display: 'flex', gap: 2, margin: '10px 0 14px', borderBottom: `1px solid ${colors.border}` },
      tab: {
        padding: '8px 11px',
        border: 'none',
        borderBottom: '2px solid transparent',
        marginBottom: -1,
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer',
        font: 'inherit',
        fontSize: 13,
        opacity: .6
      },
      tabActive: {
        padding: '8px 11px',
        border: 'none',
        borderBottom: `2px solid ${colors.accent}`,
        marginBottom: -1,
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer',
        font: 'inherit',
        fontSize: 13,
        fontWeight: 600,
        opacity: 1
      },
      button: {
        padding: '8px 12px',
        borderRadius: 8,
        border: `1px solid ${colors.border}`,
        background: colors.soft,
        color: 'inherit',
        cursor: 'pointer',
        font: 'inherit',
        fontSize: 13
      },
      buttonPrimary: {
        padding: '8px 16px',
        borderRadius: 8,
        border: '1px solid transparent',
        background: colors.accent,
        color: 'var(--dsw-alias-label-primary-foreground, #fff)',
        cursor: 'pointer',
        font: 'inherit',
        fontSize: 13,
        fontWeight: 600
      },
      input: {
        padding: '8px 12px',
        borderRadius: 8,
        border: `1px solid ${colors.border}`,
        background: 'var(--wb-panel2, var(--dsw-alias-bg-layer-2, rgba(127,127,127,.10)))',
        color: 'inherit',
        font: 'inherit',
        fontSize: 13,
        outline: 'none',
        // Without border-box a `width: 100%` control is wider than its card by
        // padding + border, which pushed the persona select/textarea out of view.
        boxSizing: 'border-box',
        maxWidth: '100%'
      },
      toolbar: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 },
      status: { fontSize: 12, opacity: .62, padding: '4px 0 8px' },
      list: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '2px 0' },
      body: { flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' },
      scroll: {
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        paddingRight: 6,
        scrollbarGutter: 'stable'
      },
      empty: {
        margin: 'auto',
        textAlign: 'center',
        opacity: .5,
        fontSize: 13,
        lineHeight: 1.9,
        padding: '40px 12px'
      },
      error: { color: colors.danger, fontSize: 12, margin: '4px 0 8px' },
      dayDivider: {
        fontSize: 11,
        opacity: .45,
        textAlign: 'center',
        margin: '6px 0 0',
        letterSpacing: '.05em'
      },
      metaColumn: { fontSize: 11, opacity: .55, lineHeight: 1.5, paddingTop: 4, minWidth: 44 },
      kindBadge: {
        display: 'inline-block',
        marginTop: 2,
        padding: '2px 6px',
        borderRadius: 999,
        border: `1px solid ${colors.border}`,
        fontSize: 11
      },
      subTabs: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
      subTab: {
        border: `1px solid ${colors.border}`,
        background: 'transparent',
        color: 'inherit',
        borderRadius: 999,
        padding: '3px 10px',
        fontSize: 12,
        cursor: 'pointer'
      },
      subTabActive: {
        border: `1px solid ${colors.accent}`,
        background: colors.userBubble,
        color: 'inherit',
        borderRadius: 999,
        padding: '3px 10px',
        fontSize: 12,
        cursor: 'pointer'
      },
      factRow: { borderTop: `1px dashed ${colors.border}`, padding: '6px 0', fontSize: 13, lineHeight: 1.6 },
      dim: { opacity: .6, fontSize: 11 },
      card: {
        border: `1px solid ${colors.border}`,
        borderRadius: 12,
        padding: '16px 18px',
        marginBottom: 14,
        background: 'var(--wb-panel, var(--dsw-alias-bg-layer-1, rgba(127,127,127,.06)))',
        boxShadow: 'var(--wb-shadow, none)',
        // Cards live inside a flex column; without this a wide child (select or
        // long path text) stretches the card past the panel edge.
        boxSizing: 'border-box',
        minWidth: 0,
        maxWidth: '100%'
      },
      row: { display: 'flex', gap: 10, alignItems: 'baseline', padding: '5px 0', fontSize: 13 },
      label: { width: 92, flex: '0 0 auto', opacity: .62, fontSize: 12 },
      value: { flex: '1 1 auto', wordBreak: 'break-all', lineHeight: 1.55 },
      mono: { fontFamily: monoFont, fontSize: 12 },

      // ---- 记忆页签外壳（对齐旧 7351：左导航 + topbar + 内容区） ----
      wbShell: {
        flex: '1 1 auto',
        minHeight: 0,
        display: 'flex',
        gap: 0,
        margin: 0,
        padding: '10px 14px 12px',
        borderRadius: 12,
        border: `1px solid ${colors.border}`,
        background: 'var(--wb-bg, var(--dsw-alias-bg-base, transparent))',
        color: 'var(--wb-text, inherit)',
        fontSize: 14,
        lineHeight: 1.6,
        boxSizing: 'border-box'
      },
      wbSide: {
        width: 208,
        flex: '0 0 208px',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        padding: '8px 12px 12px 0',
        borderRight: `1px solid ${colors.border}`,
        minHeight: 0,
        overflowY: 'auto',
        scrollbarGutter: 'stable'
      },
      wbBrand: {
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: '.02em',
        padding: '4px 10px 10px',
        color: 'var(--wb-text, inherit)'
      },
      wbBrandHint: { fontSize: 11, opacity: .62, fontWeight: 400, marginTop: 2 },
      wbNavGroup: { fontSize: 11, letterSpacing: '.08em', opacity: .56, padding: '12px 10px 4px', textTransform: 'uppercase' },
      wbNavItem: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        border: 'none',
        background: 'transparent',
        color: 'inherit',
        textAlign: 'left',
        padding: '8px 10px',
        borderRadius: 8,
        cursor: 'pointer',
        font: 'inherit',
        fontSize: 13,
        lineHeight: 1.4
      },
      wbNavActive: {
        background: 'var(--wb-hover, var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)))',
        boxShadow: `inset 2px 0 0 ${colors.accent}`,
        fontWeight: 600
      },
      wbSideFoot: { marginTop: 'auto', padding: '10px 10px 2px', fontSize: 11, opacity: .58, lineHeight: 1.6 },
      wbMain: { flex: '1 1 auto', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', paddingLeft: 18 },
      wbTopbar: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
        padding: '2px 0 10px',
        borderBottom: `1px solid ${colors.border}`,
        marginBottom: 12
      },
      wbTopTitle: { fontSize: 16, fontWeight: 700, margin: 0, letterSpacing: '.01em' },
      wbTopHint: { fontSize: 11, opacity: .5 },
      wbTopSpacer: { flex: '1 1 auto' },
      wbPanel: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', paddingRight: 6, scrollbarGutter: 'stable' },
      wbNote: { fontSize: 11, color: 'var(--wb-accent, #4c8dff)', minHeight: 14 },
      wbGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 12 },
      wbStat: {
        border: `1px solid ${colors.border}`,
        background: 'var(--wb-panel2, var(--dsw-alias-bg-layer-2, rgba(127,127,127,.10)))',
        borderRadius: 8,
        padding: '10px 12px',
        minWidth: 0
      },
      wbStatLabel: { fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', opacity: .62 },
      wbStatValue: { fontSize: 20, fontWeight: 650, fontFamily: monoFont, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis' },
      wbTable: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
      wbTh: { textAlign: 'left', padding: '6px 8px', borderBottom: `1px solid ${colors.borderStrong}`, fontSize: 11, opacity: .6, fontWeight: 500, whiteSpace: 'nowrap' },
      wbTd: { padding: '6px 8px', borderBottom: `1px solid ${colors.border}`, verticalAlign: 'top' },
      wbTdNum: { padding: '6px 8px', borderBottom: `1px solid ${colors.border}`, verticalAlign: 'top', textAlign: 'right', fontFamily: monoFont, whiteSpace: 'nowrap' },
      wbTscroll: { overflowX: 'auto', marginTop: 6 },
      wbSectionTitle: { fontSize: 11, letterSpacing: '.1em', textTransform: 'uppercase', opacity: .55, marginBottom: 8 },

      // ---- chat shell (DSH chat surface) ----
      shell: {
        flex: '1 1 auto',
        minHeight: 0,
        display: 'flex',
        border: `1px solid ${colors.border}`,
        borderRadius: 12,
        overflow: 'hidden',
        background: 'transparent'
      },
      rail: {
        width: 212,
        flex: '0 0 auto',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        borderRight: `1px solid ${colors.border}`,
        background: colors.soft
      },
      railCollapsed: {
        width: 46,
        flex: '0 0 auto',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        padding: '10px 0',
        borderRight: `1px solid ${colors.border}`,
        background: colors.soft
      },
      railHead: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        padding: '11px 10px 8px 12px'
      },
      railTitle: { fontSize: 12, fontWeight: 600, opacity: .72, letterSpacing: '.04em' },
      railList: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '0 8px 12px', display: 'flex', flexDirection: 'column', gap: 4 },
      railItem: {
        textAlign: 'left',
        border: '1px solid transparent',
        background: 'transparent',
        color: 'inherit',
        borderRadius: 8,
        padding: '8px',
        cursor: 'pointer',
        font: 'inherit',
        fontSize: 13,
        lineHeight: 1.4,
        display: 'flex',
        flexDirection: 'column',
        gap: 2
      },
      railItemActive: {
        textAlign: 'left',
        border: `1px solid ${colors.border}`,
        background: 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12))',
        color: 'inherit',
        borderRadius: 8,
        padding: '8px',
        cursor: 'pointer',
        font: 'inherit',
        fontSize: 13,
        lineHeight: 1.4,
        display: 'flex',
        flexDirection: 'column',
        gap: 2
      },
      railName: { fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      railMeta: { fontSize: 11, opacity: .62, fontFamily: monoFont },
      main: { flex: '1 1 auto', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' },
      chatHead: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 16px',
        borderBottom: `1px solid ${colors.border}`,
        minHeight: 40
      },
      linkBtn: {
        border: 'none',
        background: 'transparent',
        color: 'inherit',
        opacity: .68,
        fontSize: 12,
        cursor: 'pointer',
        padding: '4px 6px',
        borderRadius: 6
      },
      linkBtnOn: {
        border: `1px solid ${colors.border}`,
        background: colors.soft,
        color: 'inherit',
        opacity: .92,
        fontSize: 12,
        cursor: 'pointer',
        padding: '4px 8px',
        borderRadius: 6
      },
      linkBtnDanger: {
        border: 'none',
        background: 'transparent',
        color: colors.danger,
        fontSize: 12,
        cursor: 'pointer',
        padding: '4px 6px',
        borderRadius: 6
      },
      inlineInput: {
        flex: '1 1 220px',
        minWidth: 120,
        border: `1px solid ${colors.borderStrong}`,
        background: 'transparent',
        color: 'inherit',
        borderRadius: 7,
        padding: '4px 8px',
        font: 'inherit',
        fontSize: 13,
        outline: 'none'
      },
      chatTitle: { fontSize: 13, fontWeight: 600 },
      dot: { width: 7, height: 7, borderRadius: 999, background: colors.ok, display: 'inline-block', flex: '0 0 auto' },
      dotBusy: { width: 7, height: 7, borderRadius: 999, background: colors.warn, display: 'inline-block', flex: '0 0 auto' },
      thread: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '18px 18px 6px' },
      threadInner: { maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 },
      msgRow: { display: 'flex', gap: 10, alignItems: 'flex-start' },
      msgRowUser: { display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: 'flex-end' },
      avatar: {
        width: 26,
        height: 26,
        flex: '0 0 auto',
        borderRadius: 8,
        border: `1px solid ${colors.border}`,
        background: colors.soft,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: colors.accent
      },
      msgBody: { minWidth: 0, maxWidth: '86%', display: 'flex', flexDirection: 'column', gap: 6 },
      who: { fontSize: 12, fontWeight: 600, opacity: .82, display: 'flex', gap: 8, alignItems: 'baseline' },
      when: { fontSize: 11, opacity: .58, fontWeight: 400 },
      text: { fontSize: 14, lineHeight: 1.72, whiteSpace: 'pre-wrap', wordBreak: 'break-word' },
      bubbleUser: {
        background: colors.userBubble,
        border: '1px solid rgba(76,141,255,.20)',
        borderRadius: '12px 12px 4px 12px',
        padding: '8px 12px',
        maxWidth: '78%',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        lineHeight: 1.65,
        fontSize: 14
      },
      toolLine: { fontSize: 11, opacity: .5 },
      composer: {
        border: `1px solid ${colors.border}`,
        background: colors.soft,
        borderRadius: 12,
        margin: '4px 16px 12px',
        padding: '8px 10px 6px'
      },
      composerInner: { maxWidth: 760, margin: '0 auto' },
      composerRow: { display: 'flex', alignItems: 'flex-end', gap: 4 },
      textarea: {
        flex: '1 1 auto',
        minHeight: 38,
        maxHeight: 160,
        resize: 'none',
        padding: '7px 4px',
        border: 'none',
        outline: 'none',
        background: 'transparent',
        color: 'inherit',
        font: 'inherit',
        fontSize: 14,
        lineHeight: 1.6
      },
      iconBtn: {
        width: 30,
        height: 30,
        flex: '0 0 auto',
        borderRadius: 8,
        border: '1px solid transparent',
        background: 'transparent',
        color: 'inherit',
        opacity: .72,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0
      },
      sendBtn: {
        width: 32,
        height: 32,
        flex: '0 0 auto',
        borderRadius: 8,
        border: 'none',
        background: colors.accent,
        color: 'var(--dsw-alias-label-primary-foreground, #fff)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0
      },
      hintRow: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        fontSize: 11,
        opacity: .6,
        padding: '4px 4px 0'
      },
      bar: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        padding: '7px 16px 9px',
        borderTop: `1px solid ${colors.border}`,
        fontSize: 11,
        opacity: .62
      }
    };

    function modeText(mode) {
      if (mode === 'qq') return 'QQ 通道在线';
      if (mode === 'degraded') return '桥接在线 · 账号未确认';
      return '本地模式（不依赖 QQ）';
    }

    function Row(props) {
      return h('div', { style: styles.row },
        h('span', { style: styles.label }, props.label),
        h('span', { style: { ...styles.value, ...(props.mono ? styles.mono : {}) } }, props.children)
      );
    }

    /** Accepts ms or ISO; the workbench mixes both (window rows vs event logs). */
    function fmtTime(value) {
      const n = typeof value === 'number' ? value : Date.parse(String(value || ''));
      if (!Number.isFinite(n) || !n) return '—';
      const d = new Date(n);
      const pad = (x) => String(x).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    const INJECTED_PREFIXES = [
      'Current runtime context',
      '<system-reminder>',
      'Time sampled while preparing'
    ];

    // The session log also carries the host's context injections as "user"
    // messages. The host now marks ours with origin=panel; the id/prefix checks
    // are fallbacks for sessions mirrored before that field existed.
    function visibleMessage(message) {
      if (!message || message.role !== 'user') return true;
      if (message.origin === 'panel') return true;
      if (message.origin === 'host') return false;
      if (String(message.id || '').startsWith('dsmp-')) return true;
      const text = String(message.text || '');
      return !INJECTED_PREFIXES.some((prefix) => text.startsWith(prefix));
    }

    function bodyOf(message) {
      if (!message) return '';
      if (message.role === 'user' && typeof message.displayText === 'string') return message.displayText;
      return message.displayText || message.text || '';
    }

    /**
     * One picture in a bubble. Panel uploads are addressed by sha1 (served
     * straight from the media library); mirrored turns only carry a DSH
     * attachment ref, so the bytes are fetched and turned into a blob URL.
     */
    function MediaThumb(props) {
      const item = props.item || {};
      const [src, setSrc] = React.useState(item.url || (item.sha1 ? `/api/dsmp/media/file?sha1=${item.sha1}&kind=image` : ''));
      const [broken, setBroken] = React.useState(false);

      React.useEffect(() => {
        // Keep this effect keyed to the attachment only. Adding `src` here made
        // React run the cleanup as soon as setSrc fired, revoking the blob URL
        // that the <img> was about to use — the picture then showed as broken.
        if (item.sha1 || item.url || !item.attachmentId) return undefined;
        let alive = true;
        let objectUrl = '';
        (async () => {
          try {
            const res = await apiFetch('/api/dsmp/media/attachment', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ ref: item })
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            if (!alive) {
              URL.revokeObjectURL(url);
              return;
            }
            objectUrl = url;
            setSrc(url);
          } catch {
            if (alive) setBroken(true);
          }
        })();
        return () => {
          alive = false;
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
      }, [item.attachmentId]);

      const box = {
        width: props.size || 132,
        height: props.size || 132,
        borderRadius: 8,
        border: `1px solid ${colors.border}`,
        background: colors.soft,
        objectFit: 'cover',
        display: 'block'
      };
      if (broken) return h('div', { style: { ...box, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--dsmp-muted)' } }, '图片已失效');
      if (!src) return h('div', { style: { ...box, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--dsmp-muted)' } }, '加载中…');
      if (props.onOpen) {
        return h('button', {
          type: 'button',
          className: 'dsmp-thumb-btn',
          'aria-label': `查看图片 ${item.name || item.alt || ''}`.trim(),
          title: '点击放大查看',
          onClick: () => props.onOpen({ src, name: item.name || item.alt || '图片', alt: item.alt || '' })
        }, h('img', { src, alt: item.name || item.alt || '图片', loading: 'lazy', style: box, onError: () => setBroken(true) }));
      }
      return h('img', { src, alt: item.name || item.alt || '图片', loading: 'lazy', style: box, onError: () => setBroken(true) });
    }

    function ImageStrip(props) {
      const list = props.images || [];
      if (!list.length) return null;
      const openAt = (idx, resolved) => {
        if (!props.onLightbox) return;
        const items = list.map((it, i) => (i === idx
          ? resolved
          : {
              src: it.url || (it.sha1 ? `/api/dsmp/media/file?sha1=${it.sha1}&kind=image` : ''),
              name: it.name || it.alt || `图片 ${i + 1}`,
              alt: it.alt || ''
            })).filter((it) => it && it.src);
        const targetIdx = Math.max(0, items.findIndex((it) => it.src === resolved.src));
        props.onLightbox(items, targetIdx);
      };
      return h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: props.text ? 6 : 0 } },
        list.map((item, index) => h(MediaThumb, {
          key: item.sha1 || item.attachmentId || index,
          item,
          size: props.size || 132,
          onOpen: props.onLightbox ? (resolved) => openAt(index, resolved) : undefined
        })));
    }

    function isLongMessage(text) {
      const str = String(text || '');
      if (str.length > 720) return true;
      let lines = 1;
      for (let i = 0; i < str.length; i += 1) {
        if (str.charCodeAt(i) === 10) {
          lines += 1;
          if (lines > 12) return true;
        }
      }
      return false;
    }

    function CollapsibleMessageText({ text, className = '', style }) {
      const raw = String(text || '');
      const long = isLongMessage(raw);
      const [expanded, setExpanded] = React.useState(false);
      const looksCode = /^\s*[\[{]/.test(raw) || raw.includes('```');
      const copyText = () => {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(raw).then(() => toastBus.ok('已复制消息内容')).catch(() => toastBus.error('复制失败'));
        }
      };
      return h('div', { className: 'dsmp-msg-content' },
        h('div', {
          className: [
            'dsmp-msg-text',
            long && !expanded ? 'is-clamped' : '',
            looksCode ? 'is-code' : '',
            className
          ].filter(Boolean).join(' '),
          style
        }, raw),
        long ? h('div', { className: 'dsmp-msg-fold-bar' },
          h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => setExpanded((v) => !v) },
            expanded ? Icons.chevUp(16) : Icons.chevDown(16),
            expanded ? '收起' : `展开全文（${raw.length} 字）`),
          h(UI.Button, { size: 'sm', variant: 'ghost', onClick: copyText }, Icons.copy(16), '复制')
        ) : null
      );
    }

    /**
     * Voice strip (P1): QQ 收到的语音由 bridge 自动存进语音库，这里直接播；
     * 本地也能上传。点「发这条」按当前模式真实发送或只入队。
     */
    function VoiceCard(props) {
      const items = props.items || [];
      const sourceLabel = (item) => {
        if (item.source === 'qq') return 'QQ';
        if (item.source === 'qq-outbound') return 'QQ · 她说';
        if (item.source === 'panel-upload') return '本地上传';
        return item.source || '本地';
      };
      const isOut = (item) => item.direction === 'out';
      const outItems = items.filter(isOut);
      const inItems = items.filter((item) => !isOut(item));
      const textLabel = (item) => {
        if (item.text) return item.textSource === 'stt' ? `（识别）${item.text}` : item.text;
        return '（没有原文）';
      };
      const row = (item, keyPrefix) => h('div', { key: `${keyPrefix}-${item.sha1}`, style: { display: 'flex', flexDirection: 'column', gap: 3 } },
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
          h('audio', {
            controls: true,
            preload: 'none',
            src: `/api/dsmp/media/file?sha1=${item.sha1}&kind=voice`,
            style: { height: 30, maxWidth: 240 }
          }),
          h('span', { style: { fontSize: 11, opacity: .7 } },
            `${item.alt || item.name || item.sha1.slice(0, 8)} · ${sourceLabel(item)}`
            + ` · ${Math.max(1, Math.round((item.bytes || 0) / 1024))} KB`
            + (item.duration ? ` · ${item.duration}s` : '')
            + (item.at ? ` · ${String(item.at).slice(5, 16).replace('T', ' ')}` : '')),
          h('button', { style: styles.button, onClick: () => props.onQueue(item) }, '发这条')
        ),
        isOut(item)
          ? h('div', { style: { fontSize: 12, opacity: item.text ? .9 : .55, paddingLeft: 2 } }, textLabel(item))
          : null
      );
      const group = (title, list, prefix) => (list.length
        ? h('div', { style: { marginTop: 8 } },
            h('div', { style: { fontSize: 11, opacity: .6, marginBottom: 4 } }, `${title} · ${list.length}`),
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } }, list.slice(0, 4).map((item) => row(item, prefix))))
        : null);
      return h('div', { style: { ...styles.card, padding: '8px 10px' } },
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 12, opacity: .75 } }, '语音库（她发出去的会带原文；主人发来的只听）'),
          h('span', { style: styles.chip }, `${items.length} 条`),
          props.onRefresh ? h('button', { style: styles.button, onClick: () => props.onRefresh() }, '刷新') : null
        ),
        items.length
          ? h('div', null,
              group('她说过的', outItems, 'out'),
              group('主人发来的', inItems, 'in'))
          : h('div', { style: { marginTop: 6, fontSize: 12, opacity: .6 } }, '还没有语音文件：QQ 收到语音会自动出现在这里，也可以从下面「上传语音」放一条'),
        props.note ? h('div', { style: { marginTop: 6, fontSize: 11, opacity: .75 } }, props.note) : null
      );
    }

    function bubbleStyle(role) {
      return {
        alignSelf: role === 'user' ? 'flex-end' : 'flex-start',
        maxWidth: '78%',
        padding: '9px 12px',
        borderRadius: 12,
        background: role === 'user' ? colors.userBubble : colors.bubble,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        lineHeight: 1.55
      };
    }

    function ChatIcon(props) {
      const size = Number(props && props.size) || 15;
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true'
      }, props.children);
    }

    function ImageIcon() {
      return h(ChatIcon, null,
        h('rect', { x: 3, y: 4.5, width: 18, height: 15, rx: 3 }),
        h('circle', { cx: 8.5, cy: 10, r: 1.6 }),
        h('path', { d: 'M20.5 16l-5-5-4.2 4.2L9 13l-5.5 5.5' })
      );
    }

    function MicIcon() {
      return h(ChatIcon, null,
        h('rect', { x: 9, y: 3, width: 6, height: 10, rx: 3 }),
        h('path', { d: 'M5.5 11a6.5 6.5 0 0 0 13 0' }),
        h('path', { d: 'M12 17.5V21' })
      );
    }

    function SendIcon() {
      return h(ChatIcon, { size: 16 },
        h('path', { d: 'M12 19V5' }),
        h('path', { d: 'M5.5 11.5L12 5l6.5 6.5' })
      );
    }

    function PlusIcon() {
      return h(ChatIcon, { size: 14 },
        h('path', { d: 'M12 5v14' }),
        h('path', { d: 'M5 12h14' })
      );
    }

    function ChevronLeftIcon() {
      return h(ChatIcon, { size: 14 }, h('path', { d: 'M14.5 6.5L9 12l5.5 5.5' }));
    }

    function ChevronRightIcon() {
      return h(ChatIcon, { size: 14 }, h('path', { d: 'M9.5 6.5L15 12l-5.5 5.5' }));
    }

    function AssistantAvatar({ url }) {
      const [failed, setFailed] = React.useState('');
      return h('span', { style: { ...styles.avatar, overflow: 'hidden', flexShrink: 0 } },
        url && url !== failed
          ? h('img', { src: url, alt: '', onError: () => setFailed(url), style: { width: '100%', height: '100%', objectFit: 'cover' } })
          : h(DsmpIcon, { size: 14 }));
    }

    function AvatarPicker({ url, onChange }) {
      const [open, setOpen] = React.useState(false);
      const [preview, setPreview] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState('');
      const input = React.useRef(null);
      const selection = React.useRef(0);
      async function choose(file) {
        if (!file) return;
        const version = ++selection.current;
        setError('');
        setPreview(null);
        setBusy(true);
        let bitmap;
        try {
          if (file.size > 8 * 1024 * 1024 || !/\.(png|jpe?g|webp)$/i.test(file.name)) {
            throw new Error('请选择 8 MB 以内的 PNG、JPEG 或 WebP 图片');
          }
          bitmap = await createImageBitmap(file);
          if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 32_000_000) throw new Error('头像图片尺寸过大');
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 256;
          const size = Math.min(bitmap.width, bitmap.height);
          canvas.getContext('2d').drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, 256, 256);
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
          if (!blob) throw new Error('无法生成头像预览');
          if (version === selection.current) setPreview({ blob, url: canvas.toDataURL('image/png') });
        } catch (err) {
          if (version === selection.current) setError(String(err?.message || err));
        } finally {
          bitmap?.close();
          if (version === selection.current) setBusy(false);
        }
      }
      async function save(reset = false) {
        if (busy || (!reset && !preview)) return;
        setBusy(true);
        setError('');
        try {
          const res = await apiFetch('/api/dsmp/avatar', reset ? { method: 'DELETE' } : {
            method: 'POST', headers: { 'content-type': 'image/png' }, body: preview.blob
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
          onChange(data.avatarUrl);
          setPreview(null);
          setOpen(false);
        } catch (err) {
          setError(String(err?.message || err));
        } finally {
          setBusy(false);
        }
      }
      const close = () => { ++selection.current; setOpen(false); setPreview(null); setError(''); };
      return h('div', { style: { position: 'relative', display: 'flex' },
        onKeyDown: (e) => { if (e.key === 'Escape' && !busy) close(); } },
        h('button', { type: 'button', style: { ...styles.iconBtn, width: 'auto', height: 'auto', padding: 0 },
          title: '更换助手头像', 'aria-label': '更换助手头像', 'aria-expanded': open,
          onClick: () => { if (open && !busy) close(); else setOpen(true); } }, h(AssistantAvatar, { url })),
        open ? h('div', { style: { ...styles.card, position: 'absolute', top: 'calc(100% + 8px)', left: 0,
          zIndex: 5, minWidth: 244, background: colors.paper || 'var(--dsw-alias-bg-elevated, #1a1e25)', display: 'grid', gap: 9 } },
          h('strong', null, '助手头像'),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 9 } },
            h(AssistantAvatar, { url: preview?.url || url }),
            h('input', { ref: input, type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true,
              onChange: (e) => { choose(e.target.files?.[0]); e.target.value = ''; } }),
            h('button', { type: 'button', style: styles.button, disabled: busy, onClick: () => input.current?.click() }, '选择图片')),
          error ? h('div', { role: 'alert', style: styles.error }, error) : null,
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
            h('button', { type: 'button', style: styles.linkBtnOn, disabled: !preview || busy, onClick: () => save() }, '保存'),
            h('button', { type: 'button', style: styles.linkBtn, disabled: !url || busy, onClick: () => save(true) }, '恢复默认'),
            h('button', { type: 'button', style: styles.linkBtn, disabled: busy, onClick: close }, '取消'))) : null);
    }

    function ChatTab({ status, onRefresh, active = true, onOpenHistory, navRequest }) {
      const [sessions, setSessions] = React.useState([]);
      const [sessionId, setSessionId] = React.useState('');
      const [data, setData] = React.useState(null);
      const [draft, setDraft] = React.useState('');
      const [sending, setSending] = React.useState(false);
      const [error, setError] = React.useState(null);
      const [notice, setNotice] = React.useState('');
      const [memory, setMemory] = React.useState(null);
      const [inbox, setInbox] = React.useState([]);
      const [pending, setPending] = React.useState([]);
      const [uploading, setUploading] = React.useState(false);
      const [imageLimit, setImageLimit] = React.useState(4);
      const [avatarUrl, setAvatarUrl] = React.useState(status?.panel?.avatarUrl || '');
      const assistantRole = status?.panel?.role?.name || shell.role || '她';
      React.useEffect(() => setAvatarUrl(status?.panel?.avatarUrl || ''), [status?.panel?.avatarUrl, assistantRole]);
      const [voices, setVoices] = React.useState([]);
      const [voiceNote, setVoiceNote] = React.useState('');
      const [channelKey, setChannelKey] = React.useState('');
      const [sessionSearch, setSessionSearch] = React.useState('');
      const [pinnedIds, setPinnedIds] = React.useState(() => {
        const saved = storageGetJson(STORAGE_KEYS.chatPinned, []);
        return Array.isArray(saved) ? saved : [];
      });
      const [unreadMap, setUnreadMap] = React.useState({});
      const [failedMsgs, setFailedMsgs] = React.useState([]);
      const [showJumpBottom, setShowJumpBottom] = React.useState(false);
      const [newSinceId, setNewSinceId] = React.useState('');
      const [dragOver, setDragOver] = React.useState(false);
      const [lightbox, setLightbox] = React.useState({ images: [], index: 0 });
      const [mobileRailOpen, setMobileRailOpen] = React.useState(false);

      const draftsRef = React.useRef(storageGetJson(STORAGE_KEYS.chatDrafts, {}) || {});
      const lastSummaryRef = React.useRef({});
      const seenCountRef = React.useRef({});
      const textareaRef = React.useRef(null);
      const pollAbortRef = React.useRef(null);
      const lastSigRef = React.useRef('');
      const navNonceRef = React.useRef(0);

      React.useEffect(() => {
        let alive = true;
        (async () => {
          try {
            const res = await apiFetch('/api/dsmp/status', { cache: 'no-store' });
            const payload = await res.json();
            if (alive && payload && payload.ok) {
              setChannelKey(String(payload.channelKey || ''));
              setImageLimit(Number(payload.panel?.maxImagesPerMessage) || 4);
            }
          } catch { /* advisory */ }
        })();
        return () => { alive = false; };
      }, []);

      React.useEffect(() => {
        if (!navRequest || !navRequest.nonce || navRequest.nonce === navNonceRef.current) return;
        navNonceRef.current = navRequest.nonce;
        if (navRequest.sessionId) setSessionId(navRequest.sessionId);
      }, [navRequest]);

      const listRef = React.useRef(null);
      const atBottomRef = React.useRef(true);
      const sessionsRef = React.useRef([]);
      const cursorRef = React.useRef(0);
      const historyCursorRef = React.useRef('');
      const historyMoreRef = React.useRef(false);
      const loadingOlderRef = React.useRef(false);
      const [hasOlder, setHasOlder] = React.useState(false);
      const chatScope = React.useRef({ id: '' });
      if (chatScope.current.id !== sessionId) chatScope.current = { id: sessionId };
      const uploadJob = React.useRef(null);
      const fileRef = React.useRef(null);
      const voiceRef = React.useRef(null);

      // 自动增高 textarea（1–6 行）
      const resizeTextarea = React.useCallback(() => {
        const el = textareaRef.current;
        if (!el || typeof el.style === 'undefined') return;
        el.style.height = 'auto';
        const next = Math.min(152, Math.max(36, el.scrollHeight || 36));
        el.style.height = `${next}px`;
      }, []);
      React.useEffect(() => { resizeTextarea(); }, [draft, resizeTextarea]);

      const updateDraft = React.useCallback((nextText) => {
        setDraft(nextText);
        if (sessionId) {
          draftsRef.current[sessionId] = nextText;
          storageSetJson(STORAGE_KEYS.chatDrafts, draftsRef.current);
        }
      }, [sessionId]);

      const togglePin = React.useCallback((id, ev) => {
        if (ev) ev.stopPropagation();
        setPinnedIds((prev) => {
          const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
          storageSetJson(STORAGE_KEYS.chatPinned, next);
          return next;
        });
      }, []);

      const uploadFiles = async (fileList, { fromPaste = false } = {}) => {
        const scope = chatScope.current;
        if (!scope.id || sending || uploadJob.current === scope) return;
        const files = Array.from(fileList || []);
        if (!files.length) return;
        if (pending.length + files.length > imageLimit) {
          setError(`每条消息最多发送 ${imageLimit} 张图片`);
          return;
        }
        if (files.some((file) => !/^image\/(?:png|jpeg|gif|webp)$/i.test(file.type)
          && !(!file.type && /\.(?:png|jpe?g|gif|webp)$/i.test(file.name)))) {
          setError('请选择 PNG、JPEG、GIF 或 WebP 图片');
          return;
        }
        uploadJob.current = scope;
        setUploading(true);
        setError(null);
        let added = 0;
        for (const file of files) {
          if (chatScope.current !== scope) break;
          try {
            const res = await apiFetch(`/api/dsmp/media/upload?kind=image&name=${encodeURIComponent(file.name || 'panel-image')}`, {
              method: 'POST',
              headers: { 'content-type': file.type || 'application/octet-stream' },
              body: file
            });
            const payload = await res.json();
            if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
            if (chatScope.current === scope) {
              setPending((current) => [...current, { sha1: payload.sha1, name: file.name || payload.sha1, preview: payload.url }]);
              added += 1;
            }
          } catch (err) {
            if (chatScope.current === scope) setError(String(err?.message || err));
          }
        }
        if (added > 0 && fromPaste) toastBus.ok(`已粘贴 ${added} 张图片`);
        if (uploadJob.current === scope) uploadJob.current = null;
        if (chatScope.current === scope) setUploading(false);
      };

      const loadInbox = React.useCallback(async () => {
        const res = await apiFetch('/api/dsmp/inbox?limit=5', { cache: 'no-store' });
        const payload = await res.json();
        if (payload && payload.ok) setInbox(payload.messages || []);
      }, []);

      const loadVoices = React.useCallback(async () => {
        const res = await apiFetch('/api/dsmp/media/list?kind=voice&limit=8', { cache: 'no-store' });
        const payload = await res.json();
        if (payload && payload.ok) setVoices(payload.items || []);
      }, []);

      const uploadVoice = React.useCallback(async (file) => {
        if (!file) return;
        setError(null);
        try {
          const res = await apiFetch(`/api/dsmp/media/upload?kind=voice&name=${encodeURIComponent(file.name || 'panel-voice')}`, {
            method: 'POST',
            headers: { 'content-type': file.type || 'application/octet-stream' },
            body: file
          });
          const payload = await res.json();
          if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
          toastBus.ok('语音已上传到本地库');
          await loadVoices();
        } catch (err) {
          setError(String(err && err.message ? err.message : err));
        }
      }, [loadVoices]);

      const queueVoice = React.useCallback(async (item) => {
        setError(null);
        try {
          const res = await apiFetch('/api/dsmp/voice/send', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ key: channelKey, sha1: item.sha1, label: item.name || '面板语音' })
          });
          const payload = await res.json();
          if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
          const msg = payload.dryRun ? `已入队（测试期不发出）：${item.name || item.sha1.slice(0, 8)}` : `已发送：${item.name || item.sha1.slice(0, 8)}`;
          setVoiceNote(msg);
          toastBus.ok(msg);
        } catch (err) {
          setError(String(err && err.message ? err.message : err));
        }
      }, [channelKey]);

      async function simulateInbound() {
        setError(null);
        try {
          const res = await apiFetch('/api/dsmp/inbound', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ key: channelKey, messages: ['【测试】来自 QQ 的一句话'], origin: 'panel-sim' })
          });
          const payload = await res.json();
          if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
          toastBus.ok('已写入模拟入站消息');
          await loadInbox();
        } catch (err) {
          setError(String(err && err.message ? err.message : err));
        }
      }

      const loadSessions = React.useCallback(async () => {
        const res = await apiFetch('/api/dsmp/chat/sessions', { cache: 'no-store' });
        const payload = await res.json();
        if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
        const list = payload.sessions || [];
        try {
          const hres = await apiFetch('/api/dsmp/history/sessions?limit=60', { cache: 'no-store' });
          const hdata = await hres.json();
          const bound = (hdata && hdata.items || []).find((row) => row && row.bound);
          if (bound && bound.sessionId) {
            const existing = list.find((row) => row.id === bound.sessionId);
            if (existing) {
              existing.live = true;
              if (!existing.title) existing.title = `${shell.role || '助手'}（当前对话）`;
            } else {
              list.push({
                id: bound.sessionId,
                title: `${shell.role || '助手'}（当前对话）`,
                busy: false,
                attached: false,
                messages: 0,
                lastAt: bound.mtime || 0,
                live: true
              });
            }
            list.sort((a, b) => Number(b.live ? 1 : 0) - Number(a.live ? 1 : 0) || (b.lastAt || 0) - (a.lastAt || 0));
          }
        } catch { /* history index unavailable */ }
        // 标记非当前选中会话的新消息未读点
        setUnreadMap((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const item of list) {
            const prevCount = seenCountRef.current[item.id];
            if (prevCount != null && item.id !== chatScope.current.id && Number(item.messages || 0) > prevCount) {
              next[item.id] = true;
              changed = true;
            }
            if (prevCount == null || item.id === chatScope.current.id) {
              seenCountRef.current[item.id] = Number(item.messages || 0);
            }
          }
          return changed ? next : prev;
        });
        setSessions(list);
        sessionsRef.current = list;
        setSessionId((current) => current || (list.length ? list[0].id : ''));
        return list;
      }, []);

      const panelOutboxRef = React.useRef(new Map());
      const mergeOutbox = React.useCallback((messages) => {
        const base = Array.isArray(messages) ? messages : [];
        if (!panelOutboxRef.current.size) return base;
        const seen = new Set(base.map((message) => message && message.id));
        const extra = [];
        for (const [id, item] of panelOutboxRef.current) {
          if (seen.has(`outbox:${id}`)) continue;
          extra.push({
            id: `outbox:${id}`,
            role: 'assistant',
            text: item.text || '',
            at: new Date(Number(item.at) || Date.now()).toISOString(),
            images: item.kind === 'image' && item.url ? [{ url: item.url, name: '面板图片' }] : []
          });
        }
        if (!extra.length) return base;
        return [...base, ...extra].sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
      }, []);

      const loadPanelOutbox = React.useCallback(async () => {
        try {
          const res = await apiFetch('/api/dsmp/panel/outbox', { cache: 'no-store' });
          if (!res.ok) return;
          const payload = await res.json();
          const items = Array.isArray(payload.items) ? payload.items : [];
          if (!items.length) return;
          let added = false;
          for (const item of items) {
            if (item && item.id && !panelOutboxRef.current.has(String(item.id))) {
              panelOutboxRef.current.set(String(item.id), item);
              added = true;
            }
          }
          if (added) setData((prev) => (prev ? { ...prev, messages: mergeOutbox(prev.messages) } : prev));
        } catch { /* best-effort */ }
      }, [mergeOutbox]);

      const loadMessages = React.useCallback(async (id, { silent = false, older = false } = {}) => {
        const scope = chatScope.current;
        if (!id || scope.id !== id) return;
        if (pollAbortRef.current && silent) {
          try { pollAbortRef.current.abort(); } catch { /* ignore */ }
        }
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (silent) pollAbortRef.current = ctrl;
        const fetchOpts = ctrl ? { cache: 'no-store', signal: ctrl.signal } : { cache: 'no-store' };
        if (!silent) cursorRef.current = 0;
        const row = (sessionsRef.current || []).find((item) => item && item.id === id);
        if (row && row.live) {
          const params = new URLSearchParams({ scope: 'qq', limit: '120' });
          if (older && historyCursorRef.current) params.set('before', historyCursorRef.current);
          const res = await apiFetch(`/api/dsmp/history?${params.toString()}`, fetchOpts);
          const payload = await res.json();
          if (chatScope.current !== scope) return;
          if (res.ok && payload && payload.ok !== false) {
            const messages = (payload.items || []).map((item) => ({
              id: item.id,
              role: item.role === 'assistant' ? 'assistant' : 'user',
              text: item.displayText || '',
              at: item.at,
              images: item.images || []
            }));
            historyMoreRef.current = Boolean(payload.hasMore);
            setHasOlder(Boolean(payload.hasMore));
            if (messages.length && (older || !silent)) historyCursorRef.current = messages[0].id;
            if (messages.length) {
              const tail = messages[messages.length - 1];
              lastSummaryRef.current[id] = { text: String(tail.text || '').slice(0, 48), at: tail.at };
            }
            setData((prev) => {
              const base = prev && prev.messages ? prev.messages : [];
              const prevLastId = base.length ? base[base.length - 1].id : '';
              const map = new Map();
              for (const message of [...messages, ...base]) {
                if (message && message.id && !map.has(message.id)) map.set(message.id, message);
              }
              const merged = mergeOutbox([...map.values()].sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))));
              const sig = `live:${merged.length}:${merged.length ? merged[merged.length - 1].id : ''}:${payload.total || 0}`;
              if (silent && !older && sig === lastSigRef.current) return prev;
              if (silent && !older && !atBottomRef.current && prevLastId && merged.length > base.length) {
                setNewSinceId((cur) => cur || prevLastId);
              }
              lastSigRef.current = sig;
              return { ok: true, busy: false, live: true, total: payload.total, messages: merged };
            });
            return;
          }
        }
        const before = cursorRef.current || 0;
        const res = await apiFetch(`/api/dsmp/chat/messages?sessionId=${encodeURIComponent(id)}&after=${before}`, fetchOpts);
        const payload = await res.json();
        if (chatScope.current !== scope) return;
        if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
        const fresh = (payload && payload.messages) || [];
        cursorRef.current = payload.lastIdx || 0;
        if (!silent || before === 0 || payload.reset) {
          const all = mergeOutbox(payload.messages || []);
          const last = all[all.length - 1];
          if (last) lastSummaryRef.current[id] = { text: String(bodyOf(last) || '').slice(0, 48), at: last.at };
          lastSigRef.current = `chat:${all.length}:${last ? last.id : ''}:${Boolean(payload.busy)}`;
          setData({ ...payload, messages: all });
        } else {
          setData((prev) => {
            const base = (prev && prev.messages) || [];
            const prevLastId = base.length ? base[base.length - 1].id : '';
            const merged = new Map(base.map((item) => [item.seq == null ? item.id : `${item.role}:${item.seq}`, item]));
            for (const item of fresh) merged.set(item.seq == null ? item.id : `${item.role}:${item.seq}`, item);
            const list = mergeOutbox([...merged.values()].slice(-200));
            const last = list[list.length - 1];
            if (last) lastSummaryRef.current[id] = { text: String(bodyOf(last) || '').slice(0, 48), at: last.at };
            const sig = `chat:${list.length}:${last ? last.id : ''}:${Boolean(payload.busy)}`;
            if (sig === lastSigRef.current) return prev;
            if (!atBottomRef.current && prevLastId && list.length > base.length) {
              setNewSinceId((cur) => cur || prevLastId);
            }
            lastSigRef.current = sig;
            return { ...payload, messages: list };
          });
        }
      }, [mergeOutbox]);

      React.useEffect(() => {
        loadSessions().catch((err) => setError(String(err && err.message ? err.message : err)));
      }, [loadSessions]);

      React.useEffect(() => {
        loadInbox().catch(() => {});
        loadVoices().catch(() => {});
      }, [loadInbox, loadVoices]);

      // 切 tab / 隐藏页面时自动暂停 5s inbox 轮询
      useVisibilityPoll(() => {
        loadInbox().catch(() => {});
      }, 5000, active);

      React.useEffect(() => {
        if (pollAbortRef.current) {
          try { pollAbortRef.current.abort(); } catch { /* ignore */ }
          pollAbortRef.current = null;
        }
        lastSigRef.current = '';
        setData(null);
        setPending([]);
        setDraft(sessionId ? String(draftsRef.current[sessionId] || '') : '');
        setUploading(false);
        setNotice('');
        setMemory(null);
        setHasOlder(false);
        setShowJumpBottom(false);
        setNewSinceId('');
        setFailedMsgs([]);
        historyCursorRef.current = '';
        historyMoreRef.current = false;
        atBottomRef.current = true;
        if (!sessionId) return undefined;
        setUnreadMap((prev) => (prev[sessionId] ? { ...prev, [sessionId]: false } : prev));
        cursorRef.current = 0;
        loadMessages(sessionId).catch((err) => {
          if (err && err.name === 'AbortError') return;
          setError(String(err && err.message ? err.message : err));
        });
        loadPanelOutbox().catch(() => {});
        return undefined;
      }, [sessionId, loadMessages, loadPanelOutbox]);

      // 切 tab / 隐藏页面时自动暂停 2.5s 消息轮询，切回前台立即刷新一次
      useVisibilityPoll(() => {
        if (!sessionId) return;
        loadMessages(sessionId, { silent: true }).catch(() => {});
        loadPanelOutbox().catch(() => {});
      }, 2500, active && Boolean(sessionId));

      React.useEffect(() => {
        const el = listRef.current;
        if (el && atBottomRef.current) el.scrollTop = el.scrollHeight;
      });

      const scrollToBottom = React.useCallback(() => {
        const el = listRef.current;
        if (el) el.scrollTop = el.scrollHeight;
        atBottomRef.current = true;
        setShowJumpBottom(false);
        setNewSinceId('');
      }, []);

      async function createSession() {
        setError(null);
        try {
          const res = await apiFetch('/api/dsmp/chat/sessions', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ title: '面板自测' })
          });
          const payload = await res.json();
          if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
          await loadSessions();
          setSessionId(payload.sessionId);
          setMobileRailOpen(false);
          toastBus.ok('已新建会话');
          await loadMessages(payload.sessionId);
        } catch (err) {
          setError(String(err && err.message ? err.message : err));
        }
      }

      async function send(retryPayload = null) {
        const text = retryPayload ? retryPayload.text : draft.trim();
        const imageItems = retryPayload ? retryPayload.pending : pending;
        const images = (imageItems || []).map((item) => item.sha1);
        const scope = chatScope.current;
        if ((!text && !images.length) || sending || uploadJob.current === scope) return;
        if (!sessionId) {
          setError('还没有会话，先点「新建会话」。');
          return;
        }
        setSending(true);
        setError(null);
        atBottomRef.current = true;
        if (retryPayload) {
          setFailedMsgs((list) => list.filter((f) => f.id !== retryPayload.id));
        }
        try {
          const res = await apiFetch('/api/dsmp/chat/send', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId, text, images })
          });
          const payload = await res.json();
          if (!res.ok || !payload || payload.ok === false) throw new Error((payload && payload.error) || `HTTP ${res.status}`);
          if (chatScope.current !== scope) return;
          if (payload.memory) setMemory(payload.memory);
          setNotice(payload.via === 'local'
            ? (payload.notice || '面板直连 DSH · 同一会话，账本由 Lumielle 记录')
            : '');
          if (!retryPayload) {
            updateDraft('');
            setPending([]);
          }
          await loadMessages(sessionId);
          requestAnimationFrame(() => { if (textareaRef.current && textareaRef.current.focus) textareaRef.current.focus(); });
        } catch (err) {
          const msg = String(err?.message || err);
          if (chatScope.current === scope) {
            setError(msg);
            setFailedMsgs((list) => [...list, {
              id: `failed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              text,
              pending: imageItems || [],
              error: msg,
              at: new Date().toISOString()
            }]);
            if (!retryPayload) {
              updateDraft('');
              setPending([]);
            }
          }
        } finally {
          setSending(false);
        }
      }

      const messages = ((data && data.messages) || []).filter(visibleMessage);
      const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

      const [showVoices, setShowVoices] = React.useState(false);
      const [renaming, setRenaming] = React.useState(null);
      const [renameText, setRenameText] = React.useState('');
      const [collapsed, setCollapsed] = React.useState(() => {
        try { return localStorage.getItem('dsmp.rail.collapsed') === '1'; } catch { return false; }
      });
      const toggleRail = () => {
        setCollapsed((value) => {
          const next = !value;
          try { localStorage.setItem('dsmp.rail.collapsed', next ? '1' : '0'); } catch { /* ignore */ }
          return next;
        });
      };

      const filteredSessions = React.useMemo(() => {
        const q = sessionSearch.trim().toLowerCase();
        const pinSet = new Set(pinnedIds);
        return sessions
          .filter((item) => {
            if (!q) return true;
            return String(item.title || '').toLowerCase().includes(q) || String(item.id || '').toLowerCase().includes(q);
          })
          .slice()
          .sort((a, b) => {
            const liveDiff = Number(Boolean(b.live)) - Number(Boolean(a.live));
            if (liveDiff) return liveDiff;
            const pinDiff = Number(pinSet.has(b.id)) - Number(pinSet.has(a.id));
            if (pinDiff) return pinDiff;
            return (b.lastAt || 0) - (a.lastAt || 0);
          });
      }, [sessions, sessionSearch, pinnedIds]);

      const current = sessions.find((item) => item.id === sessionId) || null;
      const groups = [];
      for (const message of messages) {
        const day = dayOf(message.at);
        const last = groups[groups.length - 1];
        if (last && last.day === day) last.items.push(message);
        else groups.push({ day, items: [message] });
      }
      const currentTitle = current ? (current.title || '未命名会话') : '未命名会话';

      const saveRename = () => {
        const title = renameText.trim();
        if (!renaming || !title) return;
        apiFetch('/api/dsmp/chat/rename', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: renaming, title })
        })
          .then((res) => res.json())
          .then((payload) => {
            if (!payload || payload.ok === false) throw new Error((payload && payload.error) || '改名失败');
            setRenaming(null);
            setRenameText('');
            toastBus.ok('会话已重命名');
            loadSessions();
          })
          .catch((err) => setError(String(err && err.message ? err.message : err)));
      };

      const askRemoveSession = async (targetId) => {
        if (!targetId) return;
        const ok = await confirmBus.ask({
          title: '从面板移除会话？',
          message: `确定要移除会话「${currentTitle}」吗？`,
          impact: '仅停掉内存中的会话并从面板列表隐藏；DSH 会话日志原样保留在磁盘上，不会删除历史记录。',
          confirmLabel: '确认移除',
          danger: true
        });
        if (!ok) return;
        apiFetch('/api/dsmp/chat/delete', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: targetId })
        })
          .then((res) => res.json())
          .then((payload) => {
            if (!payload || payload.ok === false) throw new Error((payload && payload.error) || '删除失败');
            setSessionId('');
            toastBus.ok('会话已从面板移除');
            loadSessions();
          })
          .catch((err) => setError(String(err && err.message ? err.message : err)));
      };

      const memoryLine = memory && memory.skipped === 'live-forward'
        ? '面板直发 · 记忆由 bridge 注入'
        : (memory && memory.dataPresent
          ? '记忆已注入 · 事实 ' + memory.facts + ' 条 · 卡 ' + memory.cardChars + ' 字'
          : '本条消息未带事实卡');
      const liveItem = sessions.find((row) => row && row.id === sessionId);
      const isLive = Boolean(liveItem && liveItem.live);

      const renderSessionList = () => h('div', { className: 'dsmp-chat-rail-body' },
        h('div', { className: 'dsmp-chat-rail-search' },
          h(UI.Input, {
            value: sessionSearch,
            placeholder: '搜索会话…',
            'aria-label': '搜索会话',
            onChange: (e) => setSessionSearch(e.target.value),
            style: { width: '100%', padding: '5px 8px', fontSize: 12 }
          })
        ),
        h('div', { style: styles.railList },
          filteredSessions.length
            ? filteredSessions.map((item) => {
                const pinned = pinnedIds.includes(item.id);
                const summary = lastSummaryRef.current[item.id];
                const hasUnread = Boolean(unreadMap[item.id]) && item.id !== sessionId;
                return h('div', {
                  key: item.id,
                  className: ['dsmp-rail-row', item.id === sessionId ? 'is-active' : ''].filter(Boolean).join(' ')
                },
                  h('button', {
                    type: 'button',
                    className: 'dsmp-rail-select',
                    'aria-current': item.id === sessionId ? 'true' : undefined,
                    onClick: () => { setSessionId(item.id); setError(null); setMobileRailOpen(false); }
                  },
                    h('div', { className: 'dsmp-rail-top' },
                      h('span', { className: 'dsmp-rail-name' }, item.title || '未命名会话'),
                      item.live ? h(UI.Chip, { tone: 'accent' }, '当前 QQ') : null,
                      hasUnread ? h('span', { className: 'dsmp-unread-dot', 'aria-label': '有新消息' }) : null
                    ),
                    summary && summary.text
                      ? h('div', { className: 'dsmp-rail-summary' }, summary.text)
                      : null,
                    h('div', { className: 'dsmp-rail-meta' },
                      h('span', { className: 'dsmp-mono' }, item.id.slice(-8)),
                      item.busy ? h('span', { className: 'dsmp-chip dsmp-chip-warn' }, '回复中') : null,
                      h('span', { style: { marginLeft: 'auto' } }, fmtRelativeTime((summary && summary.at) || item.lastAt))
                    )
                  ),
                  !item.live ? h(UI.IconButton, {
                    label: pinned ? '取消置顶' : '置顶会话',
                    title: pinned ? '取消置顶' : '置顶会话',
                    active: pinned,
                    className: 'dsmp-rail-pin',
                    onClick: (ev) => togglePin(item.id, ev)
                  }, Icons.pin(16)) : null
                );
              })
            : h('div', { className: 'dsmp-mem-hint', style: { padding: '12px 8px' } }, sessionSearch ? '没有匹配的会话' : '还没有会话')
        )
      );

      const isConsecutive = (prev, cur) => {
        if (!prev || !cur || prev.role !== cur.role) return false;
        const t1 = Date.parse(prev.at || '');
        const t2 = Date.parse(cur.at || '');
        return Number.isFinite(t1) && Number.isFinite(t2) && Math.abs(t2 - t1) <= 300_000;
      };

      return h('div', { style: styles.body },
        h('div', { style: styles.shell, className: ['dsmp-chat-layout', mobileRailOpen ? 'is-mobile-rail-open' : ''].filter(Boolean).join(' ') },
          collapsed
            ? h('aside', { style: styles.railCollapsed, className: 'dsmp-chat-rail-collapsed', 'aria-label': '会话栏' },
                h(UI.IconButton, { label: '展开会话栏', onClick: toggleRail }, Icons.chevRight(16)),
                h(UI.IconButton, { label: '新建会话', onClick: createSession }, Icons.plus(16)),
                h('div', { className: 'dsmp-rail-icon-list' },
                  filteredSessions.slice(0, 10).map((item) => h('button', {
                    key: item.id,
                    type: 'button',
                    className: ['dsmp-rail-icon-item', item.id === sessionId ? 'is-active' : ''].filter(Boolean).join(' '),
                    title: `${item.title || '未命名会话'}${item.live ? '（当前 QQ）' : ''}`,
                    'aria-label': `切换到会话 ${item.title || item.id.slice(-8)}`,
                    onClick: () => { setSessionId(item.id); setError(null); }
                  }, String(item.title || '会').slice(0, 1)))
                )
              )
            : h('aside', { style: styles.rail, className: 'dsmp-chat-rail', 'aria-label': '会话列表' },
                h('div', { style: styles.railHead },
                  h('span', { style: styles.railTitle }, `会话 (${sessions.length})`),
                  h('span', { style: { flex: '1 1 auto' } }),
                  h(UI.IconButton, { label: '收起会话栏', onClick: toggleRail }, Icons.chevLeft(16)),
                  h(UI.IconButton, { label: '新建会话', onClick: createSession }, Icons.plus(16))
                ),
                renderSessionList()
              ),
          h('div', { style: styles.main, className: 'dsmp-chat-main' },
            h('div', { style: styles.chatHead },
              h(UI.IconButton, {
                label: '打开会话列表',
                className: 'dsmp-mobile-rail-btn',
                onClick: () => setMobileRailOpen((v) => !v)
              }, Icons.sidebar(16)),
              data && data.busy ? h('span', { style: styles.dotBusy, title: '回复中' }) : h('span', { style: styles.dot, title: '在线' }),
              renaming === sessionId
                ? h(UI.Input, {
                    value: renameText,
                    autoFocus: true,
                    placeholder: '新的会话名',
                    style: { flex: '1 1 200px', padding: '4px 8px' },
                    onChange: (event) => setRenameText(event.target.value),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') saveRename();
                      if (event.key === 'Escape') { setRenaming(null); setRenameText(''); }
                    }
                  })
                : h('span', { style: styles.chatTitle }, currentTitle),
              assistantRole === '助手' ? h(AvatarPicker, { url: avatarUrl, onChange: (url) => {
                setAvatarUrl(url);
                onRefresh?.();
              } }) : null,
              data && data.testMode ? h(UI.Chip, { tone: 'neutral' }, '测试会话') : null,
              isLive ? h(UI.Chip, { tone: 'accent' }, '当前 QQ') : null,
              sessionId ? h('span', { className: 'dsmp-mono', style: { color: 'var(--dsmp-dim)', fontSize: 11 } }, sessionId.slice(-8)) : null,
              renaming === sessionId
                ? h(UI.Button, { size: 'sm', variant: 'primary', onClick: saveRename }, '保存')
                : (sessionId && !isLive
                    ? h(UI.Button, {
                        size: 'sm',
                        variant: 'ghost',
                        title: '重命名会话',
                        onClick: () => { setRenaming(sessionId); setRenameText(currentTitle); }
                      }, '重命名')
                    : null),
              renaming === sessionId
                ? h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => { setRenaming(null); setRenameText(''); } }, '取消')
                : (sessionId && !isLive
                    ? h(UI.Button, {
                        size: 'sm',
                        variant: 'ghost',
                        title: '从面板移除（会话日志保留）',
                        onClick: () => askRemoveSession(sessionId)
                      }, '移除')
                    : null),
              h('span', { style: { flex: '1 1 auto' } }),
              data && data.busy ? h(UI.Chip, { tone: 'warn' }, `${shell.role || '她'}回复中…`) : null,
              onOpenHistory ? h(UI.Button, {
                size: 'sm',
                variant: 'secondary',
                onClick: onOpenHistory,
                title: '在右侧抽屉查看聊天历史'
              }, Icons.history(16), '聊天历史') : null
            ),
            h('div', { className: 'dsmp-thread-wrap' },
              h('div', {
                ref: listRef,
                onScroll: (event) => {
                  const el = event.target;
                  const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                  atBottomRef.current = dist < 40;
                  setShowJumpBottom(dist > 200);
                  if (dist < 40 && newSinceId) setNewSinceId('');
                  if (el.scrollTop < 60 && historyMoreRef.current && !loadingOlderRef.current && sessionId) {
                    loadingOlderRef.current = true;
                    loadMessages(sessionId, { older: true })
                      .catch(() => {})
                      .finally(() => { loadingOlderRef.current = false; });
                  }
                },
                style: styles.thread
              },
                h('div', { style: styles.threadInner },
                  hasOlder
                    ? h('div', { style: { textAlign: 'center', fontSize: 11, color: 'var(--dsmp-dim)', padding: '2px 0 8px' } }, '向上滚动加载更早的记录')
                    : null,
                  messages.length || failedMsgs.length
                    ? [
                        ...groups.map((group) => h('div', { key: group.day, style: { display: 'flex', flexDirection: 'column', gap: 8 } },
                          h('div', { className: 'dsmp-day-sticky' }, h('span', null, group.day)),
                          group.items.map((message, idx) => {
                            const prev = idx > 0 ? group.items[idx - 1] : null;
                            const grouped = isConsecutive(prev, message);
                            const showNewLine = Boolean(newSinceId && prev && prev.id === newSinceId);
                            const body = bodyOf(message);
                            const row = message.role === 'user'
                              ? h('div', { style: { ...styles.msgRowUser, marginTop: grouped ? 0 : 8 } },
                                  h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, maxWidth: '80%', minWidth: 0 } },
                                    h(ImageStrip, {
                                      images: message.images,
                                      text: Boolean(body),
                                      onLightbox: (images, index) => setLightbox({ images, index })
                                    }),
                                    body ? h('div', { style: styles.bubbleUser }, h(CollapsibleMessageText, { text: body })) : null,
                                    !grouped ? h('span', { className: 'dsmp-msg-time' }, clockOf(message.at)) : null
                                  )
                                )
                              : h('div', { style: { ...styles.msgRow, marginTop: grouped ? 0 : 8 } },
                                  grouped
                                    ? h('span', { style: { width: 26, flex: '0 0 26px' } })
                                    : h(AssistantAvatar, { url: assistantRole === '助手' ? avatarUrl : '' }),
                                  h('div', { style: styles.msgBody },
                                    !grouped ? h('div', { style: styles.who },
                                      h('span', null, shell.role || '她'),
                                      h('span', { className: 'dsmp-msg-time' }, clockOf(message.at))
                                    ) : null,
                                    h(ImageStrip, {
                                      images: message.images,
                                      text: Boolean(body),
                                      onLightbox: (images, index) => setLightbox({ images, index })
                                    }),
                                    body ? h(CollapsibleMessageText, { text: body, style: styles.text }) : null
                                  )
                                );
                            return h('div', { key: message.id },
                              showNewLine ? h('div', { className: 'dsmp-new-divider' }, h('span', null, '以下为新消息')) : null,
                              row
                            );
                          })
                        )),
                        ...failedMsgs.map((item) => h('div', { key: item.id, style: styles.msgRowUser },
                          h('div', { className: 'dsmp-failed-bubble' },
                            item.pending && item.pending.length
                              ? h('div', { className: 'dsmp-mem-hint' }, `含 ${item.pending.length} 张待发图片`)
                              : null,
                            item.text ? h('div', { style: { whiteSpace: 'pre-wrap', wordBreak: 'break-word' } }, item.text) : null,
                            h('div', { className: 'dsmp-failed-meta' },
                              h('span', null, `发送失败：${item.error}`),
                              h(UI.Button, { size: 'sm', variant: 'secondary', disabled: sending, onClick: () => send(item) }, '重试'),
                              h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => setFailedMsgs((l) => l.filter((x) => x.id !== item.id)) }, '删除')
                            )
                          )
                        ))
                      ]
                    : h(UI.EmptyState, {
                        title: sessionId ? '这个会话还没有消息' : '还没有打开的会话',
                        description: sessionId ? '可以在下方输入文字、粘贴或拖入图片开始对话。' : '新建一个测试会话，或选择左侧当前 QQ 会话。',
                        actionLabel: sessionId ? '' : '新建会话',
                        onAction: sessionId ? undefined : createSession
                      })
                )
              ),
              showJumpBottom ? h(UI.Button, {
                size: 'sm',
                variant: 'primary',
                className: 'dsmp-jump-bottom',
                onClick: scrollToBottom
              }, Icons.arrowDown(16), newSinceId ? '查看新消息' : '回到最新') : null
            ),
            error ? h('div', { style: { padding: '0 16px 6px' } },
              h(UI.Banner, { tone: 'danger', onDismiss: () => setError(null) }, error)
            ) : null,
            notice ? h('div', { style: { padding: '0 16px 6px', fontSize: 12, color: 'var(--dsmp-muted)' } }, notice) : null,
            h('div', {
              className: ['dsmp-composer-box', dragOver ? 'is-drag-over' : ''].filter(Boolean).join(' '),
              onDragOver: (event) => { event.preventDefault(); if (!dragOver) setDragOver(true); },
              onDragLeave: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragOver(false); },
              onDrop: (event) => { event.preventDefault(); setDragOver(false); uploadFiles(event.dataTransfer && event.dataTransfer.files); }
            },
              h('div', { style: styles.composerInner },
                dragOver ? h('div', { className: 'dsmp-drop-hint' }, '松开鼠标即可上传图片') : null,
                pending.length
                  ? h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', padding: '2px 2px 8px' } },
                      pending.map((item, index) => h('div', { key: item.sha1 + index, style: { position: 'relative' } },
                        h('img', {
                          src: item.preview,
                          alt: item.name,
                          style: { width: 56, height: 56, objectFit: 'cover', borderRadius: 8, border: '1px solid ' + colors.border }
                        }),
                        h('button', {
                          type: 'button',
                          style: { position: 'absolute', top: -6, right: -6, width: 20, height: 20, lineHeight: '16px', padding: 0, borderRadius: 999, border: '1px solid ' + colors.border, background: 'var(--dsmp-panel)', color: 'var(--dsmp-text)', cursor: 'pointer', fontSize: 12 },
                          title: '移除图片',
                          'aria-label': `移除图片 ${item.name || index + 1}`,
                          onClick: () => setPending((list) => list.filter((_, i) => i !== index))
                        }, '×')
                      )))
                  : null,
                h('div', { style: styles.composerRow },
                  h('input', {
                    ref: fileRef,
                    type: 'file',
                    accept: 'image/png,image/jpeg,image/webp,image/gif',
                    multiple: true,
                    style: { display: 'none' },
                    onChange: (event) => { uploadFiles(event.target.files); event.target.value = ''; }
                  }),
                  h(UI.IconButton, {
                    label: '添加图片（可粘贴或拖入）',
                    disabled: !sessionId || sending || uploading,
                    onClick: () => fileRef.current && fileRef.current.click()
                  }, h(ImageIcon)),
                  h('input', {
                    ref: voiceRef,
                    type: 'file',
                    accept: 'audio/*',
                    style: { display: 'none' },
                    onChange: (event) => { uploadVoice(event.target.files && event.target.files[0]); event.target.value = ''; }
                  }),
                  h(UI.IconButton, {
                    label: '上传语音到本地库',
                    onClick: () => voiceRef.current && voiceRef.current.click()
                  }, h(MicIcon)),
                  h('textarea', {
                    ref: textareaRef,
                    style: { ...styles.textarea, fontSize: 13 },
                    rows: 1,
                    value: draft,
                    placeholder: sessionId
                      ? (isLive ? `和${shell.role || '她'}说点什么…（面板直发，不发 QQ）` : `和${shell.role || '她'}说点什么…`)
                      : '先新建一个会话',
                    disabled: !sessionId || sending,
                    onChange: (event) => updateDraft(event.target.value),
                    onPaste: (event) => {
                      const files = event.clipboardData && event.clipboardData.files;
                      if (files && files.length) { event.preventDefault(); uploadFiles(files, { fromPaste: true }); }
                    },
                    onKeyDown: (event) => {
                      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) { event.preventDefault(); send(); }
                    }
                  }),
                  h(UI.IconButton, {
                    label: '发送消息',
                    variant: 'primary',
                    disabled: !sessionId || sending || uploading || (!draft.trim() && !pending.length),
                    onClick: () => send()
                  }, h(SendIcon))
                ),
                h('div', { style: styles.hintRow },
                  h('span', { role: 'status' }, uploading ? '正在上传图片…' : isLive ? '图片只发给助手，在面板中查看回复' : memoryLine + (lastAssistant && lastAssistant.model ? ' · ' + lastAssistant.model : '')),
                  h('span', null, 'Enter 发送 · Shift+Enter 换行')
                )
              )
            ),
            h('div', { style: styles.bar },
              h('span', null, 'QQ 通道'),
              h(UI.Chip, { tone: inbox.length ? 'accent' : 'neutral' }, inbox.length ? '入站 ' + inbox.length + ' 条' : '无入站'),
              h(UI.Button, { size: 'sm', variant: 'secondary', onClick: simulateInbound }, '模拟入站'),
              h('span', { style: { flex: '1 1 auto' } }),
              voiceNote ? h('span', null, voiceNote) : null,
              h(UI.Button, {
                size: 'sm',
                variant: showVoices ? 'primary' : 'secondary',
                onClick: () => setShowVoices((value) => !value)
              }, showVoices ? '收起语音库' : `语音库${voices.length ? ` (${voices.length})` : ''}`)
            ),
            showVoices
              ? h('div', { style: { padding: '0 16px 12px' } },
                  h(VoiceCard, { items: voices, onQueue: queueVoice, onRefresh: loadVoices, note: '' })
                )
              : null
          )
        ),
        h(UI.Lightbox, {
          images: lightbox.images,
          index: lightbox.index,
          onIndex: (index) => setLightbox((prev) => ({ ...prev, index })),
          onClose: () => setLightbox({ images: [], index: 0 })
        })
      );
    }

    function dayOf(at) {
      if (!at) return '未知日期';
      const d = new Date(at);
      if (Number.isNaN(d.getTime())) return '未知日期';
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    function clockOf(at) {
      if (!at) return '';
      const d = new Date(at);
      if (Number.isNaN(d.getTime())) return '';
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    const KIND_LABEL = { qq: 'QQ', panel: '面板', bot: '笔记' };

    function HistoryTab() {
      const [sessions, setSessions] = React.useState([]);
      const [sessionId, setSessionId] = React.useState('');
      const [items, setItems] = React.useState([]);
      const [total, setTotal] = React.useState(0);
      const [hasMore, setHasMore] = React.useState(false);
      const [query, setQuery] = React.useState('');
      const [applied, setApplied] = React.useState('');
      const [loading, setLoading] = React.useState(false);
      const [error, setError] = React.useState(null);
      const [meta, setMeta] = React.useState(null);
      const [lightbox, setLightbox] = React.useState({ images: [], index: 0 });
      const listRef = React.useRef(null);
      const prevHeightRef = React.useRef(0);
      const stickBottomRef = React.useRef(true);
      const loadSeqRef = React.useRef(0);

      const loadSessions = React.useCallback(() => {
        apiFetch('/api/dsmp/history/sessions?limit=60', { cache: 'no-store' })
          .then((res) => res.json())
          .then((data) => {
            if (!data || data.ok === false) throw new Error((data && data.error) || '读取会话列表失败');
            const list = data.items || [];
            setSessions(list);
            // 默认看「QQ 全部会话」：轮转把记录拆成多份后，单会话看起来会缺。
            const preferred = list.find((row) => row.bound) || list[0];
            setSessionId((current) => current || (preferred ? '__qq__' : ''));
          })
          .catch((err) => setError(String(err && err.message ? err.message : err)));
      }, []);

      const loadPage = React.useCallback((target, before, text) => {
        if (!target) return;
        const seq = ++loadSeqRef.current;
        setLoading(true);
        setError(null);
        const el = listRef.current;
        if (el) prevHeightRef.current = el.scrollHeight;
        if (!before) stickBottomRef.current = true;
        const merged = target === '__qq__';
        const params = merged
          ? new URLSearchParams({ scope: 'qq', limit: '40' })
          : new URLSearchParams({ sessionId: target, limit: '40' });
        if (before) params.set('before', before);
        if (text) params.set('q', text);
        apiFetch('/api/dsmp/history?' + params.toString(), { cache: 'no-store' })
          .then(async (res) => {
            const data = await res.json();
            // 快速切换会话/搜索词时，旧请求晚到不能覆盖新结果。
            if (seq !== loadSeqRef.current) return;
            if (!res.ok || !data || data.ok === false) throw new Error((data && data.error) || ('HTTP ' + res.status));
            if (data.staleBefore && before) {
              // 游标已不在当前会话里（轮转、过滤或日志被清理）：回到最新一页，
              // 不能把“空页 + hasMore=false”当成已经到最早一条。
              loadPage(target, '', text);
              return;
            }
            setTotal(data.total || 0);
            setHasMore(Boolean(data.hasMore));
            setMeta({ frames: data.frames, truncated: data.truncated, sessionId: data.sessionId, merged: data.merged, sessions: (data.sessions || []).length });
            setItems((current) => (before ? [...data.items, ...current] : data.items));
          })
          .catch((err) => {
            if (seq === loadSeqRef.current) setError(String(err && err.message ? err.message : err));
          })
          .finally(() => {
            if (seq === loadSeqRef.current) setLoading(false);
          });
      }, []);

      React.useEffect(() => { loadSessions(); }, [loadSessions]);
      React.useEffect(() => {
        if (!sessionId) return;
        setItems([]);
        setHasMore(false);
        loadPage(sessionId, '', applied);
      }, [sessionId, applied, loadPage]);

      const groups = React.useMemo(() => {
        const out = [];
        for (const item of items) {
          const day = dayOf(item.at);
          const last = out[out.length - 1];
          if (last && last.day === day) last.items.push(item);
          else out.push({ day, items: [item] });
        }
        return out;
      }, [items]);

      React.useEffect(() => {
        const el = listRef.current;
        if (!el) return;
        if (stickBottomRef.current) {
          el.scrollTop = el.scrollHeight;
          stickBottomRef.current = false;
          return;
        }
        const delta = el.scrollHeight - prevHeightRef.current;
        if (delta > 0) el.scrollTop += delta;
      }, [items]);

      return h('div', { style: styles.body },
        h('div', { style: styles.toolbar },
          h(UI.Select, {
            style: { flex: '1 1 200px' },
            'aria-label': '选择历史会话',
            value: sessionId,
            onChange: (event) => setSessionId(event.target.value)
          }, [
            h('option', { key: '__qq__', value: '__qq__' }, 'QQ 全部会话（合并）'),
            ...sessions.map((s) => h('option', { key: s.sessionId, value: s.sessionId },
              `${s.sessionId.slice(-8)} · ${(s.cwd || '').split(/[\\/]/).slice(-1)[0] || '未知目录'}${s.bound ? ' · 当前' : ''}${s.test ? ' · 测试' : ''}`))
          ]),
          h(UI.Input, {
            style: { flex: '1 1 160px' },
            placeholder: '全文搜索聊天记录…',
            'aria-label': '搜索聊天历史',
            value: query,
            onChange: (event) => setQuery(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter') setApplied(query.trim()); }
          }),
          h(UI.Button, { size: 'sm', variant: 'primary', onClick: () => setApplied(query.trim()) }, '搜索'),
          applied ? h(UI.Button, {
            size: 'sm',
            variant: 'ghost',
            onClick: () => { setQuery(''); setApplied(''); }
          }, '清除') : null
        ),
        h('div', { className: 'dsmp-mem-hint', style: { padding: '0 0 8px' } },
          meta
            ? (meta.merged
              ? `共 ${total} 条 · 合并 ${meta.sessions} 个会话${applied ? ` · 匹配「${applied}」` : ''}`
              : `共 ${total} 条 · ${meta.frames} 帧${meta.truncated ? ' · 末尾未写完' : ''}${applied ? ` · 匹配「${applied}」` : ''}`)
            : (sessions.length ? '读取中…' : '没有会话记录')
        ),
        error ? h(UI.Banner, { tone: 'danger', onRetry: () => loadPage(sessionId, '', applied), onDismiss: () => setError(null) }, error) : null,
        h('div', {
          ref: listRef,
          onScroll: (event) => {
            const el = event.target;
            if (el.scrollTop < 80 && hasMore && !loading) {
              loadPage(sessionId, items.length ? items[0].id : '', applied);
            }
          },
          style: styles.list
        },
          hasMore
            ? h('div', { style: { display: 'flex', justifyContent: 'center', padding: '6px 0 10px', fontSize: 11, color: 'var(--dsmp-dim)' } },
                loading ? '正在加载更早的消息…' : '向上滚动加载更早的消息')
            : (items.length ? h('div', { style: { padding: '4px 0 10px', fontSize: 11, color: 'var(--dsmp-dim)', textAlign: 'center' } }, '已经到最早一条') : null),
          loading && !items.length ? h(UI.Skeleton, { rows: 5, height: 18 }) : null,
          groups.map((group) => h('div', { key: group.day },
            h('div', { className: 'dsmp-day-sticky' }, h('span', null, group.day)),
            group.items.map((item) => h('div', {
              key: item.id,
              style: {
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
                margin: '8px 0',
                justifyContent: item.role === 'user' ? 'flex-end' : 'flex-start'
              }
            },
              h('div', { style: { ...styles.metaColumn, textAlign: item.role === 'user' ? 'right' : 'left' } },
                h('div', null, clockOf(item.at))
              ),
              h('div', {
                style: {
                  ...bubbleStyle(item.role),
                  maxWidth: '78%'
                }
              },
                item.displayText ? h(CollapsibleMessageText, { text: item.displayText }) : null,
                item.images && item.images.length
                  ? h(ImageStrip, {
                      images: item.images,
                      text: item.displayText,
                      onLightbox: (images, index) => setLightbox({ images, index })
                    })
                  : null
              )
            ))
          )),
          !items.length && !loading ? h(UI.EmptyState, {
            title: sessions.length ? '没有匹配的消息' : '还没有会话记录',
            description: applied ? '可以清空关键词或切换其他会话查看。' : '在聊天页发送消息后，记录会自动出现在这里。',
            actionLabel: applied ? '清除搜索' : '',
            onAction: applied ? () => { setQuery(''); setApplied(''); } : undefined
          }) : null
        ),
        h(UI.Lightbox, {
          images: lightbox.images,
          index: lightbox.index,
          onIndex: (index) => setLightbox((prev) => ({ ...prev, index })),
          onClose: () => setLightbox({ images: [], index: 0 })
        })
      );
    }

    const MEMORY_VIEWS = [
      ['graph', '记忆星图'],
      ['facts', '长期事实'],
      ['card', '事实卡'],
      ['review', '日终复习'],
      ['claims', '待确认'],
      ['disputes', '待裁决'],
      ['topics', '主题簇'],
      ['episodes', '情境索引'],
      ['media', '媒体墙'],
      ['overview', '运行概览'],
      ['context', '上下文与轮转'],
      ['sessions', '记忆会话策略'],
      ['usage', '模型消费账单'],
      ['activation', '激活开关'],
      ['folds', '折叠记录'],
      ['config', '生效配置'],
      ['recall', '检索调试'],
      ['export', '记忆导出'],
      ['window', '原始窗口回放'],
      ['monthly', '月摘要']
    ];

    // 2.3.7 左侧分组导航：星图（默认落地）+ 记忆库 + 运行 + 高级（默认折叠）
    const MEMORY_GROUPS = [
      ['星图', ['graph']],
      ['记忆库', ['facts', 'card', 'review', 'claims', 'disputes', 'topics', 'episodes', 'media']],
      ['运行', ['overview', 'context', 'sessions', 'usage', 'activation', 'folds']],
      ['高级', ['config', 'recall', 'export', 'window', 'monthly']]
    ];
    const SCORING_PRESETS = {
      保守: { baseDefault: 35, baseFact: 65, mentionBonus: 20, cap: 100, halfLifeLong: 45, halfLifeGeneral: 5, halfLifeTemp: 2.5,
        sameDayDecay: 0.6, alpha: 1, sMaxDays: 540, promoteHits: 2, promoteScore: 50, demoteFloor: 45, tempTtlDays: 10, negativePenalty: 0.2, suspectAt: 3 },
      均衡: { baseDefault: 30, baseFact: 60, mentionBonus: 25, cap: 100, halfLifeLong: 30, halfLifeGeneral: 3, halfLifeTemp: 1.5,
        sameDayDecay: 0.5, alpha: 0.9, sMaxDays: 365, promoteHits: 3, promoteScore: 55, demoteFloor: 40, tempTtlDays: 7, negativePenalty: 0.3, suspectAt: 2 },
      激进: { baseDefault: 25, baseFact: 55, mentionBonus: 30, cap: 100, halfLifeLong: 20, halfLifeGeneral: 2, halfLifeTemp: 1,
        sameDayDecay: 0.4, alpha: 0.8, sMaxDays: 240, promoteHits: 4, promoteScore: 60, demoteFloor: 35, tempTtlDays: 5, negativePenalty: 0.4, suspectAt: 2 }
    };

    const WB_STYLE_ID = 'dsmp-workbench-style';

    // 记忆页签容器：同样只把颜色变量映射到 DSH 主题令牌，深浅色由系统主题
    // 自动切换（不再自己维护两套硬编码色板）。
    const WB_CSS = `
.dsmp-wb {
  --wb-bg: var(--dsw-alias-bg-base, #0e1014);
  --wb-panel: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-layer-1, #151920));
  --wb-panel2: var(--dsw-alias-bg-layer-2, #1a1f28);
  --wb-line: var(--dsw-alias-border-l1, #242b36);
  --wb-line-strong: var(--dsw-alias-border-l2, #2f3846);
  --wb-text: var(--dsw-alias-label-primary, #e7eaf0);
  --wb-muted: var(--dsw-alias-label-secondary, #a3adbe);
  --wb-dim: var(--dsw-alias-label-tertiary, #8892a4);
  --wb-accent: var(--dsw-alias-brand-primary, #4cc2a6);
  --wb-accent-soft: var(--dsw-alias-interactive-bg-hover-accent, rgba(76,194,166,.14));
  --wb-on-accent: var(--dsw-alias-label-primary-foreground, #0e1014);
  --wb-warn: var(--dsw-alias-state-warn-primary, #e3b341);
  --wb-bad: var(--dsw-alias-state-error-primary, #e06c75);
  --wb-ok: var(--dsw-alias-state-success-primary, #4cc38a);
  --wb-hover: var(--dsw-alias-interactive-bg-hover, #1f2531);
  --wb-soft: var(--dsw-alias-fill-muted, rgba(76,194,166,.03));
  --wb-shadow: var(--dsw-elevation-prominent, 0 1px 0 rgba(0,0,0,.25));
  font-family: -apple-system, "Segoe UI", "Microsoft YaHei", system-ui, sans-serif;
}
.dsmp-wb ::-webkit-scrollbar { width: 10px; height: 10px; }
.dsmp-wb ::-webkit-scrollbar-thumb { background: var(--wb-line-strong); border-radius: 8px; border: 2px solid transparent; background-clip: content-box; }
.dsmp-wb ::-webkit-scrollbar-track { background: transparent; }
.dsmp-wb button:hover { background: var(--wb-hover); }
.dsmp-wb table { font-variant-numeric: tabular-nums; }
.dsmp-wb .wb-mono { font-family: ui-monospace, SFMono-Regular, "Cascadia Mono", Consolas, monospace; }
`;

    function useWorkbenchStyle() {
      React.useEffect(() => {
        if (document.getElementById(WB_STYLE_ID)) return;
        const tag = document.createElement('style');
        tag.id = WB_STYLE_ID;
        tag.textContent = WB_CSS;
        document.head.appendChild(tag);
      }, []);
    }

    // ---- 2.3.7 Phase 4 星图：空间哈希加速 3D 力导向 + 多维筛选/搜索/Inspector ----
    const STAR_PAL = {
      hard: '#7fe3c3', long: '#7fb4ff', general: '#e2c886', temp: '#9aa2ad',
      person: '#ffa06a', topic: '#a7c0d4', date: '#c9a7ff'
    };
    const STAR_TIER_COLORS = { hard: '#0f7a63', long: '#2f6f9f', general: '#8a6d2f', temp: '#8a8f98' };
    const STAR_TIER_LABELS = { hard: '硬事实', long: '长期', general: '一般', temp: '临时' };
    const STAR_TYPE_LABELS = { fact: '事实', person: '人物', topic: '主题', date: '截止日' };

    function starBuildAdjacency(links) {
      const adj = new Map();
      for (const link of links || []) {
        const aId = link && link.a && typeof link.a === 'object' ? link.a.id : link && link.a;
        const bId = link && link.b && typeof link.b === 'object' ? link.b.id : link && link.b;
        if (!aId || !bId) continue;
        if (!adj.has(aId)) adj.set(aId, new Set());
        if (!adj.has(bId)) adj.set(bId, new Set());
        adj.get(aId).add(bId);
        adj.get(bId).add(aId);
      }
      return adj;
    }

    function starNeighbors(adj, id) {
      const out = new Set();
      if (!id) return out;
      out.add(id);
      const set = adj && adj.get(id);
      if (set) {
        for (const n of set) out.add(n);
      }
      return out;
    }

    function starBuildSpatialGrid(nodes, cellSize = 72) {
      const inv = 1 / Math.max(8, cellSize);
      const cells = new Map();
      for (const node of nodes || []) {
        const cx = Math.floor((node.x || 0) * inv);
        const cy = Math.floor((node.y || 0) * inv);
        const cz = Math.floor((node.z || 0) * inv);
        const key = `${cx},${cy},${cz}`;
        let bucket = cells.get(key);
        if (!bucket) {
          bucket = { cx, cy, cz, nodes: [], sx: 0, sy: 0, sz: 0, count: 0 };
          cells.set(key, bucket);
        }
        bucket.nodes.push(node);
        bucket.sx += node.x || 0;
        bucket.sy += node.y || 0;
        bucket.sz += node.z || 0;
        bucket.count += 1;
      }
      for (const bucket of cells.values()) {
        bucket.mx = bucket.sx / bucket.count;
        bucket.my = bucket.sy / bucket.count;
        bucket.mz = bucket.sz / bucket.count;
      }
      return { cellSize, cells };
    }

    function starSeed(nodes, links = []) {
      const n = nodes.length || 1;
      // 按人物/主题分簇角度引导，让同主题与同人物事实初始即自然聚拢
      const anchors = nodes.filter((node) => node.type === 'person' || node.type === 'topic');
      const anchorPos = new Map();
      const aCount = anchors.length || 1;
      anchors.forEach((node, idx) => {
        const phi = Math.acos(1 - (2 * (idx + 0.5)) / aCount);
        const theta = Math.PI * (1 + Math.sqrt(5)) * (idx + 1);
        const r = node.type === 'person' ? 92 : 138;
        const pos = {
          x: r * Math.sin(phi) * Math.cos(theta),
          y: r * Math.cos(phi) * 0.78,
          z: r * Math.sin(phi) * Math.sin(theta)
        };
        anchorPos.set(node.id, pos);
      });
      const factAnchor = new Map();
      for (const link of links || []) {
        const aId = link.a && typeof link.a === 'object' ? link.a.id : link.a;
        const bId = link.b && typeof link.b === 'object' ? link.b.id : link.b;
        if (anchorPos.has(aId) && !factAnchor.has(bId)) factAnchor.set(bId, anchorPos.get(aId));
        else if (anchorPos.has(bId) && !factAnchor.has(aId)) factAnchor.set(aId, anchorPos.get(bId));
      }
      let seed = 20261206;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      nodes.forEach((node, i) => {
        if (anchorPos.has(node.id)) {
          const p = anchorPos.get(node.id);
          node.x = p.x; node.y = p.y; node.z = p.z;
        } else if (factAnchor.has(node.id)) {
          const p = factAnchor.get(node.id);
          node.x = p.x + (rnd() - 0.5) * 64;
          node.y = p.y + (rnd() - 0.5) * 56;
          node.z = p.z + (rnd() - 0.5) * 64;
        } else {
          const k = i + 1;
          const r = 115 + 36 * Math.cbrt(k);
          const phi = Math.acos(1 - (2 * k) / (n + 1));
          const theta = Math.PI * (1 + Math.sqrt(5)) * k;
          node.x = r * Math.sin(phi) * Math.cos(theta);
          node.y = r * Math.cos(phi) * 0.82;
          node.z = r * Math.sin(phi) * Math.sin(theta);
        }
        node.vx = node.vy = node.vz = 0;
      });
    }

    function starStepFast(nodes, links, maxR) {
      const L = 128;
      const K = 5200;
      const G = 0.0012;
      const cellSize = Math.max(30, Math.min(54, maxR / 4.2));
      const grid = starBuildSpatialGrid(nodes, cellSize);
      const buckets = Array.from(grid.cells.values());
      for (let bi = 0; bi < buckets.length; bi += 1) {
        const b1 = buckets[bi];
        b1.fx = 0; b1.fy = 0; b1.fz = 0;
      }
      // 1) 同桶精确两两斥力 + 跨桶质心聚合斥力（O(N + B²)，600 节点稳在 100ms 内）
      for (let bi = 0; bi < buckets.length; bi += 1) {
        const b1 = buckets[bi];
        const list1 = b1.nodes;
        for (let i = 0; i < list1.length; i += 1) {
          const a = list1[i];
          for (let j = i + 1; j < list1.length; j += 1) {
            const b = list1[j];
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let dz = a.z - b.z;
            let d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < 1) {
              dx = ((i % 3) - 1) * 1.1 || 0.7;
              dy = ((j % 3) - 1) * 1.1 || -0.7;
              dz = (((i + j) % 3) - 1) * 1.1 || 0.5;
              d2 = dx * dx + dy * dy + dz * dz;
            }
            const d = Math.sqrt(d2);
            const f = (K / Math.max(L, d2)) * G;
            const fx = (dx / d) * f;
            const fy = (dy / d) * f;
            const fz = (dz / d) * f;
            a.vx += fx; a.vy += fy; a.vz += fz;
            b.vx -= fx; b.vy -= fy; b.vz -= fz;
          }
        }
        for (let bj = bi + 1; bj < buckets.length; bj += 1) {
          const b2 = buckets[bj];
          const dx = b1.mx - b2.mx;
          const dy = b1.my - b2.my;
          const dz = b1.mz - b2.mz;
          const d2 = dx * dx + dy * dy + dz * dz || 1;
          const d = Math.sqrt(d2);
          const baseF = (K / Math.max(L, d2)) * G;
          const nx = dx / d;
          const ny = dy / d;
          const nz = dz / d;
          const f1 = baseF * b2.count;
          const f2 = baseF * b1.count;
          b1.fx += nx * f1; b1.fy += ny * f1; b1.fz += nz * f1;
          b2.fx -= nx * f2; b2.fy -= ny * f2; b2.fz -= nz * f2;
        }
      }
      for (let bi = 0; bi < buckets.length; bi += 1) {
        const b1 = buckets[bi];
        const list1 = b1.nodes;
        const { fx, fy, fz } = b1;
        for (let i = 0; i < list1.length; i += 1) {
          list1[i].vx += fx;
          list1[i].vy += fy;
          list1[i].vz += fz;
        }
      }
      // 2) 弹簧连线（主题/人物聚类稍强，截止日外壳稍弱）
      for (const link of links) {
        const a = link.a;
        const b = link.b;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const f = link.kind === 'topic' ? 0.018 : link.kind === 'about' ? 0.015 : 0.008;
        a.vx += dx * f; a.vy += dy * f; a.vz += dz * f;
        b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
      }
      // 3) 速度阻尼、边界约束与日期外壳钉定
      for (const node of nodes) {
        node.vx *= 0.86; node.vy *= 0.86; node.vz *= 0.86;
        const v = Math.hypot(node.vx, node.vy, node.vz);
        if (v > 14) {
          const s = 14 / v;
          node.vx *= s; node.vy *= s; node.vz *= s;
        }
        node.x += node.vx; node.y += node.vy; node.z += node.vz;
        const r = Math.hypot(node.x, node.y, node.z);
        const limit = node.type === 'date' ? maxR * 0.98 : maxR;
        if (r > limit) {
          const s = limit / r;
          node.x *= s; node.y *= s; node.z *= s;
        }
        if (node.type === 'date') {
          const rxy = Math.hypot(node.x, node.y);
          if (rxy > 1e-3) {
            node.x = (node.x / rxy) * maxR * 0.88;
            node.y = (node.y / rxy) * maxR * 0.88;
          } else {
            node.x = maxR * 0.88;
            node.y = 0;
          }
          node.z = Math.max(-maxR * 0.18, Math.min(maxR * 0.18, node.z * 0.16));
        }
      }
    }

    function starCreateSim(data) {
      const nodes = (data.nodes || []).map((node) => ({ ...node }));
      const ids = new Map(nodes.map((node) => [node.id, node]));
      const links = (data.links || [])
        .map((link) => ({ ...link, a: ids.get(link.a), b: ids.get(link.b) }))
        .filter((link) => link.a && link.b);
      starSeed(nodes, links);
      const adj = starBuildAdjacency(links);
      const totalSteps = nodes.length > 350 ? 120 : 160;
      const sig = `${nodes.length}:${links.length}:${nodes[0] ? nodes[0].id : ''}:${nodes[nodes.length - 1] ? nodes[nodes.length - 1].id : ''}`;
      return { nodes, links, ids, adj, maxR: 190, step: 0, totalSteps, signature: sig };
    }

    function starAdvanceSim(sim, steps = 20) {
      const end = Math.min(sim.totalSteps, sim.step + steps);
      for (let i = sim.step; i < end; i += 1) {
        starStepFast(sim.nodes, sim.links, sim.maxR);
        if (i === 40 || i === sim.totalSteps - 1) {
          sim.maxR = Math.max(160, sim.nodes.reduce((sum, node) => Math.max(sum, Math.hypot(node.x, node.y, node.z)), 120));
        }
      }
      sim.step = end;
      return sim.step >= sim.totalSteps;
    }

    function buildStarSim(data) {
      const sim = starCreateSim(data);
      starAdvanceSim(sim, sim.totalSteps);
      return sim;
    }

    // 组合筛选纯函数（绝不触发重新布局，仅计算可见集合）
    function starFilterNodes(nodes, links, filters = {}, now = Date.now()) {
      const list = Array.isArray(nodes) ? nodes : [];
      const linkList = Array.isArray(links) ? links : [];
      const tier = filters.tier || 'all';
      const types = new Set(Array.isArray(filters.types) && filters.types.length ? filters.types : ['fact', 'person', 'topic', 'date']);
      const about = filters.about || 'all';
      const status = filters.status || 'all';
      const days = Number(filters.days) || 0;
      const hiddenClusters = new Set(filters.hiddenClusters || []);

      const adj = starBuildAdjacency(linkList);
      const hiddenIds = new Set();
      for (const cid of hiddenClusters) {
        hiddenIds.add(cid);
        const neigh = adj.get(cid);
        if (neigh) {
          for (const nid of neigh) hiddenIds.add(nid);
        }
      }
      const aboutSet = about !== 'all' ? starNeighbors(adj, about) : null;
      const cutoff = days > 0 ? now - days * 86_400_000 : 0;

      const factKeep = new Set();
      for (const node of list) {
        if (!node || hiddenIds.has(node.id)) continue;
        if (node.type !== 'fact') continue;
        if (!types.has('fact')) continue;
        if (tier !== 'all' && node.tier !== tier) continue;
        if (aboutSet && !aboutSet.has(node.id)) continue;
        const isTask = /待办|计划|截止|提醒|要做/.test(`${node.value || ''}${node.label || ''}`);
        if (status === 'active' && (node.invalid || node.expired)) continue;
        if (status === 'invalid' && !node.invalid) continue;
        if (status === 'expired' && !node.expired) continue;
        if (status === 'task' && !isTask) continue;
        if (cutoff > 0) {
          const ts = Number(node.lastMentionAt || node.updatedAt || Date.parse(String(node.at || '')) || 0);
          if (ts > 0 && ts < cutoff) continue;
        }
        factKeep.add(node.id);
      }

      const factFiltered = tier !== 'all' || about !== 'all' || status !== 'all' || days > 0;
      const visibleIds = new Set(factKeep);
      for (const node of list) {
        if (!node || hiddenIds.has(node.id) || node.type === 'fact') continue;
        if (!types.has(node.type)) continue;
        if (!factFiltered) {
          visibleIds.add(node.id);
        } else {
          // 保留与可见事实相邻的人物/主题/截止日节点
          const neigh = adj.get(node.id);
          if (neigh) {
            for (const nid of neigh) {
              if (factKeep.has(nid)) { visibleIds.add(node.id); break; }
            }
          }
        }
      }

      let visibleLinkCount = 0;
      for (const link of linkList) {
        const aId = link.a && typeof link.a === 'object' ? link.a.id : link.a;
        const bId = link.b && typeof link.b === 'object' ? link.b.id : link.b;
        if (visibleIds.has(aId) && visibleIds.has(bId)) visibleLinkCount += 1;
      }
      return { visibleIds, matchFactCount: factKeep.size, visibleLinkCount };
    }

    function starSearchNodes(nodes, query) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return [];
      const matches = [];
      for (const node of nodes || []) {
        if (!node) continue;
        const label = String(node.label || '').toLowerCase();
        const val = String(node.value || '').toLowerCase();
        const extra = `${node.tier || ''} ${node.type || ''} ${node.id || ''}`.toLowerCase();
        if (!label.includes(q) && !val.includes(q) && !extra.includes(q)) continue;
        let rank = Number(node.score) || 0;
        if (label === q || val === q) rank += 300;
        else if (label.startsWith(q) || val.startsWith(q)) rank += 150;
        else if (label.includes(q) || val.includes(q)) rank += 80;
        if (node.type === 'person' || node.type === 'topic') rank += 40;
        matches.push({ node, rank });
      }
      matches.sort((a, b) => b.rank - a.rank);
      return matches.map((m) => m.node);
    }

    const STAR_STARS = (() => {
      const out = [];
      let seed = 20261111;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      for (let i = 0; i < 900; i += 1) {
        out.push({ x: rnd(), y: rnd(), r: 0.25 + rnd() * 1.0, a: 0.08 + rnd() * 0.45 });
      }
      return out;
    })();

    function StarMap(props) {
      const data = props.data || {};
      const onPick = props.onPick;
      const onOpenFacts = props.onOpenFacts;
      const savedPrefs = React.useMemo(() => storageGetJson(STORAGE_KEYS.starPrefs, {}) || {}, []);
      const reducedMotion = prefersReducedMotion();

      const wrapRef = React.useRef(null);
      const canvasRef = React.useRef(null);
      const simRef = React.useRef(null);
      const viewRef = React.useRef({
        yaw: 0.25, pitch: -0.18, zoom: 1,
        targetYaw: null, targetPitch: null, targetZoom: null,
        auto: reducedMotion ? false : (savedPrefs.auto !== false),
        idleAt: 0, hover: null, hoverX: 0, hoverY: 0,
        drag: false, moved: 0, lastX: 0, lastY: 0, shiftY: 0
      });

      const [maxed, setMaxed] = React.useState(false);
      const [auto, setAuto] = React.useState(() => (reducedMotion ? false : savedPrefs.auto !== false));
      const [showLegend, setShowLegend] = React.useState(() => savedPrefs.legend !== false);
      const [showList, setShowList] = React.useState(false);
      const [search, setSearch] = React.useState('');
      const [matchIdx, setMatchIdx] = React.useState(0);
      const [tierFilter, setTierFilter] = React.useState(savedPrefs.tier || 'all');
      const [statusFilter, setStatusFilter] = React.useState(savedPrefs.status || 'all');
      const [aboutFilter, setAboutFilter] = React.useState(savedPrefs.about || 'all');
      const [daysFilter, setDaysFilter] = React.useState(Number(savedPrefs.days) || 0);
      const [typesFilter, setTypesFilter] = React.useState(() => (
        Array.isArray(savedPrefs.types) && savedPrefs.types.length ? savedPrefs.types : ['fact', 'person', 'topic', 'date']
      ));
      const [hiddenClusters, setHiddenClusters] = React.useState([]);
      const [selectedId, setSelectedId] = React.useState('');
      const [hoverTip, setHoverTip] = React.useState(null);
      const [layoutPct, setLayoutPct] = React.useState(100);
      const [simVersion, setSimVersion] = React.useState(0);

      // 记住筛选与自转偏好
      React.useEffect(() => {
        storageSetJson(STORAGE_KEYS.starPrefs, {
          auto, legend: showLegend, tier: tierFilter, status: statusFilter,
          about: aboutFilter, days: daysFilter, types: typesFilter
        });
      }, [auto, showLegend, tierFilter, statusFilter, aboutFilter, daysFilter, typesFilter]);

      React.useEffect(() => { viewRef.current.auto = reducedMotion ? false : auto; }, [auto, reducedMotion]);

      React.useEffect(() => {
        if (!maxed || typeof window === 'undefined') return undefined;
        const onKey = (ev) => { if (ev.key === 'Escape') setMaxed(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [maxed]);

      // 仅在数据拓扑变化时运行分帧布局；筛选/搜索绝不重跑布局！
      const dataSig = `${(data.nodes || []).length}:${(data.links || []).length}:${data.nodes && data.nodes[0] ? data.nodes[0].id : ''}`;
      const runLayout = React.useCallback((force = false) => {
        if (!force && simRef.current && simRef.current.signature === dataSig) return;
        const sim = starCreateSim(data);
        simRef.current = sim;
        if (sim.nodes.length <= 240 || typeof requestAnimationFrame !== 'function') {
          starAdvanceSim(sim, sim.totalSteps);
          setLayoutPct(100);
          setSimVersion((v) => v + 1);
          return;
        }
        setLayoutPct(0);
        const slice = () => {
          if (simRef.current !== sim) return;
          const done = starAdvanceSim(sim, 20);
          setLayoutPct(Math.round((sim.step / sim.totalSteps) * 100));
          if (done) {
            setSimVersion((v) => v + 1);
          } else {
            requestAnimationFrame(slice);
          }
        };
        requestAnimationFrame(slice);
      }, [data, dataSig]);

      React.useEffect(() => { runLayout(false); }, [runLayout]);

      const personNodes = React.useMemo(() => (data.nodes || []).filter((n) => n && n.type === 'person'), [data.nodes]);
      const totalFactCount = React.useMemo(() => (data.nodes || []).filter((n) => n && n.type === 'fact').length, [data.nodes]);

      const filterResult = React.useMemo(() => {
        const sim = simRef.current;
        const nodes = sim ? sim.nodes : (data.nodes || []);
        const links = sim ? sim.links : (data.links || []);
        return starFilterNodes(nodes, links, {
          tier: tierFilter,
          types: typesFilter,
          about: aboutFilter,
          status: statusFilter,
          days: daysFilter,
          hiddenClusters
        });
      }, [data.nodes, data.links, simVersion, tierFilter, typesFilter, aboutFilter, statusFilter, daysFilter, hiddenClusters]);

      const searchMatches = React.useMemo(() => {
        const sim = simRef.current;
        const nodes = (sim ? sim.nodes : (data.nodes || [])).filter((n) => filterResult.visibleIds.has(n.id));
        return starSearchNodes(nodes, search);
      }, [data.nodes, simVersion, filterResult.visibleIds, search]);

      const searchMatchSet = React.useMemo(() => new Set(searchMatches.map((n) => n.id)), [searchMatches]);

      const centerOnNode = React.useCallback((node) => {
        if (!node) return;
        const view = viewRef.current;
        const rXZ = Math.hypot(node.x || 0, node.z || 0) || 1;
        const targetYaw = Math.atan2(node.x || 0, node.z || 1);
        const targetPitch = Math.max(-1.1, Math.min(1.1, -Math.atan2(node.y || 0, rXZ)));
        if (reducedMotion) {
          view.yaw = targetYaw;
          view.pitch = targetPitch;
          view.zoom = Math.max(view.zoom, 1.35);
          view.targetYaw = view.targetPitch = view.targetZoom = null;
        } else {
          view.targetYaw = targetYaw;
          view.targetPitch = targetPitch;
          view.targetZoom = Math.max(view.zoom, 1.35);
        }
        view.idleAt = performance.now();
        setSelectedId(node.id);
      }, [reducedMotion]);

      const resetView = React.useCallback(() => {
        const view = viewRef.current;
        view.yaw = 0.25;
        view.pitch = -0.18;
        view.zoom = 1;
        view.targetYaw = view.targetPitch = view.targetZoom = null;
        view.idleAt = performance.now();
      }, []);

      // 通过 ref 给独立 rAF 循环提供最新状态，切换筛选/选中绝不重建 Canvas 循环
      const liveStateRef = React.useRef({
        visibleIds: filterResult.visibleIds,
        searchActive: false,
        searchMatchSet,
        selectedId: ''
      });
      liveStateRef.current = {
        visibleIds: filterResult.visibleIds,
        searchActive: Boolean(search.trim()),
        searchMatchSet,
        selectedId
      };

      React.useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        let raf = 0;
        let disposed = false;
        const activePointers = new Map();
        let pinchDist = 0;

        const resize = () => {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const w = Math.max(260, wrap.clientWidth || 600);
          const h = Math.max(300, wrap.clientHeight || 520);
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
        if (ro) ro.observe(wrap);

        const draw = () => {
          if (disposed) return;
          const sim = simRef.current;
          const view = viewRef.current;
          const live = liveStateRef.current;
          const w = canvas.clientWidth || 600;
          const h = canvas.clientHeight || 520;
          const now = performance.now();

          // 平滑相机定位插值
          if (view.targetYaw != null) {
            view.yaw += (view.targetYaw - view.yaw) * 0.14;
            if (Math.abs(view.targetYaw - view.yaw) < 0.005) { view.yaw = view.targetYaw; view.targetYaw = null; }
          }
          if (view.targetPitch != null) {
            view.pitch += (view.targetPitch - view.pitch) * 0.14;
            if (Math.abs(view.targetPitch - view.pitch) < 0.005) { view.pitch = view.targetPitch; view.targetPitch = null; }
          }
          if (view.targetZoom != null) {
            view.zoom += (view.targetZoom - view.zoom) * 0.14;
            if (Math.abs(view.targetZoom - view.zoom) < 0.01) { view.zoom = view.targetZoom; view.targetZoom = null; }
          }
          if (view.auto && !view.drag && view.targetYaw == null && !live.selectedId && now - view.idleAt > 1400) {
            view.yaw += 0.002;
          }

          const cosY = Math.cos(view.yaw);
          const sinY = Math.sin(view.yaw);
          const cosP = Math.cos(view.pitch);
          const sinP = Math.sin(view.pitch);
          const viewK = Math.max(0.6, Math.min(2.4, Math.min(w, h) / 620));
          const f = 900;
          const sphereR = Math.max(160, Math.min(900, (sim ? sim.maxR : 220) * 0.46 / viewK));
          const scale = (Math.min(w, h) * 0.42) / sphereR;
          const cx = w / 2;
          const cy = h * 0.46;

          const bg = ctx.createRadialGradient(cx, cy * 0.82, 20, cx, cy, Math.max(w, h) * 0.72);
          bg.addColorStop(0, '#0b1119');
          bg.addColorStop(0.6, '#070b11');
          bg.addColorStop(1, '#04060a');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);

          for (const star of STAR_STARS) {
            ctx.globalAlpha = star.a;
            ctx.fillStyle = '#cfe3ff';
            ctx.beginPath();
            ctx.arc(star.x * w, star.y * h, star.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          if (!sim) return;

          const visibleNodes = sim.nodes.filter((n) => live.visibleIds.has(n.id));
          const points = new Map();
          for (const node of visibleNodes) {
            const x1 = node.x * cosY - node.z * sinY;
            const z1 = node.x * sinY + node.z * cosY;
            const y1 = node.y * cosP - z1 * sinP;
            const z2 = node.y * sinP + z1 * cosP;
            const s = (f / Math.max(120, f + z2)) * view.zoom * viewK * scale;
            points.set(node.id, { x: cx + x1 * s, y: cy + y1 * s, z: z2, s });
          }

          let shiftY = 0;
          let sumY = 0;
          let factN = 0;
          for (const node of visibleNodes) {
            if (node.type === 'fact') {
              const p = points.get(node.id);
              if (p) { sumY += p.y; factN += 1; }
            }
          }
          if (factN) {
            shiftY = h * 0.46 - sumY / factN;
            for (const p of points.values()) p.y += shiftY;
          }
          view.shiftY = shiftY;

          const focusId = view.hover || live.selectedId || '';
          const focusNeighborhood = focusId ? starNeighbors(sim.adj, focusId) : null;

          // 连线
          for (const link of sim.links) {
            const a = points.get(link.a.id);
            const b = points.get(link.b.id);
            if (!a || !b) continue;
            const isFocusEdge = focusId && (link.a.id === focusId || link.b.id === focusId);
            const depth = Math.max(0, Math.min(1, (a.z + b.z) / (2 * 600) + 0.5));
            let alpha = 0.04 + depth * 0.34;
            if (focusNeighborhood && !isFocusEdge) alpha *= 0.18;
            if (live.searchActive && !live.searchMatchSet.has(link.a.id) && !live.searchMatchSet.has(link.b.id)) alpha *= 0.2;
            ctx.strokeStyle = isFocusEdge ? 'rgba(124,227,195,.85)' : `rgba(124,170,210,${alpha.toFixed(3)})`;
            ctx.lineWidth = isFocusEdge ? 1.5 : 0.75;
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2 - Math.min(36, Math.hypot(b.x - a.x, b.y - a.y) * 0.07);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.quadraticCurveTo(mx, my, b.x, b.y);
            ctx.stroke();
          }

          // 节点（远→近排序）
          const order = visibleNodes.slice().sort((a, b) => points.get(b.id).z - points.get(a.id).z);
          let factLabelBudget = view.zoom >= 1.35 ? 18 : 0;
          for (const node of order) {
            const p = points.get(node.id);
            const isHovered = view.hover === node.id;
            const isSelected = live.selectedId === node.id;
            const isNeighbor = focusNeighborhood ? focusNeighborhood.has(node.id) : false;
            const isMatch = live.searchActive && live.searchMatchSet.has(node.id);

            const base = node.type === 'fact' ? Math.max(4, Math.min(12, (Number(node.size) || 10) * 0.55)) : (Number(node.size) || 14) * 0.55;
            const radius = Math.max(1.2, Math.min(7.5, base * 0.3 * (isHovered || isSelected ? 1.75 : isMatch ? 1.45 : 1)));
            const color = node.type === 'person' || node.type === 'topic' || node.type === 'date'
              ? STAR_PAL[node.type]
              : (STAR_PAL[node.tier] || STAR_TIER_COLORS[node.tier] || '#9aa2ad');

            let nodeAlpha = node.expired || node.invalid ? 0.42 : 1;
            if (focusNeighborhood && !isNeighbor) nodeAlpha *= 0.2;
            if (live.searchActive && !isMatch && !isHovered && !isSelected) nodeAlpha *= 0.18;

            if (node.type === 'person' || node.type === 'date' || isHovered || isSelected || isMatch) {
              ctx.globalAlpha = Math.min(1, nodeAlpha * 0.9);
              ctx.beginPath();
              ctx.fillStyle = isSelected ? 'rgba(127,227,195,.32)' : isHovered || isMatch ? 'rgba(127,227,195,.22)' : 'rgba(160,200,230,.12)';
              ctx.arc(p.x, p.y, radius * 3.1, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = nodeAlpha;
            ctx.beginPath();
            ctx.fillStyle = color;
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx.fill();
            if (isSelected) {
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }

            // LOD 标签分级显示
            let showLabel = isHovered || isSelected || isMatch;
            if (!showLabel) {
              if (node.type === 'person') showLabel = true;
              else if ((node.type === 'topic' || node.type === 'date') && view.zoom >= 0.75) showLabel = true;
              else if (node.type === 'fact' && factLabelBudget > 0 && (Number(node.score) || 0) >= 65 && (!focusNeighborhood || isNeighbor)) {
                showLabel = true;
                factLabelBudget -= 1;
              }
            }
            if (showLabel) {
              ctx.globalAlpha = isHovered || isSelected || isMatch ? 1 : Math.max(0.35, nodeAlpha * 0.85);
              ctx.font = `${isHovered || isSelected ? 12 : 10}px ui-monospace, SFMono-Regular, Consolas, monospace`;
              ctx.fillStyle = isHovered || isSelected ? '#ffffff' : 'rgba(216,228,244,.86)';
              ctx.textAlign = 'center';
              ctx.fillText(String(node.label || '').slice(0, 16), p.x, p.y - radius - 5);
            }
          }
          ctx.globalAlpha = 1;
        };

        const loop = () => {
          draw();
          raf = requestAnimationFrame(loop);
        };
        loop();

        const pointAt = (ev) => {
          const rect = canvas.getBoundingClientRect();
          return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
        };
        const hitTest = (x, y) => {
          const sim = simRef.current;
          if (!sim) return null;
          const live = liveStateRef.current;
          const view = viewRef.current;
          const w = canvas.clientWidth || 600;
          const h = canvas.clientHeight || 520;
          const viewK = Math.max(0.6, Math.min(2.4, Math.min(w, h) / 620));
          const sphereR = Math.max(160, Math.min(900, sim.maxR * 0.46 / viewK));
          const scale = (Math.min(w, h) * 0.42) / sphereR;
          const cx = w / 2;
          const cy = h * 0.46;
          const cosY = Math.cos(view.yaw);
          const sinY = Math.sin(view.yaw);
          const cosP = Math.cos(view.pitch);
          const sinP = Math.sin(view.pitch);
          let best = null;
          for (const node of sim.nodes) {
            if (!live.visibleIds.has(node.id)) continue;
            const x1 = node.x * cosY - node.z * sinY;
            const z1 = node.x * sinY + node.z * cosY;
            const y1 = node.y * cosP - z1 * sinP;
            const z2 = node.y * sinP + z1 * cosP;
            const s = (900 / Math.max(120, 900 + z2)) * view.zoom * viewK * scale;
            const px = cx + x1 * s;
            const py = cy + y1 * s + (view.shiftY || 0);
            if (Math.hypot(px - x, py - y) < 20) {
              if (!best || z2 < best.z) best = { node, z: z2 };
            }
          }
          return best && best.node;
        };

        const onDown = (ev) => {
          activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
          const view = viewRef.current;
          view.targetYaw = view.targetPitch = view.targetZoom = null;
          if (activePointers.size === 1) {
            view.drag = true;
            view.moved = 0;
            view.lastX = ev.clientX;
            view.lastY = ev.clientY;
            view.idleAt = performance.now();
          } else if (activePointers.size === 2) {
            const pts = Array.from(activePointers.values());
            pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            view.drag = false;
          }
          try { canvas.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
        };
        const onMove = (ev) => {
          if (activePointers.has(ev.pointerId)) {
            activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
          }
          const view = viewRef.current;
          if (activePointers.size === 2) {
            const pts = Array.from(activePointers.values());
            const nextDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            if (pinchDist > 10 && nextDist > 10) {
              view.zoom = Math.max(0.45, Math.min(2.6, view.zoom * (nextDist / pinchDist)));
              pinchDist = nextDist;
              view.idleAt = performance.now();
            }
            return;
          }
          if (view.drag) {
            const dx = ev.clientX - view.lastX;
            const dy = ev.clientY - view.lastY;
            view.moved += Math.hypot(dx, dy);
            view.yaw -= dx * 0.006;
            view.pitch = Math.max(-1.15, Math.min(1.15, view.pitch + dy * 0.005));
            view.lastX = ev.clientX;
            view.lastY = ev.clientY;
            view.idleAt = performance.now();
            return;
          }
          const p = pointAt(ev);
          const node = hitTest(p.x, p.y);
          view.hover = node ? node.id : null;
          canvas.style.cursor = node ? 'pointer' : 'grab';
          if (node) {
            setHoverTip({ node, x: p.x, y: p.y });
          } else {
            setHoverTip((prev) => (prev ? null : prev));
          }
        };
        const onUp = (ev) => {
          activePointers.delete(ev.pointerId);
          if (activePointers.size < 2) pinchDist = 0;
          const view = viewRef.current;
          const moved = view.moved;
          view.drag = false;
          view.idleAt = performance.now();
          if (moved > 5) return;
          const p = pointAt(ev);
          const node = hitTest(p.x, p.y);
          if (!node) return;
          // 2.3.7：点击先选中并在右侧 Inspector 展示，不立刻跳页
          setSelectedId(node.id);
        };
        const onWheel = (ev) => {
          ev.preventDefault();
          const view = viewRef.current;
          view.targetZoom = null;
          view.zoom = Math.max(0.45, Math.min(2.6, view.zoom * (ev.deltaY > 0 ? 0.92 : 1.08)));
          view.idleAt = performance.now();
        };
        const onLeave = () => {
          viewRef.current.hover = null;
          setHoverTip(null);
        };
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onUp);
        canvas.addEventListener('pointerleave', onLeave);
        canvas.addEventListener('wheel', onWheel, { passive: false });
        return () => {
          disposed = true;
          cancelAnimationFrame(raf);
          if (ro) ro.disconnect();
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onUp);
          canvas.removeEventListener('pointerleave', onLeave);
          canvas.removeEventListener('wheel', onWheel);
        };
      }, []);

      const sim = simRef.current;
      const selectedNode = (sim && selectedId && sim.ids.get(selectedId))
        || (data.nodes || []).find((n) => n && n.id === selectedId)
        || null;
      const selectedNeighbors = React.useMemo(() => {
        if (!selectedNode || !sim) return [];
        const set = sim.adj.get(selectedNode.id);
        if (!set) return [];
        return Array.from(set).map((id) => sim.ids.get(id)).filter(Boolean);
      }, [selectedNode, sim, simVersion]);

      const visibleFactsList = React.useMemo(() => {
        const nodes = sim ? sim.nodes : (data.nodes || []);
        return nodes
          .filter((n) => n && n.type === 'fact' && filterResult.visibleIds.has(n.id))
          .slice()
          .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
      }, [sim, data.nodes, filterResult.visibleIds, simVersion]);

      const toggleType = (t) => {
        setTypesFilter((prev) => {
          if (prev.includes(t)) {
            const next = prev.filter((x) => x !== t);
            return next.length ? next : prev;
          }
          return [...prev, t];
        });
      };

      const onSearchKey = (ev) => {
        if (!searchMatches.length) return;
        if (ev.key === 'Enter') {
          ev.preventDefault();
          const idx = matchIdx % searchMatches.length;
          centerOnNode(searchMatches[idx]);
        } else if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          const next = (matchIdx + 1) % searchMatches.length;
          setMatchIdx(next);
          centerOnNode(searchMatches[next]);
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          const next = (matchIdx - 1 + searchMatches.length) % searchMatches.length;
          setMatchIdx(next);
          centerOnNode(searchMatches[next]);
        }
      };

      const onCanvasKeyDown = (ev) => {
        const view = viewRef.current;
        if (ev.key === 'ArrowLeft') { ev.preventDefault(); view.yaw += 0.14; view.idleAt = performance.now(); }
        else if (ev.key === 'ArrowRight') { ev.preventDefault(); view.yaw -= 0.14; view.idleAt = performance.now(); }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); view.pitch = Math.max(-1.15, view.pitch - 0.12); view.idleAt = performance.now(); }
        else if (ev.key === 'ArrowDown') { ev.preventDefault(); view.pitch = Math.min(1.15, view.pitch + 0.12); view.idleAt = performance.now(); }
        else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); view.zoom = Math.min(2.6, view.zoom * 1.12); view.idleAt = performance.now(); }
        else if (ev.key === '-' || ev.key === '_') { ev.preventDefault(); view.zoom = Math.max(0.45, view.zoom * 0.88); view.idleAt = performance.now(); }
        else if (ev.key === '0' || ev.key === 'r' || ev.key === 'R') { ev.preventDefault(); resetView(); }
      };

      const hasAnyFilter = tierFilter !== 'all' || statusFilter !== 'all' || aboutFilter !== 'all'
        || daysFilter !== 0 || typesFilter.length !== 4 || hiddenClusters.length > 0 || Boolean(search.trim());
      const resetAllFilters = () => {
        setSearch('');
        setMatchIdx(0);
        setTierFilter('all');
        setStatusFilter('all');
        setAboutFilter('all');
        setDaysFilter(0);
        setTypesFilter(['fact', 'person', 'topic', 'date']);
        setHiddenClusters([]);
      };

      return h('div', {
        className: ['dsmp-star-card', maxed ? 'is-maxed' : ''].filter(Boolean).join(' '),
        role: maxed ? 'dialog' : undefined,
        'aria-modal': maxed ? 'true' : undefined,
        'aria-label': maxed ? '记忆星图全屏视图' : undefined
      },
        // 顶栏：搜索 + 组合筛选 + 控制
        h('div', { className: 'dsmp-star-toolbar' },
          h('div', { className: 'dsmp-star-search-wrap' },
            Icons.search(16),
            h('input', {
              className: 'dsmp-star-search',
              value: search,
              placeholder: '搜索事实/主题/人物（Enter 聚焦，↑↓ 轮换）…',
              'aria-label': '搜索星图节点',
              onChange: (e) => { setSearch(e.target.value); setMatchIdx(0); },
              onKeyDown: onSearchKey
            }),
            search.trim() ? h('span', { className: 'dsmp-chip dsmp-chip-accent' },
              searchMatches.length ? `${(matchIdx % searchMatches.length) + 1}/${searchMatches.length}` : '0') : null,
            search ? h(UI.IconButton, { label: '清空星图搜索', onClick: () => { setSearch(''); setMatchIdx(0); } }, Icons.close(16)) : null
          ),
          h(UI.Select, { 'aria-label': '按档位筛选星图', value: tierFilter, onChange: (e) => setTierFilter(e.target.value) },
            h('option', { value: 'all' }, '全部档位'),
            ...['hard', 'long', 'general', 'temp'].map((t) => h('option', { key: t, value: t }, STAR_TIER_LABELS[t]))
          ),
          h(UI.Select, { 'aria-label': '按人物筛选星图', value: aboutFilter, onChange: (e) => setAboutFilter(e.target.value) },
            h('option', { value: 'all' }, '关于：全部'),
            ...personNodes.map((p) => h('option', { key: p.id, value: p.id }, `关于：${p.label || p.id}`))
          ),
          h(UI.Select, { 'aria-label': '按状态筛选星图', value: statusFilter, onChange: (e) => setStatusFilter(e.target.value) },
            h('option', { value: 'all' }, '状态：全部'),
            h('option', { value: 'active' }, '仅有效'),
            h('option', { value: 'task' }, '待办 / 计划'),
            h('option', { value: 'expired' }, '已过期'),
            h('option', { value: 'invalid' }, '已作废')
          ),
          h(UI.Select, { 'aria-label': '按时间筛选星图', value: daysFilter, onChange: (e) => setDaysFilter(Number(e.target.value)) },
            h('option', { value: 0 }, '时间：全部'),
            h('option', { value: 7 }, '近 7 天'),
            h('option', { value: 30 }, '近 30 天'),
            h('option', { value: 90 }, '近 90 天')
          ),
          h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' } },
            ...['fact', 'person', 'topic', 'date'].map((t) => h(UI.Button, {
              key: t,
              size: 'sm',
              variant: 'ghost',
              active: typesFilter.includes(t),
              onClick: () => toggleType(t)
            }, STAR_TYPE_LABELS[t]))
          ),
          hasAnyFilter ? h(UI.Button, { size: 'sm', variant: 'ghost', onClick: resetAllFilters }, '重置') : null
        ),
        // 二级控制条：重排 / 自转 / 回正 / 计数 / 图例 / 全屏
        h('div', { className: 'dsmp-star-ctrlbar' },
          h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => runLayout(true) }, Icons.refresh(16), '重排'),
          h(UI.Button, {
            size: 'sm',
            variant: 'secondary',
            active: auto && !reducedMotion,
            disabled: reducedMotion,
            title: reducedMotion ? '系统已开启减弱动态效果，自转已禁用' : '切换缓慢自转',
            onClick: () => { setAuto((v) => !v); viewRef.current.idleAt = performance.now(); }
          }, auto && !reducedMotion ? '自转：开' : '自转：关'),
          h(UI.Button, { size: 'sm', variant: 'ghost', onClick: resetView }, Icons.target(16), '回正'),
          h(UI.Button, { size: 'sm', variant: 'ghost', active: showLegend, onClick: () => setShowLegend((v) => !v) }, showLegend ? '隐藏图例' : '显示图例'),
          h(UI.Button, { size: 'sm', variant: 'ghost', active: showList, onClick: () => setShowList((v) => !v) }, `可见事实 (${visibleFactsList.length})`),
          hiddenClusters.length ? h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => setHiddenClusters([]) }, `恢复隐藏簇 (${hiddenClusters.length})`) : null,
          h('span', { style: { flex: '1 1 auto' } }),
          layoutPct < 100 ? h(UI.Chip, { tone: 'accent' }, `布局计算 ${layoutPct}%`) : null,
          h('span', { className: 'dsmp-mem-hint' }, `${filterResult.visibleIds.size} 颗星 · ${filterResult.visibleLinkCount} 条连线`),
          h(UI.IconButton, {
            label: maxed ? '退出全屏' : '全屏查看星图',
            onClick: () => setMaxed((v) => !v)
          }, maxed ? Icons.minimize(16) : Icons.maximize(16))
        ),
        // 少于 10 条事实时给出引导，而非一片黑
        totalFactCount < 10 ? h('div', { style: { padding: '8px 12px' } },
          h(UI.Banner, {
            tone: 'info',
            title: `记忆还很少（当前 ${totalFactCount} 条长期事实）`
          },
            '多和她聊几句你的偏好、日程或正在做的事，记忆星图会按人物与主题自动聚拢出星群。',
            onOpenFacts ? h('span', { style: { marginLeft: 8 } },
              h(UI.Button, { size: 'sm', variant: 'secondary', onClick: onOpenFacts }, '查看长期事实')
            ) : null
          )
        ) : null,
        // 主体：画布 + 右侧（窄屏底部）Inspector
        h('div', { className: ['dsmp-star-stage', selectedNode ? 'has-inspector' : ''].filter(Boolean).join(' ') },
          h('div', {
            ref: wrapRef,
            className: 'dsmp-star-canvas-wrap',
            style: maxed ? { flex: '1 1 auto', minHeight: 0 } : undefined
          },
            h('canvas', {
              ref: canvasRef,
              tabIndex: 0,
              role: 'application',
              'aria-label': '记忆星图画布：拖拽旋转，滚轮或双指缩放，方向键旋转，加减号缩放，R 回正',
              onKeyDown: onCanvasKeyDown,
              style: { display: 'block', width: '100%', height: '100%', touchAction: 'none' }
            }),
            hoverTip && hoverTip.node ? h('div', {
              className: 'dsmp-star-tooltip',
              style: {
                left: Math.min(Math.max(12, hoverTip.x + 14), Math.max(12, (wrapRef.current ? wrapRef.current.clientWidth : 520) - 240)),
                top: Math.min(Math.max(12, hoverTip.y + 14), Math.max(12, (wrapRef.current ? wrapRef.current.clientHeight : 440) - 110))
              }
            },
              h('div', { style: { fontWeight: 600, marginBottom: 2 } }, hoverTip.node.value || hoverTip.node.label || hoverTip.node.id),
              h('div', { style: { fontSize: 11, color: '#a8b7cc' } },
                `${STAR_TYPE_LABELS[hoverTip.node.type] || hoverTip.node.type}`
                + (hoverTip.node.tier ? ` · ${STAR_TIER_LABELS[hoverTip.node.tier] || hoverTip.node.tier}` : '')
                + (hoverTip.node.score != null ? ` · 分数 ${Math.round(hoverTip.node.score)}` : '')
                + (hoverTip.node.expired ? ' · 已过期' : '')
                + (hoverTip.node.invalid ? ' · 已作废' : '')
              )
            ) : null
          ),
          selectedNode ? h('aside', { className: 'dsmp-star-inspector', 'aria-label': '节点检视面板' },
            h('div', { className: 'dsmp-star-insp-head' },
              h('strong', { style: { fontSize: 14, overflowWrap: 'anywhere' } }, selectedNode.label || selectedNode.id),
              h(UI.IconButton, { label: '关闭检视面板', onClick: () => setSelectedId('') }, Icons.close(16))
            ),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              h(UI.Chip, { tone: 'accent' }, STAR_TYPE_LABELS[selectedNode.type] || selectedNode.type),
              selectedNode.tier ? h(UI.Chip, { tone: 'neutral' }, STAR_TIER_LABELS[selectedNode.tier] || selectedNode.tier) : null,
              selectedNode.score != null ? h(UI.Chip, { tone: 'neutral' }, `分数 ${Math.round(selectedNode.score)}`) : null,
              selectedNode.expired ? h(UI.Chip, { tone: 'warn' }, '已过期') : null,
              selectedNode.invalid ? h(UI.Chip, { tone: 'danger' }, '已作废') : null
            ),
            selectedNode.value && selectedNode.value !== selectedNode.label
              ? h('div', { style: { fontSize: 13, lineHeight: 1.6, overflowWrap: 'anywhere' } }, selectedNode.value)
              : null,
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => centerOnNode(selectedNode) }, Icons.target(16), '以此为中心'),
              selectedNode.type === 'fact' && selectedNode.factId && onPick
                ? h(UI.Button, { size: 'sm', variant: 'primary', onClick: () => onPick(selectedNode.factId) }, '查看事实详情')
                : null,
              (selectedNode.type === 'topic' || selectedNode.type === 'person')
                ? h(UI.Button, {
                    size: 'sm',
                    variant: 'ghost',
                    onClick: () => {
                      setHiddenClusters((prev) => (prev.includes(selectedNode.id) ? prev : [...prev, selectedNode.id]));
                      setSelectedId('');
                    }
                  }, '隐藏该簇')
                : null
            ),
            h('div', { className: 'dsmp-star-insp-neigh' },
              h('div', { className: 'dsmp-field-label', style: { marginBottom: 4 } }, `关联节点（${selectedNeighbors.length}）`),
              selectedNeighbors.length
                ? h('div', { className: 'dsmp-star-neigh-list' },
                    selectedNeighbors.slice(0, 24).map((n) => h('button', {
                      key: n.id,
                      type: 'button',
                      className: 'dsmp-star-neigh-btn',
                      onClick: () => centerOnNode(n)
                    },
                      h('span', { className: 'dsmp-star-dot', style: { background: STAR_PAL[n.type] || STAR_PAL[n.tier] || '#9aa2ad' } }),
                      h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, n.label || n.value || n.id)
                    ))
                  )
                : h('div', { className: 'dsmp-mem-hint' }, '无直接连线节点')
            )
          ) : null
        ),
        // 可折叠图例
        showLegend ? h('div', { className: 'dsmp-star-legend' },
          ...['hard', 'long', 'general', 'temp'].map((tier) => h('span', { key: tier, className: 'dsmp-star-leg-item' },
            h('span', { className: 'dsmp-star-dot', style: { background: STAR_PAL[tier] } }),
            STAR_TIER_LABELS[tier])),
          ...['person', 'topic', 'date'].map((tp) => h('span', { key: tp, className: 'dsmp-star-leg-item' },
            h('span', { className: 'dsmp-star-dot', style: { background: STAR_PAL[tp] } }),
            STAR_TYPE_LABELS[tp])),
          h('span', { className: 'dsmp-mem-hint', style: { marginLeft: 'auto' } }, '拖拽/方向键旋转 · 滚轮/双指/+/- 缩放 · 点击查看关联')
        ) : null,
        // 键盘可访问的当前可见事实列表
        showList ? h('div', { className: 'dsmp-star-facts-list', 'aria-label': '星图当前可见事实列表' },
          visibleFactsList.length
            ? visibleFactsList.slice(0, 80).map((n) => h('button', {
                key: n.id,
                type: 'button',
                className: ['dsmp-star-neigh-btn', selectedId === n.id ? 'is-active' : ''].filter(Boolean).join(' '),
                onClick: () => centerOnNode(n)
              },
                h('span', { className: 'dsmp-star-dot', style: { background: STAR_PAL[n.tier] || '#9aa2ad' } }),
                h('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' } }, n.value || n.label || n.id),
                h('span', { className: 'dsmp-mono', style: { fontSize: 11, color: 'var(--dsmp-dim)' } }, n.score != null ? Math.round(n.score) : '')
              ))
            : h('div', { className: 'dsmp-mem-hint', style: { padding: 8 } }, '当前筛选下没有可见事实')
        ) : null
      );
    }

    function MemoryTab(props) {
      const onRefresh = props.onRefresh;
      const pending = (props.status && props.status.disputes && props.status.disputes.pending) || 0;
      const [view, setView] = React.useState(() => resolveMemoryView(props.initialView || storageGet(STORAGE_KEYS.memoryView, 'graph')).view);
      const [windowFocus, setWindowFocus] = React.useState(null);
      const [data, setData] = React.useState(null);
      const [advOpen, setAdvOpen] = React.useState(() => {
        const init = resolveMemoryView(props.initialView || storageGet(STORAGE_KEYS.memoryView, 'graph'));
        if (init.advanced) return true;
        return storageGet(STORAGE_KEYS.memoryAdvOpen, '0') === '1';
      });
      const [sideCollapsed, setSideCollapsed] = React.useState(() => storageGet(STORAGE_KEYS.memorySideCollapsed, '0') === '1');
      const [loading, setLoading] = React.useState(false);
      const [error, setError] = React.useState('');
      const [query, setQuery] = React.useState('');
      const [applied, setApplied] = React.useState('');
      const [busy, setBusy] = React.useState('');
      const [note, setNote] = React.useState('');
      const [editing, setEditing] = React.useState(null);
      const loadSerial = React.useRef(0);
      const [reviewTab, setReviewTab] = React.useState('conflicts');
      const [history, setHistory] = React.useState(null);
      const [factFilter, setFactFilter] = React.useState('all');
      const [factLimit, setFactLimit] = React.useState(50);
      const [windowSessions, setWindowSessions] = React.useState([]);
      const [factDetail, setFactDetail] = React.useState(null);
      const [cardChars, setCardChars] = React.useState(1500);
      const [cardBudget, setCardBudget] = React.useState('1500');
      const [mediaKind, setMediaKind] = React.useState('image');
      const [exportWindow, setExportWindow] = React.useState(false);
      const [recallLimit, setRecallLimit] = React.useState(10);
      const [floorDraft, setFloorDraft] = React.useState('');
      const [billDays, setBillDays] = React.useState(14);
      const [billScope, setBillScope] = React.useState('all');
      const [billSession, setBillSession] = React.useState('all');
      const [billTurn, setBillTurn] = React.useState('all');
      const [configDraft, setConfigDraft] = React.useState(null);
      const [policyKey, setPolicyKey] = React.useState('');
      const [healthData, setHealthData] = React.useState(null);
      const [healthOpen, setHealthOpen] = React.useState(() => storageGet(STORAGE_KEYS.memoryHealthOpen, '1') !== '0');
      const savedFactPrefs = React.useMemo(() => storageGetJson(STORAGE_KEYS.memoryFactsPrefs, {}) || {}, []);
      const [factSearchInput, setFactSearchInput] = React.useState(String(savedFactPrefs.query || ''));
      const [factSearch, setFactSearch] = React.useState(String(savedFactPrefs.query || ''));
      const [factTierFilter, setFactTierFilter] = React.useState(String(savedFactPrefs.tier || 'all'));
      const [factTopicFilter, setFactTopicFilter] = React.useState(String(savedFactPrefs.topic || 'all'));
      const [factSort, setFactSort] = React.useState(String(savedFactPrefs.sort || 'score'));
      const [factCompact, setFactCompact] = React.useState(Boolean(savedFactPrefs.compact));
      const [factCols, setFactCols] = React.useState(() => ({
        topic: savedFactPrefs.colTopic !== false,
        meta: savedFactPrefs.colMeta !== false
      }));
      const [scoreDraft, setScoreDraft] = React.useState('');
      const [importanceDraft, setImportanceDraft] = React.useState('');
      const [selectedClaims, setSelectedClaims] = React.useState([]);
      const [mergeDrafts, setMergeDrafts] = React.useState({});
      const [mediaLightbox, setMediaLightbox] = React.useState({ images: [], index: 0 });
      const panelScrollRef = React.useRef(null);
      const scrollPositionsRef = React.useRef({});
      const etagRef = React.useRef('');
      useWorkbenchStyle();

      // 搜索 300ms 防抖
      React.useEffect(() => {
        const timer = setTimeout(() => setFactSearch(factSearchInput), 300);
        return () => clearTimeout(timer);
      }, [factSearchInput]);

      // 记住事实列表筛选与视图偏好
      React.useEffect(() => {
        storageSetJson(STORAGE_KEYS.memoryFactsPrefs, {
          query: factSearch,
          tier: factTierFilter,
          topic: factTopicFilter,
          sort: factSort,
          compact: factCompact,
          colTopic: factCols.topic,
          colMeta: factCols.meta
        });
      }, [factSearch, factTierFilter, factTopicFilter, factSort, factCompact, factCols]);

      // 拉取概览健康摘要（供星图顶部摘要条与侧栏待确认徽标使用）
      const loadHealth = React.useCallback(() => {
        apiFetch('/api/dsmp/workbench?view=overview', { cache: 'no-store' })
          .then((r) => r.json())
          .then((d) => { if (d && d.ok !== false) setHealthData(d); })
          .catch(() => {});
      }, []);
      React.useEffect(() => { loadHealth(); }, [loadHealth]);

      const load = React.useCallback((target, text) => {
        const serial = ++loadSerial.current;
        setLoading(true);
        setError('');
        const parts = [];
        if (target === 'recall') {
          parts.push(`q=${encodeURIComponent(text || '')}`, `limit=${recallLimit}`);
        } else if (target === 'window') {
          if (windowFocus && windowFocus.sessionId) {
            parts.push(`sessionId=${encodeURIComponent(windowFocus.sessionId)}`);
            if (windowFocus.episodeId) parts.push(`episodeId=${encodeURIComponent(windowFocus.episodeId)}`);
            else {
              if (Number(windowFocus.from) > 0) parts.push(`from=${windowFocus.from}`);
              if (Number(windowFocus.to) > 0) parts.push(`to=${windowFocus.to}`);
            }
          }
          parts.push('limit=200');
        } else if (target === 'card') {
          parts.push(`maxChars=${cardChars}`);
        } else if (target === 'media') {
          parts.push(`kind=${mediaKind}`, 'limit=60');
        } else if (target === 'export') {
          parts.push(`window=${exportWindow ? 1 : 0}`);
        } else if (target === 'usage') {
          parts.push(`days=${billDays}`, `scope=${encodeURIComponent(billScope)}`, `session=${encodeURIComponent(billSession)}`, `turn=${encodeURIComponent(billTurn)}`);
        }
        const extra = parts.length ? `&${parts.join('&')}` : '';
        apiFetch(`/api/dsmp/workbench?view=${target}${extra}`, { cache: 'no-store' })
          .then(async (res) => {
            const body = await res.json();
            if (serial !== loadSerial.current) return;
            if (!res.ok || !body || body.ok === false) throw new Error((body && body.error) || `HTTP ${res.status}`);
            etagRef.current = body.etag || '';
            setData(body);
          })
          .catch((err) => {
            if (serial === loadSerial.current) { setData(null); setError(String(err?.message || err)); }
          })
          .finally(() => { if (serial === loadSerial.current) setLoading(false); });
      }, [windowFocus, recallLimit, cardChars, mediaKind, exportWindow, billDays, billScope, billSession, billTurn]);

      const write = React.useCallback(async (body) => {
        setBusy(body.id || body.action || 'write');
        setNote('');
        try {
          const res = await apiFetch('/api/dsmp/workbench/write', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ ...body, ifMatch: body.expectedVersion ? undefined : etagRef.current || undefined })
          });
          const out = await res.json();
          if (res.status === 409 && out.code === 'DSMP_FACT_STALE') {
            setEditing((draft) => draft?.id === body.id ? { ...draft, latest: out } : draft);
            setNote('这条记忆已更新，草稿已保留');
            return null;
          }
          if (res.status === 409 && out && out.code === 'DSMP_STALE') {
            setNote('数据已更新，已刷新');
            load(view, applied);
            return null;
          }
          if (!res.ok || out.ok === false) throw new Error(out.error || `HTTP ${res.status}`);
          const noteOf = {
            'fact-edit': '已保存人工更正',
            claims: '已处理这条候选',
            dispute: '已裁决',
            'desired-save': '草稿已保存（只留在面板，未写桥接）',
            apply: '已写入桥接配置（默认等下次重启生效）',
            'apply-card-budget': '已应用事实卡预算，桥接下次重启生效'
          };
          if (body.action === 'check-dir') return out;
          const okMsg = out.result?.note || noteOf[body.action] || '已写入记忆';
          setNote(okMsg);
          toastBus.ok(okMsg);
          load(view, applied);
          loadHealth();
          if ((body.action === 'dispute' || body.action === 'claims') && onRefresh) onRefresh();
          return out;
        } catch (err) {
          const msg = String(err && err.message ? err.message : err);
          setError(msg);
          toastBus.error(msg);
          return null;
        } finally {
          setBusy('');
        }
      }, [view, applied, load, loadHealth, onRefresh]);

      React.useEffect(() => { load(view, applied); }, [view, applied, load]);

      // The window view needs the session list to switch between conversations;
      // it is one extra small request and is cached for the lifetime of the tab.
      React.useEffect(() => {
        if (view !== 'window' || windowSessions.length) return;
        apiFetch('/api/dsmp/workbench?view=window-sessions', { cache: 'no-store' })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setWindowSessions(body.sessions || []);
          })
          .catch(() => {});
      }, [view, windowSessions.length]);

      React.useEffect(() => { setFactDetail(null); }, [view]);

      // 生效配置：服务端 desired 是「桥接配置 + 面板草稿」的合并结果，进入视图时
      // 拷一份到本地 draft，只有点保存才写 desired 文件。
      React.useEffect(() => {
        if (view === 'config' && data && data.desired) setConfigDraft(data.desired);
      }, [view, data]);

      function openFactDetail(id) {
        setScoreDraft('');
        setImportanceDraft('');
        apiFetch(`/api/dsmp/workbench?view=fact&id=${encodeURIComponent(id)}`, { cache: 'no-store' })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setFactDetail(body);
            setScoreDraft(String(body.importance && body.importance.score != null ? Math.round(body.importance.score) : ''));
            setImportanceDraft(String(body.fact && body.fact.I != null ? body.fact.I : '0.5'));
          })
          .catch((err) => {
            const msg = String(err && err.message ? err.message : err);
            setError(msg);
            toastBus.error(msg);
          });
      }

      function loadFactHistory(id) {
        apiFetch(`/api/dsmp/workbench?view=history&id=${encodeURIComponent(id)}`, { cache: 'no-store' })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setHistory({ id, items: body.items || [] });
          })
          .catch((err) => {
            const msg = String(err && err.message ? err.message : err);
            setError(msg);
            toastBus.error(msg);
          });
      }

      function expiryInput(at) {
        if (!Number(at)) return '';
        const date = new Date(Number(at));
        return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      }

      function correctionFields(fact) {
        return { value: fact.value || '', text: fact.text || '', expires: expiryInput(fact.validUntil) };
      }

      async function openCorrection(id, proposal) {
        setError('');
        try {
          const response = await apiFetch('/api/dsmp/workbench?view=fact&id=' + encodeURIComponent(id), { cache: 'no-store' });
          const detail = await response.json();
          if (!response.ok || !detail.ok || !detail.contentVersion) throw new Error(detail.error || '没有读到当前事实');
          if (proposal && proposal.contentVersion !== detail.contentVersion) {
            load(view, applied);
            setNote('对应记忆已更新，已刷新待确认列表');
            return;
          }
          const before = correctionFields(detail.fact);
          setEditing({ id, expectedVersion: detail.contentVersion, proposal, before, fields: { ...before, reason: '' } });
          requestAnimationFrame(() => document.getElementById('dsmp-correction-value')?.focus());
        } catch (error) { setError(error.message); }
      }

      function renderCorrection() {
        if (!editing) return null;
        const { id, fields, before, latest, proposal } = editing;
        const changed = ['value', 'text', 'expires'].filter((key) => fields[key].trim() !== before[key].trim());
        const body = { action: 'fact-edit', id, expectedVersion: editing.expectedVersion, proposalId: proposal?.proposalId,
          reason: fields.reason.trim() || '面板人工更正' };
        if (changed.includes('value')) body.value = fields.value.trim();
        if (changed.includes('text')) body.text = fields.text.trim();
        if (changed.includes('expires')) body.validUntil = fields.expires ? new Date(fields.expires).getTime() : 0;
        const valueErr = Object.hasOwn(body, 'value') && !body.value ? '短值不能为空' : '';
        const textErr = Object.hasOwn(body, 'text') && !body.text ? '说明不能为空' : '';
        const invalid = Boolean(valueErr || textErr);
        const submitForm = async (event) => {
          if (event && event.preventDefault) event.preventDefault();
          if (latest || !changed.length || invalid || busy === id) return;
          const result = await write(body);
          if (result) {
            setEditing(null);
            setHistory(null);
            setFactDetail(null);
          }
        };
        const field = (key, label, type, maxLength, fieldErr) => h('label', {
          key, style: { display: 'grid', gap: 4, gridColumn: key === 'text' ? '1 / -1' : undefined }
        },
          h('span', { className: 'dsmp-field-label' }, label),
          h(type === 'textarea' ? 'textarea' : 'input', {
            id: key === 'value' ? 'dsmp-correction-value' : undefined,
            type: type === 'textarea' ? undefined : type,
            rows: type === 'textarea' ? 3 : undefined,
            maxLength,
            className: type === 'textarea' ? 'dsmp-textarea' : 'dsmp-input',
            style: { width: '100%' },
            value: fields[key],
            onChange: (event) => {
              const value = event.target.value;
              setEditing((draft) => ({ ...draft, fields: { ...draft.fields, [key]: value } }));
            }
          }),
          fieldErr ? h('span', { className: 'dsmp-field-error', role: 'alert' }, fieldErr) : null
        );
        return h('form', {
          className: 'dsmp-card',
          style: { marginBottom: 12 },
          'aria-label': '人工更正',
          onKeyDown: (ev) => {
            if (ev.key === 'Escape' && busy !== id) { ev.preventDefault(); setEditing(null); }
            else if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); submitForm(); }
          },
          onSubmit: submitForm
        },
          h('div', { className: 'dsmp-card-head' },
            h('div', { className: 'dsmp-card-titles' },
              h('strong', { className: 'dsmp-card-title' }, '人工更正'),
              h('p', { className: 'dsmp-card-sub', style: { margin: 0, overflowWrap: 'anywhere' } }, '当前记忆 · ' + (before.value || before.text || id))
            ),
            h('span', { className: 'dsmp-mem-hint' }, 'Ctrl+Enter 保存 · Esc 取消')
          ),
          proposal?.evidence?.[0] ? h('blockquote', { className: 'dsmp-quote' },
            '原话 · ' + proposal.evidence[0].quote) : null,
          latest ? h('div', { className: 'dsmp-banner dsmp-banner-warn', style: { marginBottom: 10 }, role: 'status' },
            h('div', { className: 'dsmp-banner-body' },
              h('div', null, '最新短值 · ' + (latest.current.value || '—')),
              h('div', null, '最新说明 · ' + (latest.current.text || '—')),
              h('div', null, '最新有效期 · ' + (expiryInput(latest.current.validUntil) || '无')),
              h('div', { style: { marginTop: 6 } },
                h('button', {
                  type: 'button',
                  className: 'dsmp-btn dsmp-btn-secondary dsmp-btn-sm',
                  onClick: () => {
                    const current = correctionFields(latest.current);
                    setEditing({ ...editing, before: current, expectedVersion: latest.contentVersion, latest: null,
                      fields: { ...current, ...Object.fromEntries(changed.map((key) => [key, fields[key]])), reason: fields.reason } });
                  }
                }, '以最新版本为准，保留我的修改')
              )
            )
          ) : null,
          h('div', { className: 'dsmp-form-group' },
            h('div', { className: 'dsmp-form-group-title' }, '内容'),
            h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 10 } },
              field('value', '短值', 'text', 400, valueErr),
              field('text', '说明', 'textarea', 400, textErr)
            )
          ),
          h('div', { className: 'dsmp-form-group' },
            h('div', { className: 'dsmp-form-group-title' }, '时间与来源'),
            h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 10 } },
              field('expires', '有效期（留空表示无）', 'datetime-local'),
              field('reason', '更正原因（可选）', 'text', 200)
            )
          ),
          invalid ? h('div', { className: 'dsmp-field-error', style: { marginTop: 6 } }, '短值和说明不能通过清空来修改。') : null,
          h('div', { style: { display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' } },
            h('button', {
              type: 'submit',
              className: 'dsmp-btn dsmp-btn-primary dsmp-btn-sm',
              disabled: Boolean(latest) || !changed.length || invalid || busy === id
            }, '保存更正'),
            h('button', {
              type: 'button',
              className: 'dsmp-btn dsmp-btn-secondary dsmp-btn-sm',
              disabled: busy === id,
              onClick: () => setEditing(null)
            }, '取消')
          )
        );
      }

      function renderFactDetailDrawer() {
        if (!factDetail) return null;
        const fact = factDetail.fact || {};
        const fid = factDetail.id;
        const isInvalid = Boolean(factDetail.invalidated);
        const curScore = factDetail.importance && factDetail.importance.score != null ? factDetail.importance.score : '—';
        const copyId = () => {
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(String(fid)).then(() => toastBus.ok('已复制事实 ID')).catch(() => toastBus.error('复制失败'));
          }
        };
        const askInvalidate = async () => {
          const ok = await confirmBus.ask({
            title: '作废这条长期事实？',
            message: fact.value || fact.text || fid,
            impact: '作废后该事实不再参与默认召回与事实卡注入；随时可在「已作废」筛选中一键恢复。',
            confirmLabel: '确认作废',
            danger: true
          });
          if (!ok) return;
          const res = await write({ action: 'fact', id: fid, op: 'invalidate', reason: '面板作废' });
          if (res) openFactDetail(fid);
        };
        const applyScore = async () => {
          const n = Number(scoreDraft);
          if (!Number.isFinite(n) || n < 1 || n > 100) {
            toastBus.warn('分数请输入 1–100 的数字');
            return;
          }
          const res = await write({ action: 'fact', id: fid, op: 'manual', tier: fact.tier || 'general', score: n });
          if (res) openFactDetail(fid);
        };
        const applyImportance = async () => {
          const I = Number(importanceDraft);
          if (!Number.isFinite(I) || I < 0 || I > 1) {
            toastBus.warn('重要度 I 请输入 0–1 之间的数字');
            return;
          }
          const res = await write({ action: 'review', id: fid, op: 'importance', I });
          if (res) openFactDetail(fid);
        };
        return h(UI.Drawer, {
          open: true,
          title: '事实详情',
          subtitle: `${fact.tier || '—'} · 分数 ${curScore}`,
          width: 480,
          onClose: () => setFactDetail(null),
          headerActions: h(UI.IconButton, { label: '复制事实 ID', onClick: copyId }, Icons.copy(16))
        },
          h('div', { className: 'dsmp-card' },
            h('div', { style: { fontSize: 14, fontWeight: 600, marginBottom: 6, overflowWrap: 'anywhere' } }, fact.value || fact.text || fid),
            fact.text && fact.text !== fact.value
              ? h('div', { style: { fontSize: 13, color: 'var(--dsmp-muted)', lineHeight: 1.6, marginBottom: 8 } }, fact.text)
              : null,
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 } },
              h(UI.Chip, { tone: 'accent' }, fact.tier || '—'),
              h(UI.Chip, { tone: isInvalid ? 'danger' : fact.expired ? 'warn' : 'ok' }, isInvalid ? '已作废' : fact.expired ? '旧事/过期' : (fact.status || '有效')),
              fact.reviewPinned ? h(UI.Chip, { tone: 'accent' }, '已固定') : null
            ),
            h(UI.KV, { label: 'ID', value: fid, mono: true, copyText: fid }),
            h(UI.KV, { label: '分数 / 重要度', value: `${curScore} / I=${fact.I != null ? fact.I : '—'}` }),
            h(UI.KV, { label: '主题 / 槽位', value: `${fact.topicTitle || fact.topicId || '—'} · ${fact.slotLabel || fact.slot || '—'}` }),
            h(UI.KV, { label: '来源 / 提及', value: `${fact.author || '—'} · 提到 ${fact.hits || 0} 次` }),
            h(UI.KV, { label: '有效期', value: fact.validUntil ? fmtTime(fact.validUntil) : '永久' }),
            h(UI.KV, { label: '上次提及', value: fact.lastMentionAt ? fmtTime(fact.lastMentionAt) : '暂无可核记录' }),
            h(UI.KV, { label: '上次召回', value: fact.lastInjectedAt ? fmtTime(fact.lastInjectedAt) : '暂无可核记录' }),
            h(UI.KV, { label: '上次复习', value: fact.lastReviewAt ? fmtTime(fact.lastReviewAt) : '暂无可核记录' })
          ),
          h(UI.Card, { title: '快捷操作' },
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 } },
              h('button', {
                type: 'button',
                className: 'dsmp-btn dsmp-btn-primary dsmp-btn-sm',
                disabled: Boolean(busy),
                onClick: () => { setFactDetail(null); openCorrection(fid); }
              }, '人工更正'),
              isInvalid
                ? h(UI.Button, {
                    size: 'sm',
                    variant: 'secondary',
                    disabled: busy === fid,
                    onClick: async () => { const res = await write({ action: 'fact', id: fid, op: 'reinstate' }); if (res) openFactDetail(fid); }
                  }, '恢复事实')
                : h(UI.Button, { size: 'sm', variant: 'danger', disabled: busy === fid, onClick: askInvalidate }, '作废事实'),
              h(UI.Button, {
                size: 'sm',
                variant: 'secondary',
                disabled: Boolean(busy),
                onClick: async () => {
                  const res = await write({ action: 'review', id: fid, op: 'pin', pinned: !fact.reviewPinned });
                  if (res) openFactDetail(fid);
                }
              }, fact.reviewPinned ? '取消固定' : '固定记忆'),
              h(UI.Button, {
                size: 'sm',
                variant: 'ghost',
                disabled: Boolean(busy),
                onClick: async () => { const res = await write({ action: 'fact', id: fid, op: 'reset' }); if (res) openFactDetail(fid); }
              }, '还原手动调节'),
              fact.status === 'merged' ? h(UI.Button, {
                size: 'sm',
                variant: 'ghost',
                disabled: Boolean(busy),
                onClick: async () => { const res = await write({ action: 'fact', id: fid, op: 'unmerge' }); if (res) openFactDetail(fid); }
              }, '拆开合并') : null,
              h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => loadFactHistory(fid) }, Icons.history(16), '查看修订链')
            ),
            h('div', { style: { display: 'grid', gap: 8 } },
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                h('span', { className: 'dsmp-field-label', style: { width: 72 } }, '调整档位'),
                h(UI.Select, {
                  'aria-label': '调整档位',
                  value: fact.tier || 'general',
                  onChange: async (e) => {
                    const tier = e.target.value;
                    if (tier) {
                      const res = await write({ action: 'fact', id: fid, op: 'manual', tier, score: Number(curScore) || 50 });
                      if (res) openFactDetail(fid);
                    }
                  }
                }, ...['hard', 'long', 'general', 'temp'].map((t) => h('option', { key: t, value: t }, t)))
              ),
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                h('span', { className: 'dsmp-field-label', style: { width: 72 } }, '调整分数'),
                h(UI.Input, {
                  type: 'number', min: 1, max: 100, style: { width: 96 },
                  'aria-label': '手动分数（1-100）',
                  value: scoreDraft,
                  onChange: (e) => setScoreDraft(e.target.value)
                }),
                h(UI.Button, { size: 'sm', variant: 'secondary', disabled: Boolean(busy), onClick: applyScore }, '应用分数')
              ),
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                h('span', { className: 'dsmp-field-label', style: { width: 72 } }, '重要度 I'),
                h(UI.Input, {
                  type: 'number', min: 0, max: 1, step: 0.05, style: { width: 96 },
                  'aria-label': '重要度 I（0-1）',
                  value: importanceDraft,
                  onChange: (e) => setImportanceDraft(e.target.value)
                }),
                h(UI.Button, { size: 'sm', variant: 'secondary', disabled: Boolean(busy), onClick: applyImportance }, '应用重要度')
              )
            )
          ),
          history && history.id === fid ? h(UI.Card, {
            title: `修订链（${history.items.length} 条）`,
            actions: h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => setHistory(null) }, '收起')
          },
            ...history.items.slice(-12).map((ev, i) => h('div', { key: i, className: 'dsmp-kv' },
              h('span', { className: 'dsmp-kv-label dsmp-mono' }, String(ev.at || '').slice(0, 16).replace('T', ' ')),
              h('span', { className: 'dsmp-kv-value' }, `${ev.ev || '?'} · ${String(ev.value || '').slice(0, 80)}${ev.reason ? `（${ev.reason}）` : ''}`)
            ))
          ) : null,
          factDetail.importance || factDetail.debug ? h('details', { className: 'dsmp-card' },
            h('summary', { style: { cursor: 'pointer', fontSize: 12, color: 'var(--dsmp-muted)' } }, '打分与调试明细'),
            factDetail.importance ? h('pre', { className: 'dsmp-mono', style: { whiteSpace: 'pre-wrap', margin: '8px 0 0' } }, JSON.stringify(factDetail.importance, null, 2)) : null,
            factDetail.debug ? h('pre', { className: 'dsmp-mono', style: { whiteSpace: 'pre-wrap', margin: '8px 0 0' } }, JSON.stringify(factDetail.debug, null, 2)) : null
          ) : null
        );
      }

      function renderFacts(d) {
        const rows = d.rows || [];
        if (!rows.length) {
          return h(UI.EmptyState, {
            title: '还没有长期事实',
            description: '在聊天中告诉她你的偏好、计划或约定后，抽取器或她主动写入的长期事实会集中展示在这里。',
            actionLabel: '查看记忆星图',
            onAction: () => switchView('graph')
          });
        }
        const grades = d.grades || {};
        const totalCount = d.count != null ? d.count : rows.length;
        const filters = [
          ['all', `全部 ${totalCount}`],
          ['core', `核心 ${grades.core || 0}`],
          ['important', `重要 ${grades.important || 0}`],
          ['normal', `一般 ${grades.normal || 0}`],
          ['expired', `旧事 ${d.expired || 0}`],
          ['invalidated', `已作废 ${d.invalidated || 0}`]
        ];
        const topicOptions = Array.from(new Set(rows.map((r) => r && (r.topicTitle || r.topicId)).filter(Boolean))).sort();
        const filtered = filterAndSortFacts(rows, {
          grade: factFilter,
          tier: factTierFilter,
          topic: factTopicFilter,
          query: factSearch,
          sort: factSort
        });
        const shown = filtered.slice(0, factLimit);
        const hasFilter = factFilter !== 'all' || factTierFilter !== 'all' || factTopicFilter !== 'all' || Boolean(factSearch);
        return h('div', { style: { display: 'grid', gap: 12 } },
          h('div', { className: 'dsmp-card', style: { padding: 12, display: 'grid', gap: 10 } },
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
              h(UI.Input, {
                style: { flex: '1 1 200px' },
                value: factSearchInput,
                placeholder: '搜索事实内容、主题、槽位或 ID（防抖 300ms）…',
                'aria-label': '搜索长期事实',
                onChange: (e) => { setFactSearchInput(e.target.value); setFactLimit(50); }
              }),
              h(UI.Select, {
                'aria-label': '按档位筛选',
                value: factTierFilter,
                onChange: (e) => { setFactTierFilter(e.target.value); setFactLimit(50); }
              },
                h('option', { value: 'all' }, '全部档位'),
                ...['hard', 'long', 'general', 'temp'].map((t) => h('option', { key: t, value: t }, t))
              ),
              h(UI.Select, {
                'aria-label': '按主题筛选',
                style: { maxWidth: 180 },
                value: factTopicFilter,
                onChange: (e) => { setFactTopicFilter(e.target.value); setFactLimit(50); }
              },
                h('option', { value: 'all' }, '全部主题'),
                ...topicOptions.map((t) => h('option', { key: t, value: t }, t))
              ),
              h(UI.Select, {
                'aria-label': '排序方式',
                value: factSort,
                onChange: (e) => setFactSort(e.target.value)
              },
                h('option', { value: 'score' }, '按分数高→低'),
                h('option', { value: 'recent' }, '按最近提及'),
                h('option', { value: 'hits' }, '按提及次数'),
                h('option', { value: 'name' }, '按名称排序')
              ),
              h(UI.Button, {
                size: 'sm',
                variant: 'secondary',
                active: factCompact,
                onClick: () => setFactCompact((v) => !v)
              }, factCompact ? '紧凑' : '舒适'),
              h(UI.Button, {
                size: 'sm',
                variant: 'ghost',
                active: factCols.topic,
                onClick: () => setFactCols((c) => ({ ...c, topic: !c.topic }))
              }, factCols.topic ? '列：主题（开）' : '列：主题（关）'),
              h(UI.Button, {
                size: 'sm',
                variant: 'ghost',
                active: factCols.meta,
                onClick: () => setFactCols((c) => ({ ...c, meta: !c.meta }))
              }, factCols.meta ? '列：提及（开）' : '列：提及（关）')
            ),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
              ...filters.map(([key, label]) => h('button', {
                key,
                type: 'button',
                className: ['dsmp-btn', 'dsmp-btn-sm', factFilter === key ? 'dsmp-btn-primary' : 'dsmp-btn-ghost'].join(' '),
                onClick: () => { setFactFilter(key); setFactLimit(50); }
              }, label)),
              hasFilter ? h(UI.Button, {
                size: 'sm',
                variant: 'ghost',
                onClick: () => { setFactFilter('all'); setFactTierFilter('all'); setFactTopicFilter('all'); setFactSearchInput(''); setFactSearch(''); }
              }, '重置筛选') : null,
              h('span', { className: 'dsmp-mem-hint', style: { marginLeft: 'auto' } }, `匹配 ${filtered.length} / ${totalCount} 条（点击行查看详情抽屉）`)
            )
          ),
          shown.length
            ? h('div', { className: ['dsmp-fact-list', factCompact ? 'is-compact' : ''].filter(Boolean).join(' ') },
                ...shown.map((row) => h('div', {
                  key: row.id,
                  className: ['dsmp-fact-item', factDetail && factDetail.id === row.id ? 'is-selected' : ''].filter(Boolean).join(' '),
                  onClick: () => openFactDetail(row.id)
                },
                  h('span', {
                    className: 'dsmp-score-pill',
                    style: { background: row.gradeColor || '#8a8f98' },
                    title: `${row.gradeLabel || ''} · ${row.tier || '—'}`
                  }, String(Math.round(Number(row.score) || 0))),
                  h('div', { className: 'dsmp-fact-main' },
                    h('div', { className: 'dsmp-fact-title' }, (row.lastRewriteAt && row.text) || row.value || row.text || row.id),
                    h('div', { className: 'dsmp-fact-meta' },
                      h('span', { className: 'dsmp-chip dsmp-chip-neutral' }, row.tier || '—'),
                      factCols.topic ? h('span', { className: 'dsmp-fact-col-topic' }, `${row.topicTitle || row.topicId || '未归类'} · ${row.slotLabel || row.slot || '—'} · ${row.author || '—'}`) : null,
                      factCols.meta ? h('span', { className: 'dsmp-fact-col-meta' }, `提到 ${row.hits || 0} 次 · 最近 ${row.ageDays || 0} 天${row.at ? ` · ${String(row.at).slice(0, 10)}` : ''}`) : null,
                      row.expired ? h('span', { className: 'dsmp-chip dsmp-chip-warn' }, '已过期') : null,
                      row.invalidated ? h('span', { className: 'dsmp-chip dsmp-chip-danger' }, '已作废') : null
                    )
                  ),
                  h('div', {
                    className: 'dsmp-fact-actions',
                    onClick: (ev) => ev.stopPropagation()
                  },
                    h('button', {
                      type: 'button',
                      className: 'dsmp-btn dsmp-btn-secondary dsmp-btn-sm',
                      disabled: Boolean(busy),
                      onClick: () => openCorrection(row.id)
                    }, '人工更正'),
                    h('button', {
                      type: 'button',
                      className: 'dsmp-btn dsmp-btn-ghost dsmp-btn-sm',
                      onClick: () => openFactDetail(row.id)
                    }, '详情'),
                    row.invalidated
                      ? h('button', {
                          type: 'button',
                          className: 'dsmp-btn dsmp-btn-secondary dsmp-btn-sm',
                          disabled: busy === row.id,
                          onClick: () => write({ action: 'fact', id: row.id, op: 'reinstate' })
                        }, '恢复')
                      : h('button', {
                          type: 'button',
                          className: 'dsmp-btn dsmp-btn-danger dsmp-btn-sm',
                          disabled: busy === row.id,
                          onClick: async () => {
                            const ok = await confirmBus.ask({
                              title: '作废这条长期事实？',
                              message: row.value || row.text || row.id,
                              impact: '作废后不再参与默认召回与事实卡注入；可在「已作废」列表随时恢复。',
                              confirmLabel: '确认作废',
                              danger: true
                            });
                            if (ok) write({ action: 'fact', id: row.id, op: 'invalidate', reason: '面板作废' });
                          }
                        }, '作废')
                  )
                ))
              )
            : h(UI.EmptyState, {
                title: '没有符合筛选条件的事实',
                description: '尝试清空搜索关键词或放宽档位、主题筛选条件。',
                actionLabel: '重置筛选',
                onAction: () => { setFactFilter('all'); setFactTierFilter('all'); setFactTopicFilter('all'); setFactSearchInput(''); setFactSearch(''); }
              }),
          filtered.length > shown.length
            ? h('div', { style: { display: 'flex', justifyContent: 'center' } },
                h(UI.Button, { variant: 'secondary', size: 'sm', onClick: () => setFactLimit(factLimit + 50) },
                  `加载更多（还有 ${filtered.length - shown.length} 条）`)
              )
            : null
        );
      }

      function renderReview(d) {
        const daily = d.daily || {};
        const tabs = [['conflicts', '冲突待确认', daily.conflicts?.length || 0],
          ['suggestions', '改写建议', daily.suggestions?.length || 0], ['nightly', '夜间补记与应用', daily.nightly?.length || 0], ['legacy', '复习记录', null]];
        const nav = h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 } },
          ...tabs.map(([id, title, count]) => h('button', { key: id, type: 'button',
            'aria-pressed': reviewTab === id, style: reviewTab === id ? styles.linkBtnOn : styles.linkBtn,
            onClick: () => setReviewTab(id) }, title + (count === null ? '' : ' ' + count))));
        if (reviewTab === 'nightly') return h('div', null, nav,
          daily.nightly?.length ? daily.nightly.map(row => h('article', { key: row.id, style: styles.factRow },
            h('strong', null, row.value || row.before?.value || ''),
            h('div', { style: styles.dim }, [row.targetDay, row.undone ? '已撤销' : row.applied ? '已写入' : '预演'].join(' · ')),
            row.after?.text ? h('div', null, row.after.text) : null,
            ...(row.evidence || []).map(item => h('blockquote', { key: item.id }, `${item.side === 'owner' ? '你' : '助手'}：${item.quote}`)),
            row.applied && !row.undone ? h('button', { type: 'button', style: styles.linkBtn, disabled: Boolean(busy),
              onClick: () => write({ action: 'nightly-undo', proposalId: row.id }) }, '撤销这次写入') : null
          )) : h('div', { style: styles.empty }, '还没有夜间补记或应用记录。'));
        if (reviewTab !== 'legacy') {
          const conflicts = reviewTab === 'conflicts';
          const items = (conflicts ? daily.conflicts : daily.suggestions) || [];
          return h('div', null, nav,
            conflicts && daily.adjudicated ? h('div', { style: styles.dim }, '已裁决 ' + daily.adjudicated + ' 项') : null,
            items.length ? items.map((row) => h('article', { key: row.factId, style: styles.factRow },
              h('div', { style: { fontWeight: 600, overflowWrap: 'anywhere' } }, row.before?.value || row.factId),
              row.before?.text && row.before.text !== row.before.value ? h('div', null, row.before.text) : null,
              h('div', { style: styles.dim }, [row.origin === 'history' ? '历史整理' : '日终复习', row.targetDay,
                conflicts && row.occurrences > 1 ? row.occurrences + ' 批次' : '', row.reason].filter(Boolean).join(' · ')),
              !conflicts && row.after?.text ? h('div', null, '建议 · ' + row.after.text) : null,
              row.evidence?.length ? h('details', { open: row.evidence.length === 1, style: { marginTop: 6 } },
                h('summary', null, '发言证据（' + row.evidence.length + '）'),
                ...row.evidence.map((item) => h('div', { key: item.id, style: { marginTop: 5 } },
                  h('blockquote', { style: { margin: '2px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, item.quote),
                  h('div', { style: styles.dim, title: item.file ? item.file + ':' + item.line : undefined },
                    [item.side === 'owner' ? '你' : '助手', new Date(item.at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
                      item.itemId ? '消息 ' + item.itemId : '记录第 ' + item.line + ' 行'].join(' · '))))) : null,
              conflicts ? h('button', { type: 'button', style: { ...styles.linkBtnOn, marginTop: 7 },
                disabled: Boolean(busy), onClick: () => openCorrection(row.factId, row) }, '人工更正') : null
            )) : h('div', { style: styles.empty }, conflicts ? '没有待确认的冲突。' : '没有待查看的改写建议。'));
        }
        const labels = { rewrite: '重写', weaken: '未召回降权', mention: '语义提及', 'pending-conflict': '事实冲突待确认',
          'no-evidence': '缺少证据', 'mention-uncertain': '提及不确定', 'rewrite-unverified': '重写证据未通过',
          'equivalence-uncertain': '表述等价未通过', 'mention-unavailable': '提及模型不可用', 'rewrite-unavailable': '重写模型不可用',
          'equivalence-unavailable': '核验模型不可用', 'item-failed': '单条失败，已跳过' };
        const tracking = d.tracking?.days
          ? `有效召回观测 ${d.tracking.days} 天 · 最近 ${d.tracking.through}`
          : '尚无有效召回观测';
        return h('div', null, nav, h('div', { style: styles.dim }, tracking), ...(d.rows || []).map((row, index) => h('div', { style: styles.factRow, key: row.reviewId || `${row.at}-${index}` },
          h('div', null, `${row.mode === 'shadow' ? '预演 · ' : ''}${labels[row.action] || row.action}${row.undone ? ' · 已撤销' : ''}`),
          h('div', { style: styles.dim }, [row.at ? new Date(row.at).toLocaleString() : '', row.id, row.before ? `I ${row.before.I} → ${row.after.I}` : ''].filter(Boolean).join(' · ')),
          row.before?.text !== row.after?.text ? h('div', { style: styles.dim }, `${row.before?.text || '—'} → ${row.after?.text || '—'}`) : null,
          row.proposal ? h('div', null, row.proposal) : null,
          row.phase ? h('div', { style: styles.dim }, ({ evidence: '取证', generation: '生成', equivalence: '核验', commit: '保存', weaken: '降权', 'rewrite-batch': '复习批次' })[row.phase] || row.phase) : null,
          row.evidence?.turn ? h('div', { style: styles.dim }, `证据来自聊天窗口第 ${row.evidence.turn} 轮`) : null,
          row.mode === 'write' && !row.undone && row.reviewId
            ? h('button', { style: styles.linkBtn, disabled: busy === row.id,
              onClick: () => write({ action: 'review', op: 'undo', id: row.id, reviewId: row.reviewId }) }, '撤销这次变更')
            : null
        )));
      }

      function renderDisputes(d) {
        const rows = d.items || [];
        if (!rows.length) {
          return h(UI.EmptyState, {
            title: '没有待裁决的冲突',
            description: '当「她主动写下的记忆」与「后台抽取器补充的结果」在同一个槽位出现不同值时，系统不会自动覆盖，而是留在这里由你裁决。',
            actionLabel: '查看长期事实',
            onAction: () => switchView('facts')
          });
        }
        return h('div', { style: { display: 'grid', gap: 12 } },
          h(UI.Banner, { tone: 'info' }, `当前共 ${d.pending ?? rows.length} 条待裁决。原则：她写的优先，抽取器只做补充。`),
          ...rows.map((row) => {
            const merging = Object.hasOwn(mergeDrafts, row.id);
            const mergeVal = mergeDrafts[row.id] ?? String(row.value || row.selfValue || '');
            return h('article', { key: row.id, className: 'dsmp-card', style: { display: 'grid', gap: 10 } },
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                h(UI.Chip, { tone: 'accent' }, row.slot || '未标槽位'),
                h(UI.Chip, { tone: 'neutral' }, row.topicId || '未归类'),
                row.createdAt ? h('span', { className: 'dsmp-mem-hint', style: { marginLeft: 'auto' } }, String(row.createdAt).slice(0, 10)) : null
              ),
              h('div', { className: 'dsmp-diff-grid' },
                h('div', { className: 'dsmp-diff-box is-self' },
                  h('div', { className: 'dsmp-diff-label' }, '她写的（当前优先）'),
                  h('div', { className: 'dsmp-diff-val' }, row.selfValue || '—')
                ),
                h('div', { className: 'dsmp-diff-box is-extract' },
                  h('div', { className: 'dsmp-diff-label' }, '抽取器补充'),
                  h('div', { className: 'dsmp-diff-val' }, row.value || '—')
                )
              ),
              row.quote ? h('blockquote', { className: 'dsmp-quote' }, `引文：${row.quote}`) : null,
              merging ? h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                h(UI.Input, {
                  style: { flex: '1 1 240px' },
                  value: mergeVal,
                  placeholder: '输入合并后的最终内容…',
                  'aria-label': '合并内容',
                  onChange: (e) => setMergeDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))
                }),
                h(UI.Button, {
                  size: 'sm',
                  variant: 'primary',
                  disabled: busy === row.id || !String(mergeVal).trim(),
                  onClick: async () => {
                    const out = await write({ action: 'dispute', id: row.id, decision: 'merge', value: String(mergeVal).trim() });
                    if (out) setMergeDrafts((prev) => { const next = { ...prev }; delete next[row.id]; return next; });
                  }
                }, '保存合并'),
                h(UI.Button, {
                  size: 'sm',
                  variant: 'ghost',
                  onClick: () => setMergeDrafts((prev) => { const next = { ...prev }; delete next[row.id]; return next; })
                }, '取消')
              ) : null,
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                h(UI.Button, { size: 'sm', variant: 'primary', disabled: busy === row.id,
                  onClick: () => write({ action: 'dispute', id: row.id, decision: 'keep_self' }) }, '保留她的'),
                h(UI.Button, { size: 'sm', variant: 'secondary', disabled: busy === row.id,
                  onClick: () => write({ action: 'dispute', id: row.id, decision: 'use_extract' }) }, '采用补充'),
                h(UI.Button, { size: 'sm', variant: 'secondary', disabled: busy === row.id,
                  onClick: () => setMergeDrafts((prev) => ({ ...prev, [row.id]: String(row.value || row.selfValue || '') })) }, '合并编辑'),
                h(UI.Button, { size: 'sm', variant: 'danger', disabled: busy === row.id,
                  onClick: () => write({ action: 'dispute', id: row.id, decision: 'dismiss' }) }, '忽略')
              )
            );
          })
        );
      }

      function renderMonthly(d) {
        const index = d.index || {};
        if (!d.text) {
          return h(UI.EmptyState, {
            title: '还没有月摘要',
            description: '日终维护会自动生成月摘要（最多 700 字），作为轮转交接的第四层，只在轮转时注入。如果长期事实都超过 30 天，也可能是近期没有新事件。',
            actionLabel: '查看运行概览',
            onAction: () => switchView('overview')
          });
        }
        const copyMonthly = () => {
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(d.text).then(() => toastBus.ok('已复制月摘要')).catch(() => toastBus.error('复制失败'));
          }
        };
        return h(UI.Card, {
          title: `月摘要（${index.month || 'rolling'}）`,
          subtitle: `${d.chars} 字 · ${index.facts || 0} 条${index.updatedAt ? ` · 更新 ${String(index.updatedAt).slice(0, 16).replace('T', ' ')}` : ''}`,
          actions: h(UI.Button, { size: 'sm', variant: 'secondary', onClick: copyMonthly }, Icons.copy(16), '复制')
        },
          h('pre', { className: 'dsmp-mono', style: { whiteSpace: 'pre-wrap', margin: 0, lineHeight: 1.7 } }, d.text),
          h('div', { className: 'dsmp-mem-hint', style: { marginTop: 10 } }, '这是轮转交接里的第四层，只在轮转时注入，平时不进上下文。')
        );
      }

      function renderClaims(d) {
        const rows = d.rows || [];
        if (!rows.length) {
          return h(UI.EmptyState, {
            title: '没有待确认的纠正候选',
            description: '当对话中出现可能需要更新旧记忆、但系统尚不能 100% 确定的候选事实时，会先落在这里等待你确认或驳回。',
            actionLabel: '查看待裁决',
            onAction: () => switchView('disputes'),
            secondaryLabel: '查看长期事实',
            onSecondary: () => switchView('facts')
          });
        }
        const validSel = selectedClaims.filter((id) => rows.some((r) => r.id === id));
        const allChecked = rows.length > 0 && validSel.length === rows.length;
        const toggleOne = (id) => setSelectedClaims((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
        const toggleAll = () => setSelectedClaims(allChecked ? [] : rows.map((r) => r.id));
        const runBatch = async (decision) => {
          if (!validSel.length) return;
          const ok = await confirmBus.ask({
            title: decision === 'accept' ? `批量确认 ${validSel.length} 条候选？` : `批量驳回 ${validSel.length} 条候选？`,
            message: decision === 'accept' ? '选中候选将依次写入长期事实库。' : '选中候选将被标记为驳回，不会写入事实库。',
            confirmLabel: decision === 'accept' ? '批量确认' : '批量驳回',
            danger: decision !== 'accept'
          });
          if (!ok) return;
          for (const id of validSel) {
            const row = rows.find((r) => r.id === id);
            if (!row) continue;
            if (decision === 'accept') await write({ action: 'claims', id, value: row.suggestedValue || undefined });
            else await write({ action: 'claims', id, decision: 'reject', reason: '面板批量驳回' });
          }
          setSelectedClaims([]);
        };
        return h('div', { style: { display: 'grid', gap: 12 } },
          h('div', { className: 'dsmp-card', style: { padding: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
            h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 } },
              h('input', { type: 'checkbox', checked: allChecked, onChange: toggleAll }),
              `全选（待确认 ${d.count ?? rows.length} 条）`
            ),
            h('span', { style: { flex: '1 1 auto' } }),
            h(UI.Button, { size: 'sm', variant: 'primary', disabled: !validSel.length || Boolean(busy), onClick: () => runBatch('accept') }, `批量确认 (${validSel.length})`),
            h(UI.Button, { size: 'sm', variant: 'danger', disabled: !validSel.length || Boolean(busy), onClick: () => runBatch('reject') }, `批量驳回 (${validSel.length})`)
          ),
          ...rows.map((row) => h('article', { key: row.id, className: 'dsmp-card', style: { display: 'grid', gap: 8 } },
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'flex-start' } },
              h('input', {
                type: 'checkbox',
                checked: validSel.includes(row.id),
                'aria-label': `选择候选 ${row.suggestedValue || row.quote || row.id}`,
                onChange: () => toggleOne(row.id),
                style: { marginTop: 3 }
              }),
              h('div', { style: { flex: 1, minWidth: 0, display: 'grid', gap: 4 } },
                h('div', { style: { fontWeight: 600 } }, row.kind === 'extraction' ? `建议事实：${row.suggestedValue}` : row.quote || row.suggestedValue || row.id),
                row.kind === 'extraction' && row.quote ? h('blockquote', { className: 'dsmp-quote' }, `原话：${row.quote}`) : null,
                h('div', { className: 'dsmp-mem-hint' },
                  `${row.topicName || row.topicId || '—'} · ${row.slot || '—'}${row.program ? ` · ${row.program}` : ''}${row.at ? ` · ${String(row.at).slice(0, 10)}` : ''}`
                )
              )
            ),
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
              h(UI.Button, { size: 'sm', variant: 'primary', disabled: busy === row.id,
                onClick: () => write({ action: 'claims', id: row.id, value: row.suggestedValue || undefined }) }, '确认写入'),
              h(UI.Button, { size: 'sm', variant: 'danger', disabled: busy === row.id,
                onClick: () => write({ action: 'claims', id: row.id, decision: 'reject', reason: '面板驳回' }) }, '驳回')
            )
          ))
        );
      }

      function renderActivation(d) {
        const cfg = d.config || {};
        const keys = ['enabled', 'emit', 'rankInInject', 'recordRetrieved', 'toneResidue', 'toneSummary', 'matchTokens'];
        return h('div', null,
          h('div', { style: styles.dim }, `文件：${d.file || '（未创建）'}`),
          h('div', { style: styles.card },
            ...keys.map((key) => h('div', { key, style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0' } },
              h('span', null, key),
              h('button', {
                style: cfg[key] ? styles.linkBtnOn : styles.linkBtn,
                disabled: busy === 'activation',
                onClick: () => write({ action: 'activation', [key]: !cfg[key] })
              }, cfg[key] ? '开' : '关')
            )),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0 2px', flexWrap: 'wrap' } },
              h('span', { style: { flex: '0 0 auto' } }, 'salienceFloor'),
              h('input', {
                style: { ...styles.input, width: 92 },
                type: 'number',
                min: 0,
                max: 100,
                value: floorDraft === '' ? String(cfg.salienceFloor || 0) : floorDraft,
                onChange: (e) => setFloorDraft(e.target.value)
              }),
              h('button', {
                style: styles.linkBtnOn,
                disabled: busy === 'activation',
                onClick: () => {
                  const n = Number(floorDraft === '' ? (cfg.salienceFloor || 0) : floorDraft);
                  write({ action: 'activation', salienceFloor: Number.isFinite(n) ? n : 0 });
                  setFloorDraft('');
                }
              }, '保存'),
              h('span', { style: styles.dim }, '激活阈值；0 表示不启用')
            )
          ),
          h('div', { style: { ...styles.dim, marginTop: 6 } }, '这些开关影响注入与排序；改动立即落盘，引擎按 mtime 热读。')
        );
      }

      function renderTopics(d) {
        if (!d.rows || !d.rows.length) return h('div', { style: styles.empty }, '还没有主题。');
        const byId = new Map(d.rows.map((row) => [row.id, row]));
        const ordered = [];
        const seen = new Set();
        function visit(row, depth) {
          if (seen.has(row.id)) return;
          seen.add(row.id);
          ordered.push({ row, depth });
          d.rows.filter((child) => child.parent === row.id).forEach((child) => visit(child, depth + 1));
        }
        d.rows.filter((row) => !row.parent || !byId.has(row.parent)).forEach((row) => visit(row, 0));
        d.rows.forEach((row) => visit(row, 0));
        const itemView = (item, index) => h('div', {
          key: item.id || String(index), style: { ...styles.dim, marginLeft: 10, marginTop: 2 }
        }, `${item.value}${item.expired ? ' · 旧事' : ''}${item.invalidated ? ' · 已作废' : ''} · ${item.author}`);
        return h('div', null,
          h('div', { style: { ...styles.dim, marginBottom: 8 } },
            `${d.count} 个主题 · 未归类或主题缺失 ${d.orphans || 0} 条（当前 ${d.orphanCounts?.active || 0}）· 数量为本主题直属事实`),
          ...ordered.map(({ row, depth }) => h('div', { key: row.id, style: { ...styles.card, marginLeft: Math.min(depth, 4) * 16 } },
            h('div', { style: { fontSize: 14, fontWeight: 600 } },
              `${row.title} · 当前 ${row.counts?.active ?? row.facts} · 旧事 ${row.counts?.expired || 0} · 作废 ${row.counts?.invalidated || 0}${row.counts?.other ? ` · 其他 ${row.counts.other}` : ''}`),
            row.parent ? h('div', { style: styles.dim }, `父主题：${row.parentTitle || row.parent}`) : null,
            ...(row.slots || []).map((slot) => {
              const items = slot.allItems || slot.items || [];
              const active = items.filter((item) => (item.status || 'active') === 'active' && !item.expired);
              const history = items.filter((item) => (item.status || 'active') !== 'active' || item.expired);
              return h('div', { key: slot.slot || '-', style: { marginTop: 7 } },
                h('div', { style: { fontSize: 12, fontWeight: 600 } }, `${slot.label}（当前 ${active.length}）`),
                ...active.slice(0, 3).map(itemView),
                active.length > 3 ? h('details', { style: { marginLeft: 10 } },
                  h('summary', null, `展开其余 ${active.length - 3} 条`), ...active.slice(3).map(itemView)) : null,
                history.length ? h('details', { style: { marginLeft: 10 } },
                  h('summary', null, `旧事、作废及其他 ${history.length} 条`), ...history.map(itemView)) : null
              );
            })
          ))
        );
      }

      function renderWindow(d) {
        const focused = !!(windowFocus && String(d.sessionId || '') === windowFocus.sessionId);
        const range = focused ? `第 ${windowFocus.from || '…'}–${windowFocus.to || '…'} 轮` : '';
        const reset = focused
          ? h('button', { style: styles.linkBtn, onClick: () => setWindowFocus(null) }, '看最近')
          : null;
        if (!d.turns || !d.turns.length) {
          return h('div', null,
            focused ? h('div', { style: styles.card },
              h('div', { style: styles.dim }, `这段情境（${range}）在窗口账本里没有可展开的记录。`), reset)
              : null,
            h('div', { style: styles.empty }, '这个会话还没有窗口记录。')
          );
        }
        return h('div', null,
          focused ? h('div', { style: { ...styles.dim, marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
            h('span', null, `正在看情境段：${range}（命中 ${d.matched} 轮）`), reset) : null,
          d.sourceState === 'summary-only' ? h('div', { style: styles.dim }, '没有可核实的双方发言。') : null,
          d.missingTurns?.length ? h('div', { style: styles.dim }, `缺少 ${d.missingTurns.length} 轮原文，显示其余可回查的轮次。`) : null,
          h('div', { style: { display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap', alignItems: 'center' } },
            h(UI.Select, {
              style: { minWidth: 220 },
              'aria-label': '选择窗口会话',
              value: windowFocus ? windowFocus.sessionId : '',
              onChange: (e) => {
                const sid = e.target.value;
                setWindowFocus(sid ? { sessionId: sid, from: 0, to: 0 } : null);
              }
            },
              h('option', { value: '' }, '最近一轮所在的会话'),
              ...windowSessions.map((s) => h('option', { key: s.sessionId, value: s.sessionId },
                `${String(s.sessionId).replace(/^session-/, '').slice(0, 8)} · ${s.key || '—'} · ${s.turns} 轮`))
            ),
            props.onOpenHistory ? h(UI.Button, { size: 'sm', variant: 'ghost', onClick: props.onOpenHistory }, Icons.history(16), '去看聊天历史抽屉') : null
          ),
          h('div', { style: styles.dim }, `会话 ${String(d.sessionId || '').replace(/^session-/, '').slice(0, 8) || '—'} · ${d.total} 轮（显示 ${d.turns.length} 轮）`),
          ...(d.episodeId ? d.turns : d.turns.slice().reverse()).map((turn) => h('div', { key: turn.turn, style: styles.card },
            h('div', { style: styles.dim }, `#${turn.turn} · ${String(turn.at).slice(0, 16).replace('T', ' ')} · ${turn.model || '—'}`),
            h('div', { style: { marginTop: 4 } }, h('strong', null, '主人：'), turn.owner || '（无原文）'),
            turn.spoken ? h('div', { style: { marginTop: 4 } }, h('strong', null, '她说：'), turn.spoken) : null,
            turn.thought ? h('div', { style: { ...styles.dim, marginTop: 4 } }, `当时的想法：${turn.thought.slice(0, 160)}`) : null,
            turn.feels && turn.feels.length
              ? h('div', { style: { ...styles.dim, marginTop: 4 } }, `语气：${turn.feels.map((f) => f.text).filter(Boolean).join('；')}`)
              : null,
            turn.blocks ? h('div', { style: styles.dim }, `窗口块 ${turn.blocks}`) : null,
            turn.mediaRefs && turn.mediaRefs.length
              ? h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 } },
                ...turn.mediaRefs.map((m) => h('img', {
                  key: m.sha1,
                  src: `/api/dsmp/media/file?sha1=${m.sha1}&kind=${m.kind || 'image'}`,
                  title: m.alt || '',
                  alt: m.alt || '',
                  style: { width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: `1px solid ${colors.border}` }
                })))
              : null
          ))
        );
      }

      function renderEpisodes(d) {
        if (!d.episodes || !d.episodes.length) return h('div', { style: styles.empty }, '还没有情境段。');
        return h('div', null,
          ...d.episodes.map((row) => {
            const range = Array.isArray(row.turns) ? `${row.turns[0]}–${row.turns[1]} 轮` : `${row.turns || 0} 轮`;
            const heading = row.title || row.day || String(row.at).slice(0, 10);
            return h('div', { key: row.id, style: styles.card },
              h('div', { style: { fontSize: 13, fontWeight: 600 } }, heading),
              h('div', { style: styles.dim }, `${row.day || String(row.at).slice(0, 10)} · ${range}${row.summarized === false ? ' · 未摘要' : ''}`),
              h('div', { style: { marginTop: 4 } }, row.scene || row.summary || '（未摘要）'),
              row.topics && row.topics.length ? h('div', { style: styles.dim }, `主题：${row.topics.join('、')}`) : null,
              row.facts ? h('div', { style: styles.dim }, `抽取 ${row.facts} 条事实`) : null,
              row.sessionId && Array.isArray(row.turns) && row.turns[0]
                ? h('div', { style: { marginTop: 6 } },
                  h('button', {
                    style: styles.linkBtnOn,
                    onClick: () => {
                      setWindowFocus({ episodeId: row.id, sessionId: row.sessionId, from: row.turns[0], to: row.turns[1] });
                      setView('window');
                    }
                  }, '展开原文'))
                : null
            );
          })
        );
      }

      function renderUsage(d) {
        const totals = d.totals || {};
        const kinds = d.byKind || [];
        const kindOf = (name) => kinds.find((row) => row.kind === name) || { calls: 0, cost: 0, tokens: 0 };
        const KIND_LABEL = { owner: '主人触发', wake: '唤醒/派生', unknown: '未知/旧记录', setup: '初始化' };
        const KIND_ORDER = ['owner', 'wake', 'unknown', 'setup'];
        const scopes = d.scopes || [];
        const sessions = d.bySession || [];
        const byDay = d.byDay || [];
        const maxDayCost = byDay.reduce((m, r) => Math.max(m, Number(r.cost) || 0), 0) || 1;
        const chartDays = byDay.slice(0, 21).reverse();

        return h('div', { style: { display: 'grid', gap: 12 } },
          h(UI.Card, {
            title: '模型消费账单（Token）',
            subtitle: `价目表 ${d.priceVersion || '—'} · 仅统计 k=turn 逐轮采样（k=base 基线 ${fmtNumber(d.baselineRows || 0)} 行不计费）`,
            actions: props.onOpenQq
              ? h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => props.onOpenQq('usage') }, Icons.external(16), '查看 QQ 侧用量账单')
              : null
          },
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
              h(UI.Select, { 'aria-label': '统计天数', value: billDays, onChange: (e) => setBillDays(Number(e.target.value)) },
                ...[7, 14, 30, 90].map((n) => h('option', { key: n, value: n }, `最近 ${n} 天`))),
              h(UI.Select, { 'aria-label': '会话范围', style: { maxWidth: 220 }, value: billScope, onChange: (e) => setBillScope(e.target.value) },
                h('option', { value: 'all' }, '全部会话范围'),
                ...scopes.map((row) => h('option', { key: row.key, value: row.key }, `${row.key}（${row.calls} 次）`))),
              h(UI.Select, { 'aria-label': '会话筛选', style: { maxWidth: 200 }, value: billSession, onChange: (e) => setBillSession(e.target.value) },
                h('option', { value: 'all' }, '全部会话 id'),
                ...sessions.map((row) => h('option', { key: row.sessionId, value: row.sessionId }, `${String(row.sessionId).slice(0, 18)}（${row.calls}）`))),
              h(UI.Select, { 'aria-label': '轮次类型', value: billTurn, onChange: (e) => setBillTurn(e.target.value) },
                h('option', { value: 'all' }, '全部轮次类型'),
                ...KIND_ORDER.map((kind) => h('option', { key: kind, value: kind }, KIND_LABEL[kind]))),
              h(UI.Button, { size: 'sm', variant: 'primary', onClick: () => load('usage', applied) }, Icons.refresh(16), '刷新')
            )
          ),
          h('div', { className: 'dsmp-stat-grid' },
            ...KIND_ORDER.map((kind) => {
              const row = kindOf(kind);
              return h(UI.Stat, { key: kind, label: KIND_LABEL[kind], value: fmtMoney(row.cost), hint: `${fmtNumber(row.calls)} 次 · ${fmtNumber(row.tokens)} tokens` });
            })
          ),
          h(UI.Card, { title: '总计' },
            h('div', { className: 'dsmp-stat-grid' },
              h(UI.Stat, { label: '总花费', value: fmtMoney(totals.cost) }),
              h(UI.Stat, { label: '调用次数', value: fmtNumber(totals.calls) }),
              h(UI.Stat, { label: '总 Tokens', value: fmtNumber(totals.tokens) }),
              h(UI.Stat, { label: '输入 Tokens', value: fmtNumber((totals.cacheHit || 0) + (totals.cacheMiss || 0) + (totals.cacheWrite || 0)) }),
              h(UI.Stat, { label: '缓存命中率', value: fmtPercent(totals.hitRate) }),
              h(UI.Stat, { label: '输出 Tokens', value: fmtNumber(totals.output) })
            )
          ),
          chartDays.length ? h(UI.Card, { title: '每日花费趋势', subtitle: `近 ${chartDays.length} 天（峰值 ${fmtMoney(maxDayCost)}）` },
            h('svg', {
              viewBox: `0 0 ${Math.max(240, chartDays.length * 28)} 110`,
              style: { width: '100%', height: 116, display: 'block' },
              role: 'img',
              'aria-label': '每日花费趋势柱状图'
            },
              ...chartDays.map((row, idx) => {
                const bh = Math.max(4, Math.round(((Number(row.cost) || 0) / maxDayCost) * 76));
                const x = idx * 28 + 6;
                const y = 84 - bh;
                return h('g', { key: row.day || idx },
                  h('title', null, `${row.day}: ${fmtMoney(row.cost)} (${fmtNumber(row.calls)} 次)`),
                  h('rect', { x, y, width: 18, height: bh, rx: 4, fill: 'var(--dsmp-accent)', opacity: 0.85 }),
                  idx % Math.max(1, Math.ceil(chartDays.length / 7)) === 0
                    ? h('text', { x: x + 9, y: 102, textAnchor: 'middle', fill: 'var(--dsmp-muted)', fontSize: 9 }, String(row.day || '').slice(5))
                    : null
                );
              })
            )
          ) : null,
          h(UI.Card, { title: '按天明细', subtitle: '金额按模型与峰谷时刻现算' },
            h(UI.Table, {
              columns: [
                { key: 'day', label: '日期' },
                { key: 'calls', label: '调用', align: 'right' },
                { key: 'input', label: '输入', align: 'right' },
                { key: 'cacheHit', label: '缓存命中', align: 'right' },
                { key: 'output', label: '输出', align: 'right' },
                { key: 'cost', label: '花费', align: 'right' }
              ],
              rows: byDay.map((row) => ({
                _key: row.day,
                day: row.day,
                calls: fmtNumber(row.calls),
                input: fmtNumber((row.cacheHit || 0) + (row.cacheMiss || 0) + (row.cacheWrite || 0)),
                cacheHit: fmtNumber(row.cacheHit),
                output: fmtNumber(row.output),
                cost: fmtMoney(row.cost)
              })),
              emptyText: '所选时间范围内无按天记录'
            })
          ),
          h(UI.Card, { title: '按会话明细' },
            h(UI.Table, {
              columns: [
                { key: 'sid', label: '会话 ID' },
                { key: 'calls', label: '调用', align: 'right' },
                { key: 'tokens', label: 'Tokens', align: 'right' },
                { key: 'owner', label: '主人触发', align: 'right' },
                { key: 'wake', label: '唤醒', align: 'right' },
                { key: 'unknown', label: '未知', align: 'right' },
                { key: 'cost', label: '花费', align: 'right' }
              ],
              rows: sessions.map((row) => ({
                _key: row.sessionId,
                sid: h('span', { className: 'dsmp-mono' }, String(row.sessionId)),
                calls: fmtNumber(row.calls),
                tokens: fmtNumber(row.tokens),
                owner: fmtMoney(row.ownerCost),
                wake: fmtMoney(row.wakeCost),
                unknown: fmtMoney(row.unknownCost),
                cost: fmtMoney(row.cost)
              })),
              emptyText: '所选范围内无会话账单'
            })
          ),
          h(UI.Card, { title: '按模型明细' },
            h(UI.Table, {
              columns: [
                { key: 'model', label: '模型' },
                { key: 'calls', label: '调用', align: 'right' },
                { key: 'tokens', label: 'Tokens', align: 'right' },
                { key: 'cost', label: '花费', align: 'right' }
              ],
              rows: (d.byModel || []).map((row) => ({
                _key: row.model,
                model: row.model,
                calls: fmtNumber(row.calls),
                tokens: fmtNumber(row.tokens),
                cost: fmtMoney(row.cost)
              })),
              emptyText: '暂无模型明细'
            })
          ),
          h(UI.Card, { title: '记忆侧模型用量', subtitle: '轮转交接 / 事实卡 / 日终抽取 / 情境摘要 / 条目抽取' },
            h('div', { className: 'dsmp-stat-grid', style: { marginBottom: 12 } },
              h(UI.Stat, { label: '记忆调用', value: fmtNumber((d.memory && d.memory.totals && d.memory.totals.calls) || 0),
                hint: (d.memory && d.memory.totals && d.memory.totals.fail) ? `${d.memory.totals.fail} 次失败` : '' }),
              h(UI.Stat, { label: '记忆花费', value: fmtMoney((d.memory && d.memory.totals && d.memory.totals.cost) || 0) }),
              h(UI.Stat, { label: '记忆输入', value: fmtNumber((d.memory && d.memory.totals && d.memory.totals.input) || 0) }),
              h(UI.Stat, { label: '记忆输出', value: fmtNumber((d.memory && d.memory.totals && d.memory.totals.output) || 0) })
            ),
            h(UI.Table, {
              columns: [
                { key: 'caller', label: '调用方' },
                { key: 'calls', label: '调用', align: 'right' },
                { key: 'fail', label: '失败', align: 'right' },
                { key: 'input', label: '输入', align: 'right' },
                { key: 'cacheHit', label: '缓存命中', align: 'right' },
                { key: 'output', label: '输出', align: 'right' },
                { key: 'cost', label: '花费', align: 'right' }
              ],
              rows: ((d.memory && d.memory.byCaller) || []).map((row) => ({
                _key: row.caller,
                caller: row.caller,
                calls: fmtNumber(row.calls),
                fail: fmtNumber(row.fail),
                input: fmtNumber(row.input),
                cacheHit: fmtNumber(row.cacheHit),
                output: fmtNumber(row.output),
                cost: fmtMoney(row.cost)
              })),
              emptyText: '记忆侧窗口内尚无记账记录'
            })
          ),
          h('div', { className: 'dsmp-mem-hint', style: { lineHeight: 1.7 } },
            '口径：聊天侧统计逐轮 token 采样，记忆侧按调用方记账；未记账的历史回合显示 ¥0.000。')
        );
      }

      function renderRecall(d) {
        return h('div', null,
          h('div', { style: { display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' } },
            h('input', {
              style: { ...styles.input, flex: 1, minWidth: 180 },
              value: query,
              placeholder: '问一句，比如「主人的生日」',
              onChange: (e) => setQuery(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') setApplied(query); }
            }),
            h('select', {
              style: { ...styles.input, width: 104 },
              value: recallLimit,
              onChange: (e) => { setRecallLimit(Number(e.target.value)); setApplied(query); }
            }, ...[4, 6, 10].map((n) => h('option', { key: n, value: n }, `top ${n}`))),
            h('button', { style: styles.buttonPrimary, onClick: () => setApplied(query) }, '检索')
          ),
          h('div', { style: styles.dim }, `命中 ${d.count} 条${d.query ? ` · 查询「${d.query}」` : ''}`),
          d.explain && d.explain.length
            ? h('div', { style: { ...styles.card, marginTop: 8 } },
              h('div', { style: { fontSize: 12, fontWeight: 600, marginBottom: 2 } }, '问法路由'),
              ...d.explain.map((line, i) => h('div', { key: i, style: { ...styles.dim, fontFamily: monoFont, marginTop: 2 } }, String(line)))
            )
            : null,
          ...(d.rows || []).map((row, index) => h('div', { key: row.id || index, style: styles.factRow },
            h('div', null, `${index + 1}. ${row.value || row.text || ''}`),
            h('div', { style: styles.dim },
              `${row.slotLabel || row.slot || '—'} · ${row.topicId || '—'} · ${row.author || '—'}`
                + (row.expired ? ' · 旧事' : '')
                + (row.score !== undefined ? ` · score ${row.score}` : '')
            )
          ))
        );
      }

      function renderOverview(d) {
        const facts = d.facts || {};
        const tiers = facts.byTier || {};
        const mem = d.memory || {};
        const size = d.sizes || {};
        return h('div', { style: { display: 'grid', gap: 12 } },
          h('div', { className: 'dsmp-stat-grid' },
            h(UI.Stat, { label: '现存事实', value: fmtNumber(facts.active || 0), hint: `总计 ${fmtNumber(facts.total || 0)} · 旧事 ${facts.expired || 0} · 作废 ${facts.invalidated || 0}` }),
            h(UI.Stat, { label: '待确认 / 待裁决', value: `${d.claims || 0} / ${pending}`, tone: (d.claims || pending) ? 'warn' : 'ok', hint: '记忆库待处理队列' }),
            h(UI.Stat, { label: '主题 / 情境', value: `${d.topics || 0} / ${d.episodes || 0}`, hint: `窗口 ${(d.window && d.window.turns) || 0} 轮` }),
            h(UI.Stat, { label: '媒体库', value: `${(d.media && d.media.images) || 0} 图 / ${(d.media && d.media.voice) || 0} 音`, hint: `上次日终 ${mem.lastDailyAt ? fmtRelativeTime(mem.lastDailyAt) : '—'}` })
          ),
          h(UI.Card, { title: '记忆总量' },
            h(UI.KV, { label: '长期事实', value: `${facts.total || 0} 条 · 现存 ${facts.active || 0} · 旧事 ${facts.expired || 0} · 已作废 ${facts.invalidated || 0}${facts.other ? ` · 其他 ${facts.other}` : ''}` }),
            h(UI.KV, { label: '按档位', value: `hard ${tiers.hard || 0} · long ${tiers.long || 0} · general ${tiers.general || 0} · temp ${tiers.temp || 0}` }),
            h(UI.KV, { label: '主题 / 情境', value: `${d.topics || 0} 个主题 · ${d.episodes || 0} 段情境` }),
            h(UI.KV, { label: '窗口', value: `${(d.window && d.window.sessions) || 0} 个会话 · ${(d.window && d.window.turns) || 0} 轮 · 待确认 ${d.claims || 0}` }),
            h(UI.KV, { label: '媒体', value: `${(d.media && d.media.images) || 0} 张图 · ${(d.media && d.media.voice) || 0} 条语音` })
          ),
          h(UI.Card, { title: '引擎与租约' },
            h(UI.KV, { label: '写者', value: `${mem.owner || '—'} · 下一轮 #${mem.nextTurn != null ? mem.nextTurn : '—'}${mem.lastDailyAt ? ` · 日终 ${fmtTime(mem.lastDailyAt)}` : ''}` }),
            h(UI.KV, { label: '租约', value: d.lease ? `${d.lease.owner || '—'} · ${d.lease.live ? '有效' : '无效'} · TTL ${d.lease.ttlMs || 0}ms` : '—' }),
            h(UI.KV, { label: '引擎', value: d.engine ? `${d.engine.running ? '运行中' : '停止'}${d.engine.lastTickAt ? ` · tick ${fmtTime(d.engine.lastTickAt)}` : ''}` : '—' }),
            h(UI.KV, { label: '桥接', value: d.bridge ? (d.bridge.ok ? `${d.bridge.mode || '—'} · ${d.bridge.alive ? '在线' : '离线'} · ${d.bridge.role || ''}` : `不可用：${d.bridge.error || ''}`) : '—' }),
            d.health ? h(UI.KV, { label: '记忆健康', value: `近段日志降级 ${d.health.degraded} 次 · 摘要失败 ${d.health.summaryFailed} 次 · 记忆强度 ${d.health.activation ? '开启' : '关闭'}` }) : null,
            d.health ? h(UI.KV, { label: '写入过滤', value: `今日拦截 ${d.health.blockedToday} 条` + Object.entries(d.health.blockedByReason || {}).map(([reason, n]) => ` · ${reason} ${n}`).join('') }) : null
          ),
          h(UI.Card, { title: '存储占用' },
            h(UI.KV, { label: '长期事实', value: fmtBytes(size['longterm.jsonl']), mono: true }),
            h(UI.KV, { label: '情境段', value: fmtBytes(size.episodes), mono: true }),
            h(UI.KV, { label: '主题', value: fmtBytes(size['topics.jsonl']), mono: true }),
            h(UI.KV, { label: '媒体索引', value: fmtBytes(size['media.jsonl']), mono: true }),
            h(UI.KV, { label: '语音索引', value: fmtBytes(size['voice.jsonl']), mono: true })
          ),
          (d.selfCheck || []).length
            ? h(UI.Card, { title: '自检项' },
                ...d.selfCheck.map((item) => h(UI.KV, {
                  key: item.id || item.name || item.label,
                  label: item.label || item.name || item.id || '项'
                }, h(UI.Chip, { tone: item.ok ? 'ok' : 'danger' }, item.ok ? '正常' : '异常'), item.detail ? ` ${item.detail}` : ''))
              )
            : null
        );
      }

      function renderCard(d) {
        const sizes = [800, 1500, 3000, 6000];
        const budget = Number(cardBudget);
        const budgetOk = Number.isInteger(budget) && budget >= 200 && budget <= 8000;
        const usedRatio = Math.min(100, Math.round(((Number(d.chars) || 0) / Math.max(1, cardChars)) * 100));
        const copyCard = () => {
          if (!d.text) return;
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(d.text).then(() => toastBus.ok('已复制事实卡全文')).catch(() => toastBus.error('复制失败'));
          }
        };
        return h('div', { style: { display: 'grid', gap: 12 } },
          h(UI.Card, {
            title: '事实卡预算与预览',
            subtitle: `${d.chars || 0} / ${cardChars} 字（${usedRatio}%）· 收录 ${d.included || 0} 条 · 挤出 ${d.dropped || 0} 条 · ${d.groups || 0} 组 · 事实库 ${d.facts || 0} 条`,
            actions: h(UI.Button, { size: 'sm', variant: 'secondary', disabled: !d.text, onClick: copyCard }, Icons.copy(16), '复制事实卡')
          },
            h('div', { style: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' } },
              ...sizes.map((n) => h(UI.Button, {
                key: n,
                size: 'sm',
                variant: cardChars === n ? 'primary' : 'secondary',
                onClick: () => { setCardChars(n); setCardBudget(String(n)); }
              }, `${n} 字`)),
              h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 } },
                '自定预算',
                h(UI.Input, { style: { width: 88 }, type: 'number', min: 200, max: 8000, value: cardBudget, onChange: (e) => setCardBudget(e.target.value) })
              ),
              h(UI.Button, { size: 'sm', variant: 'secondary', disabled: !budgetOk, onClick: () => setCardChars(budget) }, '预览'),
              h(UI.Button, { size: 'sm', variant: 'primary', disabled: !budgetOk || Boolean(busy),
                onClick: () => write({ action: 'apply-card-budget', maxChars: budget }) }, '应用此预算')
            ),
            h('div', { className: 'dsmp-progress-track', style: { marginBottom: 10 } },
              h('div', { className: 'dsmp-progress-bar', style: { width: `${usedRatio}%`, background: usedRatio > 95 ? 'var(--dsmp-warn)' : 'var(--dsmp-accent)' } })
            ),
            d.droppedIds && d.droppedIds.length
              ? h('div', { className: 'dsmp-mem-hint', style: { marginBottom: 8 } }, `挤出：${d.droppedIds.slice(0, 8).join('、')}${d.droppedIds.length > 8 ? ' …' : ''}`)
              : null,
            h('pre', { className: 'dsmp-mono', style: { whiteSpace: 'pre-wrap', margin: 0, padding: 12, borderRadius: 8, background: 'var(--dsmp-layer2)', border: '1px solid var(--dsmp-line)', lineHeight: 1.7 } }, d.text || '（空卡）'),
            h('div', { className: 'dsmp-mem-hint', style: { marginTop: 8 } }, '与线上注入同源：同一份事实、同一个主题树、同一套预算裁剪。')
          )
        );
      }

      function renderContext(d) {
        const rows = d.sessions || [];
        return h('div', null,
          h('div', { style: styles.card },
            h(Row, { label: '上下文窗口' }, `${d.windowTokens || 0} tokens`),
            h(Row, { label: '轮转阈值' }, `${d.threshold || 0}（${Math.round((d.ratio || 0) * 100)}%）`),
            h(Row, { label: '交接上限' }, `${d.handoverMaxChars || 0} 字`),
            h(Row, { label: '窗口 / 日终' }, `${d.windowDays || 0} 天 · ${d.dailyAt || '—'} · 写者 ${d.owner || '—'}`),
            h(Row, { label: '上次日终' }, fmtTime(d.lastDailyAt))
          ),
          rows.length ? null : h('div', { style: styles.empty }, '还没有 token 用量记录。'),
          ...rows.map((row) => h('div', { key: row.key, style: styles.card },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' } },
              h('div', { style: { fontSize: 13, fontWeight: 600 } }, row.key || '—'),
              h('div', { style: { ...styles.dim, color: row.over ? colors.danger : 'inherit' } }, `${row.pct || 0}%`)
            ),
            h(Row, { label: '峰值 tokens' }, `${row.max5 || 0}${row.stale ? '（估算）' : ''} · ${row.rounds || 0} 轮`),
            h(Row, { label: '会话' }, `${String(row.sessionId || '').replace(/^session-/, '').slice(0, 8)} · ${row.turns || 0} 轮 · ${fmtTime(row.lastAt)}`),
            h(Row, { label: '策略' }, `${row.policy || '—'}${row.folded ? ' · 已折叠' : ''}${row.foldedReason ? `（${row.foldedReason}）` : ''}`)
          ))
        );
      }

      function renderSessions(d) {
        const rows = d.sessions || [];
        const pct = (n) => Math.max(0, Math.min(100, Number(n) || 0));
        return h('div', null,
          h('div', { style: styles.card },
            h(Row, { label: '轮转阈值' }, `${d.threshold || 0} tokens（窗口 ${d.windowTokens || 0} · ${Math.round((d.ratio || 0) * 100)}%）`),
            h(Row, { label: '交接上限' }, `${d.handoverMaxChars || 0} 字 · 窗口 ${d.windowDays || 0} 天 · 日终 ${d.dailyAt || '—'}`),
            h(Row, { label: '说明' }, '轮转只由 bridge 执行，这里只读；策略在「生效配置」里改。')
          ),
          rows.length ? null : h('div', { style: styles.empty }, '还没有会话映射。'),
          ...rows.map((row) => h('div', { key: row.key, style: styles.card },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 } },
              h('div', { style: { fontSize: 13, fontWeight: 600 } }, row.key || '—'),
              h('div', { style: { ...styles.dim, color: row.over ? colors.danger : 'inherit' } }, `${row.pct || 0}%`)),
            h('div', { style: { height: 6, background: colors.soft, borderRadius: 3, margin: '6px 0 8px', overflow: 'hidden' } },
              h('div', {
                style: {
                  width: `${pct(row.pct)}%`,
                  height: 6,
                  background: row.over ? colors.danger : colors.accent
                }
              })),
            h(Row, { label: '会话' }, `${String(row.sessionId || '').replace(/^session-/, '').slice(0, 8) || '—'} · ${row.turns || 0} 轮（计费 ${row.rounds || 0} 轮）`),
            h(Row, { label: '上下文' }, `峰值 ${row.max5 || 0}${row.stale ? '（估算）' : ''} tokens`),
            h(Row, { label: '注入策略' }, `${row.injectPolicy || row.policy || 'full'} · ${row.folded ? '已折叠' : '未折叠'}${row.foldedReason ? `（${row.foldedReason}）` : ''}`),
            h(Row, { label: '最近' }, fmtTime(row.lastAt))
          ))
        );
      }

      function renderConfig(d) {
        const draft = configDraft || d.desired || {};
        const patch = (key, value) => setConfigDraft({ ...draft, [key]: value });
        const patchScoring = (key, value) => setConfigDraft({ ...draft, scoring: { ...(draft.scoring || {}), [key]: value } });
        const patchPolicy = (key, value) => setConfigDraft({ ...draft, policies: { ...(draft.policies || {}), [key]: value } });
        const labelStyle = { width: 165, fontSize: 12, opacity: .7 };
        const numField = (label, key, scoring) => h('div', { key: key, style: { display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0' } },
          h('div', { style: labelStyle }, label),
          h('input', {
            style: { ...styles.input, flex: 1, minWidth: 80 },
            value: scoring
              ? ((draft.scoring && draft.scoring[key] !== undefined) ? String(draft.scoring[key]) : '')
              : (draft[key] === undefined || draft[key] === null ? '' : String(draft[key])),
            onChange: (e) => (scoring ? patchScoring(key, e.target.value) : patch(key, e.target.value))
          }));
        const checkField = (label, key) => h('label', { key: key, style: { display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0', fontSize: 13 } },
          h('input', { type: 'checkbox', checked: Boolean(draft[key]), onChange: (e) => patch(key, e.target.checked) }),
          label);
        const policies = draft.policies || {};
        const saveDraft = () => write({ action: 'desired-save', values: draft });
        const checkDir = async ({ create = false, useDefault = false } = {}) => {
          const out = await write({ action: 'check-dir', dir: draft.dir, create, useDefault });
          if (!out) return;
          const info = out.result;
          if (useDefault) patch('dir', info.dir);
          setNote(info.exists ? (info.writable ? '目录存在且可写' : '目录存在但不可写') : '目录不存在');
        };
        const oldDraft = d.legacyChanges || [];
        const applyDraft = async (restart) => {
          if (restart) {
            const ok = await confirmBus.ask({
              title: '应用配置并立即重启 QQ 机器人？',
              message: '将先把草稿写入桥接 config.json（写前自动备份），随后立即重启 QQ 网关与桥接进程。',
              impact: '重启期间 QQ 连接会短暂中断约 1 分钟；如不想中断，可点「应用到桥接（稍后重启）」。',
              confirmLabel: '应用并重启',
              danger: true
            });
            if (!ok) return;
          }
          const saved = await write({ action: 'desired-save', values: draft });
          if (!saved) return;
          const out = await write({ action: 'apply', restart: Boolean(restart) });
          if (out && out.restart && out.restart.ok === false) {
            setError(`配置已写入，但重启失败：${JSON.stringify(out.restart.detail || out.restart)}`);
          }
        };
        return h('div', null,
          h('div', { style: styles.card },
            h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 4 } }, '生效配置（memory.*）'),
            h('div', { style: styles.dim }, `桥接真源：${d.file || '—'}${d.savedAt ? ` · 草稿保存于 ${fmtTime(d.savedAt)}` : ''}`),
            d.bridgeError ? h('div', { style: { color: colors.danger, marginTop: 4 } }, `桥接配置不可读：${d.bridgeError}`) : null,
            h('div', { style: { display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' } },
              h('button', { style: styles.button, onClick: saveDraft, disabled: busy === 'desired-save' }, '保存草稿'),
              h('button', { style: styles.button, onClick: () => applyDraft(false), disabled: Boolean(busy) }, '应用到桥接（稍后重启）'),
              h('button', { style: styles.buttonPrimary, onClick: () => applyDraft(true), disabled: Boolean(busy) }, '应用并立即重启 QQ')),
            h('div', { style: { ...styles.dim, marginTop: 6 } }, '默认只保存草稿；「应用」会备份 config.json 后写 memory.*，重启需二次确认。'),
            oldDraft.length ? h('details', { style: { marginTop: 8 } },
              h('summary', null, '7351 旧草稿差异'),
              ...oldDraft.map(({ key, previous, current }) => h('div', { key, className: 'dsmp-gateway-row' },
                h('div', { style: { overflowWrap: 'anywhere' } }, h('strong', null, key),
                  h('div', { style: styles.dim }, '旧 ' + JSON.stringify(previous) + ' · 新 ' + JSON.stringify(current))),
                h('button', { type: 'button', style: styles.button,
                  onClick: () => patch(key, key === 'scoring' ? { ...draft.scoring, ...previous } : previous) }, '复制到草稿')))) : null
          ),
          h('div', { style: styles.card },
            h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 4 } }, '窗口与日终'),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0' } },
              h('div', { style: labelStyle }, '数据目录'),
              h('input', { style: { ...styles.input, flex: 1 }, value: draft.dir || '', onChange: (e) => patch('dir', e.target.value) })),
            h('div', { className: 'dsmp-actions' },
              h('button', { style: styles.button, disabled: Boolean(busy), onClick: () => checkDir() }, '测试路径'),
              h('button', { style: styles.button, disabled: Boolean(busy), onClick: () => checkDir({ create: true }) }, '创建目录'),
              h('button', { style: styles.button, disabled: Boolean(busy), onClick: () => checkDir({ useDefault: true }) }, '使用默认目录')),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0' } },
              h('div', { style: labelStyle }, '日终时间 HH:MM'),
              h('input', { style: { ...styles.input, width: 120 }, value: draft.dailyAt || '', onChange: (e) => patch('dailyAt', e.target.value) })),
            checkField('记忆写入启用', 'enabled'),
            numField('窗口天数', 'windowDays'),
            numField('单条消息上限（字）', 'maxCharsPerMessage'),
            numField('交接摘要上限（字）', 'handoverMaxChars'),
            numField('事实卡预算（字）', 'profileMaxChars'),
            numField('单键最大条目', 'maxEntriesPerKey'),
            checkField('同键更新时重新注入', 'reinjectOnUpdate'),
            checkField('允许作废事实', 'invalidateEnabled')
          ),
          h('div', { style: styles.card },
            h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 4 } }, '轮转'),
            numField('上下文窗口 tokens', 'contextWindowTokens'),
            numField('阈值比例（0.1–0.95）', 'rotationThresholdRatio'),
            numField('冷却毫秒', 'rotationCooldownMs'),
            numField('最小轮转 tokens', 'minRotateTokens'),
            h('div', { style: styles.dim }, 'Lumielle 引擎已关闭自动轮转，轮转由 bridge 按这份配置执行。')
          ),
          h('div', { style: styles.card },
            h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 4 } }, '打分'),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0' } },
              h('div', { style: labelStyle }, '模式'),
              h('select', {
                style: { ...styles.input, minWidth: 140 },
                value: (draft.scoring && draft.scoring.mode) || 'shadow',
                onChange: (e) => patchScoring('mode', e.target.value)
              }, h('option', { value: 'off' }, '关闭'), h('option', { value: 'shadow' }, '预演'), h('option', { value: 'write' }, '写入'),
              draft.scoring?.mode === 'on' ? h('option', { value: 'on' }, '旧版 on') : null)),
            h('label', null, '遗忘模型 ', h('select', { style: styles.input, value: draft.scoring?.model || 'two-dimensional',
              onChange: (e) => patchScoring('model', e.target.value) },
            h('option', { value: 'two-dimensional' }, '二维'), h('option', { value: 'ebbinghaus' }, '艾宾浩斯'))),
            h('div', { className: 'dsmp-actions' }, ...Object.entries(SCORING_PRESETS).map(([label, values]) =>
              h('button', { type: 'button', key: label, style: styles.button, onClick: () => patch('scoring', { ...draft.scoring, ...values }) }, label))),
            ...(d.scoringKeys || []).map((key) => numField(key, key, true))
          ),
          h('div', { style: styles.card },
            h('strong', null, 'Lumielle 自写额度与复习'),
            h(MemoryControls, { status: props.status, reload: onRefresh })),
          h('div', { style: styles.card },
            h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 4 } }, '注入策略（按会话 key）'),
            Object.keys(policies).length
              ? h('div', null, ...Object.entries(policies).map(([key, value]) => h('div', {
                key,
                style: { display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0' }
              },
                h('div', { style: { flex: 1, fontSize: 12, wordBreak: 'break-all' } }, key),
                h('select', {
                  style: { ...styles.input, width: 100 },
                  value: value,
                  onChange: (e) => patchPolicy(key, e.target.value)
                }, ...(d.policyStates || ['off', 'chat', 'full']).map((state) => h('option', { key: state, value: state }, state === 'off' ? 'off（不记）' : state === 'chat' ? 'chat（记原话+交接）' : 'full（全量）'))),
                h('button', {
                  style: styles.linkBtn,
                  onClick: () => {
                    const next = { ...policies };
                    delete next[key];
                    setConfigDraft({ ...draft, policies: next });
                  }
                }, '删除'))))
              : h('div', { style: styles.dim }, '没有覆盖策略，按 key 类型取默认：主人私聊 full、其他人私聊 chat、群 off。'),
            h('div', { style: { display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' } },
              h('input', {
                style: { ...styles.input, flex: 1, minWidth: 200 },
                placeholder: '会话 key，例如 private:<OWNER_QQ>',
                value: policyKey,
                onChange: (e) => setPolicyKey(e.target.value)
              }),
              h('button', {
                style: styles.button,
                onClick: () => {
                  const key = String(policyKey || '').trim();
                  if (!key) return;
                  patchPolicy(key, 'full');
                  setPolicyKey('');
                }
              }, '添加'))
          )
        );
      }

      function renderMedia(d) {
        const rows = d.rows || [];
        const imageList = rows
          .filter((row) => row.kind !== 'voice')
          .map((row) => ({
            src: row.url || (row.sha1 ? `/api/dsmp/media/file?sha1=${row.sha1}&kind=image` : ''),
            name: row.alt || row.day || row.sha1 || '图片',
            alt: row.alt || ''
          }))
          .filter((it) => it.src);
        return h('div', { style: { display: 'grid', gap: 12 } },
          h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
            h(UI.Tabs, {
              ariaLabel: '媒体类型',
              value: mediaKind,
              onChange: (k) => setMediaKind(k),
              items: [{ id: 'image', label: '图片' }, { id: 'voice', label: '语音' }]
            }),
            h('span', { className: 'dsmp-mem-hint' }, `共 ${d.count || 0} 条`)
          ),
          rows.length
            ? h('div', { className: 'dsmp-media-grid' },
                ...rows.map((row) => {
                  const src = row.url || (row.sha1
                    ? `/api/dsmp/media/file?sha1=${row.sha1}&kind=${row.kind === 'voice' ? 'voice' : 'image'}`
                    : '');
                  const isVoice = row.kind === 'voice';
                  const openBox = () => {
                    const idx = Math.max(0, imageList.findIndex((it) => it.src === src));
                    setMediaLightbox({ images: imageList, index: idx });
                  };
                  return h('div', { key: row.sha1 || row.url || String(row.at), className: 'dsmp-card', style: { padding: 8, display: 'grid', gap: 6 } },
                    isVoice
                      ? h('audio', { controls: true, preload: 'none', src, style: { width: '100%' } })
                      : h('button', {
                          type: 'button',
                          className: 'dsmp-thumb-btn',
                          style: { width: '100%' },
                          'aria-label': `预览图片 ${row.alt || row.day || ''}`.trim(),
                          onClick: openBox
                        }, h('img', {
                          src,
                          alt: row.alt || '',
                          loading: 'lazy',
                          style: { width: '100%', height: 112, objectFit: 'cover', borderRadius: 8, display: 'block' }
                        })),
                    h('div', { className: 'dsmp-mem-hint', style: { wordBreak: 'break-all' } }, `${row.day || ''} · ${fmtBytes(row.bytes)}`),
                    h('div', { style: { fontSize: 12, color: 'var(--dsmp-muted)', wordBreak: 'break-word' } }, `${row.direction === 'out' ? '她说' : '主人'}${row.text ? `：${String(row.text)}` : ''}`)
                  );
                })
              )
            : h(UI.EmptyState, {
                title: mediaKind === 'image' ? '图片媒体库为空' : '语音媒体库为空',
                description: '在聊天页或 QQ 通道收发图片与语音后，内容寻址归档会自动出现在这里。'
              })
        );
      }

      function renderHealthStrip() {
        const hd = healthData;
        const facts = (hd && hd.facts) || {};
        const claimsCount = (hd && hd.claims) || 0;
        const mem = (hd && hd.memory) || {};
        const toggleHealth = () => {
          setHealthOpen((prev) => {
            const next = !prev;
            storageSet(STORAGE_KEYS.memoryHealthOpen, next ? '1' : '0');
            return next;
          });
        };
        return h('div', { className: 'dsmp-health-strip' },
          h('div', { className: 'dsmp-health-bar' },
            h('button', {
              type: 'button',
              className: 'dsmp-section-toggle',
              'aria-expanded': healthOpen,
              onClick: toggleHealth
            },
              healthOpen ? Icons.chevDown(16) : Icons.chevRight(16),
              h('span', { style: { fontSize: 12, fontWeight: 600 } }, '记忆健康摘要'),
              h('span', { className: 'dsmp-chip dsmp-chip-neutral' }, `现存事实 ${facts.active ?? '—'}`),
              claimsCount ? h('span', { className: 'dsmp-chip dsmp-chip-warn' }, `待确认 ${claimsCount}`) : null,
              pending ? h('span', { className: 'dsmp-chip dsmp-chip-danger' }, `待裁决 ${pending}`) : null
            ),
            h('div', { className: 'dsmp-card-actions' },
              claimsCount ? h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => switchView('claims') }, `处理待确认 (${claimsCount})`) : null,
              pending ? h(UI.Button, { size: 'sm', variant: 'danger', onClick: () => switchView('disputes') }, `处理待裁决 (${pending})`) : null,
              h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => switchView('facts') }, '长期事实'),
              h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => switchView('overview') }, '运行概览')
            )
          ),
          healthOpen ? h('div', { className: 'dsmp-health-details' },
            h('span', null, `事实总数 ${facts.total ?? '—'}（硬事实 ${(facts.byTier && facts.byTier.hard) ?? facts.hard ?? '—'} · 长期 ${(facts.byTier && facts.byTier.long) ?? facts.long ?? '—'}）`),
            h('span', null, `主题 ${hd && hd.topics != null ? (typeof hd.topics === 'object' ? (hd.topics.total ?? '—') : hd.topics) : '—'} · 情境 ${hd && hd.episodes != null ? (typeof hd.episodes === 'object' ? (hd.episodes.total ?? '—') : hd.episodes) : '—'}`),
            h('span', null, `上次日终 ${mem.lastDailyAt ? fmtTime(mem.lastDailyAt) : '—'}`),
            hd && hd.health ? h('span', null, `今日拦截 ${hd.health.blockedToday || 0} 条 · 强度 ${hd.health.activation ? '开' : '关'}`) : null
          ) : null
        );
      }

      function renderGraph(d) {
        return h('div', { style: { display: 'grid', gap: 10 } },
          renderHealthStrip(),
          h(StarMap, { data: d, onPick: (id) => openFactDetail(id), onOpenFacts: () => switchView('facts') }),
          h('div', { className: 'dsmp-mem-hint', style: { padding: '0 2px' } },
            `${(d.nodes || []).length} 节点 · ${(d.links || []).length} 链接${d.truncated ? ' · 已截断（按分数取前 240 条事实）' : ''}`
            + ` · ${Object.entries(d.byType || {}).map(([k, v]) => `${k} ${v}`).join(' · ')}`)
        );
      }

      function renderFolds(d) {
        const rows = d.sessions || [];
        return h('div', { style: { display: 'grid', gap: 12 } },
          h(UI.Card, { title: '折叠概览' },
            h(UI.KV, { label: '已折叠会话', value: String(d.folded || 0) }),
            h(UI.KV, { label: '会话总数', value: String(rows.length) }),
            h(UI.KV, { label: '折叠护栏日志', value: d.guard && d.guard.exists ? '有（logs/fold-guard.log）' : '暂无' }),
            h('div', { className: 'dsmp-mem-hint', style: { marginTop: 6 } }, '折叠只发生在她主动把一段对话收进长期记忆时；这里只是账本记录，不会改动事实。')
          ),
          h(UI.Card, { title: '折叠明细' },
            h(UI.Table, {
              columns: [
                { key: 'key', label: '会话' },
                { key: 'status', label: '状态' },
                { key: 'turns', label: '轮次', align: 'right' },
                { key: 'imported', label: '导入', align: 'right' },
                { key: 'foldedAt', label: '折叠时间' },
                { key: 'reason', label: '原因' },
                { key: 'lastAt', label: '最近' }
              ],
              rows: rows.map((row) => ({
                _key: row.key,
                key: row.key,
                status: h(UI.Chip, { tone: row.folded ? 'accent' : 'neutral' }, row.folded ? '已折叠' : '正常'),
                turns: String(row.turns || 0),
                imported: String(row.imported || 0),
                foldedAt: fmtTime(row.foldedAt),
                reason: row.foldedReason || '—',
                lastAt: fmtTime(row.lastAt)
              })),
              emptyText: '还没有会话折叠记录'
            })
          )
        );
      }

      function renderExport(d) {
        const counts = d.counts || {};
        const download = () => {
          const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `dsmp-memory-export-${new Date().toISOString().slice(0, 10)}.json`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        };
        return h('div', null,
          h('div', { style: styles.card },
            h(Row, { label: '格式' }, d.format || '—'),
            h(Row, { label: '事实' }, String(counts.facts || 0)),
            h(Row, { label: '主题' }, String(counts.topics || 0)),
            h(Row, { label: '情境段' }, String(counts.episodes || 0)),
            h(Row, { label: '窗口会话' }, String(counts.windowSessions || 0)),
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' } },
              h('button', {
                style: exportWindow ? styles.linkBtnOn : styles.linkBtn,
                onClick: () => setExportWindow(!exportWindow)
              }, exportWindow ? '含窗口原文（已选）' : '含窗口原文'),
              h('button', { style: styles.buttonPrimary, onClick: download }, '下载 JSON')
            ),
            h('div', { style: { ...styles.dim, marginTop: 8 } }, '这是记忆内容的可读快照，适合备份与比对；换机请用设置页的「一键换机」。')
          )
        );
      }

      let content = null;
      if (!data) content = h('div', { style: styles.empty }, loading ? '读取中…' : '暂无数据。');
      else if (view === 'overview') content = renderOverview(data);
      else if (view === 'card') content = renderCard(data);
      else if (view === 'context') content = renderContext(data);
      else if (view === 'media') content = renderMedia(data);
      else if (view === 'graph') content = renderGraph(data);
      else if (view === 'export') content = renderExport(data);
      else if (view === 'folds') content = renderFolds(data);
      else if (view === 'facts') content = renderFacts(data);
      else if (view === 'review') content = renderReview(data);
      else if (view === 'disputes') content = renderDisputes(data);
      else if (view === 'monthly') content = renderMonthly(data);
      else if (view === 'claims') content = renderClaims(data);
      else if (view === 'activation') content = renderActivation(data);
      else if (view === 'topics') content = renderTopics(data);
      else if (view === 'window') content = renderWindow(data);
      else if (view === 'episodes') content = renderEpisodes(data);
      else if (view === 'usage') content = renderUsage(data);
      else if (view === 'sessions') content = renderSessions(data);
      else if (view === 'config') content = renderConfig(data);
      else content = renderRecall(data);

      const labelOf = (key) => (MEMORY_VIEWS.find(([k]) => k === key) || ['', key])[1];
      const HINTS = {
        overview: '记忆目录的健康与体量',
        card: '与线上注入同源的事实卡预览',
        facts: '全部事实：档位、分数、修订链与写操作',
        review: '查看提及复习的证据和待更正记忆',
        context: '上下文占用、轮转阈值与交接长度',
        sessions: '每个 QQ 会话的注入策略与折叠状态',
        config: '桥接生效配置（草稿 / 应用）',
        window: '窗口账本的逐轮原文与语气/媒体',
        episodes: '按天切出来的情境摘要',
        topics: '主题簇：同槽折叠，多值并列',
        recall: 'smart 检索的分项打分与空结果诊断',
        usage: '聊天与记忆两侧的 token 账单（人民币）',
        media: '图片与语音的内容寻址记录',
        graph: '人物 · 主题 · 截止日的三维星图',
        export: '记忆内容快照（JSON）',
        folds: '折叠发生记录与护栏',
        claims: '她说话里待确认的纠正候选',
        disputes: 'self 与 extract 冲突待裁决',
        activation: 'v10 激活/排序开关',
        monthly: '月摘要原文'
      };
      const switchView = (rawKey) => {
        const mapped = resolveMemoryView(rawKey);
        const key = mapped.view;
        if (panelScrollRef.current) {
          scrollPositionsRef.current[view] = panelScrollRef.current.scrollTop || 0;
        }
        storageSet(STORAGE_KEYS.memoryView, key);
        if (mapped.advanced) {
          setAdvOpen(true);
          storageSet(STORAGE_KEYS.memoryAdvOpen, '1');
        }
        if (props.onViewChange) props.onViewChange(key);
        if (key === view) return;
        ++loadSerial.current;
        setData(null);
        if (key === 'window') setWindowFocus(null);
        setFactDetail(null);
        setHistory(null);
        setEditing(null);
        setView(key);
      };

      React.useEffect(() => {
        const el = panelScrollRef.current;
        if (el) el.scrollTop = scrollPositionsRef.current[view] || 0;
      }, [view]);

      const navReqNonceRef = React.useRef(0);
      React.useEffect(() => {
        const req = props.navRequest;
        if (!req || !req.nonce || req.nonce === navReqNonceRef.current) return;
        navReqNonceRef.current = req.nonce;
        if (req.view) switchView(req.view);
        if (req.factId) openFactDetail(req.factId);
      }, [props.navRequest]);

      const toggleAdv = () => {
        setAdvOpen((prev) => {
          const next = !prev;
          storageSet(STORAGE_KEYS.memoryAdvOpen, next ? '1' : '0');
          return next;
        });
      };
      const toggleSide = () => {
        setSideCollapsed((prev) => {
          const next = !prev;
          storageSet(STORAGE_KEYS.memorySideCollapsed, next ? '1' : '0');
          return next;
        });
      };

      const claimsBadge = (healthData && healthData.claims) || 0;
      const navButton = (key) => h('button', {
        key,
        type: 'button',
        className: 'dsmp-mem-nav-item',
        'aria-current': view === key ? 'page' : undefined,
        onClick: () => switchView(key)
      },
        h('span', { className: 'dsmp-mem-nav-label' }, labelOf(key)),
        key === 'disputes' && pending ? h('span', { className: 'dsmp-chip dsmp-chip-danger' }, String(pending)) : null,
        key === 'claims' && claimsBadge ? h('span', { className: 'dsmp-chip dsmp-chip-warn' }, String(claimsBadge)) : null
      );

      const activeGroup = MEMORY_GROUPS.find(([, keys]) => keys.includes(view)) || MEMORY_GROUPS[0];
      return h('div', { className: ['dsmp-wb', 'dsmp-mem-shell', sideCollapsed ? 'is-side-collapsed' : ''].filter(Boolean).join(' ') },
        h('aside', { className: 'dsmp-mem-side', 'aria-label': '记忆导航' },
          h('div', { className: 'dsmp-mem-side-head' },
            !sideCollapsed ? h('span', { className: 'dsmp-mem-side-title' }, '记忆工作区') : null,
            h(UI.IconButton, {
              label: sideCollapsed ? '展开记忆导航' : '收起记忆导航',
              onClick: toggleSide
            }, Icons.sidebar(16))
          ),
          !sideCollapsed ? h('div', { className: 'dsmp-mem-groups' },
            ...MEMORY_GROUPS.map(([group, keys]) => {
              const isAdv = group === '高级';
              const isOpen = !isAdv || advOpen;
              return h('div', { key: group, className: 'dsmp-mem-group' },
                isAdv
                  ? h('button', {
                      type: 'button',
                      className: 'dsmp-mem-group-toggle',
                      'aria-expanded': isOpen,
                      onClick: toggleAdv
                    }, isOpen ? Icons.chevDown(16) : Icons.chevRight(16), h('span', null, group), h('span', { className: 'dsmp-mem-group-count' }, String(keys.length + 1)))
                  : h('div', { className: 'dsmp-mem-group-title' }, group),
                isOpen ? h('div', { className: 'dsmp-mem-group-list' },
                  ...keys.map(navButton),
                  isAdv && props.onOpenSettings
                    ? h('button', {
                        type: 'button',
                        className: 'dsmp-mem-nav-item dsmp-mem-nav-link',
                        onClick: () => props.onOpenSettings('memory')
                      }, h('span', { className: 'dsmp-mem-nav-label' }, '记忆导入'), Icons.external(16))
                    : null
                ) : null
              );
            })
          ) : h('div', { className: 'dsmp-mem-collapsed-rail' },
            ...MEMORY_GROUPS.map(([group, keys]) => h('button', {
              key: group,
              type: 'button',
              className: 'dsmp-btn dsmp-btn-ghost dsmp-btn-sm dsmp-mem-rail-btn',
              'aria-pressed': group === activeGroup[0],
              title: group,
              onClick: () => { if (group === '高级') { setAdvOpen(true); storageSet(STORAGE_KEYS.memoryAdvOpen, '1'); } switchView(keys[0]); }
            }, group.slice(0, 2)))
          )
        ),
        h('div', { className: 'dsmp-mem-main' },
          h('div', { className: 'dsmp-mem-topbar' },
            h('div', { className: 'dsmp-mem-titles' },
              h('h2', { className: 'dsmp-mem-title' }, labelOf(view)),
              h('span', { className: 'dsmp-mem-hint' }, HINTS[view] || '')
            ),
            h('div', { className: 'dsmp-mem-actions' },
              note ? h('span', { className: 'dsmp-chip dsmp-chip-accent', role: 'status' }, note) : null,
              busy ? h('span', { className: 'dsmp-chip dsmp-chip-neutral' }, '写入中…') : null,
              h(UI.Button, {
                size: 'sm',
                variant: 'secondary',
                onClick: () => { load(view, applied); if (onRefresh) onRefresh(); }
              }, Icons.refresh(16), '刷新')
            )
          ),
          error ? h(UI.Banner, {
            tone: 'danger',
            onRetry: () => load(view, applied),
            onDismiss: () => setError('')
          }, `读取失败：${error}`) : null,
          h('div', { ref: panelScrollRef, className: 'dsmp-mem-panel' },
            renderCorrection(),
            loading && !data ? h(UI.Skeleton, { rows: 6, height: 18 }) : null,
            loading && data ? h('div', { className: 'dsmp-mem-hint', style: { padding: '0 0 8px' } }, '正在刷新…') : null,
            content
          )
        ),
        renderFactDetailDrawer(),
        h(UI.Lightbox, {
          images: mediaLightbox.images,
          index: mediaLightbox.index,
          onIndex: (index) => setMediaLightbox((prev) => ({ ...prev, index })),
          onClose: () => setMediaLightbox({ images: [], index: 0 })
        })
      );
    }

    function buildSanitizedDiagnostics(data) {
      if (!data || typeof data !== 'object') return '暂无诊断数据';
      const scrub = (s) => String(s || '')
        .replace(/[A-Za-z]:\\[^\s"'`]+/g, '<PATH>')
        .replace(/\/(?:Users|home|var|etc|opt|tmp)\/[^\s"'`]+/g, '<PATH>')
        .replace(/\b[0-9a-f]{24,}\b/gi, '<REDACTED>')
        .replace(/\b[1-9]\d{6,11}\b/g, '<ID>');
      const lines = [
        `Lumielle 诊断摘要（脱敏）`,
        `版本: ${data.version || '2.3.8'}`,
        `时间: ${String(data.at || new Date().toISOString())}`,
        `端口: ${(data.ports || []).map((p) => `${p.port}=${p.state}`).join(', ') || '无'}`,
        `租约: ${data.lease ? `owner=${data.lease.owner || '?'} live=${Boolean(data.lease.live)} mine=${Boolean(data.lease.mine)}` : '无'}`,
        `残留锁: ${(data.locks || []).length} 个`,
        `临时标记: ${(data.transient || []).length ? data.transient.map((r) => scrub(r.label)).join('、') : '无'}`,
        `自检: ${(data.selfCheck || []).map((r) => `${r.ok ? 'OK' : 'FAIL'}:${scrub(r.label)}`).join(' | ') || '无'}`
      ];
      return lines.join('\n');
    }

    function ModelCard() {
      const [catalog, setCatalog] = React.useState(null);
      const [provider, setProvider] = React.useState('');
      const [model, setModel] = React.useState('');
      const [note, setNote] = React.useState('');
      const [busy, setBusy] = React.useState(false);

      React.useEffect(() => {
        apiFetch('/api/dsmp/models', { cache: 'no-store' })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setCatalog(body);
            setProvider(body.current ? body.current.provider : '');
            setModel(body.current ? body.current.model : '');
          })
          .catch((err) => setNote(`读取失败：${err.message}`));
      }, []);

      const providers = (catalog && catalog.providers) || [];
      const active = providers.find((item) => item.id === provider);
      const models = (active && active.models) || [];
      const savedProvider = (catalog && catalog.current && catalog.current.provider) || '';
      const savedModel = (catalog && catalog.current && catalog.current.model) || '';
      const isDirty = Boolean(catalog && (provider !== savedProvider || model !== savedModel));

      function save() {
        setBusy(true);
        setNote('');
        apiFetch('/api/dsmp/models', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ provider, model })
        })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setCatalog(body);
            if (body.current) {
              setProvider(body.current.provider || '');
              setModel(body.current.model || '');
            }
            setNote('已保存：下一轮对话生效');
            toastBus.ok('模型配置已保存，下一轮生效');
          })
          .catch((err) => {
            const msg = `保存失败：${err.message}`;
            setNote(msg);
            toastBus.error(msg);
          })
          .finally(() => setBusy(false));
      }

      async function saveHostDefault() {
        const ok = await confirmBus.ask({
          title: '设为 DSH 宿主默认模型？',
          message: `将把 DSH 全局默认模型改为 ${provider} / ${model}。`,
          impact: '会影响所有未单独指定模型的 DSH 会话（含主界面新会话），立即生效。',
          confirmLabel: '确认写入宿主默认'
        });
        if (!ok) return;
        setBusy(true);
        setNote('');
        apiFetch('/api/dsmp/models', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ provider, model, applyToHost: true })
        })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setCatalog(body);
            const applied = body.hostApplied;
            const msg = applied && applied.ok ? '已写入宿主默认：新会话都会用它' : `宿主默认未改：${(applied && applied.error) || '未知原因'}`;
            setNote(msg);
            if (applied && applied.ok) toastBus.ok(msg); else toastBus.warn(msg);
          })
          .catch((err) => {
            const msg = `写入失败：${err.message}`;
            setNote(msg);
            toastBus.error(msg);
          })
          .finally(() => setBusy(false));
      }

      return h(UI.Card, {
        title: '模型与 API',
        subtitle: '面板直连与 QQ 会话共用下方生效模型',
        actions: h(UI.Chip, { tone: isDirty ? 'warn' : 'ok' }, isDirty ? '未保存' : '已保存')
      },
        h(UI.KV, { label: '面板与 QQ 生效', value: catalog && catalog.effective ? `${catalog.effective.provider} / ${catalog.effective.model}` : '读取中…', mono: true }),
        h(UI.KV, { label: '宿主默认', value: catalog && catalog.host ? `${catalog.host.provider} / ${catalog.host.model}` : '未设置', mono: true }),
        h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' } },
          h(UI.Select, {
            'aria-label': '模型服务商',
            style: { minWidth: 180 },
            value: provider,
            onChange: (e) => {
              const next = e.target.value;
              setProvider(next);
              const first = ((providers.find((item) => item.id === next) || {}).models || [])[0];
              setModel(first ? (typeof first === 'string' ? first : first.id) : '');
            }
          }, providers.map((item) => h('option', { key: item.id, value: item.id }, `${item.name || item.id}（${item.id}）`))),
          h(UI.Select, {
            'aria-label': '模型名称',
            style: { minWidth: 200 },
            value: model,
            onChange: (e) => setModel(e.target.value)
          }, models.map((item, idx) => {
            const id = typeof item === 'string' ? item : (item && item.id) || String(idx);
            const label = typeof item === 'string' ? item : `${item.name || id}（${id}）`;
            return h('option', { key: id, value: id }, label);
          }))
        ),
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
          h(UI.Button, { variant: 'primary', size: 'sm', onClick: save, disabled: busy || !provider || !model }, busy ? '保存中…' : '保存并生效'),
          h(UI.Button, {
            variant: 'secondary',
            size: 'sm',
            disabled: busy || !provider || !model,
            title: '把宿主默认模型改成这一对（影响所有没有指定模型的会话）',
            onClick: saveHostDefault
          }, '设为宿主默认'),
          isDirty ? h(UI.Button, {
            variant: 'ghost',
            size: 'sm',
            onClick: () => { setProvider(savedProvider); setModel(savedModel); }
          }, '恢复当前') : null,
          note ? h('span', { className: 'dsmp-mem-hint', role: 'status' }, note) : null
        )
      );
    }

    function PersonaCard() {
      const [roles, setRoles] = React.useState([]);
      const [active, setActive] = React.useState('');
      const [name, setName] = React.useState('');
      const [content, setContent] = React.useState('');
      const [savedContent, setSavedContent] = React.useState('');
      const [note, setNote] = React.useState('');
      const [busy, setBusy] = React.useState(false);

      const loadRole = React.useCallback((roleName) => {
        apiFetch(`/api/dsmp/roles?name=${encodeURIComponent(roleName)}`, { cache: 'no-store' })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setRoles((body.roles || []).filter((row) => !/^readme$/i.test(row.name)));
            setActive((body.current && body.current.name) || '');
            setName(body.name || roleName);
            const text = body.content || '';
            setContent(text);
            setSavedContent(text);
            setNote('');
          })
          .catch((err) => setNote(`读取失败：${err.message}`));
      }, []);

      React.useEffect(() => {
        apiFetch('/api/dsmp/roles', { cache: 'no-store' })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setRoles((body.roles || []).filter((row) => !/^readme$/i.test(row.name)));
            setActive((body.current && body.current.name) || '');
            const preferred = (body.current && body.current.name) || '';
            const rows = body.roles || [];
            const hit = (preferred && rows.find((row) => row && row.name === preferred)) || rows[0];
            if (hit) loadRole(hit.name);
          })
          .catch((err) => setNote(`读取失败：${err.message}`));
      }, [loadRole]);

      const isDirty = content !== savedContent;

      function save() {
        setBusy(true);
        setNote('');
        apiFetch('/api/dsmp/roles', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, content })
        })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            setRoles((body.roles || []).filter((row) => !/^readme$/i.test(row.name)));
            setSavedContent(content);
            const msg = `已保存 ${body.chars} 字（原文件已自动备份）`;
            setNote(msg);
            toastBus.ok(msg);
          })
          .catch((err) => {
            const msg = `保存失败：${err.message}`;
            setNote(msg);
            toastBus.error(msg);
          })
          .finally(() => setBusy(false));
      }

      async function remove() {
        const ok = await confirmBus.ask({
          title: `删除人设卡「${name}」？`,
          message: '删除前会自动保留 .bak-dsmp-* 备份文件，同时清理记忆目录里的对应镜像副本。',
          impact: '正在使用中的当前角色不可删除；如需删除请先在 QQ 连接页切换其他角色。',
          confirmLabel: '确认删除',
          danger: true
        });
        if (!ok) return;
        setBusy(true);
        setNote('');
        apiFetch(`/api/dsmp/roles?name=${encodeURIComponent(name)}`, { method: 'DELETE' })
          .then(async (res) => {
            const body = await res.json();
            if (!res.ok || body.ok === false) throw new Error(body.error || `HTTP ${res.status}`);
            const rows = (body.roles || []).filter((row) => !/^readme$/i.test(row.name));
            setRoles(rows);
            const cleared = (body.mirror && body.mirror.removed) || [];
            const msg = `已删除 ${name}（原文件已备份，镜像清理 ${cleared.length} 个）`;
            setNote(msg);
            toastBus.ok(msg);
            const next = rows.find((row) => row.name === ((body.current && body.current.name) || '')) || rows[0];
            if (next) loadRole(next.name);
          })
          .catch((err) => {
            const msg = `删除失败：${err.message}`;
            setNote(msg);
            toastBus.error(msg);
          })
          .finally(() => setBusy(false));
      }

      return h(UI.Card, {
        title: '人设卡编辑（唯一编辑入口）',
        subtitle: active ? `当前生效角色：${active}（在 QQ 连接页切换角色）` : '编辑并同步人设卡正文',
        actions: h(UI.Chip, { tone: isDirty ? 'warn' : 'ok' }, isDirty ? '未保存' : '已保存')
      },
        h(UI.Select, {
          'aria-label': '选择人设卡',
          style: { width: '100%', marginBottom: 8 },
          value: name,
          onChange: (e) => loadRole(e.target.value)
        }, roles.map((item) => h('option', { key: item.name, value: item.name }, `${item.name}（${fmtBytes(item.size)}）${item.name === active ? ' · 当前' : ''}`))),
        h(UI.Textarea, {
          'aria-label': '人设卡正文',
          style: { width: '100%', minHeight: 180, resize: 'vertical', lineHeight: 1.6 },
          value: content,
          onChange: (e) => setContent(e.target.value)
        }),
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 } },
          h(UI.Button, { variant: 'primary', size: 'sm', onClick: save, disabled: busy || !content.trim() || !isDirty }, busy ? '保存中…' : '保存人设卡'),
          isDirty ? h(UI.Button, { variant: 'ghost', size: 'sm', disabled: busy, onClick: () => setContent(savedContent) }, '放弃修改') : null,
          h(UI.Button, {
            variant: 'danger',
            size: 'sm',
            onClick: remove,
            disabled: busy || !name || name === active,
            title: name === active ? '不能删除当前正在使用的人设卡' : '删除这张卡'
          }, '删除'),
          h('span', { className: 'dsmp-mem-hint' }, `${content.length} / 30000 字`),
          note ? h('span', { className: 'dsmp-mem-hint', role: 'status' }, note) : null
        )
      );
    }

    function ServicesCard({ status }) {
      const [list, setList] = React.useState(null);
      const [busy, setBusy] = React.useState('');
      const [note, setNote] = React.useState('');
      const [detail, setDetail] = React.useState('');
      const legacy = Boolean(status && status.ui && status.ui.legacyWorkbench);

      const load = React.useCallback(() => {
        apiFetch('/api/dsmp/services', { cache: 'no-store' })
          .then((res) => res.json())
          .then((data) => {
            if (!data || data.ok === false) throw new Error((data && data.error) || '读取服务状态失败');
            setList(data.services || []);
          })
          .catch((err) => setNote(String(err && err.message ? err.message : err)));
      }, []);

      React.useEffect(() => { load(); }, [load]);

      const act = async (item, action) => {
        if (action === 'stop') {
          const ok = await confirmBus.ask({
            title: `关闭本地服务「${item.label || item.name}」？`,
            message: '关闭后对应功能将暂时不可用，随时可以再点「启动」恢复。',
            confirmLabel: '确认关闭',
            danger: true
          });
          if (!ok) return;
        }
        setBusy(item.name + ':' + action);
        setNote('');
        setDetail('');
        apiFetch('/api/dsmp/services', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, name: item.name })
        })
          .then((res) => res.json())
          .then((data) => {
            if (!data || data.ok === false) {
              const head = (data && data.error) || (action === 'start' ? '启动失败' : '关闭失败');
              const tail = (data && data.tail ? String(data.tail) : '').trim();
              setDetail(tail);
              throw new Error(head + (data && data.code ? `（退出码 ${data.code}）` : ''));
            }
            if (data.list) setList(data.list.services || []);
            const msg = data.note || (action === 'start' ? '已启动' : '已关闭');
            setNote(msg);
            toastBus.ok(`${item.label || item.name}：${msg}`);
          })
          .catch((err) => {
            const msg = String(err && err.message ? err.message : err);
            setNote(msg);
            toastBus.error(msg);
          })
          .finally(() => setBusy(''));
      };

      const viewLog = (name) => {
        apiFetch('/api/dsmp/services?log=' + encodeURIComponent(name), { cache: 'no-store' })
          .then((res) => res.json())
          .then((data) => {
            const text = String((data && data.text) || '').trim();
            setDetail(text ? text.slice(-4000) : '（日志为空）');
          })
          .catch((err) => setDetail(String(err && err.message ? err.message : err)));
      };

      return h(UI.Card, {
        title: '本地服务',
        subtitle: 'ComfyUI / GPT-SoVITS 空闲 10 分钟由 bridge 自动关闭，此处仅手动启停',
        actions: h(UI.Button, { size: 'sm', variant: 'ghost', onClick: load }, Icons.refresh(16), '刷新')
      },
        !list ? h(UI.Skeleton, { rows: 3, height: 22 }) : null,
        (list || []).filter((item) => item.name !== 'workbench' || legacy).map((item) => h('div', { key: item.name, className: 'dsmp-kv' },
          h('div', { style: { flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 } },
            h(UI.Chip, { tone: item.running ? 'ok' : 'neutral' }, item.running ? '运行中' : '未运行'),
            h('div', { style: { minWidth: 0 } },
              h('div', { style: { fontSize: 13, fontWeight: 600 } }, item.label),
              h('div', { className: 'dsmp-mem-hint' }, item.hint)
            )
          ),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
            h(UI.Button, { size: 'sm', variant: 'secondary', disabled: Boolean(busy) || !item.scriptExists, onClick: () => act(item, 'start') },
              busy === item.name + ':start' ? '启动中…' : '启动'),
            h(UI.Button, { size: 'sm', variant: 'ghost', disabled: Boolean(busy), onClick: () => act(item, 'stop') },
              busy === item.name + ':stop' ? '关闭中…' : '关闭'),
            h(UI.Button, { size: 'sm', variant: 'ghost', title: '查看脚本日志', onClick: () => viewLog(item.name) }, '日志')
          )
        )),
        note ? h('div', { className: 'dsmp-mem-hint', style: { marginTop: 6 } }, note) : null,
        detail ? h('pre', { className: 'dsmp-mono', style: { margin: '8px 0 0', padding: 10, borderRadius: 8, background: 'var(--dsmp-layer2)', border: '1px solid var(--dsmp-line)', maxHeight: 180, overflow: 'auto', whiteSpace: 'pre-wrap' } }, detail) : null
      );
    }

    function WorkbenchButton({ status, onRefresh }) {
      const [busy, setBusy] = React.useState(false);
      const [note, setNote] = React.useState('');
      const url = (status && status.workbench && status.workbench.url) || 'http://127.0.0.1:7351';
      const running = Boolean(status && status.workbench && status.workbench.http === 200);
      async function openIt() {
        if (running) {
          window.open(url, '_blank', 'noopener');
          return;
        }
        setBusy(true);
        setNote('');
        try {
          const res = await apiFetch('/api/dsmp/services', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'start', name: 'workbench' })
          });
          const out = await res.json();
          if (!res.ok || out.ok === false) throw new Error(out.error || `HTTP ${res.status}`);
          setNote('已启动');
          if (onRefresh) onRefresh();
          window.open(url, '_blank', 'noopener');
        } catch (err) {
          setNote(String(err && err.message ? err.message : err));
        } finally {
          setBusy(false);
        }
      }
      return h('span', null,
        h('button', { style: styles.linkBtn, disabled: busy, onClick: openIt }, '旧版工作台（回退）'),
        busy || note ? h('span', { style: { ...styles.dim, marginLeft: 8 } }, busy ? '启动中…' : note) : null
      );
    }

    function MoveCard(props) {
      const status = props.status;
      const [info, setInfo] = React.useState(null);
      const [busy, setBusy] = React.useState('');
      const [note, setNote] = React.useState('');
      const [error, setError] = React.useState('');
      const [pack, setPack] = React.useState(null);
      const [preview, setPreview] = React.useState(null);
      const [targetDir, setTargetDir] = React.useState((status && status.memory && status.memory.dir) || '');
      const [machineName, setMachineName] = React.useState('');

      const loadInfo = React.useCallback(() => {
        apiFetch('/api/dsmp/machine', { cache: 'no-store' })
          .then((r) => r.json())
          .then((d) => { if (d && d.ok !== false) setInfo(d); })
          .catch(() => {});
      }, []);
      React.useEffect(() => { loadInfo(); }, [loadInfo]);

      const exportPack = () => {
        setBusy('export'); setError(''); setNote(''); setPreview(null);
        apiFetch('/api/dsmp/machine/export', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: `dsmp-move-${new Date().toISOString().slice(0, 10)}.zip` })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setNote(`换机包已生成：${d.file}（${(d.bytes / 1024 / 1024).toFixed(2)} MB，${d.files} 个文件）`);
            loadInfo();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const pickFile = (ev) => {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        setBusy('upload'); setError(''); setNote(''); setPreview(null);
        apiFetch(`/api/dsmp/machine/upload?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setPack(d);
            return apiFetch('/api/dsmp/machine/import', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ file: d.file, targetDir, machineName, dryRun: true })
            });
          })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setPreview(d);
            setNote('预检通过：下面是对账结果，确认无误再点「确认导入」');
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const confirmImport = async () => {
        if (!pack) return;
        const ok = await confirmBus.ask({
          title: '确认执行换机包导入？',
          message: `将导入记忆 ${preview ? preview.memoryFiles : '?'} 个文件、会话 ${preview ? preview.sessions : '?'} 个，并改写工作区路径。`,
          impact: '若目标目录已存在会先改名备份再替换；导入后建议重启 DSH 让会话绑定完全刷新。失败会自动回滚。',
          confirmLabel: '确认导入',
          danger: true
        });
        if (!ok) return;
        setBusy('import'); setError(''); setNote('');
        apiFetch('/api/dsmp/machine/import', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ file: pack.file, targetDir, machineName, overwrite: Boolean(preview && preview.targetExists) })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            const msg = `导入完成：记忆 ${d.memoryFiles || 0} 个文件、会话 ${d.sessionFiles || 0} 个文件；新工作区 ${d.newCwd}`;
            setNote(msg);
            toastBus.ok('换机包导入完成');
            setPreview(null);
            loadInfo();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const m = (info && info.machine) || null;
      return h('div', { style: styles.card },
        h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 6 } }, '一键换机'),
        h(Row, { label: '本机' }, m ? `${m.name} · ${String(m.machineId).slice(0, 8)}…` : '未登记（导出时自动生成）', true),
        h(Row, { label: '绑定会话' }, m && m.boundSessionId ? m.boundSessionId : '—', true),
        h(Row, { label: '心跳' }, info && info.lock && info.lock.heartbeatAt ? new Date(info.lock.heartbeatAt).toLocaleString() : '—'),
        h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' } },
          h('button', { style: styles.button, onClick: exportPack, disabled: Boolean(busy) }, busy === 'export' ? '打包中…' : '导出换机包'),
          h('label', { style: { ...styles.button, cursor: 'pointer' } },
            busy === 'upload' ? '读取中…' : '选择换机包…',
            h('input', {
              type: 'file',
              accept: '.zip,application/zip',
              style: { display: 'none' },
              onChange: pickFile,
              disabled: Boolean(busy)
            })
          )
        ),
        h(Row, { label: '导入到' },
          h('input', {
            style: styles.input,
            value: targetDir,
            onChange: (e) => setTargetDir(e.target.value),
            placeholder: '新机器上的记忆目录，如 <DSMP_MEMORY_DIR>'
          }), true),
        h(Row, { label: '新机器名' },
          h('input', {
            style: styles.input,
            value: machineName,
            onChange: (e) => setMachineName(e.target.value),
            placeholder: '可留空，默认用当前计算机名'
          }), true),
        preview ? h('div', { style: { border: `1px solid ${colors.border}`, borderRadius: 8, padding: '8px 10px', margin: '8px 0', fontSize: 12, lineHeight: 1.6 } },
          h('div', null, `包来源：${preview.sourceMachine || '—'} · ${preview.oldCwd || '—'}`),
          h('div', null, `记忆 ${preview.memoryFiles} · 会话 ${preview.sessions} · 人设 ${preview.roleFiles} · 设置 ${preview.hasSettings ? '有' : '无'}`),
          h('div', null, `新工作区：${preview.newCwd}`),
          h('div', { style: { color: preview.targetExists ? 'var(--dsmp-warn)' : 'var(--dsmp-fg-muted)' } },
            preview.targetExists ? '提示：目标目录已存在，确认导入会先备份再替换' : '目标目录不存在，将新建'),
          h('button', { style: { ...styles.button, marginTop: 6 }, onClick: confirmImport, disabled: Boolean(busy) },
            busy === 'import' ? '导入中…' : '确认导入')
        ) : null,
        note ? h('div', { style: { fontSize: 12, opacity: .75, margin: '6px 0' } }, note) : null,
        error ? h('div', { style: styles.error }, error) : null
      );
    }

    function ImportCard() {
      const [busy, setBusy] = React.useState('');
      const [error, setError] = React.useState('');
      const [note, setNote] = React.useState('');
      const [file, setFile] = React.useState(null);
      const [plan, setPlan] = React.useState(null);
      const [choices, setChoices] = React.useState({});
      const [useModel, setUseModel] = React.useState(true);
      const [batches, setBatches] = React.useState([]);

      const loadBatches = React.useCallback(() => {
        apiFetch('/api/dsmp/memory/import/batches', { cache: 'no-store' })
          .then((r) => r.json())
          .then((d) => { if (d && d.ok !== false) setBatches(Array.isArray(d.batches) ? d.batches : []); })
          .catch(() => {});
      }, []);
      React.useEffect(() => { loadBatches(); }, [loadBatches]);

      const planFile = React.useCallback((target, model) => {
        setBusy('plan'); setError('');
        return apiFetch('/api/dsmp/memory/import/plan', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ file: target.file, model })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            const next = {};
            for (const it of d.items || []) {
              next[it.i] = it.status === 'conflict' ? 'skip' : it.status === 'duplicate' ? 'merge' : it.status === 'skip' ? 'skip' : 'write';
            }
            setFile(target);
            setPlan(d);
            setChoices(next);
            const st = d.stats || {};
            const err = st.modelError ? `；模型未参与（${st.modelError}），已用规则整理` : '';
            setNote(`整理完成：新增 ${st.new || 0}、重复 ${st.duplicate || 0}、冲突 ${st.conflict || 0}、跳过 ${st.skip || 0}${err}`);
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      }, []);

      const pickFile = (ev) => {
        const f = ev.target.files && ev.target.files[0];
        ev.target.value = '';
        if (!f) return;
        setBusy('upload'); setError(''); setNote(''); setPlan(null); setFile(null);
        apiFetch(`/api/dsmp/memory/import/upload?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            return planFile(d, useModel);
          })
          .catch((e) => { setError(String(e.message || e)); setBusy(''); });
      };

      const toggleModel = (next) => {
        setUseModel(next);
        if (file) planFile(file, next);
      };

      const confirm = async () => {
        if (!plan || !file) return;
        const items = (plan.items || [])
          .filter((it) => it.status !== 'skip')
          .map((it) => ({
            ...it,
            choice: it.status === 'conflict' ? (choices[it.i] === 'overwrite' ? 'overwrite' : 'skip') : ''
          }))
          .filter((it) => !(it.status === 'conflict' && it.choice === 'skip'));
        if (!items.length) { setNote('没有选中要导入的条目'); return; }
        const ok = await confirmBus.ask({
          title: `确认导入 ${items.length} 条记忆？`,
          message: `来源文件：${file.name || file.file}`,
          impact: '会写入当前记忆库；导入后会生成批次号，可随时在下方一键整批撤销（写作废记录，不物理删除）。',
          confirmLabel: '确认写入',
          danger: true
        });
        if (!ok) return;
        setBusy('apply'); setError(''); setNote('');
        apiFetch('/api/dsmp/memory/import/apply', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ file: file.file, items, batchId: plan.planId, format: plan.format })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            const c = d.counts || {};
            setNote(`导入完成：新增 ${c.new || 0}、合并 ${c.duplicate || 0}、覆盖 ${c.conflict || 0}、跳过 ${c.skip || 0}；批次 ${d.batchId}，可随时撤销`);
            toastBus.ok(`已导入 ${items.length} 条记忆`);
            setPlan(null); setFile(null);
            loadBatches();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const rollback = async (batchId) => {
        const ok = await confirmBus.ask({
          title: '确认撤销该导入批次？',
          message: `批次：${batchId}`,
          impact: '会对该批次写入的新增记忆追加作废记录（不物理删除事件流），可留存审计轨迹。',
          confirmLabel: '撤销批次',
          danger: true
        });
        if (!ok) return;
        setBusy(`rollback:${batchId}`); setError(''); setNote('');
        apiFetch('/api/dsmp/memory/import/rollback', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ batchId })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setNote(d.already ? '这个批次已经撤销过了' : `已撤销批次 ${batchId}（写作废记录，不物理删除）`);
            toastBus.ok(d.already ? '该批次此前已撤销' : '已撤销导入批次');
            loadBatches();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const pending = plan ? (plan.items || []).filter((it) => it.status !== 'skip' && !(it.status === 'conflict' && choices[it.i] !== 'overwrite')).length : 0;
      return h('div', { style: styles.card },
        h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 6 } }, '导入记忆文件'),
        h('p', { style: styles.dim }, '把已有的记忆文件（Lumielle 导出 JSON / 原 DSMP 导出 JSON / txt / md / longterm.jsonl）合并进当前记忆库。先整理预览，确认后才写入；每次导入可整批撤销。'),
        h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' } },
          h('label', { style: { ...styles.button, cursor: 'pointer' } },
            busy === 'upload' ? '上传中…' : '选择记忆文件…',
            h('input', {
              type: 'file',
              accept: '.json,.jsonl,.txt,.md,text/plain,application/json',
              style: { display: 'none' },
              onChange: pickFile,
              disabled: Boolean(busy)
            })
          ),
          h('label', { style: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 } },
            h('input', { type: 'checkbox', checked: useModel, onChange: (e) => toggleModel(e.target.checked), disabled: Boolean(busy) }),
            '用模型整理（config.model；冲突只建议，不自动改旧事实）'
          )
        ),
        file ? h(Row, { label: '已选文件' }, `${file.name || file.file}${file.sha256 ? ' · ' + String(file.sha256).slice(0, 12) + '…' : ''}`, true) : null,
        plan ? h('div', null,
          h('div', { style: { fontSize: 12, opacity: .8, margin: '6px 0' } },
            `格式 ${plan.format || '—'} · 共 ${plan.items.length} 条 · 新增 ${plan.stats.new || 0} / 重复 ${plan.stats.duplicate || 0} / 冲突 ${plan.stats.conflict || 0} / 跳过 ${plan.stats.skip || 0}`),
          h('div', { style: { maxHeight: 240, overflow: 'auto', border: '1px solid var(--dsmp-line)', borderRadius: 8, margin: '6px 0' } },
            ...(plan.items || []).slice(0, 300).map((it) => {
              const label = it.status === 'new' ? '新增' : it.status === 'duplicate' ? '重复' : it.status === 'conflict' ? '冲突' : '跳过';
              return h('div', { key: it.i, style: { display: 'flex', gap: 8, alignItems: 'center', padding: '5px 8px', borderBottom: '1px solid var(--dsmp-line)', fontSize: 12 } },
                h('span', { style: { width: 54, opacity: .65, flex: 'none' } }, String(it.ref || `#${it.i + 1}`).slice(0, 12)),
                h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: it.value }, it.value),
                h('span', { style: { width: 34, flex: 'none', opacity: .7 } }, label),
                it.status === 'conflict'
                  ? h('select', {
                      style: { ...styles.input, width: 120, flex: 'none', fontSize: 12 },
                      value: choices[it.i] || 'skip',
                      onChange: (e) => setChoices((prev) => ({ ...prev, [it.i]: e.target.value }))
                    },
                    h('option', { value: 'skip' }, '保留旧事实'),
                    h('option', { value: 'overwrite' }, '用新值覆盖'))
                  : it.status === 'duplicate'
                    ? h('span', { style: { width: 96, flex: 'none', opacity: .65 } }, '合并（提及）')
                    : h('span', { style: { width: 96, flex: 'none', opacity: .65 } }, it.status === 'new' ? '直接写入' : '不导入')
              );
            })
          ),
          plan.items.length > 300 ? h('div', { style: { fontSize: 12, opacity: .6, marginBottom: 4 } }, `预览仅显示前 300 条，实际共 ${plan.items.length} 条；确认导入会按全部条目执行。`) : null,
          h('div', { style: { display: 'flex', gap: 8, marginTop: 6 } },
            h('button', { style: styles.button, onClick: confirm, disabled: Boolean(busy) || pending === 0 }, busy === 'apply' ? '导入中…' : `确认导入 ${pending} 条`),
            h('button', { style: styles.button, onClick: () => planFile(file, useModel), disabled: Boolean(busy) }, '重新整理'))
        ) : null,
        batches.length ? h('div', { style: { marginTop: 10, fontSize: 12 } },
          h('div', { style: { opacity: .7, marginBottom: 4 } }, '最近导入'),
          ...batches.slice(0, 6).map((b) => h('div', { key: b.id, style: { display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0' } },
            h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
              `${new Date(b.at).toLocaleString()} · ${b.file || '—'} · 新增 ${(b.counts && b.counts.new) || 0} / 合并 ${(b.counts && b.counts.duplicate) || 0}${(b.counts && b.counts.conflict) ? ` / 覆盖 ${b.counts.conflict}` : ''}`),
            b.rolledBackAt
              ? h('span', { style: { opacity: .55 } }, '已撤销')
              : h('button', { style: { ...styles.button, padding: '2px 8px', fontSize: 12 }, onClick: () => rollback(b.id), disabled: Boolean(busy) }, busy === `rollback:${b.id}` ? '撤销中…' : '撤销')
          ))
        ) : null,
        note ? h('div', { style: { fontSize: 12, opacity: .75, margin: '6px 0' } }, note) : null,
        error ? h('div', { style: styles.error }, error) : null
      );
    }

    function BackupCard(props) {
      const [info, setInfo] = React.useState(null);
      const [busy, setBusy] = React.useState('');
      const [note, setNote] = React.useState('');
      const [error, setError] = React.useState('');
      const [preview, setPreview] = React.useState(null);
      const [dirDraft, setDirDraft] = React.useState(null);

      const load = React.useCallback(() => {
        apiFetch('/api/dsmp/backup', { cache: 'no-store' })
          .then((r) => r.json())
          .then((d) => {
            if (d && d.ok !== false) {
              setInfo(d);
              setDirDraft((prev) => (prev === null ? String(d.configured || '') : prev));
            }
          })
          .catch(() => {});
      }, []);
      React.useEffect(() => { load(); }, [load]);

      const runNow = () => {
        setBusy('now'); setError(''); setNote(''); setPreview(null);
        apiFetch('/api/dsmp/backup/now', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ env: 'panel' })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            const mb = (d.backup.bytes / 1024 / 1024).toFixed(2);
            setNote(`已备份：${d.backup.name}（${mb} MB，${d.backup.files || '?'} 个文件）${d.removed && d.removed.length ? `；清理旧包 ${d.removed.length} 份` : ''}`);
            load();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const pickDir = () => {
        setBusy('pick'); setError(''); setNote('');
        apiFetch('/api/dsmp/backup/pick-dir', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}'
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            if (d.cancelled) { setNote('已取消选择'); return; }
            setDirDraft(d.path);
            setNote(`已选择：${d.path}（点「保存路径」生效）`);
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const saveDir = () => {
        setBusy('dir'); setError(''); setNote('');
        apiFetch('/api/dsmp/settings', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ backup: { dir: String(dirDraft || '').trim() } })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setNote('备份目录已保存；下一次备份会写到新目录');
            load();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const resetDir = () => {
        setDirDraft(''); setBusy('dir'); setError(''); setNote('');
        apiFetch('/api/dsmp/settings', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ backup: { dir: '' } })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setNote('已恢复默认备份目录');
            load();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const askRestore = (item) => {
        setBusy('preview'); setError(''); setNote(''); setPreview(null);
        apiFetch('/api/dsmp/backup/restore', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ file: item.file, dryRun: true })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setPreview({ item, plan: d.plan });
            setNote('预检通过：恢复会把现有记忆目录整体改名备份，再替换成包里的内容。');
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const confirmRestore = async () => {
        if (!preview) return;
        const ok = await confirmBus.ask({
          title: '确认从备份恢复记忆目录？',
          message: `将把包内记忆（${preview.plan.memoryFiles} 个文件）与人设（${preview.plan.roleFiles} 个文件）恢复到当前记忆目录。`,
          impact: '会先把当前记忆目录整体改名为 .before-restore-* 备份，不物理删除任何文件；回滚只需改回原名。无需重启，恢复后刷新即可。',
          confirmLabel: '确认恢复',
          danger: true
        });
        if (!ok) return;
        setBusy('restore'); setError(''); setNote('');
        apiFetch('/api/dsmp/backup/restore', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ file: preview.item.file, overwrite: true })
        })
          .then(async (r) => {
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
            setNote(`恢复完成：记忆 ${d.restored.memoryFiles} · 人设 ${d.restored.roleFiles} · 工作区 ${d.restored.workspaceFiles}；旧目录留在 ${d.safetyDir}`);
            toastBus.ok('备份恢复完成');
            setPreview(null);
            load();
          })
          .catch((e) => setError(String(e.message || e)))
          .finally(() => setBusy(''));
      };

      const items = (info && info.items) || [];
      return h('div', { style: styles.card },
        h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 6 } }, '备份与恢复'),
        h(Row, { label: '备份目录' }, (info && info.root) || '读取中…', true),
        h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 2px' } },
          h('input', {
            style: { ...styles.input, flex: '1 1 260px', minWidth: 180 },
            value: dirDraft === null ? '' : dirDraft,
            placeholder: `默认：${(info && info.defaultRoot) || '<DSH_HOME>/dsmp/backups'}`,
            onChange: (e) => setDirDraft(e.target.value)
          }),
          h('button', { style: styles.button, onClick: pickDir, disabled: Boolean(busy) }, busy === 'pick' ? '选择中…' : '浏览…'),
          h('button', { style: styles.button, onClick: saveDir, disabled: Boolean(busy) || dirDraft === null }, busy === 'dir' ? '保存中…' : '保存路径'),
          h('button', { style: styles.linkBtnOn, onClick: resetDir, disabled: Boolean(busy) }, '恢复默认')
        ),
        h('div', { style: { fontSize: 11, opacity: .65, margin: '2px 0 8px' } },
          '留空=用默认目录；自定义目录会在首次备份时自动创建。'),
        h(Row, { label: '已有备份' }, `${(info && info.count) || 0} 份 · 只保留最近 ${(info && info.keep) || 2} 份`),
        h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' } },
          h('button', { style: styles.button, onClick: runNow, disabled: Boolean(busy) },
            busy === 'now' ? '备份中…' : '立即备份'),
          h('button', { style: styles.linkBtnOn, onClick: load, disabled: Boolean(busy) }, '刷新列表')
        ),
        items.slice(0, 5).map((item) => h('div', {
          key: item.file,
          style: { display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', borderTop: `1px solid ${colors.border}`, fontSize: 12 }
        },
          h('span', { style: { flex: 1, wordBreak: 'break-all' } },
            `${item.name} · ${(item.bytes / 1024 / 1024).toFixed(2)} MB · ${new Date(item.at).toLocaleString()}`),
          h('button', { style: styles.linkBtnOn, disabled: Boolean(busy), onClick: () => askRestore(item) }, '恢复…')
        )),
        !items.length ? h('div', { style: { fontSize: 12, opacity: .7 } }, '还没有备份，点「立即备份」生成第一份。') : null,
        preview ? h('div', { style: { border: `1px solid ${colors.border}`, borderRadius: 8, padding: '8px 10px', margin: '8px 0', fontSize: 12, lineHeight: 1.6 } },
          h('div', null, `包内：记忆 ${preview.plan.memoryFiles} · 人设 ${preview.plan.roleFiles} · 工作区 ${preview.plan.workspaceFiles}`),
          h('div', null, `来源：${preview.plan.source || '—'} · ${preview.plan.createdAt || '—'}`),
          h('div', { style: { color: 'var(--dsmp-warn)' } }, '提示：确认后会先把当前记忆目录改名为 .before-restore-*，再替换；不删除任何东西。'),
          h('button', { style: { ...styles.button, marginTop: 6 }, onClick: confirmRestore, disabled: Boolean(busy) },
            busy === 'restore' ? '恢复中…' : '确认恢复')
        ) : null,
        note ? h('div', { style: { fontSize: 12, opacity: .75, margin: '6px 0', wordBreak: 'break-all' } }, note) : null,
        error ? h('div', { style: styles.error }, error) : null
      );
    }

    function DiagnosticsCard() {
      const [open, setOpen] = React.useState(false);
      const [data, setData] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [err, setErr] = React.useState('');
      const load = React.useCallback(async () => {
        setBusy(true);
        setErr('');
        try {
          const res = await apiFetch('/api/dsmp/diagnostics', { cache: 'no-store' });
          const body = await res.json();
          if (!res.ok || !body || body.ok === false) throw new Error((body && body.error) || `HTTP ${res.status}`);
          setData(body);
        } catch (e) {
          setErr(String(e && e.message ? e.message : e));
        } finally {
          setBusy(false);
        }
      }, []);
      React.useEffect(() => { if (open && !data && !busy) load(); }, [open, data, busy, load]);
      const copySummary = () => {
        const text = buildSanitizedDiagnostics(data);
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => toastBus.ok('已复制脱敏诊断摘要（不含令牌与绝对路径）')).catch(() => toastBus.error('复制失败'));
        }
      };
      const portText = (row) => `${row.port} ${row.state === 'open' ? '通' : row.state === 'refused' ? '未监听' : row.state}`;
      return h(UI.Card, {
        title: '诊断与自检',
        subtitle: data ? `更新于 ${String(data.at || '').slice(11, 19)}` : '端口 / 租约 / 锁 / 自检 / 日志尾部（绝不展示令牌）',
        actions: h('div', { className: 'dsmp-card-actions' },
          data ? h(UI.Button, { size: 'sm', variant: 'secondary', onClick: copySummary }, Icons.copy(16), '复制脱敏摘要') : null,
          h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => setOpen(!open) }, open ? '收起诊断' : '展开诊断')
        )
      },
        open ? h('div', { style: { display: 'grid', gap: 8 } },
          busy ? h(UI.Skeleton, { rows: 4, height: 16 }) : null,
          err ? h(UI.Banner, { tone: 'danger', onRetry: load }, err) : null,
          data ? h('div', null,
            h(UI.KV, { label: '端口', value: (data.ports || []).map(portText).join(' · ') || '—' }),
            h(UI.KV, { label: '租约', value: data.lease ? `owner=${data.lease.owner || '?'} · live=${Boolean(data.lease.live)} · mine=${Boolean(data.lease.mine)}` : '—' }),
            h(UI.KV, { label: '残留锁', value: (data.locks || []).length ? `${data.locks.length} 个（死锁会在下次写入口抢占）` : '无' }),
            h(UI.KV, { label: '临时标记', value: (data.transient || []).length ? data.transient.map((row) => row.label).join('、') : '无' }),
            h(UI.KV, { label: '自检', value: (data.selfCheck || []).map((row) => `${row.ok ? '正常' : '异常'}:${row.label}`).join(' · ') || '—' }),
            (data.logs || []).map((row, idx) => {
              const isObj = row && typeof row === 'object';
              const key = (isObj && (row.file || row.name)) || `log-${idx}`;
              const title = isObj ? `${row.name || row.file || '日志'} · ${String(row.at || '').slice(0, 19).replace('T', ' ')}` : `日志 #${idx + 1}`;
              const body = isObj ? (row.tail || '') : String(row || '');
              return h('div', { key, style: { marginTop: 8 } },
                h('div', { className: 'dsmp-mem-hint' }, title),
                h('pre', { className: 'dsmp-mono', style: { whiteSpace: 'pre-wrap', margin: '4px 0 0', padding: 8, borderRadius: 8, background: 'var(--dsmp-layer2)', maxHeight: 150, overflow: 'auto' } }, body)
              );
            })
          ) : null,
          h('div', { style: { display: 'flex', gap: 8 } },
            h(UI.Button, { size: 'sm', variant: 'secondary', onClick: load, disabled: busy }, busy ? '读取中…' : '重新读取')
          )
        ) : null
      );
    }

    function MemoryControls({ status, reload }) {
      const memory = status?.memory || {};
      const kernel = status?.kernel || {};
      const kernelLabel = kernel.name ? `${kernel.name} ${kernel.version || ''}`.trim() : 'Rune';
      const dsmp = memory.quota?.dsmp || {};
      const bridge = memory.quota?.bridge || {};
      const review = memory.review || {};
      const modeLabel = { off: '关闭', shadow: '预演', write: '写入' };
      const [draft, setDraft] = React.useState(null);
      const [pending, setPending] = React.useState(false);
      const [message, setMessage] = React.useState('');
      const active = draft || {
        dailyLimitEnabled: dsmp.dailyLimitEnabled !== false, maxPerDay: dsmp.maxPerDay ?? 20, maxTotal: dsmp.maxTotal ?? 600,
        strategy: ['legacy', 'mentions', 'writeback'].includes(review.strategy) ? review.strategy : 'legacy', mode: review.strategy === 'mentions' && review.mode === 'write' ? 'shadow' : (review.mode || 'off'),
        semantic: review.semantic !== false, decay: review.decay !== false,
        nightlyLimit: review.nightlyLimit ?? 10, observationDays: review.observationDays ?? 30
      };
      const change = (key, value) => setDraft({ ...active, [key]: value });
      const numberField = (label, key, min, max) => h('label', { key, style: { display: 'inline-flex', gap: 5, alignItems: 'center' } },
        label, h('input', { type: 'number', min, max, required: true, style: { ...styles.input, width: 75 },
          value: active[key], onChange: (event) => change(key, event.target.value) }));
      const toggle = (label, key) => h('label', { style: { display: 'inline-flex', gap: 5, alignItems: 'center' } },
        h('input', { type: 'checkbox', checked: active[key], onChange: (event) => change(key, event.target.checked) }), label);
      const quotaOf = (q) => q.dailyLimitEnabled === false ? '每日不限' : `每日 ${q.maxPerDay ?? '—'} 条`;
      const submit = async (event) => {
        event.preventDefault();
        setPending(true);
        setMessage('');
        try {
          const response = await apiFetch('/api/dsmp/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ memory: {
              selfWriteControl: { dailyLimitEnabled: active.dailyLimitEnabled, maxPerDay: Number(active.maxPerDay), maxTotal: Number(active.maxTotal) },
              review: { strategy: active.strategy, mode: active.mode, semantic: active.semantic, decay: active.decay,
                nightlyLimit: Number(active.nightlyLimit), observationDays: Number(active.observationDays) }
            } })
          });
          const result = await response.json();
          if (!response.ok || !result.ok) throw new Error(result.error || `HTTP ${response.status}`);
          setDraft(null);
          setMessage('设置已保存');
          if (reload) reload();
        } catch (error) {
          setMessage(String(error?.message || error));
        } finally {
          setPending(false);
        }
      };

      return h('form', { onSubmit: submit, style: { display: 'grid', gap: 8 } },
        h('div', { style: styles.dim },
          `记忆内核 ${kernelLabel}（产品 Lumielle${status?.version ? ` ${status.version}` : ''}）`),
        h('div', { style: styles.dim },
          `今日自写 ${memory.quota?.today ?? '—'} 条 · 累计 ${memory.quota?.total ?? '—'} 条`),
        h('div', { style: styles.dim },
          `DSH 工具 ${quotaOf(dsmp)} / 累计 ${dsmp.maxTotal ?? '—'} · QQ 桥接 ${quotaOf(bridge)} / 累计 ${bridge.maxTotal ?? '—'}`),
        h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
          toggle('启用每日上限', 'dailyLimitEnabled'),
          active.dailyLimitEnabled ? numberField('每日条数', 'maxPerDay', 1, 50) : null,
          numberField('累计上限', 'maxTotal', 10, 5000)),
        h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
          h('label', null, '复习依据 ', h('select', { style: styles.input, value: active.strategy,
            onChange: (event) => {
              const strategy = event.target.value;
              setDraft({ ...active, strategy, mode: strategy === 'mentions' && active.mode === 'write' ? 'shadow' : active.mode });
            } }, h('option', { value: 'legacy' }, '近期召回'), h('option', { value: 'mentions' }, '双方实际提及'),
            h('option', { value: 'writeback' }, '夜间回写'))),
          h('label', null, '复习模式 ', h('select', { style: styles.input, value: active.mode, onChange: (event) => change('mode', event.target.value) },
            h('option', { value: 'off' }, '关闭'), h('option', { value: 'shadow' }, '预演'),
            active.strategy !== 'mentions' ? h('option', { value: 'write' }, '写入') : null)),
          toggle('语义提及', 'semantic'), toggle('未召回降权', 'decay'),
          numberField('单晚最多复习', 'nightlyLimit', 1, 20), numberField('观测天数', 'observationDays', 1, 90)),
        h('div', { style: styles.dim }, `实际复习模式 ${modeLabel[review.effectiveMode] || '—'}${review.mode === 'write' && review.effectiveMode !== 'write' ? ' · 当前评分设置尚未允许写入' : ''}`),
        h('div', null, h('button', { type: 'submit', style: styles.linkBtnOn, disabled: !draft || pending }, pending ? '保存中…' : '保存记忆设置'),
          message ? h('span', { style: styles.dim, role: 'status' }, ` ${message}`) : null)
      );
    }

    function SettingsTab({ status, reload, onOpenMemory, scale, onScale, focusGroup = '' }) {
      const [search, setSearch] = React.useState('');
      const [openMap, setOpenMap] = React.useState(() => {
        const saved = storageGetJson(STORAGE_KEYS.settingsOpen, null);
        return saved && typeof saved === 'object'
          ? saved
          : { appearance: true, model: true, persona: true, memory: true, services: false, about: false };
      });

      React.useEffect(() => {
        if (!focusGroup) return;
        setOpenMap((prev) => {
          const next = { ...prev, [focusGroup]: true };
          storageSetJson(STORAGE_KEYS.settingsOpen, next);
          return next;
        });
      }, [focusGroup]);

      const toggleGroup = (id) => {
        setOpenMap((prev) => {
          const next = { ...prev, [id]: !prev[id] };
          storageSetJson(STORAGE_KEYS.settingsOpen, next);
          return next;
        });
      };

      const q = search.trim().toLowerCase();
      const groups = [
        {
          id: 'appearance',
          title: '外观',
          subtitle: `当前缩放 ${scale}% · 主题跟随 DSH`,
          badge: `${scale}%`,
          keywords: '外观 缩放 字体 主题 深浅色 zoom scale appearance theme',
          body: () => h(UI.Card, { title: '界面缩放与主题', subtitle: '深浅色与字体自动跟随 DSH 系统外观设置' },
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
              h('span', { className: 'dsmp-field-label' }, '界面缩放'),
              h(UI.Select, {
                'aria-label': '界面缩放比例',
                value: scale,
                onChange: (e) => { onScale(Number(e.target.value)); toastBus.ok(`缩放已设为 ${e.target.value}%`); }
              }, ...[80, 90, 100, 110, 125, 140, 160].map((n) => h('option', { value: n, key: n }, n + '%'))),
              h(UI.Button, { size: 'sm', variant: 'secondary', disabled: scale === 100, onClick: () => { onScale(100); toastBus.ok('已恢复 100% 默认缩放'); } }, '恢复默认')
            )
          )
        },
        {
          id: 'model',
          title: '模型',
          subtitle: '配置面板与 QQ 会话使用的默认模型',
          keywords: '模型 api provider model deepseek 宿主默认',
          body: () => h(ModelCard, null)
        },
        {
          id: 'persona',
          title: '角色',
          subtitle: '唯一角色卡正文编辑与删除入口',
          keywords: '角色 人设卡 persona role 编辑 备份 删除',
          body: () => h(PersonaCard, null)
        },
        {
          id: 'memory',
          title: '记忆与数据',
          subtitle: '记忆策略跳转、旧工作台回退与备份/换机/导入危险区',
          keywords: '记忆 配置 工作台 回退 备份 恢复 换机 导入 危险区 backup move import',
          body: () => h('div', { style: { display: 'grid', gap: 12 } },
            h(UI.Card, { title: '记忆配置与旧版回退', subtitle: '记忆运行参数统一在「记忆 → 高级 → 生效配置」编辑' },
              h('div', { className: 'dsmp-actions' },
                h(UI.Button, { size: 'sm', variant: 'primary', onClick: () => onOpenMemory('config') }, Icons.external(16), '打开记忆生效配置'),
                h(WorkbenchButton, { status, onRefresh: reload })
              )
            ),
            h('div', { className: 'dsmp-danger-zone' },
              h('div', { className: 'dsmp-danger-zone-head' },
                Icons.alert(16),
                h('strong', null, '数据危险区（备份恢复 / 一键换机 / 记忆导入）')
              ),
              h('p', { className: 'dsmp-mem-hint', style: { margin: 0 } },
                '以下操作会写入或替换记忆目录。执行前均会先预检并要求二次确认：备份恢复与换机导入会先把原目录改名留底（不物理删除），记忆导入支持按批次整批撤销；换机导入后建议重启 DSH。'),
              h(BackupCard, null),
              h(MoveCard, { status }),
              h(ImportCard, null)
            )
          )
        },
        {
          id: 'services',
          title: '服务与诊断',
          subtitle: 'QQ/绘图/语音本地服务启停与脱敏诊断',
          keywords: '服务 诊断 自检 端口 租约 日志 comfyui sovits qq service diagnostics',
          body: () => h('div', { style: { display: 'grid', gap: 12 } },
            h(ServicesCard, { status }),
            h(DiagnosticsCard, null)
          )
        },
        {
          id: 'about',
          title: '关于',
          subtitle: `${(status && status.name) || 'Lumielle'} ${(status && status.version) || '2.3.8'} · ${(status && status.kernel && status.kernel.name) || 'Rune'} ${(status && status.kernel && status.kernel.version) || '3.1.3'}`,
          badge: (status && status.version) || '2.3.8',
          keywords: '关于 版本 产品 lumielle 星语 内核 rune 快捷键 about version kernel shortcut',
          body: () => h(UI.Card, { title: 'Lumielle（星语）' },
            h(UI.KV, { label: '产品版本', value: `${(status && status.name) || 'Lumielle'} ${(status && status.version) || '2.3.8'}`, mono: true }),
            h(UI.KV, {
              label: '记忆内核',
              value: `${(status && status.kernel && status.kernel.name) || 'Rune'} ${(status && status.kernel && status.kernel.version) || '3.1.3'}（${(status && status.kernel && status.kernel.packageName) || '@local/deepseek-memory'}）`,
              mono: true
            }),
            h(UI.KV, { label: '当前模式', value: status ? modeText(status.mode) : '—' }),
            h(UI.KV, { label: '数据边界', value: '仅读写配置的记忆目录与 DSH 本地会话，无外部遥测与第三方 CDN 依赖。' }),
            h(UI.KV, { label: '全局快捷键', value: 'Ctrl/Cmd+K 全局搜索 · Esc 关闭弹层/全屏 · ? 查看全部快捷键' })
          )
        }
      ];

      const visible = q
        ? groups.filter((g) => `${g.title} ${g.subtitle} ${g.keywords}`.toLowerCase().includes(q))
        : groups;

      return h('div', { className: 'dsmp-page-content' },
        h('div', { className: 'dsmp-section-header' },
          h('h2', null, '设置'),
          h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flex: '0 1 320px' } },
            h(UI.Input, {
              style: { flex: '1 1 200px' },
              value: search,
              placeholder: '搜索设置项（缩放 / 模型 / 角色 / 备份 / 诊断）…',
              'aria-label': '搜索设置项',
              onChange: (e) => setSearch(e.target.value)
            }),
            search ? h(UI.Button, { size: 'sm', variant: 'ghost', onClick: () => setSearch('') }, '清除') : null
          )
        ),
        visible.length
          ? visible.map((g) => h(UI.Section, {
              key: g.id,
              title: g.title,
              subtitle: g.subtitle,
              badge: g.badge,
              open: Boolean(q) || Boolean(openMap[g.id]),
              onToggle: () => toggleGroup(g.id)
            }, g.body()))
          : h(UI.EmptyState, {
              title: '没有匹配的设置项',
              description: '可尝试搜索「缩放」「模型」「角色」「备份」「换机」「导入」「服务」或「诊断」。',
              actionLabel: '清空搜索',
              onAction: () => setSearch('')
            })
      );
    }

    const QQ_SECTIONS = [
      ['overview', '概览'], ['sessions', '会话'], ['persona', '角色'], ['sim', '仿真'],
      ['slang', '黑话'], ['access', '访问'], ['usage', '账单'], ['ops', '运维']
    ];
    const QQ_CONSOLE_PAGE = {
      overview: 'overview', sessions: 'sessions', persona: 'persona', sim: 'social-v2',
      slang: 'slang', access: 'access', usage: 'usage', ops: 'operations'
    };
    function qqObjLine(obj) {
      if (!obj || typeof obj !== 'object') return '—';
      return Object.entries(obj).map(([k, v]) => k + '=' + (v && typeof v === 'object' ? JSON.stringify(v) : String(v))).join(' · ') || '—';
    }
    function qqTime(ms) {
      if (!ms) return '—';
      try { return new Date(ms).toLocaleString('zh-CN', { hour12: false }); } catch { return String(ms); }
    }
    function QqChannelTab({ initialSection = 'overview', onSectionChange, onOpenSettings, onOpenMemory } = {}) {
      const [channel, setChannel] = React.useState(null);
      const [section, setSection] = React.useState(() => (QQ_SECTION_IDS.includes(initialSection) ? initialSection : 'overview'));
      const [sec, setSec] = React.useState(null);
      const [error, setError] = React.useState(null);
      const [notice, setNotice] = React.useState(null);
      const [busy, setBusy] = React.useState('');
      const [loadingSec, setLoadingSec] = React.useState(false);
      const [wlPriv, setWlPriv] = React.useState('');
      const [wlGroup, setWlGroup] = React.useState('');
      const [testKind, setTestKind] = React.useState('private');
      const [testId, setTestId] = React.useState('');
      const [testMsg, setTestMsg] = React.useState('');
      const [testConfirm, setTestConfirm] = React.useState('');
      const [restartConfirm, setRestartConfirm] = React.useState('');
      const [limitDraft, setLimitDraft] = React.useState({});
      const [links, setLinks] = React.useState({ console: '', snowluma: '' });
      const [tblQuery, setTblQuery] = React.useState('');
      const [tblSort, setTblSort] = React.useState({ key: '', dir: 'desc' });

      React.useEffect(() => {
        if (initialSection && QQ_SECTION_IDS.includes(initialSection)) setSection(initialSection);
      }, [initialSection]);

      const selectSection = (next) => {
        setSection(next);
        setTblQuery('');
        setTblSort({ key: '', dir: 'desc' });
        if (onSectionChange) onSectionChange(next);
      };

      const loadChannel = React.useCallback(async () => {
        try {
          const res = await apiFetch('/api/dsmp/qq/channel', { cache: 'no-store' });
          const j = await res.json();
          if (!res.ok || j.ok === false) throw new Error((j && j.error) || ('HTTP ' + res.status));
          setChannel(j);
        } catch (err) { setError(String(err && err.message ? err.message : err)); }
      }, []);
      const loadSection = React.useCallback(async (name) => {
        setLoadingSec(true);
        try {
          const res = await apiFetch('/api/dsmp/qq/' + name, { cache: 'no-store' });
          const j = await res.json();
          if (!res.ok) throw new Error((j && j.error) || ('HTTP ' + res.status));
          setSec(j);
          if (j && j.ok === false) setError(j.error || j.code || '桥接读取失败');
          else setError(null);
        } catch (err) { setError(String(err && err.message ? err.message : err)); }
        finally { setLoadingSec(false); }
      }, []);
      React.useEffect(() => { loadChannel(); }, [loadChannel]);
      React.useEffect(() => { loadSection(section); }, [section, loadSection]);
      const loadLinks = React.useCallback(async (page) => {
        try {
          const res = await apiFetch('/api/dsmp/qq/console-url', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ page: page || '' })
          });
          const j = await res.json();
          if (!res.ok || j.ok === false) return null;
          setLinks((prev) => ({ console: j.url || prev.console, snowluma: j.snowlumaUrl || prev.snowluma }));
          return j;
        } catch { return null; }
      }, []);
      React.useEffect(() => { loadLinks(''); }, [loadLinks]);
      const refreshAll = async () => { await loadChannel(); await loadSection(section); };

      const gatewayPost = async (action, extra) => {
        if (action === 'halt') {
          const ok = await confirmBus.ask({
            title: '停止 QQ 网关和桥接？',
            message: '停止后将断开 QQ 消息收发，直至重新启动网关。',
            impact: '仅停止本地桥接与网关进程，不会改动历史聊天或记忆数据。',
            confirmLabel: '确认停止',
            danger: true
          });
          if (!ok) return;
        } else if (action === 'set-active') {
          const ok = await confirmBus.ask({
            title: `将期望网关切换为「${extra && extra.name}」？`,
            message: '切换期望网关会影响后续启动的 QQ 连接通道。',
            impact: '需契约自检通过后才允许生效；如正在运行，重启网关后生效。',
            confirmLabel: '确认设为期望'
          });
          if (!ok) return;
        }
        setBusy(action);
        setError(null);
        try {
          const res = await apiFetch('/api/dsmp/qq/channel', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(Object.assign({ action }, extra || {}))
          });
          const j = await res.json();
          if (!res.ok) throw new Error((j && j.error) || ('HTTP ' + res.status));
          if (j && j.ok === false) throw new Error(j.error || j.code || '操作失败');
          toastBus.ok(action === 'halt' ? '已停止网关' : action === 'boot' ? '已启动网关并连接桥接' : action === 'probe' ? '契约自检完成' : '网关设置已更新');
          await refreshAll();
        } catch (err) {
          const msg = String(err && err.message ? err.message : err);
          setError(msg);
          toastBus.error(msg);
        } finally { setBusy(''); }
      };

      const qqWrite = async (op, extra) => {
        if (op === 'mode') {
          const ok = await confirmBus.ask({
            title: `切换 QQ 运行模式为「${extra && extra.mode}」？`,
            message: '运行模式决定消息如何路由到 Agent 与二代仿真。',
            impact: '改动立即生效，可能改变当前会话的响应策略。',
            confirmLabel: '确认切换'
          });
          if (!ok) return null;
        }
        setBusy(op);
        setError(null);
        setNotice(null);
        try {
          const res = await apiFetch('/api/dsmp/qq/write', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(Object.assign({ op }, extra || {}))
          });
          const j = await res.json();
          if (!res.ok) throw new Error((j && j.error) || ('HTTP ' + res.status));
          if (j && j.ok === false) throw new Error(j.error || j.code || '操作失败');
          await refreshAll();
          const warnings = j && j.data && Array.isArray(j.data.warnings) ? j.data.warnings : [];
          const msg = warnings.length ? warnings.join('；') : '已保存';
          setNotice(msg);
          if (warnings.length) toastBus.warn(msg); else toastBus.ok('已保存');
          return j;
        } catch (err) {
          const msg = String(err && err.message ? err.message : err);
          setError(msg);
          toastBus.error(msg);
          return null;
        } finally { setBusy(''); }
      };

      const openLink = (url) => {
        if (!url) return false;
        try { window.open(url, '_blank', 'noopener'); return true; } catch { return false; }
      };
      const withPage = (base, page) => {
        if (!base || !page) return base || '';
        try { const u = new URL(base); u.hash = page; return u.href; } catch { return base; }
      };
      const openConsole = async (page) => {
        setError(null);
        const prefetched = withPage(links.console, page);
        if (prefetched && openLink(prefetched)) return;
        const j = await loadLinks(page);
        if (j && j.url) { if (!openLink(j.url)) setNotice('控制台地址：' + j.url); return; }
        setError('控制台地址还没就绪，稍后再试。');
      };
      const openSnowluma = async () => {
        setError(null);
        if (links.snowluma && openLink(links.snowluma)) return;
        const j = await loadLinks('');
        if (j && j.snowlumaUrl) { if (!openLink(j.snowlumaUrl)) setNotice('SnowLuma 控制台地址：' + j.snowlumaUrl); return; }
        setError('没读到 SnowLuma 控制台地址（默认 127.0.0.1:5099），检查 SnowLuma/config/runtime.json。');
      };

      const d = sec && sec.ok !== false ? sec : null;
      const profiles = (channel && channel.profiles) || [];
      const bridge = channel && channel.bridge;
      const bridgeOk = !!(bridge && bridge.alive);
      const totalUnread = section === 'sessions' && d && Array.isArray(d.rows)
        ? d.rows.reduce((sum, r) => sum + (Number(r.unread) || 0), 0)
        : null;

      // 4 组导航（覆盖全部 8 个 section）
      const QQ_GROUPS = [
        { id: 'ops-group', label: '总览与运维', items: [['overview', '总览'], ['usage', 'QQ 用量'], ['ops', '运维与网关']] },
        { id: 'msg-group', label: '消息', items: [['sessions', '传输会话'], ['slang', '黑话词库']] },
        { id: 'auth-group', label: '账号与权限', items: [['persona', '角色'], ['access', '白名单与安全']] },
        { id: 'sim-group', label: '仿真', items: [['sim', '二代仿真']] }
      ];
      const activeGroup = QQ_GROUPS.find((g) => g.items.some(([id]) => id === section)) || QQ_GROUPS[0];

      const withoutValue = (list, value) => (list || []).map(String).filter((x) => x !== String(value));
      const confirmIfEmptyWl = async (label, nextList) => {
        if (nextList.length > 0) return true;
        return confirmBus.ask({
          title: `清空${label}？`,
          message: `移除最后一条后，${label}将变为空。`,
          impact: '白名单为空时，对应渠道的所有入站消息都会被桥接忽略。',
          confirmLabel: '确认移除',
          danger: true
        });
      };

      const overviewWlSave = (kind, list) => qqWrite('whitelist', kind === 'private'
        ? { allow: { private: list }, ownerQQ: d.ownerQQ }
        : { allow: { groups: list }, ownerQQ: d.ownerQQ });
      const overviewWlRow = (kind, label) => {
        const list = kind === 'private' ? (d.allowPrivate || []) : (d.allowGroups || []);
        const value = kind === 'private' ? wlPriv : wlGroup;
        const setValue = kind === 'private' ? setWlPriv : setWlGroup;
        const add = async () => {
          const raw = String(value || '').trim();
          if (!raw) return;
          const r = await overviewWlSave(kind, [...list.map(String), raw]);
          if (r) setValue('');
        };
        const removeOne = async (x) => {
          const next = withoutValue(list, x);
          if (!(await confirmIfEmptyWl(label, next))) return;
          overviewWlSave(kind, next);
        };
        return h('div', { key: 'wl-' + kind, style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', padding: '8px 0', borderTop: '1px solid var(--dsmp-line)' } },
          h('span', { className: 'dsmp-field-label', style: { minWidth: 68 } }, label),
          list.length
            ? list.map((x) => h('span', { key: 'c' + x, style: { display: 'inline-flex', gap: 4, alignItems: 'center' } },
                h(UI.Chip, { tone: 'accent' }, String(x)),
                h(UI.IconButton, { label: `移除 ${x}`, disabled: !!busy, onClick: () => removeOne(x) }, Icons.close(16))))
            : h(UI.Chip, { tone: 'warn' }, '空（所有消息都会被忽略）'),
          h(UI.Input, {
            value,
            style: { width: 180 },
            'aria-label': `添加${label}`,
            onChange: (e) => setValue(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } },
            placeholder: kind === 'private' ? 'QQ 号，逗号分隔' : '群号，逗号分隔'
          }),
          h(UI.Button, { size: 'sm', variant: 'secondary', disabled: !!busy || !String(value || '').trim(), onClick: add }, '添加')
        );
      };

      const saveWhitelist = (allowPatch) => {
        const priv = allowPatch.private || (d.allow.private || []).map(String);
        const groups = allowPatch.groups || (d.allow.groups || []).map(String);
        return qqWrite('whitelist', {
          allow: { private: priv, groups },
          deny: { private: d.deny.private || [], groups: d.deny.groups || [] },
          ownerQQ: d.ownerQQ
        });
      };

      const toggleSort = (key) => {
        setTblSort((prev) => ({ key, dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc' }));
      };

      const overviewView = () => d ? [
        h('div', { key: 'ov-m', className: 'dsmp-stat-grid' },
          h(UI.Stat, { label: '运行模式', value: d.mode || '—', hint: '预设 ' + (d.mode === 'reserved2-agent' ? (d.ownerAgentPreset || 'qq-chat-agent') : (d.closedAgentPreset || '—')) }),
          h(UI.Stat, { label: '网关', value: (d.snowluma || {}).online ? '在线' : ((d.snowluma || {}).connected ? '半在线' : '离线'), tone: (d.snowluma || {}).online ? 'ok' : 'warn', hint: (d.snowluma || {}).accountOnline ? '账号已登录' : '账号未登录' }),
          h(UI.Stat, { label: '当前角色', value: d.role || '—', hint: '角色模式 ' + (d.roleMode || '—') }),
          h(UI.Stat, { label: 'DSH 通道', value: d.dshReady ? '就绪' : '未就绪', tone: d.dshReady ? 'ok' : 'warn', hint: d.paused ? '桥接已暂停' : '运行中' })
        ),
        h(UI.Card, { key: 'ov-s', title: '运行状态与快捷白名单', subtitle: '改动立即生效' },
          h(UI.KV, { label: '桥接地址', value: d.baseUrl || '—', mono: true }),
          h(UI.KV, { label: '主人 QQ', value: String(d.ownerQQ || '—'), mono: true }),
          overviewWlRow('private', '私聊白名单'),
          overviewWlRow('groups', '群白名单'),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 } },
            h('span', { className: 'dsmp-field-label', style: { minWidth: 68 } }, '运行模式'),
            [['reserved2', '二代仿真'], ['reserved2-agent', '二代 + Agent'], ['closed-agent', '封闭 Agent']].map(([m, label]) => h(UI.Button, {
              key: 'm' + m, size: 'sm', variant: d.mode === m ? 'primary' : 'secondary',
              disabled: !!busy || d.mode === m, onClick: () => qqWrite('mode', { mode: m })
            }, label))
          ),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 } },
            h('span', { className: 'dsmp-field-label', style: { minWidth: 68 } }, '角色模式'),
            ['active', 'silent'].map((m) => h(UI.Button, {
              key: 'r' + m, size: 'sm', variant: d.roleMode === m ? 'primary' : 'secondary',
              disabled: !!busy || d.roleMode === m, onClick: () => qqWrite('role-mode', { mode: m })
            }, m))
          )
        ),
        h(UI.Card, { key: 'ov-a', title: '活动日志', subtitle: `最新 ${(d.activity || []).length} 条` },
          h('pre', { className: 'dsmp-mono', style: { margin: 0, padding: 10, borderRadius: 8, background: 'var(--dsmp-layer2)', maxHeight: 220, overflow: 'auto', whiteSpace: 'pre-wrap' } }, (d.activity || []).join('\n') || '（空）')
        )
      ] : [];

      const personaView = () => d ? [
        h(UI.Card, {
          key: 'p-roles',
          title: '角色切换',
          subtitle: '此处只做切换与只读预览；正文编辑统一在「设置 → 角色」',
          actions: onOpenSettings
            ? h(UI.Button, { size: 'sm', variant: 'primary', onClick: () => onOpenSettings('persona') }, Icons.edit(16), '去设置编辑角色卡')
            : null
        },
          h(UI.KV, { label: '当前角色', value: d.current || '—' }),
          h(UI.KV, { label: '限制', value: (d.limits && `${d.limits.injectMaxChars} 字注入 · ${d.limits.nameMax} 字名称 · ${fmtBytes(d.limits.contentMaxBytes)} 正文`) || '—' }),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 } },
            (d.roles || []).map((item, idx) => {
              const name = typeof item === 'string' ? item : (item && (item.name || item.file)) || String(idx);
              return h(UI.Button, {
                key: name, size: 'sm', variant: name === d.current ? 'primary' : 'secondary',
                disabled: !!busy || name === d.current, onClick: () => qqWrite('role', { role: name })
              }, name + (name === d.current ? '（当前）' : ''));
            })
          )
        ),
        d.detail ? h(UI.Card, { key: 'p-detail', title: '正文只读预览', subtitle: `正文 ${d.detail.chars} 字` },
          h('pre', { className: 'dsmp-mono', style: { margin: 0, padding: 10, borderRadius: 8, background: 'var(--dsmp-layer2)', maxHeight: 260, overflow: 'auto', whiteSpace: 'pre-wrap' } }, d.detail.preview || '（空）'),
          (d.detail.warnings || []).length ? h(UI.Banner, { tone: 'warn', className: 'dsmp-mt8' }, '提醒：' + d.detail.warnings.join('；')) : null
        ) : null
      ] : [];

      const sendLimitsCard = (limits) => {
        const media = [['text', '文字、表情、拍一拍'], ['image', '图片'], ['voice', '语音']];
        const windows = [['minute', '每分钟'], ['hour', '每小时']];
        const tiers = [['ownerPrivate', '主人私聊'], ['private', '其他私聊'], ['group', '群聊']];
        return h(UI.Card, { key: 'send-limits', title: '三档发送限额', subtitle: '同档位共享限额，单会话独立计数；填 0 表示不限' },
          tiers.map(([tier, title]) => {
            const draft = limitDraft[tier] || {};
            const input = (id, label, current, min) => h('label', { key: id, style: { display: 'grid', gap: 4, minWidth: 0, fontSize: 12 } },
              label,
              h(UI.Input, {
                type: 'number', min, step: 1, inputMode: 'numeric', value: draft[id] ?? current,
                disabled: !!busy, style: { width: '100%' },
                onChange: (event) => {
                  const value = event.target.value;
                  setLimitDraft((previous) => ({ ...previous, [tier]: { ...previous[tier], [id]: value } }));
                }
              }));
            const saveLimits = async () => {
              const patch = {};
              for (const [id, raw] of Object.entries(draft)) {
                const value = Number(raw);
                if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || (id === 'burst' && value === 0)) {
                  setError('限额请输入非负整数，单次批量上限至少为 1。');
                  return;
                }
                if (id === 'burst') patch.burst = value;
                else {
                  const [kind, window] = id.split('.');
                  (patch[kind] ||= {})[window] = value;
                }
              }
              const saved = await qqWrite('socialV2', { patch: { send: { limits: { [tier]: patch } } } });
              if (saved) setLimitDraft((previous) => ({ ...previous, [tier]: {} }));
            };
            return h('fieldset', { key: tier, style: { border: '1px solid var(--dsmp-line)', borderRadius: 8, margin: '0 0 12px', padding: 12, minWidth: 0 } },
              h('legend', { style: { fontSize: 12, fontWeight: 600, padding: '0 6px' } }, title),
              h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 10 } },
                media.map(([kind, label]) => h('div', { key: kind },
                  h('div', { className: 'dsmp-field-label', style: { marginBottom: 4 } }, label),
                  h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 } },
                    windows.map(([window, unit]) => input(kind + '.' + window, unit, limits[tier][kind][window], 0)))))),
              h('div', { style: { display: 'flex', alignItems: 'end', flexWrap: 'wrap', gap: 8 } },
                h('div', { style: { width: 124 } }, input('burst', '单次批量上限', limits[tier].burst, 1)),
                h(UI.Button, { size: 'sm', variant: 'primary', disabled: !!busy || !Object.keys(draft).length, onClick: saveLimits }, '保存' + title)));
          }));
      };

      const simView = () => (d && d.tools) ? [
        h('div', { key: 'sim-m', className: 'dsmp-stat-grid' },
          h(UI.Stat, { label: '二代仿真', value: d.enabled ? '开启' : '关闭', tone: d.enabled ? 'ok' : 'neutral', hint: '预设 ' + (d.agentPreset || '—') }),
          h(UI.Stat, { label: '可用工具', value: `${d.tools.enabledCount || 0} / ${d.tools.total || 0}`, hint: `已关闭 ${(d.tools.disabled || []).length} 个` }),
          h(UI.Stat, { label: '行为推荐', value: d.provideRecommendations ? '开' : '关', hint: 'provideRecommendations' })
        ),
        h(UI.Card, { key: 'sim-sw', title: '仿真开关与工具' },
          h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 } },
            h(UI.Button, {
              size: 'sm',
              variant: d.enabled ? 'secondary' : 'primary',
              disabled: !!busy,
              onClick: async () => {
                if (d.enabled) {
                  const ok = await confirmBus.ask({
                    title: '确认关闭二代仿真？',
                    message: '将把 socialV2.enabled 设为 false。',
                    impact: '关闭后 QQ 会话将停用二代仿真策略与工具链，直到重新开启。',
                    confirmLabel: '确认关闭',
                    danger: true
                  });
                  if (!ok) return;
                }
                qqWrite('socialV2', { patch: { enabled: !d.enabled } });
              }
            }, d.enabled ? '关闭二代仿真' : '开启二代仿真')
          ),
          h(UI.KV, { label: '已关闭工具', value: (d.tools.disabled || []).join('、') || '（无）' }),
          (d.tools.disabled || []).length ? h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' } },
            h('span', { className: 'dsmp-mem-hint' }, '点击恢复启用：'),
            d.tools.disabled.map((name) => h(UI.Button, { key: 'tool-' + name, size: 'sm', variant: 'secondary', onClick: () => qqWrite('socialV2', { patch: { tools: { [name]: true } } }) }, name))
          ) : null
        ),
        d.sendLimits ? sendLimitsCard(d.sendLimits) : null,
        h(UI.Card, { key: 'sim-p', title: '仿真参数（只读）' },
          h(UI.KV, { label: '唤醒', value: qqObjLine(d.wake) }),
          h(UI.KV, { label: '发送', value: qqObjLine(d.send) }),
          h(UI.KV, { label: '等待', value: qqObjLine(d.wait) }),
          h(UI.KV, { label: '上下文', value: qqObjLine(d.context) }),
          h(UI.KV, { label: '媒体', value: qqObjLine(d.media) }),
          h(UI.KV, { label: '语音', value: qqObjLine(d.voice) }),
          h(UI.KV, { label: 'TTS', value: qqObjLine(d.tts) }),
          h(UI.KV, { label: '表情', value: qqObjLine(d.raw && d.raw.sticker) }),
          h(UI.KV, { label: '主动', value: qqObjLine(d.raw && d.raw.proactive) }),
          h(UI.KV, { label: '反馈', value: qqObjLine(d.raw && d.raw.feedback) })
        )
      ] : [];

      const sessionsView = () => {
        if (!d) return [];
        const q = tblQuery.trim().toLowerCase();
        let rows = (d.rows || []).filter((r) => !q || String(r.key || '').toLowerCase().includes(q) || String(r.sessionId || '').toLowerCase().includes(q));
        if (tblSort.key) {
          const mul = tblSort.dir === 'asc' ? 1 : -1;
          rows = rows.slice().sort((a, b) => {
            if (tblSort.key === 'key') return mul * String(a.key || '').localeCompare(String(b.key || ''));
            if (tblSort.key === 'unread') return mul * ((Number(a.unread) || 0) - (Number(b.unread) || 0));
            if (tblSort.key === 'lastWakeAt') return mul * ((Number(a.lastWakeAt) || 0) - (Number(b.lastWakeAt) || 0));
            return mul * ((Number(a.lastAiReplyAt) || 0) - (Number(b.lastAiReplyAt) || 0));
          });
        }
        return [
          h(UI.Card, {
            key: 'sess',
            title: 'QQ 传输会话',
            subtitle: `${d.count || 0} 个会话${(d.orphanKeys || []).length ? ` · 未映射 ${d.orphanKeys.length}` : ''}（区别于「记忆 → 记忆会话策略」）`,
            actions: h(UI.Input, {
              value: tblQuery,
              placeholder: '搜索会话 key / session…',
              'aria-label': '搜索 QQ 会话',
              onChange: (e) => setTblQuery(e.target.value),
              style: { width: 200 }
            })
          },
            h(UI.Table, {
              sortKey: tblSort.key,
              sortDir: tblSort.dir,
              onSort: toggleSort,
              columns: [
                { key: 'key', label: '会话', sortable: true },
                { key: 'sid', label: 'DSH session' },
                { key: 'wake', label: '唤醒' },
                { key: 'unread', label: '未读', align: 'right', sortable: true },
                { key: 'recent', label: '最近', align: 'right' },
                { key: 'lastWakeAt', label: '最后唤醒', sortable: true },
                { key: 'lastAiReplyAt', label: '她最后回复', sortable: true }
              ],
              rows: rows.map((r) => ({
                _key: r.key,
                key: r.key + (r.owner ? '（主人）' : ''),
                sid: h('span', { className: 'dsmp-mono' }, (r.sessionId || '—').slice(0, 22)),
                wake: `${r.wakeMode || '—'} ×${r.wakeCount || 0}`,
                unread: String(r.unread || 0),
                recent: String(r.recent || 0),
                lastWakeAt: `${r.lastWakeReason || '—'} · ${qqTime(r.lastWakeAt)}`,
                lastAiReplyAt: qqTime(r.lastAiReplyAt)
              })),
              emptyText: q ? '没有匹配的 QQ 会话' : '暂无 QQ 传输会话'
            })
          )
        ];
      };

      const slangView = () => {
        if (!d) return [];
        const q = tblQuery.trim().toLowerCase();
        let entries = (d.entries || []).filter((e) => !q || `${e.content || ''} ${e.meaning || ''} ${e.usage || ''}`.toLowerCase().includes(q));
        if (tblSort.key) {
          const mul = tblSort.dir === 'asc' ? 1 : -1;
          entries = entries.slice().sort((a, b) => (tblSort.key === 'count'
            ? mul * ((Number(a.count) || 0) - (Number(b.count) || 0))
            : mul * String(a.content || '').localeCompare(String(b.content || ''), 'zh-CN')));
        }
        return [
          h(UI.Card, {
            key: 'slang',
            title: '黑话词库',
            subtitle: `${d.count || 0} 条 · ${d.writable ? '可写' : '只读'}`,
            actions: h(UI.Input, {
              value: tblQuery,
              placeholder: '搜索词条或含义…',
              'aria-label': '搜索黑话词条',
              onChange: (e) => setTblQuery(e.target.value),
              style: { width: 200 }
            })
          },
            h(UI.KV, { label: '参数', value: qqObjLine(d.config) }),
            h('div', { style: { marginTop: 10 } },
              h(UI.Table, {
                sortKey: tblSort.key,
                sortDir: tblSort.dir,
                onSort: toggleSort,
                columns: [
                  { key: 'content', label: '词条', sortable: true },
                  { key: 'meaning', label: '含义' },
                  { key: 'usage', label: '用法' },
                  { key: 'status', label: '状态' },
                  { key: 'count', label: '次数', align: 'right', sortable: true }
                ],
                rows: entries.map((e, i) => ({
                  _key: e.content || i,
                  content: e.content,
                  meaning: e.meaning || '—',
                  usage: e.usage || '—',
                  status: e.status || '—',
                  count: String(e.count || 0)
                })),
                emptyText: q ? '没有匹配的黑话词条' : '词库为空'
              })
            )
          )
        ];
      };

      const accessView = () => (d && d.allow && d.deny) ? [
        h(UI.Card, { key: 'wl', title: '访问白名单', subtitle: '白名单/安全改动立即生效，bridge 自动重建会话策略' },
          h('div', { className: 'dsmp-field-label', style: { marginBottom: 6 } }, '私聊白名单'),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 } },
            (d.allow.private || []).map((x) => h('span', { key: 'p' + x, style: { display: 'inline-flex', gap: 4, alignItems: 'center' } },
              h(UI.Chip, { tone: 'accent' }, String(x)),
              h(UI.IconButton, {
                label: `移除私聊 ${x}`,
                disabled: !!busy,
                onClick: async () => {
                  const next = withoutValue(d.allow.private, x);
                  if (await confirmIfEmptyWl('私聊白名单', next)) saveWhitelist({ private: next });
                }
              }, Icons.close(16)))),
            h(UI.Input, {
              value: wlPriv,
              style: { width: 190 },
              'aria-label': '添加私聊白名单',
              onChange: (e) => setWlPriv(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = wlPriv.trim(); if (v) saveWhitelist({ private: [...(d.allow.private || []).map(String), v] }).then((r) => { if (r) setWlPriv(''); }); } },
              placeholder: 'QQ 号，可逗号分隔'
            }),
            h(UI.Button, {
              size: 'sm', variant: 'secondary', disabled: !!busy || !wlPriv.trim(),
              onClick: async () => { const r = await saveWhitelist({ private: [...(d.allow.private || []).map(String), wlPriv.trim()] }); if (r) setWlPriv(''); }
            }, '添加')
          ),
          h('div', { className: 'dsmp-field-label', style: { marginBottom: 6 } }, '群聊白名单'),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 } },
            (d.allow.groups || []).map((x) => h('span', { key: 'g' + x, style: { display: 'inline-flex', gap: 4, alignItems: 'center' } },
              h(UI.Chip, { tone: 'accent' }, String(x)),
              h(UI.IconButton, {
                label: `移除群 ${x}`,
                disabled: !!busy,
                onClick: async () => {
                  const next = withoutValue(d.allow.groups, x);
                  if (await confirmIfEmptyWl('群聊白名单', next)) saveWhitelist({ groups: next });
                }
              }, Icons.close(16)))),
            h(UI.Input, {
              value: wlGroup,
              style: { width: 190 },
              'aria-label': '添加群聊白名单',
              onChange: (e) => setWlGroup(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = wlGroup.trim(); if (v) saveWhitelist({ groups: [...(d.allow.groups || []).map(String), v] }).then((r) => { if (r) setWlGroup(''); }); } },
              placeholder: '群号，可逗号分隔'
            }),
            h(UI.Button, {
              size: 'sm', variant: 'secondary', disabled: !!busy || !wlGroup.trim(),
              onClick: async () => { const r = await saveWhitelist({ groups: [...(d.allow.groups || []).map(String), wlGroup.trim()] }); if (r) setWlGroup(''); }
            }, '添加')
          ),
          h(UI.KV, { label: '拒绝名单', value: `私聊 ${(d.deny.private || []).length} · 群 ${(d.deny.groups || []).length}` }),
          h(UI.KV, { label: '主人 QQ', value: String(d.ownerQQ || '—'), mono: true })
        ),
        h(UI.Card, { key: 'sec', title: '安全策略' },
          h(UI.KV, { label: '安全开关', value: qqObjLine(d.security) }),
          h(UI.KV, { label: 'state 目录', value: d.stateDir ? ((d.stateDir.hardened ? '已收紧' : '未收紧') + ' · ' + d.stateDir.path) : '—' }),
          h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 } },
            h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => qqWrite('security', { interceptNotify: !(d.security && d.security.interceptNotify !== false) }) }, '切换拦截通知'),
            h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => qqWrite('security', { rehardenStateDir: true }) }, '重试收紧 state 权限')
          )
        )
      ] : [];

      const usageView = () => {
        if (!d || !d.totals) return [];
        const q = tblQuery.trim().toLowerCase();
        let convs = (d.conversations || []).filter((c) => !q || String(c.key || '').toLowerCase().includes(q));
        if (tblSort.key) {
          const mul = tblSort.dir === 'asc' ? 1 : -1;
          convs = convs.slice().sort((a, b) => {
            if (tblSort.key === 'key') return mul * String(a.key || '').localeCompare(String(b.key || ''));
            return mul * ((Number(a[tblSort.key]) || 0) - (Number(b[tblSort.key]) || 0));
          });
        }
        return [
          h(UI.Banner, { tone: 'info', key: 'usage-link' },
            '此处统计 QQ 通道对话用量。记忆侧（轮转/抽取/日终）的 Token 账单在「记忆 → 运行 → 模型消费账单」。',
            onOpenMemory ? h('span', { style: { marginLeft: 8 } },
              h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => onOpenMemory('usage') }, Icons.external(16), '查看记忆模型账单')
            ) : null
          ),
          h('div', { key: 'u-m', className: 'dsmp-stat-grid' },
            h(UI.Stat, { label: '总花费', value: fmtMoney(d.totals.cost, d.symbol || '¥'), hint: '价目表 ' + (d.priceVersion || '—') }),
            h(UI.Stat, { label: '调用轮次', value: fmtNumber(d.totals.turns), hint: '当前档 ' + (d.nowTier || '—') }),
            h(UI.Stat, { label: '总 Tokens', value: fmtNumber(d.totals.totalTokens), hint: `约 ${Math.round(Number(d.totals.totalTokens || 0) / 1000)}K` }),
            h(UI.Stat, { label: '缓存命中率', value: fmtPercent(d.totals.cacheHitRate), hint: 'cache hit' })
          ),
          h(UI.Card, {
            key: 'conv',
            title: '按 QQ 会话用量',
            actions: h(UI.Input, {
              value: tblQuery,
              placeholder: '搜索会话…',
              'aria-label': '搜索用量会话',
              onChange: (e) => setTblQuery(e.target.value),
              style: { width: 180 }
            })
          },
            h(UI.Table, {
              sortKey: tblSort.key,
              sortDir: tblSort.dir,
              onSort: toggleSort,
              columns: [
                { key: 'key', label: '会话', sortable: true },
                { key: 'turns', label: '轮次', align: 'right', sortable: true },
                { key: 'totalTokens', label: 'Tokens', align: 'right', sortable: true },
                { key: 'cost', label: '花费', align: 'right', sortable: true },
                { key: 'models', label: '模型' }
              ],
              rows: convs.map((c) => ({
                _key: c.key,
                key: c.key,
                turns: fmtNumber(c.turns),
                totalTokens: fmtNumber(c.totalTokens),
                cost: fmtMoney(c.cost, d.symbol || '¥'),
                models: (c.models || []).join('、') || '—'
              })),
              emptyText: '暂无会话用量记录'
            })
          )
        ];
      };

      const opsView = () => d ? [
        profiles.length ? h(UI.Card, { key: 'gw', title: '网关切换与契约自检', subtitle: '契约自检通过后才允许切换期望网关' },
          profiles.map((profile) => h('div', { key: profile.name, className: 'dsmp-kv' },
            h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flex: '1 1 auto' } },
              h(UI.Chip, { tone: 'neutral' }, profile.label || profile.name),
              h('span', { className: 'dsmp-mono', style: { color: 'var(--dsmp-muted)' } }, profile.httpUrl || ''),
              profile.name === (channel && channel.active) ? h(UI.Chip, { tone: 'accent' }, '期望') : null,
              profile.name === (channel && channel.current) ? h(UI.Chip, { tone: 'ok' }, '运行中') : null
            ),
            h('div', { style: { display: 'flex', gap: 6 } },
              h(UI.Button, { size: 'sm', variant: 'secondary', disabled: !!busy, onClick: () => gatewayPost('probe', { name: profile.name }) }, '契约自检'),
              h(UI.Button, { size: 'sm', variant: 'primary', disabled: !!busy || profile.name === (channel && channel.active), onClick: () => gatewayPost('set-active', { name: profile.name }) }, '设为期望')
            )
          ))
        ) : null,
        h(UI.Card, { key: 'diag', title: '桥接诊断' },
          h(UI.KV, { label: '桥接地址', value: d.baseUrl || '—', mono: true }),
          h(UI.KV, { label: '模式 / 状态', value: `${d.mode || '—'} / ${d.paused ? '已暂停' : '运行中'}` }),
          h(UI.KV, { label: 'DSH 就绪', value: d.dshReady ? '是' : '否' }),
          h(UI.KV, { label: '控制台令牌', value: d.tokenPresent ? '已配置' : '缺失' }),
          h(UI.KV, { label: '会话数', value: String(d.conversationCount || 0) })
        ),
        h(UI.Card, { key: 'test', title: '测试发送（真实外发）', subtitle: '真实发到 QQ，需输入「确认发送」二次确认' },
          h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
            h(UI.Select, { 'aria-label': '发送类型', value: testKind, onChange: (e) => setTestKind(e.target.value) },
              h('option', { value: 'private' }, '私聊'), h('option', { value: 'group' }, '群')),
            h(UI.Input, { value: testId, onChange: (e) => setTestId(e.target.value), placeholder: '目标 QQ/群号', style: { width: 130 } }),
            h(UI.Input, { value: testMsg, onChange: (e) => setTestMsg(e.target.value), placeholder: '消息内容（≤500 字）', style: { flex: '1 1 200px' } }),
            h(UI.Input, { value: testConfirm, onChange: (e) => setTestConfirm(e.target.value), placeholder: '输入 确认发送', style: { width: 120 } }),
            h(UI.Button, {
              size: 'sm', variant: 'danger',
              disabled: !!busy || !testMsg.trim() || !testId.trim() || testConfirm !== '确认发送',
              onClick: async () => {
                const r = await qqWrite('test-send', { kind: testKind, id: Number(testId), message: testMsg, confirmText: testConfirm });
                if (r) { setTestMsg(''); setTestConfirm(''); }
              }
            }, '确认外发')
          )
        ),
        h(UI.Card, { key: 'restart', title: '重启桥接进程', subtitle: '守护窗口会在约 5 秒后自动拉起' },
          h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
            h(UI.Input, { value: restartConfirm, onChange: (e) => setRestartConfirm(e.target.value), placeholder: '输入 确认重启', style: { width: 140 } }),
            h(UI.Button, {
              size: 'sm', variant: 'danger',
              disabled: !!busy || restartConfirm !== '确认重启',
              onClick: async () => {
                const r = await qqWrite('restart', { confirmText: restartConfirm });
                if (r) setRestartConfirm('');
              }
            }, '重启 bridge')
          )
        ),
        h(UI.Card, { key: 'actlog', title: '活动日志' },
          h('pre', { className: 'dsmp-mono', style: { margin: 0, padding: 10, borderRadius: 8, background: 'var(--dsmp-layer2)', maxHeight: 220, overflow: 'auto', whiteSpace: 'pre-wrap' } }, (d.activity || []).join('\n') || '（空）')
        )
      ] : [];

      const views = {
        overview: overviewView, persona: personaView, sim: simView, sessions: sessionsView,
        slang: slangView, access: accessView, usage: usageView, ops: opsView
      };
      const renderSection = views[section] || overviewView;
      const renderSectionSafe = () => {
        try {
          return renderSection();
        } catch (err) {
          reportClientError('qq.section.' + section, err);
          return h(UI.Banner, { tone: 'danger' }, '该分区渲染出错：' + String(err && err.message ? err.message : err));
        }
      };

      return h('div', { className: 'dsmp-qqc dsmp-qq-shell' },
        // 顶部固定连接状态条
        h('div', { className: 'dsmp-qq-statusbar' },
          h('div', { className: 'dsmp-qq-status-pills' },
            h(UI.Chip, { tone: bridgeOk ? 'ok' : 'danger' }, `Bridge ${bridge && bridge.port ? ':' + bridge.port : '—'} · ${bridgeOk ? '在线' : '离线'}`),
            channel ? h(UI.Chip, { tone: channel.tokenSet ? 'ok' : 'warn' }, `令牌 ${channel.tokenSet ? '已配置' : '缺失'}`) : null,
            channel ? h(UI.Chip, { tone: 'neutral' }, `网关 ${channel.active || '—'} → ${channel.current || '未运行'}`) : null,
            d && d.mode ? h(UI.Chip, { tone: 'accent' }, `模式 ${d.mode}`) : null,
            totalUnread != null ? h(UI.Chip, { tone: totalUnread ? 'warn' : 'neutral' }, `未读 ${totalUnread}`) : null
          ),
          h('div', { className: 'dsmp-qq-status-actions' },
            channel ? h(UI.Button, {
              size: 'sm', variant: 'primary',
              disabled: !!busy || !channel.componentsPresent,
              onClick: () => gatewayPost('boot', { to: channel.active || '' })
            }, '启动网关') : null,
            channel ? h(UI.Button, {
              size: 'sm', variant: 'danger',
              disabled: !!busy || !channel.componentsPresent,
              onClick: () => gatewayPost('halt')
            }, '停止网关') : null,
            h(UI.Button, { size: 'sm', variant: 'secondary', onClick: openSnowluma }, Icons.external(16), 'SnowLuma'),
            h(UI.Button, { size: 'sm', variant: 'secondary', onClick: () => openConsole(QQ_CONSOLE_PAGE[section] || 'overview') }, Icons.external(16), '完整控制台'),
            h(UI.Button, { size: 'sm', variant: 'ghost', disabled: !!busy, onClick: refreshAll }, Icons.refresh(16), busy ? '处理中…' : '刷新')
          )
        ),
        // 4 组一级导航 + 组内二级分段控件
        h('div', { className: 'dsmp-qq-nav' },
          h(UI.Tabs, {
            ariaLabel: 'QQ 功能分组',
            value: activeGroup.id,
            onChange: (gid) => {
              const g = QQ_GROUPS.find((x) => x.id === gid);
              if (g && g.items.length) selectSection(g.items[0][0]);
            },
            items: QQ_GROUPS.map((g) => ({ id: g.id, label: g.label }))
          }),
          activeGroup.items.length > 1 ? h(UI.Tabs, {
            ariaLabel: activeGroup.label,
            value: section,
            onChange: selectSection,
            items: activeGroup.items.map(([id, label]) => ({ id, label }))
          }) : null
        ),
        h('div', { className: 'dsmp-qq-body' },
          h('div', { style: { maxWidth: 1080, margin: '0 auto', display: 'grid', gap: 12 } },
            error ? h(UI.Banner, { tone: 'danger', onRetry: refreshAll, onDismiss: () => setError(null) }, error) : null,
            notice ? h(UI.Banner, { tone: 'ok', onDismiss: () => setNotice(null) }, notice) : null,
            channel && !channel.componentsPresent ? h(UI.Banner, { tone: 'warn', title: 'QQ 组件尚未就位' },
              '请先运行 tools/dsmp-qq-migrate/apply-production.cmd 安装组件，之后才能启停网关。') : null,
            loadingSec && !d ? h(UI.Skeleton, { rows: 6, height: 20 }) : null,
            !loadingSec && !d && sec && sec.ok === false
              ? h(UI.EmptyState, {
                  title: '无法读取桥接数据',
                  description: sec.error || sec.code || '请确认 QQ Bridge 正在运行并已配置控制台令牌。',
                  actionLabel: '重新读取',
                  onAction: refreshAll
                })
              : null,
            d ? renderSectionSafe() : null
          )
        )
      );
    }

    class PanelErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch(error, info) {
        reportClientError('react.boundary', error, { componentStack: (info && info.componentStack) || '' });
      }
      render() {
        if (this.state.error) {
          return h('div', { className: 'dsmp-boundary-err', role: 'alert' },
            h('div', { className: 'dsmp-banner dsmp-banner-danger' },
              h('span', { className: 'dsmp-banner-icon' }, Icons.alert(16)),
              h('div', { className: 'dsmp-banner-body' },
                h('strong', { className: 'dsmp-banner-title' }, '该视图渲染出错'),
                h('div', { className: 'dsmp-banner-text' }, String((this.state.error && this.state.error.message) || this.state.error))
              ),
              h(UI.Button, {
                size: 'sm',
                variant: 'secondary',
                onClick: () => this.setState({ error: null })
              }, '重试视图')
            )
          );
        }
        return this.props.children;
      }
    }

    const PANEL_CSS = `
.dsmp-panel {
  --dsmp-bg: var(--dsw-alias-bg-base, transparent);
  --dsmp-panel: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-layer-1, #1a2029));
  --dsmp-layer2: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, .09));
  --dsmp-soft: var(--dsw-alias-fill-muted, rgba(127, 127, 127, .06));
  --dsmp-hover: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, .12));
  --dsmp-line: var(--dsw-alias-border-l1, rgba(127, 127, 127, .22));
  --dsmp-line-strong: var(--dsw-alias-border-l2, rgba(127, 127, 127, .36));
  --dsmp-text: var(--dsw-alias-label-primary, #e5eaf2);
  --dsmp-muted: var(--dsw-alias-label-secondary, #a2adbe);
  --dsmp-dim: var(--dsw-alias-label-tertiary, #8892a4);
  --dsmp-accent: var(--dsw-alias-brand-primary, #4c8dff);
  --dsmp-on-accent: var(--dsw-alias-label-primary-foreground, #ffffff);
  --dsmp-selection: var(--dsw-alias-interactive-bg-hover-accent, rgba(76, 141, 255, .14));
  --dsmp-ok: var(--dsw-alias-state-success-primary, #3fb950);
  --dsmp-ok-bg: var(--dsw-alias-state-success-secondary, rgba(63, 185, 80, .12));
  --dsmp-warn: var(--dsw-alias-state-warn-primary, #d29922);
  --dsmp-warn-bg: var(--dsw-alias-state-warn-secondary, rgba(210, 153, 34, .12));
  --dsmp-danger: var(--dsw-alias-state-error-primary, #e06c75);
  --dsmp-danger-bg: var(--dsw-alias-state-error-secondary, rgba(224, 108, 117, .12));
  --dsmp-shadow: var(--dsw-elevation-prominent, 0 8px 28px rgba(0, 0, 0, .28));
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  color: var(--dsmp-text);
  font-size: 13px;
  line-height: 1.5;
  padding: clamp(12px, 2vw, 24px);
  gap: 12px;
  container-type: inline-size;
  position: relative;
}
.dsmp-panel *, .dsmp-panel *::before, .dsmp-panel *::after { box-sizing: border-box; }
.dsmp-panel button:focus-visible, .dsmp-panel input:focus-visible,
.dsmp-panel select:focus-visible, .dsmp-panel textarea:focus-visible,
.dsmp-panel a:focus-visible, .dsmp-panel [tabindex]:focus-visible {
  outline: 2px solid var(--dsmp-accent);
  outline-offset: 2px;
}
.dsmp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }

/* Header & Primary Navigation */
.dsmp-header {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px;
  border-bottom: 1px solid var(--dsmp-line); padding-bottom: 12px; justify-content: space-between;
}
.dsmp-brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.dsmp-brand h1 { font: inherit; font-size: 16px; font-weight: 600; margin: 0; white-space: nowrap; }
.dsmp-brand-page { font-size: 12px; color: var(--dsmp-muted); padding-left: 8px; border-left: 1px solid var(--dsmp-line); white-space: nowrap; }
.dsmp-primary-nav { display: flex; align-items: center; gap: 4px; overflow-x: auto; max-width: 100%; scrollbar-width: none; }
.dsmp-primary-nav::-webkit-scrollbar { display: none; }
.dsmp-header-right { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.dsmp-nav-button {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 12px; min-height: 32px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--dsmp-muted); font: inherit; font-size: 13px; cursor: pointer;
  white-space: nowrap; transition: background-color 140ms ease-out, color 140ms ease-out;
}
.dsmp-nav-button:hover { color: var(--dsmp-text); background: var(--dsmp-hover); }
.dsmp-nav-button[aria-current="page"], .dsmp-nav-button[aria-pressed="true"] {
  color: var(--dsmp-text); background: var(--dsmp-selection); border-color: var(--dsmp-line-strong); font-weight: 600;
}
.dsmp-nav-badge {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px;
  background: var(--dsmp-danger); color: var(--dsmp-on-accent); font-size: 11px; font-weight: 600;
}
.dsmp-status {
  display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsmp-muted);
  padding: 4px 8px; border-radius: 999px; border: 1px solid var(--dsmp-line); background: var(--dsmp-soft);
  white-space: nowrap; cursor: pointer; font-family: inherit;
}
.dsmp-status:hover { background: var(--dsmp-hover); color: var(--dsmp-text); }
.dsmp-status::before { content: ''; display: inline-block; width: 7px; height: 7px; border-radius: 999px; background: var(--dsmp-dim); }
.dsmp-status[data-online="true"]::before { background: var(--dsmp-ok); }
.dsmp-status[data-mode="degraded"]::before { background: var(--dsmp-warn); }
.dsmp-kbd {
  display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 6px;
  border: 1px solid var(--dsmp-line); background: var(--dsmp-layer2);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; color: var(--dsmp-muted);
}

/* Unified UI Components */
.dsmp-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border-radius: 8px; border: 1px solid var(--dsmp-line); background: var(--dsmp-soft);
  color: var(--dsmp-text); font: inherit; font-size: 13px; line-height: 1.4;
  padding: 6px 12px; min-height: 32px; cursor: pointer; text-decoration: none; white-space: nowrap;
  transition: background-color 140ms ease-out, border-color 140ms ease-out, transform 120ms ease-out;
}
.dsmp-btn:hover:not(:disabled) { background: var(--dsmp-hover); border-color: var(--dsmp-line-strong); }
.dsmp-btn:disabled { cursor: not-allowed; color: var(--dsmp-dim); border-color: var(--dsmp-line); background: transparent; }
.dsmp-btn-sm { padding: 4px 8px; min-height: 28px; font-size: 12px; border-radius: 6px; }
.dsmp-btn-primary {
  background: var(--dsmp-accent); border-color: transparent; color: var(--dsmp-on-accent); font-weight: 600;
}
.dsmp-btn-primary:hover:not(:disabled) { background: var(--dsmp-accent); filter: brightness(1.06); }
.dsmp-btn-ghost { background: transparent; border-color: transparent; color: var(--dsmp-muted); }
.dsmp-btn-ghost:hover:not(:disabled) { background: var(--dsmp-hover); color: var(--dsmp-text); }
.dsmp-btn-ghost.is-active, .dsmp-btn-secondary.is-active {
  background: var(--dsmp-selection); border-color: var(--dsmp-accent); color: var(--dsmp-text); font-weight: 600;
}
.dsmp-btn-danger {
  background: var(--dsmp-danger-bg); border-color: var(--dsmp-danger); color: var(--dsmp-danger); font-weight: 600;
}
.dsmp-btn-danger:hover:not(:disabled) { background: var(--dsmp-danger); color: var(--dsmp-on-accent); }
.dsmp-icon-btn { width: 32px; height: 32px; padding: 0; flex: 0 0 auto; }
.dsmp-icon-btn.dsmp-btn-sm { width: 28px; height: 28px; }

.dsmp-input, .dsmp-select, .dsmp-textarea {
  padding: 6px 10px; border-radius: 8px; border: 1px solid var(--dsmp-line);
  background: var(--dsmp-layer2); color: var(--dsmp-text); caret-color: var(--dsmp-text);
  font: inherit; font-size: 13px; line-height: 1.5; max-width: 100%; min-width: 0;
}
.dsmp-input::placeholder, .dsmp-textarea::placeholder { color: var(--dsmp-dim); opacity: 1; }
.dsmp-field { display: grid; gap: 4px; min-width: 0; }
.dsmp-field-label { font-size: 12px; font-weight: 600; color: var(--dsmp-muted); }
.dsmp-field-req { color: var(--dsmp-danger); }
.dsmp-field-hint { font-size: 11px; color: var(--dsmp-dim); }
.dsmp-field-error { font-size: 12px; color: var(--dsmp-danger); }

.dsmp-card {
  border: 1px solid var(--dsmp-line); border-radius: 12px; padding: 16px;
  background: var(--dsmp-panel); min-width: 0; max-width: 100%;
}
.dsmp-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.dsmp-card-titles { display: grid; gap: 2px; min-width: 0; }
.dsmp-card-title { margin: 0; font-size: 14px; font-weight: 600; color: var(--dsmp-text); }
.dsmp-card-sub { font-size: 12px; color: var(--dsmp-muted); }
.dsmp-card-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.dsmp-section { border: 1px solid var(--dsmp-line); border-radius: 12px; background: var(--dsmp-panel); overflow: hidden; flex-shrink: 0; }
.dsmp-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; }
.dsmp-section-toggle {
  display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0;
  border: none; background: transparent; color: var(--dsmp-text); font: inherit; text-align: left; cursor: pointer; padding: 0;
}
.dsmp-section-title { font-size: 14px; font-weight: 600; }
.dsmp-section-sub { font-size: 12px; color: var(--dsmp-muted); margin-left: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsmp-section-body { padding: 12px 16px 16px; border-top: 1px solid var(--dsmp-line); display: grid; gap: 12px; }

.dsmp-chip {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px;
  font-size: 11px; line-height: 1.5; white-space: nowrap; border: 1px solid var(--dsmp-line); background: var(--dsmp-soft); color: var(--dsmp-muted);
}
.dsmp-chip-accent { background: var(--dsmp-selection); border-color: var(--dsmp-accent); color: var(--dsmp-text); }
.dsmp-chip-ok { background: var(--dsmp-ok-bg); border-color: var(--dsmp-ok); color: var(--dsmp-ok); }
.dsmp-chip-warn { background: var(--dsmp-warn-bg); border-color: var(--dsmp-warn); color: var(--dsmp-warn); }
.dsmp-chip-danger { background: var(--dsmp-danger-bg); border-color: var(--dsmp-danger); color: var(--dsmp-danger); }

.dsmp-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
.dsmp-stat { border: 1px solid var(--dsmp-line); border-radius: 12px; padding: 12px; background: var(--dsmp-layer2); min-width: 0; }
.dsmp-stat-label { font-size: 11px; color: var(--dsmp-muted); }
.dsmp-stat-value { font-size: 20px; font-weight: 600; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; margin-top: 4px; overflow-wrap: anywhere; }
.dsmp-stat-hint { font-size: 11px; color: var(--dsmp-dim); margin-top: 4px; }
.dsmp-stat-ok .dsmp-stat-value { color: var(--dsmp-ok); }
.dsmp-stat-warn .dsmp-stat-value { color: var(--dsmp-warn); }
.dsmp-stat-danger .dsmp-stat-value { color: var(--dsmp-danger); }

.dsmp-kv { display: flex; align-items: baseline; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--dsmp-line); font-size: 13px; }
.dsmp-kv:last-child { border-bottom: none; }
.dsmp-kv-label { width: 108px; flex: 0 0 auto; font-size: 12px; color: var(--dsmp-muted); }
.dsmp-kv-value { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; color: var(--dsmp-text); }

.dsmp-banner {
  display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border-radius: 8px;
  border: 1px solid var(--dsmp-line); background: var(--dsmp-soft); font-size: 12px; line-height: 1.6;
}
.dsmp-banner-info { border-color: var(--dsmp-accent); background: var(--dsmp-selection); }
.dsmp-banner-ok { border-color: var(--dsmp-ok); background: var(--dsmp-ok-bg); color: var(--dsmp-ok); }
.dsmp-banner-warn { border-color: var(--dsmp-warn); background: var(--dsmp-warn-bg); color: var(--dsmp-warn); }
.dsmp-banner-danger { border-color: var(--dsmp-danger); background: var(--dsmp-danger-bg); color: var(--dsmp-danger); }
.dsmp-banner-icon { flex: 0 0 auto; margin-top: 1px; display: inline-flex; }
.dsmp-banner-body { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
.dsmp-banner-title { font-size: 13px; font-weight: 600; }
.dsmp-banner-text { overflow-wrap: anywhere; }

.dsmp-empty {
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
  gap: 8px; padding: 32px 16px; border: 1px dashed var(--dsmp-line); border-radius: 12px; color: var(--dsmp-muted);
}
.dsmp-empty-title { font-size: 14px; font-weight: 600; color: var(--dsmp-text); }
.dsmp-empty-desc { font-size: 12px; color: var(--dsmp-muted); max-width: 420px; line-height: 1.6; }
.dsmp-empty-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }

.dsmp-skel { display: grid; gap: 10px; padding: 8px 0; }
.dsmp-skel-line { border-radius: 6px; background: var(--dsmp-hover); animation: dsmpPulse 1.4s ease-in-out infinite; }
@keyframes dsmpPulse { 0%, 100% { opacity: .45; } 50% { opacity: .85; } }

.dsmp-tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 8px; background: var(--dsmp-soft); border: 1px solid var(--dsmp-line); }
.dsmp-tab-btn {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; min-height: 28px;
  border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--dsmp-muted);
  font: inherit; font-size: 12px; cursor: pointer;
}
.dsmp-tab-btn:hover { color: var(--dsmp-text); background: var(--dsmp-hover); }
.dsmp-tab-btn.is-active { background: var(--dsmp-panel); color: var(--dsmp-text); border-color: var(--dsmp-line-strong); font-weight: 600; }
.dsmp-tab-count { font-size: 11px; color: var(--dsmp-muted); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }

/* Responsive Table (cardifies on narrow containers) */
.dsmp-table-wrap { overflow-x: auto; border: 1px solid var(--dsmp-line); border-radius: 8px; }
.dsmp-table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
.dsmp-table th {
  text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--dsmp-line-strong);
  font-size: 11px; font-weight: 600; color: var(--dsmp-muted); white-space: nowrap; background: var(--dsmp-soft);
}
.dsmp-table th.is-sortable { cursor: pointer; user-select: none; }
.dsmp-table th.is-sortable:hover { color: var(--dsmp-text); }
.dsmp-table td { padding: 8px 10px; border-bottom: 1px solid var(--dsmp-line); vertical-align: top; overflow-wrap: anywhere; }
.dsmp-table-wrap.is-compact td { padding: 5px 8px; }
.dsmp-table th.is-num, .dsmp-table td.is-num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: nowrap; }
.dsmp-table tbody tr.is-clickable { cursor: pointer; }
.dsmp-table tbody tr.is-clickable:hover { background: var(--dsmp-hover); }

/* Overlays: Toast, Confirm Modal, Drawer, Command Palette, Lightbox */
.dsmp-toast-stack {
  position: fixed; right: 16px; top: 56px; z-index: 10020; display: grid; gap: 8px; max-width: min(400px, calc(100vw - 32px));
}
.dsmp-toast {
  display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 10px;
  border: 1px solid var(--dsmp-line-strong); background: var(--dsmp-panel); color: var(--dsmp-text);
  box-shadow: var(--dsmp-shadow); font-size: 12px; line-height: 1.5;
}
.dsmp-toast-ok { border-color: var(--dsmp-ok); }
.dsmp-toast-ok .dsmp-toast-icon { color: var(--dsmp-ok); }
.dsmp-toast-warn { border-color: var(--dsmp-warn); }
.dsmp-toast-warn .dsmp-toast-icon { color: var(--dsmp-warn); }
.dsmp-toast-error { border-color: var(--dsmp-danger); }
.dsmp-toast-error .dsmp-toast-icon { color: var(--dsmp-danger); }
.dsmp-toast-msg { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }

.dsmp-overlay {
  position: fixed; inset: 0; z-index: 10010; background: rgba(0, 0, 0, .52);
  display: flex; align-items: center; justify-content: center; padding: 16px;
}
.dsmp-modal {
  width: min(460px, 100%); max-height: 85vh; display: flex; flex-direction: column;
  background: var(--dsmp-panel); border: 1px solid var(--dsmp-line-strong); border-radius: 12px;
  box-shadow: var(--dsmp-shadow); overflow: hidden;
}
.dsmp-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--dsmp-line); }
.dsmp-modal-title { margin: 0; font-size: 16px; font-weight: 600; }
.dsmp-modal-body { padding: 16px; overflow-y: auto; display: grid; gap: 12px; }
.dsmp-modal-msg { margin: 0; font-size: 13px; line-height: 1.6; }
.dsmp-modal-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--dsmp-line); }

.dsmp-drawer {
  position: fixed; top: 0; right: 0; bottom: 0; width: min(var(--dsmp-drawer-w, 460px), 92vw);
  background: var(--dsmp-panel); border-left: 1px solid var(--dsmp-line-strong);
  box-shadow: var(--dsmp-shadow); display: flex; flex-direction: column; min-height: 0;
}
.dsmp-drawer-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 12px 16px; border-bottom: 1px solid var(--dsmp-line);
}
.dsmp-drawer-titles { display: grid; gap: 2px; min-width: 0; flex: 1 1 auto; }
.dsmp-drawer-title { margin: 0; font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsmp-drawer-sub { font-size: 12px; color: var(--dsmp-muted); }
.dsmp-drawer-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; }

.dsmp-cmdk { width: min(580px, 100%); max-height: 76vh; align-self: flex-start; margin-top: 8vh; }
.dsmp-cmdk-input-row { display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--dsmp-line); }
.dsmp-cmdk-input {
  flex: 1 1 auto; border: none; background: transparent; color: var(--dsmp-text); font: inherit; font-size: 14px; outline: none;
}
.dsmp-cmdk-list { flex: 1 1 auto; overflow-y: auto; padding: 8px; display: grid; gap: 2px; }
.dsmp-cmdk-item {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;
  padding: 8px 12px; border: 1px solid transparent; border-radius: 8px; background: transparent;
  color: var(--dsmp-text); font: inherit; text-align: left; cursor: pointer;
}
.dsmp-cmdk-item:hover, .dsmp-cmdk-item.is-selected { background: var(--dsmp-selection); border-color: var(--dsmp-line); }
.dsmp-cmdk-item-main { display: grid; gap: 2px; min-width: 0; }
.dsmp-cmdk-item-title { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsmp-cmdk-item-sub { font-size: 11px; color: var(--dsmp-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.dsmp-lightbox-bg { background: rgba(0, 0, 0, .82); }
.dsmp-lightbox { display: flex; flex-direction: column; width: min(1000px, 96vw); max-height: 92vh; gap: 12px; }
.dsmp-lightbox-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #f3f6fb; }
.dsmp-lightbox-name { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsmp-lightbox-stage { position: relative; flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; }
.dsmp-lightbox-img { max-width: 100%; max-height: 80vh; border-radius: 8px; object-fit: contain; }
.dsmp-lightbox-nav { position: absolute; top: 50%; transform: translateY(-50%); background: var(--dsmp-panel); }
.dsmp-lightbox-nav.is-prev { left: 8px; }
.dsmp-lightbox-nav.is-next { right: 8px; }

/* Memory Workspace Shell */
.dsmp-mem-shell {
  flex: 1 1 auto; min-height: 0; display: flex; border: 1px solid var(--dsmp-line); border-radius: 12px;
  background: var(--wb-bg, var(--dsmp-bg)); color: var(--wb-text, var(--dsmp-text)); overflow: hidden;
}
.dsmp-mem-side {
  width: 212px; flex: 0 0 212px; display: flex; flex-direction: column; min-height: 0;
  border-right: 1px solid var(--dsmp-line); background: var(--dsmp-soft); padding: 8px;
}
.dsmp-mem-shell.is-side-collapsed .dsmp-mem-side { width: 52px; flex-basis: 52px; align-items: center; padding: 8px 4px; }
.dsmp-mem-side-head { display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 4px 4px 8px; }
.dsmp-mem-side-title { font-size: 12px; font-weight: 600; color: var(--dsmp-muted); }
.dsmp-mem-groups { flex: 1 1 auto; overflow-y: auto; display: grid; gap: 12px; align-content: start; padding-right: 2px; }
.dsmp-mem-group { display: grid; gap: 2px; }
.dsmp-mem-group-title { font-size: 11px; font-weight: 600; color: var(--dsmp-dim); padding: 4px 8px; letter-spacing: .04em; }
.dsmp-mem-group-toggle {
  display: flex; align-items: center; gap: 6px; width: 100%; border: none; background: transparent;
  color: var(--dsmp-muted); font: inherit; font-size: 11px; font-weight: 600; padding: 4px 6px; border-radius: 6px; cursor: pointer; text-align: left;
}
.dsmp-mem-group-toggle:hover { background: var(--dsmp-hover); color: var(--dsmp-text); }
.dsmp-mem-group-count { margin-left: auto; font-size: 11px; color: var(--dsmp-dim); }
.dsmp-mem-group-list { display: grid; gap: 2px; }
.dsmp-mem-nav-item {
  display: flex; align-items: center; justify-content: space-between; gap: 6px; width: 100%;
  border: 1px solid transparent; background: transparent; color: var(--dsmp-muted);
  border-radius: 8px; padding: 6px 8px; font: inherit; font-size: 13px; text-align: left; cursor: pointer;
}
.dsmp-mem-nav-item:hover { background: var(--dsmp-hover); color: var(--dsmp-text); }
.dsmp-mem-nav-item[aria-current="page"] {
  background: var(--dsmp-selection); color: var(--dsmp-text); border-color: var(--dsmp-line); font-weight: 600;
}
.dsmp-mem-nav-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsmp-mem-collapsed-rail { display: grid; gap: 4px; width: 100%; justify-items: center; }
.dsmp-mem-rail-btn { width: 40px; padding: 4px 0; font-size: 11px; }
.dsmp-mem-main { flex: 1 1 auto; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.dsmp-mem-topbar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 12px 16px; border-bottom: 1px solid var(--dsmp-line); background: var(--dsmp-panel);
}
.dsmp-mem-titles { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; min-width: 0; }
.dsmp-mem-title { margin: 0; font-size: 16px; font-weight: 600; }
.dsmp-mem-hint { font-size: 12px; color: var(--dsmp-muted); }
.dsmp-mem-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dsmp-mem-panel { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 16px; }

/* Common Page Layout Helpers */
.dsmp-section-header, .dsmp-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.dsmp-section-header { justify-content: space-between; }
.dsmp-section-header h2 { margin: 0; font-size: 20px; font-weight: 600; }
.dsmp-section-header h3, .dsmp-page-content h3 { margin: 0; font-size: 14px; font-weight: 600; }
.dsmp-content { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
.dsmp-content[hidden] { display: none; }
.dsmp-page-content {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding-right: 4px; padding-bottom: 16px;
}
.dsmp-page-content > * { flex-shrink: 0; }
.dsmp-gateway-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding: 10px 0; margin-top: 8px; border-top: 1px solid var(--dsmp-line); }
.dsmp-history-header { padding: 0 0 8px; justify-content: flex-start; }
.dsmp-chat-layout { min-width: 0; position: relative; }
.dsmp-chat-rail-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.dsmp-chat-rail-search { padding: 0 8px 8px; }
.dsmp-rail-row { display: flex; align-items: stretch; gap: 2px; border-radius: 8px; border: 1px solid transparent; }
.dsmp-rail-row:hover { background: var(--dsmp-hover); }
.dsmp-rail-row.is-active { background: var(--dsmp-selection); border-color: var(--dsmp-line); }
.dsmp-rail-select {
  flex: 1 1 auto; min-width: 0; border: none; background: transparent; color: var(--dsmp-text);
  padding: 8px; text-align: left; cursor: pointer; font: inherit; display: grid; gap: 4px;
}
.dsmp-rail-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsmp-rail-name { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1 1 auto; }
.dsmp-rail-summary { font-size: 11px; color: var(--dsmp-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsmp-rail-meta { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsmp-dim); }
.dsmp-rail-pin { align-self: center; margin-right: 4px; }
.dsmp-unread-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--dsmp-accent); flex: 0 0 auto; }
.dsmp-rail-icon-list { display: grid; gap: 6px; width: 100%; justify-items: center; margin-top: 8px; overflow-y: auto; }
.dsmp-rail-icon-item {
  width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--dsmp-line);
  background: var(--dsmp-panel); color: var(--dsmp-muted); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
}
.dsmp-rail-icon-item.is-active { background: var(--dsmp-selection); border-color: var(--dsmp-accent); color: var(--dsmp-text); }
.dsmp-mobile-rail-btn { display: none; }
.dsmp-thread-wrap { position: relative; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.dsmp-day-sticky {
  position: sticky; top: 0; z-index: 2; text-align: center; padding: 4px 0;
}
.dsmp-day-sticky > span {
  display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 11px;
  color: var(--dsmp-muted); background: var(--dsmp-panel); border: 1px solid var(--dsmp-line);
}
.dsmp-new-divider {
  display: flex; align-items: center; gap: 8px; margin: 8px 0; font-size: 11px; color: var(--dsmp-accent);
}
.dsmp-new-divider::before, .dsmp-new-divider::after { content: ''; flex: 1 1 auto; height: 1px; background: var(--dsmp-accent); }
.dsmp-msg-time { font-size: 11px; color: var(--dsmp-dim); }
.dsmp-msg-content { min-width: 0; max-width: 100%; }
.dsmp-msg-text { white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; }
.dsmp-msg-text.is-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.dsmp-msg-text.is-clamped { display: -webkit-box; -webkit-line-clamp: 12; -webkit-box-orient: vertical; overflow: hidden; }
.dsmp-msg-fold-bar { display: flex; gap: 6px; margin-top: 6px; }
.dsmp-thumb-btn { border: none; padding: 0; background: transparent; cursor: zoom-in; border-radius: 8px; display: inline-flex; }
.dsmp-failed-bubble {
  border: 1px solid var(--dsmp-danger); background: var(--dsmp-danger-bg); border-radius: 12px;
  padding: 10px 12px; max-width: 80%; display: grid; gap: 6px; font-size: 13px;
}
.dsmp-failed-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsmp-danger); }
.dsmp-jump-bottom { position: absolute; right: 20px; bottom: 12px; z-index: 3; box-shadow: var(--dsmp-shadow); }
.dsmp-composer-box {
  border: 1px solid var(--dsmp-line); background: var(--dsmp-soft); border-radius: 12px;
  margin: 4px 16px 12px; padding: 8px 10px 6px; transition: border-color 140ms ease-out, background-color 140ms ease-out;
}
.dsmp-composer-box.is-drag-over { border-color: var(--dsmp-accent); background: var(--dsmp-selection); }
.dsmp-drop-hint { font-size: 12px; color: var(--dsmp-accent); font-weight: 600; padding: 4px 2px 8px; }
.dsmp-boundary-err { padding: 16px; }
/* Memory Library (Phase 3) */
.dsmp-health-strip { border: 1px solid var(--dsmp-line); border-radius: 12px; background: var(--dsmp-panel); overflow: hidden; }
.dsmp-health-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 8px 12px; }
.dsmp-health-details {
  display: flex; align-items: center; gap: 12px 16px; flex-wrap: wrap; padding: 8px 12px;
  border-top: 1px solid var(--dsmp-line); background: var(--dsmp-soft); font-size: 12px; color: var(--dsmp-muted);
}
.dsmp-fact-list { display: grid; gap: 6px; }
.dsmp-fact-item {
  display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 10px;
  border: 1px solid var(--dsmp-line); background: var(--dsmp-panel); cursor: pointer;
  transition: background-color 120ms ease-out, border-color 120ms ease-out;
}
.dsmp-fact-list.is-compact .dsmp-fact-item { padding: 6px 10px; }
.dsmp-fact-item:hover { background: var(--dsmp-hover); border-color: var(--dsmp-line-strong); }
.dsmp-fact-item.is-selected { background: var(--dsmp-selection); border-color: var(--dsmp-accent); }
.dsmp-score-pill {
  flex: 0 0 auto; min-width: 36px; text-align: center; border-radius: 6px; padding: 2px 6px;
  font-size: 12px; font-weight: 600; color: #101418; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.dsmp-fact-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 4px; }
.dsmp-fact-title { font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
.dsmp-fact-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsmp-muted); }
.dsmp-fact-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; flex: 0 0 auto; }
.dsmp-form-group { border-top: 1px solid var(--dsmp-line); padding-top: 10px; margin-top: 10px; display: grid; gap: 8px; }
.dsmp-form-group-title { font-size: 11px; font-weight: 600; color: var(--dsmp-muted); letter-spacing: .04em; }
.dsmp-quote {
  margin: 4px 0; padding: 8px 12px; border-left: 3px solid var(--dsmp-accent);
  background: var(--dsmp-soft); border-radius: 0 8px 8px 0; font-size: 12px; line-height: 1.6; overflow-wrap: anywhere;
}
.dsmp-diff-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.dsmp-diff-box { border: 1px solid var(--dsmp-line); border-radius: 8px; padding: 10px 12px; display: grid; gap: 4px; }
.dsmp-diff-box.is-self { border-color: var(--dsmp-ok); background: var(--dsmp-ok-bg); }
.dsmp-diff-box.is-extract { border-color: var(--dsmp-warn); background: var(--dsmp-warn-bg); }
.dsmp-diff-label { font-size: 11px; font-weight: 600; color: var(--dsmp-muted); }
.dsmp-diff-val { font-size: 13px; color: var(--dsmp-text); overflow-wrap: anywhere; }
.dsmp-progress-track { height: 6px; border-radius: 999px; background: var(--dsmp-layer2); overflow: hidden; }
.dsmp-progress-bar { height: 100%; border-radius: 999px; transition: width 160ms ease-out; }
.dsmp-media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 12px; }
/* StarMap (Phase 4) */
.dsmp-star-card { border: 1px solid var(--dsmp-line); border-radius: 12px; background: var(--dsmp-panel); overflow: hidden; display: flex; flex-direction: column; }
.dsmp-star-card.is-maxed { position: fixed; inset: 0; z-index: 9999; border-radius: 0; border: none; }
.dsmp-star-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border-bottom: 1px solid var(--dsmp-line); }
.dsmp-star-search-wrap {
  display: flex; align-items: center; gap: 6px; flex: 1 1 220px; min-width: 180px;
  padding: 2px 8px; border-radius: 8px; border: 1px solid var(--dsmp-line); background: var(--dsmp-layer2);
}
.dsmp-star-search { flex: 1 1 auto; min-width: 0; border: none; background: transparent; color: var(--dsmp-text); font: inherit; font-size: 12px; padding: 4px 0; outline: none; }
.dsmp-star-ctrlbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 12px; border-bottom: 1px solid var(--dsmp-line); background: var(--dsmp-soft); }
.dsmp-star-stage { display: flex; min-height: 0; position: relative; flex: 1 1 auto; }
.dsmp-star-canvas-wrap { position: relative; flex: 1 1 auto; min-width: 0; height: clamp(360px, 56vh, 560px); }
.dsmp-star-tooltip {
  position: absolute; pointer-events: none; z-index: 4; max-width: 240px; padding: 8px 10px;
  border-radius: 8px; background: rgba(12, 16, 24, .94); border: 1px solid rgba(127, 180, 255, .35);
  color: #f0f4fa; font-size: 12px; line-height: 1.5; box-shadow: var(--dsmp-shadow);
}
.dsmp-star-inspector {
  width: 280px; flex: 0 0 280px; border-left: 1px solid var(--dsmp-line); background: var(--dsmp-panel);
  padding: 12px; display: flex; flex-direction: column; gap: 10px; overflow-y: auto; max-height: 560px;
}
.dsmp-star-card.is-maxed .dsmp-star-inspector { max-height: none; }
.dsmp-star-insp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.dsmp-star-insp-neigh { border-top: 1px solid var(--dsmp-line); padding-top: 8px; display: grid; gap: 4px; }
.dsmp-star-neigh-list { display: grid; gap: 4px; max-height: 220px; overflow-y: auto; }
.dsmp-star-neigh-btn {
  display: flex; align-items: center; gap: 8px; width: 100%; padding: 5px 8px; border-radius: 6px;
  border: 1px solid transparent; background: transparent; color: var(--dsmp-text); font: inherit; font-size: 12px; cursor: pointer;
}
.dsmp-star-neigh-btn:hover, .dsmp-star-neigh-btn.is-active { background: var(--dsmp-selection); border-color: var(--dsmp-line); }
.dsmp-star-dot { width: 8px; height: 8px; border-radius: 999px; display: inline-block; flex: 0 0 auto; }
.dsmp-star-legend { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 8px 12px; border-top: 1px solid var(--dsmp-line); font-size: 11px; color: var(--dsmp-muted); }
.dsmp-star-leg-item { display: inline-flex; align-items: center; gap: 5px; }
.dsmp-star-facts-list { border-top: 1px solid var(--dsmp-line); max-height: 200px; overflow-y: auto; padding: 8px 12px; display: grid; gap: 4px; background: var(--dsmp-soft); }
/* QQ & Settings (Phase 5) */
.dsmp-qq-shell {
  flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column;
  border: 1px solid var(--dsmp-line); border-radius: 12px; background: var(--dsmp-bg); overflow: hidden;
}
.dsmp-qq-statusbar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap;
  padding: 10px 14px; border-bottom: 1px solid var(--dsmp-line); background: var(--dsmp-panel);
}
.dsmp-qq-status-pills, .dsmp-qq-status-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dsmp-qq-nav {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 14px;
  border-bottom: 1px solid var(--dsmp-line); background: var(--dsmp-soft);
}
.dsmp-qq-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 16px; }
.dsmp-danger-zone {
  border: 1px solid var(--dsmp-danger); background: var(--dsmp-danger-bg); border-radius: 12px;
  padding: 14px; display: grid; gap: 12px;
}
.dsmp-danger-zone-head { display: flex; align-items: center; gap: 6px; color: var(--dsmp-danger); font-size: 13px; }
.dsmp-mt8 { margin-top: 8px; }

/* Responsive Breakpoints (640 / 900 / 1200) */
@container (max-width: 960px) {
  .dsmp-mem-side { width: 184px; flex-basis: 184px; }
}
@container (max-width: 780px) {
  .dsmp-mem-shell { flex-direction: column; }
  .dsmp-mem-side { width: 100% !important; flex: 0 0 auto !important; border-right: none; border-bottom: 1px solid var(--dsmp-line); max-height: 200px; overflow-y: auto; }
  .dsmp-mem-groups { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-start; }
  .dsmp-mem-group { flex: 0 1 auto; }
  .dsmp-mem-group-list { display: flex; flex-wrap: wrap; gap: 4px; }
  .dsmp-mem-nav-item { width: auto; white-space: nowrap; }
}
@container (max-width: 640px) {
  .dsmp-header { justify-content: flex-start; }
  .dsmp-brand-page { display: none; }
  .dsmp-header-right { margin-left: 0; width: 100%; justify-content: space-between; }
  .dsmp-chat-layout > aside { display: none !important; }
  .dsmp-chat-layout.is-mobile-rail-open > aside {
    display: flex !important; position: absolute; inset: 0 auto 0 0; z-index: 8;
    width: min(260px, 84%) !important; max-width: 84%;
    background: var(--dsmp-panel) !important;
    border-right: 1px solid var(--dsmp-line-strong) !important;
    box-shadow: var(--dsmp-shadow);
  }
  .dsmp-mobile-rail-btn { display: inline-flex !important; }
  .dsmp-drawer { top: auto; left: 0; right: 0; bottom: 0; width: 100vw; max-height: 82vh; border-left: none; border-top: 1px solid var(--dsmp-line-strong); border-radius: 12px 12px 0 0; }
  .dsmp-star-stage { flex-direction: column; }
  .dsmp-star-inspector { width: 100%; flex: 0 0 auto; border-left: none; border-top: 1px solid var(--dsmp-line); max-height: 280px; }
  .dsmp-table thead { display: none; }
  .dsmp-table, .dsmp-table tbody, .dsmp-table tr, .dsmp-table td { display: block; width: 100%; }
  .dsmp-table tr { padding: 10px 12px; border-bottom: 1px solid var(--dsmp-line); display: grid; gap: 4px; }
  .dsmp-table td { padding: 2px 0; border-bottom: none; display: flex; justify-content: space-between; gap: 12px; text-align: right; }
  .dsmp-table td::before { content: attr(data-label); color: var(--dsmp-muted); font-size: 11px; text-align: left; flex: 0 0 auto; }
}
@media (prefers-reduced-motion: reduce) {
  .dsmp-panel *, .dsmp-panel *::before, .dsmp-panel *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

    const wantsMemory = () => parsePanelHash(window.location?.hash || '', window.location?.search || '').tab === 'memory';

    function ShortcutHelpModal({ open, onClose }) {
      React.useEffect(() => {
        if (!open || typeof window === 'undefined') return undefined;
        const onKey = (ev) => { if (ev.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [open, onClose]);
      if (!open) return null;
      const rows = [
        ['Ctrl / Cmd + K', '打开全局搜索与命令面板'],
        ['Esc', '关闭当前抽屉 / 弹层 / 退出全屏'],
        ['?', '打开或关闭快捷键说明'],
        ['Enter / Shift+Enter', '聊天发送消息 / 换行'],
        ['Ctrl + Enter', '在事实更正表单中保存'],
        ['方向键 / + / -', '在记忆星图画布聚焦时平移旋转与缩放']
      ];
      return h('div', {
        className: 'dsmp-overlay',
        onClick: (ev) => { if (ev.target === ev.currentTarget) onClose(); }
      },
        h('div', { className: 'dsmp-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '快捷键说明' },
          h('div', { className: 'dsmp-modal-head' },
            h('h3', { className: 'dsmp-modal-title' }, '快捷键'),
            h(UI.IconButton, { label: '关闭', onClick: onClose }, Icons.close(16))
          ),
          h('div', { className: 'dsmp-modal-body' },
            rows.map(([keys, desc]) => h('div', { key: keys, className: 'dsmp-kv' },
              h('span', { className: 'dsmp-kbd' }, keys),
              h('span', { className: 'dsmp-kv-value' }, desc)
            ))
          )
        )
      );
    }

    function CommandPalette({ open, onClose, onNavigate, onAction }) {
      const [query, setQuery] = React.useState('');
      const [cursor, setCursor] = React.useState(0);
      const [facts, setFacts] = React.useState([]);
      const [sessions, setSessions] = React.useState([]);
      const [loaded, setLoaded] = React.useState(false);
      const inputRef = React.useRef(null);

      React.useEffect(() => {
        if (!open) { setQuery(''); setCursor(0); return undefined; }
        requestAnimationFrame(() => { if (inputRef.current && inputRef.current.focus) inputRef.current.focus(); });
        if (!loaded) {
          setLoaded(true);
          apiFetch('/api/dsmp/workbench?view=facts', { cache: 'no-store' })
            .then((r) => r.json())
            .then((d) => { if (d && d.ok !== false && Array.isArray(d.rows)) setFacts(d.rows.slice(0, 200)); })
            .catch(() => {});
          apiFetch('/api/dsmp/chat/sessions', { cache: 'no-store' })
            .then((r) => r.json())
            .then((d) => { if (d && d.ok !== false && Array.isArray(d.sessions)) setSessions(d.sessions); })
            .catch(() => {});
        }
        return undefined;
      }, [open, loaded]);

      const allItems = React.useMemo(() => {
        const list = [
          { id: 'nav:chat', group: '页面', title: '聊天', subtitle: '桌面对话与实时 QQ 会话', keywords: 'chat message 对话', run: () => onNavigate({ tab: 'chat' }) },
          { id: 'act:history', group: '操作', title: '打开聊天历史抽屉', subtitle: '全文检索与按天浏览会话记录', keywords: 'history log 历史记录', run: () => onAction('open-history') },
          { id: 'act:refresh', group: '操作', title: '刷新面板状态', subtitle: '重新读取连接状态与待裁决数', keywords: 'reload status 刷新', run: () => onAction('reload-status') },
          ...MEMORY_VIEWS.map(([id, label]) => {
            const info = resolveMemoryView(id);
            return {
              id: `mem:${id}`,
              group: `记忆 · ${info.group}`,
              title: label,
              subtitle: `记忆工作区 / ${id}`,
              keywords: `memory 记忆 ${id} ${info.group}`,
              run: () => onNavigate({ tab: 'memory', memoryView: id })
            };
          }),
          ...QQ_SECTIONS.map(([id, label]) => ({
            id: `qq:${id}`,
            group: 'QQ 连接',
            title: `QQ · ${label}`,
            subtitle: `QQ Bridge / ${id}`,
            keywords: `qq bridge 通道 ${id}`,
            run: () => onNavigate({ tab: 'qq', qqSection: id })
          })),
          ...[
            ['appearance', '设置 · 外观与缩放', '缩放 80–160% 与主题说明'],
            ['model', '设置 · 模型与 API', '切换生效模型与宿主默认'],
            ['persona', '设置 · 角色卡编辑', '编辑、保存或删除人设卡'],
            ['memory', '设置 · 记忆与数据（备份/换机/导入）', '备份恢复、一键换机、导入记忆与旧工作台'],
            ['services', '设置 · 服务与诊断', 'QQ/ComfyUI/SoVITS 启停与诊断摘要'],
            ['about', '设置 · 关于', '版本、快捷键与运行说明']
          ].map(([id, title, subtitle]) => ({
            id: `set:${id}`,
            group: '设置',
            title,
            subtitle,
            keywords: `settings 设置 ${id}`,
            run: () => onNavigate({ tab: 'settings', settingsGroup: id })
          })),
          ...sessions.map((s) => ({
            id: `sess:${s.id}`,
            group: '会话',
            title: s.title || '未命名会话',
            subtitle: `${s.live ? '当前 QQ · ' : ''}${String(s.id || '').slice(-8)}`,
            keywords: `session 会话 ${s.id}`,
            run: () => onNavigate({ tab: 'chat', sessionId: s.id })
          })),
          ...facts.map((f) => ({
            id: `fact:${f.id}`,
            group: '长期事实',
            title: String(f.value || f.text || f.id).slice(0, 64),
            subtitle: `${f.tier || '—'} · 分数 ${Math.round(Number(f.score) || 0)} · ${f.topicTitle || f.topicId || '未分类'}`,
            keywords: `fact 事实 ${f.slot || ''} ${f.slotLabel || ''} ${f.topicTitle || ''} ${f.id}`,
            run: () => onNavigate({ tab: 'memory', memoryView: 'facts', factId: f.id })
          }))
        ];
        return list;
      }, [facts, sessions, onNavigate, onAction]);

      const results = React.useMemo(() => searchCommands(query, allItems), [query, allItems]);
      const safeCursor = results.length ? Math.min(cursor, results.length - 1) : 0;

      if (!open) return null;
      const runSelected = (item) => {
        if (!item) return;
        onClose();
        item.run();
      };
      return h('div', {
        className: 'dsmp-overlay',
        onClick: (ev) => { if (ev.target === ev.currentTarget) onClose(); }
      },
        h('div', {
          className: 'dsmp-modal dsmp-cmdk',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '全局搜索与命令面板',
          onKeyDown: (ev) => {
            if (ev.key === 'Escape') { ev.preventDefault(); onClose(); }
            else if (ev.key === 'ArrowDown') { ev.preventDefault(); setCursor((c) => (results.length ? (c + 1) % results.length : 0)); }
            else if (ev.key === 'ArrowUp') { ev.preventDefault(); setCursor((c) => (results.length ? (c - 1 + results.length) % results.length : 0)); }
            else if (ev.key === 'Enter' && results[safeCursor]) { ev.preventDefault(); runSelected(results[safeCursor]); }
          }
        },
          h('div', { className: 'dsmp-cmdk-input-row' },
            Icons.search(16),
            h('input', {
              ref: inputRef,
              className: 'dsmp-cmdk-input',
              value: query,
              placeholder: '搜索视图、长期事实、会话、设置项或操作…',
              'aria-label': '搜索视图、事实、会话或设置',
              onChange: (e) => { setQuery(e.target.value); setCursor(0); }
            }),
            h('span', { className: 'dsmp-kbd' }, 'Esc')
          ),
          h('div', { className: 'dsmp-cmdk-list', role: 'listbox' },
            results.length
              ? results.map((item, idx) => h('button', {
                  key: item.id,
                  type: 'button',
                  role: 'option',
                  'aria-selected': idx === safeCursor,
                  className: ['dsmp-cmdk-item', idx === safeCursor ? 'is-selected' : ''].filter(Boolean).join(' '),
                  onMouseEnter: () => setCursor(idx),
                  onClick: () => runSelected(item)
                },
                  h('div', { className: 'dsmp-cmdk-item-main' },
                    h('span', { className: 'dsmp-cmdk-item-title' }, item.title),
                    item.subtitle ? h('span', { className: 'dsmp-cmdk-item-sub' }, item.subtitle) : null
                  ),
                  h(UI.Chip, { tone: 'neutral' }, item.group)
                ))
              : h(UI.EmptyState, {
                  title: '没有匹配的结果',
                  description: '可以试试输入视图名（如「星图」「账单」「白名单」）、事实关键词或设置项。'
                })
          )
        )
      );
    }

    function DsmpPanel() {
      const initialRoute = React.useMemo(
        () => parsePanelHash(window.location?.hash || '', window.location?.search || ''),
        []
      );
      const [tab, setTab] = React.useState(initialRoute.tab);
      const [memoryView, setMemoryView] = React.useState(() => (
        initialRoute.hasSubView ? initialRoute.memoryView : resolveMemoryView(storageGet(STORAGE_KEYS.memoryView, 'graph')).view
      ));
      const [qqSection, setQqSection] = React.useState(() => (
        initialRoute.hasSubView && initialRoute.tab === 'qq' ? initialRoute.qqSection : storageGet(STORAGE_KEYS.qqSection, 'overview')
      ));
      const [settingsGroup, setSettingsGroup] = React.useState(initialRoute.settingsGroup || '');
      const [memNavReq, setMemNavReq] = React.useState(null);
      const [chatNavReq, setChatNavReq] = React.useState(null);
      const [showHistory, setShowHistory] = React.useState(false);
      const [cmdOpen, setCmdOpen] = React.useState(false);
      const [helpOpen, setHelpOpen] = React.useState(false);
      const [scale, setScale] = React.useState(() => {
        try { return Math.min(160, Math.max(80, Number(localStorage.getItem('dsmp.ui.scale')) || 100)); } catch { return 100; }
      });
      const [status, setStatus] = React.useState(null);
      const [error, setError] = React.useState('');

      const syncHash = React.useCallback((next) => {
        try {
          if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return;
          const hStr = formatPanelHash(next);
          if (window.location && window.location.hash !== hStr) {
            window.history.replaceState(null, '', hStr);
          }
        } catch { /* ignore restricted history API */ }
      }, []);

      const reload = React.useCallback(async () => {
        try {
          const res = await apiFetch('/api/dsmp/status', { cache: 'no-store' });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || '状态读取失败');
          shell.label = data.panel?.label || '记忆面板';
          shell.role = data.panel?.role?.name || '';
          setStatus(data);
          setError('');
        } catch (err) {
          setError(String(err?.message || err));
        }
      }, []);
      React.useEffect(() => { reload(); }, [reload]);

      React.useEffect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
        const onHash = () => {
          const parsed = parsePanelHash(window.location?.hash || '', window.location?.search || '');
          if (!parsed.explicit) return;
          setTab(parsed.tab);
          if (parsed.tab === 'memory' && parsed.hasSubView) {
            setMemoryView(parsed.memoryView);
            setMemNavReq({ view: parsed.memoryView, nonce: Date.now() });
          } else if (parsed.tab === 'qq' && parsed.hasSubView) {
            setQqSection(parsed.qqSection);
          } else if (parsed.tab === 'settings' && parsed.hasSubView) {
            setSettingsGroup(parsed.settingsGroup);
          }
        };
        const onKey = (ev) => {
          if ((ev.ctrlKey || ev.metaKey) && String(ev.key || '').toLowerCase() === 'k') {
            ev.preventDefault();
            setCmdOpen((prev) => !prev);
            return;
          }
          if (ev.key === '?' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
            const tag = String(ev.target && ev.target.tagName || '').toUpperCase();
            if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(ev.target && ev.target.isContentEditable)) {
              ev.preventDefault();
              setHelpOpen((prev) => !prev);
            }
          }
        };
        window.addEventListener('hashchange', onHash);
        window.addEventListener('keydown', onKey);
        return () => {
          window.removeEventListener('hashchange', onHash);
          window.removeEventListener('keydown', onKey);
        };
      }, []);

      async function recheck() {
        try {
          await apiFetch('/api/dsmp/selfcheck', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
          toastBus.ok('已完成重新自检');
        } catch (err) {
          toastBus.error('重新自检失败：' + String(err?.message || err), recheck);
        } finally {
          await reload();
        }
      }

      const navigateTo = React.useCallback((target) => {
        const nextTab = target.tab || tab;
        setTab(nextTab);
        if (nextTab === 'memory') {
          const mapped = resolveMemoryView(target.memoryView || memoryView);
          setMemoryView(mapped.view);
          setMemNavReq({ view: mapped.view, factId: target.factId || '', nonce: Date.now() + Math.random() });
          syncHash({ tab: 'memory', memoryView: mapped.view });
        } else if (nextTab === 'qq') {
          const sec = target.qqSection || qqSection || 'overview';
          setQqSection(sec);
          syncHash({ tab: 'qq', qqSection: sec });
        } else if (nextTab === 'settings') {
          const grp = target.settingsGroup || '';
          setSettingsGroup(grp);
          syncHash({ tab: 'settings', settingsGroup: grp });
        } else {
          if (target.sessionId) setChatNavReq({ sessionId: target.sessionId, nonce: Date.now() + Math.random() });
          syncHash({ tab: 'chat' });
        }
      }, [tab, memoryView, qqSection, syncHash]);

      function openMemory(view) {
        navigateTo({ tab: 'memory', memoryView: view });
      }
      function openSettings(group) {
        navigateTo({ tab: 'settings', settingsGroup: group || '' });
      }
      function openQq(sec) {
        navigateTo({ tab: 'qq', qqSection: sec || 'overview' });
      }
      function setZoom(value) {
        setScale(value);
        try { localStorage.setItem('dsmp.ui.scale', String(value)); } catch { /* optional preference */ }
      }

      const handleAction = React.useCallback((action) => {
        if (action === 'open-history') {
          setTab('chat');
          setShowHistory(true);
        } else if (action === 'reload-status') {
          reload().then(() => toastBus.ok('状态已刷新'));
        }
      }, [reload]);

      const reviews = status?.disputes?.pending || 0;
      const tabs = [
        ['chat', '聊天', 0],
        ['memory', '记忆', reviews],
        ['qq', 'QQ 连接', 0],
        ['settings', '设置', 0]
      ];
      const pageTitles = { chat: '聊天', memory: '记忆', qq: 'QQ 连接', settings: '设置' };
      const failed = (status?.selfCheck || []).filter((row) => row && row.ok === false);

      return h('div', { className: 'dsmp-panel', style: { zoom: scale / 100 } },
        h('style', null, PANEL_CSS),
        h('header', { className: 'dsmp-header' },
          h('div', { className: 'dsmp-brand' },
            h(DsmpIcon, { size: 18 }),
            h('h1', null, '记忆面板'),
            h('span', { className: 'dsmp-brand-page' }, pageTitles[tab] || '')
          ),
          h('nav', { className: 'dsmp-primary-nav', 'aria-label': '记忆面板导航' },
            ...tabs.map(([id, label, badge]) => h('button', {
              key: id,
              type: 'button',
              className: 'dsmp-nav-button',
              'aria-current': id === tab ? 'page' : undefined,
              onClick: () => {
                if (id === tab && id === 'chat') setShowHistory(false);
                navigateTo({ tab: id });
              }
            }, label, badge ? h('span', { className: 'dsmp-nav-badge', 'aria-label': `${badge} 项待处理` }, String(badge)) : null))
          ),
          h('div', { className: 'dsmp-header-right' },
            h(UI.Button, {
              size: 'sm',
              variant: 'secondary',
              onClick: () => setCmdOpen(true),
              title: '全局搜索视图、事实、会话或设置（Ctrl/Cmd+K）',
              'aria-label': '全局搜索（Ctrl+K）'
            }, Icons.search(16), '搜索', h('span', { className: 'dsmp-kbd' }, 'Ctrl K')),
            h(UI.IconButton, {
              label: '快捷键说明',
              title: '快捷键说明（?）',
              onClick: () => setHelpOpen(true)
            }, Icons.keyboard(16)),
            h('button', {
              type: 'button',
              className: 'dsmp-status',
              'data-online': status?.mode === 'qq' ? 'true' : 'false',
              'data-mode': status?.mode || 'local',
              title: '查看连接与服务诊断',
              onClick: () => openSettings('services')
            }, status ? modeText(status.mode) : '连接中')
          )
        ),
        error ? h(UI.Banner, { tone: 'danger', onRetry: reload, onDismiss: () => setError('') }, error) : null,
        failed.length ? h(UI.Banner, {
          tone: 'warn',
          onRetry: recheck,
          retryLabel: '重新检查'
        }, '启动自检发现异常：' + failed.map((row) => row.label).join('、')) : null,
        h(PanelErrorBoundary, { key: tab },
          tab === 'chat'
            ? h('div', { className: 'dsmp-content' },
                h(ChatTab, {
                  status,
                  active: tab === 'chat',
                  onRefresh: reload,
                  onOpenHistory: () => setShowHistory(true),
                  navRequest: chatNavReq
                }),
                h(UI.Drawer, {
                  open: showHistory,
                  title: '聊天历史',
                  subtitle: 'DSH 会话日志单一真源',
                  width: 520,
                  onClose: () => setShowHistory(false)
                }, h(HistoryTab, null))
              )
            : h('div', { className: 'dsmp-content' },
                tab === 'memory'
                  ? h(MemoryTab, {
                      status,
                      onRefresh: reload,
                      initialView: memoryView,
                      navRequest: memNavReq,
                      onViewChange: (v) => { setMemoryView(v); syncHash({ tab: 'memory', memoryView: v }); },
                      onOpenSettings: openSettings,
                      onOpenQq: openQq,
                      onOpenHistory: () => { setTab('chat'); setShowHistory(true); }
                    })
                  : tab === 'qq'
                    ? h(QqChannelTab, {
                        initialSection: qqSection,
                        onSectionChange: (s) => { setQqSection(s); storageSet(STORAGE_KEYS.qqSection, s); syncHash({ tab: 'qq', qqSection: s }); },
                        onOpenSettings: openSettings,
                        onOpenMemory: openMemory
                      })
                    : h(SettingsTab, {
                        status,
                        reload,
                        scale,
                        onScale: setZoom,
                        onOpenMemory: openMemory,
                        focusGroup: settingsGroup
                      })
              )
        ),
        h(CommandPalette, {
          open: cmdOpen,
          onClose: () => setCmdOpen(false),
          onNavigate: navigateTo,
          onAction: handleAction
        }),
        h(ShortcutHelpModal, { open: helpOpen, onClose: () => setHelpOpen(false) }),
        h(ToastHost, null),
        h(ConfirmDialogHost, null)
      );
    }

    function apply(ctx) {
      installClientErrorHooks();
      const disposers = [];
      disposers.push(ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'dsmp',
        order: 29,
        label: () => '记忆面板'
      }, DsmpIcon)));
      disposers.push(ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: 'dsmp'
      }, DsmpPanel)));
      if (wantsMemory()) {
        let selected = false;
        const openMemoryPanel = () => {
          if (selected || !ctx.slots.entries('main').some((entry) => entry.options.key === 'dsmp')) return;
          ctx.layout.selectPanel('dsmp');
          selected = true;
        };
        disposers.push(ctx.slots.subscribe('main', openMemoryPanel));
        openMemoryPanel();
      }
      return () => {
        for (const dispose of disposers) {
          try { dispose(); } catch { /* ignore double dispose */ }
        }
      };
    }

    const __PANEL_HELPERS__ = {
      LEGACY_VIEW_MAP,
      MEMORY_VIEWS,
      MEMORY_GROUPS,
      QQ_SECTION_IDS,
      SETTINGS_GROUP_IDS,
      resolveMemoryView,
      parsePanelHash,
      formatPanelHash,
      filterAndSortFacts,
      searchCommands,
      fmtNumber,
      fmtMoney,
      fmtPercent,
      fmtBytes,
      fmtDuration,
      fmtRelativeTime,
      fmtTime,
      starBuildSpatialGrid,
      starStepFast,
      starCreateSim,
      starAdvanceSim,
      buildStarSim,
      starBuildAdjacency,
      starNeighbors,
      starFilterNodes,
      starSearchNodes,
      buildSanitizedDiagnostics
    };

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});

