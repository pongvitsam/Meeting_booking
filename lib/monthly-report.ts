import "server-only";
import { prisma } from "./db";
import { bangkokToDate, fmtTime, toBangkokParts } from "./time";
import { dayOfWeek, shiftMonth, ymd } from "./thai";

export type ReportBooking = {
  id: number;
  start: string;
  end: string;
  hours: number;
  room: string;
  title: string;
  bookerName: string;
  division: string;
  dept: string;
  phone: string;
  cancelled: boolean;
  createdAt: Date;
  date: string;
};

export type ReportDay = { date: string; dow: number; bookings: ReportBooking[] };
export type DivisionStat = { name: string; count: number; cancelled: number; hours: number };

export type MonthlyReport = {
  y: number;
  m: number;
  all: ReportBooking[];
  days: ReportDay[]; // ทุกวันของเดือน (วันที่ไม่มีการจองจะมี bookings ว่าง) นับเฉพาะรายการที่ไม่ถูกยกเลิก
  divisions: DivisionStat[];
  total: { count: number; cancelled: number; hours: number; daysUsed: number };
};

export function parseMonthParams(y: unknown, m: unknown): { y: number; m: number } | null {
  const yy = Number(y);
  const mm = Number(m);
  if (!Number.isInteger(yy) || yy < 2000 || yy > 2200 || !Number.isInteger(mm) || mm < 1 || mm > 12) return null;
  return { y: yy, m: mm };
}

export async function getMonthlyReport(y: number, m: number): Promise<MonthlyReport> {
  const next = shiftMonth(y, m, 1);
  const rows = await prisma.booking.findMany({
    where: {
      startsAt: { gte: bangkokToDate(ymd(y, m, 1), "00:00"), lt: bangkokToDate(ymd(next.y, next.m, 1), "00:00") },
    },
    include: { room: true },
    orderBy: { startsAt: "asc" },
  });

  const all: ReportBooking[] = rows.map((b) => ({
    id: b.id,
    start: fmtTime(b.startsAt),
    end: fmtTime(b.endsAt),
    hours: (b.endsAt.getTime() - b.startsAt.getTime()) / 3_600_000,
    room: b.room.name,
    title: b.title,
    bookerName: b.bookerName,
    division: b.divisionName,
    dept: b.dept,
    phone: b.phone,
    cancelled: b.cancelledAt !== null,
    createdAt: b.createdAt,
    date: toBangkokParts(b.startsAt).date,
  }));

  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days: ReportDay[] = [];
  for (let d = 1; d <= dim; d++) {
    const date = ymd(y, m, d);
    days.push({ date, dow: dayOfWeek(date), bookings: all.filter((b) => b.date === date && !b.cancelled) });
  }

  const by = new Map<string, DivisionStat>();
  for (const b of all) {
    const name = b.division || "(ไม่ระบุกอง)";
    const s = by.get(name) ?? { name, count: 0, cancelled: 0, hours: 0 };
    if (b.cancelled) s.cancelled++;
    else {
      s.count++;
      s.hours += b.hours;
    }
    by.set(name, s);
  }
  const divisions = [...by.values()].sort((a, b) => b.hours - a.hours);
  const total = {
    count: divisions.reduce((n, s) => n + s.count, 0),
    cancelled: divisions.reduce((n, s) => n + s.cancelled, 0),
    hours: divisions.reduce((n, s) => n + s.hours, 0),
    daysUsed: days.filter((d) => d.bookings.length > 0).length,
  };
  return { y, m, all, days, divisions, total };
}
