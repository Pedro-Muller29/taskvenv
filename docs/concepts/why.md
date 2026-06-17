# Why taskvenv

## Identity vs. task mode

Several tools already "switch profiles" for Claude Code — `claudectx`,
`claude-profile-switch`, `cc-switch`, `claude-code-tool-manager`, and others.
They swap **whole configurations** (account + MCPs + skills + settings), usually
by rewriting `~/.claude.json` or pivoting `CLAUDE_CONFIG_DIR`.

But they all model a profile as an **identity** — *work* vs *personal* — a
monolithic snapshot of who you are.

taskvenv reframes the unit of isolation from **"who I am"** to **"what I'm
doing"**: a lightweight, throwaway, *task-shaped* overlay you activate for a
single job — the video-editing venv, the marketing venv, the kernel-debugging
venv — and discard.

> An env is a **filter** over your global registry, not a snapshot of it.

## The cost it removes

Every active skill, plugin, and MCP connector costs **context tokens and process
resources on every session** — whether the current task touches it or not. A
global `~/.claude/` that has grown across a dozen domains taxes every unrelated
session. Scoping down to a task's actual needs is the point.

## How it compares

| Project | Models a profile as | Scoping |
| --- | --- | --- |
| claudectx | snapshot you `run` | per-invocation or global |
| claude-profile-switch | `CLAUDE_CONFIG_DIR` identity | per-terminal |
| cc-switch / tool-manager | GUI-managed identity | global |
| **taskvenv** | **a filter for one task** | **per-subshell / per-invocation** |

`claudectx run` comes closest mechanically, but still treats profiles as
identities, not as composable filters over a global registry.

## Design principles

- **No global mutation.** Your real `~/.claude/` is read, never written. An env
  is a separate [overlay](/reference/overlay) under `~/.taskvenv/`.
- **Documented primitives only.** Built on `CLAUDE_CONFIG_DIR`, `--mcp-config`,
  `--strict-mcp-config`, `--settings`, and `--bare` — supported flags that
  survive Claude Code upgrades. See [The isolation model](/concepts/isolation).
- **Composable, not monolithic.** Per-invocation cleanliness means parallel
  terminals can each run a different env with no races.
- **Throwaway.** Deleting an env is removing its directory. The overlay is a
  build artifact, regenerated every run.

→ Next: [The isolation model](/concepts/isolation)
