import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Build dist/ once before the integration suite spawns the real CLI.
    globalSetup: ["tests/global-build.ts"],
    include: ["tests/**/*.test.ts"],
    // Integration tests spawn the CLI and build overlays; give them room.
    testTimeout: 30_000,
  },
});
