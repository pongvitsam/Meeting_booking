import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/user-auth";
import { logoutAction } from "@/lib/actions";
import "./globals.css";

const font = Noto_Sans_Thai({ subsets: ["thai", "latin"], display: "swap" });

export const metadata: Metadata = {
  title: "ระบบจองห้องประชุม ชั้น 17",
  description: "สำหรับจองห้องประชุมฝ่ายบริการวิศวกรรม ชั้น 17",
};

const navLink =
  "rounded-lg px-3 py-1.5 text-sm font-medium text-indigo-100 transition hover:bg-white/15 hover:text-white";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const path = (await headers()).get("x-pathname") ?? "";
  // หน้า login ไม่แสดงแถบเมนู (proxy.ts ตรวจลายเซ็น cookie แล้ว ตรงนี้ตรวจกับฐานข้อมูล เช่น กองถูกลบไปแล้ว)
  if (!session && path !== "/login") redirect("/login");
  if (!session) {
    return (
      <html lang="th">
        <body className={`${font.className} min-h-screen antialiased`}>{children}</body>
      </html>
    );
  }
  const admin = session.role === "admin";
  return (
    <html lang="th">
      <body className={`${font.className} min-h-screen antialiased`}>
        <header className="print:hidden sticky top-0 z-30 bg-gradient-to-r from-indigo-700 to-violet-700 shadow-md">
          <nav className="mx-auto flex max-w-7xl flex-wrap items-center gap-1 px-4 py-2.5">
            <Link href="/" className="mr-3 flex items-center gap-2 text-lg font-bold text-white">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/20 text-base">📅</span>
              ระบบจองห้องประชุม ชั้น 17
            </Link>
            <Link href="/" className={navLink}>ปฏิทิน</Link>
            <Link href="/my" className={navLink}>{admin ? "การจองที่กำลังจะมาถึง" : "การจองของกอง"}</Link>
            <span className="flex-1" />
            {admin ? (
              <>
                <Link href="/admin/bookings" className={navLink}>การจองทั้งหมด</Link>
                <Link href="/admin/summary" className={navLink}>สรุปรายเดือน</Link>
                <Link href="/admin/logs" className={navLink}>ประวัติการจอง/แก้ไข</Link>
                <Link href="/admin/divisions" className={navLink}>จัดการกอง</Link>
                <Link href="/admin/admins" className={navLink}>จัดการแอดมิน</Link>
                <Link href="/admin/rooms" className={navLink}>ตั้งค่าห้อง</Link>
                <Link href="/admin/cleanup" className={navLink}>ลบข้อมูล</Link>
                <Link href="/admin/update" className={navLink}>อัปเดตระบบ</Link>
              </>
            ) : null}
            <span className="ml-2 hidden rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white sm:inline">
              {admin ? "แอดมิน" : session.divisionName}
            </span>
            <a href="/manual-user.pdf" target="_blank" rel="noopener" className={navLink}>คู่มือผู้ใช้</a>
            {admin && <a href="/api/admin/manual" target="_blank" rel="noopener" className={navLink}>คู่มือแอดมิน</a>}
            {!admin && <Link href="/account" className={navLink}>เปลี่ยนรหัสผ่าน</Link>}
            <form action={logoutAction}>
              <button className={navLink}>ออกจากระบบ</button>
            </form>
            <Link
              href="/book"
              className="ml-1 rounded-lg bg-white px-3.5 py-1.5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
            >
              + จองห้อง
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <footer className="print:hidden mx-auto max-w-7xl px-4 pb-6 text-center text-xs text-slate-400">
          ระบบจองห้องประชุม v{process.env.APP_VERSION} Organized by Pongvitsam
        </footer>
      </body>
    </html>
  );
}
