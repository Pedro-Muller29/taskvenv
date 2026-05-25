import { Prompt, isCancel } from "@clack/core";
import { c } from "../ui.js";

export interface MultiOption {
  value: string;
  label: string;
  hint?: string;
  /** Items rendered indented below the option when it's under the cursor. */
  details?: string[];
}

export interface WizardStep {
  key: string;
  label: string;
  options:
    | MultiOption[]
    | ((selections: Record<string, string[]>) => MultiOption[]);
  initial: string[];
  emptyHint: string;
  /** Items that are currently active in the saved state — gets a persistent badge. */
  active?: string[];
}

export interface WizardResult {
  selections: Record<string, string[]>;
}

const BAR = c.dim("│");

class WizardPrompt extends Prompt<WizardResult> {
  private steps: WizardStep[];
  private stepIdx = 0;
  private cursors: number[];
  private selections: Set<string>[];

  constructor(steps: WizardStep[]) {
    super({ render: () => this.frame() }, false);
    this.steps = steps;
    this.cursors = steps.map(() => 0);
    this.selections = steps.map((s) => new Set(s.initial));
    this.value = this.snapshot();

    this.on("cursor", (action) => this.handleAction(action));
  }

  private snapshot(): WizardResult {
    const selections: Record<string, string[]> = {};
    for (let i = 0; i < this.steps.length; i++) {
      selections[this.steps[i]!.key] = [...this.selections[i]!];
    }
    return { selections };
  }

  private currentOptions(): MultiOption[] {
    const step = this.steps[this.stepIdx]!;
    const base =
      typeof step.options === "function"
        ? step.options(this.snapshot().selections)
        : step.options;
    const active = step.active;
    if (!active || active.length === 0) return base;
    const known = new Set(base.map((o) => o.value));
    const missing = active
      .filter((id) => !known.has(id))
      .map((id) => ({ value: id, label: id, hint: "missing globally" }));
    return [...base, ...missing];
  }

  private isActive(stepIdx: number, value: string): boolean {
    return this.steps[stepIdx]!.active?.includes(value) ?? false;
  }

  private handleAction(action?: string): void {
    const opts = this.currentOptions();
    const len = opts.length;

    if (action === "up" && len > 0) {
      this.cursors[this.stepIdx] = (this.cursors[this.stepIdx]! - 1 + len) % len;
    } else if (action === "down" && len > 0) {
      this.cursors[this.stepIdx] = (this.cursors[this.stepIdx]! + 1) % len;
    } else if (action === "left" && this.stepIdx > 0) {
      this.stepIdx -= 1;
      this.clampCursor();
    } else if (action === "right" && this.stepIdx < this.steps.length - 1) {
      this.stepIdx += 1;
      this.clampCursor();
    } else if (action === "space" && len > 0) {
      const current = opts[this.cursors[this.stepIdx]!]!.value;
      const set = this.selections[this.stepIdx]!;
      if (set.has(current)) set.delete(current);
      else set.add(current);
      this.value = this.snapshot();
    }
  }

  private clampCursor(): void {
    const len = this.currentOptions().length;
    if (len === 0) {
      this.cursors[this.stepIdx] = 0;
      return;
    }
    const cur = this.cursors[this.stepIdx]!;
    if (cur >= len) this.cursors[this.stepIdx] = len - 1;
  }

  private frame(): string {
    const step = this.steps[this.stepIdx]!;
    const opts = this.currentOptions();
    const lines: string[] = [];
    lines.push(this.tabs());
    lines.push(BAR);
    lines.push(`${BAR}  ${c.bold(step.label)}`);

    if (opts.length === 0) {
      lines.push(`${BAR}  ${c.dim(step.emptyHint)}`);
    } else {
      const cursor = this.cursors[this.stepIdx]!;
      const selected = this.selections[this.stepIdx]!;
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i]!;
        const isCursor = i === cursor;
        const isSelected = selected.has(opt.value);
        const isActive = this.isActive(this.stepIdx, opt.value);
        const box = isSelected ? c.green("◼") : c.dim("◻");
        const label = isCursor ? c.cyan(opt.label) : opt.label;
        const badge = isActive ? `  ${c.magenta("●")} ${c.dim("active")}` : "";
        const hint = opt.hint ? `  ${c.dim(`(${opt.hint})`)}` : "";
        lines.push(`${BAR}  ${box} ${label}${badge}${hint}`);
        if (isCursor && opt.details && opt.details.length > 0) {
          lines.push(`${BAR}      ${c.dim("includes:")}`);
          for (const item of opt.details) {
            lines.push(`${BAR}        ${c.dim("•")} ${c.dim(item)}`);
          }
        }
      }
    }

    lines.push(BAR);
    lines.push(`${BAR}  ${c.dim("← → step · ↑↓ move · space toggle · enter finish · ctrl+c cancel")}`);
    return lines.join("\n");
  }

  private tabs(): string {
    const parts = this.steps.map((s, i) => {
      const count = this.selections[i]!.size;
      const label = count > 0 ? `${s.key} (${count})` : s.key;
      if (i === this.stepIdx) return c.cyan(c.bold(`▸ ${label}`));
      return c.dim(`  ${label}`);
    });
    return `${c.dim("◆")}  ${parts.join("  ")}`;
  }
}

export async function runWizard(steps: WizardStep[]): Promise<WizardResult | null> {
  const prompt = new WizardPrompt(steps);
  const result = await prompt.prompt();
  if (isCancel(result)) return null;
  return result as WizardResult;
}
