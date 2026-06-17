import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

// Compile TypeScript to dist/ so integration tests can run the real bin via
// `node dist/cli.js`. Runs once for the whole suite.
export default function setup(): void {
  execFileSync("npm", ["run", "build"], { cwd: root, stdio: "inherit" });
  if (!existsSync(join(root, "dist", "cli.js"))) {
    throw new Error("build did not produce dist/cli.js");
  }
}
