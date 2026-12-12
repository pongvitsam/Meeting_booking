import { prisma } from "@/lib/db";
import { getSession } from "@/lib/user-auth";
import { createBookingAction } from "@/lib/actions";
import {
  CLOSE_HOUR,
  MAX_DAYS_AHEAD,
  OPEN_HOUR,
  SLOT_MINUTES,
  addDays,
  isValidDateStr,
  minutesOfDay,
  timeFromMinutes,
  todayBangkok,
} from "@/lib/time";
import BookingForm from "../components/booking-form";

export const dynamic = "force-dynamic";

const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; start?: string; end?: string }>;
}) {
  const sp = await searchParams;
  const rooms = await prisma.room.findMany({ where: { active: true }, orderBy: { id: "asc" } });
  const today = todayBangkok();
  const session = await getSession();
  const lockedDivision = session?.role === "division" ? session.divisionName : undefined;
  // แอดมินเลือก/พิมพ์ชื่อกองเองได้ (รายชื่อกองในระบบแสดงเป็นตัวช่วยพิมพ์)
  const divisionOptions =
    session?.role === "admin" ? (await prisma.division.findMany({ orderBy: { name: "asc" }, select: { name: true } })).map((d) => d.name) : [];

  // เวลาจาก URL ต้องอยู่ในช่วงเปิดให้จอง และเวลาสิ้นสุดต้องหลังเวลาเริ่ม ไม่งั้นช่องเลือกเวลากับ state ในฟอร์มจะไม่ตรงกัน
  const open = OPEN_HOUR * 60;
  const close = CLOSE_HOUR * 60;
  const validTime = (t?: string): t is string => {
    if (!t || !timeRe.test(t)) return false;
    const m = minutesOfDay(t);
    return m % SLOT_MINUTES === 0 && m >= open && m <= close;
  };
  let start = validTime(sp.start) && minutesOfDay(sp.start) < close ? sp.start : "09:00";
  let end = validTime(sp.end) ? sp.end : "10:00";
  if (minutesOfDay(end) <= minutesOfDay(start)) end = timeFromMinutes(Math.min(minutesOfDay(start) + 60, close));
  if (minutesOfDay(end) <= minutesOfDay(start)) {
    start = "09:00";
    end = "10:00";
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">จองห้องประชุม</h1>
        <p className="text-sm text-slate-500">กรอกรายละเอียดแล้วกดยืนยัน ไม่ต้องรออนุมัติ</p>
      </div>
      {rooms.length === 0 ? (
        <p className="card p-6 text-center text-slate-500">ยังไม่มีห้องประชุม ให้แอดมินเพิ่มห้องก่อน</p>
      ) : (
        <BookingForm
          action={createBookingAction}
          rooms={rooms}
          minDate={today}
          maxDate={addDays(today, MAX_DAYS_AHEAD)}
          defaults={{
            roomId: rooms[0].id,
            date: isValidDateStr(sp.date) && sp.date >= today && sp.date <= addDays(today, MAX_DAYS_AHEAD) ? sp.date : today,
            start,
            end,
            divisionName: lockedDivision,
          }}
          lockedDivision={lockedDivision}
          divisionOptions={divisionOptions}
          submitLabel="ยืนยันการจอง"
        />
      )}
    </div>
  );
}
