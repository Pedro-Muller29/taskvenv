# Quickstart

This walks through creating an env, activating it, and running Claude inside it.

## 1. Create an env

```sh
taskvenv init dev
```

This opens the [wizard](/guide/wizard) — pick the plugins, skills, and MCP
servers this env should expose, optionally bind a [account](/guide/accounts),
then confirm. Prefer to hand-write the manifest? Skip the wizard:

```sh
taskvenv init dev --bare      # writes a commented env.yaml template
```

## 2. Inspect what resolved

```sh
taskvenv show dev
```

`show` prints the manifest and the **resolved** skills / plugins / MCPs — marking
each as local, global, or missing — so you can see exactly what the session will
load before you launch it.

## 3. Activate

```sh
taskvenv activate dev
```

You're now in a subshell with the env active:

```sh
(dev) $ claude                # bare `claude` runs the dev overlay
(dev) $ taskvenv show         # no <env> needed — defaults to $TASKVENV
(dev) $ exit                  # leave the subshell
$
```

Inside the subshell the `<env>` argument is **optional** for every subcommand —
it defaults to `$TASKVENV`, the active env. See [Activate](/guide/activate).

## 4. (Or) one-shot, no subshell

For scripts and CI, skip activation and use [`run`](/guide/run):

```sh
taskvenv run dev -- -p "summarize the staged diff"
```

Everything after `--` is forwarded straight to `claude`.

## Cheat sheet

```sh
taskvenv list                 # all envs
taskvenv edit dev             # reopen the wizard
taskvenv skill list dev       # local vs global skills in the env
taskvenv delete dev           # remove the env directory
```

Full command list → [CLI reference](/reference/cli)
