# Paseo 配置示例

`paseo-config.example.json` 是作者 Windows 上 `%USERPROFILE%\.paseo\config.json` 的脱敏版，只留了和多模型、多账号有关的部分。插件列表不用手写，`scripts/install.*` 会通过 `paseo plugin install` 写进去。

| 字段 | 作用 |
|---|---|
| `daemon.relay.enabled` | 打开 Paseo 的中继，手机和另一台电脑不在同一网络也能连上 |
| `daemon.mcp.injectIntoAgents` | 把 Paseo 的 MCP 工具（派子智能体、浏览器等）注入每个智能体 |
| `daemon.agentProfiles` | 预设的「模型 + 模式 + 思考档位」，新建会话时一键选 |
| `agents.providers.codex-second` | 用 `extends` 复制一个 Codex，换一个 `CODEX_HOME`，就是第二个账号，两个号的额度分开显示 |
| `agents.providers.grok` / `deepseek-harness` | 任何支持 ACP 的命令行智能体，用 `"extends": "acp"` 接进来 |

用法：先关掉 Paseo，备份原来的 `config.json`，再把需要的字段合并进去，`<you>` 换成你的用户名。macOS 上各命令行工具在 PATH 里时，`command` 一般不用写。
