import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { VENV_ENVS_DIR, envManifest } from "../paths.js";
import { loadManifest } from "../manifest.js";

interface EnvSummary {
  name: string;
  description: string;
  error?: string;
}

export function listCommand(): void {
  if (!existsSync(VENV_ENVS_DIR)) {
    process.stdout.write(
      "No envs yet. Create one with: claude-venv init <name>\n",
    );
    return;
  }

  const envs = enumerateEnvs();
  if (envs.length === 0) {
    process.stdout.write(
      "No envs found under ~/.claude-venv/envs/. Create one with: claude-venv init <name>\n",
    );
    return;
  }

  const nameWidth = Math.max(...envs.map((e) => e.name.length), 4);
  for (const env of envs) {
    const tag = env.error ? "✗" : " ";
    const detail = env.error
      ? `(broken: ${env.error})`
      : env.description || "—";
    process.stdout.write(
      `${tag} ${env.name.padEnd(nameWidth)}  ${detail}\n`,
    );
  }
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
