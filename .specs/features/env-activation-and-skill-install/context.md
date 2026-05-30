# Context — decisões do usuário

Capturado em sessão `2026-05-30` via `AskUserQuestion` durante Specify.

## 1. Reconciliação com ADR-0001 sobre `activate`

**Decisão**: drop completo do `activate` planejado no ADR-0001 (direnv-style com `.claude-venv` no cwd + `.vscode/settings.json` automation). O nome `activate` é reapropriado pro novo modelo de subshell.

**Impacto**: ADR precisa de superseding note. README e CLI ajudam a refletir nova semântica.

## 2. Escopo de ativação nesta entrega

**Decisão**: só subshell. Eval-style (`source <(...)`) fica como possível futuro, não nesta entrega.

**Impacto**: zero código de geração de scripts por shell (bash/zsh/fish); foco em spawn de subprocess.

## 3. API de instalação de skills via installers externos

**Decisão**: primitiva genérica `claude-venv install [<env>] -- <cmd...>`. Sem `--from <pkg>` (hardcoded), sem `--via '<template>'` (verbose). O usuário passa o comando inteiro depois de `--`.

**Justificativa do usuário**: dentro do venv ativado, `npx @tlc install -s the-fool` ou `npm install x` "naturalmente" caem no env (porque o cwd é o venv dir). Fora da ativação, `install` envelopa qualquer comando com sandbox+harvest.

**Impacto**: zero acoplamento com pacotes específicos. Funciona com qualquer installer que siga a convenção `.claude/skills/<id>/`.

## 4. Multi-skill harvest

**Decisão**: não filtramos. O que o installer derrubou em `.claude/skills/*`, a gente captura e registra. Se vieram deps junto, vieram.

**Justificativa do usuário**: "se ele dropou um milhão de skills que o user nao pediu NÃO É PROBLEMA NOSSO, e nós não extendemos a api do installer pra fazer alguma coisa"

**Impacto**: lógica simples — `cp -r` tudo que apareceu, append no manifest, report no stdout.

## Decisões de design tomadas internamente (sem ask)

### Storage layout: unificar com overlay

`<envdir>/.claude/skills/<id>/` vira o local persistente (real dir pra installed-on-venv; symlink pra global-referenced). Mais simples que dois diretórios (`<envdir>/skills/` + overlay symlinks separado), e faz instalação dentro do subshell "cair naturalmente" no venv sem mágica adicional.

### Sandbox: tanto cwd quanto HOME

Mesmo que installers prefiram local por default, alguns podem ir global. Controlamos os dois, harvest dos dois pontos. Custo: tmpdir adicional, ms a mais. Benefício: cobertura defensiva.

### Subshell shim para `claude`

`<envdir>/bin/claude` é shim que executa `claude-venv run "$CLAUDE_VENV" "$@"`. Rebuild do overlay por invocação. Garante que mudanças feitas via `skill install` no meio da sessão aparecem imediatamente.

### Stdio inherited durante install

Wizards interativos (como o do `agent-skills`) funcionam pq stdin/stdout/stderr são herdados pro subprocess. Não silenciamos nada.

### Nome do shim binário

`claude` (apenas). Se no futuro tiver mais (`anthropic`, etc.), adicionamos lado-a-lado no mesmo `<envdir>/bin/`.

### `CLAUDE_VENV` é canônico

Usado tanto pelo shim (`exec claude-venv run "$CLAUDE_VENV" ...`) quanto pelo refactor de subcomandos (default de `<env>` quando arg omitido). Já existe em `src/commands/run.ts:41` exportado pelo `run` atual — preserva continuidade.

---

## Round 2 — 4 decisões tomadas após design draft

### 5. Aninhamento de venvs

**Decisão**: bloqueia. `activate B` dentro de `activate A` aborta com erro pedindo `exit` primeiro.

**Justificativa**: alinhado com Python venv (também desencoraja aninhamento), previsível, evita questionar "qual token? qual cwd? qual prompt?". Trivial de detectar (`$CLAUDE_VENV` setado).

### 6. PS1 do subshell

**Decisão**: prefixar `(<name>)` quando possível via rc temporário por shell (bash, zsh, fish). Shells desconhecidos → skip. Sempre exporta `CLAUDE_VENV` e `VIRTUAL_ENV=<envdir>` independentemente (piggyback em frameworks tipo starship/p10k).

**Justificativa**: signal visual é importante ("em qual env estou?"), mas mexer em PS1 é território minado. Estratégia: tentar, falhar silenciosamente. `VIRTUAL_ENV` faz com que muitos frameworks já mostrem o nome sem precisar do PS1 hack.

### 7. Entrega do token de auth

**Decisão**: pull do keychain UMA vez no `activate`, exporta `CLAUDE_CODE_OAUTH_TOKEN` no env do subshell. Descendentes (incluindo `claude` via shim) herdam.

**Justificativa**: zero prompts do keychain dentro da sessão. Tradeoff aceito: token aparece em `ps auxe` do subshell e descendentes durante a sessão. Decisão explícita do usuário sobre o tradeoff.

**Impacto em `run`**: `run` detecta "estou dentro de uma activate" via `process.env.CLAUDE_VENV === <name> && process.env.CLAUDE_CODE_OAUTH_TOKEN` setados → confia, não re-puxa keychain, não cria FD pipe. Fora de activate (`run` direto) preserva comportamento atual (keychain + FD3).

### 8. Install com harvest vazio

**Decisão**: silencioso, exit 0. Sem warning, sem erro.

**Justificativa**: usuário pode ter rodado um comando que naturalmente não instala skill. Não é nosso papel adivinhar. Manifest intacto.

### 9. Política de orfãos: hard delete

**Decisão**: tudo que sai do manifest.skills é deletado do disco. Sem archive, sem "deselecionou mas mantém". Wizard, `skill remove`, e edit manual do `env.yaml` aplicam a mesma política.

**Justificativa**: garante que a unificação storage+overlay seja safe — Claude só vê o que está no manifest. Política firme > consistente > fácil de explicar. Custo: deselect no wizard agora é destrutivo; usuário que quer "rascunho" precisa de outra venv ou backup manual.

**Implicação no wizard**: `configureInteractive` em `edit` agora precisa diff entre manifest velho e novo, e hard-deletar dirs pra cada id removido.

**Implicação no `loadManifest`**: passo de "purge orphans" antes de qualquer build/leitura. Cobre edit manual.
