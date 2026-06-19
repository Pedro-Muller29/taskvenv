/**
 * Re-theme @clack/prompts onto the brand palette.
 *
 * Clack v1 hardcodes its chrome colors via styleText and exposes no theming
 * hook, so we route its prompts through a stdout proxy that rewrites the SGR
 * codes on the way out: structural rules (the guide bars) → faint ink, every
 * other lit token (state diamonds, active options) → the one accent, and red
 * (cancel / error states) → the deep error vermillion. Pass `promptOutput` as
 * the `output` option to every clack call.
 */
import { seq } from "./ui.js";

// Box-drawing glyphs clack uses for its guide rails — these read as structure,
// not as the lit subject, so they degrade to faint rather than the accent.
const RULE = /[│┌└├┤╮╯╰╭─┐┘]/;

// One styleText span: ESC[<fg>m … ESC[39m, where <fg> is a basic foreground
// code (31 red · 32 green · 33 yellow · 34 blue · 35 magenta · 36 cyan).
// eslint-disable-next-line no-control-regex
const SPAN = /\x1b\[(3[1-6])m([\s\S]*?)\x1b\[39m/g;

function recolor(text: string): string {
  return text.replace(SPAN, (_match, code: string, body: string) => {
    const open = code === "31" ? seq.err : RULE.test(body) ? seq.faint : seq.accent;
    return `${open}${body}${seq.reset}`;
  });
}

function makeProxy(): NodeJS.WriteStream {
  const real = process.stdout;
  return new Proxy(real, {
    get(target, prop) {
      if (prop === "write") {
        return (chunk: unknown, ...rest: unknown[]) =>
          (target.write as (...a: unknown[]) => boolean)(
            typeof chunk === "string" ? recolor(chunk) : chunk,
            ...rest,
          );
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** stdout for clack calls — brand-themed when color is on, raw otherwise. */
export const promptOutput: NodeJS.WriteStream = seq.on
  ? makeProxy()
  : process.stdout;
