import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  CLAUDE_USER_CONFIG,
  CLAUDE_USER_SETTINGS,
  envMcpConfig,
  envOverlayDir,
  envOverlaySettings,
  envOverlaySkillsDir,
} from "./paths.js";
import type { Manifest } from "./manifest.js";
import {
  type ResolvedMcp,
  type ResolvedPlugin,
  type ResolvedSkill,
  resolveMcp,
  resolvePlugin,
  resolveSkill,
} from "./resolver.js";

export interface BuiltOverlay {
  overlayDir: string;
  mcpConfigPath: string;
  skills: ResolvedSkill[];
  plugins: ResolvedPlugin[];
  mcps: ResolvedMcp[];
}

export function buildOverlay(manifest: Manifest): BuiltOverlay {
  const plugins = manifest.plugins.map(resolvePlugin);
  const skills = manifest.skills.map(resolveSkill);
  const mcps = manifest.mcps.map((n) => resolveMcp(n, plugins));

  const overlayDir = envOverlayDir(manifest.name);
  rmSync(overlayDir, { recursive: true, force: true });
  mkdirSync(overlayDir, { recursive: true });

  linkUserStateFile(overlayDir);
  writeSkillsOverlay(manifest.name, skills);
  writeSettingsOverlay(manifest, plugins);
  const mcpConfigPath = writeMcpConfig(manifest.name, mcps);

  return { overlayDir, mcpConfigPath, skills, plugins, mcps };
}

function linkUserStateFile(overlayDir: string): void {
  if (!existsSync(CLAUDE_USER_CONFIG)) return;
  symlinkSync(CLAUDE_USER_CONFIG, join(overlayDir, ".claude.json"), "file");
}

function writeSkillsOverlay(envName: string, skills: ResolvedSkill[]): void {
  const dir = envOverlaySkillsDir(envName);
  mkdirSync(dir, { recursive: true });
  for (const skill of skills) {
    symlinkSync(skill.path, `${dir}/${skill.id}`, "dir");
  }
}

function writeSettingsOverlay(
  manifest: Manifest,
  plugins: ResolvedPlugin[],
): void {
  const base: Record<string, unknown> = manifest.inheritSettings
    ? readJsonIfExists(CLAUDE_USER_SETTINGS) ?? {}
    : {};

  const enabledPlugins: Record<string, boolean> = {};
  for (const plugin of plugins) {
    enabledPlugins[plugin.id] = true;
  }
  base.enabledPlugins = enabledPlugins;

  const dest = envOverlaySettings(manifest.name);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, JSON.stringify(base, null, 2) + "\n");
}

function writeMcpConfig(envName: string, mcps: ResolvedMcp[]): string {
  const mcpServers: Record<string, unknown> = {};
  for (const mcp of mcps) {
    mcpServers[mcp.name] = mcp.config;
  }
  const path = envMcpConfig(envName);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ mcpServers }, null, 2) + "\n");
  return path;
}

function readJsonIfExists(path: string): Record<string, unknown> | undefined {
  if (!existsSync(path)) return undefined;
  return JSON.parse(readFileSync(path, "utf8"));
}
