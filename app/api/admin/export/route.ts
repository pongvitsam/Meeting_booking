import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { getMonthlyReport, parseMonthParams } from "@/lib/monthly-report";
import { formatMonthYear, formatThaiDate, THAI_DAYS } from "@/lib/thai";
import { fmtTime, toBangkokParts } from "@/lib/time";

export const dynamic = "force-dynamic";

// ป้องกัน CSV/Excel formula injection: ค่าที่ขึ้นต้นด้วย = + - @ จะถูกตีความเป็นสูตร
function cell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const row = (cols: (string | number)[]) => cols.map(cell).join(",");

// ส่งออกการจองรายเดือนเป็น CSV (เปิดใน Excel ได้ มี BOM ให้อ่านภาษาไทยถูก) เฉพาะแอดมิน
// ?y=2026&m=11&type=detail|summary
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const sp = new URL(req.url).searchParams;
  const ym = parseMonthParams(sp.get("y"), sp.get("m"));
  if (!ym) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const type = sp.get("type") === "summary" ? "summary" : "detail";
  const r = await getMonthlyReport(ym.y, ym.m);

  const lines: string[] = [];
  if (type === "detail") {
    lines.push(row(["วันที่", "เวลาเริ่ม", "เวลาสิ้นสุด", "ชั่วโมง", "ห้อง", "หัวข้อ", "ผู้จอง", "กอง", "แผนก", "เบอร์ต่อ", "สถานะ", "วันที่ทำรายการ"]));
    for (const b of r.all) {
      lines.push(
        row([
          formatThaiDate(b.date),
          b.start,
          b.end,
          b.hours.toFixed(2),
          b.room,
          b.title,
          b.bookerName,
          b.division,
          b.dept,
          b.phone,
          b.cancelled ? "ยกเลิก" : "ใช้งาน",
          formatThaiDate(toBangkokParts(b.createdAt).date) + " " + fmtTime(b.createdAt),
        ]),
      );
    }
  } else {
    lines.push(row([`สรุปการจองห้องประชุม ประจำเดือน${formatMonthYear(r.y, r.m)}`]));
    lines.push("");
    lines.push(row(["ตารางรายวัน"]));
    lines.push(row(["วันที่", "วัน", "จำนวนครั้ง", "รายการจอง (เวลา หัวข้อ [กอง])"]));
    for (const d of r.days) {
      lines.push(
        row([
          formatThaiDate(d.date, { short: true }),
          THAI_DAYS[d.dow],
          d.bookings.length,
          d.bookings.map((b) => `${b.start}-${b.end} ${b.title}${b.division ? ` [${b.division}]` : ""}`).join(" | "),
        ]),
      );
    }
    lines.push("");
    lines.push(row(["สรุปตามกอง"]));
    lines.push(row(["กอง", "จำนวนครั้งที่จอง", "ชั่วโมงรวม", "ยกเลิก (ครั้ง)"]));
    for (const s of r.divisions) lines.push(row([s.name, s.count, s.hours.toFixed(2), s.cancelled]));
    lines.push(row(["รวม", r.total.count, r.total.hours.toFixed(2), r.total.cancelled]));
  }

  const body = "\uFEFF" + lines.join("\r\n") + "\r\n";
  const name = `bookings-${type}-${r.y}-${String(r.m).padStart(2, "0")}.csv`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
