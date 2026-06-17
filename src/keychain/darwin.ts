import { spawnSync } from "node:child_process";
import { LEGACY_KEYCHAIN_SERVICE, VENV_KEYCHAIN_SERVICE } from "../paths.js";
import { type Keychain, KeychainError } from "./types.js";

function findPassword(service: string, account: string): string | null {
  const result = spawnSync(
    "security",
    ["find-generic-password", "-s", service, "-a", account, "-w"],
    { encoding: "utf8" },
  );
  return result.status === 0 ? result.stdout.trim() : null;
}

// macOS: built-in `security` CLI. Available on every Mac, no install needed.
// Known soft spot: store() passes the secret as an argv ("-w <token>") for ~ms.
// Closing this requires a native Security.framework binding; see README.
export const darwinKeychain: Keychain = {
  backend: "macOS Keychain (security)",

  store(account, secret) {
    const result = spawnSync(
      "security",
      [
        "add-generic-password",
        "-s",
        VENV_KEYCHAIN_SERVICE,
        "-a",
        account,
        "-w",
        secret,
        "-U",
      ],
      { encoding: "utf8" },
    );
    if (result.status !== 0) {
      throw new KeychainError(
        `security add-generic-password failed: ${result.stderr || result.stdout}`,
      );
    }
  },

  retrieve(account) {
    const current = findPassword(VENV_KEYCHAIN_SERVICE, account);
    if (current !== null) return current;

    // Lazy, self-healing migration from the pre-rename service name.
    const legacy = findPassword(LEGACY_KEYCHAIN_SERVICE, account);
    if (legacy !== null) {
      this.store(account, legacy);
      spawnSync(
        "security",
        ["delete-generic-password", "-s", LEGACY_KEYCHAIN_SERVICE, "-a", account],
        { encoding: "utf8" },
      );
      return legacy;
    }
    throw new KeychainError(`No keychain entry for account "${account}".`);
  },

  delete(account) {
    spawnSync(
      "security",
      ["delete-generic-password", "-s", VENV_KEYCHAIN_SERVICE, "-a", account],
      { encoding: "utf8" },
    );
  },

  exists(account) {
    const result = spawnSync(
      "security",
      ["find-generic-password", "-s", VENV_KEYCHAIN_SERVICE, "-a", account],
      { stdio: "ignore" },
    );
    return result.status === 0;
  },
};
