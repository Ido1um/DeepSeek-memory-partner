// The QQ bridge puts the wrapper on three lines before the user's message.
// A marker in an ordinary message is just text.
export function panelPromptText(prompt) {
  const wrapped = /(?:^|\r?\n【当前对话】\r?\n)\s*【来自桌面面板 · 不发 QQ】\r?\n[^\r\n]*\r?\n【面板消息】(?:\r?\n|$)/.exec(prompt);
  return wrapped ? prompt.slice(wrapped.index + wrapped[0].length).trim() : null;
}
