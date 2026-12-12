import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "./db";
import { sessionKey } from "./session-key";

const COOKIE = "mb_admin";
const SHORT_AGE = 60 * 60 * 12; // ไม่ติ๊กจดจำ: 12 ชั่วโมง (cookie หายเมื่อปิดเบราว์เซอร์)
export const REMEMBER_AGE = 60 * 60 * 24 * 365; // ติ๊กจดจำ: 1 ปี

// ชื่อผู้ใช้ของแอดมินคนแรก และรหัสผ่านตั้งต้นจาก ADMIN_PASSWORD (ใช้ได้ตอนยังไม่มีแอดมินในฐานข้อมูลเลย)
export const BOOTSTRAP_ADMIN_USERNAME = "admin";

export function checkAdminPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createAdminSession(admin: { id: number; tokenVersion: number }, remember = false) {
  const age = remember ? REMEMBER_AGE : SHORT_AGE;
  const token = await new SignJWT({ adm: admin.id, ver: admin.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(`${age}s`)
    .sign(sessionKey());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: age } : {}),
  });
}

export async function destroyAdminSession() {
  (await cookies()).delete(COOKIE);
}

// คืน id ของแอดมินที่ login อยู่ ตรวจกับฐานข้อมูลทุกครั้ง: แอดมินถูกลบหรือเปลี่ยนรหัสผ่านแล้ว session เดิมใช้ไม่ได้ทันที
export async function getAdminId(): Promise<number | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey());
    const id = Number(payload.adm);
    if (!Number.isInteger(id)) return null;
    const admin = await prisma.admin.findUnique({ where: { id } });
    if (!admin || admin.tokenVersion !== payload.ver) return null;
    return admin.id;
  } catch {
    return null;
  }
}

export async function isAdmin(): Promise<boolean> {
  return (await getAdminId()) !== null;
}
