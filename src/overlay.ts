import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { loadAccounts } from "./accounts.js";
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
  const plugins = manifest.plugins.map((id) => resolvePlugin(id, manifest.name));
  const skills = manifest.skills.map((id) => resolveSkill(id, manifest.name));
  const mcps = manifest.mcps.map((n) => resolveMcp(n, plugins));

  const overlayDir = envOverlayDir(manifest.name);
  mkdirSync(overlayDir, { recursive: true });

  writeUserStateFile(manifest, overlayDir);
  syncSkillsDir(manifest.name, skills);
  writeSettingsOverlay(manifest, plugins);
  const mcpConfigPath = writeMcpConfig(manifest.name, mcps);

  return { overlayDir, mcpConfigPath, skills, plugins, mcps };
}

function writeUserStateFile(manifest: Manifest, overlayDir: string): void {
  if (!existsSync(CLAUDE_USER_CONFIG)) return;
  const target = join(overlayDir, ".claude.json");
  // The overlay dir is no longer wiped each run, so a prior symlink/file may
  // exist: symlinkSync would throw EEXIST and writeFileSync would follow an
  // existing symlink into the user's real ~/.claude.json. Clear it first.
  rmSync(target, { force: true });
  if (!manifest.auth) {
    symlinkSync(CLAUDE_USER_CONFIG, target, "file");
    return;
  }
  const account = loadAccounts()[manifest.auth.account];
  if (!account) {
    throw new Error(
      `Manifest references account "${manifest.auth.account}" which is not registered. ` +
        `Run: taskvenv account add ${manifest.auth.account}`,
    );
  }
  const global = JSON.parse(readFileSync(CLAUDE_USER_CONFIG, "utf8"));
  global.oauthAccount = {
    emailAddress: account.email,
    organizationUuid: account.orgId,
    organizationName: account.orgName,
    organizationType: account.subscriptionType
      ? `claude_${account.subscriptionType}`
      : undefined,
  };
  delete global.userID;
  writeFileSync(target, JSON.stringify(global, null, 2) + "\n", { mode: 0o600 });
}

function lstatSafe(p: string) {
  try {
    return lstatSync(p);
  } catch {
    return undefined;
  }
}

// Idempotent skills sync. Venv-local skills are real dirs living directly at
// <skillsDir>/<id>, so we must not wipe the dir wholesale. Purge only entries
// not in the manifest, leave local skills untouched, and (re)link globals.
function syncSkillsDir(envName: string, skills: ResolvedSkill[]): void {
  const dir = envOverlaySkillsDir(envName);
  mkdirSync(dir, { recursive: true });

  const wantedIds = new Set(skills.map((s) => s.id));
  for (const entry of readdirSync(dir)) {
    if (!wantedIds.has(entry)) {
      rmSync(join(dir, entry), { recursive: true, force: true });
    }
  }

  for (const skill of skills) {
    const target = join(dir, skill.id);
    if (skill.source === "local") continue; // already a real dir, preserved above
    // lstatSafe catches dangling symlinks that existsSync would miss.
    if (lstatSafe(target)) rmSync(target, { recursive: true, force: true });
    symlinkSync(skill.path, target, "dir");
  }
}

function writeSettingsOverlay(
  manifest: Manifest,
  plugins: ResolvedPlugin[],
): void {
  const base: Record<string, unknown> = manifest.inheritSettings
    ? readJsonIfExists(CLAUDE_USER_SETTINGS) ?? {}
    : {};

  for (const [key, value] of Object.entries(manifest.settingsSnapshot)) {
    base[key] = value;
  }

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
