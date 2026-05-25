import { stringify as yamlStringify } from "yaml";

export interface ManifestInput {
  name: string;
  description: string;
  inheritBundled: boolean;
  inheritSettings: boolean;
  plugins: string[];
  skills: string[];
  mcps: string[];
  settingsSnapshot: Record<string, unknown>;
  auth?: { account: string };
}

export function renderManifest(input: ManifestInput): string {
  const lines: string[] = [];
  lines.push(`name: ${input.name}`);
  lines.push(`description: ${JSON.stringify(input.description)}`);
  lines.push("");
  lines.push(`inherit-bundled: ${input.inheritBundled}`);
  lines.push(`inherit-settings: ${input.inheritSettings}`);
  lines.push("");
  lines.push(renderList("plugins", input.plugins));
  lines.push(renderList("skills", input.skills));
  lines.push(renderList("mcps", input.mcps));
  lines.push(renderSnapshot(input.settingsSnapshot));
  if (input.auth) {
    lines.push("");
    lines.push("auth:");
    lines.push(`  account: ${input.auth.account}`);
    lines.push("");
  }
  return lines.join("\n");
}

function renderList(key: string, items: string[]): string {
  if (items.length === 0) return `${key}: []\n`;
  return `${key}:\n${items.map((i) => `  - ${i}`).join("\n")}\n`;
}

function renderSnapshot(snapshot: Record<string, unknown>): string {
  const keys = Object.keys(snapshot);
  if (keys.length === 0) return "settings-snapshot: {}\n";
  const body = yamlStringify({ "settings-snapshot": snapshot }, { indent: 2 });
  return body.endsWith("\n") ? body : `${body}\n`;
}

export function bareTemplate(name: string): string {
  return `name: ${name}
description: ""

# All-or-nothing switch passed as --bare when false.
# When true (default), Claude Code keeps:
#   - bundled skills (/run, /verify, /init, ...)
#   - account-level MCP connectors from your claude.ai session
#     (claude.ai Gmail, Google Drive, ClickUp, etc.)
# When false, --bare strips BOTH. The Claude CLI offers no per-connector
# control, so this stays all-or-nothing until upstream changes.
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

# Frozen snapshot of selected keys from ~/.claude/settings.json captured at edit
# time. Keys here override whatever is live in the user settings file. Anything
# not listed still falls through to live (when inherit-settings: true) or is
# omitted (when inherit-settings: false). Refresh by re-running 'edit'.
settings-snapshot: {}
`;
}
