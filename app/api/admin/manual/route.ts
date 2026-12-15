import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { isAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// คู่มือแอดมิน (มีวิธีรีเซตรหัสผ่าน ฯลฯ) ไม่วางใน public เพื่อไม่ให้ผู้ใช้ทั่วไปโหลดได้ ส่งให้เฉพาะแอดมิน
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const pdf = await readFile(path.join(process.cwd(), "manuals", "manual-admin.pdf"));
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="manual-admin.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
