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
```

## Interactive wizard

`init` and `edit` open a four-tab wizard:

```
◆  ▸ plugins (3)    skills (2)    mcps (1)    settings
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
  - `inherit-settings` merges `~/.claude/settings.json` (theme, keybindings, permissions).
- When editing an existing env, items that are currently persisted in the manifest carry an `● active` badge that stays visible even after you untoggle them — so you can tell "I'm removing something that was saved" apart from "this was never there".
- A previously-saved plugin/skill/mcp that no longer exists globally is still shown at the bottom of its tab with a `(missing globally)` hint, so it isn't silently dropped on save.

After finishing, you'll see a summary and a confirmation prompt; declining reopens the wizard with your selections preserved.
