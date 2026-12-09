# Lumielle（星语）2.3.10

2.3.10 把 QQ 私聊的回合复盘和唤醒配置收拢到收尾流程，也调整了管理员会话的工具预设。以下是相对上一公开版 2.3.8 的主要变化。

## 本版变化

- **回合记录更集中**。窗口账本保存收尾复盘正文，面板和工作台通过「当时的想法」查看。独立感受字段及相关展示已移除，旧式感受标记仍会从输出中剥离。
- **唤醒条件随回合收尾处理**。缺少唤醒配置时，QQ 桥接在收尾应用默认条件。主动检查按已读水位之后的未读消息或尚有效的待处理事项判断是否唤醒。
- **管理员会话工具预设**。`qq-chat-agent` 预设在管理员私聊隐藏 `compress`、`decompress` 和 `acp_*` 等折叠相关工具，并在工具列表刷新后重新应用限制。
- **长对话记忆刷新**。达到会话刷新阈值时，重新铺入规则与当前事实卡，减少重复注入近期原话。

Lumielle 以 DSH 插件 `@local/dsmp` 安装，随附基于 Rune 3.1.3 的记忆内核。QQ 相关变更适用于启用了可选桥接的部署。升级前请备份本地记忆，安装后核对 `/api/dsmp/status` 返回的产品版本。 [安装指南](../INSTALL.md)

## English

Version 2.3.10 streamlines how optional QQ sessions finish a turn, refresh memory, and expose tools for administrator chats. These changes are relative to the previous public release, 2.3.8.

- **Turn history** records the closing recap in the reply. The panel and workbench show that recap in the turn view. The separate feelings field has been removed, and legacy markers are stripped from visible output.
- **Wake-up handling** applies a default wake configuration at the end of a turn when none was set. Proactive checks use unread messages beyond the read watermark or unexpired pending items.
- **Administrator chat preset** hides context-folding tools such as `compress`, `decompress`, and `acp_*` in chats using `qq-chat-agent`. It reapplies the restriction when the tool list changes.
- **Long-session refresh** refreshes the current rules and fact card at the session threshold, reducing repetition from recent quotes.

Lumielle installs as the `@local/dsmp` plugin for DeepSeek Harness and bundles a memory kernel based on Rune 3.1.3. The QQ changes apply to deployments using the optional bridge. Back up your local memory before upgrading and verify the product version through `/api/dsmp/status`. [Installation guide](../INSTALL.md)
