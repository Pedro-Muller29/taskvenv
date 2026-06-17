# Design & rationale

taskvenv has real research and an architecture decision record behind it. This
section collects the background.

## Architecture decision record

- **[ADR 0001 — Foundational architecture](/adr/0001-foundational-architecture)** —
  the pinned design: overlay model, `run` as the primitive with `activate` as
  sugar, manifest format, and the trade-offs that were weighed.

## Prior art & feasibility

Before building, the space was surveyed: the existing Claude Code "profile
switchers", the documented isolation primitives, and what gap a task-mode venv
actually fills. The short version lives in [Why taskvenv](/concepts/why) and
[The isolation model](/concepts/isolation); the full reports are in the repo:

- [`research/BENCHMARKS.md`](https://github.com/pedromezacasamuller/taskvenv/blob/main/research/BENCHMARKS.md)
  — feasibility & prior-art report (the comparison table, the documented
  primitives, open questions).
- [`research/VSCODE_EXTENSION.md`](https://github.com/pedromezacasamuller/taskvenv/blob/main/research/VSCODE_EXTENSION.md)
  — notes toward a future VS Code surface.

## Naming

taskvenv was prototyped under the name **`claude-venv`**. The name moved to
`taskvenv` to (a) avoid colliding with an unrelated, similarly-named project and
(b) lead with the actual idea — *task-mode environments*, not "a Claude thing".
Historical references to `claude-venv` in commit history and the ADR are the same
project. Existing installs migrate automatically; see
[Installation](/guide/installation#where-things-live).

## Roadmap notes

- Windows support (currently WSL-only).
- A VS Code surface (see the research note above); JetBrains is deferred.
- Verifying account-level connector and bundled-skill behavior under token auth.
