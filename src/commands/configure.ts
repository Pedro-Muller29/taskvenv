import { confirm, text, isCancel, cancel } from "@clack/prompts";
import {
  listAvailableMcps,
  listAvailableSkills,
  listInstalledPlugins,
  resolvePlugin,
} from "../resolver.js";
import { c, writeOut } from "../ui.js";
import { type ManifestInput } from "./init-manifest.js";
import { type WizardStep, runWizard } from "./init-wizard.js";

export interface ConfigureInput {
  name: string;
  description: string;
  inheritBundled: boolean;
  inheritSettings: boolean;
  plugins: string[];
  skills: string[];
  mcps: string[];
  /** Items currently persisted in the manifest — get an "active" badge in the wizard. */
  active?: { plugins: string[]; skills: string[]; mcps: string[] };
  /** Label for the final confirm prompt. */
  confirmLabel: string;
}

export async function configureInteractive(
  input: ConfigureInput,
): Promise<ManifestInput> {
  const description = await text({
    message: "Description (optional):",
    placeholder: "",
    defaultValue: "",
    initialValue: input.description,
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

  const settingsActive = input.active
    ? flagsToList(input.inheritBundled, input.inheritSettings)
    : undefined;

  let prev = {
    plugins: input.plugins,
    skills: input.skills,
    mcps: input.mcps,
    settings: flagsToList(input.inheritBundled, input.inheritSettings),
  };
  while (true) {
    const steps: WizardStep[] = [
      {
        key: "plugins",
        label: "Plugins to enable",
        options: pluginOptions,
        initial: prev.plugins,
        active: input.active?.plugins,
        emptyHint: "no plugins installed globally",
      },
      {
        key: "skills",
        label: "Standalone skills to include",
        options: skillOptions,
        initial: prev.skills,
        active: input.active?.skills,
        emptyHint: "no standalone skills in ~/.claude/skills/",
      },
      {
        key: "mcps",
        label: "MCP servers",
        options: mcpOptionsFor,
        initial: prev.mcps,
        active: input.active?.mcps,
        emptyHint: "no MCP servers in ~/.claude.json or enabled plugins",
      },
      {
        key: "settings",
        label: "Inheritance settings",
        options: SETTINGS_OPTIONS,
        initial: prev.settings,
        active: settingsActive,
        emptyHint: "(no settings available)",
      },
    ];

    const result = await runWizard(steps);
    if (!result) abort();

    const settingsPicked = new Set(result.selections.settings ?? []);
    const state: ManifestInput = {
      name: input.name,
      description: typeof description === "string" ? description.trim() : "",
      inheritBundled: settingsPicked.has("inherit-bundled"),
      inheritSettings: settingsPicked.has("inherit-settings"),
      plugins: result.selections.plugins ?? [],
      skills: result.selections.skills ?? [],
      mcps: filterMcpsByPlugins(
        result.selections.mcps ?? [],
        result.selections.plugins ?? [],
      ),
    };

    printSummary(state);
    const ok = await confirm({ message: input.confirmLabel, initialValue: true });
    abortIfCancelled(ok);
    if (ok) return state;

    prev = {
      plugins: state.plugins,
      skills: state.skills,
      mcps: state.mcps,
      settings: flagsToList(state.inheritBundled, state.inheritSettings),
    };
    writeOut(c.dim("  reopening wizard…"));
  }
}

const SETTINGS_OPTIONS = [
  {
    value: "inherit-bundled",
    label: "inherit-bundled",
    hint: "keep bundled Claude Code skills (/run, /verify, etc.)",
  },
  {
    value: "inherit-settings",
    label: "inherit-settings",
    hint: "merge ~/.claude/settings.json (theme, keybindings, permissions)",
  },
];

function flagsToList(inheritBundled: boolean, inheritSettings: boolean): string[] {
  const out: string[] = [];
  if (inheritBundled) out.push("inherit-bundled");
  if (inheritSettings) out.push("inherit-settings");
  return out;
}

function printSummary(state: ManifestInput): void {
  const bar = c.dim("│");
  writeOut("");
  writeOut(`${c.cyan("◆")}  ${c.bold("Summary")}  ${c.dim(state.name)}`);
  writeOut(bar);
  writeOut(`${bar}  ${c.bold("description")}       ${state.description || c.dim("(empty)")}`);
  writeOut(`${bar}  ${c.bold("inherit-bundled")}   ${flagText(state.inheritBundled)}`);
  writeOut(`${bar}  ${c.bold("inherit-settings")}  ${flagText(state.inheritSettings)}`);
  printSection(bar, "plugins", state.plugins);
  printSection(bar, "skills", state.skills);
  printSection(bar, "mcps", state.mcps);
  writeOut(bar);
}

function flagText(value: boolean): string {
  return value ? c.green("yes") : c.dim("no");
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
