import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin-auth";
import { cancelBookingAction } from "@/lib/actions";
import { fmtTime, toBangkokParts, todayBangkok } from "@/lib/time";
import { THAI_MONTHS, formatThaiDate, toBE } from "@/lib/thai";
import CancelButton from "../../components/cancel-button";

export const dynamic = "force-dynamic";

export default async function AdminBookings() {
  if (!(await isAdmin())) redirect("/admin/login");
  const bookings = await prisma.booking.findMany({
    where: { cancelledAt: null, endsAt: { gte: new Date() } },
    include: { room: true },
    orderBy: { startsAt: "asc" },
    take: 200,
  });
  const [ty, tm] = todayBangkok().split("-").map(Number);
  const years = [ty - 2, ty - 1, ty, ty + 1];
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">การจองที่กำลังจะมาถึง</h1>
        <p className="text-sm text-slate-500">{bookings.length} รายการ</p>
      </div>
      <form action="/api/admin/export" method="get" className="card flex flex-wrap items-end gap-3 p-4">
        <div className="w-full text-sm font-semibold">ส่งออกสรุปการจองรายเดือน (ไฟล์ CSV เปิดด้วย Excel) · <Link href="/admin/summary" className="text-indigo-700 hover:underline">ดูสรุปเป็นตารางรายเดือน</Link></div>
        <label className="block">
          <span className="field-label">เดือน</span>
          <select name="m" defaultValue={tm} className="input">
            {THAI_MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="field-label">ปี (พ.ศ.)</span>
          <select name="y" defaultValue={ty} className="input">
            {years.map((y) => <option key={y} value={y}>{toBE(y)}</option>)}
          </select>
        </label>
        <button name="type" value="summary" className="btn-primary">ดาวน์โหลดสรุป (ตารางรายวัน + ตามกอง)</button>
        <button name="type" value="detail" className="btn-secondary">ดาวน์โหลดรายละเอียดทุกการจอง</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3">วันที่</th>
              <th className="px-4 py-3">เวลา</th>
              <th className="px-4 py-3">หัวข้อ</th>
              <th className="px-4 py-3">ผู้จอง</th>
              <th className="px-4 py-3">กอง</th>
              <th className="px-4 py-3">แผนก</th>
              <th className="px-4 py-3">เบอร์ต่อ</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                <td className="px-4 py-3 whitespace-nowrap">{formatThaiDate(toBangkokParts(b.startsAt).date, { short: true })}</td>
                <td className="px-4 py-3 whitespace-nowrap">{fmtTime(b.startsAt)}–{fmtTime(b.endsAt)}</td>
                <td className="px-4 py-3">
                  <Link className="font-medium text-indigo-700 hover:underline" href={`/booking/${b.id}`}>{b.title}</Link>
                </td>
                <td className="px-4 py-3">{b.bookerName}</td>
                <td className="px-4 py-3">{b.divisionName || "-"}</td>
                <td className="px-4 py-3">{b.dept || "-"}</td>
                <td className="px-4 py-3">{b.phone || "-"}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    <Link href={`/booking/${b.id}/edit`} className="btn-secondary">แก้ไข</Link>
                    <CancelButton action={cancelBookingAction} id={b.id} label="ยกเลิก" />
                  </div>
                </td>
              </tr>
            ))}
            {bookings.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">ไม่มีการจอง</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
