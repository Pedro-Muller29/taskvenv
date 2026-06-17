import { execFile, execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
import {
  CLAUDE_INSTALLED_PLUGINS,
  CLAUDE_PLUGINS_CACHE,
  CLAUDE_SKILLS_DIR,
  CLAUDE_USER_CONFIG,
  envInstalledPlugins,
  envLocalSkillDir,
  envLocalSkillsDir,
} from "./paths.js";

export type SkillSource = "local" | "global";

export interface ResolvedSkill {
  id: string;
  path: string;
  source: SkillSource;
}

export interface AvailableSkill {
  id: string;
  source: SkillSource;
}

export interface ResolvedMcp {
  name: string;
  config: Record<string, unknown>;
  source: "user" | "plugin";
}

export type PluginSource = "env" | "global";

export interface ResolvedPlugin {
  id: string;
  installPath: string;
  // "env": resolved from the env's own registry (what activation will load).
  // "global": only the global ~/.claude registry has it — the env will
  // materialize its own copy (possibly a different version) on first run.
  source: PluginSource;
}

// A real (non-symlink) directory. After the storage refactor an env-local
// skill path may be a real dir (source "local") or a symlink reflecting a
// global skill (source "global"); lstatSync does not follow symlinks, so a
// symlink's isDirectory() is false here and is correctly excluded.
function isRealDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

export function resolveSkill(id: string, envName?: string): ResolvedSkill {
  if (envName) {
    const localPath = envLocalSkillDir(envName, id);
    if (isRealDir(localPath)) {
      return { id, path: localPath, source: "local" };
    }
  }
  const globalPath = join(CLAUDE_SKILLS_DIR, id);
  if (existsSync(globalPath) && statSync(globalPath).isDirectory()) {
    return { id, path: globalPath, source: "global" };
  }
  const localHint = envName
    ? ` or ${envLocalSkillDir(envName, id)}`
    : "";
  throw new Error(
    `Skill "${id}" not found at ${globalPath}${localHint}. ` +
      `Standalone skills live in ~/.claude/skills/ or, when installed per-venv, ` +
      `in ~/.taskvenv/envs/<name>/skills/. ` +
      `If "${id}" is a plugin skill (e.g. "claude-md-management:claude-md-improver"), ` +
      `enable its plugin under "plugins:" instead.`,
  );
}

export function resolvePlugin(id: string, envName?: string): ResolvedPlugin {
  // Prefer the env's own registry: at runtime `taskvenv run` points
  // CLAUDE_CONFIG_DIR at envOverlayDir, so Claude Code loads plugins from there
  // — a different installPath (and often a different marketplace commit) than
  // the global registry. Fall back to global when the env has not been run yet
  // (registry absent) or simply does not list this plugin.
  if (envName) {
    const fromEnv = findInstalledPlugin(envInstalledPlugins(envName), id);
    if (fromEnv) {
      return { id: fromEnv.fullId, installPath: fromEnv.installPath, source: "env" };
    }
  }
  const fromGlobal = findInstalledPlugin(CLAUDE_INSTALLED_PLUGINS, id);
  if (!fromGlobal) {
    throw new Error(
      `Plugin "${id}" is not installed. Run "claude plugin install ${id}" first, ` +
        `or check ~/.claude/plugins/installed_plugins.json.`,
    );
  }
  return {
    id: fromGlobal.fullId,
    installPath: fromGlobal.installPath,
    source: "global",
  };
}

// Look up a plugin in a given installed_plugins.json by exact id or by the
// short name before "@marketplace". Returns null when the registry is absent or
// has no such plugin; throws only when a matched entry is structurally broken.
function findInstalledPlugin(
  registryPath: string,
  id: string,
): { fullId: string; installPath: string } | null {
  const installed = readInstalledPlugins(registryPath);
  const match = Object.entries(installed).find(([key]) => {
    return key === id || key.split("@")[0] === id;
  });
  if (!match) return null;
  const [fullId, installs] = match;
  const head = installs[0];
  if (!head?.installPath) {
    throw new Error(`Plugin "${fullId}" has no installPath in installed_plugins.json`);
  }
  return { fullId, installPath: head.installPath };
}

export function resolveMcp(
  name: string,
  enabledPlugins: ResolvedPlugin[],
): ResolvedMcp {
  const userServers = readUserMcpServers();
  const userMatch = userServers[name];
  if (userMatch) {
    return { name, config: userMatch, source: "user" };
  }

  for (const plugin of enabledPlugins) {
    const servers = readPluginMcpServers(plugin.installPath);
    if (servers[name]) {
      return {
        name,
        config: servers[name] as Record<string, unknown>,
        source: "plugin",
      };
    }
  }

  const userNames = Object.keys(userServers);
  const pluginNames = enabledPlugins.flatMap((p) =>
    Object.keys(readPluginMcpServers(p.installPath)),
  );
  throw new Error(
    `MCP server "${name}" not found.\n` +
      `  Available in ~/.claude.json: ${userNames.join(", ") || "(none)"}\n` +
      `  Available via enabled plugins: ${pluginNames.join(", ") || "(none)"}`,
  );
}

interface InstalledPluginEntry {
  installPath: string;
  scope?: string;
}

function readInstalledPlugins(
  registryPath: string,
): Record<string, InstalledPluginEntry[]> {
  if (!existsSync(registryPath)) return {};
  const parsed = readJson(registryPath);
  return (parsed?.plugins ?? {}) as Record<string, InstalledPluginEntry[]>;
}

function readUserMcpServers(): Record<string, Record<string, unknown>> {
  if (!existsSync(CLAUDE_USER_CONFIG)) return {};
  const parsed = readJson(CLAUDE_USER_CONFIG);
  return (parsed?.mcpServers ?? {}) as Record<string, Record<string, unknown>>;
}

function readJson(path: string): any {
  return JSON.parse(readFileSync(path, "utf8"));
}

function readPluginMcpServers(
  installPath: string,
): Record<string, Record<string, unknown>> {
  const file = join(installPath, ".mcp.json");
  if (!existsSync(file)) return {};
  const parsed = readJson(file);
  if (parsed && typeof parsed === "object") {
    const wrapped = (parsed as { mcpServers?: unknown }).mcpServers;
    if (wrapped && typeof wrapped === "object" && !Array.isArray(wrapped)) {
      return wrapped as Record<string, Record<string, unknown>>;
    }
    return parsed as Record<string, Record<string, unknown>>;
  }
  return {};
}

export function listAvailableSkills(envName?: string): AvailableSkill[] {
  const seen = new Map<string, SkillSource>();
  if (envName) {
    const localDir = envLocalSkillsDir(envName);
    if (existsSync(localDir)) {
      for (const entry of readdirSync(localDir)) {
        if (isRealDir(join(localDir, entry))) {
          seen.set(entry, "local");
        }
      }
    }
  }
  if (existsSync(CLAUDE_SKILLS_DIR)) {
    for (const entry of readdirSync(CLAUDE_SKILLS_DIR)) {
      if (seen.has(entry)) continue;
      if (statSync(join(CLAUDE_SKILLS_DIR, entry)).isDirectory()) {
        seen.set(entry, "global");
      }
    }
  }
  return [...seen.entries()].map(([id, source]) => ({ id, source }));
}

// The catalog of plugins installed globally — the menu `configure` offers when
// building a manifest, before any env exists to resolve against.
export function listInstalledPlugins(): ResolvedPlugin[] {
  const installed = readInstalledPlugins(CLAUDE_INSTALLED_PLUGINS);
  const result: ResolvedPlugin[] = [];
  for (const [fullId, installs] of Object.entries(installed)) {
    const head = installs[0];
    if (head?.installPath) {
      result.push({ id: fullId, installPath: head.installPath, source: "global" });
    }
  }
  return result;
}

export interface AccountConnector {
  name: string;
  url?: string;
  status?: string;
}

// Account-level MCPs (claude.ai Gmail, Drive, ClickUp, etc.) come from the
// user's claude.ai OAuth session, not from any local JSON. They're listed
// only via `claude mcp list` and toggled all-or-nothing by --bare.
// `claude mcp list` runs health checks against each server, so this can
// take several seconds — callers should wrap in a spinner.
export async function listAccountConnectors(): Promise<AccountConnector[]> {
  let stdout: string;
  try {
    const result = await execFileAsync("claude", ["mcp", "list"], {
      encoding: "utf8",
      timeout: 15_000,
    });
    stdout = result.stdout;
  } catch {
    return [];
  }
  return parseAccountConnectors(stdout);
}

// Sync variant kept for callers (show, run --dry-run) where a spinner
// would obscure the rest of the output.
export function listAccountConnectorsSync(): AccountConnector[] {
  let stdout: string;
  try {
    stdout = execFileSync("claude", ["mcp", "list"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 15_000,
    });
  } catch {
    return [];
  }
  return parseAccountConnectors(stdout);
}

function parseAccountConnectors(stdout: string): AccountConnector[] {
  const result: AccountConnector[] = [];
  for (const line of stdout.split("\n")) {
    const match = line.match(/^claude\.ai (.+?):\s+(\S+)(?:\s+-\s+(.+))?$/);
    if (!match) continue;
    result.push({
      name: `claude.ai ${match[1]!.trim()}`,
      url: match[2],
      status: match[3]?.trim(),
    });
  }
  return result;
}

export function listAvailableMcps(plugins: ResolvedPlugin[]): {
  name: string;
  source: "user" | "plugin";
  pluginId?: string;
}[] {
  const result: { name: string; source: "user" | "plugin"; pluginId?: string }[] = [];
  const seen = new Set<string>();
  for (const name of Object.keys(readUserMcpServers())) {
    if (seen.has(name)) continue;
    seen.add(name);
    result.push({ name, source: "user" });
  }
  for (const plugin of plugins) {
    for (const name of Object.keys(readPluginMcpServers(plugin.installPath))) {
      if (seen.has(name)) continue;
      seen.add(name);
      result.push({ name, source: "plugin", pluginId: plugin.id });
    }
  }
  return result;
}
