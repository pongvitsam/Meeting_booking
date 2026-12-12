import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin-auth";
import { decryptSecret } from "@/lib/secret-box";
import DivisionsPanel from "./divisions-panel";

export const dynamic = "force-dynamic";

export default async function AdminDivisions() {
  if (!(await isAdmin())) redirect("/login");
  const divisions = await prisma.division.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { bookings: true } } },
  });
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">จัดการกอง / ผู้ใช้</h1>
        <p className="text-sm text-slate-500">
          แต่ละกองมีรหัสผ่านชุดเดียว ใช้เข้าสู่ระบบและแก้ไข/ยกเลิกได้เฉพาะการจองของกองตัวเอง
        </p>
      </div>
      <DivisionsPanel
        divisions={divisions.map((d) => ({
          id: d.id,
          name: d.name,
          bookings: d._count.bookings,
          // null = กองเก่าที่ยังไม่เคยตั้งรหัสใหม่ จึงดูรหัสไม่ได้
          password: d.passwordEnc ? decryptSecret(d.passwordEnc) : null,
        }))}
      />
    </div>
  );
}
