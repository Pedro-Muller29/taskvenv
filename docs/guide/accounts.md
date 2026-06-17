# Accounts (multi-account Claude Max)

The Claude CLI keychain holds **one** OAuth token per OS user — so it can only be
signed into one account at a time. `taskvenv account` works around that by
storing **long-lived tokens** (from `claude setup-token`) in the OS keychain
under a namespaced service, keyed by account name. Each venv can then bind to an
account; `run` makes the spawned `claude` use that account instead of the global
keychain.

## Setup

```sh
$ claude setup-token                       # in a fresh terminal, browser OAuth
$ taskvenv account add work                # paste the token
$ taskvenv init my-work-env                # wizard asks which account to bind
$ taskvenv activate my-work-env            # subshell; bare `claude` uses the work token
```

## Commands

```sh
taskvenv account add <name>       # register an account (paste a setup-token)
taskvenv account list             # list registered accounts
taskvenv account remove <name>    # remove (keychain + registry)
taskvenv account refresh <name>   # re-validate the stored token
```

## Binding a venv

Tokens never touch `env.yaml`. The manifest just references the account by name:

```yaml
auth:
  account: work
```

## How tokens are handled

- **Storage backend** is chosen by platform — macOS `security`, Linux libsecret.
  See [Keychain backends](/reference/keychain) for specifics and trade-offs.
- **Metadata** lives in `~/.taskvenv/accounts.json` (mode `600`): email, org,
  validation timestamps. The token itself is never written there.
- **Runtime delivery:** `run` passes the token to `claude` via an inherited pipe
  **file descriptor** (`CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR=3`), **not** an
  env var — so the token does not appear in `/proc/<pid>/environ`, `ps auxe`, or
  hook environments for the session's lifetime.

::: warning Known exposure (macOS only, small)
`security add-generic-password -w <token>` briefly passes the token as an argv
during `account add`. The window is milliseconds, but a same-user concurrent
`ps -ef` could catch it. Closing this needs a native Security.framework binding;
not done yet. Linux is unaffected — libsecret reads the secret from stdin.
:::

## Limitations

- Long-lived tokens are **inference-only** — Remote Control needs
  `claude auth login`.
- Tokens **expire after 1 year** — re-run `account add` to rotate.
- Account-level MCP connectors (`claude.ai Gmail`, etc.) and bundled-skill
  availability under token auth haven't been exhaustively tested; behavior may
  differ from a normal OAuth session.
