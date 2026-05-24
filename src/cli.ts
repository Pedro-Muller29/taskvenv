#!/usr/bin/env node
import { Command } from "commander";
import { initCommand } from "./commands/init.js";
import { runCommand } from "./commands/run.js";

const program = new Command();

program
  .name("claude-venv")
  .description("Composable, scoped task-mode environments for Claude Code")
  .version("0.1.0");

program
  .command("init")
  .description("Scaffold a new env manifest at ~/.claude-venv/envs/<name>/env.yaml")
  .argument("<name>")
  .action((name: string) => {
    initCommand(name);
  });

program
  .command("run")
  .description("Build the overlay for <name> and exec claude with it")
  .argument("<name>")
  .option("--dry-run", "print the resolved command and overlay contents without exec", false)
  .allowUnknownOption(true)
  .helpOption(false)
  .action(async (name: string, options: { dryRun: boolean }, cmd) => {
    const passthrough = cmd.args.slice(1);
    const code = await runCommand(name, {
      dryRun: options.dryRun,
      passthrough,
    });
    process.exit(code);
  });

try {
  await program.parseAsync(process.argv);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`claude-venv: ${message}\n`);
  process.exit(1);
}
