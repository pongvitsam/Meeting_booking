import { prisma } from "./db";
import { bangkokToDate } from "./time";
import type { BookingInput } from "./validators";
import type { LogData } from "./booking-log";

export class OverlapError extends Error {
  constructor() {
    super("ช่วงเวลานี้ถูกจองแล้ว กรุณาเลือกเวลาอื่น");
  }
}

// SQLite trigger (RAISE ABORT) ถูก Prisma แปลงเป็น error ทั่วไป (เช่น "Foreign key constraint violated")
// จึงไม่เชื่อข้อความ error แต่ตรวจซ้ำว่ามีการจองที่ซ้อนทับอยู่จริงหรือไม่
async function hasOverlap(roomId: number, startsAt: Date, endsAt: Date, excludeId?: number) {
  const n = await prisma.booking.count({
    where: {
      roomId,
      cancelledAt: null,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
  return n > 0;
}

async function assertRoom(roomId: number) {
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room || !room.active) throw new Error("ไม่พบห้องหรือห้องปิดใช้งาน");
}

// log = บันทึกการจอง (พร้อม IP) เขียนในธุรกรรมเดียวกับการสร้างการจอง
export async function createBooking(input: BookingInput, divisionId: number | null, log: { actorName: string; actorIp: string }) {
  await assertRoom(input.roomId);
  const startsAt = bangkokToDate(input.date, input.start);
  const endsAt = bangkokToDate(input.date, input.end);
  try {
    return await prisma.booking.create({
      data: {
        roomId: input.roomId,
        bookerName: input.bookerName,
        dept: input.dept,
        divisionName: input.divisionName,
        phone: input.phone,
        title: input.title,
        startsAt,
        endsAt,
        divisionId,
        logs: {
          create: { action: "CREATE", actorName: log.actorName, actorIp: log.actorIp, bookingTitle: input.title, changes: "[]" },
        },
      },
    });
  } catch (e) {
    if (await hasOverlap(input.roomId, startsAt, endsAt)) throw new OverlapError();
    throw e;
  }
}

// divisionId: undefined = ไม่เปลี่ยนเจ้าของ, null/ตัวเลข = ตั้งเจ้าของใหม่ (ใช้เมื่อแอดมินแก้)
export async function updateBooking(id: number, input: BookingInput, log?: LogData, divisionId?: number | null) {
  // ตรวจห้องเฉพาะเมื่อย้ายห้อง: แก้รายละเอียดของการจองในห้องที่ปิดใช้งานแล้วต้องทำได้
  const current = await prisma.booking.findUnique({ where: { id }, select: { roomId: true } });
  if (!current || current.roomId !== input.roomId) await assertRoom(input.roomId);
  const startsAt = bangkokToDate(input.date, input.start);
  const endsAt = bangkokToDate(input.date, input.end);
  try {
    const update = prisma.booking.update({
      where: { id },
      data: {
        roomId: input.roomId,
        bookerName: input.bookerName,
        dept: input.dept,
        divisionName: input.divisionName,
        phone: input.phone,
        title: input.title,
        startsAt,
        endsAt,
        ...(divisionId !== undefined ? { divisionId } : {}),
      },
    });
    // แก้ไขกับ log สำเร็จหรือล้มเหลวพร้อมกัน
    if (!log) return await update;
    const [updated] = await prisma.$transaction([update, prisma.bookingLog.create({ data: { bookingId: id, ...log } })]);
    return updated;
  } catch (e) {
    if (await hasOverlap(input.roomId, startsAt, endsAt, id)) throw new OverlapError();
    throw e;
  }
}

export async function cancelBooking(id: number, log: LogData) {
  await prisma.$transaction([
    prisma.booking.update({ where: { id }, data: { cancelledAt: new Date() } }),
    prisma.bookingLog.create({ data: { bookingId: id, ...log } }),
  ]);
}
