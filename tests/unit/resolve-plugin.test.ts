import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Regression for the `show`/overlay bug where plugin install paths were always
// read from the global ~/.claude registry, ignoring the env's own registry.
// The env registry (materialized by Claude Code on first run under
// CLAUDE_CONFIG_DIR) is the source of truth and can point at a different
// installPath/version than global. resolvePlugin must prefer it.
//
// paths.ts captures homedir() at module load, so each case stubs HOME and
// re-imports the resolver to rebuild its path constants against a temp home.

function writeJson(path: string, obj: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(obj, null, 2));
}

describe("resolvePlugin: env registry wins over global", () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "taskvenv-resolver-"));
    vi.stubEnv("HOME", home);
    vi.stubEnv("USERPROFILE", home);
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  const load = () => import("../../src/resolver.js");
  const globalRegistry = () =>
    join(home, ".claude", "plugins", "installed_plugins.json");
  const envRegistry = (name: string) =>
    join(home, ".taskvenv", "envs", name, ".claude", "plugins", "installed_plugins.json");

  function writeGlobal(installPath: string): void {
    writeJson(globalRegistry(), {
      version: 2,
      plugins: { "demo@market": [{ scope: "user", installPath }] },
    });
  }

  it("prefers the env install path and tags the source as env", async () => {
    writeGlobal("/GLOBAL/demo");
    writeJson(envRegistry("web"), {
      version: 2,
      plugins: { "demo@market": [{ scope: "user", installPath: "/ENV/demo" }] },
    });

    const { resolvePlugin } = await load();
    const r = resolvePlugin("demo", "web");

    expect(r.installPath).toBe("/ENV/demo");
    expect(r.source).toBe("env");
    expect(r.id).toBe("demo@market"); // short id resolves to the full id
  });

  it("falls back to global (tagged global) before the env's first run", async () => {
    writeGlobal("/GLOBAL/demo"); // no env registry written yet

    const { resolvePlugin } = await load();
    const r = resolvePlugin("demo", "web");

    expect(r.installPath).toBe("/GLOBAL/demo");
    expect(r.source).toBe("global");
  });

  it("falls back to global when the env registry omits the plugin", async () => {
    writeGlobal("/GLOBAL/demo");
    writeJson(envRegistry("web"), {
      version: 2,
      plugins: { "other@market": [{ scope: "user", installPath: "/ENV/other" }] },
    });

    const { resolvePlugin } = await load();
    const r = resolvePlugin("demo", "web");

    expect(r.installPath).toBe("/GLOBAL/demo");
    expect(r.source).toBe("global");
  });

  it("ignores the env registry entirely when no env name is given", async () => {
    writeGlobal("/GLOBAL/demo");
    writeJson(envRegistry("web"), {
      version: 2,
      plugins: { "demo@market": [{ scope: "user", installPath: "/ENV/demo" }] },
    });

    const { resolvePlugin } = await load();
    const r = resolvePlugin("demo");

    expect(r.installPath).toBe("/GLOBAL/demo");
    expect(r.source).toBe("global");
  });

  it("throws when neither registry has the plugin", async () => {
    writeJson(globalRegistry(), { version: 2, plugins: {} });

    const { resolvePlugin } = await load();
    expect(() => resolvePlugin("ghost", "web")).toThrow(/not installed/);
  });
});
