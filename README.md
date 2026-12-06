# DeepSeek-memory-partner（DSMP）

[English](README.en.md) · [安装指南](INSTALL.md) · [2.3.6 测试报告](docs/benchmarks/DSMP-2.3.6-report.md) · [DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark) · [变更记录](CHANGELOG.md) · [MIT License](LICENSE)

**DeepSeek-memory-partner（DSMP）** 是面向 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai) 的**本地优先**一体化插件，将**结构化长期记忆引擎**、**桌面聊天面板**、**可视化记忆工作台**与**可选 QQ 桥接**整合在同一套代码库中。

所有记忆账本、媒体文件与用户设置均保存在你指定的本地目录，核心插件零外部 npm 运行依赖，不接入 QQ 也可独立使用完整的桌面聊天与长期记忆能力。

---

## 核心特性

### 1. 结构化长期记忆引擎
- **事件流 + 投影卡**：长期事实以追加事件流（`state/longterm.jsonl`）存储，实时投影为紧凑事实卡（`profile.md`），通过 `agent/pre-step` 按步注入上下文，不污染用户原话。
- **即改即生效**：属性纠正默认写入 `supersede` 版本事件；作废、恢复或导入变更后立即重投影事实卡，下一次注入不再携带失效内容。
- **多层时间与重要度组织**：支持规则注入、主题树、情境索引、7 天交接、月摘要轮转与综合重要度评分；支持冲突待裁决与修订历史追溯。
- **受控夜间维护**：日终查漏、限定补记与重写均带来源证据校验，按证据所属日期计额；撤销成功后自动退还对应日期额度并保持幂等，未来日期、生日与周期日期受保护。
- **7 个原生工具**：直接向 DSH 注册 `dsmp_memory_search`、`dsmp_memory_recall`、`dsmp_memory_window`、`dsmp_memory_write`、`dsmp_memory_edit`、`dsmp_memory_photo`、`dsmp_memory_todo`，内置写租约门禁与无损 JSON 输出。

### 2. 桌面聊天面板与记忆速览
- **一站式侧边栏面板**：集成「聊天 / 历史记录 / 记忆速览 / QQ 通道 / 设置」五页签，自动跟随 DSH 主题色。
- **统一回合体验**：面板与 QQ 共享同一套 DSH 会话历史与同构唤醒信封，支持 8 秒连续消息合并窗口、多步完整回合、历史游标稳定分页，以及面板轮出站图片自动回投面板而不误发 QQ。
- **内嵌速览 + 独立工作台**：面板内可直接浏览、编辑、作废/恢复长期事实、裁决冲突、回放对话窗口、检索与查看消费账单；内置零依赖本地工作台（`workbench/`，仅监听 `127.0.0.1`）。
- **记忆文件导入**：在「设置 → 导入记忆文件」支持导入 DSMP 导出 JSON、Markdown、TXT 与 `longterm.jsonl`（自动识别 UTF-8 / GBK），提供规则与模型建议预览、冲突逐条选择、重复文件拦截与按批次整批撤销。

### 3. 本地安全边界与可迁移性
- **单写者租约**：通过 `state/engine-lease.json` 实现排他租约与代次（fencing）校验，防止插件、桥接与工作台并发双写，重启后支持租约过期自动取回。
- **备份、迁移与一键换机**：提供写前自动备份、目录迁移向导、本地备份/恢复，以及包含路径重写的换机包导入/导出。
- **默认关闭的评测追踪（2.3.6）**：设置 `DSMP_EVAL_TRACE=<目录>` 可启用 opt-in 追踪日志，仅记录提示词 SHA-256 哈希、长度、段落标记与工具元信息，不落盘原文、参数或记忆值。

### 4. 可选 QQ 桥接
- 独立源码位于 [components/DSH-QQ-bridge](components/DSH-QQ-bridge/README.md)，需自行配置 OneBot v11 网关并安装其依赖。
- 按会话类型支持 **记忆三态**（`off` / `chat` / `full`）、**三档独立发送限额**（主人私聊 / 其他私聊 / 群聊）、严格白名单校验与本地控制台。

---

## 2.3.6 更新摘要（含 2.3.3 – 2.3.6）

- **2.3.6**：新增默认关闭的 `DSMP_EVAL_TRACE` 评测追踪模块（`lib/eval-trace.js`），覆盖面板注入、QQ 桥接装配与原生工具三入口，仅记录哈希与结构标记，不写原文。
- **2.3.5**：修复 5 项记忆一致性缺陷——投影卡按内容判据即时刷新、同 `itemId` 入站重放幂等、同 `turnId` 收尾幂等、相对日期与待办窗口严格使用调用方传入时间戳。
- **2.3.4**：面板直发升级为与 QQ 同构的唤醒信封（`lib/panel-wake.js`），支持 8 秒连续消息合并、完整多步回合、统一历史去重以及面板轮出站图片改投面板 outbox。
- **2.3.3**：新增「设置 → 导入记忆文件」（JSON / TXT / MD / JSONL），支持模型建议整理、冲突逐条裁决与整批撤销恢复旧值；修复作废即时重建与属性纠正默认 `supersede`。

完整历史见 [CHANGELOG.md](CHANGELOG.md)。

---

## 基准测试与 2.3.6 可视化报告

DSMP 配套独立、离线可复现的四层记忆评测框架 **[DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark)**（L0 确定性回归 / L1 断网沙箱与三入口 Trace / L2 两臂语义对照 / L3 30 天跨月轮转对照）。

![DSMP 2.3.6 四层基准测试总览](docs/benchmarks/charts/overview-2.3.6.svg)

- **L0 引擎回归**：24 个故事族 / **87/87 断言全通过**，G1–G4 硬门零违规，0 模型调用，`--jobs 1/4` 冻结字节一致。
- **L1 隔离宿主**：断网 Windows Sandbox **20/20 签收通过**，`panel` / `qq-bridge` / `native-tool` 三入口脱敏 Trace 14/14 校验通过。
- **L2 语义评测**：24 道合成用例中 `full` 臂 **24/24**（`none` 臂 8/24，`Memory Lift = +16`，8 道无依据题零编造）。
- **L3 长期轮转**：30 天跨月同条件对照 **4/4 次轮转与一次性交接零重复**，稳态每轮提示词降低 **17.8%**。

👉 查看完整图表与复现命令：**[DSMP 2.3.6 基准测试可视化报告](docs/benchmarks/DSMP-2.3.6-report.md)** · **[DSMP-Benchmark 仓库](https://github.com/Ido1um/DSMP-Benchmark)**

---

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `lib/` | DSH 宿主插件入口、HTTP API、Web 面板客户端、租约、注入、工具、备份与导入模块 |
| `vendor/memory/` | 内嵌长期记忆引擎源码（无运行期第三方依赖） |
| `workbench/` | 独立本地记忆工作台（仅监听 `127.0.0.1`，可从面板一键启停） |
| `components/DSH-QQ-bridge/` | 可选 QQ 桥接与 DSH 预设（源码与配置示例，不含网关与账号数据） |
| `scripts/` | 记忆目录自检（`check-memory-layout.mjs`）、账本体检（`lint-window-ledger.mjs`）与核心打包脚本（`pack.mjs`） |
| `test/` | 自动化回归测试套件（Node 内置 `node:test`） |
| `docs/` | 版本发布说明与回滚文档 |

---

## 快速开始

### 环境要求
- **DeepSeek Harness** `>= 0.2.1-rc.2`
- **Node.js** `>= 22.13.0`
- 核心插件无第三方 npm 运行依赖；使用可选 QQ 桥接时再单独安装其依赖。

### 安装与运行
详细步骤请查看 [INSTALL.md](INSTALL.md)：

```bash
# 1. 将插件目录添加到 DSH desktop profile
dsh plugin --profile desktop add "<DSMP_PLUGIN_ROOT>"

# 2. 重启 DSH，在侧边栏打开「记忆面板 → 设置」指定本地记忆目录
```

### 测试与打包

```bash
# 运行回归测试套件
npm test

# 构建插件核心安装压缩包（dist/deepseek-memory-partner-<version>.tgz）
node scripts/pack.mjs
```

---

## 隐私与安全声明

- **数据完全本地化**：记忆库、媒体文件、设置与日志仅存放在你指定的本地目录；插件无遥测、无外部上报请求。
- **本机写保护**：写路由受本机写令牌（`x-dsmp-token`）或同源校验保护；工作台仅绑定回环地址 `127.0.0.1`。
- **公开仓库边界**：本仓库仅包含脱敏源码、配置示例与文档，不包含任何真实账号、令牌、会话日志、个人记忆数据或第三方网关安装包。

---

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
