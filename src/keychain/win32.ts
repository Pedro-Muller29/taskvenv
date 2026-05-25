import { type Keychain, KeychainError } from "./types.js";

// Windows: not yet supported. The built-in `cmdkey` cannot read secrets back,
// and a robust implementation needs PowerShell + CredentialManager module or
// a native binding to wincred. Until then, surface a clear error so users on
// Windows don't hit cryptic failures.
function notSupported(): never {
  throw new KeychainError(
    "Windows is not yet supported for claude-venv accounts. " +
      "Use WSL (which gives you the Linux libsecret backend) or open an issue " +
      "asking for native Windows Credential Manager support.",
  );
}

export const win32Keychain: Keychain = {
  backend: "Windows Credential Manager (unsupported)",
  store: notSupported,
  retrieve: notSupported,
  delete: notSupported,
  exists: () => false,
};
