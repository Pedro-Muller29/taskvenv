# claude-venv

Composable, scoped task-mode environments for Claude Code.

See [docs/adr/0001-foundational-architecture.md](docs/adr/0001-foundational-architecture.md) for the design rationale.

## Commands

```
claude-venv init <name>                Scaffold ~/.claude-venv/envs/<name>/env.yaml
claude-venv list                       List all envs
claude-venv show <name>                Print manifest and resolved skills/plugins/mcps
claude-venv run <name> [-- ...args]    Build the overlay and exec claude
                                         --dry-run  print resolved command without exec
claude-venv delete <name>              Remove env directory entirely
                                         -y, --yes  skip confirmation prompt
```
