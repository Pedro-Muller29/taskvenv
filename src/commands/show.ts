import { existsSync } from "node:fs";
import { envManifest } from "../paths.js";
import { loadManifest, type Manifest } from "../manifest.js";
import {
  type Resolution,
  resolveMcps,
  resolvePlugins,
  resolveSkills,
} from "../resolve-safe.js";
import {
  type AccountConnector,
  type ResolvedMcp,
  type ResolvedPlugin,
  type ResolvedSkill,
  listAccountConnectorsSync,
} from "../resolver.js";
import { c, sym, writeErr, writeOut } from "../ui.js";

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
  printAccountConnectors(listAccountConnectorsSync(), manifest.inheritBundled);

  const broken = countBroken(plugins, skills, mcps);
  if (broken > 0) {
    writeOut("");
    writeErr(
      `${broken} unresolved reference(s). ${c.cyan(`claude-venv run ${name}`)} will abort.`,
    );
    process.exit(1);
  }
}

function printHeader(manifest: Manifest, path: string): void {
  writeOut(`${c.dim("env:        ")}${c.bold(manifest.name)}`);
  if (manifest.description) {
    writeOut(`${c.dim("description:")} ${manifest.description}`);
  }
  writeOut(`${c.dim("manifest:   ")} ${path}`);
}

function printSettings(manifest: Manifest): void {
  writeOut(`\n${c.bold("settings")}`);
  writeOut(`  ${c.dim("inherit-bundled: ")} ${flag(manifest.inheritBundled)}`);
  writeOut(`  ${c.dim("inherit-settings:")} ${flag(manifest.inheritSettings)}`);
}

function flag(value: boolean): string {
  return value ? c.green("true") : c.yellow("false");
}

function printPlugins(plugins: Resolution<ResolvedPlugin>[]): void {
  writeOut(`\n${c.bold("plugins")} ${c.dim(`(${plugins.length})`)}`);
  for (const r of plugins) {
    if (r.ok) {
      writeOut(`  ${sym.ok} ${c.bold(r.id)} ${sym.arrow} ${r.value.id}`);
      writeOut(`      ${c.dim(r.value.installPath)}`);
    } else {
      writeOut(`  ${sym.err} ${c.red(r.id)}`);
      writeOut(`      ${c.dim(r.error)}`);
    }
  }
}

function printSkills(skills: Resolution<ResolvedSkill>[]): void {
  writeOut(`\n${c.bold("skills")} ${c.dim(`(${skills.length})`)}`);
  for (const r of skills) {
    if (r.ok) {
      writeOut(`  ${sym.ok} ${c.bold(r.id)} ${sym.arrow} ${c.dim(r.value.path)}`);
    } else {
      writeOut(`  ${sym.err} ${c.red(r.id)}`);
      writeOut(`      ${c.dim(r.error)}`);
    }
  }
}

function printMcps(mcps: Resolution<ResolvedMcp>[]): void {
  writeOut(`\n${c.bold("mcps")} ${c.dim(`(${mcps.length})`)}`);
  for (const r of mcps) {
    if (r.ok) {
      const summary = mcpSummary(r.value);
      writeOut(
        `  ${sym.ok} ${c.bold(r.id)} ${c.dim(`(${r.value.source})`)} ${sym.arrow} ${summary}`,
      );
    } else {
      writeOut(`  ${sym.err} ${c.red(r.id)}`);
      writeOut(`      ${c.dim(r.error)}`);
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
  return c.dim("(unknown shape)");
}

function printAccountConnectors(
  connectors: AccountConnector[],
  inheritBundled: boolean,
): void {
  if (connectors.length === 0) return;
  const verb = inheritBundled
    ? c.green("included")
    : c.yellow("stripped via --bare");
  writeOut(
    `\n${c.bold("account-mcps")} ${c.dim(`(${connectors.length})`)} ${verb}  ${c.dim("claude.ai OAuth — all-or-nothing via inherit-bundled")}`,
  );
  for (const conn of connectors) {
    const status = conn.status ? c.dim(`  (${conn.status})`) : "";
    writeOut(`  ${sym.ok} ${c.bold(conn.name)}${status}`);
  }
}

function countBroken(...groups: Resolution<unknown>[][]): number {
  return groups.flat().filter((r) => !r.ok).length;
}
