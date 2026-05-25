import { existsSync, readFileSync } from "node:fs";
import { confirm, spinner, text, isCancel, cancel } from "@clack/prompts";
import { CLAUDE_USER_SETTINGS } from "../paths.js";
import {
  type AccountConnector,
  listAccountConnectors,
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

  const loader = spinner();
  loader.start("Probing account-level MCPs (claude mcp list)…");
  const accountConnectors = await listAccountConnectors();
  loader.stop(
    accountConnectors.length > 0
      ? `Detected ${accountConnectors.length} account-level MCP(s)`
      : "No account-level MCPs detected",
  );
  const settingsOptions = buildSettingsOptions(accountConnectors);
  const settingsActive = input.active
    ? flagsToList(input.inheritBundled, input.inheritSettings)
    : undefined;

  printAccountConnectorsHint(accountConnectors);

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
        options: settingsOptions,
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

    printSummary(state, accountConnectors);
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

const BUNDLED_SKILL_EXAMPLES = [
  "/run",
  "/verify",
  "/init",
  "/review",
  "/security-review",
  "/simplify",
  "/loop",
  "/schedule",
];

function buildSettingsOptions(connectors: AccountConnector[]) {
  const bundledHint =
    connectors.length > 0
      ? `keep bundled skills + ${connectors.length} account MCP(s) — all-or-nothing`
      : "keep bundled skills + account MCPs — all-or-nothing";

  const bundledDetails: string[] = [];
  bundledDetails.push(
    `bundled Claude Code skills (e.g. ${BUNDLED_SKILL_EXAMPLES.join(", ")}, ...)`,
  );
  if (connectors.length === 0) {
    bundledDetails.push("account MCPs from claude.ai OAuth: (none detected)");
  } else {
    for (const conn of connectors) {
      bundledDetails.push(
        `account MCP: ${conn.name}${conn.status ? ` (${conn.status})` : ""}`,
      );
    }
  }

  const settingsKeys = readUserSettingsKeys();
  const settingsDetails: string[] = [];
  if (settingsKeys.length === 0) {
    settingsDetails.push("(no ~/.claude/settings.json found)");
  } else {
    for (const key of settingsKeys) {
      const note =
        key === "enabledPlugins"
          ? " — always overridden by the env's plugins:"
          : "";
      settingsDetails.push(`${key}${note}`);
    }
  }

  return [
    {
      value: "inherit-bundled",
      label: "inherit-bundled",
      hint: bundledHint,
      details: bundledDetails,
    },
    {
      value: "inherit-settings",
      label: "inherit-settings",
      hint: "merge ~/.claude/settings.json keys into the overlay",
      details: settingsDetails,
    },
  ];
}

function readUserSettingsKeys(): string[] {
  if (!existsSync(CLAUDE_USER_SETTINGS)) return [];
  try {
    const parsed = JSON.parse(readFileSync(CLAUDE_USER_SETTINGS, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.keys(parsed);
    }
  } catch {
    // malformed JSON — skip details
  }
  return [];
}

function printAccountConnectorsHint(connectors: AccountConnector[]): void {
  if (connectors.length === 0) return;
  const bar = c.dim("│");
  writeOut("");
  writeOut(`${c.cyan("◆")}  ${c.bold("Account-level MCPs detected")} ${c.dim("(claude.ai OAuth)")}`);
  writeOut(bar);
  for (const conn of connectors) {
    writeOut(`${bar}  ${c.cyan("•")} ${conn.name}${conn.status ? c.dim(`  (${conn.status})`) : ""}`);
  }
  writeOut(bar);
  writeOut(
    `${bar}  ${c.dim("These ride on inherit-bundled — the Claude CLI has no per-connector toggle.")}`,
  );
  writeOut(
    `${bar}  ${c.dim("inherit-bundled: true → all included.   false → all stripped (via --bare).")}`,
  );
  writeOut("");
}

function flagsToList(inheritBundled: boolean, inheritSettings: boolean): string[] {
  const out: string[] = [];
  if (inheritBundled) out.push("inherit-bundled");
  if (inheritSettings) out.push("inherit-settings");
  return out;
}

function printSummary(state: ManifestInput, accountConnectors: AccountConnector[]): void {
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
  printAccountSection(bar, accountConnectors, state.inheritBundled);
  writeOut(bar);
}

function printAccountSection(
  bar: string,
  connectors: AccountConnector[],
  inheritBundled: boolean,
): void {
  if (connectors.length === 0) return;
  const verb = inheritBundled ? c.green("included") : c.yellow("stripped via --bare");
  writeOut(
    `${bar}  ${c.bold("account-mcps")}  ${c.dim(`(${connectors.length})`)}  ${verb}`,
  );
  for (const conn of connectors) {
    writeOut(`${bar}    ${c.cyan("•")} ${conn.name}`);
  }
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
