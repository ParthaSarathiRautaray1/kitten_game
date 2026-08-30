/**
 * Short, shareable join codes such as `K7PQ2X`.
 *
 * The alphabet omits look-alikes (0/O, 1/I/L) so codes can be read aloud or
 * typed from a screenshot. 30^6 ≈ 729 million codes; collisions are handled
 * by retrying on the database's unique constraint.
 */
export const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ2345679";
export const JOIN_CODE_LENGTH = 6;

const CODE_PATTERN = new RegExp(`^[${JOIN_CODE_ALPHABET}]{${JOIN_CODE_LENGTH}}$`);

/** A fresh random code using the platform CSPRNG. */
export function generateJoinCode(): string {
  const bytes = new Uint8Array(JOIN_CODE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) {
    // 256 % 30 = 16, so the bias per character is < 1%; fine for join codes.
    code += JOIN_CODE_ALPHABET[byte % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

/** Canonicalise user input: trim, upper-case and drop spaces/dashes. */
export function normalizeJoinCode(input: string): string {
  return input.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function isValidJoinCode(code: string): boolean {
  return CODE_PATTERN.test(code);
}
