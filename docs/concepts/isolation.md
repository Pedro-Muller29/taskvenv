# The isolation model

taskvenv is built entirely on Claude Code's **documented** isolation primitives.
This page explains what they are and how an env composes them.

## The master switch: `CLAUDE_CONFIG_DIR`

`CLAUDE_CONFIG_DIR` re-roots `~/.claude/` entirely — credentials, settings,
history, plugins, agents, hooks, **and** the personal skills directory. It's the
supported way to run two completely separate Claude installs on one machine.

taskvenv points it at the env's [overlay](/reference/overlay)
(`~/.taskvenv/envs/<name>/.claude`), so an env starts from a **clean config
root** rather than your global one. That cleanliness is what sidesteps most of
the rough edges below.

## Settings precedence

Highest → lowest:

1. **Managed** (enterprise) — cannot be overridden
2. **CLI args** — `--settings`, `--mcp-config`, `--strict-mcp-config`, `--bare`
3. **Local** — `.claude/settings.local.json`
4. **Project** — `.claude/settings.json`
5. **User** — `~/.claude/settings.json`

The overlay's `settings.json` is composed from the manifest's inheritance
switches and `settings-snapshot`.

## MCP resolution

Claude Code layers MCP servers from five sources, in precedence:
**Local → Project → User → Plugin → claude.ai connectors.**

taskvenv generates a curated `mcp.json` and can pass `--strict-mcp-config` to
ignore all other sources — so an env exposes exactly the servers you listed, no
leakage. Sources resolve from `~/.claude.json` `mcpServers` first, then enabled
plugins' `.mcp.json`.

## Skill resolution

Skills load from **Enterprise → Personal (`~/.claude/skills/`) → Project
(`.claude/skills/`) → Plugin**. Per-skill visibility is governed by
`skillOverrides` (`on` / `name-only` / `user-invocable-only` / `off`).

Because the overlay is a fresh config root, the env's skills are simply the ones
taskvenv put there — symlinked globals plus venv-local dirs.

## The one honest caveat: bundled skills

Bundled skills (`/code-review`, `/run`, `/verify`, `/loop`, …) are **always
present** and currently can't be removed by name. The only switch that drops
them is `--bare`, which **also** skips hooks, plugins, MCPs, auto-memory, and
`CLAUDE.md` — so it's all-or-nothing.

That's exactly the [`inherit-bundled`](/reference/manifest) toggle in the
manifest:

- `inherit-bundled: true` — keep bundled skills **and** your claude.ai
  connectors (the default).
- `inherit-bundled: false` — wired to `claude --bare`: you lose bundled skills
  **and** every account-level connector. taskvenv then injects only your curated
  set on top.

## Why per-invocation, not kernel sandboxing

Claude Code respects env vars and CLI flags cleanly, so there's no need for
cgroups/namespaces. Per-invocation flags + a clean `CLAUDE_CONFIG_DIR` give you
composable, race-free isolation that works on every OS Claude Code supports.
Heavier sandboxing is a separate concern (e.g. `claude-box`).
