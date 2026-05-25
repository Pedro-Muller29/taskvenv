#!/usr/bin/env node
import { Command } from "commander";
import {
  accountAddCommand,
  accountListCommand,
  accountRefreshCommand,
  accountRemoveCommand,
} from "./commands/account.js";
import { deleteCommand } from "./commands/delete.js";
import { editCommand } from "./commands/edit.js";
import { initCommand } from "./commands/init.js";
import { listCommand } from "./commands/list.js";
import { runCommand } from "./commands/run.js";
import { showCommand } from "./commands/show.js";
import { writeErr } from "./ui.js";

const program = new Command();

program
  .name("claude-venv")
  .description("Composable, scoped task-mode environments for Claude Code")
  .version("0.1.0");

program
  .command("init")
  .description("Scaffold a new env manifest at ~/.claude-venv/envs/<name>/env.yaml")
  .argument("<name>")
  .option("--bare", "skip interactive selection and write an empty commented template", false)
  .action(async (name: string, options: { bare: boolean }) => {
    await initCommand(name, { bare: options.bare });
  });

program
  .command("list")
  .description("List all envs under ~/.claude-venv/envs/")
  .action(() => {
    listCommand();
  });

program
  .command("edit")
  .description("Reopen the interactive wizard to modify an existing env")
  .argument("<name>")
  .action(async (name: string) => {
    await editCommand(name);
  });

program
  .command("show")
  .description("Print manifest and resolved skills/plugins/mcps for <name>")
  .argument("<name>")
  .action((name: string) => {
    showCommand(name);
  });

program
  .command("delete")
  .description("Remove env directory at ~/.claude-venv/envs/<name>")
  .argument("<name>")
  .option("-y, --yes", "skip the confirmation prompt", false)
  .action(async (name: string, options: { yes: boolean }) => {
    await deleteCommand(name, { yes: options.yes });
  });

const account = program
  .command("account")
  .description("Manage Claude Max accounts (long-lived tokens stored in keychain)");

account
  .command("add")
  .description("Register a new account by pasting a token from `claude setup-token`")
  .argument("<name>")
  .action(async (name: string) => {
    await accountAddCommand(name);
  });

account
  .command("list")
  .description("List registered accounts")
  .action(() => {
    accountListCommand();
  });

account
  .command("remove")
  .description("Remove a registered account (keychain + registry)")
  .argument("<name>")
  .action((name: string) => {
    accountRemoveCommand(name);
  });

account
  .command("refresh")
  .description("Re-validate the stored token and update cached metadata")
  .argument("<name>")
  .action(async (name: string) => {
    await accountRefreshCommand(name);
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
  writeErr(message);
  process.exit(1);
}
