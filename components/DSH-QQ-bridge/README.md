# DSMP QQ 桥接

此目录是可选 QQ 桥接的源码。需要 Node.js ≥ 22.13、可用的 DeepSeek Harness，以及自行配置的 OneBot v11 网关。

1. 在此目录运行 npm ci --legacy-peer-deps。
2. 复制 config.example.json 为 config.json，填写本机 DSH 地址、网关地址和访问令牌。保持 allowAllWhenEmpty 为 false，按需设置白名单。
3. 采用 QQ 预设时，运行 node scripts/setup-dsh.mjs desktop 后重启 DSH。
4. 启动网关，再运行 npm start。默认本机控制台端口为 3100。
5. 在 DSMP 的 QQ 设置中配置桥接地址和本机生成的控制台令牌。

配置和状态保留在本机。源码包不包含网关安装包、账号数据或安装后的 npm 依赖。
