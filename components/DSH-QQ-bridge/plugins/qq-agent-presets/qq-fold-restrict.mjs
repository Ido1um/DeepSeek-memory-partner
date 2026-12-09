// qq-fold-restrict.mjs — 把上下文折叠工具从 agent preset 的工具 schema 里隐藏。
//
// 为什么需要它：compress / decompress 由 profile 级 bundle（billion-context / bili）
// 注册；bili 还会把「折叠工具已加」写成 tool_addition，并在请求里校验工具清单。
// 只要模型在工具清单里看得见它们，就会在长会话里反复尝试（2026-12-09 生产仍看到
// [[feel]] 与压缩尝试并存）。DSMP 的出口只有 70% 轮转，不折叠原文。
//
// 为什么不能 apply 时一次性 restrict：DSH 启动后最早注册的全局工具只有
// MCP 资源与工作目录等几个，compress/decompress 由 bili 在后续时机异步注册
// （拉起代理子进程 + HTTP 拉清单，bili 自等 2s，之后还有 recovery 与 tools/change
// 两条续注册通道）；对尚未注册的工具名 restrict 会抛 "names unknown global tool"。
//
// 2026-12-09 晚修正（2.3.10 正式版）：原先只「3 秒重试一次」，一旦冷启动慢于 3 秒，
// 本次 DSH 生命周期内折叠工具就全程可见（fail-open，日志只有一行残留失败）。
// 现在改成：① apply 先尝试一次；② 订阅 tools/change，每次工具面变化都重试；
// ③ 另加 1s/3s/8s 三次退避兜底；④ 30 秒仍未全部隐藏时打一条 warn，但继续监听，
// 直到成功或 preset 生命周期结束。
//
// 2026-12-09 隔离 drill 实测（agent preset 会话首个 request）：
//   不打补丁 78 个工具（含 compress/decompress）；
//   打补丁 73 个工具（两者与 acp_* 全部不在 schema），无 400，模型回「不能」。
export const name = 'qq-fold-restrict'

export const inject = ['tools']

/** 需要隐藏的折叠类工具。acp_* 属于 bili 的上下文账本/压缩计量入口，一并隐藏。 */
export const FOLD_TOOLS = Object.freeze([
  'compress',
  'decompress',
  'acp_status',
  'acp_cache',
  'acp_read_original_image'
])

const RETRY_DELAYS_MS = Object.freeze([1000, 3000, 8000])
const DEFAULT_WARN_MS = 30000

function log(message) {
  try {
    console.error(`[qq-fold-restrict] ${message}`)
  } catch {
    // 日志失败不影响工具面
  }
}

export function apply(ctx, config) {
  const retryDelays = Array.isArray(config?.retryDelaysMs) && config.retryDelaysMs.length
    ? config.retryDelaysMs.map((ms) => Number(ms)).filter((ms) => Number.isFinite(ms) && ms >= 0)
    : RETRY_DELAYS_MS
  const warnMs = Number(config?.warnMs) > 0 ? Number(config.warnMs) : DEFAULT_WARN_MS

  const denied = new Set()
  const timers = new Set()
  let observer = null
  let warnTimer = null
  let attempts = 0
  let finished = false
  let warned = false
  let running = false

  const clearTimers = () => {
    for (const timer of timers) clearTimeout(timer)
    timers.clear()
    if (warnTimer) {
      clearTimeout(warnTimer)
      warnTimer = null
    }
  }

  const cleanup = () => {
    clearTimers()
    if (typeof observer === 'function') {
      try {
        observer()
      } catch {
        // 解绑失败不影响会话
      }
      observer = null
    }
  }

  const attempt = (phase) => {
    if (finished) return true
    // restrict() 会同步 emit tools/change（dsh-scope 的 onChange），不加重入锁会递归打爆。
    if (running) return false
    running = true
    try {
      attempts += 1
      const before = denied.size
      const failed = []
      for (const tool of FOLD_TOOLS) {
        if (denied.has(tool)) continue
        try {
          ctx.tools.restrict({ deny: [tool] })
          denied.add(tool)
        } catch {
          failed.push(tool)
        }
      }
      if (denied.size === FOLD_TOOLS.length) {
        finished = true
        cleanup()
        log(`已隐藏 fold 工具 ${denied.size}/${FOLD_TOOLS.length}（${phase}，第 ${attempts} 次）`)
        return true
      }
      // tools/change 很频繁：没有新进展时不刷日志，只在真正新增隐藏时记一行。
      if (phase === 'tools/change' && denied.size === before) return false
      log(`工具尚未注册：${failed.join('/')}（${phase}，第 ${attempts} 次）`)
      return false
    } finally {
      running = false
    }
  }

  attempt('apply')

  if (!finished) {
    // ① 工具面每次变化都重试：bili 异步注册、MCP 两阶段注册、recovery 都会触发。
    if (typeof ctx.on === 'function') {
      const off = ctx.on('tools/change', () => {
        attempt('tools/change')
      })
      if (typeof off === 'function') observer = off
    }

    // ② 退避兜底：个别注册路径可能不触发事件，给三次延迟重试。
    for (const delay of retryDelays) {
      const timer = setTimeout(() => {
        timers.delete(timer)
        attempt(`retry+${delay}ms`)
      }, delay)
      if (typeof timer.unref === 'function') timer.unref()
      timers.add(timer)
    }

    // ③ 超时告警：只提示一次，监听继续保留，晚到的注册仍会被隐藏。
    warnTimer = setTimeout(() => {
      warnTimer = null
      if (finished || warned) return
      warned = true
      const left = FOLD_TOOLS.filter((tool) => !denied.has(tool))
      log(`警告：${warnMs}ms 内仍未隐藏折叠工具：${left.join('/')}；继续监听 tools/change`)
    }, warnMs)
    if (typeof warnTimer.unref === 'function') warnTimer.unref()
  }

  // preset 生命周期结束时清掉定时器与监听，避免会话关闭后仍去改工具表。
  ctx.effect?.(() => () => {
    finished = true
    cleanup()
  }, 'qq-fold-restrict: 清理重试与监听')
}
