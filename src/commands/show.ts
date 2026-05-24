import { existsSync } from "node:fs";
import { envManifest } from "../paths.js";
import { loadManifest, type Manifest } from "../manifest.js";
import {
  type Resolution,
  resolveMcps,
  resolvePlugins,
  resolveSkills,
} from "../resolve-safe.js";
import type { ResolvedMcp, ResolvedPlugin, ResolvedSkill } from "../resolver.js";

export function showCommand(name: string): void {
  const path = envManifest(name);
  if (!existsSync(path)) {
    throw new Error(
      `Env "${name}" not found. Create it with: claude-venv init ${name}`,
    );
  }

  const manifest = loadManifest(path);
  const plugins = resolvePlugins(manifest.plugins);
  const skills = resolveSkills(manifest.skills);
  const mcps = resolveMcps(
    manifest.mcps,
    plugins.flatMap((p) => (p.ok ? [p.value] : [])),
  );

  printHeader(manifest, path);
  printSettings(manifest);
  printPlugins(plugins);
  printSkills(skills);
  printMcps(mcps);

  const broken = countBroken(plugins, skills, mcps);
  if (broken > 0) {
    process.stderr.write(
      `\n${broken} unresolved reference(s). 'claude-venv run ${name}' will abort.\n`,
    );
    process.exit(1);
  }
}

function printHeader(manifest: Manifest, path: string): void {
  process.stdout.write(`env: ${manifest.name}\n`);
  if (manifest.description) {
    process.stdout.write(`description: ${manifest.description}\n`);
  }
  process.stdout.write(`manifest: ${path}\n`);
}

function printSettings(manifest: Manifest): void {
  process.stdout.write(`\nsettings:\n`);
  process.stdout.write(`  inherit-bundled:  ${manifest.inheritBundled}\n`);
  process.stdout.write(`  inherit-settings: ${manifest.inheritSettings}\n`);
}

function printPlugins(plugins: Resolution<ResolvedPlugin>[]): void {
  process.stdout.write(`\nplugins (${plugins.length}):\n`);
  for (const r of plugins) {
    if (r.ok) {
      process.stdout.write(`  ✓ ${r.id} → ${r.value.id}\n`);
      process.stdout.write(`      ${r.value.installPath}\n`);
    } else {
      process.stdout.write(`  ✗ ${r.id}\n      ${r.error}\n`);
    }
  }
}

function printSkills(skills: Resolution<ResolvedSkill>[]): void {
  process.stdout.write(`\nskills (${skills.length}):\n`);
  for (const r of skills) {
    if (r.ok) {
      process.stdout.write(`  ✓ ${r.id} → ${r.value.path}\n`);
    } else {
      process.stdout.write(`  ✗ ${r.id}\n      ${r.error}\n`);
    }
  }
}

function printMcps(mcps: Resolution<ResolvedMcp>[]): void {
  process.stdout.write(`\nmcps (${mcps.length}):\n`);
  for (const r of mcps) {
    if (r.ok) {
      const summary = mcpSummary(r.value);
      process.stdout.write(`  ✓ ${r.id} (${r.value.source}) → ${summary}\n`);
    } else {
      process.stdout.write(`  ✗ ${r.id}\n      ${r.error}\n`);
    }
  }
}

function mcpSummary(mcp: ResolvedMcp): string {
  const cfg = mcp.config as { command?: string; args?: string[]; type?: string; url?: string };
  if (cfg.url) return `${cfg.type ?? "http"} ${cfg.url}`;
  if (cfg.command) {
    const args = Array.isArray(cfg.args) ? cfg.args.join(" ") : "";
    return `${cfg.command} ${args}`.trim();
  }
  return "(unknown shape)";
}

function countBroken(...groups: Resolution<unknown>[][]): number {
  return groups.flat().filter((r) => !r.ok).length;
}
