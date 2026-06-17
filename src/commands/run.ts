import { spawn, type StdioOptions } from "node:child_process";
import { existsSync } from "node:fs";
import type { Writable } from "node:stream";
import { envManifest, envOverlayDir } from "../paths.js";
import { loadManifest } from "../manifest.js";
import { buildOverlay } from "../overlay.js";
import { AccountError, getToken, loadAccounts } from "../accounts.js";
import { listAccountConnectorsSync } from "../resolver.js";
import { c, writeErr, writeOut } from "../ui.js";
import { resolveEnvName } from "../env-name.js";

export interface RunOptions {
  dryRun?: boolean;
  passthrough: string[];
}

export async function runCommand(
  nameArg: string | undefined,
  options: RunOptions,
): Promise<number> {
  const name = resolveEnvName(nameArg);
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

  // When run is invoked from inside an activated subshell, the token is already
  // present as an inherited env var and must not be re-fetched or stripped.
  const insideActivate =
    process.env.CLAUDE_VENV === name &&
    typeof process.env.CLAUDE_CODE_OAUTH_TOKEN === "string" &&
    process.env.CLAUDE_CODE_OAUTH_TOKEN.length > 0;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CLAUDE_CONFIG_DIR: envOverlayDir(name),
    CLAUDE_VENV: name,
  };
  delete env.CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR;

  let token: string | undefined;
  if (insideActivate) {
    // Token is already inherited; leave it in env so it propagates to the child
    // and skip the keychain/FD3 delivery path entirely.
  } else {
    // Strip any inherited token var so the FD path is the single source of truth.
    delete env.CLAUDE_CODE_OAUTH_TOKEN;
    if (manifest.auth) {
      const meta = loadAccounts()[manifest.auth.account];
      if (!meta) {
        throw new Error(
          `Env "${name}" references account "${manifest.auth.account}" which is not registered. ` +
            `Run: claude-venv account add ${manifest.auth.account}`,
        );
      }
      try {
        token = getToken(manifest.auth.account);
      } catch (err) {
        if (err instanceof AccountError) throw new Error(err.message);
        throw err;
      }
      // FD 3 in the child = stdio[3] from the parent. Child reads token from there.
      env.CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR = "3";
    }
  }

  if (options.dryRun) {
    writeOut(`${c.bold("would exec:")} ${c.cyan(`claude ${args.join(" ")}`)}`);
    writeOut(`  ${c.dim("CLAUDE_CONFIG_DIR=")}${env.CLAUDE_CONFIG_DIR}`);
    if (manifest.auth) {
      const meta = loadAccounts()[manifest.auth.account];
      writeOut(
        `  ${c.dim("auth:   ")} token via FD 3 ${c.dim(`(account=${manifest.auth.account}, ${meta?.email ?? "?"})`)}`,
      );
    }
    writeOut(`  ${c.dim("skills: ")} ${built.skills.map((s) => s.id).join(", ") || c.dim("(none)")}`);
    writeOut(`  ${c.dim("plugins:")} ${built.plugins.map((p) => p.id).join(", ") || c.dim("(none)")}`);
    writeOut(`  ${c.dim("mcps:   ")} ${built.mcps.map((m) => m.name).join(", ") || c.dim("(none)")}`);
    const connectors = listAccountConnectorsSync();
    if (connectors.length > 0) {
      const verb = manifest.inheritBundled
        ? c.green("included")
        : c.yellow("stripped (--bare)");
      const names = connectors.map((conn) => conn.name).join(", ");
      writeOut(`  ${c.dim("acct-mcps:")} ${verb} ${c.dim(`— ${names}`)}`);
    }
    return 0;
  }

  const stdio: StdioOptions = token
    ? ["inherit", "inherit", "inherit", "pipe"]
    : "inherit";

  return new Promise((resolve) => {
    const child = spawn("claude", args, { env, stdio });
    if (token) {
      const pipe = child.stdio[3] as Writable | null;
      if (!pipe) {
        writeErr("failed to open token FD pipe");
        resolve(1);
        return;
      }
      pipe.on("error", () => {
        /* ignore EPIPE if claude exits before draining */
      });
      pipe.write(token);
      pipe.end();
    }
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
