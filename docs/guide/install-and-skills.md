# Install & skills

An env's skills come from two places: **global** skills symlinked in from
`~/.claude/skills/`, and **venv-local** skills that live inside the env. This
page covers the local ones — adding them directly, and harvesting them from
arbitrary installers.

## Local skills

Venv-local skills live under `<envdir>/.claude/skills/<id>` — unified with the
[overlay](/reference/overlay), so they're just there when the env runs. Manage
them directly:

```sh
taskvenv skill add dev <path-or-id>   # copy a skill into the env
taskvenv skill remove dev <id>        # delete the local copy + deregister
taskvenv skill list dev               # local vs global vs missing
```

`skill add` accepts either a **path** to a skill directory or the **id** of a
skill already in `~/.claude/skills/` (it deep-copies, so the env owns its copy).

## `install` — harvest from any installer

Many skills ship as installer commands (`npx some-pkg install ...`) that write
into `.claude/skills/`. `install` runs **any** such command in a sandboxed cwd +
`HOME`, then harvests whatever it dropped under `.claude/skills/*` into the env's
local store and registers it in the manifest:

```sh
taskvenv install dev -- npx --yes @tech-leads-club/agent-skills install -s tlc-spec-driven -a claude-code
```

Everything after `--` is the installer command, run verbatim. If the installer
drops nothing under `.claude/skills/`, `install` exits `0` without touching the
manifest.

### Inside an activated subshell

The env can be named explicitly, or omitted inside an activated subshell:

```sh
$ taskvenv install dev -- npx ...        # explicit env
(dev) $ taskvenv install -- npx ...      # defaults to $TASKVENV
```

::: info Why a sandbox?
Installers are arbitrary code and often scribble into `$HOME` (caches, configs,
global skill dirs). `install` gives them a throwaway cwd **and** `HOME` so they
can't pollute your real environment, then lifts only the skills they produced.
:::

::: tip Two ways in, same place
Because an activated subshell's cwd **is** the env directory, an installer you
run there that writes to `./.claude/skills/...` also lands in the env directly —
no `taskvenv install` wrapper needed. Use `install` when you want the sandbox; run
the installer inline when you trust it.
:::
