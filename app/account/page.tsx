import { redirect } from "next/navigation";
import { getSession } from "@/lib/user-auth";
import PasswordForm from "./password-form";

export const dynamic = "force-dynamic";

export default async function Account() {
  const session = await getSession();
  if (!session) redirect("/login");
  // แอดมินเปลี่ยนรหัสผ่านที่หน้า "จัดการแอดมิน" ส่วนกองเปลี่ยนรหัสผ่านของตัวเองที่นี่
  if (session.role === "admin") redirect("/admin/admins");
  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <h1 className="text-2xl font-bold">เปลี่ยนรหัสผ่าน</h1>
        <p className="text-sm text-slate-500">รหัสผ่านของ {session.divisionName} เครื่องอื่นที่ login ค้างไว้จะถูกให้ login ใหม่</p>
      </div>
      <PasswordForm />
    </div>
  );
}
