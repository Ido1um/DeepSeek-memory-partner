
const QQ_PRESETS = new Set(['qq-chat', 'qq-chat-v2', 'qq-chat-agent']);
const FOLD_TOOLS = new Set(['compress', 'decompress']);
const NEUTRAL_TOOL_BOUNDARY = '【工具边界】本会话工具权限由宿主管理。';

export const isQqContextPreset = preset => QQ_PRESETS.has(preset);

export function isDsmpQqRequest(ctx, sessionId) {
  const session = ctx.agents?.get?.(sessionId)?.session;
  if (!session || session.id !== sessionId) return false;
  const registry = ctx.get?.('agentPresetRegistry');
  const preset = typeof registry?.presetForSession === 'function'
    ? registry.presetForSession(session) : session.header?.agentPreset;
  return isQqContextPreset(preset);
}

function cleanWakeText(text) {
  const generatedWake = /(?:^|\n)【(?:当前角色|你的身份|引导唤醒|后台控制端提醒|唤醒|提醒)】/.test(text);
  if (!generatedWake) return text;
  return text.replace(
    /(^|\n)【工具边界】本通道(?:禁止折叠上下文|不提供 compress)[^\n]*/,
    '$1' + NEUTRAL_TOOL_BOUNDARY
  );
}

const permittedTool = tool => !FOLD_TOOLS.has(tool.name || tool.function?.name);

export function qqRawModelBody(raw) {
  const body = JSON.parse(raw);
  if (Object.hasOwn(body, 'dsh_session_log')) throw new Error('QQ session-log upload was not suppressed by the host adapter');
  let changed = false;
  if (Array.isArray(body.tools)) {
    const tools = body.tools.filter(permittedTool);
    changed = tools.length !== body.tools.length;
    if (changed) body.tools = tools;
  }
  const messages = Array.isArray(body.messages) ? body.messages : body.input;
  if (Array.isArray(messages)) {
    for (const message of messages) {
      if (message.role !== 'user') continue;
      if (typeof message.content === 'string') {
        const text = cleanWakeText(message.content);
        if (text !== message.content) {
          changed = true;
          message.content = text;
        }
      } else if (Array.isArray(message.content)) {
        for (const part of message.content) {
          if ((part.type !== 'text' && part.type !== 'input_text') || typeof part.text !== 'string') continue;
          const text = cleanWakeText(part.text);
          if (text !== part.text) {
            changed = true;
            part.text = text;
          }
        }
      }
    }
  }
  return changed ? JSON.stringify(body) : raw;
}

// QQ sends its normal Messages history without a second upload of the same
// events (which may include obsolete bridge instructions in resumed windows).
// Suppress the extension during preparation so the host does not acknowledge
// events the upstream never received. Local logs remain the source of truth.
export function scopeQqSessionLogUpload(ctx) {
  const service = ctx.get?.('deepseekLlmApiExtensions');
  if (typeof service?.prepare !== 'function') return;
  const previous = service.prepare;
  const scoped = function (request) {
    const qq = typeof request.sessionId === 'string' && isDsmpQqRequest(ctx, request.sessionId);
    return previous.call(this, qq ? { ...request, sessionId: undefined } : request);
  };
  service.prepare = scoped;
  return () => {
    if (service.prepare === scoped) service.prepare = previous;
  };
}
