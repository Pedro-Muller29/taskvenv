# Installation

## Requirements

- **Node.js ≥ 20**
- **Claude Code** (`claude`) on your `PATH`
- **macOS or Linux.** Windows isn't supported directly — use WSL, which gets the
  Linux backend.

## Install

::: code-group

```sh [npm]
npm install -g taskvenv
```

```sh [pnpm]
pnpm add -g taskvenv
```

```sh [from source]
git clone https://github.com/pedromezacasamuller/taskvenv
cd taskvenv
npm install
npm run build
npm link
```

:::

Verify:

```sh
taskvenv --help
```

## Linux: keychain dependency

Account support stores tokens via **libsecret**. On Linux you need
`secret-tool` and a running Secret Service daemon (GNOME Keyring or KWallet):

::: code-group

```sh [Debian/Ubuntu]
sudo apt install libsecret-tools
```

```sh [Fedora/RHEL]
sudo dnf install libsecret
```

```sh [Arch]
sudo pacman -S libsecret
```

:::

macOS uses the built-in `security` CLI — nothing to install. See
[Keychain backends](/reference/keychain) for the details and the known
trade-offs.

## Where things live

| Path | What |
| --- | --- |
| `~/.taskvenv/envs/<name>/env.yaml` | the env [manifest](/reference/manifest) |
| `~/.taskvenv/envs/<name>/.claude/` | the built [overlay](/reference/overlay) (`CLAUDE_CONFIG_DIR`) |
| `~/.taskvenv/accounts.json` | account metadata (mode `600`, no tokens) |
| OS keychain | the long-lived account tokens |

::: tip Upgrading from claude-venv
If you used the `claude-venv` prototype, the first `taskvenv` command migrates
`~/.claude-venv` → `~/.taskvenv` automatically, and account tokens migrate from
the old keychain service the first time they're read. No manual steps.
:::

Next → [Quickstart](/guide/quickstart)
