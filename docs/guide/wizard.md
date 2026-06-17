# The interactive wizard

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

`←` `→` switch tabs · `↑` `↓` move the cursor · `space` toggle · `enter` finish ·
`ctrl+c` cancel.

## The tabs

### plugins / skills / mcps

Pick the items this env exposes. A few behaviors worth knowing:

- The **`mcps` tab is reactive** — it lists MCP servers from your `~/.claude.json`
  **plus** the `.mcp.json` of any plugins you marked in the `plugins` tab.
- `skills:` covers **standalone** skills in `~/.claude/skills/`. Plugin-namespaced
  skills (e.g. `feature-dev:feature-dev`) ride along automatically when their
  plugin is enabled.

### settings

Toggles two inheritance switches:

- **`inherit-bundled`** is an **all-or-nothing** switch wired to `claude --bare`.
  When off, you lose bundled skills (`/run`, `/verify`, …) **and** every
  account-level MCP connector from your claude.ai session (`claude.ai Gmail`,
  `Google Drive`, `ClickUp`, …). The Claude CLI offers no per-connector control —
  detected connectors are printed before the wizard and in the summary so you see
  exactly what flips.
- **`inherit-settings`** merges live `~/.claude/settings.json` keys (re-read on
  every `run`).

### user-settings

Lets you **freeze individual keys** from `~/.claude/settings.json` as a snapshot
stored inline in `env.yaml`. Snapshotted keys override the live value, so changing
your global settings won't affect them until you re-open `edit`. Each option
previews the captured value; stale keys (no longer in the live file) keep their
saved snapshot and can be un-toggled to drop.

## Editing vs creating

When editing an existing env:

- Items currently persisted in the manifest carry an **`● active`** badge that
  stays visible even after you untoggle them — so "I'm removing something saved"
  reads differently from "this was never there".
- A previously-saved plugin/skill/mcp that **no longer exists globally** still
  shows at the bottom of its tab with a `(missing globally)` hint, so it isn't
  silently dropped on save.

After finishing you'll see a summary and a confirmation prompt; declining
reopens the wizard with your selections preserved.
