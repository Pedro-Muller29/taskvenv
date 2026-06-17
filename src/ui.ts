import pc from "picocolors";

const noColorEnv = process.env.NO_COLOR;
const noColor = noColorEnv !== undefined && noColorEnv !== "";
const forceColorEnv = process.env.FORCE_COLOR;
const forceColor = forceColorEnv !== undefined && forceColorEnv !== "0" && forceColorEnv !== "";
const stdoutColor = !noColor && (forceColor || process.stdout.isTTY === true);
const stderrColor = !noColor && (forceColor || process.stderr.isTTY === true);

function paint(enabled: boolean, fn: (s: string) => string) {
  return (s: string): string => (enabled ? fn(s) : s);
}

export const c = {
  bold: paint(stdoutColor, pc.bold),
  dim: paint(stdoutColor, pc.dim),
  green: paint(stdoutColor, pc.green),
  red: paint(stdoutColor, pc.red),
  yellow: paint(stdoutColor, pc.yellow),
  cyan: paint(stdoutColor, pc.cyan),
  magenta: paint(stdoutColor, pc.magenta),
};

export const sym = {
  ok: c.green("✓"),
  err: c.red("✗"),
  warn: c.yellow("!"),
  arrow: c.dim("→"),
};

export function writeOut(line: string): void {
  process.stdout.write(`${line}\n`);
}

export function writeErr(message: string): void {
  const label = stderrColor ? pc.red(pc.bold("error")) : "error";
  process.stderr.write(`${label} ${message}\n`);
}

/** A neutral informational line on stderr (not an error or warning). */
export function writeInfo(message: string): void {
  const arrow = stderrColor ? pc.cyan("→") : "→";
  process.stderr.write(`${arrow} ${message}\n`);
}

export function writeWarn(message: string): void {
  const label = stderrColor ? pc.yellow(pc.bold("warn")) : "warn";
  process.stderr.write(`${label}  ${message}\n`);
}

export function label(text: string): string {
  return c.dim(text);
}
