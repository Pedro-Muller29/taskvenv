import { existsSync, rmSync } from "node:fs";
import { confirm, isCancel } from "@clack/prompts";
import { promptOutput } from "../prompt-theme.js";
import { envDir, envManifest } from "../paths.js";
import { c, sym, writeOut } from "../ui.js";
import { resolveEnvName } from "../env-name.js";

export interface DeleteOptions {
  yes: boolean;
}

export async function deleteCommand(
  nameArg: string | undefined,
  options: DeleteOptions,
): Promise<void> {
  const name = resolveEnvName(nameArg);
  const dir = envDir(name);
  if (!existsSync(envManifest(name))) {
    throw new Error(`Env "${name}" not found at ${dir}`);
  }

  if (!options.yes) {
    if (!process.stdin.isTTY) {
      throw new Error(
        `Refusing to delete "${name}" without --yes when stdin is not a TTY`,
      );
    }
    const answer = await confirm({
      message: `Delete env "${name}" and its overlay at ${dir}?`,
      initialValue: false,
      output: promptOutput,
    });
    if (isCancel(answer) || !answer) {
      writeOut(c.dim("aborted."));
      return;
    }
  }

  rmSync(dir, { recursive: true, force: true });
  writeOut(`${sym.ok} Deleted ${c.bold(name)} ${c.dim(`(${dir})`)}`);
}
