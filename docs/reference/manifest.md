# Manifest — `env.yaml`

Each env is defined by a single YAML manifest at
`~/.taskvenv/envs/<name>/env.yaml`. The [wizard](/guide/wizard) writes it for you,
but it's plain YAML you can hand-edit (`taskvenv init <name> --bare` gives you a
commented template).

## Full example

```yaml
# ~/.taskvenv/envs/dev/env.yaml
name: dev
description: backend work — specs + reviews, on the work account

# Inheritance switches (both default to true)
inherit-bundled: true        # bundled skills (/run, /verify, …) + claude.ai connectors
inherit-settings: true       # merge live ~/.claude/settings.json on every run

# What this env exposes (filters over your global registry)
plugins:
  - feature-dev
  - ai-toolkit
skills:
  - tlc-spec-driven          # standalone skill from ~/.claude/skills/
mcps:
  - playwright               # from ~/.claude.json or an enabled plugin's .mcp.json

# Frozen ~/.claude/settings.json keys, captured at edit time
settings-snapshot:
  model: claude-opus-4-8

# Optional binding to a registered account
auth:
  account: work
```

## Fields

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `name` | string | — (**required**) | The env name. Must match the directory. |
| `description` | string | — | Free-text note, shown in `list` / `show`. |
| `inherit-bundled` | bool | `true` | When `false`, runs `claude --bare`: drops bundled skills **and** account-level claude.ai connectors. All-or-nothing. |
| `inherit-settings` | bool | `true` | Merge live `~/.claude/settings.json` keys, re-read on every `run`. |
| `plugins` | string[] | `[]` | Plugins to enable. Their bundled skills and `.mcp.json` ride along. |
| `skills` | string[] | `[]` | Standalone skills from `~/.claude/skills/` to symlink in. |
| `mcps` | string[] | `[]` | MCP servers to expose. Resolved from `~/.claude.json` first, then enabled plugins' `.mcp.json`. |
| `settings-snapshot` | mapping | `{}` | Frozen `~/.claude/settings.json` values; override the live value until you re-edit. |
| `auth.account` | string | — | Name of a registered [account](/guide/accounts) to bind. Tokens are **never** stored here. |

## Resolution notes

- **`skills`** lists standalone skills only. Plugin-namespaced skills (e.g.
  `feature-dev:feature-dev`) come in automatically when their plugin is in
  `plugins`.
- **`mcps`** resolves against `~/.claude.json` `mcpServers` first, then the
  `.mcp.json` of plugins listed in `plugins` — which means two `.mcp.json`
  shapes are accepted.
- Validation is strict: a malformed list, a non-string entry, or a missing
  `name` makes `loadManifest` throw with the offending field and path.

Run `taskvenv show <name>` to see what a manifest resolves to before launching.
