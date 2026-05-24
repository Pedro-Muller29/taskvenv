import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  CLAUDE_INSTALLED_PLUGINS,
  CLAUDE_PLUGINS_CACHE,
  CLAUDE_SKILLS_DIR,
  CLAUDE_USER_CONFIG,
} from "./paths.js";

export interface ResolvedSkill {
  id: string;
  path: string;
}

export interface ResolvedMcp {
  name: string;
  config: Record<string, unknown>;
  source: "user" | "plugin";
}

export interface ResolvedPlugin {
  id: string;
  installPath: string;
}

export function resolveSkill(id: string): ResolvedSkill {
  const path = join(CLAUDE_SKILLS_DIR, id);
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error(
      `Skill "${id}" not found at ${path}. Standalone skills live in ~/.claude/skills/. ` +
        `If "${id}" is a plugin skill (e.g. "claude-md-management:claude-md-improver"), ` +
        `enable its plugin under "plugins:" instead.`,
    );
  }
  return { id, path };
}

export function resolvePlugin(id: string): ResolvedPlugin {
  const installed = readInstalledPlugins();
  const match = Object.entries(installed).find(([key]) => {
    return key === id || key.split("@")[0] === id;
  });
  if (!match) {
    throw new Error(
      `Plugin "${id}" is not installed. Run "claude plugin install ${id}" first, ` +
        `or check ~/.claude/plugins/installed_plugins.json.`,
    );
  }
  const [fullId, installs] = match;
  const head = installs[0];
  if (!head?.installPath) {
    throw new Error(`Plugin "${fullId}" has no installPath in installed_plugins.json`);
  }
  return { id: fullId, installPath: head.installPath };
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

function readInstalledPlugins(): Record<string, InstalledPluginEntry[]> {
  if (!existsSync(CLAUDE_INSTALLED_PLUGINS)) return {};
  const parsed = readJson(CLAUDE_INSTALLED_PLUGINS);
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

export function listAvailableSkills(): string[] {
  if (!existsSync(CLAUDE_SKILLS_DIR)) return [];
  return readdirSync(CLAUDE_SKILLS_DIR).filter((entry) => {
    return statSync(join(CLAUDE_SKILLS_DIR, entry)).isDirectory();
  });
}

export function listInstalledPlugins(): ResolvedPlugin[] {
  const installed = readInstalledPlugins();
  const result: ResolvedPlugin[] = [];
  for (const [fullId, installs] of Object.entries(installed)) {
    const head = installs[0];
    if (head?.installPath) {
      result.push({ id: fullId, installPath: head.installPath });
    }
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
