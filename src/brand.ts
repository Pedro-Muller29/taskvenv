/**
 * The taskvenv wordmark for the terminal.
 *
 * The docs mark is a dim registry grid with a lit 2×2 subset — "your scope,"
 * picked out in vermillion. This transcribes the same motif to ANSI: □ for the
 * registry, ■ for the lit subset, set beside the wordmark and tagline.
 */
import { c } from "./ui.js";

const TAGLINE = "scoped task-mode environments for Claude Code";

export function banner(): string {
  const off = c.faint("□");
  const lit = c.accent("■");
  const dimRow = `${off} ${off} ${off} ${off}`;
  const litRow = `${off} ${lit} ${lit} ${off}`;
  return [
    `  ${litRow}`,
    `  ${litRow}   ${c.accentBold("taskvenv")}`,
    `  ${dimRow}   ${c.dim(TAGLINE)}`,
    "",
  ].join("\n");
}
