import { existsSync, readFileSync } from "node:fs";
import { confirm, select, spinner, text, isCancel, cancel } from "@clack/prompts";
import { promptOutput } from "../prompt-theme.js";
import { type AccountMeta, loadAccounts } from "../accounts.js";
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
  settingsSnapshot: Record<string, unknown>;
  auth?: { account: string };
  /** Items currently persisted in the manifest — get an "active" badge in the wizard. */
  active?: {
    plugins: string[];
    skills: string[];
    mcps: string[];
    snapshotKeys: string[];
  };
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
    output: promptOutput,
  });
  abortIfCancelled(description);

  const auth = await pickAccount(input.auth?.account);

  const pluginOptions = listInstalledPlugins().map((p) => ({
    value: p.id,
    label: p.id,
  }));
  const skillOptions = listAvailableSkills(input.name).map((s) => ({
    value: s.id,
    label: s.id,
    hint: s.source === "local" ? "venv-local" : "global",
  }));
  const mcpOptionsFor = (sel: Record<string, string[]>) =>
    listAvailableMcps((sel.plugins ?? []).map((id) => resolvePlugin(id))).map((m) => ({
      value: m.name,
      label: m.name,
      hint: m.source === "plugin" ? `via ${m.pluginId}` : "user",
    }));

  const loader = spinner({ output: promptOutput });
  loader.start("Probing account-level MCPs (claude mcp list)…");
  const accountConnectors = await listAccountConnectors();
  loader.stop(
    accountConnectors.length > 0
      ? `Detected ${accountConnectors.length} account-level MCP(s)`
      : "No account-level MCPs detected",
  );

  const liveSettings = readUserSettings();
  const snapshotOptions = buildSnapshotOptions(liveSettings, input.settingsSnapshot);
  const settingsOptions = buildSettingsOptions(accountConnectors, liveSettings);
  const settingsActive = input.active
    ? flagsToList(input.inheritBundled, input.inheritSettings)
    : undefined;

  printAccountConnectorsHint(accountConnectors);

  let prev = {
    plugins: input.plugins,
    skills: input.skills,
    mcps: input.mcps,
    settings: flagsToList(input.inheritBundled, input.inheritSettings),
    "user-settings": Object.keys(input.settingsSnapshot),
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
      {
        key: "user-settings",
        label: "Freeze user-settings keys (snapshot at save time)",
        options: snapshotOptions,
        initial: prev["user-settings"],
        active: input.active?.snapshotKeys,
        emptyHint: "no ~/.claude/settings.json keys to snapshot",
      },
    ];

    const result = await runWizard(steps);
    if (!result) abort();

    const settingsPicked = new Set(result.selections.settings ?? []);
    const snapshotPicked = result.selections["user-settings"] ?? [];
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
      settingsSnapshot: captureSnapshot(
        snapshotPicked,
        liveSettings,
        input.settingsSnapshot,
      ),
      auth,
    };

    printSummary(state, accountConnectors);
    const ok = await confirm({
      message: input.confirmLabel,
      initialValue: true,
      output: promptOutput,
    });
    abortIfCancelled(ok);
    if (ok) return state;

    prev = {
      plugins: state.plugins,
      skills: state.skills,
      mcps: state.mcps,
      settings: flagsToList(state.inheritBundled, state.inheritSettings),
      "user-settings": Object.keys(state.settingsSnapshot),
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

function buildSettingsOptions(
  connectors: AccountConnector[],
  liveSettings: Record<string, unknown>,
) {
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

  const liveKeys = Object.keys(liveSettings);
  const settingsDetails: string[] = [];
  if (liveKeys.length === 0) {
    settingsDetails.push("(no ~/.claude/settings.json found)");
  } else {
    for (const key of liveKeys) {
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
      hint: "merge live ~/.claude/settings.json keys into the overlay (read on every run)",
      details: settingsDetails,
    },
  ];
}

function buildSnapshotOptions(
  liveSettings: Record<string, unknown>,
  currentSnapshot: Record<string, unknown>,
) {
  const liveKeys = new Set(
    Object.keys(liveSettings).filter((k) => k !== "enabledPlugins"),
  );
  const snapshotKeys = new Set(Object.keys(currentSnapshot));
  const all = new Set<string>([...liveKeys, ...snapshotKeys]);

  return [...all].sort().map((key) => {
    const inLive = liveKeys.has(key);
    const inSnap = snapshotKeys.has(key);
    const sourceValue = inLive ? liveSettings[key] : currentSnapshot[key];
    let hint: string;
    if (inLive && inSnap) {
      hint = "saved — re-saving refreshes from live";
    } else if (inLive) {
      hint = "live (not yet snapshotted)";
    } else {
      hint = "stale — no longer in ~/.claude/settings.json";
    }
    return {
      value: key,
      label: key,
      hint,
      details: previewValue(sourceValue),
    };
  });
}

function previewValue(value: unknown): string[] {
  let pretty: string;
  try {
    pretty = JSON.stringify(value, null, 2) ?? "undefined";
  } catch {
    pretty = String(value);
  }
  const lines = pretty.split("\n");
  if (lines.length <= 6) return lines;
  return [...lines.slice(0, 5), `… (+${lines.length - 5} more lines)`];
}

function captureSnapshot(
  pickedKeys: string[],
  liveSettings: Record<string, unknown>,
  currentSnapshot: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of pickedKeys) {
    if (key in liveSettings) {
      out[key] = liveSettings[key];
    } else if (key in currentSnapshot) {
      out[key] = currentSnapshot[key];
    }
  }
  return out;
}

async function pickAccount(
  current: string | undefined,
): Promise<{ account: string } | undefined> {
  const accounts = loadAccounts();
  const entries = Object.entries(accounts);
  if (entries.length === 0) {
    writeOut(
      c.dim(
        "  no accounts registered — using global claude.ai session. Add one with: taskvenv account add <name>",
      ),
    );
    return undefined;
  }
  const options: { value: string; label: string; hint?: string }[] = [
    {
      value: "__none__",
      label: "(none — use global claude.ai session)",
    },
    ...entries.map(([name, meta]) => ({
      value: name,
      label: name,
      hint: `${meta.email} · ${meta.orgName} · ${meta.subscriptionType}`,
    })),
  ];
  const chosen = await select({
    message: "Tie this venv to which account?",
    options,
    initialValue: current ?? "__none__",
    output: promptOutput,
  });
  abortIfCancelled(chosen);
  if (chosen === "__none__") return undefined;
  return { account: chosen as string };
}

function readUserSettings(): Record<string, unknown> {
  if (!existsSync(CLAUDE_USER_SETTINGS)) return {};
  try {
    const parsed = JSON.parse(readFileSync(CLAUDE_USER_SETTINGS, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // malformed JSON — treat as empty
  }
  return {};
}

function printAccountConnectorsHint(connectors: AccountConnector[]): void {
  if (connectors.length === 0) return;
  const bar = c.dim("│");
  writeOut("");
  writeOut(`${c.accent("◆")}  ${c.bold("Account-level MCPs detected")} ${c.dim("(claude.ai OAuth)")}`);
  writeOut(bar);
  for (const conn of connectors) {
    writeOut(`${bar}  ${c.dim("•")} ${conn.name}${conn.status ? c.dim(`  (${conn.status})`) : ""}`);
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
  writeOut(`${c.accent("◆")}  ${c.bold("Summary")}  ${c.dim(state.name)}`);
  writeOut(bar);
  writeOut(`${bar}  ${c.bold("description")}       ${state.description || c.dim("(empty)")}`);
  writeOut(`${bar}  ${c.bold("auth.account")}      ${authLabel(state.auth)}`);
  writeOut(`${bar}  ${c.bold("inherit-bundled")}   ${flagText(state.inheritBundled)}`);
  writeOut(`${bar}  ${c.bold("inherit-settings")}  ${flagText(state.inheritSettings)}`);
  printSection(bar, "plugins", state.plugins);
  printSection(bar, "skills", state.skills);
  printSection(bar, "mcps", state.mcps);
  printAccountSection(bar, accountConnectors, state.inheritBundled);
  printSection(bar, "settings-snapshot", Object.keys(state.settingsSnapshot));
  writeOut(bar);
}

function printAccountSection(
  bar: string,
  connectors: AccountConnector[],
  inheritBundled: boolean,
): void {
  if (connectors.length === 0) return;
  const verb = inheritBundled ? c.accent("included") : c.dim("stripped via --bare");
  writeOut(
    `${bar}  ${c.bold("account-mcps")}  ${c.dim(`(${connectors.length})`)}  ${verb}`,
  );
  for (const conn of connectors) {
    writeOut(`${bar}    ${c.dim("•")} ${conn.name}`);
  }
}

function flagText(value: boolean): string {
  return value ? c.accent("yes") : c.dim("no");
}

function authLabel(auth: { account: string } | undefined): string {
  if (!auth) return c.dim("(global session)");
  const meta = loadAccounts()[auth.account] as AccountMeta | undefined;
  if (!meta) return c.accent(`${auth.account} (not in registry)`);
  return `${c.accent(auth.account)} ${c.dim(`(${meta.email})`)}`;
}

function printSection(bar: string, label: string, items: string[]): void {
  if (items.length === 0) {
    writeOut(`${bar}  ${c.bold(label)}      ${c.dim("(none)")}`);
    return;
  }
  writeOut(`${bar}  ${c.bold(label)}  ${c.dim(`(${items.length})`)}`);
  for (const item of items) {
    writeOut(`${bar}    ${c.dim("•")} ${item}`);
  }
}

function filterMcpsByPlugins(mcps: string[], pluginIds: string[]): string[] {
  const resolved = pluginIds.map((id) => resolvePlugin(id));
  const available = new Set(listAvailableMcps(resolved).map((m) => m.name));
  return mcps.filter((m) => available.has(m));
}

function abortIfCancelled(value: unknown): void {
  if (isCancel(value)) abort();
}

function abort(): never {
  cancel("aborted.", { output: promptOutput });
  process.exit(0);
}
