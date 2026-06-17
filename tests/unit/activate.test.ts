import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSpawnPlan } from "../../src/commands/activate.js";

const baseEnv = { PATH: "/usr/bin", SHELL: "/bin/sh", HOME: "/home/x" };

describe("buildSpawnPlan", () => {
  it("starts the subshell in the caller's cwd, not the env storage dir", () => {
    // Regression: activate used to cd into ~/.taskvenv/envs/<name>, hiding the
    // user's project. Activating must change the environment, not the location.
    const plan = buildSpawnPlan("demo", { cwd: "/work/project", baseEnv });
    expect(plan.cwd).toBe("/work/project");
    expect(plan.cwd).not.toContain(join(".taskvenv", "envs"));
  });

  it("defaults cwd to process.cwd()", () => {
    const plan = buildSpawnPlan("demo", { baseEnv });
    expect(plan.cwd).toBe(process.cwd());
  });

  it("exports the env identity, config dir, venv dir and prepends the shim to PATH", () => {
    const plan = buildSpawnPlan("demo", { baseEnv });
    expect(plan.env.TASKVENV).toBe("demo");
    expect(plan.env.VIRTUAL_ENV).toMatch(/[/\\]\.taskvenv[/\\]envs[/\\]demo$/);
    expect(plan.env.CLAUDE_CONFIG_DIR).toMatch(/[/\\]demo[/\\]\.claude$/);
    expect(plan.env.PATH!.startsWith(join("demo", "bin"))).toBe(false);
    expect(plan.env.PATH).toContain(join("demo", "bin"));
    expect(plan.env.PATH!.endsWith("/usr/bin")).toBe(true);
  });

  it("injects the account token when provided and clears the FD handoff", () => {
    const withToken = buildSpawnPlan("demo", { token: "sk-test", baseEnv });
    expect(withToken.env.CLAUDE_CODE_OAUTH_TOKEN).toBe("sk-test");

    const noToken = buildSpawnPlan("demo", {
      baseEnv: { ...baseEnv, CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR: "9" },
    });
    expect(noToken.env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(noToken.env.CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR).toBeUndefined();
  });

  it("falls back to /bin/sh when no shell is given", () => {
    const plan = buildSpawnPlan("demo", { baseEnv: { PATH: "/usr/bin" } });
    expect(plan.bin).toBe("/bin/sh");
    expect(plan.args).toEqual(["-i"]);
  });
});
