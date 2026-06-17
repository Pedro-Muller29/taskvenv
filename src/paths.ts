import { homedir } from "node:os";
import { join } from "node:path";

const HOME = homedir();

export const CLAUDE_HOME = join(HOME, ".claude");
export const CLAUDE_USER_CONFIG = join(HOME, ".claude.json");
export const CLAUDE_USER_SETTINGS = join(CLAUDE_HOME, "settings.json");
export const CLAUDE_SKILLS_DIR = join(CLAUDE_HOME, "skills");
export const CLAUDE_PLUGINS_CACHE = join(CLAUDE_HOME, "plugins", "cache");
export const CLAUDE_INSTALLED_PLUGINS = join(
  CLAUDE_HOME,
  "plugins",
  "installed_plugins.json",
);

export const VENV_HOME = join(HOME, ".taskvenv");
export const VENV_ENVS_DIR = join(VENV_HOME, "envs");
export const VENV_ACCOUNTS_FILE = join(VENV_HOME, "accounts.json");
export const VENV_KEYCHAIN_SERVICE = "taskvenv-token";

// Pre-rename locations (claude-venv → taskvenv), kept only for one-time,
// self-healing migration of existing installs. See migrate.ts / keychain/*.
export const LEGACY_VENV_HOME = join(HOME, ".claude-venv");
export const LEGACY_KEYCHAIN_SERVICE = "claude-venv-token";

export function envDir(name: string): string {
  return join(VENV_ENVS_DIR, name);
}

export function envManifest(name: string): string {
  return join(envDir(name), "env.yaml");
}

export function envOverlayDir(name: string): string {
  return join(envDir(name), ".claude");
}

export function envOverlaySkillsDir(name: string): string {
  return join(envOverlayDir(name), "skills");
}

export function envOverlaySettings(name: string): string {
  return join(envOverlayDir(name), "settings.json");
}

// The env's own plugin registry, materialized by Claude Code on first run under
// CLAUDE_CONFIG_DIR (= envOverlayDir). It is the source of truth for what the
// activated env actually loads, and can point at a different installPath/version
// than the global ~/.claude registry.
export function envInstalledPlugins(name: string): string {
  return join(envOverlayDir(name), "plugins", "installed_plugins.json");
}

export function envMcpConfig(name: string): string {
  return join(envDir(name), "mcp.json");
}

export function envLocalSkillsDir(name: string): string {
  return join(envOverlayDir(name), "skills");
}

export function envBinDir(name: string): string {
  return join(envDir(name), "bin");
}

export function envLocalSkillDir(name: string, skillId: string): string {
  return join(envLocalSkillsDir(name), skillId);
}
