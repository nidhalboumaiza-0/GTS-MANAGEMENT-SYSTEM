import "server-only";
import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  authTag: string;
}

function parseBase64Key(rawKey: string | undefined): Buffer {
  const trimmed = (rawKey ?? "").trim().replace(/^["']|["']$/g, "");
  if (!trimmed) {
    throw new Error("Encryption configuration is missing");
  }
  const key = Buffer.from(trimmed, "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error("Encryption configuration is invalid");
  }
  return key;
}

export function getCredentialsEncryptionKey(keyOverride?: Buffer): Buffer {
  if (keyOverride) {
    if (keyOverride.length !== KEY_BYTES) {
      throw new Error("Encryption configuration is invalid");
    }
    return keyOverride;
  }
  return parseBase64Key(process.env.CREDENTIALS_ENCRYPTION_KEY);
}

export function encryptSecret(
  plaintext: string,
  keyOverride?: Buffer,
): EncryptedSecret {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("Secret value cannot be empty");
  }
  const key = getCredentialsEncryptionKey(keyOverride);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

export function decryptSecret(
  payload: EncryptedSecret,
  keyOverride?: Buffer,
): string {
  const key = getCredentialsEncryptionKey(keyOverride);
  const iv = Buffer.from(payload.iv, "base64");
  const authTag = Buffer.from(payload.authTag, "base64");
  const ciphertext = Buffer.from(payload.ciphertext, "base64");

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new Error("Unable to decrypt stored secret");
  }

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    throw new Error("Unable to decrypt stored secret");
  }
}
