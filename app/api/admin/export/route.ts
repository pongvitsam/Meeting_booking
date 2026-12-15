import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin-auth";
import { bangkokToDate, fmtTime, toBangkokParts } from "@/lib/time";
import { formatMonthYear, formatThaiDate, shiftMonth } from "@/lib/thai";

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
  const y = Number(sp.get("y"));
  const m = Number(sp.get("m"));
  if (!Number.isInteger(y) || y < 2000 || y > 2200 || !Number.isInteger(m) || m < 1 || m > 12) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const type = sp.get("type") === "summary" ? "summary" : "detail";

  const next = shiftMonth(y, m, 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  const bookings = await prisma.booking.findMany({
    where: {
      startsAt: {
        gte: bangkokToDate(`${y}-${pad(m)}-01`, "00:00"),
        lt: bangkokToDate(`${next.y}-${pad(next.m)}-01`, "00:00"),
      },
    },
    include: { room: true },
    orderBy: { startsAt: "asc" },
  });

  const lines: string[] = [];
  if (type === "detail") {
    lines.push(row(["วันที่", "เวลาเริ่ม", "เวลาสิ้นสุด", "ชั่วโมง", "ห้อง", "หัวข้อ", "ผู้จอง", "กอง", "แผนก", "เบอร์ต่อ", "สถานะ", "วันที่ทำรายการ"]));
    for (const b of bookings) {
      const hours = (b.endsAt.getTime() - b.startsAt.getTime()) / 3_600_000;
      lines.push(
        row([
          formatThaiDate(toBangkokParts(b.startsAt).date),
          fmtTime(b.startsAt),
          fmtTime(b.endsAt),
          hours.toFixed(2),
          b.room.name,
          b.title,
          b.bookerName,
          b.divisionName,
          b.dept,
          b.phone,
          b.cancelledAt ? "ยกเลิก" : "ใช้งาน",
          formatThaiDate(toBangkokParts(b.createdAt).date) + " " + fmtTime(b.createdAt),
        ]),
      );
    }
  } else {
    const by = new Map<string, { n: number; cancelled: number; hours: number }>();
    for (const b of bookings) {
      const key = b.divisionName || "(ไม่ระบุกอง)";
      const s = by.get(key) ?? { n: 0, cancelled: 0, hours: 0 };
      if (b.cancelledAt) s.cancelled++;
      else {
        s.n++;
        s.hours += (b.endsAt.getTime() - b.startsAt.getTime()) / 3_600_000;
      }
      by.set(key, s);
    }
    lines.push(row([`สรุปการจองห้องประชุม ประจำเดือน${formatMonthYear(y, m)}`]));
    lines.push(row(["กอง", "จำนวนครั้งที่จอง", "ชั่วโมงรวม", "ยกเลิก (ครั้ง)"]));
    let tn = 0, tc = 0, th = 0;
    for (const [name, s] of [...by].sort((a, b) => b[1].hours - a[1].hours)) {
      lines.push(row([name, s.n, s.hours.toFixed(2), s.cancelled]));
      tn += s.n; tc += s.cancelled; th += s.hours;
    }
    lines.push(row(["รวม", tn, th.toFixed(2), tc]));
  }

  const body = "﻿" + lines.join("\r\n") + "\r\n";
  const name = `bookings-${type}-${y}-${pad(m)}.csv`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
