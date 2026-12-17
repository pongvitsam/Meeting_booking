import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";
import { sessionKey } from "./session-key";
import { REMEMBER_AGE, getAdminId } from "./admin-auth";

const COOKIE = "mb_user";
const SHORT_AGE = 60 * 60 * 12;

export type Session =
  | { role: "admin" }
  | { role: "division"; divisionId: number; divisionName: string };

export async function createDivisionSession(div: { id: number; tokenVersion: number }, remember: boolean) {
  const age = remember ? REMEMBER_AGE : SHORT_AGE;
  const token = await new SignJWT({ div: div.id, ver: div.tokenVersion })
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

export async function destroyDivisionSession() {
  (await cookies()).delete(COOKIE);
}

// ตรวจกับฐานข้อมูลทุกครั้ง: กองถูกลบหรือเปลี่ยนรหัสผ่านแล้ว session เดิมใช้ไม่ได้ทันที
export async function getSession(): Promise<Session | null> {
  if ((await getAdminId()) !== null) return { role: "admin" };
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey());
    const id = Number(payload.div);
    if (!Number.isInteger(id)) return null;
    const div = await prisma.division.findUnique({ where: { id } });
    if (!div || div.tokenVersion !== payload.ver) return null;
    return { role: "division", divisionId: div.id, divisionName: div.name };
  } catch {
    return null;
  }
}

// แอดมินแก้ได้ทุกรายการ ส่วนกองแก้ได้เฉพาะรายการของกองตัวเอง
// การจองที่ไม่มีเจ้าของ (divisionId ว่าง เช่น จองก่อนกองถูกสร้าง/แอดมินจองให้) ใช้ชื่อกองที่ตรงกันเป็นเจ้าของแทน
export function canModify(s: Session | null, booking: { divisionId: number | null; divisionName: string }): boolean {
  if (!s) return false;
  if (s.role === "admin") return true;
  if (booking.divisionId !== null) return booking.divisionId === s.divisionId;
  return booking.divisionName !== "" && booking.divisionName === s.divisionName;
}
