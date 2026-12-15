import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { getMonthlyReport, parseMonthParams } from "@/lib/monthly-report";
import { THAI_DAYS_SHORT, THAI_MONTHS, formatMonthYear, parseYMD, toBE } from "@/lib/thai";
import { todayBangkok } from "@/lib/time";

export const dynamic = "force-dynamic";

const hrs = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));

export default async function AdminSummary({ searchParams }: { searchParams: Promise<{ y?: string; m?: string }> }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const sp = await searchParams;
  const [ty, tm] = todayBangkok().split("-").map(Number);
  const ym = parseMonthParams(sp.y, sp.m) ?? { y: ty, m: tm };
  const r = await getMonthlyReport(ym.y, ym.m);
  const years = [...new Set([ty - 2, ty - 1, ty, ty + 1, ym.y])].sort();
  const qs = `y=${ym.y}&m=${ym.m}`;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">สรุปการจองรายเดือน</h1>
        <p className="text-sm text-slate-500">
          {formatMonthYear(ym.y, ym.m)} · จอง {r.total.count} ครั้ง · {hrs(r.total.hours)} ชั่วโมง · ใช้ห้อง {r.total.daysUsed} วัน
          {r.total.cancelled > 0 && ` · ยกเลิก ${r.total.cancelled} ครั้ง`}
        </p>
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-3 p-4">
        <label className="block">
          <span className="field-label">เดือน</span>
          <select name="m" defaultValue={ym.m} className="input">
            {THAI_MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="field-label">ปี (พ.ศ.)</span>
          <select name="y" defaultValue={ym.y} className="input">
            {years.map((y) => <option key={y} value={y}>{toBE(y)}</option>)}
          </select>
        </label>
        <button className="btn-primary">ดูสรุป</button>
        <span className="flex-1" />
        <a href={`/admin/summary/print?${qs}&auto=1`} target="_blank" rel="noopener" className="btn-primary">🖨 สรุปเป็น PDF</a>
        <a href={`/api/admin/export?${qs}&type=summary`} className="btn-secondary">ดาวน์โหลดสรุป (CSV)</a>
        <a href={`/api/admin/export?${qs}&type=detail`} className="btn-secondary">ดาวน์โหลดรายละเอียด (CSV)</a>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">วันที่</th>
              <th className="px-4 py-3 text-center">ครั้ง</th>
              <th className="px-4 py-3">รายการจอง</th>
            </tr>
          </thead>
          <tbody>
            {r.days.map((d) => {
              const weekend = d.dow === 0 || d.dow === 6;
              return (
                <tr key={d.date} className={`border-t border-slate-100 align-top ${weekend ? "bg-slate-50/70" : ""}`}>
                  <td className="px-4 py-2.5 whitespace-nowrap font-medium">
                    {parseYMD(d.date).d} <span className={d.dow === 0 ? "text-red-600" : "text-slate-500"}>{THAI_DAYS_SHORT[d.dow]}</span>
                  </td>
                  <td className="px-4 py-2.5 text-center">{d.bookings.length || <span className="text-slate-300">-</span>}</td>
                  <td className="px-4 py-2.5">
                    {d.bookings.length === 0 ? (
                      <span className="text-slate-300">ว่าง</span>
                    ) : (
                      <ul className="space-y-1">
                        {d.bookings.map((b) => (
                          <li key={b.id}>
                            <span className="whitespace-nowrap font-medium tabular-nums">{b.start}–{b.end}</span>{" "}
                            <Link href={`/booking/${b.id}`} className="text-indigo-700 hover:underline">{b.title}</Link>
                            <span className="text-slate-500">
                              {" "}· {b.division || "ไม่ระบุกอง"}
                              {b.dept ? ` / ${b.dept}` : ""} · {b.bookerName}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3">กอง</th>
              <th className="px-4 py-3 text-right">จำนวนครั้ง</th>
              <th className="px-4 py-3 text-right">ชั่วโมงรวม</th>
              <th className="px-4 py-3 text-right">ยกเลิก</th>
            </tr>
          </thead>
          <tbody>
            {r.divisions.map((s) => (
              <tr key={s.name} className="border-t border-slate-100">
                <td className="px-4 py-2.5">{s.name}</td>
                <td className="px-4 py-2.5 text-right">{s.count}</td>
                <td className="px-4 py-2.5 text-right">{hrs(s.hours)}</td>
                <td className="px-4 py-2.5 text-right">{s.cancelled}</td>
              </tr>
            ))}
            {r.divisions.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">เดือนนี้ไม่มีการจอง</td></tr>
            )}
            {r.divisions.length > 0 && (
              <tr className="border-t-2 border-slate-200 font-semibold">
                <td className="px-4 py-2.5">รวม</td>
                <td className="px-4 py-2.5 text-right">{r.total.count}</td>
                <td className="px-4 py-2.5 text-right">{hrs(r.total.hours)}</td>
                <td className="px-4 py-2.5 text-right">{r.total.cancelled}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
