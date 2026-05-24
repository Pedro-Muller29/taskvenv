import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { envDir, envManifest } from "../paths.js";

export function initCommand(name: string): void {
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

  mkdirSync(dir, { recursive: true });
  writeFileSync(manifestPath, manifestTemplate(name));

  process.stdout.write(`Created env "${name}" at ${manifestPath}\n`);
  process.stdout.write(
    `Edit the manifest, then run: claude-venv run ${name}\n`,
  );
}

function manifestTemplate(name: string): string {
  return `name: ${name}
description: ""

# When true (default), bundled Claude Code skills like /run, /verify remain available.
# Set to false to pass --bare and strip them entirely.
inherit-bundled: true

# When true (default), merges your ~/.claude/settings.json into the overlay (theme,
# keybindings, permissions). enabledPlugins is always overridden by "plugins:" below.
inherit-settings: true

# Plugins are whole-bundle whitelists. Each entry must already be installed globally.
plugins: []

# Standalone skills from ~/.claude/skills/ (by directory name).
# Plugin-namespaced skills (foo:bar) come automatically when "foo" is in plugins above.
skills: []

# MCP servers. Names resolve against ~/.claude.json mcpServers, then .mcp.json of
# enabled plugins. --strict-mcp-config is set, so only listed servers are loaded.
mcps: []
`;
}
