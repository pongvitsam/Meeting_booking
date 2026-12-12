import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { getUpdateStatus, startUpdate } from "@/lib/updater";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

// สถานะการอัปเดต (เวอร์ชันปัจจุบัน/ล่าสุด และ log) เฉพาะแอดมิน
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  const check = new URL(req.url).searchParams.get("check") !== "0";
  return NextResponse.json(await getUpdateStatus(check), { headers: noStore });
}

// กดอัปเดต: สั่งให้ update.ps1 ดึง Release ล่าสุดจาก GitHub มาติดตั้ง
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  // กัน CSRF เพิ่มอีกชั้น: คำขอต้องมาจากหน้าเว็บเดียวกัน
  const origin = req.headers.get("origin");
  // Origin อาจเป็น "null" (เช่นมาจาก sandbox) ซึ่ง new URL() จะ throw จึงถือว่าไม่ตรงเว็บเรา
  let originHost: string | null = null;
  if (origin) {
    try {
      originHost = new URL(origin).host;
    } catch {}
  }
  if (origin && originHost !== req.headers.get("host")) {
    return NextResponse.json({ ok: false, message: "forbidden" }, { status: 403, headers: noStore });
  }
  // body (ถ้ามี): { version: "0.4.1" } = ติดตั้ง/ย้อนกลับเป็นเวอร์ชันนั้น ไม่มี = เวอร์ชันล่าสุด
  const body = (await req.json().catch(() => null)) as { version?: unknown } | null;
  const version = typeof body?.version === "string" ? body.version : null;
  const r = await startUpdate(version);
  return NextResponse.json(r, { status: r.ok ? 200 : 409, headers: noStore });
}
