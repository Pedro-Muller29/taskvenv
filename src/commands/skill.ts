import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve as resolvePath } from "node:path";
import {
  CLAUDE_SKILLS_DIR,
  envLocalSkillDir,
  envLocalSkillsDir,
  envManifest,
} from "../paths.js";
import { loadManifest } from "../manifest.js";
import { renderManifest, type ManifestInput } from "./init-manifest.js";
import { resolveEnvName } from "../env-name.js";
import { migrateSkillsLayout } from "../migrate.js";
import { c, sym, writeOut } from "../ui.js";

export interface SkillSource {
  path: string;
  label: string;
}

export function skillAddCommand(envArg: string | undefined, source: string): void {
  const envName = resolveEnvName(envArg);
  migrateSkillsLayout(envName);
  const manifestPath = requireEnv(envName);
  const src = resolveSource(source);
  const id = readSkillId(src.path) ?? basename(src.path);
  validateId(id);

  const dest = envLocalSkillDir(envName, id);
  if (existsSync(dest) && sameInode(src.path, dest)) {
    throw new Error(
      `Source ${src.path} is already the venv-local copy for "${id}"; nothing to do.`,
    );
  }
  mkdirSync(envLocalSkillsDir(envName), { recursive: true });
  rmSync(dest, { recursive: true, force: true });
  cpSync(src.path, dest, { recursive: true, dereference: true });

  const updated = withSkillId(loadManifestAsInput(manifestPath), id);
  writeFileSync(manifestPath, renderManifest(updated));

  writeOut(
    `${sym.ok} Installed ${c.bold(id)} into ${c.bold(envName)} ` +
      `${c.dim(`(from ${src.label} → ${dest})`)}`,
  );
}

export function skillRemoveCommand(envArg: string | undefined, id: string): void {
  const envName = resolveEnvName(envArg);
  migrateSkillsLayout(envName);
  const manifestPath = requireEnv(envName);
  validateId(id);

  const dest = envLocalSkillDir(envName, id);
  const hadCopy = existsSync(dest);
  if (hadCopy) rmSync(dest, { recursive: true, force: true });

  const current = loadManifestAsInput(manifestPath);
  const hadEntry = current.skills.includes(id);
  if (hadEntry) {
    const updated: ManifestInput = {
      ...current,
      skills: current.skills.filter((s) => s !== id),
    };
    writeFileSync(manifestPath, renderManifest(updated));
  }

  if (!hadCopy && !hadEntry) {
    throw new Error(
      `"${id}" is not installed in ${envName} ` +
        `(no copy at ${dest} and not listed in manifest).`,
    );
  }
  const parts: string[] = [];
  if (hadCopy) parts.push("deleted local copy");
  if (hadEntry) parts.push("removed from manifest");
  writeOut(`${sym.ok} Uninstalled ${c.bold(id)} from ${c.bold(envName)} ${c.dim(`(${parts.join(", ")})`)}`);
}

export function skillListCommand(envArg?: string): void {
  const envName = resolveEnvName(envArg);
  migrateSkillsLayout(envName);
  requireEnv(envName);
  const manifest = loadManifest(envManifest(envName));
  const enabled = new Set(manifest.skills);

  const rows: { id: string; source: "local" | "global" | "missing"; inManifest: boolean }[] = [];
  const localDir = envLocalSkillsDir(envName);
  if (existsSync(localDir)) {
    for (const entry of readdirSync(localDir)) {
      if (lstatSync(join(localDir, entry)).isDirectory()) {
        rows.push({ id: entry, source: "local", inManifest: enabled.has(entry) });
      }
    }
  }
  for (const id of manifest.skills) {
    if (rows.find((r) => r.id === id)) continue;
    const globalPath = join(CLAUDE_SKILLS_DIR, id);
    const source =
      existsSync(globalPath) && statSync(globalPath).isDirectory() ? "global" : "missing";
    rows.push({ id, source, inManifest: true });
  }
  rows.sort((a, b) => a.id.localeCompare(b.id));

  writeOut(`${c.bold("skills")} ${c.dim(`(${rows.length})`)} ${c.dim(`env=${envName}`)}`);
  if (rows.length === 0) {
    writeOut(`  ${c.dim("(none)")}`);
    return;
  }
  for (const row of rows) {
    const marker = row.inManifest ? sym.ok : c.dim("·");
    const badge = sourceBadge(row.source);
    const orphan = !row.inManifest ? c.dim(" (orphan copy — run skill remove to clean)") : "";
    writeOut(`  ${marker} ${c.bold(row.id)}  ${badge}${orphan}`);
  }
}

function sourceBadge(source: "local" | "global" | "missing"): string {
  if (source === "local") return c.green("local");
  if (source === "global") return c.cyan("global");
  return c.red("missing");
}

function requireEnv(envName: string): string {
  const manifestPath = envManifest(envName);
  if (!existsSync(manifestPath)) {
    throw new Error(
      `Env "${envName}" not found. Create it with: claude-venv init ${envName}`,
    );
  }
  return manifestPath;
}

function loadManifestAsInput(manifestPath: string): ManifestInput {
  const m = loadManifest(manifestPath);
  return {
    name: m.name,
    description: m.description ?? "",
    inheritBundled: m.inheritBundled,
    inheritSettings: m.inheritSettings,
    plugins: m.plugins,
    skills: m.skills,
    mcps: m.mcps,
    settingsSnapshot: m.settingsSnapshot,
    auth: m.auth,
  };
}

function withSkillId(current: ManifestInput, id: string): ManifestInput {
  if (current.skills.includes(id)) return current;
  return { ...current, skills: [...current.skills, id].sort() };
}

function resolveSource(source: string): SkillSource {
  const asPath = resolvePath(source);
  if (existsSync(asPath) && statSync(asPath).isDirectory()) {
    return { path: asPath, label: asPath };
  }
  const globalPath = join(CLAUDE_SKILLS_DIR, source);
  if (existsSync(globalPath) && statSync(globalPath).isDirectory()) {
    return { path: globalPath, label: `~/.claude/skills/${source}` };
  }
  throw new Error(
    `Could not find skill source. Tried:\n  - ${asPath}\n  - ${globalPath}`,
  );
}

function readSkillId(dir: string): string | undefined {
  const skillMd = join(dir, "SKILL.md");
  if (!existsSync(skillMd)) return undefined;
  const content = readFileSync(skillMd, "utf8");
  const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return undefined;
  const nameMatch = fm[1]!.match(/^name:\s*(.+?)\s*$/m);
  if (!nameMatch) return undefined;
  const raw = nameMatch[1]!.trim().replace(/^["']|["']$/g, "");
  return raw || undefined;
}

function validateId(id: string): void {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(id)) {
    throw new Error(
      `Skill id "${id}" is invalid. Allowed: [a-zA-Z0-9_.-], must start with alphanumeric.`,
    );
  }
}

function sameInode(a: string, b: string): boolean {
  try {
    const sa = statSync(a);
    const sb = statSync(b);
    return sa.dev === sb.dev && sa.ino === sb.ino;
  } catch {
    return false;
  }
}
