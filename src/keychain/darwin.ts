import { spawnSync } from "node:child_process";
import { VENV_KEYCHAIN_SERVICE } from "../paths.js";
import { type Keychain, KeychainError } from "./types.js";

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
    const result = spawnSync(
      "security",
      ["find-generic-password", "-s", VENV_KEYCHAIN_SERVICE, "-a", account, "-w"],
      { encoding: "utf8" },
    );
    if (result.status !== 0) {
      throw new KeychainError(`No keychain entry for account "${account}".`);
    }
    return result.stdout.trim();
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
