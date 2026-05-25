import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { promisify } from "node:util";
import { VENV_ACCOUNTS_FILE, VENV_KEYCHAIN_SERVICE } from "./paths.js";

const execFileAsync = promisify(execFile);

export interface AccountMeta {
  email: string;
  orgId: string;
  orgName: string;
  subscriptionType: string;
  addedAt: string;
  lastValidatedAt: string;
}

interface AccountsFile {
  accounts: Record<string, AccountMeta>;
}

export class AccountError extends Error {}

export function loadAccounts(): Record<string, AccountMeta> {
  if (!existsSync(VENV_ACCOUNTS_FILE)) return {};
  try {
    const parsed = JSON.parse(readFileSync(VENV_ACCOUNTS_FILE, "utf8")) as AccountsFile;
    return parsed.accounts ?? {};
  } catch {
    return {};
  }
}

function saveAccounts(accounts: Record<string, AccountMeta>): void {
  mkdirSync(dirname(VENV_ACCOUNTS_FILE), { recursive: true });
  writeFileSync(
    VENV_ACCOUNTS_FILE,
    JSON.stringify({ accounts }, null, 2) + "\n",
    { mode: 0o600 },
  );
}

export function getToken(name: string): string {
  const result = spawnSync(
    "security",
    ["find-generic-password", "-s", VENV_KEYCHAIN_SERVICE, "-a", name, "-w"],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new AccountError(
      `No keychain entry for account "${name}". Run: claude-venv account add ${name}`,
    );
  }
  return result.stdout.trim();
}

function storeToken(name: string, token: string): void {
  const result = spawnSync(
    "security",
    [
      "add-generic-password",
      "-s",
      VENV_KEYCHAIN_SERVICE,
      "-a",
      name,
      "-w",
      token,
      "-U",
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new AccountError(
      `Failed to store token in keychain: ${result.stderr || result.stdout}`,
    );
  }
}

function deleteToken(name: string): void {
  spawnSync(
    "security",
    ["delete-generic-password", "-s", VENV_KEYCHAIN_SERVICE, "-a", name],
    { encoding: "utf8" },
  );
}

export interface ValidatedToken {
  email: string;
  orgId: string;
  orgName: string;
  subscriptionType: string;
}

export async function validateToken(token: string): Promise<ValidatedToken> {
  let stdout: string;
  try {
    const result = await execFileAsync("claude", ["auth", "status", "--json"], {
      env: { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: token },
      timeout: 15_000,
    });
    stdout = result.stdout;
  } catch (err: any) {
    stdout = err?.stdout ?? "";
    if (!stdout) {
      throw new AccountError(
        `Failed to validate token via 'claude auth status': ${err?.message ?? err}`,
      );
    }
  }
  let parsed: any;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new AccountError(`'claude auth status' returned non-JSON: ${stdout.slice(0, 200)}`);
  }
  if (!parsed.loggedIn) {
    throw new AccountError(
      `Token rejected by 'claude auth status' (loggedIn=false, authMethod=${parsed.authMethod}).`,
    );
  }
  return {
    email: parsed.email ?? "",
    orgId: parsed.orgId ?? "",
    orgName: parsed.orgName ?? "",
    subscriptionType: parsed.subscriptionType ?? "",
  };
}

export async function addAccount(name: string, token: string): Promise<AccountMeta> {
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
    throw new AccountError(
      `Invalid account name "${name}". Use letters, numbers, ".", "_", or "-".`,
    );
  }
  const validated = await validateToken(token);
  storeToken(name, token);
  const accounts = loadAccounts();
  const now = new Date().toISOString();
  const meta: AccountMeta = {
    ...validated,
    addedAt: accounts[name]?.addedAt ?? now,
    lastValidatedAt: now,
  };
  accounts[name] = meta;
  saveAccounts(accounts);
  return meta;
}

export function removeAccount(name: string): boolean {
  const accounts = loadAccounts();
  if (!accounts[name]) {
    deleteToken(name);
    return false;
  }
  delete accounts[name];
  saveAccounts(accounts);
  deleteToken(name);
  return true;
}

export async function refreshAccount(name: string): Promise<AccountMeta> {
  const accounts = loadAccounts();
  if (!accounts[name]) {
    throw new AccountError(`Account "${name}" not found.`);
  }
  const token = getToken(name);
  const validated = await validateToken(token);
  const meta: AccountMeta = {
    ...validated,
    addedAt: accounts[name]!.addedAt,
    lastValidatedAt: new Date().toISOString(),
  };
  accounts[name] = meta;
  saveAccounts(accounts);
  return meta;
}

export function hasKeychainEntry(name: string): boolean {
  const result = spawnSync(
    "security",
    ["find-generic-password", "-s", VENV_KEYCHAIN_SERVICE, "-a", name],
    { stdio: "ignore" },
  );
  return result.status === 0;
}
