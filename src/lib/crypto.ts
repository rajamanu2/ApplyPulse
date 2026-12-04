import crypto from "node:crypto";

const DEV_FALLBACK_SECRET = "apc-student-job-portal-dev-secret-change-me";

function deriveKey(secret: string): Buffer {
  return crypto.createHash("sha256").update(secret).digest();
}

function getKey(): Buffer {
  const secret = (process.env.AUTH_SECRET || "").trim();
  if (!secret) {
    if (
      process.env.NODE_ENV === "production" &&
      process.env.NEXT_PHASE !== "phase-production-build"
    ) {
      throw new Error(
        "[Crypto] AUTH_SECRET environment variable must be set in production."
      );
    }
    return deriveKey(DEV_FALLBACK_SECRET);
  }
  return deriveKey(secret);
}

function tryDecryptWithKey(parts: string[], key: Buffer): string | null {
  try {
    const iv = Buffer.from(parts[2], "base64url");
    const tag = Buffer.from(parts[3], "base64url");
    const data = Buffer.from(parts[4], "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function encryptSecret(plainText: string): string {
  if (!plainText) return "";
  if (plainText.startsWith("enc:v1:")) return plainText;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return "";
  if (!stored.startsWith("enc:v1:")) {
    // Backward compatibility for legacy unencrypted values
    return stored;
  }
  const parts = stored.split(":");
  if (parts.length !== 5) return "";
  const primary = tryDecryptWithKey(parts, getKey());
  if (primary !== null) return primary;

  // Read-only fallback if secret was encrypted with DEV_FALLBACK_SECRET before AUTH_SECRET was set
  if ((process.env.AUTH_SECRET || "").trim()) {
    const legacy = tryDecryptWithKey(parts, deriveKey(DEV_FALLBACK_SECRET));
    if (legacy !== null) return legacy;
  }
  return "";
}
