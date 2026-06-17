import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, makeTempHome, runCli } from "../helpers.js";

// End-to-end guard: `show` must print the path the activated env actually loads
// (its own plugin cache), not the global ~/.claude path it used to always show.

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function writeJson(path: string, obj: unknown): void {
  writeFile(path, JSON.stringify(obj, null, 2));
}

describe("show resolves plugin paths against the env, not global", () => {
  const homes: string[] = [];
  function freshHome(): string {
    const home = makeTempHome();
    homes.push(home);
    return home;
  }
  afterEach(() => cleanup(...homes.splice(0)));

  // Scaffolds a global registry + an env manifest that enables the plugin, and
  // returns the distinct global/env cache paths the two registries point at.
  function scaffold(home: string, name: string): { globalPath: string; envPath: string } {
    const globalPath = join(home, ".claude", "plugins", "cache", "GLOBAL", "demo");
    const envPath = join(
      home, ".taskvenv", "envs", name, ".claude", "plugins", "cache", "ENV", "demo",
    );
    writeJson(join(home, ".claude", "plugins", "installed_plugins.json"), {
      version: 2,
      plugins: { "demo@market": [{ scope: "user", installPath: globalPath }] },
    });
    writeFile(
      join(home, ".taskvenv", "envs", name, "env.yaml"),
      `${["name: " + name, "plugins:", "  - demo"].join("\n")}\n`,
    );
    return { globalPath, envPath };
  }

  it("prints the env-local install path when the env registry exists", () => {
    const home = freshHome();
    const { globalPath, envPath } = scaffold(home, "web");
    writeJson(
      join(home, ".taskvenv", "envs", "web", ".claude", "plugins", "installed_plugins.json"),
      { version: 2, plugins: { "demo@market": [{ scope: "user", installPath: envPath }] } },
    );

    const res = runCli(["show", "web"], { home });

    expect(res.status).toBe(0);
    expect(res.stdout).toContain(envPath);
    expect(res.stdout).not.toContain(globalPath);
  });

  it("falls back to the global path, flagged, before the env's first run", () => {
    const home = freshHome();
    const { globalPath } = scaffold(home, "web"); // no env registry yet

    const res = runCli(["show", "web"], { home });

    expect(res.status).toBe(0);
    expect(res.stdout).toContain(globalPath);
    expect(res.stdout).toContain("env copy installed on first run");
  });
});
