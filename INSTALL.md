# 安装 DeepSeek-memory-partner 2.3.2

## 插件

1. 解压 GitHub Release 的源码包到固定目录。确认目录下存在 package.json 和 cordis.patch.yml。
2. 使用 DSH CLI 安装到桌面 profile。将命令中的占位符替换为插件目录，其他 profile 可相应替换 desktop。

       dsh plugin --profile desktop add "<DSMP_PLUGIN_ROOT>"

3. 重启 DSH。打开「记忆面板 → 设置」，选择可写的记忆目录。首次试用可用一个空目录。
4. 检查本机宿主的 GET /api/dsmp/status。version 应为 2.3.2。可在面板测试本地聊天和记忆注入。

手工链接时，在目标 profile 的 package.json 中新增依赖 @local/dsmp，值为 link:<DSMP_PLUGIN_ROOT>，并将 @local/dsmp 加入 dsh.profile.bundles。再将该 profile 的 node_modules/@local/dsmp 链接到插件目录。更换版本前备份 profile 与记忆目录。

## 可选 QQ 桥接

按 [桥接说明](components/DSH-QQ-bridge/README.md) 单独配置 OneBot v11 网关。首次配置建议只添加用于测试的会话到白名单。

## 测试与打包

    npm test
    node scripts/pack.mjs

pack.mjs 生成插件核心 tarball。使用可选 QQ 桥接时，从 GitHub Release 获取完整源码目录。
