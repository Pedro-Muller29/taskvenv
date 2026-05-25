import { readFileSync } from "node:fs";
import { parse } from "yaml";

export interface Manifest {
  name: string;
  description?: string;
  inheritBundled: boolean;
  inheritSettings: boolean;
  plugins: string[];
  skills: string[];
  mcps: string[];
  /** Frozen values from ~/.claude/settings.json captured at edit time. */
  settingsSnapshot: Record<string, unknown>;
  /** Optional binding to a registered claude-venv account. */
  auth?: { account: string };
}

export function loadManifest(path: string): Manifest {
  const raw = readFileSync(path, "utf8");
  const doc = parse(raw) ?? {};

  if (typeof doc !== "object" || Array.isArray(doc)) {
    throw new Error(`Manifest at ${path} must be a YAML mapping`);
  }

  const name = doc.name;
  if (typeof name !== "string" || !name.trim()) {
    throw new Error(`Manifest at ${path} is missing required field: name`);
  }

  return {
    name,
    description: typeof doc.description === "string" ? doc.description : undefined,
    inheritBundled: doc["inherit-bundled"] !== false,
    inheritSettings: doc["inherit-settings"] !== false,
    plugins: asStringArray(doc.plugins, "plugins", path),
    skills: asStringArray(doc.skills, "skills", path),
    mcps: asStringArray(doc.mcps, "mcps", path),
    settingsSnapshot: asRecord(doc["settings-snapshot"], "settings-snapshot", path),
    auth: parseAuth(doc.auth, path),
  };
}

function parseAuth(value: unknown, path: string): { account: string } | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Manifest at ${path}: field "auth" must be a mapping`);
  }
  const account = (value as Record<string, unknown>).account;
  if (typeof account !== "string" || !account.trim()) {
    throw new Error(`Manifest at ${path}: field "auth.account" must be a non-empty string`);
  }
  return { account: account.trim() };
}

function asRecord(value: unknown, field: string, path: string): Record<string, unknown> {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Manifest at ${path}: field "${field}" must be a mapping`);
  }
  return value as Record<string, unknown>;
}

function asStringArray(value: unknown, field: string, path: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new Error(`Manifest at ${path}: field "${field}" must be a list`);
  }
  return value.map((entry, i) => {
    if (typeof entry !== "string" || !entry.trim()) {
      throw new Error(
        `Manifest at ${path}: ${field}[${i}] must be a non-empty string`,
      );
    }
    return entry.trim();
  });
}
