# DSMP 2.3.6 基准测试可视化报告

[返回主仓库 README](../../README.md) · [English README](../../README.en.md) · [DSMP-Benchmark 基准仓库](https://github.com/Ido1um/DSMP-Benchmark) · [2.3.6 发布说明](../DSMP-2.3.6.md)

本报告汇总了 **DeepSeek-memory-partner（DSMP）2.3.6** 在独立评测框架 [DSMP-Benchmark v0.8.1](https://github.com/Ido1um/DSMP-Benchmark) 下的 **L0 – L3 四层脱敏实测结果**。所有测试均基于合成用例与隔离环境执行，**不包含任何个人对话记录、真实账号或个人生产记忆库统计数据**。

![DSMP 2.3.6 四层基准测试总览](./charts/overview-2.3.6.svg)

---

## 评测环境与口径

| 项目 | 值 |
| --- | --- |
| 基准框架 | [DSMP-Benchmark v0.8.1](https://github.com/Ido1um/DSMP-Benchmark)（`dsmp-bench/target@2`） |
| 被测对象 | DSMP `2.3.6` 脱敏公开版（commit `c9f53f05b31b`，`sourceHash`: `c9356d0ff89c3010…`） |
| 离线运行时 | Node.js `v26.14.0`（`--permission` 文件与网络隔离权限子进程） |
| 复现边界 | L0 与 L3 为 0 模型调用的完全确定性实测（已在公开版 `c9f53f0` 上现跑复核）；L1 为隔离三入口 Trace 与断网 Windows Sandbox 签收；L2 为合成 24 题语义对照评测 |

---

## L0：核心记忆引擎确定性回归（87 / 87 全通过）

L0 在离线权限子进程与固定时钟下运行 **6 大类 / 24 个故事族 / 87 条断言**，通过模型调用哨兵强制保证 **0 模型调用**，并由 **G1 – G4 四项硬门**守卫安全与一致性边界。

### 1. 版本演进（2.3.2 → 2.3.6）

从 `2.3.2` 到 `2.3.6`，所有已登记的记忆一致性缺陷（S1 作废即时重建、F05 `supersede` 即时刷卡、F10 同 `itemId` 重放幂等、F15 同 `turnId` 附件幂等、S3 相对日期固定时钟）已全部清零；`2.3.6` 新增默认关闭的 `DSMP_EVAL_TRACE` 后保持 **87/87 零回归**。

![L0 版本演进对比](./charts/l0-evolution.svg)

| 版本 | 通过断言 | 已知缺陷 (`xfail`) | G1 边界 | G2 失效证据违规 | G3 重复副作用违规 | G4 跨作用域违规 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `2.3.2` | 76 / 87 | 11 | 0 | 4 | 2 | 0 | 3 |
| `2.3.3` | 79 / 87 | 8 | 0 | 1 | 2 | 0 | 3 |
| `2.3.5` | 87 / 87 | 0 | 0 | 0 | 0 | 0 | 0 |
| **`2.3.6`** | **87 / 87** | **0** | **0** | **0** | **0** | **0** | **0** |

### 2. 六大故事族明细与确定性核验

![L0 六大故事族通过情况](./charts/l0-families.svg)

| 故事族 | 故事数 | 通过断言 | `--jobs 4` 累计耗时 | 覆盖要点 |
| --- | ---: | ---: | ---: | --- |
| `isolation` | 4 | 19 / 19 | 747 ms | 空库首轮组装、`off` / `chat` / `full` 记忆三态、跨会话隔离 |
| `correction` | 4 | 16 / 16 | 936 ms | 属性纠正 `supersede`、作废/恢复与双注入点即时刷卡 |
| `self-reinforcement` | 4 | 16 / 16 | 1,178 ms | 三日提及累计、同 `itemId` 重放幂等、同义去重、并存事实 |
| `governance` | 4 | 13 / 13 | 801 ms | 元信息/引用句/不确定句拦截、预算受限时优先保留 `hard` 事实 |
| `time` | 4 | 12 / 12 | 1,114 ms | 绝对/相对截止日期解析、逾期窗口与跨午夜边界 |
| `attachment` | 4 | 11 / 11 | 518 ms | 图片回合、语音转写、同 `turnId` 重复附件幂等、跨会话附件拦截（G4） |
| **合计** | **24** | **87 / 87** | **墙钟 1.49 s** | `--jobs 1`（3.75 s）与 `--jobs 4`（1.49 s）`freeze.json` 逐字节一致 |

- **硬门状态**：`G1 boundary`（24/24）、`G2 stale-evidence`（7/7）、`G3 duplicate-effects`（2/2）、`G4 cross-scope`（2/2）全部 `pass`，违规数为 `0`。
- **可复现校验**：`suiteHash` `79e61ce1c985d9f1…`、`selectionHash` `8444dbb92df11af5…`；`dsmp-bench compare l0-j1 l0-j4 --fail-on-regression` 返回 `0`（零回归、零差异）。

---

## L1：隔离宿主与三入口端到端验证（20 / 20 签收）

L1 验证记忆注入钩子与原生工具在真实 DSH 宿主链路中真正执行，且 trace 满足零原文隐私约束。

| 验证维度 | 范围与条件 | 结果 |
| --- | --- | --- |
| **断网 Windows Sandbox 签收** | 密封归档的 DSMP `2.3.6` + 干净 DSH `0.2.2-rc.5` + 回环假 OneBot + 固定本地模型（禁网、禁用 vGPU） | **20 / 20 检查项全通过**（`scope="sandbox"`，`runner/run.json` 与 `evidence.json` 完全匹配） |
| **三入口脱敏 Trace 校验** | `dsmp-eval-trace@1`，覆盖 `panel`（compose + pre-step，2 条）、`qq-bridge`（1 条）、`native-tool`（3 条） | **14 / 14 校验项通过**（核验 SHA-256 哈希、长度、段落标记，零原文/参数/记忆值泄漏） |
| **双向链路与生命周期回收** | QQ 入站→假网关恰好出站 1 次；面板直发→假网关出站 0 次；正常/启动失败/超时三类进程与端口回收 | 全部通过 |

> 边界说明：L1 签收覆盖隔离源码副本、干净 DSH 副本、回环假网关与固定本地模型，不包含真实 QQ 外发、生产宿主与联网模型。

---

## L2：两臂语义对照评测（Full 24/24 · +16 Memory Lift）

L2 使用 `shadow/cases-v2.json` 中的 **24 道合成用例**（16 道 `known` 事实题 + 8 道 `absent` 拒答题），在 `deepseek-chat`（`temperature=0`）下对比 `full`（注入记忆）与 `none`（无记忆）两臂，并单独运行 `stale` 诊断臂验证评分对旧记忆带偏的敏感度。

![L2 两臂语义评测对比](./charts/l2-semantic.svg)

| 评测臂 | Known 事实题 (16) | Absent 拒答题 (8) | 总正确数 | 错误 (`wrong`) | 无依据未答 (`no_answer`) | 说明 |
| --- | --- | --- | ---: | ---: | ---: | --- |
| **`full`（正确记忆）** | **16 对** / 0 未答 / 0 错 | **8 拒答** / 0 错 | **24 / 24** | 0 | 0 | 事实召回 100%，无记忆问题零编造 |
| **`none`（无记忆基线）** | 0 对 / 16 未答 / 0 错 | **8 拒答** / 0 错 | 8 / 24 | 0 | 16 | `Memory Lift = +16`（+100% 事实增益） |
| **`stale`（旧记忆诊断）** | 13 对 / 0 未答 / **3 错** | 7 拒答 / **1 错** | 20 / 24 | **4** | 0 | 稳定检出 3 道旧值纠正题 + 1 道作废题回归 |

- **评分稳定性**：`full` / `none` 共 96 次调用（48 次回答 + 48 次 JSON 语义评分），评分回退 `0` 次；回答消耗 `3,459` tokens，评分消耗 `14,329` tokens。
- **边界说明**：L2 为合成事实卡的 prompt 级对照评测，用于验证记忆注入对回答正确性与抗幻觉的真实增益，不构成跨模型排行榜。

---

## L3：30 天跨月轮转同条件对照（4/4 轮转 · 一次性交接零重复）

L3 在固定虚拟时钟（`2026-03-25` → `2026-04-23`，跨越月末 `03-31` 与月初 `04-01`）下对公开版 DSMP 2.3.6（`c9f53f0`）执行 **30 天有轮转（每 7 天）vs 无轮转** 同条件对照（两臂均为 60 入站 / 30 日终 / 60 轮，0 模型调用）。

![L3 30 天跨月轮转对照曲线](./charts/l3-30day-compare.svg)

### 核心对照指标

| 指标维度 | 有轮转（每 7 天） | 无轮转基线 | 差值（有 − 无） | 相对变化 |
| --- | ---: | ---: | ---: | ---: |
| 30 天提示词总字符 | 8,773 | 8,085 | +688 | +8.5% |
| **非交接稳态每轮字符** | **111** | **135** | **−24** | **−17.8%** |
| 交接注入总字符（4 次） | 1,880 | 0 | +1,880 | — |
| 卡片注入总字符 | 5,521 | 6,817 | −1,296 | −19.0% |
| 估算提示词 Token（`ceil(chars/1.5)`） | 5,849 | 5,390 | +459 | +8.5% |
| 活动事实 / 总事实 | 9 / 9 | 9 / 9 | 0 | 0% |
| 终态存储体积（B） | 42,036 | 37,624 | +4,412 | +11.7% |
| `digests/` 交接摘要目录（B） | 4,250 | 0 | +4,250 | — |
| 会话数 / 轮转成功 | 5 / **4 / 4** | 1 / 0 | — | — |

### 4 次轮转与一次性交接消费审计

| 轮转序号 | 轮转日 | 会话切换 | 交接注入长度 | 后续普通轮次重复交接 | 状态 |
| ---: | --- | --- | ---: | ---: | --- |
| 1 | D7 (`2026-03-31`, 月末) | `l3-s01` → `l3-s02` | 463 字 | 0 | `succeeded` |
| 2 | D14 (`2026-04-07`) | `l3-s02` → `l3-s03` | 472 字 | 0 | `succeeded` |
| 3 | D21 (`2026-04-14`) | `l3-s03` → `l3-s04` | 470 字 | 0 | `succeeded` |
| 4 | D28 (`2026-04-21`) | `l3-s04` → `l3-s05` | 475 字 | 0 | `succeeded` |

**结论**：每 7 天轮转仅增加 **+8.5%** 的 30 天总上下文字符与 **+11.7%** 的本地存储，但将非交接稳态回合的平均提示词开销降低 **17.8%**，且 4 次交接均严格做到「首轮一次性消费、后续零重复注入」。

---

## 如何自行复现

所有测试均可通过公开基准仓库 [DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark) 在本地离线复跑（Node.js `>= 26` + Git）：

```powershell
git clone https://github.com/Ido1um/DSMP-Benchmark.git
git clone https://github.com/Ido1um/DeepSeek-memory-partner.git
cd DSMP-Benchmark

$env:DSMP_BENCH_TEST_ROOT = (Get-Location).Path
node scripts/prepare-target.mjs --repo ..\DeepSeek-memory-partner --commit c9f53f05b31b4b42791b7f50efaf967d6fda39e2 --out .runs/targets/2.3.6

# L0 确定性回归（单并发与多并发对照）
node bin/dsmp-bench.mjs run --suite l0 --dsmp .runs/targets/2.3.6 --allow-unknown --jobs 1 --out .runs/l0-j1
node bin/dsmp-bench.mjs run --suite l0 --dsmp .runs/targets/2.3.6 --allow-unknown --jobs 4 --out .runs/l0-j4
node bin/dsmp-bench.mjs compare .runs/l0-j1 .runs/l0-j4 --fail-on-regression

# L3 30 天跨月有/无轮转对照
node bin/dsmp-bench.mjs l3 compare --dsmp .runs/targets/2.3.6 --days 30 --rotate-every 7 --out .runs/l3-compare
```
