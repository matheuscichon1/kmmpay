import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gcm } from '@noble/ciphers/aes.js';
import { randomBytes } from 'node:crypto';

test('AES-256-GCM cifra, decifra e detecta adulteração', () => {
  const key = randomBytes(32), iv = randomBytes(12);
  const ct = gcm(key, iv).encrypt(new TextEncoder().encode('529.982.247-25'));
  assert.equal(new TextDecoder().decode(gcm(key, iv).decrypt(ct)), '529.982.247-25');
  ct[0] ^= 1;
  assert.throws(() => gcm(key, iv).decrypt(ct));
});
