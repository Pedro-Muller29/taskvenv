# Tasks — Env activation + install

Ordem topológica respeita dependências. `[P]` = paralelizável com a task anterior.

---

## T1 — Refactor de paths e adição de envBinDir

**What**: Mudar `envLocalSkillsDir` pra apontar pra `<envdir>/.claude/skills/`. Adicionar `envBinDir(name) → <envdir>/bin/`. Manter `envLocalSkillDir(name, id)` como join consistente.

**Where**: [src/paths.ts](../../../src/paths.ts)

**Reuses**: `envDir`, `envOverlayDir`

**Done when**:
- `envLocalSkillsDir(name) === join(envOverlayDir(name), "skills")`
- `envBinDir(name) === join(envDir(name), "bin")` adicionado
- Build TypeScript passa (`npm run build`)

**Tests**: smoke test indireto via T2/T3 (paths são triviais; testes dedicados não justificam)

**Depends on**: —

---

## T2 — Migração lazy de storage layout

**What**: Adicionar `migrateSkillsLayout(envName)` que detecta `<envdir>/skills/` legado e move conteúdo pra `<envdir>/.claude/skills/`. Idempotente (no-op se já migrado ou se não há legado). Symlinks no legado são ignorados com warning.

**Where**: `src/migrate.ts` (novo, ~30 linhas)

**Reuses**: `envDir`, `envLocalSkillsDir` (T1)

**Done when**:
- Função exportada e idempotente
- Smoke test: criar dir legado, chamar `migrate`, verificar movido + dir antiga removida se vazia

**Tests**: bash smoke (criar `<envdir>/skills/foo/` num tmpHOME, chamar via wrapper que invoque a função, verificar `<envdir>/.claude/skills/foo/` apareceu)

**Depends on**: T1

---

## T3 — `resolveSkill` usa lstat pra distinguir real dir de symlink

**What**: Substituir `statSync(path).isDirectory()` por uma função `isRealDir(path)` baseada em `lstatSync` no caminho local. Symlink → não é "local". `listAvailableSkills` aplica o mesmo critério.

**Where**: [src/resolver.ts](../../../src/resolver.ts)

**Reuses**: imports existentes

**Done when**:
- `resolveSkill(id, envName)` retorna `source: "local"` só se `<envdir>/.claude/skills/<id>` é dir real
- Se é symlink, retorna `source: "global"` (e usa o path global)
- `listAvailableSkills(envName)` ignora symlinks na contagem de locais
- TS build passa

**Tests**:
- Criar dir real → resolveSkill retorna local
- Substituir por symlink → retorna global
- Bash smoke usando o CLI

**Depends on**: T1

---

## T4 — Refactor `buildOverlay`: sync granular + purge orphans

**What**: Remover `rmSync(overlayDir, { recursive: true, force: true })`. Substituir por:
- `mkdirSync(overlayDir, { recursive: true })`
- Reescrever `settings.json` e `.claude.json` (overwrite OK)
- **Purge orphans** (STO-002/006): pra cada entrada em `<.claude/skills/>`, se id não está em `manifest.skills`, hard delete (real dir ou symlink)
- Sync granular do `skills/`: pra cada skill resolvido, se `source === "local"` deixar alone, se `source === "global"` refrescar symlink

**Where**: [src/overlay.ts](../../../src/overlay.ts)

**Reuses**: `resolveSkill` (T3), `envLocalSkillsDir` (T1)

**Done when**:
- Build passa
- Smoke: criar dir real em `<envdir>/.claude/skills/foo` com id NÃO em manifest → após `run`, dir foi deletado
- Smoke: id em manifest com dir real → preservado
- Smoke: id em manifest sem dir, global existe → symlink criado
- Symlink obsoleto (global removido do manifest): hard deletado

**Tests**: bash smoke (script multi-step)

**Depends on**: T1, T3

---

## T4b — Wizard hard delete on deselect (STO-005)

**What**: Em `editCommand` (e `initCommand` se aplicável), após receber o `ManifestInput` do wizard, computar diff `removedIds = current.skills.filter(id => !updated.skills.includes(id))` e fazer `rmSync(envLocalSkillDir(name, id), { recursive: true, force: true })` pra cada um. Idempotente.

**Where**: [src/commands/edit.ts](../../../src/commands/edit.ts), eventualmente [src/commands/init.ts](../../../src/commands/init.ts)

**Reuses**: `envLocalSkillDir` (T1), pattern já aplicado em `skill remove`

**Done when**:
- Smoke: criar venv, `skill add foo`, abrir wizard (`edit`), deselect foo, salvar → dir foo apagado do disco
- Smoke: deselect de id global-only (sem cópia local) → no-op silencioso, sem erro

**Tests**: bash smoke

**Depends on**: T1

---

## T5 — Adaptar `commands/skill.ts` pro novo layout e arg opcional

**What**:
- Adicionar resolução de `<env>`: se argumento omitido, usar `process.env.CLAUDE_VENV`. Erro se nenhum dos dois.
- Confirmar que `skillAddCommand`/`skillRemoveCommand` operam no novo path (deve ser transparente já que usam `envLocalSkillDir`).
- `skillListCommand` lista entradas em `<envdir>/.claude/skills/` distinguindo dir real (local) de symlink (global, refletido) de "id manifestado mas ausente" (missing).
- Chamar `migrateSkillsLayout(envName)` no entry de cada subcomando antes de operar.

**Where**: [src/commands/skill.ts](../../../src/commands/skill.ts), [src/cli.ts](../../../src/cli.ts) (assinatura dos comandos)

**Reuses**: T1, T2, T3

**Done when**:
- `claude-venv skill add foo /path/to/x` funciona sem `<env>` se `$CLAUDE_VENV` setado
- `claude-venv skill list` (sem env) idem
- Erro claro se `<env>` omitido e `$CLAUDE_VENV` vazio
- Smoke do add → list → remove fluindo end-to-end no novo path

**Tests**: bash smoke completo (manter o teste existente do skill.ts, adaptar pra novo path)

**Depends on**: T1, T2, T3

---

## T6 — Criar `src/shim.ts` com `ensureShim`

**What**: Função `ensureShim(envName)` que escreve `<envdir>/bin/claude` com conteúdo:
```sh
#!/bin/sh
exec claude-venv run "$CLAUDE_VENV" "$@"
```
Modo 0755. Idempotente (checa conteúdo antes de regravar).

**Where**: `src/shim.ts` (novo, ~30 linhas)

**Reuses**: `envBinDir` (T1)

**Done when**:
- Função exportada
- Smoke: chamar duas vezes consecutivas; arquivo existe, modo 755, conteúdo correto
- Modo é setado mesmo em refile

**Tests**: bash smoke

**Depends on**: T1

---

## T7 — Implementar `claude-venv activate <name>`

**What**: Novo comando. Spawn shell detectado via `$SHELL` como child:
- **ACT-006**: se `$CLAUDE_VENV` já setado, abortar com erro pedindo `exit` primeiro
- Validar manifest existe e stdin é TTY
- Build do overlay antes de spawn (`buildOverlay(manifest)`)
- `ensureShim(name)` antes de spawn (T6)
- **ACT-007**: se `manifest.auth.account`, puxa token do keychain uma vez, exporta `CLAUDE_CODE_OAUTH_TOKEN` no env. Strip de `CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR`
- **ACT-008**: detecta shell via basename de `$SHELL`. Pra bash/zsh/fish, monta invocação com PS1 prefix via rc temporário (`--rcfile <tmp>` / `ZDOTDIR=<tmp>` / `--init-command`). Pra outros, spawn sem prefix. Sempre exporta `CLAUDE_VENV` e `VIRTUAL_ENV=<envdir>`
- `cwd = envDir(name)`, `PATH = <envdir>/bin:<old>`
- Stdio inherit, propaga exit code, cleanup do rc temp em finally

**Where**: `src/commands/activate.ts` (novo, ~80 linhas), [src/cli.ts](../../../src/cli.ts) (registrar)

**Reuses**: `loadManifest`, `buildOverlay`, `ensureShim` (T6), paths

**Done when**:
- `claude-venv activate myenv` abre subshell
- Dentro: `echo $CLAUDE_VENV` → `myenv`
- Dentro: `which claude` → `<envdir>/bin/claude`
- Dentro: `claude --version` resolve via shim
- `exit` retorna ao shell original
- Aninhamento bloqueado com erro claro

**Tests**: bash smoke usando `expect` ou heredoc de comandos pro subshell:
```bash
HOME=$TMP $CLI activate demo <<'EOF'
echo "CLAUDE_VENV=$CLAUDE_VENV"
which claude
exit
EOF
```

**Depends on**: T6, T4

---

## T8 — Implementar `claude-venv install [<env>] -- <cmd...>`

**What**: Novo comando que recebe `<env>` (opcional, default `$CLAUDE_VENV`) e `<cmd...>` após `--`. Mecânica:
- mkdtemp pra tmpdir e tmpHOME
- Spawn `cmd[0]` com `cmd[1..]` args, `cwd=tmpdir`, `env={..., HOME: tmpHOME}`, strip de `CLAUDE_VENV` e `CLAUDE_CODE_OAUTH_TOKEN*`, stdio inherit
- Aguarda exit; se ≠0, abort
- Harvest de `<tmpdir>/.claude/skills/*` e `<tmpHOME>/.claude/skills/*` (deep copy com dereference) pra `<envdir>/.claude/skills/<id>/` (sobrescreve idempotente)
- Se nada importado → erro descritivo (com dica sobre prompts interativos / paths não-padrão)
- Atualiza manifest acrescentando ids novos em `manifest.skills` (sorted, unique)
- Lista no stdout o que foi importado
- Cleanup do tmp (em finally)

**Where**: `src/commands/install.ts` (novo, ~120 linhas), [src/cli.ts](../../../src/cli.ts) (registrar com `--` separator)

**Reuses**: `loadManifest`, `renderManifest`, paths, migração T2

**Done when**:
- `claude-venv install demo -- sh -c 'mkdir -p .claude/skills/fake && echo hi > .claude/skills/fake/SKILL.md'` instala "fake" no demo
- `claude-venv install demo -- sh -c 'exit 1'` aborta sem mexer no manifest
- `claude-venv install demo -- sh -c 'true'` (nada drop, exit 0) → exit 0 silencioso, manifest intacto (INST-004)
- Smoke real (opcional): `claude-venv install demo -- npx --yes @tech-leads-club/agent-skills install -s tlc-spec-driven -a claude-code`
- Manifest contém ids importados, em ordem
- Tmpdirs limpos mesmo em falha

**Tests**: bash smoke com installer fake (`sh -c '...'`) cobre o golden path sem dependência de rede

**Depends on**: T2

---

## T9a — `run` ganha trust-env path (ACT-007)

**What**: Em `src/commands/run.ts`, detectar "estou sendo chamado de dentro de uma activate":
- Se `process.env.CLAUDE_VENV === name` E `process.env.CLAUDE_CODE_OAUTH_TOKEN` setado e não-vazio → pular keychain, pular FD3, NÃO deletar `CLAUDE_CODE_OAUTH_TOKEN` do env (deixa propagar).
- Caso contrário (chamada direta `claude-venv run X` sem activate ativa) → comportamento atual (keychain + FD3).

**Where**: [src/commands/run.ts](../../../src/commands/run.ts) (mudança ~10 linhas em `runCommand`)

**Reuses**: `loadAccounts`, `getToken`, `AccountError` (preserva imports)

**Done when**:
- Quando `CLAUDE_VENV=X` e `CLAUDE_CODE_OAUTH_TOKEN=...` setados, `run X` exec claude com env herdado e stdio inherit (sem `["inherit","inherit","inherit","pipe"]`)
- Quando ausentes, comportamento idêntico ao atual
- Smoke: testar caminho direto (sem activate) ainda funciona

**Tests**: bash smoke

**Depends on**: nada novo (pode rodar antes de T7 se necessário, mas faz mais sentido junto)

---

## T9 — Tornar `<env>` opcional nos demais comandos

**What**: Em `show`, `edit`, `delete`, `run`, aceitar `<env>` opcional; default = `process.env.CLAUDE_VENV`. Erro claro se nem arg nem var setados. Manter `<env>` explícito como override.

**Where**: [src/commands/show.ts](../../../src/commands/show.ts), [edit.ts](../../../src/commands/edit.ts), [delete.ts](../../../src/commands/delete.ts), [run.ts](../../../src/commands/run.ts), [cli.ts](../../../src/cli.ts) (assinaturas commander)

**Reuses**: pattern já estabelecido em T5

**Done when**:
- Cada comando funciona sem `<env>` quando `$CLAUDE_VENV` setado
- Cada comando ainda funciona com `<env>` explícito
- Erro claro quando nenhum dos dois

**Tests**: smoke por comando em subshell ativado

**Depends on**: T7 (subshell precisa existir pra testar end-to-end)

---

## T10 — Atualizar README e ADR

**What**:
- README: substituir referências a `claude-venv run <name> ...` por exemplos com `activate`. Documentar `install`. Documentar que `<env>` é opcional dentro do subshell.
- ADR-0001: adicionar superseding note no topo:
> **Update 2026-05-30**: O `activate`/`deactivate` direnv-style foi descartado em favor de subshell-spawn. Detalhes em [.specs/features/env-activation-and-skill-install/](../../.specs/features/env-activation-and-skill-install/).

**Where**: [README.md](../../../README.md), [docs/adr/0001-foundational-architecture.md](../../../docs/adr/0001-foundational-architecture.md)

**Reuses**: —

**Done when**:
- README descreve fluxo novo com exemplos copy-paste
- ADR tem nota visível no topo apontando pra spec

**Tests**: revisão visual

**Depends on**: T7, T8, T9

---

## T11 — Smoke test end-to-end

**What**: Script que valida todo o fluxo num tmpHOME:
1. `init demo --bare`
2. `activate demo` (via heredoc pro subshell)
3. Dentro: `echo $CLAUDE_VENV`, `which claude`, `skill list`, `exit`
4. `install demo -- sh -c 'mkdir -p .claude/skills/fake && echo > .claude/skills/fake/SKILL.md'`
5. `show demo` (verifica fake listado como local)
6. `skill remove fake` (sem `<env>` se via subshell, ou explícito)
7. `delete demo --yes`

**Where**: pode ser bash inline ou script em `scripts/smoke.sh` (decisão do executor)

**Done when**: script roda end-to-end sem erro, exit 0

**Depends on**: T1–T10

---

## Resumo de execução

Ordem:

```
T1 ─► T2 ─► T3 ─► T4 ─► T4b ─► T5 ─► T6 ─► T7 ─► T8 ─► T9a ─► T9 ─► T10 ─► T11
```

Reagrupamento natural pra commits atômicos:

- **Commit 1** (T1+T2+T3): refactor de paths + migração + lstat. Sem mudança de comportamento user-facing.
- **Commit 2** (T4+T5): overlay sync granular + skill commands no novo layout. Smoke do skill flow validado.
- **Commit 3** (T6+T7): shim + activate. Primeiro fluxo novo end-to-end.
- **Commit 4** (T8): install. Sandbox + harvest validado.
- **Commit 5** (T9): args opcionais nos demais comandos.
- **Commit 6** (T10): docs.
- **Commit 7** (T11): smoke end-to-end (opcional, pode ser incluído na PR sem commit dedicado).

Estilo de commit conforme preferência: 1 frase, sem Co-Authored-By trailer.

## Gates de qualidade

Antes de marcar Execute como done, cada commit precisa:
- `npm run build` passar
- Smoke específico da task passar
- Arquivos novos/modificados respeitando teto de ~200 linhas por arquivo (convenção do projeto)
- Sem regressão nos comandos existentes (`init`, `edit`, `show`, `delete` continuam funcionando com `<env>` explícito)

## Estimativa de esforço

- ~5 arquivos novos: ~290 linhas total
- ~7 arquivos modificados: ~110 linhas alteradas
- Smoke tests: ~80 linhas bash

Sem testes unit dedicados (TESTING.md ausente; convenção do projeto até agora foi smoke via CLI). Se aparecer demanda, dá pra adicionar Vitest depois.
