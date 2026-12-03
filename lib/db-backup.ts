import "server-only";
import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { prisma } from "./db";

// สำรองฐานข้อมูลด้วย VACUUM INTO ก่อนลบข้อมูลถาวร คืน path ของไฟล์สำรอง
// โฟลเดอร์: BACKUP_DIR ถ้าตั้งไว้ ไม่งั้น "pre-delete-backups" ข้างไฟล์ฐานข้อมูล
export async function backupBeforeDelete(): Promise<string> {
  const url = process.env.DATABASE_URL ?? "";
  const m = /^file:([^?]+)/.exec(url);
  if (!m) throw new Error("อ่านตำแหน่งฐานข้อมูลจาก DATABASE_URL ไม่ได้");
  // path แบบ relative ใน DATABASE_URL อิงกับโฟลเดอร์ prisma/ (ตามที่ Prisma ตีความ)
  const dbFile = isAbsolute(m[1]) ? m[1] : resolve(process.cwd(), "prisma", m[1]);
  const dir = process.env.BACKUP_DIR || join(dirname(dbFile), "pre-delete-backups");
  mkdirSync(dir, { recursive: true });
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  const file = join(dir, `meeting_booking_pre-delete_${stamp}.db`);
  await prisma.$executeRawUnsafe(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return file;
}
