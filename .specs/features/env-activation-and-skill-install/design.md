# Design — Env activation + install

## Visão geral

Duas peças encaixadas:

1. **Ativação por subshell**: `claude-venv activate <name>` spawn shell filho com env pré-configurado. Dentro, um shim de `claude` no PATH redireciona invocações pro `run` do venv. Subcomandos `claude-venv` inferem `<env>` de `CLAUDE_VENV`.

2. **Install genérico por sandbox**: `claude-venv install [<env>] -- <cmd...>` executa qualquer comando com `cwd` + `HOME` redirecionados pra tmpdirs, depois colhe `.claude/skills/*` pro storage da venv. Combinado com a ativação, instala dentro da venv naturalmente é simples: o cwd inicial do subshell já é o venv dir, então installers locais derrubam direto no lugar certo.

```
┌─────────────────────────────────────────────────────────────┐
│  Usuário                                                     │
│  $ claude-venv activate myenv                                │
└────────────┬─────────────────────────────────────────────────┘
             │ spawn $SHELL, env={CLAUDE_VENV, PATH, PS1, ...}
             │ cwd=<envdir>, stdio=inherit, FD3=token (opcional)
             ▼
┌──────────────────────────────────────────────────────────────┐
│  Subshell (myenv) $                                          │
│                                                              │
│  $ claude                                                    │
│    └─ shim em <envdir>/bin/claude                            │
│       └─ exec claude-venv run "$CLAUDE_VENV" "$@"            │
│          └─ buildOverlay() ; spawn claude --mcp-config ...   │
│                                                              │
│  $ npx @tlc/agent-skills install -s the-fool                 │
│    └─ cai em <cwd>/.claude/skills/the-fool/                  │
│       (cwd === <envdir>, então persiste no venv)             │
│                                                              │
│  $ claude-venv skill list                                    │
│    └─ <env> omitido, usa $CLAUDE_VENV                        │
│                                                              │
│  $ exit                                                      │
└────────────┬─────────────────────────────────────────────────┘
             │
             ▼
        de volta ao shell original
```

## Componentes

### 1. `src/commands/activate.ts` (novo, ~80 linhas)

Responsabilidades:
- Validar que env existe (erro descritivo se não)
- Validar TTY (não faz sentido sem isso)
- Carregar manifest, build inicial do overlay (mesma mecânica do `run`)
- Resolver `$SHELL` (fallback: `/bin/sh`)
- Montar env vars do subshell:
  - `CLAUDE_VENV=<name>`
  - `CLAUDE_CONFIG_DIR=<envdir>/.claude`
  - `PATH=<envdir>/bin:<old PATH>`
  - `CLAUDE_VENV_OLD_PS1=$PS1` (preserva pra deactivate visual)
  - Strip de `CLAUDE_CODE_OAUTH_TOKEN*`
- Se manifest tem `auth.account`, pegar token (mesma lógica do `run`) e expor via FD 3
- Garantir que `<envdir>/bin/claude` shim existe + é executável
- Spawn `$SHELL`, herda stdio, `cwd=<envdir>`
- Aguarda exit, propaga code

Pseudocode:
```ts
export async function activateCommand(name: string): Promise<number> {
  // ACT-006: bloqueia aninhamento
  if (process.env.CLAUDE_VENV) {
    throw new Error(
      `Already activated as "${process.env.CLAUDE_VENV}". ` +
      `Run "exit" first, then activate "${name}".`
    );
  }

  const manifestPath = envManifest(name);
  if (!existsSync(manifestPath)) throw new Error(...);
  if (!process.stdin.isTTY) throw new Error("activate requires a TTY");

  const manifest = loadManifest(manifestPath);
  buildOverlay(manifest);              // garante overlay fresh
  ensureShim(manifest.name);           // cria bin/claude se faltar

  // ACT-007: token via env var herdada (decisão explícita: tradeoff de ps auxe)
  let token: string | undefined;
  if (manifest.auth) token = getToken(manifest.auth.account);

  // ACT-008: PS1 prefix via rc temporário por shell
  const { shellBin, shellArgs, extraEnv, cleanup } = composeShellInvocation({
    name,
    shell: process.env.SHELL ?? "/bin/sh",
  });

  const env = {
    ...process.env,
    CLAUDE_VENV: name,
    CLAUDE_CONFIG_DIR: envOverlayDir(name),
    PATH: `${envBinDir(name)}:${process.env.PATH ?? ""}`,
    VIRTUAL_ENV: envDir(name),                  // piggyback prompt frameworks
    ...(token ? { CLAUDE_CODE_OAUTH_TOKEN: token } : {}),
    CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR: undefined,
    ...extraEnv,
  };

  try {
    return await spawnSubshell({ shellBin, shellArgs, cwd: envDir(name), env });
  } finally {
    cleanup();
  }
}
```

### Helper: `composeShellInvocation`

Detecta shell via basename de `$SHELL`:
- **bash** → cria `<tmp>/.bashrc` com `source ~/.bashrc 2>/dev/null; PS1="(${CLAUDE_VENV}) $PS1"`. Spawn: `bash --rcfile <tmp>/.bashrc -i`. Cleanup remove o tmp.
- **zsh** → cria `<tmp>/.zshrc` com `[ -f $REAL_ZDOTDIR/.zshrc ] && source $REAL_ZDOTDIR/.zshrc; PROMPT="(${CLAUDE_VENV}) ${PROMPT}"`. extraEnv = `{ ZDOTDIR: tmp, REAL_ZDOTDIR: process.env.ZDOTDIR ?? process.env.HOME }`. Spawn: `zsh -i`. Cleanup remove o tmp.
- **fish** → spawn: `fish -i --init-command 'functions -c fish_prompt _orig_fish_prompt; function fish_prompt; echo -n "(${CLAUDE_VENV}) "; _orig_fish_prompt; end'`. Sem tmp file.
- **outros** → spawn shell sem manipulação. Prompt fica sem prefixo (usuário pode usar `$VIRTUAL_ENV` no próprio rc).

### 2. `src/shim.ts` (novo, ~30 linhas)

`ensureShim(envName)`: cria `<envdir>/bin/claude` se não existe, com conteúdo:

```sh
#!/bin/sh
# auto-gerado por claude-venv; não editar
exec claude-venv run "$CLAUDE_VENV" "$@"
```

Modo 0755. Idempotente (não regrava se conteúdo idêntico).

Por que `claude-venv run` e não chamar `claude` direto com flags? Porque o `run` já tem a lógica de:
- Build do overlay (incluindo refresh de symlinks de skills globais)
- Resolução de auth (token via FD 3)
- Strip de env vars perigosas
- Composição correta de `--mcp-config --strict-mcp-config --bare`

Reusar > duplicar.

### 3. `src/commands/install.ts` (novo, ~120 linhas)

Responsabilidades:
- Resolver `<env>` (explícito ou via `$CLAUDE_VENV`)
- Validar manifest existe
- Criar `tmpdir` e `tmpHOME` (sob `os.tmpdir()`)
- Spawn `<cmd>` com:
  - `cwd=tmpdir`
  - `env={ ...process.env, HOME: tmpHOME }` (preserva PATH, USER, SHELL, etc.)
  - `stdio: "inherit"` (wizards funcionam)
- Aguarda exit
- Se exit code ≠ 0: aborta com message
- Harvest: scan `<tmpdir>/.claude/skills/` e `<tmpHOME>/.claude/skills/`
- Pra cada dir encontrado:
  - Copia (deep, dereference) pra `<envdir>/.claude/skills/<id>/` (sobrescreve)
  - Adiciona id no `manifest.skills` se ainda não estiver
- Se nada apareceu nos dois harvest points: erro descritivo
- Persiste manifest, lista o que foi importado, cleanup do tmp

Pseudocode:
```ts
export async function installCommand(
  envName: string,
  cmd: string[],
): Promise<number> {
  const manifestPath = requireEnv(envName);
  const tmpdir = mkdtempSync(join(os.tmpdir(), "claude-venv-install-"));
  const tmpHome = mkdtempSync(join(os.tmpdir(), "claude-venv-instHome-"));

  try {
    const exitCode = await spawnAndWait(cmd[0]!, cmd.slice(1), {
      cwd: tmpdir,
      env: { ...process.env, HOME: tmpHome,
             CLAUDE_VENV: undefined,
             CLAUDE_CODE_OAUTH_TOKEN: undefined },
      stdio: "inherit",
    });
    if (exitCode !== 0) throw new Error(`installer exited with code ${exitCode}`);

    const harvested = harvest([tmpdir, tmpHome], envName);
    if (harvested.length === 0) return 0;   // INST-004: silent success

    const updated = appendSkillsToManifest(manifestPath, harvested);
    writeFileSync(manifestPath, renderManifest(updated));
    reportImports(harvested);
    return 0;
  } finally {
    rmSync(tmpdir, { recursive: true, force: true });
    rmSync(tmpHome, { recursive: true, force: true });
  }
}

function harvest(roots: string[], envName: string): string[] {
  const ids = new Set<string>();
  for (const root of roots) {
    const dir = join(root, ".claude", "skills");
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      const src = join(dir, entry);
      if (!statSync(src).isDirectory()) continue;
      const dest = envLocalSkillDir(envName, entry);
      mkdirSync(dirname(dest), { recursive: true });
      rmSync(dest, { recursive: true, force: true });
      cpSync(src, dest, { recursive: true, dereference: true });
      ids.add(entry);
    }
  }
  return [...ids];
}
```

### 4. `src/paths.ts` — alteração

Mudar:
```ts
export function envLocalSkillsDir(name: string): string {
  return join(envDir(name), "skills");      // ANTES
}
```
Para:
```ts
export function envLocalSkillsDir(name: string): string {
  return join(envOverlayDir(name), "skills");  // DEPOIS — unifica com overlay
}
```

Adicionar:
```ts
export function envBinDir(name: string): string {
  return join(envDir(name), "bin");
}
```

### 5. `src/overlay.ts` — refactor

Atual: `rmSync(overlayDir, { recursive: true, force: true })` no início do `buildOverlay`.

Novo: granular.

```ts
export function buildOverlay(manifest: Manifest): BuiltOverlay {
  const plugins = manifest.plugins.map(resolvePlugin);
  const skills = manifest.skills.map((id) => resolveSkill(id, manifest.name));
  const mcps = manifest.mcps.map((n) => resolveMcp(n, plugins));

  const overlayDir = envOverlayDir(manifest.name);
  mkdirSync(overlayDir, { recursive: true });

  writeUserStateFile(manifest, overlayDir);    // overwrite OK
  syncSkillsDir(manifest.name, skills);        // surgical
  writeSettingsOverlay(manifest, plugins);     // overwrite OK
  const mcpConfigPath = writeMcpConfig(manifest.name, mcps);  // overwrite OK

  return { overlayDir, mcpConfigPath, skills, plugins, mcps };
}

function syncSkillsDir(envName: string, skills: ResolvedSkill[]): void {
  const dir = envOverlaySkillsDir(envName);    // === envLocalSkillsDir(envName)
  mkdirSync(dir, { recursive: true });

  const wantedIds = new Set(skills.map((s) => s.id));

  // STO-002 + STO-006: purga qualquer entrada (real ou symlink) que não está no manifest
  for (const entry of readdirSync(dir)) {
    if (!wantedIds.has(entry)) {
      rmSync(join(dir, entry), { recursive: true, force: true });  // hard delete
    }
  }

  for (const skill of skills) {
    const target = join(dir, skill.id);
    if (skill.source === "local") {
      // Já é dir real no path; nada a fazer (preservado pelo purge porque está no manifest)
      continue;
    }
    // Global: remove symlink obsoleto e recria
    const lst = lstatSafe(target);
    if (lst) rmSync(target, { recursive: true, force: true });
    symlinkSync(skill.path, target, "dir");
  }
}
```

**STO-005 — wizard hard delete on deselect**

Em `editCommand` (e `initCommand` quando aplicável), após o wizard retornar o novo `ManifestInput`:

```ts
const removedIds = current.skills.filter((id) => !updated.skills.includes(id));
for (const id of removedIds) {
  rmSync(envLocalSkillDir(name, id), { recursive: true, force: true });
}
```

Idempotente: `rmSync` com `force: true` não erra se path não existir.

### 6. `src/resolver.ts` — refinamento

`resolveSkill` precisa usar `lstat` em vez de `stat` pra distinguir local de overlay symlink:

```ts
export function resolveSkill(id: string, envName?: string): ResolvedSkill {
  if (envName) {
    const localPath = envLocalSkillDir(envName, id);
    if (isRealDir(localPath)) {                  // <-- lstat, não follow symlink
      return { id, path: localPath, source: "local" };
    }
  }
  const globalPath = join(CLAUDE_SKILLS_DIR, id);
  if (existsSync(globalPath) && statSync(globalPath).isDirectory()) {
    return { id, path: globalPath, source: "global" };
  }
  throw new Error(...);
}

function isRealDir(path: string): boolean {
  try {
    const st = lstatSync(path);
    return st.isDirectory();   // lstat() não segue symlink, então symlink retorna false
  } catch {
    return false;
  }
}
```

`listAvailableSkills(envName?)` aplica o mesmo critério.

### 7. `src/commands/skill.ts` — adaptar pro novo path + arg opcional

- `skillAddCommand`: copia pra novo path (`envLocalSkillDir` agora aponta pra `<envdir>/.claude/skills/<id>`). Trivial: mudança de path é transparente porque já usamos a função.
- `skillRemoveCommand`: idem.
- `skillListCommand`: a varredura passa a olhar `<envdir>/.claude/skills/`, ignorando symlinks (lstat distingue).
- Os três aceitam `<env>` opcional, default = `process.env.CLAUDE_VENV`. Erro se nenhum dos dois.

### 7b. `src/commands/run.ts` — trust-env path

ACT-007 implica que `run`, quando chamado pelo shim dentro do subshell, NÃO deve re-puxar do keychain nem abrir FD3. Detecção:

```ts
const insideActivate =
  process.env.CLAUDE_VENV === name &&
  typeof process.env.CLAUDE_CODE_OAUTH_TOKEN === "string" &&
  process.env.CLAUDE_CODE_OAUTH_TOKEN.length > 0;

if (insideActivate) {
  // confia no env, não mexe em token nem FD3
  // CLAUDE_CODE_OAUTH_TOKEN já vai naturalmente pro child claude via env herdado
} else if (manifest.auth) {
  // caminho atual: keychain + FD3
}
```

Mudança ~10 linhas em [run.ts:44-64](../../../src/commands/run.ts#L44-L64).

### 8. `src/cli.ts` — registrar comandos

- `claude-venv activate <name>` — chama `activateCommand`
- `claude-venv install [<env>] -- <cmd...>` — chama `installCommand`
- Comandos existentes (`show`, `edit`, `delete`, `run`, `skill *`) viram args opcionais com fallback pra `$CLAUDE_VENV`

### 9. Migração de storage layout

Em algum ponto de leitura — provavelmente em `loadManifest` (ou um wrapper antes dele) — checar se `<envdir>/skills/` existe E `<envdir>/.claude/skills/` ainda não tem essas entradas. Se sim, mover.

```ts
function migrateSkillsLayout(envName: string): void {
  const old = join(envDir(envName), "skills");
  const target = envLocalSkillsDir(envName);   // <envdir>/.claude/skills
  if (!existsSync(old)) return;
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(old)) {
    const src = join(old, entry);
    const dst = join(target, entry);
    if (!existsSync(dst)) renameSync(src, dst);
  }
  if (readdirSync(old).length === 0) rmSync(old, { recursive: true, force: true });
}
```

Chamar uma vez por sessão antes de qualquer operação que leia o manifest (CLI entry, ou hook no loadManifest).

### 10. ADR superseding note

ADR-0001 ganha uma nota:
> **Update 2026-05-30**: O comando `activate`/`deactivate` originalmente planejado (direnv-style, escreve `.claude-venv` no cwd + edita `.vscode/settings.json`) foi descartado. `activate` agora é subshell-spawn, alinhado com Python venv. Integração com IDE volta como tema separado se houver demanda.

## Fluxos finais

**Ativação:**
```
$ claude-venv activate dev
(dev) $ claude              # roda no overlay do dev
(dev) $ claude-venv show    # show do dev, sem precisar do nome
(dev) $ npx @tlc/agent-skills install -s the-fool -a claude-code
       # drop em ./.claude/skills/the-fool/ === <envdir>/.claude/skills/the-fool/
       # persiste no venv, próximo `claude` já enxerga
(dev) $ exit
$                            # de volta
```

**Install fora da ativação:**
```
$ claude-venv install dev -- npx @tlc/agent-skills install -s the-fool -a claude-code
✓ Imported into dev:
  - the-fool (from sandbox/.claude/skills/the-fool)
$
```

**Install dentro da ativação (forma equivalente, mas via wrapper):**
```
(dev) $ claude-venv install -- npx @tlc/agent-skills install -s the-fool -a claude-code
# $CLAUDE_VENV preenche <env>; equivalente ao caso acima
```

A forma "natural" (sem `install`) também funciona dentro da ativação porque o cwd é o venv.

## Tradeoffs

| Decisão | Custo | Benefício |
|---|---|---|
| Subshell em vez de eval | ~50ms overhead de spawn por activate | Robusto multi-shell, sem state leak |
| `claude` shim chama `run` (rebuild a cada exec) | ~10ms por invocação | Overlay sempre fresco, sem cache stale |
| Sandbox duplo (cwd + HOME) | tmpdir extra, ~ms | Cobre installers que respeitam local OU global |
| Storage unificado com overlay | Refactor de `rmSync` → sync granular | Install natural dentro da activate; menos paths pra raciocinar |
| Generic `install` sem `--from` | Usuário digita comando completo | Zero acoplamento, escala pra qualquer installer |
| `lstat` pra distinguir local/symlink | Marginal | Necessário pra unificação storage+overlay funcionar corretamente |

## Riscos

- **Installers que escrevem em caminho absoluto** (`/Users/.../.claude/...`): não são pegos pelo sandbox HOME. Detectamos como "nada importado" e o usuário tem que fazer `skill add` direto pelo path.
- **Shell exótico ($SHELL = nushell, etc.)**: o shim `claude` é POSIX `sh`, deve funcionar. PS1 customization pode não. Por isso é opcional.
- **Migração de layout**: se o usuário tinha symlinks customizados em `<envdir>/skills/`, perdemos. Mitigação: detectamos e migramos só dirs reais; symlinks ignoramos com warning.
- **Atomicidade do harvest**: se o install falhar no meio (cp aborta), o manifest pode ficar dessincronizado. Mitigação: harvest acumula em memória, só persiste manifest após todos os copies terminarem.
- **Subshell aninhado**: usuário ativa env A, depois roda `claude-venv activate B` dentro. Detecção: se `$CLAUDE_VENV` já setado, abortar com erro pedindo `exit` primeiro.

## Componentes em uma linha

| Arquivo | O que faz | Tamanho estimado |
|---|---|---|
| `src/commands/activate.ts` (novo) | Spawn subshell com env, cwd, shim, token FD | ~80 linhas |
| `src/commands/install.ts` (novo) | Sandbox spawn + harvest + manifest update | ~120 linhas |
| `src/shim.ts` (novo) | Idempotent shim writer | ~30 linhas |
| `src/paths.ts` | Mudar `envLocalSkillsDir`, adicionar `envBinDir` | +5 linhas |
| `src/overlay.ts` | Refactor `rmSync` → sync granular | mudança ~30 linhas |
| `src/resolver.ts` | `lstat` distingue real dir de symlink | mudança ~10 linhas |
| `src/commands/skill.ts` | Arg `<env>` opcional + path migrado | mudança ~20 linhas |
| `src/commands/{show,edit,delete,run}.ts` | Arg `<env>` opcional | mudança ~5 linhas cada |
| `src/cli.ts` | Registrar `activate`, `install`; default args | mudança ~40 linhas |
| `src/migrate.ts` (novo) | Lazy migration de `<envdir>/skills/` | ~30 linhas |
| `docs/adr/0001-...md` | Superseding note | +6 linhas |

Total: ~5 arquivos novos, ~7 arquivos modificados, todos ≤200 linhas como exige a convenção do projeto.
