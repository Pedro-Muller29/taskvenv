import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { envManifest, envOverlayDir } from "../paths.js";
import { loadManifest } from "../manifest.js";
import { buildOverlay } from "../overlay.js";

export interface RunOptions {
  dryRun?: boolean;
  passthrough: string[];
}

export async function runCommand(
  name: string,
  options: RunOptions,
): Promise<number> {
  const manifestPath = envManifest(name);
  if (!existsSync(manifestPath)) {
    throw new Error(
      `Env "${name}" not found. Create it with: claude-venv init ${name}`,
    );
  }

  const manifest = loadManifest(manifestPath);
  const built = buildOverlay(manifest);

  const args = [
    "--mcp-config",
    built.mcpConfigPath,
    "--strict-mcp-config",
    ...(manifest.inheritBundled ? [] : ["--bare"]),
    ...options.passthrough,
  ];

  const env = {
    ...process.env,
    CLAUDE_CONFIG_DIR: envOverlayDir(name),
    CLAUDE_VENV: name,
  };

  if (options.dryRun) {
    process.stdout.write(`Would exec: claude ${args.join(" ")}\n`);
    process.stdout.write(`  CLAUDE_CONFIG_DIR=${env.CLAUDE_CONFIG_DIR}\n`);
    process.stdout.write(`  skills:  ${built.skills.map((s) => s.id).join(", ") || "(none)"}\n`);
    process.stdout.write(`  plugins: ${built.plugins.map((p) => p.id).join(", ") || "(none)"}\n`);
    process.stdout.write(`  mcps:    ${built.mcps.map((m) => m.name).join(", ") || "(none)"}\n`);
    return 0;
  }

  return new Promise((resolve) => {
    const child = spawn("claude", args, {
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
      process.stderr.write(`Failed to spawn claude: ${err.message}\n`);
      resolve(127);
    });
  });
}
