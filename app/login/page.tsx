import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/user-auth";
import { getHomeNotice } from "@/lib/settings";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSession()) redirect("/");
  const divisions = await prisma.division.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  const notice = await getHomeNotice();
  return (
    <div className="login-bg fixed inset-0 z-50 grid overflow-y-auto lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <div className="flex items-center gap-3 text-xl font-bold">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/20 text-2xl backdrop-blur">📅</span>
          ระบบจองห้องประชุม ชั้น 17
        </div>
        <div>
          <h1 className="text-4xl leading-tight font-bold">
            สำหรับจองห้องประชุม
            <br />
            ฝ่ายบริการวิศวกรรม ชั้น 17
          </h1>
          <p className="mt-4 max-w-md text-lg text-indigo-100">
            ดูตารางว่างแบบเรียลไทม์ จองได้ทันทีโดยไม่ต้องรออนุมัติ และมีประวัติการใช้งานครบถ้วน
          </p>
          <ul className="mt-8 space-y-3 text-indigo-50">
            <li className="flex items-center gap-3"><span className="grid h-7 w-7 place-items-center rounded-full bg-white/20">✓</span>ปฏิทินรายเดือน ดูได้ทั้งวัน</li>
            <li className="flex items-center gap-3"><span className="grid h-7 w-7 place-items-center rounded-full bg-white/20">✓</span>ระบบกันจองเวลาซ้อนทับอัตโนมัติ</li>
            <li className="flex items-center gap-3"><span className="grid h-7 w-7 place-items-center rounded-full bg-white/20">✓</span>แยกสิทธิ์ตามกอง แก้ไขได้เฉพาะของกองตัวเองเท่านั้น</li>
          </ul>
        </div>
        <p className="text-sm text-indigo-200">Organized by Pongvitsam</p>
        <span aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-32 left-10 h-96 w-96 rounded-full bg-fuchsia-400/20 blur-3xl" />
      </div>

      <div className="flex items-center justify-center p-5 sm:p-10">
        <div className="login-card w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl sm:p-10">
          <div className="mb-7 text-center">
            <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-3xl shadow-lg shadow-indigo-300/50">
              📅
            </div>
            <h2 className="text-2xl font-bold text-slate-900">เข้าสู่ระบบ</h2>
            <p className="mt-1 text-sm text-slate-500">เลือกกองของคุณแล้วใส่รหัสผ่าน</p>
          </div>
          {notice && (
            <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm font-medium whitespace-pre-line text-amber-900">
              {notice}
            </p>
          )}
          <LoginForm divisions={divisions} />
        </div>
      </div>
    </div>
  );
}
