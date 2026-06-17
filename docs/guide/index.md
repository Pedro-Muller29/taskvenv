# Introduction

**taskvenv** gives Claude Code composable, scoped, *task-mode* environments —
analogous to a Python virtualenv, but the thing it isolates is the set of
**skills, plugins, MCP servers, settings, and account** visible in a given
session.

## The problem

Your global `~/.claude/` is a junk drawer. Over time it accumulates skills,
plugins, and MCP connectors from every domain you've ever touched — video
editing, marketing, a dozen side projects. The catch: **every active item costs
context tokens and process resources on every session**, whether the current
task needs it or not. A marketing connector loaded during a kernel-debugging
session is pure overhead.

## The reframe

Existing "profile switchers" for Claude Code treat a profile as an **identity**
— *work* vs *personal* — and swap your whole configuration. taskvenv treats an
environment as a **task mode**: a lightweight, throwaway overlay you activate for
one job ("the video-editing venv", "the marketing venv") and discard.

An env is a **filter over your global registry**, not a snapshot of it. You name
the skills/plugins/MCPs a task needs; everything else simply never loads.

> See [Why taskvenv](/concepts/why) for the full rationale and how it compares to
> prior art, and [The isolation model](/concepts/isolation) for the mechanics.

## What you get

- **`activate`** — the primary workflow. Spawns a subshell with the env active:
  a `(name)` prompt, a `claude` shim on `PATH`, and the env directory as cwd.
- **`run`** — the lower-level primitive for one-shot / non-interactive use
  (scripts, CI, piping a prompt).
- **Per-venv accounts** — bind an env to a Claude Max account; tokens stay in the
  OS keychain.
- **Sandboxed `install`** — run any skill installer in a sandbox and harvest what
  it produces into the env.
- **An interactive wizard** — `init` / `edit` open a five-tab picker.

## Status

taskvenv is `v0.1.0` and macOS / Linux only (Windows via WSL). It was originally
prototyped under the name `claude-venv`; the architecture is recorded in
[ADR 0001](/adr/0001-foundational-architecture).

Ready? → [Installation](/guide/installation)
