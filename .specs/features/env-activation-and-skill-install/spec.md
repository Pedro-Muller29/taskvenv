# Feature: Env activation + skill install via external installers

## Objetivo

Trazer a UX de Python venv pro claude-venv: o usuário "ativa" um env, vira shell daquele venv, e a partir dali todos os comandos (incluindo `claude` e installers de skill arbitrários como `npx @tech-leads-club/agent-skills install -s the-fool`) operam naturalmente no contexto do venv. Pra uso fora da ativação, oferecer uma primitiva genérica `install` que executa um comando arbitrário em sandbox e colhe skills derrubadas em `.claude/skills/`.

## Por que

- `claude-venv run myenv claude ...` é verboso pra uso interativo
- Todo subcomando exigindo `<name>` é fricção
- Skill install hoje só funciona com path local ou id global; usuário precisa de uma rota pra installers web (`agent-skills` etc.) sem que a gente vire registry
- Mental model de Python venv é universalmente conhecido — alavanca cognição em vez de reinventar

## Requisitos

### Ativação

**ACT-001** — `claude-venv activate <name>` spawn um shell filho (subshell) com:
- `CLAUDE_VENV=<name>` exportado
- `cwd` = diretório raiz do venv (`~/.claude-venv/envs/<name>/`)
- `PATH` prefixado com `<envdir>/bin/` que contém um shim `claude`
- Prompt visualmente diferente (PS1 com `(<name>)` prefixo), opcionalmente
- Token do auth account (se houver) entregue via FD inherited — mesma mecânica do `run` atual

**ACT-002** — Dentro do subshell, o comando `claude` resolve pro shim que executa `claude-venv run "$CLAUDE_VENV" "$@"`, garantindo rebuild do overlay a cada invocação (overlay sempre fresco vs. trade-off de alguns ms por exec).

**ACT-003** — Subcomandos `claude-venv` que recebem `<env>` como argumento ficam com `<env>` **opcional** quando `$CLAUDE_VENV` está setado. Quando ambos presentes, o argumento explícito vence. Aplica a: `show`, `edit`, `delete`, `run`, `skill add|remove|list`, `install` (novo).

**ACT-004** — Sair do subshell (`exit`, Ctrl+D) desativa naturalmente. Não há comando `deactivate` — é "feature do shell", não da CLI.

**ACT-005** — O `activate` planejado no ADR-0001 (direnv-style: escreve `.claude-venv` no cwd + edita `.vscode/settings.json`) é **descartado** desta entrega. O nome `activate` agora pertence ao subshell. Se integração com IDE voltar, será outro comando.

**ACT-006** — Aninhamento bloqueado. Se `claude-venv activate <novo>` for chamado com `$CLAUDE_VENV` já setado, abortar com erro: `Already activated as "<atual>". Run "exit" first, then activate "<novo>".`

**ACT-007** — Token de auth entregue via env var herdada pelo subshell. Em `activate`:
- Se `manifest.auth.account` existe → puxa do keychain UMA vez, exporta `CLAUDE_CODE_OAUTH_TOKEN=<value>` no env do subshell, NÃO seta `CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR`.
- O shim invoca `claude-venv run "$CLAUDE_VENV" "$@"`. `run` detecta "estou dentro de uma activate" via `process.env.CLAUDE_VENV === <name> && process.env.CLAUDE_CODE_OAUTH_TOKEN` setados → confia, não re-puxa keychain, não cria FD pipe. Só passa o env adiante.
- Fora de `activate` (`claude-venv run` direto): comportamento atual preservado (keychain + FD3).
- **Tradeoff conhecido**: token visível em `ps auxe` do subshell e descendentes durante a sessão ativa. Decisão explícita pra evitar prompts do keychain por exec.

**ACT-008** — Prompt visualmente prefixado com `(<name>)` quando possível:
- bash: spawn com `--rcfile <tmprc>` onde `tmprc` faz `source ~/.bashrc 2>/dev/null; PS1="(<name>) $PS1"`
- zsh: usa `ZDOTDIR=<tmpdir>` apontando pra um `.zshrc` que faz `source $REAL_ZDOTDIR/.zshrc; PROMPT="(<name>) $PROMPT"`
- fish: spawn com `--init-command 'functions -c fish_prompt _orig_fish_prompt; function fish_prompt; echo -n "(<name>) "; _orig_fish_prompt; end'`
- outros shells / shell desconhecido: best-effort skip, sem prompt. Sempre exporta `CLAUDE_VENV` e `VIRTUAL_ENV=<envdir>` (piggyback em frameworks de prompt tipo starship/p10k que já detectam `VIRTUAL_ENV`).

### Install via installer externo

**INST-001** — Comando primitivo: `claude-venv install [<env>] -- <cmd> [args...]`. Roda `<cmd>` em sandbox controlado:
- `cwd` = tmpdir efêmero
- `HOME` = tmpHOME efêmero
- Stdio inherited (wizards interativos do installer funcionam)
- Env vars limpas só do essencial pro installer rodar (PATH preservado; CLAUDE_* removidos pra evitar recursão)

**INST-002** — Depois do exec, **harvest**: copia todo subdiretório encontrado em
- `<tmpdir>/.claude/skills/*`
- `<tmpHOME>/.claude/skills/*`
para `<envdir>/.claude/skills/<id>/` (storage da venv). Cada id capturado vira entry no `manifest.skills`. Conflitos: harvest sobrescreve cópia existente com a mesma id (idempotente).

**INST-003** — Tudo que o installer derrubou fora de `.claude/skills/*` é **ignorado** (settings, agents, configs de outros agentes como `.cursor/`, etc.). Sandbox é descartado no final, então nada vaza.

**INST-004** — Se nada apareceu em nenhum dos dois pontos de drop: **sucesso silencioso**, exit 0, sem output. Cenário válido: usuário rodou um comando que naturalmente não instala skill (ex: `npm install -g typescript`). Não é nosso papel adivinhar intenção. Manifest fica intacto.

**INST-005** — Dentro do subshell ativado (`CLAUDE_VENV` setado), instalações naturais (`npx ... install`, `agent-skills install`, etc.) que respeitem `cwd` caem naturalmente em `<envdir>/.claude/skills/<id>/` porque o cwd inicial do subshell É o venv dir. Não há mágica adicional — só consequência do storage layout.

**INST-006** — Após o harvest, lista no stdout o que foi importado e atualizado no manifest. Idempotente: instalar a mesma skill duas vezes sobrescreve.

### Storage layout refactor

**STO-001** — Unificar storage e overlay. Skills installed-on-venv ficam em `<envdir>/.claude/skills/<id>/` como diretórios reais. Skills referenciadas do global ficam no mesmo path como symlinks (criados pelo overlay rebuild). `<envdir>/skills/` (storage separado introduzido na entrega anterior) é removido / migrado.

**STO-002** — Overlay rebuild (em `buildOverlay`) deixa de fazer `rm -rf` no overlay dir inteiro. Vira sync granular:
- `settings.json` e `.claude.json`: sempre regravados (overwrite)
- `.claude/skills/<id>/`:
  - Se já é diretório real (installed-on-venv) E id está no manifest: preserva
  - Se é symlink E id está no manifest: refresca apontando pra path global atual
  - Se id está no `manifest.skills` e não existe: cria symlink pro global
  - **Se existe em disco mas NÃO está no manifest** (orfão): **hard delete**. Política firme: o que não tá no manifest, não tá no disco. Garantia: nada vaza pro Claude por estar largado.

**STO-003** — `resolveSkill(id, envName)` distingue "real dir" de "symlink" via `lstat()`. Real dir → `source: "local"`; symlink ou só global → `source: "global"`.

**STO-004** — Migração: na primeira execução pós-upgrade, se `<envdir>/skills/<id>/` existir e `<envdir>/.claude/skills/<id>/` não, mover. Estratégia: lazy migration no primeiro `run`/`activate`/`skill *`. Após migração, deletar `<envdir>/skills/` se vazio.

**STO-005** — Wizard (`configureInteractive` em `edit`/`init`) que desativa uma skill **hard delete** a cópia local em `<envdir>/.claude/skills/<id>/` se existir. Consistente com `skill remove` e com STO-002. Mesma política em qualquer ponto onde id sai do manifest.

**STO-006** — Antes do overlay build, `loadManifest` (ou wrapper) varre `<envdir>/.claude/skills/` e remove qualquer entrada (real dir ou symlink) cujo id não esteja em `manifest.skills`. Cobre o caso de edição manual do `env.yaml`.

## Gray areas resolvidas

Ver [context.md](./context.md) pras decisões tomadas com o usuário (4 perguntas no AskUserQuestion turn).

## Não-objetivos

- **Eval-style activate** (`source <(claude-venv activate ...)`) — fora desta entrega; possível futuro.
- **Integration artifacts** (`.claude-venv` no cwd, `.vscode/settings.json` automation) — descartado.
- **Marketplace/registry próprio** — não vamos catalogar skills. Piggyback em installers externos via `install`.
- **Suporte a installers fora da convenção `.claude/skills/`** — fora de escopo; reportamos erro claro e o usuário usa o caminho path-direct (`skill add <path>`).
- **Atualização versionada de skills web** — `skill install` é snapshot; pra "atualizar", rodar de novo (sobrescreve).
- **Conhecimento embutido de pacotes** (tipo `--from agent-skills`) — descartado. `install` é genérico e o usuário passa o comando inteiro.
- **Windows shells** — fora; subshell usa `$SHELL` POSIX (zsh/bash/fish/dash).

## Traceability

| ID | Onde implementa (preview) |
|---|---|
| ACT-001 | `src/commands/activate.ts` (novo), `src/cli.ts` |
| ACT-002 | `<envdir>/bin/claude` shim, criado em `src/overlay.ts` ou novo `src/shim.ts` |
| ACT-003 | refactor em comandos existentes: tornar arg `<env>` opcional, default = `process.env.CLAUDE_VENV` |
| ACT-004 | grátis (consequência de subshell exit) |
| ACT-005 | apenas documentação no ADR e README |
| ACT-006 | check em `src/commands/activate.ts` |
| ACT-007 | `src/commands/activate.ts` (set env) + `src/commands/run.ts` (trust-env path) |
| ACT-008 | helper em `src/commands/activate.ts` ou `src/shim.ts` pra rc temporário por shell |
| INST-001..006 | `src/commands/install.ts` (novo), `src/cli.ts` |
| STO-001..004 | `src/paths.ts`, `src/overlay.ts`, `src/resolver.ts`, `src/commands/skill.ts` |
