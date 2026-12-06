# DeepSeek-memory-partner (DSMP)

[中文](README.md) · [Installation](INSTALL.md) · [2.3.6 Benchmark Report](docs/benchmarks/DSMP-2.3.6-report.md) · [DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

**DeepSeek-memory-partner (DSMP)** is a **local-first**, all-in-one plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai) that bundles a **structured long-term memory engine**, a **desktop chat panel**, a **local memory workbench**, and an **optional QQ bridge**.

All memory ledgers, media assets, and settings stay inside a local directory you choose. The core plugin has zero runtime npm dependencies and works standalone without configuring QQ.

---

## Key Features

### 1. Structured Long-Term Memory Engine
- **Event-sourced ledger & projected card**: Facts are persisted as an append-only event log (`state/longterm.jsonl`) and projected into a compact memory card (`profile.md`) injected cleanly via `agent/pre-step`.
- **Immediate consistency**: Attribute corrections default to versioned `supersede` events; invalidating, reinstating, or importing facts immediately refreshes the projected card for the next turn.
- **Layered organization & scoring**: Supports handwritten rules, topic trees, episode indexes, 7-day handovers, rolling monthly digests, importance scoring, conflict resolution, and revision history.
- **Guarded nightly writeback**: Gap-fill, scope narrowing, and rewrites validate source evidence, charge quotas per evidence date, refund quotas idempotently on undo, and protect future, birthday, and recurring dates.
- **7 native memory tools**: Registers `dsmp_memory_search`, `dsmp_memory_recall`, `dsmp_memory_window`, `dsmp_memory_write`, `dsmp_memory_edit`, `dsmp_memory_photo`, and `dsmp_memory_todo` with lease guards and lossless JSON outputs.

### 2. Desktop Chat Panel & Memory Workbench
- **Integrated sidebar UI**: Five tabs (**Chat / History / Memory / QQ Channel / Settings**) styled natively with DSH theme tokens.
- **Unified turn experience**: Shares session history and wake-envelope semantics across the desktop panel and optional QQ bridge, with an 8-second burst batching window, multi-step turns, stable cursor paging, and panel-local image outbox routing.
- **Inline browser & standalone workbench**: Inspect, edit, invalidate, or restore facts, resolve disputes, replay conversation windows, search memories, and inspect token usage; also ships a zero-dependency local workbench (`workbench/`, bound strictly to `127.0.0.1`).
- **Memory file import**: Import existing memories from DSMP JSON exports, Markdown, plain text, or `longterm.jsonl` (UTF-8 / GBK) with rule or model-assisted preview, per-item conflict choice, duplicate guards, and full batch rollback.

### 3. Local-First Safety & Portability
- **Single-writer lease**: Coordinates writes across the plugin, optional bridge, and standalone workbench via `state/engine-lease.json` with instance fencing and automatic stale-lease reclaim.
- **Backup, migration & machine transfer**: Built-in pre-write backups, journaled directory migration, local backup/restore, and portable machine-transfer packages with path rewriting.
- **Opt-in evaluation trace (2.3.6)**: Set `DSMP_EVAL_TRACE=<dir>` to log SHA-256 prompt hashes, lengths, section markers, and tool metadata without ever writing raw messages, arguments, or memory values.

### 4. Optional QQ Bridge
- Source code and configuration templates live in [components/DSH-QQ-bridge](components/DSH-QQ-bridge/README.md) (bring your own OneBot v11 gateway and npm install).
- Supports per-conversation **tri-state memory policy** (`off` / `chat` / `full`), per-tier **send quotas** (owner DM / other DM / group), strict whitelist validation, and a local web console.

---

## What's New (2.3.3 – 2.3.6)

- **2.3.6**: Added opt-in, privacy-preserving evaluation tracing (`lib/eval-trace.js`) across panel injection, QQ bridge prompt assembly, and native memory tools (disabled by default).
- **2.3.5**: Fixed five memory engine consistency bugs—content-based projection refresh, idempotent inbound replay by `itemId`, idempotent turn completion by `turnId`, and caller-timestamp handling for relative dates and task windows.
- **2.3.4**: Unified desktop panel sends with the bridge wake envelope (`lib/panel-wake.js`), adding 8-second burst merging, multi-step turn semantics, deduplicated shared history, and panel outbox routing for outbound images.
- **2.3.3**: Added Settings → Memory File Import (JSON / TXT / MD / JSONL) with model-assisted planning, per-conflict selection, and reversible batches, plus immediate card rebuild on invalidation and default `supersede` versioning.

See [CHANGELOG.md](CHANGELOG.md) for the full release history.

---

## Benchmarks & 2.3.6 Visual Report

DSMP is evaluated with the standalone, reproducible four-layer benchmark suite **[DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark)** (L0 deterministic regression, L1 offline sandbox & 3-entry trace, L2 paired semantic evaluation, and L3 30-day cross-month rotation compare).

![DSMP 2.3.6 Benchmark Overview](docs/benchmarks/charts/overview-2.3.6.svg)

- **L0 Deterministic Engine**: **87 / 87 assertions pass** across 24 story families, 0 hard-gate violations (G1–G4), 0 model calls, byte-identical `freeze.json` across `--jobs 1` and `--jobs 4`.
- **L1 Isolated Host**: **20 / 20** offline Windows Sandbox sign-off checks passed; 3-entry sanitized trace (`panel`, `qq-bridge`, `native-tool`) passed 14/14 checks with zero raw-text leakage.
- **L2 Paired Semantic Eval**: `full` arm scored **24 / 24** vs `none` **8 / 24** (`+16 Memory Lift`, 0 hallucinations on 8 absent cases).
- **L3 30-Day Rotation Compare**: **4 / 4** scheduled rotations and one-shot handovers verified with 0 duplicate handovers and **−17.8%** lower steady-state per-turn prompt size.

👉 Read the full visual report & reproduction commands: **[DSMP 2.3.6 Benchmark Report](docs/benchmarks/DSMP-2.3.6-report.md)** · **[DSMP-Benchmark Repository](https://github.com/Ido1um/DSMP-Benchmark)**

---

## Repository Layout

| Path | Description |
| --- | --- |
| `lib/` | DSH host plugin, HTTP routes, web panel client, lease, injection, tools, backup, and importer |
| `vendor/memory/` | Vendored long-term memory engine (zero runtime npm dependencies) |
| `workbench/` | Standalone local memory workbench (`127.0.0.1` only) |
| `components/DSH-QQ-bridge/` | Optional QQ bridge source, DSH presets, and example configuration |
| `scripts/` | Layout checker (`check-memory-layout.mjs`), ledger linter (`lint-window-ledger.mjs`), and packager (`pack.mjs`) |
| `test/` | Automated regression test suite (`node:test`) |
| `docs/` | Release and rollback documentation |

---

## Quick Start

### Requirements
- **DeepSeek Harness** `>= 0.2.1-rc.2`
- **Node.js** `>= 22.13.0`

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

- **Local-first by design**: Memory, media, logs, and settings remain in your configured local directory; no telemetry or outbound analytics.
- **Localhost guards**: Write APIs require a per-install write token (`x-dsmp-token`) or same-origin header; the standalone workbench binds only to `127.0.0.1`.
- **Clean public tree**: This repository ships only sanitized source code, templates, and documentation—no personal data, credentials, chat logs, or third-party gateway binaries.

---

## License

Released under the [MIT License](LICENSE).
