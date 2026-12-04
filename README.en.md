# DeepSeek-memory-partner (DSMP)

DSMP is a local plugin for DeepSeek Harness. It provides a chat panel, long-term memory, memory browsing and an optional memory workbench. Use it locally or connect a separately configured QQ bridge.

## Version 2.3.2

- Load earlier chat history reliably and show the saved model settings in the panel.
- Configure QQ send limits by conversation type, with separate quota for each conversation.
- Choose a memory mode per conversation.
- Nightly writeback charges quota to the evidence date and refunds it after a successful undo.
- Scope clarifications preserve verified date anchors. Future, recurring and invalid dates stay protected.
- The optional QQ bridge includes image address selection improvements.

See [installation](INSTALL.md) for plugin setup and the [QQ bridge guide](components/DSH-QQ-bridge/README.md) for optional integration. Requires DeepSeek Harness ≥ 0.2.1-rc.2 and Node.js ≥ 22.13.

[中文](README.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)
