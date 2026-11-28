import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import UpdatePanel from "./update-panel";

export const dynamic = "force-dynamic";

export default async function AdminUpdate() {
  if (!(await isAdmin())) redirect("/admin/login");
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">อัปเดตระบบ</h1>
        <p className="text-sm text-slate-500">
          ดึงเวอร์ชันใหม่จาก GitHub มาติดตั้งเอง ระบบสำรองฐานข้อมูลก่อนทุกครั้ง และย้อนกลับเองถ้าเว็บไม่ขึ้น
        </p>
      </div>
      <UpdatePanel />
    </div>
  );
}
