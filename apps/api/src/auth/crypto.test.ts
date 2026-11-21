import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, parseEncryptionKey } from './crypto';

const key = randomBytes(32);

describe('encryptSecret / decryptSecret', () => {
  it('round-trips a token', () => {
    const encrypted = encryptSecret('gho_abc123', key);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain('gho_abc123');
    expect(decryptSecret(encrypted, key)).toBe('gho_abc123');
  });

  it('uses a fresh IV so equal inputs encrypt differently', () => {
    expect(encryptSecret('same', key)).not.toBe(encryptSecret('same', key));
  });

  it('fails with the wrong key', () => {
    const encrypted = encryptSecret('gho_abc123', key);
    expect(() => decryptSecret(encrypted, randomBytes(32))).toThrow();
  });

  it('fails if the ciphertext was tampered with', () => {
    const [v, iv, tag, ct] = encryptSecret('gho_abc123', key).split(':');
    const flipped = Buffer.from(ct ?? '', 'base64');
    flipped[0] = (flipped[0] ?? 0) ^ 0xff;
    expect(() => decryptSecret([v, iv, tag, flipped.toString('base64')].join(':'), key)).toThrow();
  });

  it('rejects unknown formats', () => {
    expect(() => decryptSecret('v2:a:b:c', key)).toThrow(/format/);
    expect(() => decryptSecret('garbage', key)).toThrow(/format/);
  });
});

describe('parseEncryptionKey', () => {
  it('accepts a 32-byte base64 key and rejects others', () => {
    expect(parseEncryptionKey(key.toString('base64'))).toHaveLength(32);
    expect(() => parseEncryptionKey(randomBytes(16).toString('base64'))).toThrow(/32 bytes/);
  });
});
