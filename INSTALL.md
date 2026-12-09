# 安装 Lumielle（星语）2.3.10

> 产品版本：**Lumielle 2.3.10**（原名 DeepSeek-memory-partner / DSMP） · 记忆内核：**Rune 3.1.3**
> 技术包名与插件 ID 继续沿用 `@local/dsmp` / `dsmp`（历史技术标识），从旧版 DSMP 升级无需迁移目录或配置。

## 核心插件

1. 获取源码目录（`git clone` 或解压 GitHub Release 源码包）到固定目录，确认目录下存在 `package.json` 和 `cordis.patch.yml`。
2. 使用 DSH CLI 安装到桌面 profile（将命令中的 `<DSMP_PLUGIN_ROOT>` 替换为插件目录；其他 profile 可相应替换 `desktop`）：

   ```bash
   dsh plugin --profile desktop add "<DSMP_PLUGIN_ROOT>"
   ```

3. 重启 DSH。打开侧边栏「记忆面板 → 设置」，选择一个可写的本地记忆目录（首次试用可用空目录）。
4. 检查本机宿主的 `GET /api/dsmp/status`，确认返回 `name: "Lumielle"`、`version: "2.3.10"` 以及 `kernel: { name: "Rune", version: "3.1.3", ... }`，随后即可在面板中使用本地聊天、长期记忆、3D 星图与记忆文件导入。

手工链接时，在目标 profile 的 `package.json` 中新增依赖 `"@local/dsmp": "link:<DSMP_PLUGIN_ROOT>"`，并将 `"@local/dsmp"` 加入 `dsh.profile.bundles`，再将该 profile 的 `node_modules/@local/dsmp` 链接到插件目录。升级或更换版本前请先在「设置 → 记忆与数据」备份记忆目录与 profile。

## 可选 QQ 桥接

按 [桥接说明](components/DSH-QQ-bridge/README.md) 单独配置 OneBot v11 网关。首次配置建议保持 `allowAllWhenEmpty` 为 `false`，先仅添加测试会话到白名单。

## 评测追踪（可选，默认关闭）

仅在测试或集成验收需要确认注入钩子与工具调用情况时，可设置环境变量 `DSMP_EVAL_TRACE=<测试目录>`，插件会向该目录下的 `eval-trace.jsonl` 追加脱敏追踪行（仅含提示词 SHA-256 哈希、长度、段落标记与元信息，不记录原文、参数或记忆值）。不设置该变量时零开销且不写文件。

## 测试与打包

```bash
npm test
node scripts/pack.mjs
```

`pack.mjs` 生成插件核心 tarball。如需使用可选 QQ 桥接，请保留仓库内的 `components/DSH-QQ-bridge/` 目录并按其说明安装依赖。
