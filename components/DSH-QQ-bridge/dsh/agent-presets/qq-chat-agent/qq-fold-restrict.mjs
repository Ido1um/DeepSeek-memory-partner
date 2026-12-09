// re-export 壳：qq-fold-restrict 的权威实现在
// plugins/qq-agent-presets/qq-fold-restrict.mjs（bundle 内，preset 行按包名引用）。
//
// 与 qq-chat-v2/qq-tool-restrict.mjs 同一约定：源目录只留壳，保证仓库里按源路径
// import 的脚本（test-audit-setup-guards.mjs 等）也能工作，并且指向唯一实现。
export * from '../../../plugins/qq-agent-presets/qq-fold-restrict.mjs'
