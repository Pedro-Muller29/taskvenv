import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { envDir, envManifest } from "../paths.js";
import { c, sym, writeOut } from "../ui.js";
import { bareTemplate, renderManifest } from "./init-manifest.js";
import { configureInteractive } from "./configure.js";

export interface InitOptions {
  bare: boolean;
}

export async function initCommand(name: string, options: InitOptions): Promise<void> {
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
    throw new Error(
      `Invalid env name "${name}". Use letters, numbers, ".", "_", or "-".`,
    );
  }

  const dir = envDir(name);
  const manifestPath = envManifest(name);

  if (existsSync(manifestPath)) {
    throw new Error(`Env "${name}" already exists at ${manifestPath}`);
  }

  const interactive = !options.bare && process.stdin.isTTY;
  const content = interactive
    ? renderManifest(
        await configureInteractive({
          name,
          description: "",
          inheritBundled: true,
          inheritSettings: true,
          plugins: [],
          skills: [],
          mcps: [],
          settingsSnapshot: {},
          auth: undefined,
          confirmLabel: "Create env with these settings?",
        }),
      )
    : bareTemplate(name);

  mkdirSync(dir, { recursive: true });
  writeFileSync(manifestPath, content);

  writeOut(`${sym.ok} Created env ${c.bold(name)} ${c.dim(`(${manifestPath})`)}`);
  writeOut(
    `  ${c.dim("edit the manifest, then run:")} ${c.cyan(`claude-venv run ${name}`)}`,
  );
}
