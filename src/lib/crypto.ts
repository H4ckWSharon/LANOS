import crypto from "node:crypto";

const VAULT_PREFIX = "enc:v1:";

function getVaultKey(): Buffer {
  const secret = process.env.LANOS_SESSION_SECRET;
  if (!secret && process.env.VERCEL === "1") {
    throw new Error("LANOS_SESSION_SECRET is required in production for answer-key encryption.");
  }
  const raw = secret || "lanos-dev-fallback-secret-change-in-env";
  return crypto.createHash("sha256").update(`lanos-vault:${raw}`).digest();
}

/**
 * Encrypts hidden evaluation data (Think correct_option, Exam answer keys,
 * Study knowledge-check keys, and Temporary Chat server state) with AES-256-GCM
 * so browser clients can NEVER read hidden answers even via direct PostgREST queries.
 */
export function encryptProtectedJson<T>(payload: T): string {
  const key = getVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${VAULT_PREFIX}${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptProtectedJson<T>(ciphertext: string): T {
  if (!ciphertext || !ciphertext.startsWith(VAULT_PREFIX)) {
    throw new Error("Invalid protected payload format.");
  }
  const rest = ciphertext.slice(VAULT_PREFIX.length);
  const [ivB64, tagB64, dataB64] = rest.split(".");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Malformed protected payload.");
  }
  const key = getVaultKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString("utf8")) as T;
}

export function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}
