# claude-venv — Feasibility & Prior-Art Report

## 1. Executive Summary

Yes, prior art exists — but no project is exactly what you're describing. Several "Claude Code profile switchers" (`claudectx`, `claude-profile-switch`, `cc-switch`, `claude-code-tool-manager`) already swap **whole configurations** (account + MCPs + skills + settings) via either rewriting `~/.claude.json` or pivoting `CLAUDE_CONFIG_DIR`, but they treat profiles as monolithic identities rather than as ad-hoc, composable "venvs" you activate for a single task. The feature is also **highly feasible**: Claude Code ships with the exact primitives needed — `CLAUDE_CONFIG_DIR` (full config isolation), `--mcp-config` + `--strict-mcp-config` (per-invocation MCP override), `--settings` (per-invocation settings override including `skillOverrides`), and even a `--bare` flag that skips all hooks/skills/plugins/MCPs/CLAUDE.md. The cleanest path is a **wrapper script + ephemeral overlay config**, scoped per-shell via a `claude-venv activate <name>` command that exports a curated `CLAUDE_CONFIG_DIR` (or, lighter weight, sets a `CLAUDE_VENV` alias that injects `--strict-mcp-config --mcp-config … --settings …` per invocation). Process-scoped (Unix-only) is trivially the same idea since env vars and CLI flags are already per-process.

## 2. Prior Art

| Project | Approach | Scoping | Link |
|---|---|---|---|
| **claudectx** | Two modes: (a) rewrite `~/.claude/settings.json` + `~/.claude.json` globally, (b) `claudectx run <name>` launches Claude with `--settings`, `--append-system-prompt-file`, and a generated temp `--mcp-config` — session-scoped, no global mutation | Both global and per-invocation | [foxj77/claudectx](https://github.com/foxj77/claudectx) |
| **claude-profile-switch (`cps`)** | Uses official `CLAUDE_CONFIG_DIR` env var; profiles stored under `~/.local/share/cps/profiles/<name>/`; shell integration auto-activates on terminal start; can run `work` in one terminal and `personal` in another | Per-terminal (shell session) | [guibes/claude-profile-switch](https://github.com/guibes/claude-profile-switch) |
| **cc-switch** | Cross-platform desktop GUI; multi-CLI (Claude Code, Codex, OpenCode, Gemini); imports providers and switches | Global | [farion1231/cc-switch](https://github.com/farion1231/cc-switch) |
| **claude-code-tool-manager** | Desktop GUI; directly rewrites `~/.claude.json` and per-project `.claude/.mcp.json`; supports named snapshots ("Work", "Personal") of MCPs/skills/subagents/commands/hooks | Global with per-project toggles | [tylergraydev/claude-code-tool-manager](https://github.com/tylergraydev/claude-code-tool-manager) |
| **claude-config-manager** | CLI; toggles MCP servers on/off in Claude Desktop config; preset configurations + backups | Global | [eversonl/claude-config-manager](https://github.com/eversonl/claude-config-manager) |
| **Claude Code Config Switcher (Raycast)** | Raycast extension; centralized MCP server enable/disable without deletion | Global | [Raycast Store](https://www.raycast.com/lavatorywang/claude-code-config-switcher) |
| **claude-account-switcher** | Multi-account profile manager focused on credential/login isolation | Global | [ukogan/claude-account-switcher](https://github.com/ukogan/claude-account-switcher) |
| **claude-box (Rust)** | Sandboxed Claude Code containers, isolated config | Process/container | [claude-box on lib.rs](https://lib.rs/crates/claude-box) |

**Gap your idea fills:** None of these treat the venv as a **lightweight, throwaway, task-shaped overlay** ("video editing venv", "marketing venv") that combines a curated MCP/skill subset *plus* the current directory's `.claude/skills/`. They are identity/account switchers, not task-mode switchers. `claudectx run <name>` comes closest mechanically but still models profiles as snapshots, not as composable filters over a global registry.

## 3. Claude Code MCP & Skill Resolution Today

### Settings precedence (highest → lowest)
1. Managed (enterprise) — cannot be overridden ([settings docs](https://code.claude.com/docs/en/settings))
2. CLI args (`--settings`, `--mcp-config`, `--strict-mcp-config`, `--bare`, `--disable-slash-commands`)
3. Local — `.claude/settings.local.json`
4. Project — `.claude/settings.json`
5. User — `~/.claude/settings.json`

### MCP resolution ([MCP docs](https://code.claude.com/docs/en/mcp))
Servers come from five layered sources, in this precedence: **Local → Project → User → Plugin → claude.ai connectors**.

- **Local** MCPs live under `projects.<path>.mcpServers` in `~/.claude.json`.
- **Project** MCPs live in `.mcp.json` at repo root.
- **User** MCPs live in `~/.claude.json` (top-level).
- **Plugin** MCPs are bundled with installed plugins.
- **claude.ai** connectors are pulled from your Claude.ai subscription (disable with `ENABLE_CLAUDEAI_MCP_SERVERS=false`).

Filtering knobs in `settings.json`: `disabledMcpjsonServers`, `enabledMcpjsonServers`, `enableAllProjectMcpServers`. Managed-only: `allowedMcpServers`, `deniedMcpServers`, `allowManagedMcpServersOnly`. CLI-only: `--mcp-config <file|json>` and `--strict-mcp-config` (ignore all other sources). Note the known bug: [`--strict-mcp-config` does not override `disabledMcpServers`](https://github.com/anthropics/claude-code/issues/14490).

### Skill resolution ([skills docs](https://code.claude.com/docs/en/skills))
Skills load from: **Enterprise → Personal (`~/.claude/skills/`) → Project (`.claude/skills/`) → Plugin (`<plugin>/skills/`)**. Project skills load from the starting directory **and every parent up to the repo root**, plus nested `.claude/skills/` under `--add-dir` paths. Bundled skills (e.g., `/code-review`, `/debug`) are always present and currently cannot be disabled by name ([open feature request](https://github.com/anthropics/claude-code/issues/26838)).

Per-skill visibility is controlled by `skillOverrides` in `settings.json` with four states: `"on" | "name-only" | "user-invocable-only" | "off"`. Globally: `--disable-slash-commands` kills all skills/commands for the session, and `--bare` skips skill discovery entirely along with hooks, plugins, MCPs, auto-memory, and CLAUDE.md ([CLI reference](https://code.claude.com/docs/en/cli-reference)). Custom skills directories are **not** configurable yet ([feature request #22902](https://github.com/anthropics/claude-code/issues/22902), [#33957](https://github.com/anthropics/claude-code/issues/33957)).

### The master isolation switch
`CLAUDE_CONFIG_DIR` re-roots `~/.claude/` entirely — credentials, settings, history, plugins, agents, hooks, **and** the personal skills directory. This is the supported way to run "two completely separate Claude installs" on one machine ([env-vars docs](https://code.claude.com/docs/en/env-vars), [wmedia.es guide](https://wmedia.es/en/tips/claude-code-multiple-profiles-config-dir)).

## 4. Adjacent Ecosystem Learnings

- **Cursor** scopes MCPs at `~/.cursor/mcp.json` (global) and `.cursor/mcp.json` (project), same two-tier model as Claude Code minus the user/local split ([Cursor MCP docs](https://cursor.com/docs/mcp)).
- **OpenCode** routes a single MCP instance across projects using a per-call `directory` parameter / `x-opencode-directory` header — different design, no venv concept ([Composio guide](https://composio.dev/content/mcp-with-opencode)).
- No CLI in the space ships a true "venv activate" for MCPs/skills — closest is the Python `venv` mental model that the Claude `claude-profile-switch` author borrowed via shell activation.

The community pattern that has emerged for *Claude Code specifically* is **directory-rooted profile isolation via `CLAUDE_CONFIG_DIR`**, not per-invocation filtering. Your idea reframes the unit of isolation from "who I am" to "what I'm doing".

## 5. Feasibility Analysis

### Design A — Terminal-session-scoped (activate/deactivate in current shell)
**Mechanism:** A shell function (`claude-venv activate <name>` + matching `deactivate`) exports `CLAUDE_CONFIG_DIR=$XDG_DATA_HOME/claude-venv/<name>` (or a temp dir) pre-populated by hardlinking/symlinking only the curated MCPs/skills from your global registry, then defines an alias `claude='command claude --add-dir "$PWD"'` so the current dir's `.claude/skills/` still loads. Restore old env on deactivate.

- **Viable mechanisms:** `CLAUDE_CONFIG_DIR`, shell function + `PS1` decoration (just like Python venv), symlink overlay from global registry.
- **Blockers:** None hard. Minor: bundled skills can't be hidden by name (only via `skillOverrides: "off"` per skill in `settings.json`), and `disabledMcpServers` has the [override bug #14490](https://github.com/anthropics/claude-code/issues/14490) — but neither matters because you're starting from a clean config root.
- **Complexity:** **Low**. ~200 LOC bash/zsh + a manifest format.

### Design B — Process-scoped (per `claude` invocation, Unix-only acceptable)
**Mechanism:** A `claude-venv run <name> [-- claude-args]` wrapper that does **not** mutate the shell; it just exec's:
```
CLAUDE_CONFIG_DIR=<ephemeral-dir> claude \
  --strict-mcp-config --mcp-config <generated.json> \
  --settings <generated.json> \
  --add-dir "$PWD" \
  "$@"
```
Generated settings includes `skillOverrides` to silence unwanted skills; generated `--mcp-config` lists only the curated servers; `--strict-mcp-config` ignores all other MCP sources.

- **Viable mechanisms:** Pure CLI flags + temp files. No global state touched. Works for parallel invocations in same terminal.
- **Blockers:** Bundled skills (`/code-review`, `/debug`, `/loop`, `/run`, `/verify`, etc.) cannot be removed by override — only `--bare` removes them but `--bare` also kills MCPs and CLAUDE.md, so it's all-or-nothing. The `disabledMcpServers` bug ([#14490](https://github.com/anthropics/claude-code/issues/14490)) is sidestepped because `--strict-mcp-config` against a clean `CLAUDE_CONFIG_DIR` has nothing to override.
- **Complexity:** **Low–Medium**. Slightly more than A because each invocation regenerates configs.

### Cgroups / namespaces?
Overkill. Claude Code respects env vars and CLI flags cleanly; no need for kernel-level isolation. Reserve that complexity for sandboxing (where [`claude-box`](https://lib.rs/crates/claude-box) already operates).

## 6. Recommended Approach

**Hybrid: ship both A and B, with B as the primitive and A as sugar.**

1. **Core:** `claude-venv run <name>` (Design B) — pure wrapper, zero global state, composable.
2. **Sugar:** `claude-venv activate <name>` / `deactivate` (Design A) — exports `CLAUDE_VENV=<name>` and aliases `claude` to `claude-venv run "$CLAUDE_VENV" --`.
3. **Venv definition:** YAML/TOML manifest in `~/.config/claude-venv/<name>.yml` listing `mcps: [name1, name2]` and `skills: [skill1, skill2]` referencing entries from a global registry (which is just your existing `~/.claude.json` + `~/.claude/skills/` scanned at venv create time). Current dir's `.claude/skills/` always merges in because Claude Code auto-discovers it.
4. **Implementation primitive:** at run time, generate a temp `mcp.json` (only curated servers, copied verbatim from the global registry) and a temp `settings.json` (with `skillOverrides` set to `"off"` for everything not in the manifest), then invoke `claude --strict-mcp-config --mcp-config /tmp/... --settings /tmp/... "$@"`.

**Why this wins:** uses only documented, supported flags; survives Claude Code upgrades; per-invocation cleanliness means parallel terminals can each have a different venv with no race conditions; no need to mutate the user's real `~/.claude.json`; works on every OS Claude Code supports (env vars + CLI flags only).

**Optional polish:** `--bare` mode as a built-in "nuclear" venv that skips all auto-discovery and then injects only your curated set — fastest startup, smallest context.

## 7. Open Questions for the User

1. **Bundled skills:** are you OK leaving `/code-review`, `/debug`, `/run`, `/verify`, `/loop`, `/claude-api` always present? If not, you'll need to use `--bare` mode (loses CLAUDE.md and hooks too) or wait on [issue #26838](https://github.com/anthropics/claude-code/issues/26838) to land.
2. **Project `.mcp.json`:** when a repo has a project-scoped `.mcp.json`, should venv mode (a) honor it on top of the curated set, or (b) `--strict-mcp-config` ignore it? Default to (b) for predictability, but expose a `--inherit-project-mcp` flag.
3. **claude.ai connectors:** should venv mode auto-set `ENABLE_CLAUDEAI_MCP_SERVERS=false` so connectors don't leak in? Probably yes by default.
4. **Personal skills directory:** do you want the venv to physically symlink curated skills into an ephemeral `~/.claude/skills/` (under `CLAUDE_CONFIG_DIR`), or to leave the global dir alone and rely on `skillOverrides: "off"` for everything else? Symlink approach is cleaner and survives the `skillListingBudgetFraction` token budget; override approach is simpler.
5. **Plugin MCPs:** plugin-bundled MCPs load whenever the plugin is enabled. To exclude them per-venv, you'd need to also manipulate the per-config-dir `enabledPlugins` setting. Confirm whether your typical setup uses plugin-bundled MCPs.
6. **Watch:** [`disabledMcpServers` override bug #14490](https://github.com/anthropics/claude-code/issues/14490) — verify it doesn't bite with a clean `CLAUDE_CONFIG_DIR` (it shouldn't, but test on day one).
7. **`--bare` semantics:** confirm via experiment whether `--bare` + explicit `--mcp-config` re-adds the listed MCPs (the docs say `--bare` skips MCP discovery; behavior with an explicit `--mcp-config` afterward is undocumented).

---

### Sources

- Claude Code: [MCP docs](https://code.claude.com/docs/en/mcp), [skills docs](https://code.claude.com/docs/en/skills), [settings docs](https://code.claude.com/docs/en/settings), [CLI reference](https://code.claude.com/docs/en/cli-reference), [env vars](https://code.claude.com/docs/en/env-vars)
- Open issues: [#14490 strict-mcp-config bug](https://github.com/anthropics/claude-code/issues/14490), [#20873 --no-mcp closed-not-planned](https://github.com/anthropics/claude-code/issues/20873), [#22902 custom skills paths](https://github.com/anthropics/claude-code/issues/22902), [#26838 disable built-in skills](https://github.com/anthropics/claude-code/issues/26838), [#33957 configurable skills dir](https://github.com/anthropics/claude-code/issues/33957)
- Prior art: [claudectx](https://github.com/foxj77/claudectx), [claude-profile-switch](https://github.com/guibes/claude-profile-switch), [cc-switch](https://github.com/farion1231/cc-switch), [claude-code-tool-manager](https://github.com/tylergraydev/claude-code-tool-manager), [claude-config-manager](https://github.com/eversonl/claude-config-manager), [claude-account-switcher](https://github.com/ukogan/claude-account-switcher), [claude-box](https://lib.rs/crates/claude-box), [Raycast switcher](https://www.raycast.com/lavatorywang/claude-code-config-switcher)
- Background: [wmedia.es multiple profiles guide](https://wmedia.es/en/tips/claude-code-multiple-profiles-config-dir), [paddo.dev MCP context isolation](https://paddo.dev/blog/claude-code-mcp-context-isolation/)
- Adjacent: [Cursor MCP docs](https://cursor.com/docs/mcp), [OpenCode + MCP](https://composio.dev/content/mcp-with-opencode)
