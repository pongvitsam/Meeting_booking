// ทดสอบทั้งระบบ: เปิดเว็บที่ build แล้ว (next start) บนฐานข้อมูลชั่วคราว แล้วยิงหน้าเว็บจริง
// ต้อง npm run build ก่อน (ถ้ายังไม่มี build จะข้าม เว้นแต่ตั้ง REQUIRE_BUILD=1 ซึ่งขั้นตอน release ตั้งไว้)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { SignJWT } from "jose";
import { PrismaClient } from "@prisma/client";
import { TEST_SECRET, createTestDb } from "./helpers";
import { addDays, bangkokToDate, todayBangkok } from "../lib/time";

const built = existsSync(".next/BUILD_ID");
if (!built && process.env.REQUIRE_BUILD) throw new Error("ยังไม่ได้ build (ไม่พบ .next/BUILD_ID)");
const skip = built ? false : "ข้าม: ยังไม่ได้ npm run build";

const db = createTestDb();
let server: ChildProcess | undefined;
let base = "";
let cookieA = "";
let cookieB = "";
const prisma = new PrismaClient({ datasources: { db: { url: db.url } } });
let day = "";

function freePort(): Promise<number> {
  return new Promise((res, rej) => {
    const s = createServer();
    s.listen(0, () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => res(p));
    });
    s.on("error", rej);
  });
}

async function cookie(divId: number) {
  const t = await new SignJWT({ div: divId, ver: 0 }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(new TextEncoder().encode(TEST_SECRET));
  return `mb_user=${t}`;
}

before(async () => {
  if (!built) return;
  const room = await prisma.room.create({ data: { name: "ห้องประชุม 1", capacity: 20 } });
  const a = await prisma.division.create({ data: { name: "กองทดสอบ-ก", passwordHash: "x" } });
  const b = await prisma.division.create({ data: { name: "กองทดสอบ-ข", passwordHash: "x" } });
  day = addDays(todayBangkok(), 2);
  const mk = (title: string, start: string, end: string, div: { id: number; name: string }) =>
    prisma.booking.create({
      data: { roomId: room.id, bookerName: "ผู้ทดสอบ", dept: "", divisionName: div.name, divisionId: div.id, phone: "", title, startsAt: bangkokToDate(day, start), endsAt: bangkokToDate(day, end) },
    });
  await mk("ประชุมของกอง-ก", "09:00", "10:00", a);
  await mk("ประชุมของกอง-ข", "11:00", "12:00", b);
  cookieA = await cookie(a.id);
  cookieB = await cookie(b.id);

  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], {
    env: { ...process.env, DATABASE_URL: db.url, SESSION_SECRET: TEST_SECRET, ADMIN_PASSWORD: "test-admin-pass", NODE_ENV: "production" },
    stdio: "pipe",
  });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("เซิร์ฟเวอร์ไม่ขึ้นภายใน 60 วินาที");
});

after(async () => {
  server?.kill();
  await prisma.$disconnect();
  await new Promise((r) => setTimeout(r, 500));
  db.cleanup();
});

const get = (path: string, ck?: string) => fetch(base + path, { redirect: "manual", headers: ck ? { cookie: ck } : {} });

test("ยังไม่ login: หน้าหลักพาไปหน้า login, หน้า login เปิดได้, API ต้อง login", { skip }, async () => {
  const home = await get("/");
  assert.equal(home.status, 307);
  assert.match(home.headers.get("location") ?? "", /\/login$/);
  assert.equal((await get("/login")).status, 200);
  assert.equal((await get(`/api/availability?date=${day}&roomId=1`)).status, 401);
});

test("login แล้ว: ปฏิทินแสดงการจอง สีแยกตามกอง และมีคำอธิบายสี", { skip }, async () => {
  const res = await get("/", cookieA);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /ประชุมของกอง-ก/);
  assert.match(html, /ประชุมของกอง-ข/);
  assert.match(html, /aria-label="สีตามกอง"/);
  // กองแรกสี indigo กองที่สองสี emerald (ตามลำดับ id) ปุ่มของแต่ละกองต้องใช้คนละสี
  const chip = (title: string) => new RegExp(`<button[^>]*class="[^"]*(bg-[a-z]+-100)[^"]*"[^>]*>(?:(?!</button>).)*${title}`, "s").exec(html)?.[1];
  assert.equal(chip("ประชุมของกอง-ก"), "bg-indigo-100");
  assert.equal(chip("ประชุมของกอง-ข"), "bg-emerald-100");
});

test("หน้ารายวันและตารางเวลาแสดงการจอง", { skip }, async () => {
  const html = await (await get(`/day/${day}`, cookieA)).text();
  assert.match(html, /ประชุมของกอง-ก/);
  assert.match(html, /border-indigo-300/);
  assert.match(html, /border-emerald-300/);
});

test("สิทธิ์แก้ไข: แก้ได้เฉพาะการจองของกองตัวเอง", { skip }, async () => {
  const mine = await prisma.booking.findFirstOrThrow({ where: { title: "ประชุมของกอง-ก" } });
  const own = await (await get(`/booking/${mine.id}/edit`, cookieA)).text();
  assert.match(own, /บันทึกการแก้ไข/);
  const other = await (await get(`/booking/${mine.id}/edit`, cookieB)).text();
  assert.match(other, /แก้ไขได้เฉพาะการจองของกองตัวเอง/);
  assert.doesNotMatch(other, /บันทึกการแก้ไข/);
});

test("หน้าจองเปิดได้ และ API ช่วงเวลาที่ถูกจองใช้ได้", { skip }, async () => {
  assert.equal((await get("/book", cookieA)).status, 200);
  const room = await prisma.room.findFirstOrThrow();
  const r = await get(`/api/availability?date=${day}&roomId=${room.id}`, cookieA);
  assert.equal(r.status, 200);
  assert.equal(((await r.json()) as unknown[]).length, 2);
});
