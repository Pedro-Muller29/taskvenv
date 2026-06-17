import { existsSync } from "node:fs";
import { hasKeychainEntry, loadAccounts } from "../accounts.js";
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
import { resolveEnvName } from "../env-name.js";

export function showCommand(nameArg?: string): void {
  const name = resolveEnvName(nameArg);
  const path = envManifest(name);
  if (!existsSync(path)) {
    throw new Error(
      `Env "${name}" not found. Create it with: taskvenv init ${name}`,
    );
  }

  const manifest = loadManifest(path);
  const plugins = resolvePlugins(manifest.plugins, manifest.name);
  const skills = resolveSkills(manifest.skills, manifest.name);
  const mcps = resolveMcps(
    manifest.mcps,
    plugins.flatMap((p) => (p.ok ? [p.value] : [])),
  );

  printHeader(manifest, path);
  printAuth(manifest);
  printSettings(manifest);
  printPlugins(plugins);
  printSkills(skills);
  printMcps(mcps);
  printAccountConnectors(listAccountConnectorsSync(), manifest.inheritBundled);
  printSnapshot(manifest.settingsSnapshot);

  const broken = countBroken(plugins, skills, mcps);
  if (broken > 0) {
    writeOut("");
    writeErr(
      `${broken} unresolved reference(s). ${c.cyan(`taskvenv run ${name}`)} will abort.`,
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
      const badge =
        r.value.source === "env"
          ? c.green("env")
          : c.yellow("global");
      writeOut(`  ${sym.ok} ${c.bold(r.id)}  ${badge}  ${sym.arrow} ${r.value.id}`);
      const note =
        r.value.source === "global"
          ? c.dim("  (env copy installed on first run)")
          : "";
      writeOut(`      ${c.dim(r.value.installPath)}${note}`);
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
      const badge =
        r.value.source === "local" ? c.green("local") : c.cyan("global");
      writeOut(
        `  ${sym.ok} ${c.bold(r.id)}  ${badge}  ${sym.arrow} ${c.dim(r.value.path)}`,
      );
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

function printAuth(manifest: Manifest): void {
  writeOut(`\n${c.bold("auth")}`);
  if (!manifest.auth) {
    writeOut(`  ${c.dim("(global claude.ai session — keychain default)")}`);
    return;
  }
  const meta = loadAccounts()[manifest.auth.account];
  writeOut(`  ${c.dim("account:")} ${c.bold(manifest.auth.account)}`);
  if (meta) {
    writeOut(`  ${c.dim("email:  ")} ${meta.email}`);
    writeOut(`  ${c.dim("org:    ")} ${meta.orgName} ${c.dim(`(${meta.subscriptionType})`)}`);
    writeOut(`  ${c.dim("last validated:")} ${meta.lastValidatedAt}`);
  } else {
    writeOut(`  ${c.yellow("⚠ account not in registry — run: taskvenv account add " + manifest.auth.account)}`);
  }
  const hasToken = hasKeychainEntry(manifest.auth.account);
  writeOut(`  ${c.dim("keychain token:")} ${hasToken ? c.green("present") : c.red("missing")}`);
}

function printSnapshot(snapshot: Record<string, unknown>): void {
  const keys = Object.keys(snapshot);
  if (keys.length === 0) return;
  writeOut(
    `\n${c.bold("settings-snapshot")} ${c.dim(`(${keys.length})`)} ${c.dim("frozen from ~/.claude/settings.json")}`,
  );
  for (const key of keys) {
    const value = snapshot[key];
    let preview: string;
    try {
      preview = JSON.stringify(value);
    } catch {
      preview = String(value);
    }
    if (preview.length > 80) preview = `${preview.slice(0, 77)}...`;
    writeOut(`  ${sym.ok} ${c.bold(key)}  ${c.dim(preview)}`);
  }
}

function countBroken(...groups: Resolution<unknown>[][]): number {
  return groups.flat().filter((r) => !r.ok).length;
}
