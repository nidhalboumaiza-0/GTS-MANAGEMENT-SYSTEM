import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { saveCredentialSchema } from "@/features/credentials/schemas";
import {
  decryptSecret,
  encryptSecret,
  getCredentialsEncryptionKey,
} from "@/lib/crypto";

describe("Module 11: AES-256-GCM credentials encryption", () => {
  const keyA = crypto.randomBytes(32);
  const keyB = crypto.randomBytes(32);

  it("encrypts and decrypts UTF-8 secrets round-trip with a fresh 12-byte IV", () => {
    const secret = "P@ssw0rd!_تونس_2026#";
    const first = encryptSecret(secret, keyA);
    const second = encryptSecret(secret, keyA);

    expect(Buffer.from(first.iv, "base64").length).toBe(12);
    expect(Buffer.from(first.authTag, "base64").length).toBe(16);
    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(first.ciphertext).not.toContain(secret);

    expect(decryptSecret(first, keyA)).toBe(secret);
    expect(decryptSecret(second, keyA)).toBe(secret);
  });

  it("fails decryption with a wrong key without leaking key or plaintext", () => {
    const secret = "SuperSecret#99";
    const encrypted = encryptSecret(secret, keyA);

    expect(() => decryptSecret(encrypted, keyB)).toThrow(
      "Unable to decrypt stored secret",
    );
  });

  it("fails decryption when ciphertext or authTag is tampered", () => {
    const encrypted = encryptSecret("PortalSecret!42", keyA);
    const cipherBuf = Buffer.from(encrypted.ciphertext, "base64");
    cipherBuf[0] = cipherBuf[0] ^ 0xff;

    expect(() =>
      decryptSecret({ ...encrypted, ciphertext: cipherBuf.toString("base64") }, keyA),
    ).toThrow("Unable to decrypt stored secret");

    const tagBuf = Buffer.from(encrypted.authTag, "base64");
    tagBuf[0] = tagBuf[0] ^ 0xff;
    expect(() =>
      decryptSecret({ ...encrypted, authTag: tagBuf.toString("base64") }, keyA),
    ).toThrow("Unable to decrypt stored secret");
  });

  it("rejects invalid key lengths without exposing key material", () => {
    const shortKey = crypto.randomBytes(16);
    expect(() => getCredentialsEncryptionKey(shortKey)).toThrow(
      "Encryption configuration is invalid",
    );
  });

  it("validates credential save inputs with Zod", () => {
    expect(
      saveCredentialSchema.safeParse({
        studentId: "550e8400-e29b-41d4-a716-446655440000",
        email: "student.apply@example.com",
        password: "MyPortalPassword123",
        locale: "fr",
      }).success,
    ).toBe(true);

    expect(
      saveCredentialSchema.safeParse({
        studentId: "550e8400-e29b-41d4-a716-446655440000",
        email: "not-an-email",
        password: "MyPortalPassword123",
        locale: "en",
      }).success,
    ).toBe(false);
  });
});
