import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin-auth";
import { toBangkokParts, todayBangkok } from "@/lib/time";
import CleanupForm from "./cleanup-form";

export const dynamic = "force-dynamic";

export default async function AdminCleanup() {
  if (!(await isAdmin())) redirect("/login");
  const [bookings, logs, oldest] = await Promise.all([
    prisma.booking.count(),
    prisma.bookingLog.count(),
    prisma.booking.findFirst({ orderBy: { startsAt: "asc" }, select: { startsAt: true } }),
  ]);
  const thisYear = Number(todayBangkok().slice(0, 4));
  const firstYear = oldest ? Number(toBangkokParts(oldest.startsAt).date.slice(0, 4)) : thisYear;
  // ปี (ค.ศ.) ตั้งแต่การจองเก่าสุดถึงปีปัจจุบัน
  const years = Array.from({ length: thisYear - Math.min(firstYear, thisYear) + 1 }, (_, i) => thisYear - i);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">ลบข้อมูลย้อนหลัง</h1>
        <p className="text-sm text-slate-500">
          ตอนนี้มีการจอง {bookings} รายการ และประวัติ {logs} รายการ · ลบตามวันที่ประชุม
        </p>
      </div>
      <CleanupForm years={years} thisMonth={todayBangkok().slice(0, 7)} />
    </div>
  );
}
