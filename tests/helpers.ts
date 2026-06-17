import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const cli = join(root, "dist", "cli.js");

export interface CliResult {
  status: number;
  stdout: string;
  stderr: string;
}

/**
 * Run the built CLI as a child process against a throwaway HOME, so every test
 * gets an isolated ~/.taskvenv and ~/.claude and never touches the real ones.
 *
 * PATH is restricted to an empty dir: the CLI is launched via the absolute node
 * binary, and stripping PATH means `show`'s `claude mcp list` probe fails fast
 * with ENOENT instead of hanging on a real install.
 */
export function runCli(
  args: string[],
  opts: { home?: string; cwd?: string; env?: NodeJS.ProcessEnv } = {},
): CliResult {
  const home = opts.home ?? makeTempHome();
  const emptyPath = mkdtempSync(join(tmpdir(), "taskvenv-path-"));
  try {
    const res = spawnSync(process.execPath, [cli, ...args], {
      cwd: opts.cwd ?? home,
      encoding: "utf8",
      env: {
        HOME: home,
        USERPROFILE: home,
        PATH: emptyPath,
        ...opts.env,
      },
    });
    return {
      status: res.status ?? -1,
      stdout: res.stdout ?? "",
      stderr: res.stderr ?? "",
    };
  } finally {
    rmSync(emptyPath, { recursive: true, force: true });
  }
}

export function makeTempHome(): string {
  return mkdtempSync(join(tmpdir(), "taskvenv-home-"));
}

export function cleanup(...dirs: string[]): void {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
}
