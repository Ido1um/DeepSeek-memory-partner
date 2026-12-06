# DeepSeek-memory-partner (DSMP)

[中文](README.md) · [Installation](INSTALL.md) · [2.3.7 Release Notes](docs/DSMP-2.3.7.md) · [2.3.6 Benchmark Report](docs/benchmarks/DSMP-2.3.6-report.md) · [DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

**DeepSeek-memory-partner (DSMP)** is a **local-first** long-term memory and desktop chat plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai). In a single zero-runtime-dependency package, it brings together the **Rune memory kernel**, a **desktop chat & control panel**, a **visual memory workspace (with a 3D StarMap)**, and an **optional QQ bridge**.

All memory ledgers, media assets, logs, and settings stay inside a local directory you choose. You can use the full desktop chat, long-term memory, and StarMap exploration standalone without configuring QQ.

---

## Product & Kernel Architecture

DSMP separates the **product layer** from the **memory kernel**, allowing each to evolve on its own version track:

| Layer | Name | Location / Package | Version | Scope |
| --- | --- | --- | --- | --- |
| **Product** | **DSMP** (DeepSeek-memory-partner) | `lib/` (`@local/dsmp`) | **2.3.7** | DSH host plugin, desktop chat panel, visual memory workspace, command palette, backup/transfer/import, and optional QQ bridge controls |
| **Memory Kernel** | **Rune** (Rune Memory Kernel) | `vendor/memory/` (package `@local/deepseek-memory`) | **3.1.3** | Append-only event ledger, real-time projected fact card, 7-day rolling window & archive, recall/ranking, importance scoring, daily review, and rotation handovers |

> Note: 2.3.7 formally names the memory engine **Rune 3.1.3** (identity metadata only, exposed in `vendor/memory/package.json`, the top-level `kernel` field of `GET /api/dsmp/status`, and the panel Settings UI). The package name, import paths, MCP server registration, and on-disk memory format remain 100% backward-compatible.

---

## Key Capabilities

### 1. Rune 3.1.3 Structured Long-Term Memory Kernel
- **Event-sourced ledger & live projected card**: Facts are persisted as an append-only event stream (`state/longterm.jsonl`) and projected in real time into a compact memory card (`profile.md`) injected via `agent/pre-step` without altering user text.
- **Immediate consistency**: Attribute corrections write versioned `supersede` events by default; invalidating, reinstating, resolving disputes, or importing memories immediately rebuilds the projected card for the next turn.
- **Layered organization & scoring**: Supports handwritten rules, topic clusters, episode indexes, 7-day rolling windows and handovers, monthly digests, composite importance scoring, dispute resolution, and full revision chains.
- **Guarded nightly writeback**: Gap-fill, scope narrowing, and rewrites verify source evidence, charge quotas per evidence date, refund quotas idempotently on undo, and protect future, birthday, and recurring date anchors.
- **7 native DSH tools**: Registers `dsmp_memory_search`, `dsmp_memory_recall`, `dsmp_memory_window`, `dsmp_memory_write`, `dsmp_memory_edit`, `dsmp_memory_photo`, and `dsmp_memory_todo` with lease guards and lossless JSON output.

### 2. Desktop Panel & Memory Workspace (Overhauled in 2.3.7)
- **4-tab architecture & global navigation**: Primary navigation consolidates into **Chat / Memory / QQ Connection / Settings**; includes a `Ctrl/Cmd+K` global command palette to jump across views, facts, sessions, and settings, a `?` shortcut guide, and full URL hash deep-linking (`#dsmp-memory/<view>`, `#dsmp-qq/<section>`, `#dsmp-settings/<group>`) with 100% legacy route compatibility.
- **Chat & History Drawer**: Session rail supports search, persistent pinning, unread dots, and a responsive slide-over drawer; the message stream adds consecutive grouping, sticky date dividers, 12-line collapsible long messages with copy, an inline image lightbox, in-place retry for failed sends, a floating "Jump to latest" button, and an auto-growing 1–6 line composer. Chat History opens in a right-side drawer without losing scroll context, and background/inactive tabs automatically pause polling. Shares session history and wake-envelope semantics with optional QQ sessions (8-second burst merging, multi-step turns, panel-local image outbox).
- **Memory Workspace & 3D StarMap**: Organizes all 20 memory views into 4 groups (**StarMap / Library / Runtime / Advanced [collapsed by default]**). The 3D StarMap uses a **3D spatial hash grid + bucket-centroid far-field repulsion** (< 300ms synchronous layout at 600 nodes, sliced rAF progression for large graphs), combinable filters (tier, type, person, time window, status) without re-running layout, search-to-center, 1-hop hover highlighting, a right-side Inspector (no forced page jump), and keyboard camera controls. Long-term facts support debounced search, sorting, density/column toggles, and a right-side detail drawer; pending claims support batch confirm/reject; disputes feature side-by-side diff highlighting and inline merge; token usage includes a daily cost SVG bar chart.
- **Unified visual & feedback system**: Styled strictly with DSH dark/light theme tokens across `640 / 900 / 1200` container breakpoints, unified top-right toast notifications, impact-aware confirmation dialogs for destructive actions (zero native `alert/confirm/prompt`), and `prefers-reduced-motion` support. Also retains the standalone zero-dependency local workbench (`workbench/`, bound to `127.0.0.1`).

### 3. Local-First Safety & Portability
- **Single-writer lease**: Coordinates writes across the plugin, optional bridge, and standalone workbench via `state/engine-lease.json` with instance fencing and automatic stale-lease recovery.
- **Searchable Settings & Danger Zone**: Six collapsible groups (**Appearance / Model / Persona / Memory & Data / Services & Diagnostics / About**) with top-level search; backup/restore, machine transfer (with path rewriting), and memory file import (JSON / Markdown / TXT / `longterm.jsonl`, UTF-8/GBK, model-assisted planning, per-conflict selection, and full batch rollback) are grouped in a guarded Danger Zone with preflight checks and confirmation modals, alongside one-click sanitized diagnostics copy.
- **Opt-in evaluation trace**: Set `DSMP_EVAL_TRACE=<dir>` to record SHA-256 prompt hashes, lengths, section markers, and allowlisted metadata without ever writing raw messages, arguments, or memory values.

### 4. Optional QQ Bridge
- Independent source code and config templates live in [components/DSH-QQ-bridge](components/DSH-QQ-bridge/README.md) (bring your own OneBot v11 gateway and npm install).
- Includes a pinned status/action header and 4 control groups (**Overview & Ops / Messages / Access & Persona / Simulation**), supporting per-conversation **tri-state memory policy** (`off` / `chat` / `full`), 3-tier **send quotas**, strict allowlist validation, slang tables, and confirmation dialogs for disruptive operations.

---

## Highlights (2.3.3 – 2.3.7)

- **2.3.7**:
  - **Named the memory kernel Rune 3.1.3**: Separates product versioning (DSMP 2.3.7) from kernel versioning (Rune 3.1.3), exposes `kernel` metadata in `GET /api/dsmp/status` and Settings UI, with zero breaking changes to packages or data.
  - **Desktop Panel UX & IA Overhaul**: Consolidated navigation with `Ctrl/Cmd+K` command palette, 3D spatial-hash StarMap with combinable filters and Inspector, upgraded Chat & History drawer with visibility-aware polling, Fact detail drawer, batch claims, diff-view disputes, daily usage chart, 6-group searchable Settings, and unified toast/confirm feedback. See [docs/DSMP-2.3.7.md](docs/DSMP-2.3.7.md).
- **2.3.6**: Added opt-in, privacy-preserving evaluation tracing (`lib/eval-trace.js`) across panel injection, QQ bridge prompt assembly, and native memory tools.
- **2.3.5**: Fixed five memory consistency issues—content-based projection refresh, idempotent inbound replay by `itemId`, idempotent turn completion by `turnId`, and caller-timestamp handling for relative dates and task windows.
- **2.3.4**: Unified desktop panel sends with the bridge wake envelope (`lib/panel-wake.js`), adding 8-second burst merging, multi-step turn semantics, deduplicated shared history, and panel outbox routing for outbound images.
- **2.3.3**: Added Settings → Memory File Import (JSON / TXT / MD / JSONL) with model-assisted planning, per-conflict selection, and reversible batches, plus immediate card rebuild on invalidation and default `supersede` versioning.

See [CHANGELOG.md](CHANGELOG.md) for the full release history.

---

## Benchmarks & Visual Report

DSMP / Rune is evaluated with the standalone, reproducible four-layer benchmark suite **[DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark)** (L0 deterministic regression, L1 offline sandbox & 3-entry trace, L2 paired semantic evaluation, and L3 30-day cross-month rotation compare).

![DSMP 2.3.6 Benchmark Overview](docs/benchmarks/charts/overview-2.3.6.svg)

- **L0 Deterministic Engine**: **87 / 87 assertions pass** across 24 story families, 0 hard-gate violations (G1–G4), 0 model calls, byte-identical `freeze.json` across `--jobs 1` and `--jobs 4`.
- **L1 Isolated Host**: **20 / 20** offline Windows Sandbox sign-off checks passed; 3-entry sanitized trace (`panel`, `qq-bridge`, `native-tool`) passed 14/14 checks with zero raw-text leakage.
- **L2 Paired Semantic Eval**: `full` arm scored **24 / 24** vs `none` **8 / 24** (`+16 Memory Lift`, 0 hallucinations on 8 absent cases).
- **L3 30-Day Rotation Compare**: **4 / 4** scheduled rotations and one-shot handovers verified with 0 duplicate handovers and **−17.8%** lower steady-state per-turn prompt size.

Read the full visual report & reproduction commands: **[DSMP 2.3.6 Benchmark Report](docs/benchmarks/DSMP-2.3.6-report.md)** · **[DSMP-Benchmark Repository](https://github.com/Ido1um/DSMP-Benchmark)**

---

## Repository Layout

| Path | Description |
| --- | --- |
| `lib/` | DSMP 2.3.7 host plugin, HTTP routes, desktop web panel (`client.js`), lease, injection, tools, backup, and importer |
| `vendor/memory/` | **Rune 3.1.3** memory kernel source (package `@local/deepseek-memory`, zero runtime npm dependencies) |
| `workbench/` | Standalone local memory workbench (`127.0.0.1` only) |
| `components/DSH-QQ-bridge/` | Optional QQ bridge source, DSH presets, and example configuration |
| `scripts/` | Layout checker (`check-memory-layout.mjs`), ledger linter (`lint-window-ledger.mjs`), and packager (`pack.mjs`) |
| `test/` | Automated regression test suite (`node:test`, including panel nav/StarMap/format and bridge suites) |
| `docs/` | Release notes, visual benchmark report, and rollback documentation |

---

## Quick Start

### Requirements
- **DeepSeek Harness** `>= 0.2.1-rc.2`
- **Node.js** `>= 22.13.0`
- Zero runtime npm dependencies and no frontend build step for the core plugin; install bridge dependencies separately only if enabling the optional QQ bridge.

### Install
Follow [INSTALL.md](INSTALL.md) for detailed instructions:

```bash
dsh plugin --profile desktop add "<DSMP_PLUGIN_ROOT>"
```

Restart DeepSeek Harness, open **Memory Panel → Settings**, and choose a writable local memory directory.

### Test & Package

```bash
# Run the test suite
npm test

# Build the core plugin tarball (dist/deepseek-memory-partner-<version>.tgz)
node scripts/pack.mjs
```

---

## Privacy & Security

- **Local-first by design**: Memory, media, logs, and settings remain in your configured local directory; no telemetry, third-party CDN, or outbound analytics.
- **Localhost guards & sanitized diagnostics**: Write APIs require a per-install write token (`x-dsmp-token`) or same-origin header; the standalone workbench binds only to `127.0.0.1`; "Copy sanitized diagnostics" strips local paths, long tokens, and numeric IDs automatically.
- **Clean public tree**: This repository ships only sanitized source code, templates, and documentation—no personal data, credentials, chat logs, or third-party gateway binaries.

---

## License

Released under the [MIT License](LICENSE).
