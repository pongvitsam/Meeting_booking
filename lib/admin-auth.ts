import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { timingSafeEqual } from "node:crypto";
import { sessionKey } from "./session-key";

const COOKIE = "mb_admin";
const SHORT_AGE = 60 * 60 * 12; // ไม่ติ๊กจดจำ: 12 ชั่วโมง (cookie หายเมื่อปิดเบราว์เซอร์)
export const REMEMBER_AGE = 60 * 60 * 24 * 365; // ติ๊กจดจำ: 1 ปี

export function checkAdminPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createAdminSession(remember = false) {
  const age = remember ? REMEMBER_AGE : SHORT_AGE;
  const token = await new SignJWT({ role: "admin" })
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

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  try {
    await jwtVerify(token, sessionKey());
    return true;
  } catch {
    return false;
  }
}
