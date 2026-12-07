# Lumielle（星语）2.3.8 — 产品更名与发布说明

- 产品版本：**Lumielle（星语）2.3.8**（原名 DeepSeek-memory-partner / DSMP）
- 记忆内核：**Rune 3.1.3**（独立演进，保持不变）
- 变更性质：**品牌层更名 + UI 动态版本修复 + 内核检索时钟透传修复**（100% 向后兼容）

---

## 1. 做了什么

| 位置 | 改动说明 |
| --- | --- |
| `lib/index.js` | `GET /api/dsmp/status` 的 `name` 改为 `'Lumielle'`，新增顶层 `product: { id: 'lumielle', name: 'Lumielle', zh: '星语', formerName: 'DeepSeek-memory-partner', packageName: '@local/dsmp' }`；`kernel` 继续返回 `Rune 3.1.3`。 |
| `lib/client.js` | 更新设置页「关于」「记忆控制」、脱敏诊断摘要、记忆导入说明、本地提示文案为 **Lumielle（星语）**；「关于」副标题、版本徽标、产品版本与诊断摘要改为动态读取 `status.name` / `status.version`，消除静态 `2.3.7` 残留。 |
| `package.json` / `cordis.patch.yml` | 版本升至 `2.3.8`，描述与注释同步为 Lumielle（星语），保留历史技术标识说明。 |
| `vendor/memory/src/scoring-runner.mjs` | `search()` 将 `now` 透传给 `routeQuery(q, { now })`，避免相对日期任务问法在回放/固定时钟评测中退回系统实时时钟。 |
| `test/brand-2.3.8.test.mjs` | 新增品牌层与历史技术标识兼容测试，同步更新 `test/panel-format-2.3.7.test.mjs` 脱敏诊断断言。 |
| `README.md` / `README.en.md` / `INSTALL.md` / `CHANGELOG.md` | 全面重写中英文仓库介绍与安装指南，以 Lumielle（星语）+ Rune 3.1.3 重新梳理产品定位与能力体系。 |

---

## 2. 刻意保留的历史技术标识（零迁移成本）

为确保现有 DSH profile、历史会话、脚本、QQ 桥接与本地记忆目录**无缝兼容、零破坏升级**，以下技术标识在 2.3.8 中全部保持不变：

- 插件包名与 ID：`@local/dsmp`、`dsmp`（`cordis.patch.yml`）
- HTTP 接口前缀与写令牌头：`/api/dsmp/*`、`x-dsmp-token`
- 7 个原生记忆工具前缀：`dsmp_memory_*`
- 本地设置目录与记忆数据格式：`<DSH_HOME>/dsmp`、`state/longterm.jsonl`、`profile.md` 等
- 内核技术包名与 MCP 兼容标识：`@local/deepseek-memory`

---

## 3. 升级与回滚

- **升级**：替换插件目录并重启/重载 DSH 即可；无需修改 profile 配置、无需迁移记忆目录或会话日志。升级后检查 `GET /api/dsmp/status`，确认 `name: "Lumielle"`、`version: "2.3.8"`、`kernel.name: "Rune"`、`kernel.version: "3.1.3"`。
- **回滚**：本版未改动后端数据格式与接口契约，如需回滚，切回 `v2.3.7` 并重载 DSH 即可无损退回。
