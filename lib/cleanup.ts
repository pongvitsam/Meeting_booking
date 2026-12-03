import { bangkokToDate } from "./time";

export type CleanupMode = "month" | "year" | "upto";

// ช่วงที่ลบ: [from, to) ตามวันเริ่มประชุม (เวลาไทย) from = null คือไม่จำกัดจุดเริ่ม
export function cleanupRange(
  mode: string,
  month: string,
  year: string,
): { from: Date | null; to: Date; label: string } | null {
  if (mode === "month") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
    const y = Number(month.slice(0, 4));
    const m = Number(month.slice(5, 7));
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
    return {
      from: bangkokToDate(`${month}-01`, "00:00"),
      to: bangkokToDate(`${next}-01`, "00:00"),
      label: `เดือน ${String(m).padStart(2, "0")}/${y + 543}`,
    };
  }
  if (mode !== "year" && mode !== "upto") return null;
  const y = Number(year);
  if (!Number.isInteger(y) || y < 2000 || y > 2200) return null;
  const to = bangkokToDate(`${y + 1}-01-01`, "00:00");
  if (mode === "year") return { from: bangkokToDate(`${y}-01-01`, "00:00"), to, label: `ปี ${y + 543}` };
  return { from: null, to, label: `ปี ${y + 543} และทุกปีก่อนหน้า` };
}
