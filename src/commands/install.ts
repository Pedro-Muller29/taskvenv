import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { envLocalSkillDir, envManifest } from "../paths.js";
import { loadManifest } from "../manifest.js";
import { renderManifest, type ManifestInput } from "./init-manifest.js";
import { resolveEnvName } from "../env-name.js";
import { migrateSkillsLayout } from "../migrate.js";
import { c, sym, writeErr, writeOut } from "../ui.js";

export async function installCommand(
  envArg: string | undefined,
  cmd: string[],
): Promise<number> {
  const envName = resolveEnvName(envArg);
  const manifestPath = envManifest(envName);
  if (!existsSync(manifestPath)) {
    throw new Error(
      `Env "${envName}" not found. Create it with: claude-venv init ${envName}`,
    );
  }
  migrateSkillsLayout(envName);
  if (cmd.length === 0) {
    throw new Error(
      `No installer command given. Usage: claude-venv install [<env>] -- <command...>`,
    );
  }

  const sandboxDir = mkdtempSync(join(tmpdir(), "claude-venv-install-"));
  const sandboxHome = mkdtempSync(join(tmpdir(), "claude-venv-instHome-"));
  try {
    const exitCode = await runInstaller(cmd, sandboxDir, sandboxHome);
    if (exitCode !== 0) {
      throw new Error(`Installer exited with code ${exitCode}; nothing imported.`);
    }

    const ids = harvest(envName, [sandboxDir, sandboxHome]);
    if (ids.length === 0) {
      writeErr(
        `Installer dropped nothing under .claude/skills/. It may use a ` +
          `non-standard path, write to an absolute path outside the sandbox ` +
          `HOME, or need different flags.`,
      );
      return 0;
    }

    const sorted = [...ids].sort();
    const current = loadManifestAsInput(manifestPath);
    const union = [...new Set([...current.skills, ...sorted])].sort();
    const updated: ManifestInput = { ...current, skills: union };
    writeFileSync(manifestPath, renderManifest(updated));

    writeOut(`${sym.ok} Imported into ${c.bold(envName)}:`);
    for (const id of sorted) writeOut(`  - ${id}`);
    return 0;
  } finally {
    rmSync(sandboxDir, { recursive: true, force: true });
    rmSync(sandboxHome, { recursive: true, force: true });
  }
}

function runInstaller(
  cmd: string[],
  sandboxDir: string,
  sandboxHome: string,
): Promise<number> {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: sandboxHome };
  delete env.CLAUDE_VENV;
  delete env.CLAUDE_CODE_OAUTH_TOKEN;
  delete env.CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR;
  return new Promise<number>((resolve) => {
    const child = spawn(cmd[0]!, cmd.slice(1), {
      cwd: sandboxDir,
      env,
      stdio: "inherit",
    });
    child.on("exit", (code) => resolve(code ?? 0));
    child.on("error", (e) => {
      writeErr(`failed to spawn installer: ${e.message}`);
      resolve(127);
    });
  });
}

function harvest(envName: string, roots: string[]): string[] {
  const ids = new Set<string>();
  for (const root of roots) {
    const skillsDir = join(root, ".claude", "skills");
    if (!existsSync(skillsDir)) continue;
    for (const entry of readdirSync(skillsDir)) {
      const src = join(skillsDir, entry);
      if (!lstatSync(src).isDirectory()) continue;
      const dest = envLocalSkillDir(envName, entry);
      mkdirSync(dirname(dest), { recursive: true });
      rmSync(dest, { recursive: true, force: true });
      cpSync(src, dest, { recursive: true, dereference: true });
      ids.add(entry);
    }
  }
  return [...ids];
}

function loadManifestAsInput(manifestPath: string): ManifestInput {
  const m = loadManifest(manifestPath);
  return {
    name: m.name,
    description: m.description ?? "",
    inheritBundled: m.inheritBundled,
    inheritSettings: m.inheritSettings,
    plugins: m.plugins,
    skills: m.skills,
    mcps: m.mcps,
    settingsSnapshot: m.settingsSnapshot,
    auth: m.auth,
  };
}
