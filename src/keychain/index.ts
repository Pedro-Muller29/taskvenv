import { platform } from "node:os";
import { darwinKeychain } from "./darwin.js";
import { linuxKeychain } from "./linux.js";
import { win32Keychain } from "./win32.js";
import { type Keychain, KeychainError } from "./types.js";

export { KeychainError } from "./types.js";
export type { Keychain } from "./types.js";

export function getKeychain(): Keychain {
  switch (platform()) {
    case "darwin":
      return darwinKeychain;
    case "linux":
      return linuxKeychain;
    case "win32":
      return win32Keychain;
    default:
      throw new KeychainError(`Unsupported platform: ${platform()}`);
  }
}
