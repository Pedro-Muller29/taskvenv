/**
 * Terminal styling, editorial edition.
 *
 * The docs brand is paper · ink · one vermillion accent — "the lit subset is
 * the only color." This module transcribes that to a TTY: a single accent hue
 * marks the *lit* state (active / present / included / a command to run), dim
 * ink carries everything off or neutral, and a deeper vermillion is reserved
 * for hard failures. No green, no cyan, no amber — state reads from words and
 * the one accent, never from a rainbow.
 */

const ESC = "\x1b[";
const RESET_FG = `${ESC}39m`;

type Rgb = readonly [number, number, number];

/** 0 = no color · 1 = 16-color · 2 = 256-color · 3 = truecolor. */
type Depth = 0 | 1 | 2 | 3;

const noColor = (() => {
  const v = process.env.NO_COLOR;
  return v !== undefined && v !== "";
})();

function streamDepth(isTty: boolean): Depth {
  const force = process.env.FORCE_COLOR;
  if (noColor || force === "0") return 0;
  const forced = force !== undefined && force !== "0";
  if (!forced && !isTty) return 0;
  if (force === "1") return 1;
  if (force === "2") return 2;
  if (force === "3") return 3;
  const colorterm = process.env.COLORTERM ?? "";
  if (/truecolor|24bit/i.test(colorterm)) return 3;
  const term = process.env.TERM ?? "";
  if (/256/.test(term)) return 2;
  if (/truecolor/i.test(term)) return 3;
  return 1;
}

/** A brand ink as truecolor · 256-color · basic-ANSI fallbacks. */
type Hue = { tc: Rgb; c256: number; basic: number };

const ACCENT: Hue = { tc: [255, 86, 46], c256: 202, basic: 91 }; // #ff562e — the lit subset
const ERR: Hue = { tc: [226, 56, 15], c256: 160, basic: 31 }; // #e2380f — hard failures
const FAINT: Hue = { tc: [120, 114, 99], c256: 242, basic: 90 }; // ink-faint grey

/** The SGR open code for a hue at the given depth ("" when colorless). */
function openSeq(depth: Depth, hue: Hue): string {
  if (depth === 0) return "";
  if (depth >= 3) return `${ESC}38;2;${hue.tc[0]};${hue.tc[1]};${hue.tc[2]}m`;
  if (depth === 2) return `${ESC}38;5;${hue.c256}m`;
  return `${ESC}${hue.basic}m`;
}

/** A color that degrades truecolor → 256-color → a basic ANSI fg code. */
function ink(depth: Depth, hue: Hue) {
  if (depth === 0) return (s: string): string => s;
  const open = openSeq(depth, hue);
  return (s: string): string => `${open}${s}${RESET_FG}`;
}

/** A display attribute (bold, dim) — theme-relative, depth-independent. */
function attr(depth: Depth, on: number, off: number) {
  if (depth === 0) return (s: string): string => s;
  return (s: string): string => `${ESC}${on}m${s}${ESC}${off}m`;
}

function palette(depth: Depth) {
  const bold = attr(depth, 1, 22);
  const accent = ink(depth, ACCENT);
  return {
    bold,
    dim: attr(depth, 2, 22),
    /** ink-faint grey — the dim registry behind the lit subset. */
    faint: ink(depth, FAINT),
    /** the one accent — marks whatever is lit. */
    accent,
    /** accent with weight, for headings and the wordmark. */
    accentBold: (s: string): string => bold(accent(s)),
    /** #e2380f — a deeper vermillion, reserved for hard failures. */
    err: ink(depth, ERR),
  };
}

const stdoutDepth = streamDepth(process.stdout.isTTY === true);
const stdout = palette(stdoutDepth);
const stderr = palette(streamDepth(process.stderr.isTTY === true));

export const c = stdout;

/**
 * Raw SGR open codes for the brand inks on stdout. Used to re-theme foreign
 * output we can't style through an API — namely @clack/prompts, which hardcodes
 * its chrome colors. See prompt-theme.ts.
 */
export const seq = {
  on: stdoutDepth > 0,
  reset: stdoutDepth > 0 ? RESET_FG : "",
  accent: openSeq(stdoutDepth, ACCENT),
  err: openSeq(stdoutDepth, ERR),
  faint: openSeq(stdoutDepth, FAINT),
};

export const sym = {
  ok: c.accent("✓"),
  err: c.err("✗"),
  warn: c.accent("!"),
  arrow: c.dim("→"),
};

export function writeOut(line: string): void {
  process.stdout.write(`${line}\n`);
}

export function writeErr(message: string): void {
  process.stderr.write(`${stderr.bold(stderr.err("error"))} ${message}\n`);
}

/** A neutral informational line on stderr (not an error or warning). */
export function writeInfo(message: string): void {
  process.stderr.write(`${stderr.accent("→")} ${message}\n`);
}

export function writeWarn(message: string): void {
  process.stderr.write(`${stderr.accentBold("warn")}  ${message}\n`);
}

export function label(text: string): string {
  return c.dim(text);
}
