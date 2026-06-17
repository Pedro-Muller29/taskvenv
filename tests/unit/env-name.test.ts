import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEnvName } from "../../src/env-name.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("resolveEnvName", () => {
  it("uses the explicit argument when given", () => {
    vi.stubEnv("TASKVENV", "ambient");
    expect(resolveEnvName("explicit")).toBe("explicit");
  });

  it("falls back to $TASKVENV when no argument is given", () => {
    vi.stubEnv("TASKVENV", "ambient");
    expect(resolveEnvName()).toBe("ambient");
  });

  it("trims surrounding whitespace", () => {
    expect(resolveEnvName("  spaced  ")).toBe("spaced");
  });

  it("throws when neither an argument nor $TASKVENV is present", () => {
    vi.stubEnv("TASKVENV", "");
    expect(() => resolveEnvName()).toThrow(/No env specified/);
  });
});
