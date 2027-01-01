/// <reference types="vite/client" />

declare module "bcrypt-pbkdf" {
  /** Fills `key` and returns 0, or returns -1 when the arguments can't be used. */
  export function pbkdf(
    pass: Uint8Array,
    passLength: number,
    salt: Uint8Array,
    saltLength: number,
    key: Uint8Array,
    keyLength: number,
    rounds: number
  ): number;
}
