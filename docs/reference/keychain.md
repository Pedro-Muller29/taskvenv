# Keychain backends

Account tokens are stored through a **platform adapter** (`src/keychain/`). The
backend is chosen at runtime by OS. All tokens live under a namespaced service
(`taskvenv-token`) keyed by account name — never in `env.yaml` or
`accounts.json`.

## macOS — `security`

Uses the built-in `security` CLI under service `taskvenv-token`, account
`<name>`. No install needed.

::: warning Brief argv exposure on write
`security add-generic-password -w <token>` passes the token as an argv for a few
milliseconds during `account add`. A same-user concurrent `ps -ef` could
theoretically catch it. Closing this requires a native Security.framework
binding. Reads and runtime delivery are unaffected.
:::

## Linux — libsecret (`secret-tool`)

Uses `secret-tool` (libsecret). Requires the `libsecret-tools` package **and** a
running Secret Service daemon (GNOME Keyring or KWallet):

```sh
apt install libsecret-tools     # Debian/Ubuntu
dnf install libsecret           # Fedora/RHEL
pacman -S libsecret             # Arch
```

Writes pipe the secret through **stdin** — no argv exposure. Headless servers
without a Secret Service daemon won't work; this is flagged at use time.

## Windows — not implemented

Falls back to a clear error. Use **WSL** (which gets the Linux backend). A native
solution would need PowerShell + CredentialManager or a wincred binding —
`cmdkey` can't read secrets back.

## Runtime delivery

However it's stored, the token reaches `claude` the same way: via an inherited
pipe **file descriptor** (`CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR=3`), not an
environment variable. So it never shows up in `/proc/<pid>/environ`, `ps auxe`,
or hook environments. See [Accounts](/guide/accounts).

## Migrating from claude-venv

Tokens stored by the `claude-venv` prototype lived under the service
`claude-venv-token`. The first time taskvenv reads an account's token it falls
back to that legacy service, copies the secret to `taskvenv-token`, and removes
the old entry — a one-time, self-healing migration. Nothing to run by hand.
