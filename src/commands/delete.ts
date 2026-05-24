import { existsSync, rmSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { envDir, envManifest } from "../paths.js";

export interface DeleteOptions {
  yes: boolean;
}

export async function deleteCommand(
  name: string,
  options: DeleteOptions,
): Promise<void> {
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
    const confirmed = await confirm(
      `Delete env "${name}" and its overlay at ${dir}? [y/N]: `,
    );
    if (!confirmed) {
      process.stdout.write("Aborted.\n");
      return;
    }
  }

  rmSync(dir, { recursive: true, force: true });
  process.stdout.write(`Deleted "${name}" (${dir})\n`);
}

async function confirm(prompt: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(prompt)).trim().toLowerCase();
    return answer === "y" || answer === "yes";
  } finally {
    rl.close();
  }
}
