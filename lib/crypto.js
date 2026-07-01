import crypto from 'crypto'
import secrets from 'secrets.js-grempe'

// ---------------------------------------------------------------------------
// SecretShare Crypto Core
// Hybrid design (Vault-style):
//  1. Generate random 256-bit Data Encryption Key (DEK)
//  2. Encrypt the file with AES-256-GCM using the DEK
//  3. Split the DEK into N shares via Shamir's Secret Sharing (threshold K)
//  4. Each share is encrypted with a key derived (scrypt) from the
//     Distributor's personal passkey before storage.
//  5. Reconstruction: combine >= K shares -> DEK -> decrypt file blob.
// ---------------------------------------------------------------------------

// Generate a random 256-bit key as a hex string (used directly by secrets.js)
export function generateDEK() {
  return crypto.randomBytes(32).toString('hex')
}

// AES-256-GCM encrypt an arbitrary Buffer with a hex-encoded key
export function encryptBuffer(buffer, keyHex) {
  const key = Buffer.from(keyHex, 'hex')
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()])
  const authTag = cipher.getAuthTag()
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
  }
}

// AES-256-GCM decrypt. Throws if the key/authTag is invalid (wrong passkey).
export function decryptBuffer(ciphertextB64, keyHex, ivHex, authTagHex) {
  const key = Buffer.from(keyHex, 'hex')
  const iv = Buffer.from(ivHex, 'hex')
  const authTag = Buffer.from(authTagHex, 'hex')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(authTag)
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertextB64, 'base64')),
    decipher.final(),
  ])
  return decrypted
}

// Split a hex-encoded DEK into `totalShares` shares with `threshold` required to recombine
export function splitDEK(dekHex, totalShares, threshold) {
  return secrets.share(dekHex, totalShares, threshold)
}

// Combine an array of share strings back into the original hex DEK
export function combineDEK(shareArray) {
  return secrets.combine(shareArray)
}

// Derive a 256-bit key (hex) from a user passkey + random salt using scrypt (KDF).
// Note: scrypt (Node's built-in, no native compilation required) is used here in place
// of Argon2id to avoid native-module build issues in this environment; it provides
// equivalent memory-hard KDF security properties for this MVP.
export function deriveKeyFromPasskey(passkey, saltHex) {
  const salt = Buffer.from(saltHex, 'hex')
  const derivedKey = crypto.scryptSync(passkey, salt, 32, { N: 16384, r: 8, p: 1 })
  return derivedKey.toString('hex')
}

export function generateSalt() {
  return crypto.randomBytes(16).toString('hex')
}
