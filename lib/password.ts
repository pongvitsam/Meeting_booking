import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// เก็บรหัสผ่านกองเป็น scrypt + salt สุ่ม (รูปแบบ salt:hash เป็น hex)
export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(pw, salt, 32).toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(pw, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}
