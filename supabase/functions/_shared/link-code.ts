export const LINK_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const LINK_CODE_LENGTH = 8;
export const LINK_CODE_TTL_MS = 10 * 60 * 1000;
export const REDEEM_LIMIT = 8;
export const REDEEM_WINDOW_MS = 10 * 60 * 1000;
export const CREATE_LIMIT = 12;
export const CREATE_WINDOW_MS = 60 * 60 * 1000;

export function normalizeLinkCode(input: string): string | null {
  const code = input.trim().toUpperCase().replace(/[\s-]+/g, "");
  if (code.length < 6 || code.length > LINK_CODE_LENGTH) return null;
  for (const character of code) {
    if (!LINK_CODE_ALPHABET.includes(character)) return null;
  }
  return code;
}

export function formatLinkCode(code: string): string {
  const clean = code.replace(/\s+/g, "");
  if (clean.length <= 4) return clean;
  return `${clean.slice(0, 4)} ${clean.slice(4)}`;
}

export function generateLinkCode(): string {
  const limit = 256 - (256 % LINK_CODE_ALPHABET.length);
  let code = "";
  while (code.length < LINK_CODE_LENGTH) {
    const bytes = new Uint8Array(LINK_CODE_LENGTH);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= limit) continue;
      code += LINK_CODE_ALPHABET[byte % LINK_CODE_ALPHABET.length];
      if (code.length === LINK_CODE_LENGTH) break;
    }
  }
  return code;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashLinkCode(code: string, pepper: string): Promise<string> {
  return sha256Hex(`${pepper}:${code}`);
}
