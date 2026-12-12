import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { sessionKey } from "./session-key";

// เข้ารหัสแบบถอดได้ (AES-256-GCM) สำหรับรหัสผ่านกองที่แอดมินต้องดูได้
// คีย์มาจาก SESSION_SECRET: ถ้าเปลี่ยน SESSION_SECRET รหัสที่เข้ารหัสไว้จะถอดไม่ได้
function key(): Buffer {
  return createHash("sha256").update("division-password:").update(sessionKey()).digest();
}

// รูปแบบ: iv:tag:ciphertext (hex)
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv.toString("hex"), cipher.getAuthTag().toString("hex"), enc.toString("hex")].join(":");
}

export function decryptSecret(stored: string): string | null {
  const [ivHex, tagHex, dataHex] = stored.split(":");
  if (!ivHex || !tagHex || !dataHex) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
