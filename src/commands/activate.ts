import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { envBinDir, envDir, envManifest, envOverlayDir } from "../paths.js";
import { loadManifest } from "../manifest.js";
import { buildOverlay } from "../overlay.js";
import { ensureShim } from "../shim.js";
import { AccountError, getToken, loadAccounts } from "../accounts.js";
import { writeErr } from "../ui.js";

interface ShellInvocation {
  bin: string;
  args: string[];
  extraEnv: NodeJS.ProcessEnv;
  cleanup: () => void;
}

export interface SpawnPlan {
  bin: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  cwd: string;
  cleanup: () => void;
}

export interface SpawnPlanOptions {
  /** Login shell to compose the prompt for; defaults to $SHELL then /bin/sh. */
  shell?: string;
  /** Long-lived account token to inject as CLAUDE_CODE_OAUTH_TOKEN. */
  token?: string;
  /** Directory the subshell starts in; defaults to the caller's cwd. */
  cwd?: string;
  /** Base environment to extend; defaults to the current process env. */
  baseEnv?: NodeJS.ProcessEnv;
}

/**
 * Compose the subshell spawn parameters for an activated env. Pure except for
 * the temp rc file written by composeShellInvocation (cleared via cleanup()).
 *
 * The subshell must start in the caller's cwd (the user's project), NOT in the
 * env's internal storage dir — activating an env changes the environment, not
 * your location. See the regression test in tests/unit/activate.test.ts.
 */
export function buildSpawnPlan(name: string, opts: SpawnPlanOptions = {}): SpawnPlan {
  const baseEnv = opts.baseEnv ?? process.env;
  const shell = opts.shell ?? baseEnv.SHELL ?? "/bin/sh";
  const { bin, args, extraEnv, cleanup } = composeShellInvocation(shell, name);

  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    TASKVENV: name,
    CLAUDE_CONFIG_DIR: envOverlayDir(name),
    PATH: `${envBinDir(name)}:${baseEnv.PATH ?? ""}`,
    VIRTUAL_ENV: envDir(name),
    ...extraEnv,
  };
  if (opts.token) env.CLAUDE_CODE_OAUTH_TOKEN = opts.token;
  delete env.CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR;

  return { bin, args, env, cwd: opts.cwd ?? process.cwd(), cleanup };
}

function composeShellInvocation(shell: string, name: string): ShellInvocation {
  const noop = (): void => {};
  switch (basename(shell)) {
    case "bash": {
      const tmp = mkdtempSync(join(tmpdir(), "taskvenv-rc-"));
      const rc = join(tmp, "rc");
      writeFileSync(rc, `source ~/.bashrc 2>/dev/null\nPS1="(${name}) $PS1"\n`);
      return {
        bin: shell,
        args: ["--rcfile", rc, "-i"],
        extraEnv: {},
        cleanup: () => rmSync(tmp, { recursive: true, force: true }),
      };
    }
    case "zsh": {
      const tmp = mkdtempSync(join(tmpdir(), "taskvenv-rc-"));
      writeFileSync(
        join(tmp, ".zshrc"),
        `[ -f "$REAL_ZDOTDIR/.zshrc" ] && source "$REAL_ZDOTDIR/.zshrc"\nPROMPT="(${name}) ${"${PROMPT}"}"\n`,
      );
      return {
        bin: shell,
        args: ["-i"],
        extraEnv: {
          ZDOTDIR: tmp,
          REAL_ZDOTDIR: process.env.ZDOTDIR ?? process.env.HOME ?? "",
        },
        cleanup: () => rmSync(tmp, { recursive: true, force: true }),
      };
    }
    case "fish":
      return {
        bin: shell,
        args: [
          "-i",
          "--init-command",
          `functions -c fish_prompt _orig_fish_prompt; function fish_prompt; echo -n "(${name}) "; _orig_fish_prompt; end`,
        ],
        extraEnv: {},
        cleanup: noop,
      };
    default:
      return { bin: shell, args: ["-i"], extraEnv: {}, cleanup: noop };
  }
}

export async function activateCommand(name: string): Promise<number> {
  const existing = process.env.TASKVENV;
  if (existing) {
    throw new Error(
      `Already activated as "${existing}". Run "exit" first, then activate "${name}".`,
    );
  }

  const manifestPath = envManifest(name);
  if (!existsSync(manifestPath)) {
    throw new Error(
      `Env "${name}" not found. Create it with: taskvenv init ${name}`,
    );
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      `"activate" requires an interactive terminal (stdin must be a TTY).`,
    );
  }

  const manifest = loadManifest(manifestPath);
  buildOverlay(manifest);
  ensureShim(name);

  let token: string | undefined;
  if (manifest.auth) {
    const meta = loadAccounts()[manifest.auth.account];
    if (!meta) {
      throw new Error(
        `Env "${name}" references account "${manifest.auth.account}" which is not registered. ` +
          `Run: taskvenv account add ${manifest.auth.account}`,
      );
    }
    try {
      token = getToken(manifest.auth.account);
    } catch (err) {
      if (err instanceof AccountError) throw new Error(err.message);
      throw err;
    }
  }

  const { bin, args, env, cwd, cleanup } = buildSpawnPlan(name, { token });

  try {
    return await new Promise<number>((resolve) => {
      const child = spawn(bin, args, {
        cwd,
        env,
        stdio: "inherit",
      });
      child.on("exit", (code, signal) => {
        if (signal) {
          process.kill(process.pid, signal);
          return;
        }
        resolve(code ?? 0);
      });
      child.on("error", (err) => {
        writeErr(`failed to spawn shell: ${err.message}`);
        resolve(127);
      });
    });
  } finally {
    cleanup();
  }
}
