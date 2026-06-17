import { spawnSync } from "node:child_process";
import { LEGACY_KEYCHAIN_SERVICE, VENV_KEYCHAIN_SERVICE } from "../paths.js";
import { type Keychain, KeychainError } from "./types.js";

function lookupSecret(service: string, account: string): string | null {
  const result = spawnSync(
    "secret-tool",
    ["lookup", "service", service, "account", account],
    { encoding: "utf8" },
  );
  if (result.status !== 0 || !result.stdout) return null;
  // secret-tool lookup outputs the value with no trailing newline; trim defensively.
  return result.stdout.replace(/\n$/, "");
}

// Linux: libsecret via `secret-tool`. Requires `libsecret-tools` package:
//   Debian/Ubuntu:  apt install libsecret-tools
//   Fedora/RHEL:    dnf install libsecret
//   Arch:           pacman -S libsecret
// Backs onto whatever Secret Service is registered (GNOME Keyring, KWallet).
// Headless servers without a Secret Service daemon won't work — flagged at use.
//
// secret-tool reads the secret from STDIN, so no argv exposure on write.
export const linuxKeychain: Keychain = {
  backend: "libsecret (secret-tool)",

  store(account, secret) {
    ensureSecretToolAvailable();
    const result = spawnSync(
      "secret-tool",
      [
        "store",
        "--label",
        `taskvenv token: ${account}`,
        "service",
        VENV_KEYCHAIN_SERVICE,
        "account",
        account,
      ],
      { encoding: "utf8", input: secret },
    );
    if (result.status !== 0) {
      throw new KeychainError(
        `secret-tool store failed: ${result.stderr || result.stdout || "unknown error"}. ` +
          `Is a Secret Service daemon (GNOME Keyring / KWallet) running?`,
      );
    }
  },

  retrieve(account) {
    ensureSecretToolAvailable();
    const current = lookupSecret(VENV_KEYCHAIN_SERVICE, account);
    if (current !== null) return current;

    // Lazy, self-healing migration from the pre-rename service name.
    const legacy = lookupSecret(LEGACY_KEYCHAIN_SERVICE, account);
    if (legacy !== null) {
      this.store(account, legacy);
      spawnSync(
        "secret-tool",
        ["clear", "service", LEGACY_KEYCHAIN_SERVICE, "account", account],
        { stdio: "ignore" },
      );
      return legacy;
    }
    throw new KeychainError(`No keychain entry for account "${account}".`);
  },

  delete(account) {
    if (!isSecretToolAvailable()) return;
    spawnSync(
      "secret-tool",
      ["clear", "service", VENV_KEYCHAIN_SERVICE, "account", account],
      { stdio: "ignore" },
    );
  },

  exists(account) {
    if (!isSecretToolAvailable()) return false;
    const result = spawnSync(
      "secret-tool",
      ["lookup", "service", VENV_KEYCHAIN_SERVICE, "account", account],
      { stdio: ["ignore", "ignore", "ignore"] },
    );
    return result.status === 0;
  },
};

let cachedAvailability: boolean | undefined;

function isSecretToolAvailable(): boolean {
  if (cachedAvailability !== undefined) return cachedAvailability;
  const result = spawnSync("secret-tool", ["--version"], { stdio: "ignore" });
  cachedAvailability = result.status === 0;
  return cachedAvailability;
}

function ensureSecretToolAvailable(): void {
  if (isSecretToolAvailable()) return;
  throw new KeychainError(
    "secret-tool not found. Install with: apt install libsecret-tools  " +
      "(or your distro's libsecret package). taskvenv uses libsecret to store " +
      "tokens; without it, accounts can't be persisted on Linux.",
  );
}
