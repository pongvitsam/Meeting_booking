import { redirect } from "next/navigation";

// หน้า login รวมอยู่ที่ /login (เลือก "ผู้ดูแลระบบ" ในรายการ) เก็บ path เดิมไว้ให้ลิงก์เก่าใช้ได้
export default function AdminLoginRedirect() {
  redirect("/login");
}
