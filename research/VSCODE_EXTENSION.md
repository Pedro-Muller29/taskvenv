# How the Claude Code VS Code Extension Runs Claude Code

## 1. TL;DR

**The VS Code extension spawns the `claude` CLI as a subprocess.** It ships a bundled platform-specific `claude` binary inside its extension folder (e.g. `~/.vscode/extensions/anthropic.claude-code-<version>-darwin-arm64/bin/claude`) and launches that as a child process, optionally wrapped by a user-supplied executable via the `claudeCode.claudeProcessWrapper` setting. It does **not** embed the Agent SDK in-process. Config (`~/.claude/settings.json`, MCP servers, hooks, plugins) is "shared between the extension and CLI" per the official docs, because both endpoints are ultimately the same CLI process. **For `claude-venv` this is the best-case outcome:** anything that influences the CLI (env vars like `CLAUDE_CONFIG_DIR`, flags like `--mcp-config` / `--strict-mcp-config`) can be applied to the extension as well, primarily through `claudeCode.environmentVariables` and `claudeCode.claudeProcessWrapper`. The JetBrains plugin works the same way — it shells out to a user-configured `claude` command. The one caveat: the extension launches `claude` without CLI args you control directly, so flag-based overrides need to be injected via the wrapper script.

## 2. Process Model

The extension launches the CLI as a child process. Three pieces of evidence:

- **Bundled CLI binary.** GitHub issue [#42818](https://github.com/anthropics/claude-code/issues/42818) documents that the extension ships a per-platform CLI binary at `~/.vscode/extensions/anthropic.claude-code-<version>-<platform>-<arch>/bin/claude`, and that this path changes on every extension update. The official VS Code docs say "The extension includes the CLI (command-line interface), which you can access from VS Code's integrated terminal for advanced features" ([code.claude.com/docs/en/vs-code](https://code.claude.com/docs/en/vs-code)).
- **`claudeProcessWrapper` setting.** The documented extension setting `claudeCode.claudeProcessWrapper` is described as "Executable used to launch the Claude process. The bundled binary path is passed as an argument when present" ([code.claude.com/docs/en/vs-code](https://code.claude.com/docs/en/vs-code)). That phrasing — "launch the Claude process," "bundled binary path is passed as an argument" — only makes sense if the extension `spawn`s the CLI as a subprocess.
- **Built-in IDE MCP server.** When the extension is active it runs a local MCP server bound to `127.0.0.1` with a token written to `~/.claude/ide/`, and "the CLI connects to [it] automatically" to open diffs and read selections ([code.claude.com/docs/en/vs-code](https://code.claude.com/docs/en/vs-code)). The extension is the MCP host; the CLI is the client connecting back. That is the same architecture as `/ide` mode in an external terminal, which definitionally involves a separate CLI process.

As of CLI v2.1.113 (Nov 2025), `claude` itself is "a native Claude Code binary via a per-platform optional dependency instead of running bundled JavaScript" ([Claude Code releases / introl.com](https://introl.com/blog/claude-code-cli-comprehensive-guide-2025)) — but this is a CLI implementation detail; from the extension's perspective it still just `spawn`s `bin/claude`.

The extension does **not** embed the Agent SDK in-process. There is no published evidence of that, and the `claudeProcessWrapper` setting plus the bundled binary path make in-process execution architecturally inconsistent.

## 3. Config & Override Surface

- **Shared config tree.** Anthropic explicitly states: "**Claude Code settings** in `~/.claude/settings.json`: shared between the extension and CLI. Use for allowed commands, environment variables, hooks, and MCP servers" ([vs-code docs](https://code.claude.com/docs/en/vs-code)). Plugin and marketplace config is likewise shared: "Plugin management in VS Code uses the same CLI commands under the hood. Plugins and marketplaces you configure in the extension are also available in the CLI, and vice versa."
- **`CLAUDE_CONFIG_DIR`.** Not mentioned by name in the VS Code docs, but since the extension launches the same CLI binary, any env var the CLI honors will be honored if it reaches the child process. `claudeCode.environmentVariables` is the documented injection point ("Set environment variables for the Claude process" — [vs-code docs](https://code.claude.com/docs/en/vs-code)). It takes an array of `{name, value}` objects ([Issue #13022](https://github.com/anthropics/claude-code/issues/13022) discusses this exact format and its lack of variable substitution).
- **CLI path override.** `claudeCode.claudeProcessWrapper` lets you point at any executable; the bundled binary path is passed to it as an argument. Issues [#10500](https://github.com/anthropics/claude-code/issues/10500) and [#10506](https://github.com/anthropics/claude-code/issues/10506) confirm this is the supported override surface, including caveats (no variable substitution; doesn't apply when `useTerminal=true`).
- **MCP in the panel.** The chat panel can manage MCP servers added via `claude mcp add`, but adding servers must be done through the CLI ([vs-code docs](https://code.claude.com/docs/en/vs-code) feature table: "MCP server config — Partial (add servers via CLI; manage existing servers with `/mcp` in the chat panel)"). Some third-party write-ups overstate this as "the extension cannot connect to MCP servers" ([bswen.com](https://docs.bswen.com/blog/2026-04-23-claude-code-extension-mcp-servers/)); the official docs contradict that — MCP works, you just can't add servers from the UI.
- **JetBrains.** Settings → Tools → Claude Code [Beta] exposes a "Claude command" field: "specify a custom command to run Claude, for example `claude`, `/usr/local/bin/claude`, or `npx @anthropic-ai/claude-code`" ([jetbrains docs](https://code.claude.com/docs/en/jetbrains)). WSL users are instructed to use `wsl -d Ubuntu -- bash -lic "claude"`. This confirms the plugin is a shell-out, and a wrapper command is trivially supported.

## 4. Implications for `claude-venv`

### If the extension execs the CLI (confirmed)

This is what we have. Two override paths exist for the extension session:

1. **`claudeCode.environmentVariables`** — inject `CLAUDE_CONFIG_DIR=/path/to/venv/.claude` (and any other env). This is the cleanest mechanism and the closest analog to activating a venv. Set it per-workspace in `.vscode/settings.json` and the extension automatically uses the right config dir for that project.
2. **`claudeCode.claudeProcessWrapper`** — point at a shim that injects env vars, prepends `--mcp-config <path> --strict-mcp-config` to the bundled binary path it receives as `$@`, then `exec`s. This is required if you need flags rather than just env vars. The wrapper script needs to be a hard-coded absolute path (no variable substitution — issue [#13022](https://github.com/anthropics/claude-code/issues/13022)), so `claude-venv` would need to generate a stable shim location (e.g. `~/.claude-venv/bin/wrapper`) and let the user paste that into one setting.

A `PATH` shim alone is **not sufficient** for the extension, because the extension calls the bundled binary by absolute path — it doesn't resolve `claude` from `PATH`. The shim approach only catches terminal usage and the JetBrains plugin (where "Claude command" defaults to `claude` on `PATH`).

### If it used its own runtime (it doesn't)

Not applicable. If a future version embedded the SDK in-process, the venv concept would only apply to terminal usage; the IDE panel would be unreachable to PATH shims or process wrappers, and `claude-venv` would need to document that the extension is out of scope.

### What we can verify locally

Run these on the user's machine to confirm the above on their actual install:

```bash
# 1. Find the bundled binary and confirm it exists.
find ~/.vscode/extensions -maxdepth 3 -path '*anthropic.claude-code*/bin/claude' -ls
find ~/.cursor/extensions -maxdepth 3 -path '*anthropic.claude-code*/bin/claude' -ls 2>/dev/null

# 2. Inspect the extension's declared settings (look for cliPath/wrapper/env keys).
fd -t f 'package.json' ~/.vscode/extensions/anthropic.claude-code-* | head -1 | xargs jq '.contributes.configuration'

# 3. With the extension panel open and a conversation active, list child processes.
pgrep -af claude                   # all claude processes
ps -ef | grep -i 'Code Helper'     # VS Code extension host children
# On macOS, more targeted:
ps -eo pid,ppid,command | grep -E '(claude|Code Helper)' | grep -v grep
```

If `pgrep -af claude` shows a process whose parent is a VS Code extension host PID, the subprocess model is confirmed end-to-end for that install.

## 5. Sources

- [Use Claude Code in VS Code — Anthropic official docs](https://code.claude.com/docs/en/vs-code)
- [JetBrains IDEs — Anthropic official docs](https://code.claude.com/docs/en/jetbrains)
- [Issue #42818: CLI binary path breaks on every VS Code extension update](https://github.com/anthropics/claude-code/issues/42818)
- [Issue #13022: claudeProcessWrapper should support variable substitution](https://github.com/anthropics/claude-code/issues/13022)
- [Issue #10500: Use claudeProcessWrapper when launching on VS Code with useTerminal=true](https://github.com/anthropics/claude-code/issues/10500)
- [Issue #10506: Claude VS Code extension doesn't respond if setting claudeProcessWrapper](https://github.com/anthropics/claude-code/issues/10506)
- [anthropics/claude-code on GitHub](https://github.com/anthropics/claude-code)
- [Claude Code VS Code Extension MCP support (third-party analysis, partially outdated)](https://docs.bswen.com/blog/2026-04-23-claude-code-extension-mcp-servers/)
- [Claude Code CLI: The Definitive Technical Reference (notes the v2.1.113 native-binary switch)](https://introl.com/blog/claude-code-cli-comprehensive-guide-2025)
- [Claude Code [Beta] Plugin for JetBrains IDEs — marketplace listing](https://plugins.jetbrains.com/plugin/27310-claude-code-beta-)
