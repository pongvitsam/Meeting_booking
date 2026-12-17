// แอดมินแก้ได้ทุกรายการ ส่วนกองแก้ได้เฉพาะรายการของกองตัวเอง
// การจองที่ไม่มีเจ้าของ (divisionId ว่าง เช่น จองก่อนกองถูกสร้าง/แอดมินจองให้) ใช้ชื่อกองที่ตรงกันเป็นเจ้าของแทน
export function canModify(s: { role: "admin" } | { role: "division"; divisionId: number; divisionName: string } | null, booking: { divisionId: number | null; divisionName: string }): boolean {
  if (!s) return false;
  if (s.role === "admin") return true;
  if (booking.divisionId !== null) return booking.divisionId === s.divisionId;
  return booking.divisionName !== "" && booking.divisionName === s.divisionName;
}
