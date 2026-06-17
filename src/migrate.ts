import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";

import { envDir, envLocalSkillsDir } from "./paths.js";
import { writeErr } from "./ui.js";

/**
 * Lazily migrate skills from the pre-refactor location
 * (`<envdir>/skills`, a sibling of `.claude/`) to the current local skills
 * dir (`<envdir>/.claude/skills`). Idempotent: a no-op when there is no
 * legacy dir, and safe to call repeatedly.
 */
export function migrateSkillsLayout(envName: string): void {
  const legacy = join(envDir(envName), "skills");
  if (!existsSync(legacy)) return;

  const target = envLocalSkillsDir(envName);
  mkdirSync(target, { recursive: true });

  for (const entry of readdirSync(legacy)) {
    const src = join(legacy, entry);
    const dst = join(target, entry);

    const st = lstatSync(src);
    if (st.isSymbolicLink()) {
      writeErr(`⚠ skipping symlink in legacy skills dir: ${src}`);
      continue;
    }

    // Don't overwrite an existing target; leave the legacy copy in place.
    if (!existsSync(dst)) renameSync(src, dst);
  }

  if (readdirSync(legacy).length === 0) {
    rmSync(legacy, { recursive: true, force: true });
  }
}
