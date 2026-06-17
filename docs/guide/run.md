# Run (one-shot)

`run` is the primitive that `activate`'s `claude` shim calls under the hood: it
builds the [overlay](/reference/overlay) and execs `claude` with the composed
flags, exporting the bound account token.

Reach for it directly for **non-interactive / one-shot** use — scripts, CI, or
piping a prompt — where you don't want a persistent subshell.

```sh
taskvenv run dev -- -p "summarize the diff"   # one-shot, no subshell
taskvenv run dev --dry-run                     # print resolved command, don't exec
```

Everything after `--` is forwarded verbatim to `claude`.

## `--dry-run`

`--dry-run` resolves the env, builds the overlay, and prints the exact `claude`
invocation and overlay contents **without exec'ing** — useful for debugging what
an env will actually do:

```sh
taskvenv run dev --dry-run
```

## Inside an activated subshell

A bare `claude` already routes through `run`, and the `<env>` argument is
optional:

```sh
(dev) $ claude -p "explain this stack trace"   # == taskvenv run dev -- -p "..."
```

## `run` vs `activate`

| | `run` | `activate` |
| --- | --- | --- |
| Shape | one exec, no shell | persistent subshell |
| Use for | scripts, CI, piping | interactive sessions |
| Prompt decoration | no | yes — `(env)` |
| `claude` shim on PATH | n/a | yes |
| Mutates shell state | no | only inside the child shell |

Both build the same overlay and bind the same account.
