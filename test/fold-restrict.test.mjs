import test from 'node:test'
import assert from 'node:assert/strict'

import {
  apply,
  FOLD_TOOLS
} from '../components/DSH-QQ-bridge/plugins/qq-agent-presets/qq-fold-restrict.mjs'

/**
 * 一个最小的假 ctx：只有 known 里登记过的工具名才允许 restrict，
 * 其余按 DSH 的真实行为抛 "names unknown global tool"。
 * on/emit 用来模拟 DSH 的 tools/change 事件，addKnown 模拟工具晚注册。
 */
function createFakeContext(initialKnown, config = {}) {
  const calls = []
  const cleanups = []
  const listeners = new Map()
  const known = new Set(initialKnown)
  let restrictCalls = 0
  const ctx = {
    tools: {
      restrict({ deny }) {
        for (const tool of deny) {
          if (!known.has(tool)) throw new Error(`tools.restrict() names unknown global tool "${tool}"`)
          restrictCalls += 1
          if (!calls.includes(tool)) calls.push(tool)
        }
        // 模拟 DSH（dsh-scope 的 onChange）：restrict 会同步 emit tools/change。
        const listener = listeners.get('tools/change')
        if (listener) listener()
      }
    },
    on(event, listener) {
      listeners.set(event, listener)
      return () => listeners.delete(event)
    },
    effect(setup) {
      const cleanup = setup()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    }
  }
  apply(ctx, config)
  return {
    calls,
    get restrictCalls() {
      return restrictCalls
    },
    cleanups,
    listeners,
    addKnown(names) {
      for (const name of names) known.add(name)
    },
    emit(event) {
      const listener = listeners.get(event)
      if (listener) listener()
    }
  }
}

const slowRetries = { retryDelaysMs: [1000], warnMs: 1000 }

test('折叠工具已注册时一次性全部隐藏', () => {
  const { calls, cleanups } = createFakeContext(FOLD_TOOLS, slowRetries)
  assert.deepEqual([...calls].sort(), [...FOLD_TOOLS].sort())
  for (const cleanup of cleanups) cleanup()
})

test('restrict 同步 emit tools/change 时不会重入风暴', () => {
  const ctx = createFakeContext(FOLD_TOOLS, slowRetries)
  assert.deepEqual([...ctx.calls].sort(), [...FOLD_TOOLS].sort())
  assert.equal(ctx.restrictCalls, FOLD_TOOLS.length)
  for (const cleanup of ctx.cleanups) cleanup()
})

test('工具晚注册时，tools/change 事件触发重试补齐', () => {
  const ctx = createFakeContext(['compress', 'decompress'], slowRetries)
  assert.deepEqual([...ctx.calls].sort(), ['compress', 'decompress'])
  ctx.addKnown(['acp_status', 'acp_cache', 'acp_read_original_image'])
  ctx.emit('tools/change')
  assert.deepEqual([...ctx.calls].sort(), [...FOLD_TOOLS].sort())
  for (const cleanup of ctx.cleanups) cleanup()
})

test('没有 tools/change 时退避定时器兜底补齐', async () => {
  const ctx = createFakeContext(['compress', 'decompress'], { retryDelaysMs: [30], warnMs: 1000 })
  ctx.addKnown(['acp_status', 'acp_cache', 'acp_read_original_image'])
  await new Promise((resolve) => setTimeout(resolve, 120))
  assert.deepEqual([...ctx.calls].sort(), [...FOLD_TOOLS].sort())
  for (const cleanup of ctx.cleanups) cleanup()
})

test('告警后监听仍保留，晚到的注册还能补藏', async () => {
  const ctx = createFakeContext(['compress'], { retryDelaysMs: [10], warnMs: 20 })
  assert.deepEqual(ctx.calls, ['compress'])
  await new Promise((resolve) => setTimeout(resolve, 60))
  ctx.addKnown(['decompress', 'acp_status', 'acp_cache', 'acp_read_original_image'])
  ctx.emit('tools/change')
  assert.deepEqual([...ctx.calls].sort(), [...FOLD_TOOLS].sort())
  for (const cleanup of ctx.cleanups) cleanup()
})

test('生命周期结束清理重试定时器与监听，不再改工具表', async () => {
  const ctx = createFakeContext(['compress'], { retryDelaysMs: [30], warnMs: 1000 })
  assert.deepEqual(ctx.calls, ['compress'])
  for (const cleanup of ctx.cleanups) cleanup()
  ctx.addKnown(['decompress', 'acp_status', 'acp_cache', 'acp_read_original_image'])
  ctx.emit('tools/change')
  await new Promise((resolve) => setTimeout(resolve, 120))
  assert.deepEqual(ctx.calls, ['compress'])
  assert.equal(ctx.listeners.size, 0)
})
