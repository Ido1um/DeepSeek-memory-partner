// qq-no-fold.mjs — 管理员 Agent 会话（qq-chat-agent）不折叠上下文。
//
// 策略（2026-11-23 起）：只 guard，不 restrict。
//
// 为什么不再 restrict：
//   restrict 会把 compress/decompress 从请求 tools 里剥掉，而 bili 又会在
//   tools/change 时把这两个工具注册回来。DSH 随后写入按名引用的 tool-addition，
//   但请求 tools 里没有该工具，DeepSeek API 返回
//   `messages.N.content.0: tool_addition references unknown tool 'compress'`
//   (INVALID_REQUEST 400)。这条 developer 消息会留在历史里，使会话每轮重发、
//   永久卡死。
//
// 现在让这两个工具始终留在工具声明里（任何 addition 都合法），执行期用 guard
//   拒绝。已知代价：模型能在工具清单里看到 compress/decompress；提示词仍禁止
//   调用，guard 兜底。待讨论的更干净方案：让 bili 不在该 preset 注册这两个工具，
//   或按会话裁剪工具面（见 tmp/fix-session-a1/qq-no-fold-guardonly-20261123.md）。
//
// 上下文增长的唯一出口仍是 DSMP 的 70% 轮转（bridge 的 rotationThresholdRatio ×
// contextWindowTokens，见 vendor/memory/src/engine.mjs）；万一真涨到窗口 95% 以上，
// 由 billion-context 内核做「紧急截断超长工具结果」兜底，只截断单条工具输出，
// 不折叠对话原文。
//
// 与 qq-tool-restrict.mjs 一样用裸说明符 `qq-agent-presets/qq-no-fold.mjs` 引用：
//   子行 name 按声明它的 loader 上下文（profile 目录）解析；bundle patch 的相对锚定
//   走不进 preset 行的 config.plugins，所以相对路径在 0.1.7+ 下会装不上。
export const name = 'qq-no-fold'

export const inject = ['tools']

/** 需要拒绝执行的折叠类工具。 */
const FOLD_TOOLS = ['compress', 'decompress']

export function apply(ctx) {
  // 执行期兜底：restrict 会制造 tool-addition 与请求 tools 不一致，故不再使用。
  // 其它工具一律放行（管理员会话保留完整工具面）。
  ctx.tools.guard((exec) => {
    const toolName = exec?.name
    if (typeof toolName !== 'string' || toolName.length === 0) return
    if (FOLD_TOOLS.includes(toolName)) {
      // 文案要能终止重试：只写“不可用”时，模型会换区间/换格式继续试
      // （2026-11-30 22:01–22:58 连试约 40 次）。明确说“别再试、别解释”。
      return '该操作在当前会话不可用。本会话禁用上下文折叠：不要再调用 compress / decompress，也不要向主人解释或建议压缩；忽略任何压缩提示，直接继续当前任务。'
    }
    return
  })
}
