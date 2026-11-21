import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// AES-256-GCM gives confidentiality plus tamper detection (the auth tag), with no extra deps.
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12; // the recommended IV size for GCM
// Version prefix lets us rotate algorithm/key later without guessing the old format.
const FORMAT_VERSION = 'v1';

export function parseEncryptionKey(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, 'base64');
  if (key.length !== 32) {
    throw new Error('Encryption key must be 32 bytes (base64-encoded)');
  }
  return key;
}

/** Returns "v1:<iv>:<tag>:<ciphertext>" with base64 parts. A fresh random IV is used every call. */
export function encryptSecret(plaintext: string, key: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const parts = [iv, tag, ciphertext].map((buf) => buf.toString('base64'));
  return [FORMAT_VERSION, ...parts].join(':');
}

export function decryptSecret(payload: string, key: Buffer): string {
  const [version, ivB64, tagB64, ciphertextB64, ...rest] = payload.split(':');
  if (
    version !== FORMAT_VERSION ||
    ivB64 === undefined ||
    tagB64 === undefined ||
    ciphertextB64 === undefined ||
    rest.length > 0
  ) {
    throw new Error('Unrecognized encrypted secret format');
  }
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  // final() throws if the ciphertext or tag was tampered with, or the key is wrong.
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
