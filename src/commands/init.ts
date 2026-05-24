import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { confirm, text, isCancel, cancel } from "@clack/prompts";
import { envDir, envManifest } from "../paths.js";
import {
  listAvailableSkills,
  listAvailableMcps,
  listInstalledPlugins,
  resolvePlugin,
} from "../resolver.js";
import { c, sym, writeOut } from "../ui.js";
import {
  type ManifestInput,
  bareTemplate,
  renderManifest,
} from "./init-manifest.js";
import { type WizardStep, runWizard } from "./init-wizard.js";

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
    ? await buildInteractive(name)
    : bareTemplate(name);

  mkdirSync(dir, { recursive: true });
  writeFileSync(manifestPath, content);

  writeOut(`${sym.ok} Created env ${c.bold(name)} ${c.dim(`(${manifestPath})`)}`);
  writeOut(
    `  ${c.dim("edit the manifest, then run:")} ${c.cyan(`claude-venv run ${name}`)}`,
  );
}

async function buildInteractive(name: string): Promise<string> {
  const description = await text({
    message: "Description (optional):",
    placeholder: "",
    defaultValue: "",
  });
  abortIfCancelled(description);

  const pluginOptions = listInstalledPlugins().map((p) => ({
    value: p.id,
    label: p.id,
  }));
  const skillOptions = listAvailableSkills().map((id) => ({ value: id, label: id }));
  const mcpOptionsFor = (sel: Record<string, string[]>) =>
    listAvailableMcps((sel.plugins ?? []).map(resolvePlugin)).map((m) => ({
      value: m.name,
      label: m.name,
      hint: m.source === "plugin" ? `via ${m.pluginId}` : "user",
    }));

  let prev = { plugins: [] as string[], skills: [] as string[], mcps: [] as string[] };
  while (true) {
    const steps: WizardStep[] = [
      {
        key: "plugins",
        label: "Plugins to enable",
        options: pluginOptions,
        initial: prev.plugins,
        emptyHint: "no plugins installed globally",
      },
      {
        key: "skills",
        label: "Standalone skills to include",
        options: skillOptions,
        initial: prev.skills,
        emptyHint: "no standalone skills in ~/.claude/skills/",
      },
      {
        key: "mcps",
        label: "MCP servers",
        options: mcpOptionsFor,
        initial: prev.mcps,
        emptyHint: "no MCP servers in ~/.claude.json or enabled plugins",
      },
    ];

    const result = await runWizard(steps);
    if (!result) abort();

    const state: ManifestInput = {
      name,
      description: typeof description === "string" ? description.trim() : "",
      plugins: result.selections.plugins ?? [],
      skills: result.selections.skills ?? [],
      mcps: filterMcpsByPlugins(
        result.selections.mcps ?? [],
        result.selections.plugins ?? [],
      ),
    };

    printSummary(state);
    const ok = await confirm({
      message: "Create env with these settings?",
      initialValue: true,
    });
    abortIfCancelled(ok);
    if (ok) return renderManifest(state);

    prev = { plugins: state.plugins, skills: state.skills, mcps: state.mcps };
    writeOut(c.dim("  reopening wizard…"));
  }
}

function printSummary(state: ManifestInput): void {
  const bar = c.dim("│");
  writeOut("");
  writeOut(`${c.cyan("◆")}  ${c.bold("Summary")}  ${c.dim(state.name)}`);
  writeOut(bar);
  writeOut(`${bar}  ${c.bold("description")}  ${state.description || c.dim("(empty)")}`);
  printSection(bar, "plugins", state.plugins);
  printSection(bar, "skills", state.skills);
  printSection(bar, "mcps", state.mcps);
  writeOut(bar);
}

function printSection(bar: string, label: string, items: string[]): void {
  if (items.length === 0) {
    writeOut(`${bar}  ${c.bold(label)}      ${c.dim("(none)")}`);
    return;
  }
  writeOut(`${bar}  ${c.bold(label)}  ${c.dim(`(${items.length})`)}`);
  for (const item of items) {
    writeOut(`${bar}    ${c.cyan("•")} ${item}`);
  }
}

function filterMcpsByPlugins(mcps: string[], pluginIds: string[]): string[] {
  const resolved = pluginIds.map(resolvePlugin);
  const available = new Set(listAvailableMcps(resolved).map((m) => m.name));
  return mcps.filter((m) => available.has(m));
}

function abortIfCancelled(value: unknown): void {
  if (isCancel(value)) abort();
}

function abort(): never {
  cancel("aborted.");
  process.exit(0);
}

