# DeepSeek-memory-partner（DSMP）

DSMP 是 DeepSeek Harness（DSH）的本地插件。它提供聊天面板、长期记忆、记忆速览和可选工作台。记忆与设置保存在用户指定的本地目录。

## 2.3.2

- 修复聊天和历史页向前翻页，并在模型设置保存后回填宿主返回的值。
- QQ 发送限额可按主人私聊、其他私聊和群聊配置，各会话独立计数。
- 记忆策略支持关闭、仅聊天和完整记忆三态。
- 夜间写回按证据所属日期计额。撤销成功后返还对应日期额度，重复撤销保持幂等。
- 限定补记保留经核验的日期锚。未来、重复及无法解析的日期受到保护，带日期的事实继续禁止整段重写。
- 可选 QQ 桥接包含图片地址选择修复，并沿用 QQ 会话的工具权限边界。

## 安装

需要 DeepSeek Harness ≥ 0.2.1-rc.2 和 Node.js ≥ 22.13。先按 [安装说明](INSTALL.md) 启用插件，再在「记忆面板 → 设置」选择记忆目录。使用聊天面板和记忆功能无需接入 QQ。

可选的 QQ 桥接源码位于 [components/DSH-QQ-bridge](components/DSH-QQ-bridge)。网关和 npm 依赖需自行安装。发布包仅含源码、通用示例和文档。

[English](README.en.md) · [变更记录](CHANGELOG.md) · [MIT License](LICENSE)
