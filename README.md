# claude-venv

Composable, scoped task-mode environments for Claude Code.

See [docs/adr/0001-foundational-architecture.md](docs/adr/0001-foundational-architecture.md) for the design rationale.

## Commands

```
claude-venv init <name>                Create env interactively via wizard
                                         --bare     skip the wizard, write a commented template
claude-venv edit [<name>]              Reopen the wizard to modify an existing env
claude-venv list                       List all envs
claude-venv activate <name>            Spawn a subshell with the env active
claude-venv show [<name>]              Print manifest and resolved skills/plugins/mcps
claude-venv run [<name>] [-- ...args]  Build the overlay and exec claude (the activate shim)
                                         --dry-run  print resolved command without exec
claude-venv install [<name>] -- <cmd>  Run an installer, harvest its skills into the env
claude-venv skill add [<name>] <id>    Add a skill to the env's local store
claude-venv skill remove [<name>] <id> Remove a local skill from the env
claude-venv skill list [<name>]        List the env's local skills
claude-venv delete [<name>]            Remove env directory entirely
                                         -y, --yes  skip confirmation prompt
claude-venv account add <name>         Register a Claude Max account (paste a setup-token)
claude-venv account list               List registered accounts
claude-venv account remove <name>      Remove an account (keychain + registry)
claude-venv account refresh <name>     Re-validate the stored token
```

The `<name>` argument is **optional** for every subcommand run from inside an
activated subshell — it defaults to `$CLAUDE_VENV` (the active env). Outside an
activated subshell it is required.

## Activate

`activate` is the primary workflow — like a Python venv, it spawns a child
`$SHELL` with the env "active" and drops you into the env directory:

```
$ claude-venv activate dev
(dev) $ claude                     # plain `claude` runs the dev overlay
(dev) $ claude-venv show           # no <env> needed — defaults to $CLAUDE_VENV
(dev) $ npx --yes @tech-leads-club/agent-skills install -s tlc-spec-driven -a claude-code
(dev) $ exit                       # leave the subshell
$
```

Inside the subshell:

- `$CLAUDE_VENV` is set to `dev`, and the prompt is prefixed with `(dev)`.
- A `claude` shim is first on `PATH`, so a bare `claude` transparently runs the
  env's overlay via `claude-venv run` — you don't have to type `run`.
- The cwd is the env directory, so a local installer that writes to
  `./.claude/skills/...` lands directly in the env (see [Install](#install)).
- The `<env>` argument is optional for every subcommand; it defaults to the
  active env.

Nesting is blocked: `exit` an active venv before activating another.

## Install

`install` runs **any** installer command in a sandboxed cwd + `HOME`, then
harvests whatever it dropped under `.claude/skills/*` into the env's local
skill store and registers it in the manifest:

```
$ claude-venv install dev -- npx --yes @tech-leads-club/agent-skills install -s tlc-spec-driven -a claude-code
```

Everything after `--` is the installer command, run verbatim. If the installer
drops nothing under `.claude/skills/`, `install` exits 0 without touching the
manifest.

The env can be named explicitly, or omitted inside an activated subshell:

```
$ claude-venv install dev -- npx ...        # explicit env
(dev) $ claude-venv install -- npx ...      # inside activate, defaults to $CLAUDE_VENV
```

Venv-local skills live under `<envdir>/.claude/skills/<id>` (unified with the
overlay). Manage them directly with `claude-venv skill add|remove|list`.

## Run (lower-level primitive)

`run` is the primitive that `activate`'s `claude` shim calls under the hood: it
builds the overlay and execs `claude` with the composed flags, exporting the
bound account token. Reach for it directly for **non-interactive / one-shot**
use — scripts, CI, or piping a prompt — where you don't want a persistent
subshell:

```
$ claude-venv run dev -- -p "summarize the diff"   # one-shot, no subshell
$ claude-venv run dev --dry-run                     # print resolved command, don't exec
```

Everything after `--` is forwarded to `claude`. Inside an activated subshell the
`<env>` argument is optional and a bare `claude` already routes through `run`.

## Accounts (multi-account Claude Max)

The Claude CLI keychain holds **one** OAuth token per macOS user — so it can only be signed into one account at a time. `claude-venv account` works around that by storing **long-lived tokens** (from `claude setup-token`) in the macOS keychain under a namespaced service (`claude-venv-token`) keyed by account name. Each venv can then bind to an account; `run` exports `CLAUDE_CODE_OAUTH_TOKEN` so the spawned `claude` uses that account instead of the global keychain.

```
$ claude setup-token                       # in a fresh terminal, browser OAuth
$ claude-venv account add work             # paste the token
$ claude-venv init my-work-env             # wizard asks which account to bind
$ claude-venv activate my-work-env         # subshell; bare `claude` uses the work token
```

Tokens never touch `env.yaml`. The manifest just references the account by name:

```yaml
auth:
  account: work
```

### Token handling

- **Storage backend** (chosen by platform at runtime, see `src/keychain/`):
  - **macOS** → `security` CLI under service `claude-venv-token`, account `<name>`. Built-in, no install. Brief argv exposure on writes (see below).
  - **Linux** → `secret-tool` (libsecret). Requires `libsecret-tools` (`apt install libsecret-tools` / `dnf install libsecret`) and a Secret Service daemon (GNOME Keyring or KWallet). Writes pipe the secret through stdin — no argv exposure.
  - **Windows** → not implemented; falls back to a clear error. Use WSL (gets the Linux backend) or follow up with an issue. `cmdkey` can't read secrets back, so a real solution needs PowerShell + CredentialManager or a native wincred binding.
- **Metadata**: `~/.claude-venv/accounts.json` (mode 600). Holds email, org, validation timestamps. The `env.yaml` only carries the account name.
- **Runtime delivery**: `run` passes the token to `claude` via an inherited pipe FD (`CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR=3`), not an env var — so the token does **not** appear in `/proc/<pid>/environ`, `ps auxe`, or hook environments for the lifetime of the session.
- **Known exposure (macOS only, small)**: `security add-generic-password -w <token>` briefly passes the token as an argv during `account add`. The window is milliseconds, but a same-user concurrent `ps -ef` could catch it. Closing this requires a native Security.framework binding; not done yet. Linux is unaffected (libsecret reads from stdin).

### Limitations

- Long-lived tokens are "inference-only" — Remote Control needs `claude auth login`.
- Tokens expire after 1 year — re-run `account add` to rotate.
- Account-level MCP connectors (`claude.ai Gmail`, etc.) and bundled-skill availability under token auth haven't been exhaustively tested; behavior may differ from a normal OAuth session.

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
