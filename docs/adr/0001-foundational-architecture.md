# ADR-0001: Foundational architecture for claude-venv

> **Update 2026-05-30**: The originally-planned direnv-style `activate`/`deactivate` (writing a `.claude-venv` marker in the cwd and editing `.vscode/settings.json`) was dropped in favor of subshell-spawn activation, aligned with Python venvs. `activate` now spawns a child `$SHELL` with the env preconfigured. IDE integration returns as a separate topic if demand appears. See [.specs/features/env-activation-and-skill-install/](../../.specs/features/env-activation-and-skill-install/).

- **Status**: Accepted
- **Date**: 2026-05-24
- **Deciders**: Project author
- **Supersedes**: —
- **Superseded by**: —

## Context

Claude Code's global registry (`~/.claude/`) accumulates MCP servers, skills, and plugins across diverse domains — coding, design, video editing, marketing, etc. Every active item costs context-window tokens (skills get listed in the system prompt) and process resources (MCP servers are spawned per session). There is no native mechanism to scope which items are visible to a given Claude Code session.

Research (see `research/BENCHMARKS.md`) found seven existing "profile switcher" tools (`claudectx`, `cc-switch`, `claude-profile-switch`, etc.) but all treat profiles as monolithic identities (work vs. personal account), not as composable task-mode environments. The reframing — *venv as task mode* — is novel in this space.

Research (see `research/VSCODE_EXTENSION.md`) confirmed that the official VS Code extension spawns the bundled `claude` CLI as a subprocess and exposes two override settings (`claudeCode.environmentVariables`, `claudeCode.claudeProcessWrapper`). The JetBrains plugin uses the same shell-out model. This means a CLI-level intercept can serve all three surfaces (terminal, VS Code, JetBrains) with appropriate per-surface plumbing.

Constraints:

- Must not mutate user's global `~/.claude/` config (envs are additive views, not destructive overrides)
- Must support concurrent envs (multiple VS Code windows, multiple terminals, mixed)
- Must fail loudly on missing references (no silent skill drops)
- Unix-first is acceptable; Windows support is non-blocking for v0

## Decision

### Distribution

- **Language**: TypeScript on Node 20+
- **Package**: `claude-venv` on npm (fallback to `@claude-venv/cli` if unavailable)
- **CLI framework**: [commander](https://github.com/tj/commander.js)
- **YAML parser**: `yaml`

### Core mechanism — hybrid overlay (B + A)

Two of Claude Code's existing override surfaces are combined, each used for what it does best:

| Surface | Mechanism | Used for |
|---|---|---|
| **B** | `CLAUDE_CONFIG_DIR=<overlay>` | Skills directory + merged `settings.json` |
| **A** | `--mcp-config <file> --strict-mcp-config` | MCP server scoping |

`claude-venv run <env>` resolves to:

```bash
CLAUDE_CONFIG_DIR=~/.claude-venv/envs/<env>/.claude \
  claude --mcp-config ~/.claude-venv/envs/<env>/mcp.json \
         --strict-mcp-config \
         [--bare if !inherit-bundled] \
         "$@"
```

### Overlay lifecycle

The overlay directory (`~/.claude-venv/envs/<env>/.claude/`) is a **build artifact, not source of truth**. The source of truth is `env.yaml`.

On every `run`:

1. Wipe and rebuild `<overlay>/skills/` as a directory of symlinks pointing at current global skill paths
2. Build `<overlay>/settings.json` by merging user's `~/.claude/settings.json` (if `inherit-settings: true`) with env-level overrides
3. Validate every manifest reference (skill, plugin, MCP) resolves to an existing global asset; abort with a clear error message otherwise
4. Exec `claude` with the composed flags

Symlinks are chosen over copies because:

- Always reflect current global state — no staleness
- Negligible disk cost (~100 bytes per link)
- Dangling links can't happen mid-session because validation runs before exec

### Manifest schema (`env.yaml`)

```yaml
name: dev
description: Frontend development environment
inherit-bundled: true   # default true; false passes --bare
inherit-settings: true  # default true; merges ~/.claude/settings.json
plugins:                # whole-bundle whitelist
  - pr-review-toolkit
skills:                 # user-installed skills, by id
  - codenavi
  - claude-md-management:claude-md-improver
mcps:                   # references global mcp_servers.json entries by name
  - context7
  - playwright

# Reserved for future versions (not parsed in v0):
# model: claude-opus-4-7
# env: { KEY: value }
# permissions: { allow: [], deny: [] }
```

Scoping is **inclusion-based** (whitelist). Newly installed global assets do not leak into existing envs. YAML is chosen over JSON because users will hand-edit and comments matter.

### Integration surfaces

| Surface | Mechanism | Activation artifact |
|---|---|---|
| Terminal | PATH shim → resolves env via (1) `CLAUDE_VENV` env var (2) `.claude-venv` marker walked up from cwd (3) passthrough | `.claude-venv` file at workspace root |
| VS Code | `claudeCode.environmentVariables` (carries `CLAUDE_CONFIG_DIR`) + `claudeCode.claudeProcessWrapper` (carries `--mcp-config`/`--strict-mcp-config` flags) | `.vscode/settings.json` |
| JetBrains | Plugin's "Claude command" setting points at wrapper | Project-level IDE config (deferred — model verified, integration not built in v0) |

The wrapper script lives at a **stable absolute path** (`~/.claude-venv/bin/wrapper`) because VS Code issue [#13022](https://github.com/anthropics/claude-code/issues/13022) does not perform variable substitution in `claudeProcessWrapper`. This path is independent of `npm install -g`'s bin shimming and is created by a post-install step.

### v0 CLI surface

```
claude-venv init <name>              # scaffold ~/.claude-venv/envs/<name>/env.yaml
claude-venv list                     # list envs
claude-venv show <name>              # display manifest + resolved surface
claude-venv run <name> [-- ...args]  # build overlay, exec claude
claude-venv activate <name>          # write integration artifacts in cwd
claude-venv deactivate               # remove integration artifacts from cwd
claude-venv add <kind> <id> -e <env> # kind ∈ {skill, mcp, plugin}; references global asset
claude-venv remove <kind> <id> -e <env>
claude-venv delete <name>            # remove env entirely
```

Future commands (post-v0, signaled to keep CLI consistent):

- `claude-venv install skill <pkg> --env <env>` — fetch a new skill globally and add it to the env in one step
- `claude-venv clone <src> <dst>` — duplicate an env
- `claude-venv export <env>` / `claude-venv import <file>` — share envs across machines

## Consequences

### Positive

- Each env is fully isolated; arbitrary concurrency across VS Code windows and terminals
- No mutation of global `~/.claude/` — uninstalling `claude-venv` leaves user config untouched
- Symlink-based skill resolution: zero staleness, fail-fast on missing references, negligible disk cost
- Multi-surface integration through a single overlay artifact — terminal, VS Code, and JetBrains all converge on the same env definition
- Manifest is plain YAML — version-controllable, hand-editable, AI-readable

### Negative

- Bundled skills (`/run`, `/verify`, `/init`, etc.) are all-or-nothing via `--bare`. Granular filtering is impossible until upstream Claude Code exposes per-skill toggles for built-ins
- VS Code windows already open at activation time require manual "Reload Window" to pick up the new env vars
- Heavy MCPs shared between active envs (e.g., Playwright in `dev` and `qa` simultaneously) spawn one process per env — RAM cost scales with concurrent envs

### Risks

- Upstream Claude Code could change `CLAUDE_CONFIG_DIR` resolution semantics or remove `claudeProcessWrapper`; mitigation is to track the official docs and keep the wrapper logic small enough to adapt
- JetBrains integration is unverified empirically; deferred from v0 with explicit doc note
- npm package name `claude-venv` availability is unconfirmed at ADR time

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| **A only** (flag composition without `CLAUDE_CONFIG_DIR`) | Skill scoping by exclusion is fragile (new global skills leak); bypassing user's `settings.json` loses theme/keybindings/permissions |
| **B only** (`CLAUDE_CONFIG_DIR` for everything including MCPs) | Forces materializing an MCP config file inside the overlay dir for no benefit when A handles it cleanly via flags |
| **Copy-based overlay** | Duplication + staleness; updates to global skills don't propagate |
| **Persistent symlinks** (built once at `add`, not at `run`) | Dangling links on global deletion; harder to debug; no benefit since rebuild is milliseconds |
| **PATH shim for VS Code** | Extension spawns bundled binary by absolute path; PATH shim is never consulted |
| **Fork the VS Code extension** | Maintenance burden, breaks on every upstream release |
| **Process-level isolation** (cgroups/namespaces) | Massive overkill for a config-scoping problem |
| **Monolithic profile switcher** (like existing tools) | Doesn't solve the actual problem — task-mode composability, not identity switching |

## References

- `research/BENCHMARKS.md` — prior art survey and feasibility study
- `research/VSCODE_EXTENSION.md` — extension architecture findings and override surfaces
- Claude Code docs: `CLAUDE_CONFIG_DIR`, `--mcp-config`, `--strict-mcp-config`, `--bare`, `claudeCode.environmentVariables`, `claudeCode.claudeProcessWrapper`
- GitHub issue: [anthropics/claude-code#13022](https://github.com/anthropics/claude-code/issues/13022) — no variable substitution in `claudeProcessWrapper`
- GitHub issue: [anthropics/claude-code#20873](https://github.com/anthropics/claude-code/issues/20873) — `--no-mcp/--no-plugins` request, closed not-planned (validates user-space wrapper approach)
