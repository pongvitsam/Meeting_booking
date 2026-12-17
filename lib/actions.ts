"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "./db";
import { OverlapError, cancelBooking, createBooking, updateBooking } from "./booking-service";
import { bookingSchema, isInPast, roomSchema } from "./validators";
import { toBangkokParts } from "./time";
import {
  BOOTSTRAP_ADMIN_USERNAME,
  checkAdminPassword,
  createAdminSession,
  destroyAdminSession,
  getAdminId,
  isAdmin,
} from "./admin-auth";
import { buildLog, clientIp, diffBooking } from "./booking-log";
import { canModify, createDivisionSession, destroyDivisionSession, getSession, type Session } from "./user-auth";
import { hashPassword, verifyPassword } from "./password";
import { encryptSecret } from "./secret-box";
import { setHomeNotice } from "./settings";
import { backupBeforeDelete } from "./db-backup";
import { cleanupRange } from "./cleanup";

export type FormState =
  | { ok?: string; error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> }
  | undefined;

function str(fd: FormData, k: string) {
  return String(fd.get(k) ?? "");
}

function bookingFromForm(fd: FormData) {
  return bookingSchema.safeParse({
    roomId: str(fd, "roomId"),
    date: str(fd, "date"),
    start: str(fd, "start"),
    end: str(fd, "end"),
    bookerName: str(fd, "bookerName"),
    dept: str(fd, "dept"),
    divisionName: str(fd, "divisionName"),
    phone: str(fd, "phone"),
    title: str(fd, "title"),
  });
}

// คืนค่าที่ผู้ใช้กรอกไว้ เพื่อไม่ให้ฟอร์มถูกรีเซ็ตเมื่อบันทึกไม่สำเร็จ
function keep(fd: FormData, s: FormState): FormState {
  const values: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$")) values[k] = v;
  return { ...s, values };
}

function zodState(error: { issues: { path: PropertyKey[]; message: string }[] }): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const i of error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { error: Object.values(fieldErrors)[0], fieldErrors };
}

// ชื่อผู้ดำเนินการใน log: ชื่อที่กรอก + กองที่ login / แอดมิน
function actorLabel(session: Session, name: string) {
  const n = name.trim();
  if (session.role === "admin") return n ? `แอดมิน (${n})` : "แอดมิน";
  return n ? `${n} (${session.divisionName})` : session.divisionName;
}

// ชื่อกอง: กองที่ login ใช้ชื่อกองตัวเองเสมอ (ไม่ให้กรอกเป็นกองอื่น) ส่วนแอดมินกรอกเองได้ (กองอื่นมาจอง)
// ช่อง "แผนก" กรอกเองได้ทุกคน
function withDept(session: Session, fd: FormData) {
  const parsed = bookingFromForm(fd);
  if (!parsed.success) return parsed;
  if (session.role === "division") parsed.data.divisionName = session.divisionName;
  return parsed;
}

// แอดมินจองให้กอง: ถ้าชื่อกองตรงกับกองที่มีบัญชีผู้ใช้ ให้กองนั้นเป็นเจ้าของการจอง (แก้ไข/ยกเลิกเองได้) ไม่ตรง = ไม่มีเจ้าของ (แก้ได้เฉพาะแอดมิน)
async function divisionIdByName(name: string): Promise<number | null> {
  if (!name) return null;
  return (await prisma.division.findUnique({ where: { name }, select: { id: true } }))?.id ?? null;
}

export async function createBookingAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const parsed = withDept(session, fd);
  if (!parsed.success) return keep(fd, zodState(parsed.error));
  if (isInPast(parsed.data.date, parsed.data.start)) {
    return keep(fd, { error: "ห้ามจองย้อนหลัง", fieldErrors: { start: "ห้ามจองย้อนหลัง" } });
  }
  let id: number;
  try {
    id = (
      await createBooking(
        parsed.data,
        session.role === "division" ? session.divisionId : await divisionIdByName(parsed.data.divisionName),
        {
          actorName: actorLabel(session, parsed.data.bookerName),
          actorIp: await clientIp(),
        },
      )
    ).id;
  } catch (e) {
    if (e instanceof OverlapError) return keep(fd, { error: e.message });
    return keep(fd, { error: e instanceof Error ? e.message : "เกิดข้อผิดพลาด" });
  }
  revalidatePath("/", "layout");
  redirect(`/?m=${parsed.data.date.slice(0, 7)}&b=${id}&created=1`);
}

export async function updateBookingAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const id = Number(str(fd, "id"));
  if (!Number.isInteger(id)) return keep(fd, { error: "ไม่พบการจองนี้" });
  const actor = str(fd, "actorName").trim();
  if (!actor) return keep(fd, { error: "กรุณาระบุชื่อผู้แก้ไข", fieldErrors: { actorName: "กรุณาระบุชื่อผู้แก้ไข" } });
  const parsed = withDept(session, fd);
  if (!parsed.success) return keep(fd, zodState(parsed.error));
  const old = await prisma.booking.findUnique({ where: { id } });
  if (!old || old.cancelledAt) return keep(fd, { error: "ไม่พบการจองนี้ (อาจถูกยกเลิกไปแล้ว)" });
  if (!canModify(session, old)) return keep(fd, { error: "แก้ไขได้เฉพาะการจองของกองตัวเอง" });
  // แก้รายละเอียดการจองที่เริ่มไปแล้วได้ ถ้าไม่ได้เปลี่ยนวัน/เวลาเริ่ม แต่จะย้ายไปเวลาที่ผ่านมาแล้วไม่ได้
  const was = toBangkokParts(old.startsAt);
  const moved = parsed.data.date !== was.date || parsed.data.start !== was.time;
  if (moved && isInPast(parsed.data.date, parsed.data.start)) {
    return keep(fd, { error: "ห้ามย้ายการจองไปเวลาย้อนหลัง", fieldErrors: { start: "ห้ามย้ายการจองไปเวลาย้อนหลัง" } });
  }
  try {
    const changes = diffBooking(old, parsed.data);
    // แอดมินแก้ชื่อกอง = ย้ายความเป็นเจ้าของไปกองนั้นด้วย (กองที่ login แก้ชื่อกองไม่ได้ จึงไม่เปลี่ยน)
    const ownerId = session.role === "admin" ? await divisionIdByName(parsed.data.divisionName) : old.divisionId === null ? session.divisionId : undefined;
    await updateBooking(id, parsed.data, changes.length ? await buildLog("EDIT", old, actorLabel(session, actor), changes) : undefined, ownerId);
  } catch (e) {
    if (e instanceof OverlapError) return keep(fd, { error: e.message });
    return keep(fd, { error: e instanceof Error ? e.message : "เกิดข้อผิดพลาด" });
  }
  revalidatePath("/", "layout");
  redirect(`/?m=${parsed.data.date.slice(0, 7)}&b=${id}&updated=1`);
}

// ยกเลิกพร้อมบันทึก log (ถ้าถูกยกเลิกไปแล้วถือว่าสำเร็จ เพื่อไม่ให้หน้าจอค้าง)
export async function cancelBookingAction(fd: FormData) {
  const session = await getSession();
  if (!session) redirect("/login");
  const id = Number(str(fd, "id"));
  const actor = str(fd, "actorName").trim();
  if (!Number.isInteger(id) || !actor) return;
  const old = await prisma.booking.findUnique({ where: { id } });
  if (!old || !canModify(session, old)) return;
  if (!old.cancelledAt) await cancelBooking(id, await buildLog("CANCEL", old, actorLabel(session, actor)));
  revalidatePath("/", "layout");
  redirect("/?cancelled=1");
}

// ---------- แอดมิน ----------

const BAD_LOGIN = "กองหรือรหัสผ่านไม่ถูกต้อง";

// หน้า login เดียวของทั้งระบบ: เลือกกอง (หรือ "แอดมิน") + รหัสผ่าน (แอดมินต้องกรอกชื่อผู้ใช้ด้วย)
export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const who = str(fd, "who");
  const password = str(fd, "password");
  const remember = str(fd, "remember") === "on";

  if (who === "admin") {
    const username = str(fd, "username").trim();
    if (!username) return { error: "กรุณากรอกชื่อผู้ใช้แอดมิน" };
    let admin = await prisma.admin.findUnique({ where: { username } });
    // ยังไม่มีแอดมินในระบบเลย: ใช้ ADMIN_PASSWORD สร้างแอดมินคนแรก (ชื่อ admin) ครั้งเดียว
    if (!admin && username === BOOTSTRAP_ADMIN_USERNAME && (await prisma.admin.count()) === 0 && checkAdminPassword(password)) {
      admin = await prisma.admin.create({
        data: { username, passwordHash: hashPassword(password), passwordEnc: encryptSecret(password) },
      });
    }
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      return { error: BAD_LOGIN };
    }
    await destroyDivisionSession();
    await createAdminSession(admin, remember);
  } else {
    const id = Number(who);
    const div = Number.isInteger(id) ? await prisma.division.findUnique({ where: { id } }) : null;
    if (!div || !verifyPassword(password, div.passwordHash)) {
      return { error: BAD_LOGIN };
    }
    await destroyAdminSession();
    await createDivisionSession(div, remember);
  }
  // ไม่ redirect ที่นี่ เพื่อให้ฝั่ง client จดจำรหัสผ่านเฉพาะเมื่อ login สำเร็จ แล้วค่อยพาไปหน้าแรก
  return { ok: "login" };
}

// กองเปลี่ยนรหัสผ่านของตัวเอง (ต้องใส่รหัสเดิม) เครื่องอื่นของกองนี้จะถูกให้ login ใหม่ เครื่องนี้ต่อ session ให้
export async function changeOwnPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session || session.role !== "division") return { error: "ไม่มีสิทธิ์" };
  const pw = divisionSchema.shape.password.safeParse(str(fd, "password"));
  if (!pw.success) return { error: pw.error.issues[0].message };
  if (pw.data !== str(fd, "confirm")) return { error: "รหัสผ่านใหม่และยืนยันไม่ตรงกัน" };
  const div = await prisma.division.findUnique({ where: { id: session.divisionId } });
  if (!div || !verifyPassword(str(fd, "current"), div.passwordHash)) return { error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" };
  const updated = await prisma.division.update({
    where: { id: div.id },
    data: { passwordHash: hashPassword(pw.data), passwordEnc: encryptSecret(pw.data), tokenVersion: { increment: 1 } },
  });
  await createDivisionSession(updated, false);
  revalidatePath("/admin/divisions");
  return { ok: "เปลี่ยนรหัสผ่านแล้ว" };
}

export async function logoutAction() {
  await destroyAdminSession();
  await destroyDivisionSession();
  redirect("/login");
}

export async function saveRoomAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "ไม่มีสิทธิ์" };
  const parsed = roomSchema.safeParse({
    name: str(fd, "name"),
    capacity: str(fd, "capacity"),
    equipment: str(fd, "equipment"),
  });
  if (!parsed.success) return keep(fd, zodState(parsed.error));
  const id = Number(str(fd, "id")) || 0;
  try {
    if (id) await prisma.room.update({ where: { id }, data: parsed.data });
    else await prisma.room.create({ data: parsed.data });
  } catch {
    return keep(fd, { error: "บันทึกไม่สำเร็จ (ชื่อห้องอาจซ้ำ)" });
  }
  revalidatePath("/", "layout");
  redirect("/admin/rooms?saved=1");
}

export async function saveNoticeAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "ไม่มีสิทธิ์" };
  const notice = str(fd, "notice").trim();
  if (notice.length > 300) return { error: "ข้อความยาวเกิน 300 ตัวอักษร" };
  await setHomeNotice(notice);
  revalidatePath("/", "layout");
  return { ok: notice ? "บันทึกข้อความแล้ว" : "ซ่อนข้อความแล้ว" };
}

export async function toggleRoomAction(fd: FormData) {
  if (!(await isAdmin())) return;
  const id = Number(str(fd, "id"));
  if (!Number.isInteger(id)) return;
  const room = await prisma.room.findUnique({ where: { id } });
  if (room) await prisma.room.update({ where: { id }, data: { active: !room.active } });
  revalidatePath("/", "layout");
}

// ---------- แอดมิน: จัดการกอง ----------

const divisionSchema = z.object({
  name: z.string().trim().min(1, "กรอกชื่อกอง").max(100),
  password: z.string().min(4, "รหัสผ่านอย่างน้อย 4 ตัวอักษร").max(100),
});

export async function addDivisionAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "ไม่มีสิทธิ์" };
  const parsed = divisionSchema.safeParse({ name: str(fd, "name"), password: str(fd, "password") });
  if (!parsed.success) return keep(fd, zodState(parsed.error));
  try {
    await prisma.division.create({
      data: {
        name: parsed.data.name,
        passwordHash: hashPassword(parsed.data.password),
        passwordEnc: encryptSecret(parsed.data.password),
      },
    });
  } catch {
    return keep(fd, { error: "เพิ่มไม่สำเร็จ (ชื่อกองอาจซ้ำ)" });
  }
  revalidatePath("/admin/divisions");
  return { ok: `เพิ่มกอง "${parsed.data.name}" แล้ว` };
}

// เปลี่ยนชื่อกอง: อัปเดตชื่อที่เก็บซ้ำไว้ในการจองเดิมของกองนี้ด้วย ปฏิทินจะแสดงชื่อใหม่ทันที
// (session ผูกกับ id ของกอง จึงไม่ต้อง login ใหม่ ส่วนประวัติ log เก่าคงชื่อเดิมไว้ตามที่บันทึกตอนนั้น)
export async function renameDivisionAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "ไม่มีสิทธิ์" };
  const id = Number(str(fd, "id"));
  if (!Number.isInteger(id)) return { error: "ไม่พบกองนี้" };
  const parsed = divisionSchema.shape.name.safeParse(str(fd, "name"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await prisma.$transaction([
      prisma.division.update({ where: { id }, data: { name: parsed.data } }),
      prisma.booking.updateMany({ where: { divisionId: id }, data: { divisionName: parsed.data } }),
    ]);
  } catch {
    return { error: "เปลี่ยนชื่อไม่สำเร็จ (ชื่อกองอาจซ้ำ หรือไม่พบกองนี้)" };
  }
  revalidatePath("/", "layout");
  return { ok: `เปลี่ยนชื่อเป็น "${parsed.data}" แล้ว` };
}

export async function resetDivisionPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "ไม่มีสิทธิ์" };
  const id = Number(str(fd, "id"));
  const parsed = divisionSchema.shape.password.safeParse(str(fd, "password"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    // tokenVersion เพิ่มขึ้น: ทุกเครื่องของกองนั้นที่ login ค้างไว้จะถูกให้ login ใหม่
    await prisma.division.update({
      where: { id },
      data: { passwordHash: hashPassword(parsed.data), passwordEnc: encryptSecret(parsed.data), tokenVersion: { increment: 1 } },
    });
  } catch {
    return { error: "ไม่พบกองนี้" };
  }
  revalidatePath("/admin/divisions");
  return { ok: "เปลี่ยนรหัสผ่านแล้ว" };
}

export async function deleteDivisionAction(fd: FormData) {
  if (!(await isAdmin())) return;
  const id = Number(str(fd, "id"));
  if (Number.isInteger(id)) await prisma.division.deleteMany({ where: { id } });
  revalidatePath("/admin/divisions");
}

// ---------- แอดมิน: จัดการแอดมิน ----------

const adminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "ชื่อผู้ใช้อย่างน้อย 2 ตัวอักษร")
    .max(50)
    .regex(/^[A-Za-z0-9._-]+$/, "ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ -"),
});

export async function addAdminAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await getAdminId())) return { error: "ไม่มีสิทธิ์" };
  const user = adminSchema.safeParse({ username: str(fd, "username") });
  if (!user.success) return keep(fd, zodState(user.error));
  const pw = divisionSchema.shape.password.safeParse(str(fd, "password"));
  if (!pw.success) return keep(fd, { error: pw.error.issues[0].message });
  try {
    await prisma.admin.create({
      data: { username: user.data.username, passwordHash: hashPassword(pw.data), passwordEnc: encryptSecret(pw.data) },
    });
  } catch {
    return keep(fd, { error: "เพิ่มไม่สำเร็จ (ชื่อผู้ใช้นี้มีอยู่แล้ว)" });
  }
  revalidatePath("/admin/admins");
  return { ok: `เพิ่มแอดมิน "${user.data.username}" แล้ว` };
}

// ตั้งรหัสผ่านใหม่ให้แอดมินคนใดก็ได้ (รวมถึงตัวเอง) ถ้าเป็นตัวเองจะถูกออกจากระบบ
export async function resetAdminPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const self = await getAdminId();
  if (!self) return { error: "ไม่มีสิทธิ์" };
  const id = Number(str(fd, "id"));
  const pw = divisionSchema.shape.password.safeParse(str(fd, "password"));
  if (!pw.success) return { error: pw.error.issues[0].message };
  try {
    // tokenVersion เพิ่มขึ้น: session ของแอดมินคนนั้นทุกเครื่องจะใช้ไม่ได้ ต้อง login ใหม่
    await prisma.admin.update({
      where: { id },
      data: { passwordHash: hashPassword(pw.data), passwordEnc: encryptSecret(pw.data), tokenVersion: { increment: 1 } },
    });
  } catch {
    return { error: "ไม่พบแอดมินคนนี้" };
  }
  // เปลี่ยนรหัสของตัวเอง: session เดิมใช้ไม่ได้แล้ว ต้องล้าง cookie และพาไปหน้า login เอง
  // (ถ้าปล่อยให้หน้าเดิมเรนเดอร์ใหม่ redirect ใน root layout จะทำให้หน้าเว็บขึ้นสีขาว)
  if (id === self) {
    await destroyAdminSession();
    redirect("/login");
  }
  revalidatePath("/admin/admins");
  return { ok: "เปลี่ยนรหัสผ่านแล้ว" };
}

// ลบแอดมิน: ลบตัวเองไม่ได้ และต้องเหลือแอดมินอย่างน้อย 1 คนเสมอ
export async function deleteAdminAction(_: FormState, fd: FormData): Promise<FormState> {
  const self = await getAdminId();
  if (!self) return { error: "ไม่มีสิทธิ์" };
  const id = Number(str(fd, "id"));
  if (!Number.isInteger(id)) return { error: "ไม่พบแอดมินคนนี้" };
  if (id === self) return { error: "ลบบัญชีของตัวเองไม่ได้" };
  const count = await prisma.admin.count();
  if (count <= 1) return { error: "ต้องเหลือแอดมินอย่างน้อย 1 คน" };
  const { count: deleted } = await prisma.admin.deleteMany({ where: { id } });
  revalidatePath("/admin/admins");
  return deleted ? { ok: "ลบแอดมินแล้ว" } : { error: "ไม่พบแอดมินคนนี้" };
}

// ลบประวัติการจอง/แก้ไข/ยกเลิกทีละรายการ (ลบถาวร ไม่กระทบตัวการจอง)
export async function deleteLogAction(fd: FormData) {
  if (!(await isAdmin())) return;
  const id = Number(str(fd, "id"));
  if (Number.isInteger(id)) await prisma.bookingLog.deleteMany({ where: { id } });
  revalidatePath("/admin/logs");
}

// ---------- แอดมิน: ลบข้อมูลย้อนหลัง ----------

export type CleanupState = { error?: string; ok?: string } | undefined;

// ลบการจอง + log ของช่วงที่เลือกถาวร (สำรองฐานข้อมูลก่อนเสมอ ถ้าสำรองไม่สำเร็จจะไม่ลบ)
export async function cleanupAction(_: CleanupState, fd: FormData): Promise<CleanupState> {
  if (!(await isAdmin())) return { error: "ไม่มีสิทธิ์" };
  const mode = str(fd, "mode");
  const range = cleanupRange(mode, str(fd, "month"), str(fd, "year"));
  if (!range) return { error: "เลือกช่วงเวลาที่จะลบให้ครบ" };
  if (str(fd, "confirm").trim() !== "ลบ") return { error: 'พิมพ์คำว่า "ลบ" เพื่อยืนยัน' };

  const where = { startsAt: { ...(range.from ? { gte: range.from } : {}), lt: range.to } };
  const count = await prisma.booking.count({ where });
  if (count === 0) return { error: `ไม่มีการจองใน${range.label}` };

  let backup: string;
  try {
    backup = await backupBeforeDelete();
  } catch (e) {
    return { error: `สำรองฐานข้อมูลก่อนลบไม่สำเร็จ จึงยังไม่ได้ลบอะไร: ${e instanceof Error ? e.message : e}` };
  }
  const [logs, bookings] = await prisma.$transaction([
    prisma.bookingLog.deleteMany({ where: { booking: where } }),
    prisma.booking.deleteMany({ where }),
  ]);
  revalidatePath("/", "layout");
  return { ok: `ลบ${range.label}แล้ว: การจอง ${bookings.count} รายการ, ประวัติ ${logs.count} รายการ (สำรองไว้ที่ ${backup})` };
}
