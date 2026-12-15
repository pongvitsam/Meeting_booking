import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { getMonthlyReport, parseMonthParams } from "@/lib/monthly-report";
import { THAI_DAYS_SHORT, formatMonthYear, formatThaiDate, parseYMD } from "@/lib/thai";
import { todayBangkok } from "@/lib/time";
import PrintButton from "./print-button";

export const dynamic = "force-dynamic";

const hrs = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ""));

export default async function SummaryPrint({ searchParams }: { searchParams: Promise<{ y?: string; m?: string; auto?: string }> }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const sp = await searchParams;
  const [ty, tm] = todayBangkok().split("-").map(Number);
  const ym = parseMonthParams(sp.y, sp.m) ?? { y: ty, m: tm };
  const r = await getMonthlyReport(ym.y, ym.m);
  const maxHours = Math.max(1, ...r.divisions.map((d) => d.hours));
  const stats = [
    { label: "จำนวนครั้งที่จอง", value: r.total.count, unit: "ครั้ง" },
    { label: "ชั่วโมงรวม", value: hrs(r.total.hours), unit: "ชั่วโมง" },
    { label: "วันที่มีการใช้ห้อง", value: r.total.daysUsed, unit: `จาก ${r.days.length} วัน` },
    { label: "ยกเลิก", value: r.total.cancelled, unit: "ครั้ง" },
  ];

  return (
    <div className="report mx-auto max-w-4xl">
      <style>{`
        @page { size: A4; margin: 14mm 12mm; }
        .report { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        @media print {
          body { background: #fff !important; }
          main { padding: 0 !important; max-width: none !important; }
          .report tr, .report .avoid { break-inside: avoid; }
          .report thead { display: table-header-group; }
        }
      `}</style>

      <PrintButton auto={sp.auto === "1"} />

      <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-700 to-violet-700 px-7 py-6 text-white">
        <div className="text-sm font-medium text-indigo-100">ระบบจองห้องประชุม ชั้น 17</div>
        <h1 className="mt-1 text-3xl font-bold">สรุปการจองห้องประชุมประจำเดือน</h1>
        <div className="mt-1 text-xl font-semibold text-indigo-100">{formatMonthYear(ym.y, ym.m)}</div>
      </div>

      <div className="avoid mt-5 grid grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3">
            <div className="text-xs font-medium text-indigo-700">{s.label}</div>
            <div className="mt-0.5 text-3xl font-bold leading-tight text-slate-900">{s.value}</div>
            <div className="text-xs text-slate-500">{s.unit}</div>
          </div>
        ))}
      </div>

      <h2 className="mt-7 mb-2 border-l-4 border-indigo-600 pl-3 text-lg font-bold text-slate-900">สรุปตามกอง</h2>
      {r.divisions.length === 0 ? (
        <p className="rounded-xl border border-slate-200 px-4 py-6 text-center text-sm text-slate-500">เดือนนี้ไม่มีการจอง</p>
      ) : (
        <table className="w-full overflow-hidden rounded-xl border border-slate-200 text-sm">
          <thead className="bg-indigo-600 text-left text-white">
            <tr>
              <th className="px-3 py-2">กอง</th>
              <th className="w-1/3 px-3 py-2">ชั่วโมงใช้ห้อง</th>
              <th className="px-3 py-2 text-right">ครั้ง</th>
              <th className="px-3 py-2 text-right">ชั่วโมง</th>
              <th className="px-3 py-2 text-right">ยกเลิก</th>
            </tr>
          </thead>
          <tbody>
            {r.divisions.map((d, i) => (
              <tr key={d.name} className={i % 2 ? "bg-slate-50" : ""}>
                <td className="px-3 py-2 font-medium">{d.name}</td>
                <td className="px-3 py-2">
                  <div className="h-2.5 rounded-full bg-slate-200">
                    <div className="h-2.5 rounded-full bg-violet-500" style={{ width: `${Math.max(3, (d.hours / maxHours) * 100)}%` }} />
                  </div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{d.count}</td>
                <td className="px-3 py-2 text-right tabular-nums">{hrs(d.hours)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{d.cancelled}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-indigo-200 bg-indigo-50 font-bold">
              <td className="px-3 py-2">รวม</td>
              <td />
              <td className="px-3 py-2 text-right tabular-nums">{r.total.count}</td>
              <td className="px-3 py-2 text-right tabular-nums">{hrs(r.total.hours)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{r.total.cancelled}</td>
            </tr>
          </tbody>
        </table>
      )}

      <h2 className="mt-7 mb-2 border-l-4 border-indigo-600 pl-3 text-lg font-bold text-slate-900">ตารางการจองรายวัน</h2>
      <table className="w-full overflow-hidden rounded-xl border border-slate-200 text-sm">
        <thead className="bg-indigo-600 text-left text-white">
          <tr>
            <th className="w-20 px-3 py-2">วันที่</th>
            <th className="w-12 px-3 py-2 text-center">ครั้ง</th>
            <th className="px-3 py-2">รายการจอง</th>
          </tr>
        </thead>
        <tbody>
          {r.days.map((d) => {
            const weekend = d.dow === 0 || d.dow === 6;
            return (
              <tr key={d.date} className={`border-t border-slate-100 align-top ${weekend ? "bg-slate-100/80" : ""}`}>
                <td className="px-3 py-1.5 whitespace-nowrap font-semibold">
                  {parseYMD(d.date).d} <span className={d.dow === 0 ? "text-red-600" : "text-slate-500"}>{THAI_DAYS_SHORT[d.dow]}</span>
                </td>
                <td className="px-3 py-1.5 text-center">
                  {d.bookings.length ? (
                    <span className="inline-block min-w-5 rounded-full bg-violet-100 px-1.5 text-xs font-bold text-violet-700">{d.bookings.length}</span>
                  ) : (
                    <span className="text-slate-300">-</span>
                  )}
                </td>
                <td className="px-3 py-1.5">
                  {d.bookings.length === 0 ? (
                    <span className="text-slate-300">ว่าง</span>
                  ) : (
                    d.bookings.map((b) => (
                      <div key={b.id} className="leading-snug">
                        <span className="font-semibold tabular-nums text-indigo-800">{b.start}–{b.end}</span> {b.title}
                        <span className="text-slate-500">
                          {" "}· {b.division || "ไม่ระบุกอง"}
                          {b.dept ? ` / ${b.dept}` : ""} · {b.bookerName}
                        </span>
                      </div>
                    ))
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="mt-4 text-center text-xs text-slate-400">
        พิมพ์เมื่อ {formatThaiDate(todayBangkok())} · นับเฉพาะการจองที่ไม่ถูกยกเลิก (ยกเลิกแสดงแยกในตารางสรุปตามกอง)
      </p>
    </div>
  );
}
