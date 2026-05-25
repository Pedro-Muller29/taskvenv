export interface Keychain {
  /** Human-readable name of the underlying backend (for error messages). */
  readonly backend: string;
  /** Store or overwrite a secret. */
  store(account: string, secret: string): void;
  /** Retrieve a secret. Throws KeychainError if absent or backend errors. */
  retrieve(account: string): string;
  /** Delete a secret. No-op if absent. */
  delete(account: string): void;
  /** Check existence without retrieving the value. */
  exists(account: string): boolean;
}

export class KeychainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeychainError";
  }
}
