import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { VENV_ENVS_DIR, envManifest } from "../paths.js";
import { loadManifest } from "../manifest.js";
import { c, sym, writeOut } from "../ui.js";

interface EnvSummary {
  name: string;
  description: string;
  error?: string;
}

export function listCommand(): void {
  if (!existsSync(VENV_ENVS_DIR)) {
    writeOut(
      `${c.dim("no envs yet.")} create one with: ${c.cyan("claude-venv init <name>")}`,
    );
    return;
  }

  const envs = enumerateEnvs();
  if (envs.length === 0) {
    writeOut(
      `${c.dim("no envs under ~/.claude-venv/envs/.")} create one with: ${c.cyan("claude-venv init <name>")}`,
    );
    return;
  }

  const nameWidth = Math.max(...envs.map((e) => e.name.length), 4);
  for (const env of envs) {
    const tag = env.error ? sym.err : sym.ok;
    const name = env.error ? c.red(env.name) : c.bold(env.name);
    const detail = env.error
      ? c.red(`broken: ${env.error}`)
      : c.dim(env.description || "—");
    writeOut(`${tag} ${name.padEnd(nameWidth + paddingFudge(name))}  ${detail}`);
  }
}

// padEnd counts ANSI escape characters; compensate so columns align when colored.
function paddingFudge(coloredName: string): number {
  return coloredName.length - stripAnsi(coloredName).length;
}

function stripAnsi(s: string): string {
  return s.replace(/\x1B\[[0-9;]*m/g, "");
}

function enumerateEnvs(): EnvSummary[] {
  const entries = readdirSync(VENV_ENVS_DIR);
  return entries
    .filter((name) => {
      const path = join(VENV_ENVS_DIR, name);
      return statSync(path).isDirectory() && existsSync(envManifest(name));
    })
    .sort()
    .map((name) => readSummary(name));
}

function readSummary(name: string): EnvSummary {
  try {
    const manifest = loadManifest(envManifest(name));
    return { name, description: manifest.description ?? "" };
  } catch (err) {
    return {
      name,
      description: "",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
