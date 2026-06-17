# Activate

`activate` is the primary workflow — like a Python venv, it spawns a child
`$SHELL` with the env "active" and drops you into the env directory.

```sh
$ taskvenv activate dev
(dev) $ claude                     # plain `claude` runs the dev overlay
(dev) $ taskvenv show              # no <env> needed — defaults to $TASKVENV
(dev) $ npx --yes @tech-leads-club/agent-skills install -s tlc-spec-driven -a claude-code
(dev) $ exit                       # leave the subshell
$
```

## What the subshell gives you

- **`$TASKVENV`** is set to the env name, and the prompt is prefixed with
  `(dev)` (bash, zsh, and fish prompts are decorated; other shells just get the
  variable).
- A **`claude` shim is first on `PATH`**, so a bare `claude` transparently runs
  the env's overlay via `taskvenv run` — you don't type `run`.
- The **cwd is the env directory**, so a local installer that writes to
  `./.claude/skills/...` lands directly in the env (see
  [Install & skills](/guide/install-and-skills)).
- The **`<env>` argument is optional** for every subcommand — it defaults to the
  active env.

## The optional `<env>` argument

This is the convenience that makes activated subshells feel native:

```sh
$ taskvenv show dev          # outside a subshell — <env> required
(dev) $ taskvenv show        # inside — defaults to $TASKVENV
```

Outside an activated subshell, `<env>` is required for every subcommand.

## Nesting is blocked

You can't stack envs. `exit` the active one before activating another:

```sh
(dev) $ taskvenv activate other
Error: Already activated as "dev". Run "exit" first, then activate "other".
```

::: info How the prompt is decorated
taskvenv generates a throwaway rc file (bash `--rcfile`, zsh via a temp
`ZDOTDIR`) that sources your real config and then prefixes the prompt. The temp
files are cleaned up when the subshell exits. Nothing in your real dotfiles is
touched.
:::

## When to reach for `run` instead

`activate` is for interactive sessions. For **one-shot / non-interactive** use —
scripts, CI, piping a prompt — use [`run`](/guide/run) directly, which execs a
single `claude` without a persistent subshell.
