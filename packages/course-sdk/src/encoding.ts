/**
 * Browser-safe encoding helpers (no Node `Buffer`): UTF-8 via TextEncoder/TextDecoder, which exist
 * in every browser and in Node >= 18, and a hand-written base64url codec.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LOOKUP: Readonly<Record<string, number>> = Object.fromEntries(
  Array.from({ length: ALPHABET.length }, (_, index) => [ALPHABET.charAt(index), index]),
);

/** Encodes bytes as base64url without padding (RFC 4648 §5). */
export function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    const n = (b0 << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0);
    out += ALPHABET.charAt((n >> 18) & 63) + ALPHABET.charAt((n >> 12) & 63);
    if (b1 !== undefined) out += ALPHABET.charAt((n >> 6) & 63);
    if (b2 !== undefined) out += ALPHABET.charAt(n & 63);
  }
  return out;
}

/** Decodes base64url (padding optional). Throws on characters outside the alphabet. */
export function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.replace(/=+$/, '');
  if (clean.length % 4 === 1) throw new Error('invalid base64url length');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = LOOKUP[char];
    if (value === undefined) throw new Error(`invalid base64url character "${char}"`);
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

export function utf8Encode(text: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(text);
}

export function utf8Decode(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** Lowercase hex of the SHA-256 of a UTF-8 string, using Web Crypto (browser and Node). */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', utf8Encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Random base64url string from `byteLength` random bytes (Web Crypto). */
export function randomBase64Url(byteLength = 16): string {
  return bytesToBase64Url(globalThis.crypto.getRandomValues(new Uint8Array(byteLength)));
}
