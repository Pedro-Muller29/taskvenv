# claude-venv

Composable, scoped task-mode environments for Claude Code.

See [docs/adr/0001-foundational-architecture.md](docs/adr/0001-foundational-architecture.md) for the design rationale.

## Commands

```
claude-venv init <name>                Create env interactively via wizard
                                         --bare     skip the wizard, write a commented template
claude-venv edit <name>                Reopen the wizard to modify an existing env
claude-venv list                       List all envs
claude-venv show <name>                Print manifest and resolved skills/plugins/mcps
claude-venv run <name> [-- ...args]    Build the overlay and exec claude
                                         --dry-run  print resolved command without exec
claude-venv delete <name>              Remove env directory entirely
                                         -y, --yes  skip confirmation prompt
claude-venv account add <name>         Register a Claude Max account (paste a setup-token)
claude-venv account list               List registered accounts
claude-venv account remove <name>      Remove an account (keychain + registry)
claude-venv account refresh <name>     Re-validate the stored token
```

## Accounts (multi-account Claude Max)

The Claude CLI keychain holds **one** OAuth token per macOS user — so it can only be signed into one account at a time. `claude-venv account` works around that by storing **long-lived tokens** (from `claude setup-token`) in the macOS keychain under a namespaced service (`claude-venv-token`) keyed by account name. Each venv can then bind to an account; `run` exports `CLAUDE_CODE_OAUTH_TOKEN` so the spawned `claude` uses that account instead of the global keychain.

```
$ claude setup-token                       # in a fresh terminal, browser OAuth
$ claude-venv account add work             # paste the token
$ claude-venv init my-work-env             # wizard asks which account to bind
$ claude-venv run my-work-env              # spawns claude with the work token
```

Tokens never touch `env.yaml`. The manifest just references the account by name:

```yaml
auth:
  account: work
```

Limitations: long-lived tokens are "inference-only" — Remote Control needs `claude auth login`. Account-level MCP connectors (`claude.ai Gmail`, etc.) with this auth path are unverified; if they fail, those connectors won't load. Tokens expire after 1 year — re-run `account add` to rotate.

## Interactive wizard

`init` and `edit` open a five-tab wizard:

```
◆  ▸ plugins (3)    skills (2)    mcps (1)    settings    user-settings
│
│  Plugins to enable
│  ◼ ai-toolkit
│  ◼ feature-dev
│  ◻ frontend-design
│
│  ← → step · ↑↓ move · space toggle · enter finish · ctrl+c cancel
```

- `←` `→` switch tabs · `↑` `↓` move cursor · `space` toggle · `enter` finish · `ctrl+c` cancel.
- The `mcps` tab is reactive — it shows MCP servers from your `~/.claude.json` plus the `.mcp.json` of any plugins you marked in the `plugins` tab.
- The `settings` tab toggles `inherit-bundled` and `inherit-settings`.
  - `inherit-bundled` is an **all-or-nothing switch** wired to `claude --bare`. When off, you lose bundled skills (`/run`, `/verify`, ...) *and* every account-level MCP connector from your claude.ai session (`claude.ai Gmail`, `Google Drive`, `ClickUp`, ...). The Claude CLI offers no per-connector control. Detected account connectors are printed before the wizard and listed in the summary so you can see exactly what flips.
  - `inherit-settings` merges live `~/.claude/settings.json` keys (re-read every `run`).
- The `user-settings` tab lets you **freeze individual keys** from `~/.claude/settings.json` as a snapshot stored inline in `env.yaml`. Snapshotted keys override the live value, so changing your global settings won't affect them until you re-open `edit`. Anything not snapshotted still falls through to live (when `inherit-settings: true`) or is omitted. Each option previews the captured value; stale keys (no longer in the live file) keep their saved snapshot and can be un-toggled to drop.
- When editing an existing env, items that are currently persisted in the manifest carry an `● active` badge that stays visible even after you untoggle them — so you can tell "I'm removing something that was saved" apart from "this was never there".
- A previously-saved plugin/skill/mcp that no longer exists globally is still shown at the bottom of its tab with a `(missing globally)` hint, so it isn't silently dropped on save.

After finishing, you'll see a summary and a confirmation prompt; declining reopens the wizard with your selections preserved.
