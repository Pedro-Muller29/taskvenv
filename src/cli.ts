#!/usr/bin/env node
import { Command } from "commander";
import {
  accountAddCommand,
  accountListCommand,
  accountRefreshCommand,
  accountRemoveCommand,
} from "./commands/account.js";
import { activateCommand } from "./commands/activate.js";
import { deleteCommand } from "./commands/delete.js";
import { editCommand } from "./commands/edit.js";
import { initCommand } from "./commands/init.js";
import { installCommand } from "./commands/install.js";
import { listCommand } from "./commands/list.js";
import { runCommand } from "./commands/run.js";
import { showCommand } from "./commands/show.js";
import {
  skillAddCommand,
  skillListCommand,
  skillRemoveCommand,
} from "./commands/skill.js";
import { migrateVenvHome } from "./migrate.js";
import { banner } from "./brand.js";
import { writeErr } from "./ui.js";

// Move an existing install from the pre-rename data home before any command
// touches the filesystem. No-op on fresh installs.
migrateVenvHome();

const program = new Command();

program
  .name("taskvenv")
  .description("Composable, scoped task-mode environments for Claude Code")
  .version("0.1.0")
  .addHelpText("beforeAll", () => banner());

program
  .command("init")
  .description("Scaffold a new env manifest at ~/.taskvenv/envs/<name>/env.yaml")
  .argument("<name>")
  .option("--bare", "skip interactive selection and write an empty commented template", false)
  .action(async (name: string, options: { bare: boolean }) => {
    await initCommand(name, { bare: options.bare });
  });

program
  .command("list")
  .description("List all envs under ~/.taskvenv/envs/")
  .action(() => {
    listCommand();
  });

program
  .command("edit")
  .description("Reopen the interactive wizard to modify an existing env")
  .argument("[name]", "env name (defaults to $TASKVENV inside an activated subshell)")
  .action(async (name: string | undefined) => {
    await editCommand(name);
  });

program
  .command("show")
  .description("Print manifest and resolved skills/plugins/mcps for <name>")
  .argument("[name]", "env name (defaults to $TASKVENV inside an activated subshell)")
  .action((name: string | undefined) => {
    showCommand(name);
  });

program
  .command("delete")
  .description("Remove env directory at ~/.taskvenv/envs/<name>")
  .argument("[name]", "env name (defaults to $TASKVENV inside an activated subshell)")
  .option("-y, --yes", "skip the confirmation prompt", false)
  .action(async (name: string | undefined, options: { yes: boolean }) => {
    await deleteCommand(name, { yes: options.yes });
  });

program
  .command("activate")
  .description("Spawn a subshell with <name> active (claude shim on PATH, $TASKVENV set)")
  .argument("<name>")
  .action(async (name: string) => {
    const code = await activateCommand(name);
    process.exit(code);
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

const skill = program
  .command("skill")
  .description("Install/uninstall standalone skills inside a venv (deep copy)");

skill
  .command("add")
  .description("Copy a skill into the venv and register it (<env> defaults to $TASKVENV)")
  .argument("[env]")
  .argument("[source]", "path to a skill dir OR id of a skill in ~/.claude/skills/")
  .action((a: string | undefined, b: string | undefined) => {
    const [env, source] = b === undefined ? [undefined, a] : [a, b];
    if (!source) {
      throw new Error("skill add requires a <source> (path or id of a skill).");
    }
    skillAddCommand(env, source);
  });

skill
  .command("remove")
  .description("Delete the venv-local copy and remove the id (<env> defaults to $TASKVENV)")
  .argument("[env]")
  .argument("[id]")
  .action((a: string | undefined, b: string | undefined) => {
    const [env, id] = b === undefined ? [undefined, a] : [a, b];
    if (!id) {
      throw new Error("skill remove requires an <id>.");
    }
    skillRemoveCommand(env, id);
  });

skill
  .command("list")
  .description("List skills registered in <env> (defaults to $TASKVENV), local vs global vs missing")
  .argument("[env]")
  .action((env: string | undefined) => {
    skillListCommand(env);
  });

program
  .command("run")
  .description("Build the overlay for <name> and exec claude with it (the activate shim)")
  .argument("[name]", "env name (defaults to $TASKVENV inside an activated subshell)")
  .option("--dry-run", "print the resolved command and overlay contents without exec", false)
  .allowUnknownOption(true)
  .helpOption(false)
  .action(async (name: string | undefined, options: { dryRun: boolean }, cmd) => {
    const passthrough = name !== undefined ? cmd.args.slice(1) : cmd.args;
    const code = await runCommand(name, {
      dryRun: options.dryRun,
      passthrough,
    });
    process.exit(code);
  });

program
  .command("install")
  .description("Run an installer in a sandbox and harvest its skills into <env>")
  .argument("[env]", "env name (defaults to $TASKVENV); the installer command follows --")
  .argument("[cmd...]", "installer command, e.g. -- npx --yes @scope/pkg install ...")
  .allowUnknownOption(true)
  .helpOption(false)
  .action(async () => {
    // Read raw argv so the `--` boundary is unambiguous: env is the first
    // non-flag token before `--`; the installer command is everything after.
    const argv = process.argv;
    const installIdx = argv.indexOf("install");
    const sep = argv.indexOf("--", installIdx + 1);
    const preTokens = (
      sep === -1 ? argv.slice(installIdx + 1) : argv.slice(installIdx + 1, sep)
    ).filter((t) => !t.startsWith("-"));
    const env = preTokens[0];
    const cmd = sep === -1 ? [] : argv.slice(sep + 1);
    const code = await installCommand(env, cmd);
    process.exit(code);
  });

try {
  await program.parseAsync(process.argv);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  writeErr(message);
  process.exit(1);
}
