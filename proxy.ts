import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

// ด่านแรก: ต้องมี cookie login ที่ลายเซ็นถูกต้องจึงเข้าหน้าอื่นได้ (การตรวจกับฐานข้อมูลทำใน getSession)
async function valid(token: string | undefined, key: Uint8Array) {
  if (!token) return false;
  try {
    await jwtVerify(token, key);
    return true;
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const secret = process.env.SESSION_SECRET;
  const key = secret ? new TextEncoder().encode(secret) : null;
  const ok =
    key !== null &&
    ((await valid(req.cookies.get("mb_user")?.value, key)) || (await valid(req.cookies.get("mb_admin")?.value, key)));

  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);

  // หน้า login ปล่อยผ่านเสมอ (หน้านั้นตรวจ session กับฐานข้อมูลเองและพาคนที่ login แล้วไปหน้าแรก)
  if (pathname === "/login") return NextResponse.next({ request: { headers } });
  if (!ok) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // ยกเว้นไฟล์ static และ /api/health (ใช้ตรวจสุขภาพจากสคริปต์)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health).*)"],
};
