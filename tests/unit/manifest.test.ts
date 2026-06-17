import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadManifest } from "../../src/manifest.js";

const dir = mkdtempSync(join(tmpdir(), "taskvenv-manifest-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let counter = 0;
function writeManifest(yaml: string): string {
  const path = join(dir, `m${counter++}.yaml`);
  writeFileSync(path, yaml);
  return path;
}

describe("loadManifest", () => {
  it("parses a full manifest and trims list entries", () => {
    const path = writeManifest(
      [
        "name: web",
        "description: my env",
        "inherit-bundled: false",
        "plugins:",
        "  - ' stripe '",
        "skills:",
        "  - codenavi",
        "mcps: []",
        "auth:",
        "  account: work",
      ].join("\n"),
    );
    const m = loadManifest(path);
    expect(m.name).toBe("web");
    expect(m.description).toBe("my env");
    expect(m.inheritBundled).toBe(false);
    expect(m.inheritSettings).toBe(true); // defaults true when omitted
    expect(m.plugins).toEqual(["stripe"]);
    expect(m.skills).toEqual(["codenavi"]);
    expect(m.auth).toEqual({ account: "work" });
  });

  it("defaults inherit flags to true and lists to empty", () => {
    const m = loadManifest(writeManifest("name: minimal"));
    expect(m.inheritBundled).toBe(true);
    expect(m.inheritSettings).toBe(true);
    expect(m.plugins).toEqual([]);
    expect(m.skills).toEqual([]);
    expect(m.mcps).toEqual([]);
    expect(m.auth).toBeUndefined();
  });

  it("throws when name is missing", () => {
    expect(() => loadManifest(writeManifest("description: nope"))).toThrow(
      /missing required field: name/,
    );
  });

  it("throws when a list field is not a list", () => {
    expect(() =>
      loadManifest(writeManifest("name: x\nplugins: not-a-list")),
    ).toThrow(/"plugins" must be a list/);
  });

  it("throws when a list entry is blank", () => {
    expect(() =>
      loadManifest(writeManifest("name: x\nskills:\n  - ''")),
    ).toThrow(/skills\[0\] must be a non-empty string/);
  });

  it("throws when auth has no account", () => {
    expect(() =>
      loadManifest(writeManifest("name: x\nauth:\n  foo: bar")),
    ).toThrow(/auth\.account/);
  });
});
