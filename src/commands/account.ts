import { password, spinner, isCancel, cancel } from "@clack/prompts";
import { promptOutput } from "../prompt-theme.js";
import {
  AccountError,
  addAccount,
  loadAccounts,
  refreshAccount,
  removeAccount,
} from "../accounts.js";
import { c, sym, writeErr, writeOut } from "../ui.js";

export async function accountAddCommand(name: string): Promise<void> {
  if (!process.stdin.isTTY) {
    throw new Error(`"account add" requires an interactive terminal (stdin must be a TTY).`);
  }
  writeOut(c.bold(`Linking account "${name}"`));
  writeOut("");
  writeOut("  Steps:");
  writeOut(`    1. In a fresh terminal, run: ${c.accent("claude setup-token")}`);
  writeOut("    2. Authorize in the browser with the account you want here.");
  writeOut("    3. Copy the token starting with sk-ant-oat01-…");
  writeOut("");

  const token = await password({
    message: "Paste token (input hidden):",
    mask: "*",
    output: promptOutput,
    validate(value) {
      if (!value || value.trim().length < 20) return "Token looks too short.";
      if (!value.trim().startsWith("sk-ant-")) return "Expected token to start with sk-ant-…";
      return undefined;
    },
  });
  if (isCancel(token)) {
    cancel("aborted.", { output: promptOutput });
    process.exit(0);
  }

  const loader = spinner({ output: promptOutput });
  loader.start("Validating token via claude auth status…");
  let meta;
  try {
    meta = await addAccount(name, (token as string).trim());
  } catch (err) {
    loader.stop("Validation failed");
    if (err instanceof AccountError) {
      writeErr(err.message);
      process.exit(1);
    }
    throw err;
  }
  loader.stop(`Validated: ${meta.email} (${meta.orgName}, ${meta.subscriptionType})`);
  writeOut(`${sym.ok} Account ${c.bold(name)} stored.`);
  writeOut(`  ${c.dim("keychain:")} service=taskvenv-token, account=${name}`);
  writeOut(`  ${c.dim("registry:")} ~/.taskvenv/accounts.json`);
}

export function accountListCommand(): void {
  const accounts = loadAccounts();
  const entries = Object.entries(accounts);
  if (entries.length === 0) {
    writeOut(c.dim("No accounts registered. Add one with: taskvenv account add <name>"));
    return;
  }
  const maxName = Math.max(...entries.map(([n]) => n.length), 8);
  for (const [name, meta] of entries) {
    const pad = name.padEnd(maxName);
    writeOut(
      `${c.bold(pad)}  ${meta.email}  ${c.dim(`(${meta.orgName}, ${meta.subscriptionType})`)}`,
    );
  }
}

export function accountRemoveCommand(name: string): void {
  const had = removeAccount(name);
  if (had) {
    writeOut(`${sym.ok} Removed account ${c.bold(name)} (keychain + registry).`);
  } else {
    writeOut(
      `${c.dim("No registry entry for")} ${c.bold(name)}${c.dim("; keychain entry (if any) also cleared.")}`,
    );
  }
}

export async function accountRefreshCommand(name: string): Promise<void> {
  const loader = spinner({ output: promptOutput });
  loader.start(`Refreshing ${name}…`);
  try {
    const meta = await refreshAccount(name);
    loader.stop(`Refreshed: ${meta.email} (${meta.orgName}, ${meta.subscriptionType})`);
  } catch (err) {
    loader.stop("Refresh failed");
    if (err instanceof AccountError) {
      writeErr(err.message);
      process.exit(1);
    }
    throw err;
  }
}
