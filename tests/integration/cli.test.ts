import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, makeTempHome, runCli } from "../helpers.js";

describe("taskvenv CLI", () => {
  const homes: string[] = [];
  function freshHome(): string {
    const home = makeTempHome();
    homes.push(home);
    return home;
  }
  afterEach(() => {
    cleanup(...homes.splice(0));
  });

  it("prints help and version", () => {
    const help = runCli(["--help"], { home: freshHome() });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("taskvenv");

    const version = runCli(["--version"], { home: freshHome() });
    expect(version.status).toBe(0);
    expect(version.stdout.trim()).toBe("0.1.0");
  });

  it("init --bare scaffolds a manifest under the env home", () => {
    const home = freshHome();
    const res = runCli(["init", "demo", "--bare"], { home });
    expect(res.status).toBe(0);
    const manifest = join(home, ".taskvenv", "envs", "demo", "env.yaml");
    expect(existsSync(manifest)).toBe(true);
    expect(readFileSync(manifest, "utf8")).toContain("name: demo");
  });

  it("rejects an invalid env name", () => {
    const res = runCli(["init", "bad name!", "--bare"], { home: freshHome() });
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/Invalid env name/);
  });

  it("refuses to recreate an existing env", () => {
    const home = freshHome();
    expect(runCli(["init", "dup", "--bare"], { home }).status).toBe(0);
    const again = runCli(["init", "dup", "--bare"], { home });
    expect(again.status).toBe(1);
    expect(again.stderr).toMatch(/already exists/);
  });

  it("lists created envs", () => {
    const home = freshHome();
    runCli(["init", "alpha", "--bare"], { home });
    runCli(["init", "beta", "--bare"], { home });
    const res = runCli(["list"], { home });
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("alpha");
    expect(res.stdout).toContain("beta");
  });

  it("show reports an unknown env as an error", () => {
    const res = runCli(["show", "ghost"], { home: freshHome() });
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/not found/);
  });

  it("delete -y removes the env directory", () => {
    const home = freshHome();
    runCli(["init", "temp", "--bare"], { home });
    const envDir = join(home, ".taskvenv", "envs", "temp");
    expect(existsSync(envDir)).toBe(true);
    const res = runCli(["delete", "temp", "-y"], { home });
    expect(res.status).toBe(0);
    expect(existsSync(envDir)).toBe(false);
  });

  it("activate requires a TTY (fails cleanly under a pipe)", () => {
    const home = freshHome();
    runCli(["init", "ttytest", "--bare"], { home });
    const res = runCli(["activate", "ttytest"], { home });
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/interactive terminal/);
  });

  it("activate errors on a missing env before touching the shell", () => {
    const res = runCli(["activate", "nope"], { home: freshHome() });
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/not found/);
  });
});
