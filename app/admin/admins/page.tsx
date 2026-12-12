import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAdminId } from "@/lib/admin-auth";
import { decryptSecret } from "@/lib/secret-box";
import AdminsPanel from "./admins-panel";

export const dynamic = "force-dynamic";

export default async function AdminAdmins() {
  const self = await getAdminId();
  if (self === null) redirect("/login");
  const admins = await prisma.admin.findMany({ orderBy: { username: "asc" }, select: { id: true, username: true, createdAt: true, passwordEnc: true } });
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">จัดการแอดมิน</h1>
        <p className="text-sm text-slate-500">
          แอดมินทุกคนดูและแก้ไขได้ทุกอย่าง รวมถึงจัดการกองและแอดมินคนอื่น แต่ละคนมีชื่อผู้ใช้และรหัสผ่านของตัวเอง
        </p>
      </div>
      <AdminsPanel
        selfId={self}
        admins={admins.map((a) => ({
          id: a.id,
          username: a.username,
          createdAt: a.createdAt.toISOString(),
          // null = ยังไม่เคยตั้งรหัสใหม่หลังเพิ่มระบบดูรหัส จึงดูรหัสไม่ได้
          password: a.passwordEnc ? decryptSecret(a.passwordEnc) : null,
        }))}
      />
    </div>
  );
}
