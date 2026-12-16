import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { RecoveryProvider } from "./recovery-provider.js";
import { ApplicationError } from "./errors.js";
import { validateRecoveryMetadata } from "./recovery-engine.js";

export const DEMONSTRATION_SECRET = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
const VERSION = "v1";
const aad = (document: string): Buffer => Buffer.from(JSON.stringify([VERSION, document]), "utf8");

function decodeBase64Url(value: string): Buffer | undefined {
  if (!/^[A-Za-z0-9_-]+$/u.test(value)) return undefined;
  const decoded = Buffer.from(value, "base64url");
  return decoded.toString("base64url") === value ? decoded : undefined;
}

export function createEncryptedTokenProvider(
  secret: string | undefined = process.env.REDACTION_SECRET,
): RecoveryProvider {
  const key = decodeBase64Url(secret ?? DEMONSTRATION_SECRET);
  if (key === undefined || key.length !== 32) {
    throw new ApplicationError("INVALID_SECRET", "REDACTION_SECRET must be an unpadded Base64URL-encoded 32-byte key.");
  }
  if (secret === undefined) {
    process.stderr.write("Warning: using the public demonstration secret; it provides no production confidentiality or authenticity.\n");
  }

  return {
    async createKey(document, metadata) {
      validateRecoveryMetadata(document, metadata);
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
      cipher.setAAD(aad(document));
      const ciphertext = Buffer.concat([cipher.update(JSON.stringify(metadata), "utf8"), cipher.final()]);
      return [VERSION, nonce.toString("base64url"), ciphertext.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
    },
    async resolveKey(document, recoveryKey) {
      const parts = recoveryKey.split(".");
      if (parts.length !== 4) {
        throw new ApplicationError("INVALID_RECOVERY_TOKEN", "Recovery token must contain four components.");
      }
      if (parts[0] !== VERSION) {
        throw new ApplicationError("UNSUPPORTED_TOKEN_VERSION", "Recovery token version is unsupported.");
      }
      const nonce = decodeBase64Url(parts[1]!);
      const ciphertext = decodeBase64Url(parts[2]!);
      const tag = decodeBase64Url(parts[3]!);
      if (nonce?.length !== 12 || ciphertext === undefined || tag?.length !== 16) {
        throw new ApplicationError("INVALID_RECOVERY_TOKEN", "Recovery token encoding or component lengths are invalid.");
      }
      let plaintext: Buffer;
      try {
        const decipher = createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
        decipher.setAAD(aad(document));
        decipher.setAuthTag(tag);
        plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      } catch {
        throw new ApplicationError("AUTHENTICATION_FAILED", "Recovery authentication failed.");
      }
      let metadata: unknown;
      try {
        metadata = JSON.parse(plaintext.toString("utf8"));
      } catch {
        throw new ApplicationError("INVALID_RECOVERY_METADATA", "Recovery metadata is not valid JSON.");
      }
      validateRecoveryMetadata(document, metadata);
      return metadata;
    },
  };
}
