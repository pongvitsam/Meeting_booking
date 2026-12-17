// ทดสอบตรรกะล้วน ๆ (ไม่ใช้ฐานข้อมูล): วันเวลา, กติกาการจอง, สิทธิ์, สีตามกอง
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_DAYS_AHEAD, OPEN_HOUR, addDays, bangkokToDate, isValidDateStr, toBangkokParts, todayBangkok } from "../lib/time";
import { bookingSchema, isInPast } from "../lib/validators";
import { monthGrid, addDaysYMD, formatThaiDate } from "../lib/thai";
import { canModify } from "../lib/permissions";
import { CHIP, blockClass, chipClass, colorIndexOf, divisionColorMap, dotClass } from "../lib/colors";
import { toBookingDTO } from "../lib/booking-dto";

const base = { roomId: 1, start: "09:00", end: "10:00", bookerName: "สมชาย", title: "ประชุม" };
const ok = (over: object) => bookingSchema.safeParse({ ...base, date: addDays(todayBangkok(), 3), ...over });

test("เวลา: แปลงเวลาไทยไป-กลับได้ และตรวจวันที่ที่ไม่มีจริง", () => {
  const d = bangkokToDate("2026-11-09", "09:30");
  assert.deepEqual(toBangkokParts(d), { date: "2026-11-09", time: "09:30" });
  assert.equal(isValidDateStr("2026-02-31"), false);
  assert.equal(isValidDateStr("2028-02-29"), true);
  assert.equal(addDaysYMD("2026-12-31", 1), "2027-01-01");
});

test("ปฏิทิน: ตารางเดือนเริ่มวันอาทิตย์ ครบสัปดาห์ และมีทุกวันของเดือน", () => {
  const weeks = monthGrid(2026, 12);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.equal(weeks[0][0].dow, 0);
  assert.equal(weeks.flat().filter((c) => c.inMonth).length, 31);
  assert.equal(formatThaiDate("2026-12-17"), "17 ธันวาคม 2569");
});

test("จองล่วงหน้าได้ 1 ปี (365 วัน) เกินนั้นไม่ได้", () => {
  assert.equal(MAX_DAYS_AHEAD, 365);
  assert.equal(ok({ date: addDays(todayBangkok(), 300) }).success, true);
  assert.equal(ok({ date: addDays(todayBangkok(), 365) }).success, true);
  assert.equal(ok({ date: addDays(todayBangkok(), 366) }).success, false);
});

test("กติกาการจอง: เวลา/ช่วงเวลา/ข้อมูลที่จำเป็น", () => {
  assert.equal(ok({}).success, true);
  assert.equal(ok({ end: "09:00" }).success, false, "เวลาสิ้นสุดต้องหลังเริ่ม");
  assert.equal(ok({ start: "09:10", end: "10:00" }).success, false, "ต้องเป็นช่วงละ 15 นาที");
  assert.equal(ok({ start: `0${OPEN_HOUR - 1}:00`, end: "08:00" }).success, false, "ก่อนเวลาเปิด");
  assert.equal(ok({ start: "19:00", end: "21:00" }).success, false, "เกินเวลาปิด");
  assert.equal(ok({ date: "2026-02-31" }).success, false);
  assert.equal(ok({ title: "  " }).success, false);
  assert.equal(ok({ bookerName: "" }).success, false);
});

test("ห้ามจองย้อนหลัง", () => {
  assert.equal(isInPast(addDays(todayBangkok(), -1), "09:00"), true);
  assert.equal(isInPast(addDays(todayBangkok(), 1), "09:00"), false);
});

test("สิทธิ์: แอดมินแก้ได้ทุกรายการ กองแก้ได้เฉพาะของตัวเอง", () => {
  const div = { role: "division", divisionId: 1, divisionName: "กอง ก" } as const;
  assert.equal(canModify(null, { divisionId: 1, divisionName: "กอง ก" }), false);
  assert.equal(canModify({ role: "admin" }, { divisionId: 9, divisionName: "x" }), true);
  assert.equal(canModify(div, { divisionId: 1, divisionName: "กอง ก" }), true);
  assert.equal(canModify(div, { divisionId: 2, divisionName: "กอง ก" }), false, "เจ้าของเป็นกองอื่น แม้ชื่อตรงก็ไม่ได้");
  assert.equal(canModify(div, { divisionId: 2, divisionName: "กอง ข" }), false);
});

test("สิทธิ์: การจองที่ไม่มีเจ้าของ ใช้ชื่อกองที่ตรงกัน (บัค 0.5.3)", () => {
  const div = { role: "division", divisionId: 1, divisionName: "กอง ก" } as const;
  assert.equal(canModify(div, { divisionId: null, divisionName: "กอง ก" }), true);
  assert.equal(canModify(div, { divisionId: null, divisionName: "กอง ข" }), false);
  assert.equal(canModify(div, { divisionId: null, divisionName: "" }), false);
});

test("สีตามกอง: แต่ละกองคนละสี คงที่เมื่อเปลี่ยนชื่อ และกองที่ไม่รู้จักเป็นสีเทา", () => {
  const divs = [
    { id: 5, name: "ค" },
    { id: 1, name: "ก" },
    { id: 3, name: "ข" },
  ];
  const map = divisionColorMap(divs);
  assert.deepEqual(map, { ก: 0, ข: 1, ค: 2 });
  assert.equal(new Set(Object.values(map)).size, 3);
  // เปลี่ยนชื่อกอง id 3 -> สียังเป็นลำดับเดิม
  assert.equal(divisionColorMap([{ id: 1, name: "ก" }, { id: 3, name: "ข-ใหม่" }, { id: 5, name: "ค" }])["ข-ใหม่"], 1);
  assert.equal(colorIndexOf(map, "ก"), 0);
  assert.equal(colorIndexOf(map, ""), -1);
  assert.equal(colorIndexOf(map, "constructor"), -1);
  assert.equal(chipClass(-1).includes("slate"), true);
  assert.notEqual(chipClass(0), chipClass(1));
  assert.notEqual(blockClass(0), blockClass(1));
  assert.notEqual(dotClass(0), dotClass(1));
});

test("สีตามกอง: 12 กองแรกไม่ซ้ำกัน", () => {
  const map = divisionColorMap(Array.from({ length: CHIP.length }, (_, i) => ({ id: i + 1, name: `กอง${i}` })));
  assert.equal(new Set(Object.values(map)).size, CHIP.length);
});

test("DTO: ส่งสีและสิทธิ์แก้ไขไปให้หน้าจอ", () => {
  const row = {
    id: 1, title: "t", startsAt: bangkokToDate("2030-01-02", "09:00"), endsAt: bangkokToDate("2030-01-02", "10:00"),
    bookerName: "a", dept: "", divisionName: "ก", phone: "", divisionId: 1,
  };
  const dto = toBookingDTO(row, "ห้อง 1", true, 2);
  assert.equal(dto.colorIdx, 2);
  assert.equal(dto.canEdit, true);
  assert.equal(dto.start, "09:00");
  assert.equal(toBookingDTO(row, "ห้อง 1", false).colorIdx, -1);
});
