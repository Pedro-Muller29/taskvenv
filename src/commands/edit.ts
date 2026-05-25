import { existsSync, writeFileSync } from "node:fs";
import { envManifest } from "../paths.js";
import { loadManifest } from "../manifest.js";
import { c, sym, writeOut } from "../ui.js";
import { renderManifest } from "./init-manifest.js";
import { configureInteractive } from "./configure.js";

export async function editCommand(name: string): Promise<void> {
  const manifestPath = envManifest(name);
  if (!existsSync(manifestPath)) {
    throw new Error(`Env "${name}" not found at ${manifestPath}`);
  }
  if (!process.stdin.isTTY) {
    throw new Error(`"edit" requires an interactive terminal (stdin must be a TTY).`);
  }

  const current = loadManifest(manifestPath);
  const updated = await configureInteractive({
    name: current.name,
    description: current.description ?? "",
    inheritBundled: current.inheritBundled,
    inheritSettings: current.inheritSettings,
    plugins: current.plugins,
    skills: current.skills,
    mcps: current.mcps,
    settingsSnapshot: current.settingsSnapshot,
    auth: current.auth,
    active: {
      plugins: current.plugins,
      skills: current.skills,
      mcps: current.mcps,
      snapshotKeys: Object.keys(current.settingsSnapshot),
    },
    confirmLabel: "Save changes?",
  });

  writeFileSync(manifestPath, renderManifest(updated));
  writeOut(`${sym.ok} Saved ${c.bold(name)} ${c.dim(`(${manifestPath})`)}`);
}
