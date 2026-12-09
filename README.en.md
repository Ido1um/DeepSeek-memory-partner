# Lumielle (星语)

> **Formerly DeepSeek-memory-partner (DSMP)** · Memory Kernel: **Rune 3.1.3** · Product Version: **2.3.10**

[中文说明](README.md) · [Install Guide](INSTALL.md) · [2.3.10 Release Notes](docs/Lumielle-2.3.10.md) · [2.3.8 Release Notes](docs/Lumielle-2.3.8.md) · [2.3.7 Panel UX Overhaul](docs/DSMP-2.3.7.md) · [Benchmark Report](docs/benchmarks/DSMP-2.3.6-report.md) · [Rune-Benchmark](https://github.com/Asterelys-Labs/Rune-Benchmark) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

**Lumielle (星语)** is a **local-first** long-term memory companion and desktop chat plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai). In one zero-runtime-dependency package, it brings together the **Rune long-term memory kernel**, a **desktop chat panel**, a **visual memory workspace (with a 3D StarMap)**, and an **optional QQ bridge**—so your AI companion remembers what matters, stays inspectable and editable, and keeps all data strictly on your local disk.

You can use the complete desktop chat, long-term memory, 3D StarMap, and local backup features standalone—no QQ setup or external database required.

---

## Product & Kernel Architecture

Starting in **2.3.8**, the product is named **Lumielle (星语)** while maintaining a clear **two-layer evolution boundary** with its memory kernel **Rune**:

| Layer | Name | Path / Technical Package | Version | Responsibility |
| --- | --- | --- | --- | --- |
| **Product Layer** | **Lumielle (星语)** | `lib/` (`@local/dsmp`) | **2.3.10** | DSH host plugin, desktop chat panel, 3D StarMap & memory workspace, global command palette, backup/import/migration, and optional QQ controls |
| **Memory Kernel** | **Rune** (Rune Memory Kernel) | `vendor/memory/` (`@local/deepseek-memory`) | **3.1.3** | Append-only fact event log, live profile card projection, 7-day rolling window & archive, structured recall, importance scoring, nightly review, and rotation handovers |
| **Optional Bridge** | **DSH-QQ-bridge** | `components/DSH-QQ-bridge/` | Optional | OneBot v11 messaging bridge, three-state memory policies, three-tier send quotas, strict allowlists, and local ops console |

> **Zero-Breaking Compatibility (Historical Technical Identifiers)**: Release `2.3.8` performs a **brand-layer rename only** (`GET /api/dsmp/status` exposes `name: "Lumielle"`, a top-level `product` descriptor, and `kernel` metadata for `Rune 3.1.3`). Package names (`@local/dsmp`, `@local/deepseek-memory`), plugin ID (`dsmp`), HTTP routes (`/api/dsmp/*`), native tool prefix (`dsmp_memory_*`), settings namespace, and on-disk memory formats are intentionally preserved as historical technical identifiers for seamless, zero-migration upgrades.

---

## Why Lumielle?

1. **Structured memory, not an opaque vector dump**: Facts carry conversation turn anchors, timestamps, topics/slots, versioned revision chains, and importance decay. Corrections write `supersede` events; invalidations disappear from the very next prompt injection.
2. **Visible, editable, and reversible**: Explore your memory graph in 3D, inspect every fact's revision chain and source turn, import existing memory files with conflict previews, or roll back an entire import batch in one click.
3. **Local-first, single-writer, auditable**: Zero runtime npm dependencies for the core plugin; exclusive single-writer leases with fencing epochs prevent concurrent corruption; zero telemetry, cloud sync, or third-party CDNs.

---

## Core Capabilities

### 1. Rune 3.1.3 Structured Long-Term Memory Kernel
- **Event Log + Live Fact Card Projection**: Long-term facts persist in an append-only event stream (`state/longterm.jsonl`) and project in real time to a compact card (`profile.md`), injected at `agent/pre-step` without mutating user messages.
- **Immediate Updates & Deterministic Time Routing**: Attribute corrections default to versioned `supersede` events; invalidations, restores, dispute resolutions, and imports rebuild the projected card immediately; `search()` forwards the caller's `now` timestamp into `routeQuery()` so relative date and task-window queries never drift.
- **Multi-Layer Time & Importance Organization**: Combines pinned rules, topic clusters, episode index, 7-day rolling window handovers, monthly rolling digests, composite importance scoring, dispute queues, and full revision history.
- **Controlled Nightly Maintenance**: Nightly gap-checks, scope narrowing, and rewrites validate against original dialogue evidence with per-evidence-day quotas; rollbacks refund quota idempotently while protecting future dates, birthdays, and recurring anchors.
- **7 Native DSH Tools**: Registers `dsmp_memory_search`, `dsmp_memory_recall`, `dsmp_memory_window`, `dsmp_memory_write`, `dsmp_memory_edit`, `dsmp_memory_photo`, and `dsmp_memory_todo` directly through `ctx.tools`—no MCP subprocess needed—with lease guards and lossless JSON output.

### 2. Desktop Chat Panel & 3D Memory StarMap
- **Focused 4-Tab IA & Global Command Palette**: Top-level navigation consolidates into **Chat / Memory / Connect (QQ) / Settings**; press `Ctrl/Cmd+K` from anywhere to jump across views, sessions, facts, and settings, or `?` for shortcuts, with 100% compatibility for legacy deep links and all 20 legacy view IDs.
- **Unified Chat & History Drawer**: Session sidebar with search, persistent pinning, unread badges, and narrow-screen slide-over; message stream with burst grouping, sticky date dividers, long-message folding/copy, image lightbox, in-place retry, floating "Jump to latest", and auto-growing input; chat history moves into a right-hand drawer with visibility-aware polling pause. Shares one DSH session history and unified wake envelope with QQ (8-second burst merging, multi-step turns, and panel outbox image routing).
- **3D Spatial-Hash Memory StarMap**: Powered by 3D spatial hashing and centroid far-field repulsion (< 300ms synchronous layout for 600 nodes; progressive chunked layout for larger graphs), with combinable tier/type/person/time/status filters (no layout rerun), search-and-focus, 1-hop hover highlighting, right-hand Inspector drawer, and keyboard controls.
- **Memory Governance & File Import**: Organizes 20 views into **StarMap / Library / Runtime / Advanced (collapsed by default)**—searchable/sortable Facts with detail drawer, batch Claims review, split-diff Disputes with inline merge, daily cost SVG bar chart, and **Settings → Import Memory Files** supporting Lumielle / legacy DSMP JSON, Markdown, TXT, and `longterm.jsonl` (UTF-8 / GBK auto-detect) with batch undo.
- **Native Look & Unified Feedback**: Inherits DSH light/dark host tokens with `640 / 900 / 1200` responsive breakpoints, unified toast notifications, and impact-aware confirmation modals (zero native `alert/confirm/prompt`).

### 3. Local Safety Boundaries, Portability & Observability
- **Single-Writer Lease & Self-Healing**: Exclusive `state/engine-lease.json` locking with monotonic fencing epochs prevents concurrent writes across the plugin, optional bridge, and standalone workbench, with automatic expired-lease recovery after restarts.
- **Backup, Migration & Diagnostics**: Pre-write automatic backups, guided directory migration, local backup/restore, one-click machine pack export/import with path rewriting, and one-click **Copy sanitized diagnostics**.
- **Opt-In Privacy-Preserving Eval Trace**: Disabled by default. Setting `DSMP_EVAL_TRACE=<dir>` writes sanitized JSONL trace entries across panel injection, QQ bridge assembly, and native tools (SHA-256 hashes, character counts, and section markers only—never raw text or memory values).

### 4. Optional QQ Bridge
- Standalone source under [components/DSH-QQ-bridge](components/DSH-QQ-bridge/README.md) for OneBot v11 gateways (configured and installed separately).
- Supports per-session **three-state memory policies** (`off` / `chat` / `full`), **three-tier send quotas** (owner DM / other DM / group), strict allowlist validation, and a persistent top connection bar.

---

## Recent Highlights (2.3.3 – 2.3.10)

- **2.3.10 (Current)** improves QQ turn closure and wake-up handling. The administrator chat preset hides context-folding tools, and proactive checks use unread messages and still-pending items. [2.3.10 release notes](docs/Lumielle-2.3.10.md)

- **2.3.8**: Product renamed to **Lumielle (星语)** while keeping **Rune 3.1.3** as the memory kernel; added `product` identity metadata to `GET /api/dsmp/status`; replaced hardcoded `2.3.7` / `DSMP` strings in Settings About & sanitized diagnostics with dynamic product/version rendering; forwarded `now` from `search()` to `routeQuery()` for deterministic task-window recall; preserved all historical technical identifiers for zero-breaking compatibility. See [docs/Lumielle-2.3.8.md](docs/Lumielle-2.3.8.md).
- **2.3.7**: Formally named the memory kernel **Rune 3.1.3** and overhauled the desktop panel IA & UX (`Ctrl/Cmd+K` command palette, 3D spatial-hash StarMap, Chat & History drawer, Fact drawer, batch claims, split-diff disputes, daily cost chart, 6-group searchable Settings). See [docs/DSMP-2.3.7.md](docs/DSMP-2.3.7.md).
- **2.3.6**: Added opt-in, privacy-preserving `DSMP_EVAL_TRACE` tracing across all three runtime entry points (`lib/eval-trace.js`).
- **2.3.5**: Fixed five memory consistency issues (content-based projection refresh, idempotent `itemId` replay, idempotent `turnId` completion, caller-timestamp handling).
- **2.3.4**: Unified desktop panel sends with the QQ wake envelope (`lib/panel-wake.js`), adding 8-second burst merging, multi-step turns, deduplicated shared history, and panel outbox image routing.
- **2.3.3**: Added Settings → Memory File Import (JSON / TXT / MD / JSONL) with batch undo, immediate card rebuild on invalidation, and default `supersede` versioning.

See [CHANGELOG.md](CHANGELOG.md) for the complete release history.

---

## Benchmarks & Visual Report

Lumielle / Rune is verified by the standalone, offline-reproducible four-layer benchmark suite **[Rune-Benchmark](https://github.com/Asterelys-Labs/Rune-Benchmark)** (L0 deterministic regression, L1 isolated sandbox & 3-entry trace, L2 paired semantic eval, and L3 30-day cross-month rotation compare):

![Rune Memory Kernel Four-Layer Benchmark Overview](docs/benchmarks/charts/overview-2.3.6.svg)

- **L0 Deterministic Engine**: **87 / 87 assertions pass** across 24 story families, 0 hard-gate violations (G1–G4), 0 model calls, byte-identical `freeze.json` across `--jobs 1` and `--jobs 4`.
- **L1 Isolated Host**: **20 / 20** offline Windows Sandbox sign-off checks passed; 3-entry sanitized trace (`panel`, `qq-bridge`, `native-tool`) passed 14/14 checks with zero raw-text leakage.
- **L2 Paired Semantic Eval**: `full` arm scored **24 / 24** vs `none` **8 / 24** (`+16 Memory Lift`, 0 hallucinations on 8 absent cases).
- **L3 30-Day Rotation Compare**: **4 / 4** scheduled rotations and one-shot handovers verified with 0 duplicate handovers and **−17.8%** lower steady-state per-turn prompt size.

Read the full report & reproduction steps: **[Benchmark Visual Report](docs/benchmarks/DSMP-2.3.6-report.md)** · **[DSMP-Benchmark Repository](https://github.com/Asterelys-Labs/Rune-Benchmark)**

---

## Quick Start

### Requirements
- **DeepSeek Harness** `>= 0.2.1-rc.2`
- **Node.js** `>= 22.13.0`
- Zero runtime npm dependencies and no frontend build step for the core plugin; install bridge dependencies separately only if enabling the optional QQ bridge.

### Install
Follow [INSTALL.md](INSTALL.md) for full instructions:

```bash
dsh plugin --profile desktop add "<DSMP_PLUGIN_ROOT>"
```

Restart DeepSeek Harness, open **Memory Panel → Settings**, and choose a writable local memory directory. `GET /api/dsmp/status` should report `name: "Lumielle"`, `version: "2.3.10"`, and `kernel.name: "Rune"` (`3.1.3`).

### Test & Package

```bash
# Run the automated regression test suite
npm test

# Build the core plugin tarball
node scripts/pack.mjs
```

---

## Repository Layout

| Path | Description |
| --- | --- |
| `lib/` | Lumielle 2.3.10 host plugin, HTTP routes, desktop web panel (`client.js`), lease, injection, tools, backup, and importer |
| `vendor/memory/` | **Rune 3.1.3** memory kernel source (package `@local/deepseek-memory`, zero runtime npm dependencies) |
| `workbench/` | Standalone local memory workbench (`127.0.0.1` only) |
| `components/DSH-QQ-bridge/` | Optional QQ bridge source, DSH presets, and example configuration |
| `scripts/` | Layout checker (`check-memory-layout.mjs`), ledger linter (`lint-window-ledger.mjs`), and packager (`pack.mjs`) |
| `test/` | Automated regression test suite (`node:test`) |
| `docs/` | Release notes, visual benchmark report, and rollback documentation |

---

## Privacy & Security

- **Local-first by design**: Memory, media, logs, and settings remain strictly inside your configured local directory; zero telemetry, third-party CDNs, or outbound analytics.
- **Localhost guards & sanitized diagnostics**: Write APIs require a per-install write token (`x-dsmp-token`) or same-origin header; the standalone workbench binds only to `127.0.0.1`; "Copy sanitized diagnostics" automatically strips local paths, long tokens, and numeric IDs.
- **Clean public tree**: This repository ships only sanitized source code, templates, and documentation—no personal data, credentials, chat logs, or third-party gateway binaries.

---

## License

Released under the [MIT License](LICENSE).
