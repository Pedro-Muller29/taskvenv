import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { envManifest, envOverlayDir } from "../paths.js";
import { loadManifest } from "../manifest.js";
import { buildOverlay } from "../overlay.js";
import { listAccountConnectorsSync } from "../resolver.js";
import { c, writeErr, writeOut } from "../ui.js";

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
    writeOut(`${c.bold("would exec:")} ${c.cyan(`claude ${args.join(" ")}`)}`);
    writeOut(`  ${c.dim("CLAUDE_CONFIG_DIR=")}${env.CLAUDE_CONFIG_DIR}`);
    writeOut(`  ${c.dim("skills: ")} ${built.skills.map((s) => s.id).join(", ") || c.dim("(none)")}`);
    writeOut(`  ${c.dim("plugins:")} ${built.plugins.map((p) => p.id).join(", ") || c.dim("(none)")}`);
    writeOut(`  ${c.dim("mcps:   ")} ${built.mcps.map((m) => m.name).join(", ") || c.dim("(none)")}`);
    const connectors = listAccountConnectorsSync();
    if (connectors.length > 0) {
      const verb = manifest.inheritBundled
        ? c.green("included")
        : c.yellow("stripped (--bare)");
      const names = connectors.map((conn) => conn.name).join(", ");
      writeOut(`  ${c.dim("account:")} ${verb} ${c.dim(`— ${names}`)}`);
    }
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
      writeErr(`failed to spawn claude: ${err.message}`);
      resolve(127);
    });
  });
}
