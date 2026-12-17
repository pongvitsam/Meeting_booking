// ทดสอบกับฐานข้อมูลจริงชั่วคราว: จอง/แก้/ยกเลิก, กันจองซ้อน, trigger, ความเป็นเจ้าของ
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers";
import type { PrismaClient } from "@prisma/client";

const db = createTestDb();
process.env.DATABASE_URL = db.url;

let prisma: PrismaClient;
let svc: typeof import("../lib/booking-service");
let roomId: number;
const log = { actorName: "test", actorIp: "" };
const input = (over: Partial<import("../lib/validators").BookingInput> = {}) => ({
  roomId, date: "2030-03-04", start: "09:00", end: "10:00", bookerName: "a", dept: "", divisionName: "", phone: "", title: "t", ...over,
});

before(async () => {
  ({ prisma } = await import("../lib/db"));
  svc = await import("../lib/booking-service");
  roomId = (await prisma.room.create({ data: { name: "ห้องทดสอบ", capacity: 10 } })).id;
});
after(async () => {
  await prisma.$disconnect();
  db.cleanup();
});

test("จองได้ และเขียน log การจอง", async () => {
  const b = await svc.createBooking(input({ title: "สร้าง" }), null, log);
  assert.ok(b.id);
  const logs = await prisma.bookingLog.findMany({ where: { bookingId: b.id } });
  assert.equal(logs.length, 1);
  assert.equal(logs[0].action, "CREATE");
});

test("จองซ้อนเวลาเดียวกันไม่ได้ แต่ต่อท้ายพอดีได้", async () => {
  await svc.createBooking(input({ date: "2030-04-01", start: "13:00", end: "14:00" }), null, log);
  await assert.rejects(svc.createBooking(input({ date: "2030-04-01", start: "13:30", end: "14:30" }), null, log), svc.OverlapError);
  await assert.rejects(svc.createBooking(input({ date: "2030-04-01", start: "12:00", end: "13:15" }), null, log), svc.OverlapError);
  await svc.createBooking(input({ date: "2030-04-01", start: "14:00", end: "15:00" }), null, log);
});

test("จองพร้อมกัน 10 ครั้ง สำเร็จ 1", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () => svc.createBooking(input({ date: "2030-05-01", start: "09:00", end: "10:00" }), null, log)),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.filter((r) => r.status === "rejected" && r.reason instanceof svc.OverlapError).length, 9);
});

test("แก้ไข: แก้เวลาไม่ชนตัวเอง ชนคนอื่นไม่ได้ และเขียน log", async () => {
  const a = await svc.createBooking(input({ date: "2030-06-01", start: "09:00", end: "10:00" }), null, log);
  await svc.createBooking(input({ date: "2030-06-01", start: "11:00", end: "12:00" }), null, log);
  await svc.updateBooking(a.id, input({ date: "2030-06-01", start: "09:30", end: "10:30", title: "แก้แล้ว" }), { action: "EDIT", actorName: "x", actorIp: "", bookingTitle: "แก้แล้ว", changes: "[]" });
  assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: a.id } })).title, "แก้แล้ว");
  await assert.rejects(svc.updateBooking(a.id, input({ date: "2030-06-01", start: "11:30", end: "12:30" })), svc.OverlapError);
  assert.equal((await prisma.bookingLog.findMany({ where: { bookingId: a.id, action: "EDIT" } })).length, 1);
});

test("ยกเลิกแล้วเวลานั้นว่างให้จองใหม่ และมี log ยกเลิก", async () => {
  const a = await svc.createBooking(input({ date: "2030-07-01", start: "09:00", end: "10:00" }), null, log);
  await svc.cancelBooking(a.id, { action: "CANCEL", actorName: "x", actorIp: "", bookingTitle: "t", changes: "[]" });
  assert.ok((await prisma.booking.findUniqueOrThrow({ where: { id: a.id } })).cancelledAt);
  await svc.createBooking(input({ date: "2030-07-01", start: "09:00", end: "10:00" }), null, log);
  assert.equal((await prisma.bookingLog.findMany({ where: { bookingId: a.id, action: "CANCEL" } })).length, 1);
});

test("เจ้าของการจอง: ผูกกับกอง และเปลี่ยนเจ้าของตอนแก้ไขได้", async () => {
  const d1 = await prisma.division.create({ data: { name: "กอง ก", passwordHash: "x" } });
  const d2 = await prisma.division.create({ data: { name: "กอง ข", passwordHash: "x" } });
  const b = await svc.createBooking(input({ date: "2030-08-01", divisionName: "กอง ก" }), d1.id, log);
  assert.equal(b.divisionId, d1.id);
  const moved = await svc.updateBooking(b.id, input({ date: "2030-08-01", divisionName: "กอง ข" }), undefined, d2.id);
  assert.equal(moved.divisionId, d2.id);
  const same = await svc.updateBooking(b.id, input({ date: "2030-08-01", divisionName: "กอง ข", title: "ใหม่" }));
  assert.equal(same.divisionId, d2.id, "ไม่ส่ง divisionId = ไม่เปลี่ยนเจ้าของ");
});

test("ลบกอง: การจองยังอยู่ (ไม่มีเจ้าของ)", async () => {
  const d = await prisma.division.create({ data: { name: "กองชั่วคราว", passwordHash: "x" } });
  const b = await svc.createBooking(input({ date: "2030-09-01", divisionName: "กองชั่วคราว" }), d.id, log);
  await prisma.division.delete({ where: { id: d.id } });
  assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).divisionId, null);
});

test("ห้องที่ปิดใช้งานจองไม่ได้", async () => {
  const r = await prisma.room.create({ data: { name: "ปิด", capacity: 1, active: false } });
  await assert.rejects(svc.createBooking(input({ roomId: r.id, date: "2030-10-01" }), null, log), /ห้อง/);
});

test("trigger ของฐานข้อมูลกันจองซ้อนแม้ข้ามชั้น service", async () => {
  const t = (h: string) => new Date(`2030-11-01T${h}:00Z`);
  const data = { roomId, bookerName: "a", dept: "", divisionName: "", phone: "", title: "t" };
  await prisma.booking.create({ data: { ...data, startsAt: t("02:00"), endsAt: t("03:00") } });
  await assert.rejects(prisma.booking.create({ data: { ...data, startsAt: t("02:30"), endsAt: t("03:30") } }));
  await assert.rejects(prisma.booking.create({ data: { ...data, startsAt: t("05:00"), endsAt: t("04:00") } }));
});
