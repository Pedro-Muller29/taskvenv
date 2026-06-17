# CLI reference

```
taskvenv init <name>                Create env interactively via wizard
                                      --bare     skip the wizard, write a commented template
taskvenv edit [<name>]              Reopen the wizard to modify an existing env
taskvenv list                       List all envs
taskvenv activate <name>            Spawn a subshell with the env active
taskvenv show [<name>]              Print manifest and resolved skills/plugins/mcps
taskvenv run [<name>] [-- ...args]  Build the overlay and exec claude (the activate shim)
                                      --dry-run  print resolved command without exec
taskvenv install [<name>] -- <cmd>  Run an installer, harvest its skills into the env
taskvenv skill add [<name>] <id>    Add a skill to the env's local store
taskvenv skill remove [<name>] <id> Remove a local skill from the env
taskvenv skill list [<name>]        List the env's local skills
taskvenv delete [<name>]            Remove env directory entirely
                                      -y, --yes  skip confirmation prompt
taskvenv account add <name>         Register a Claude Max account (paste a setup-token)
taskvenv account list               List registered accounts
taskvenv account remove <name>      Remove an account (keychain + registry)
taskvenv account refresh <name>     Re-validate the stored token
```

::: tip The optional `<env>` argument
The `<name>` / `<env>` argument is **optional** for every subcommand run from
inside an [activated subshell](/guide/activate) — it defaults to `$TASKVENV`,
the active env. Outside an activated subshell it is required.
:::

## Lifecycle

### `init <name>`

Scaffolds a new env manifest at `~/.taskvenv/envs/<name>/env.yaml` and opens the
[wizard](/guide/wizard).

- `--bare` — skip the wizard and write a commented template you edit by hand.

### `edit [name]`

Reopens the wizard against an existing env, pre-selecting what's saved.

### `list`

Lists all envs under `~/.taskvenv/envs/`.

### `show [name]`

Prints the manifest and the **resolved** skills / plugins / MCPs, marking each as
local, global, or missing. Unresolved references are flagged — a `run` would
abort on them.

### `delete [name]`

Removes the env directory entirely. `-y` / `--yes` skips the confirmation prompt.

## Running

### `activate <name>`

Spawns a subshell with the env active. → [Activate](/guide/activate)

### `run [name] [-- ...args]`

Builds the overlay and execs `claude`. Everything after `--` is forwarded to
`claude`. `--dry-run` prints the resolved command and overlay without exec'ing.
→ [Run](/guide/run)

## Skills

### `install [env] -- <cmd...>`

Runs an installer in a sandboxed cwd + `HOME` and harvests its skills into the
env. → [Install & skills](/guide/install-and-skills)

### `skill add | remove | list [env] ...`

Manage the env's **local** skill store directly.

## Accounts

### `account add | list | remove | refresh <name>`

Manage Claude Max accounts whose long-lived tokens live in the OS keychain.
→ [Accounts](/guide/accounts)
