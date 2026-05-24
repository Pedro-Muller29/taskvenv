import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { envDir, envManifest } from "../paths.js";
import { c, sym, writeOut } from "../ui.js";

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

  writeOut(`${sym.ok} Created env ${c.bold(name)} ${c.dim(`(${manifestPath})`)}`);
  writeOut(
    `  ${c.dim("edit the manifest, then run:")} ${c.cyan(`claude-venv run ${name}`)}`,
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
