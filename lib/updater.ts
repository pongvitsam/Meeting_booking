import "server-only";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";

// โฟลเดอร์ติดตั้ง (C:\MeetingBooking) = โฟลเดอร์แม่ของ app ที่เว็บรันอยู่
const ROOT = process.env.UPDATE_ROOT ?? path.resolve(process.cwd(), "..");
const REPO = process.env.UPDATE_REPO ?? "pongvitsam/Meeting_booking";
const TASK = "MeetingBooking-Update";
const PS = `${process.env.SystemRoot ?? "C:\\Windows"}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;

export type UpdateStatus = {
  supported: boolean; // มี Scheduled Task สำหรับอัปเดตบนเครื่องนี้หรือไม่ (เฉพาะที่ติดตั้งด้วย install.ps1)
  running: boolean;
  current: string;
  latest: string | null;
  hasUpdate: boolean;
  latestError: string | null;
  log: string[];
};

function run(args: string[], timeoutMs = 15000): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    execFile(PS, ["-NoProfile", "-NonInteractive", "-Command", ...args], { timeout: timeoutMs, windowsHide: true }, (err, stdout) =>
      resolve({ ok: !err, out: String(stdout ?? "").trim() }),
    );
  });
}

// สถานะ task: "Running" | "Ready" | "Disabled" | null (ไม่มี task)
async function taskState(): Promise<string | null> {
  if (process.platform !== "win32") return null;
  const r = await run([`(Get-ScheduledTask -TaskName '${TASK}' -ErrorAction Stop).State`]);
  return r.ok && r.out ? r.out : null;
}

function isNewer(latest: string, current: string): boolean {
  const a = latest.split(".").map((n) => parseInt(n, 10) || 0);
  const b = current.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return false;
}

async function fetchLatest(): Promise<{ version: string | null; error: string | null }> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { "User-Agent": "meeting-booking-updater", Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.status === 404) return { version: null, error: "ยังไม่มี Release บน GitHub" };
    if (!res.ok) return { version: null, error: `GitHub ตอบ ${res.status}` };
    const j = (await res.json()) as { tag_name?: string };
    return { version: (j.tag_name ?? "").replace(/^v/, "") || null, error: null };
  } catch {
    return { version: null, error: "เชื่อมต่อ GitHub ไม่ได้" };
  }
}

async function readLog(lines = 25): Promise<string[]> {
  try {
    const text = await readFile(path.join(ROOT, "logs", "update.log"), "utf8");
    return text.replace(/\uFEFF/g, "").split(/\r?\n/).filter(Boolean).slice(-lines);
  } catch {
    return [];
  }
}

export async function getUpdateStatus(checkGithub = true): Promise<UpdateStatus> {
  const current = process.env.APP_VERSION ?? "dev";
  const [state, latest, log] = await Promise.all([
    taskState(),
    checkGithub ? fetchLatest() : Promise.resolve({ version: null, error: null }),
    readLog(),
  ]);
  return {
    supported: state !== null,
    running: state === "Running",
    current,
    latest: latest.version,
    hasUpdate: latest.version ? isNewer(latest.version, current) : false,
    latestError: latest.error,
    log,
  };
}

// สั่ง Scheduled Task ให้รัน update.ps1 (รันด้วย SYSTEM แยกจากโปรเซสเว็บ จึงไม่ถูกหยุดไปด้วยตอนเว็บรีสตาร์ท)
export async function startUpdate(): Promise<{ ok: boolean; message: string }> {
  const state = await taskState();
  if (state === null) return { ok: false, message: "เครื่องนี้ยังไม่ได้ตั้งค่าระบบอัปเดต (ต้องติดตั้งด้วย install.bat เวอร์ชันล่าสุด)" };
  if (state === "Running") return { ok: false, message: "กำลังอัปเดตอยู่แล้ว" };
  const r = await run([`Start-ScheduledTask -TaskName '${TASK}' -ErrorAction Stop`]);
  return r.ok ? { ok: true, message: "เริ่มอัปเดตแล้ว" } : { ok: false, message: "สั่งเริ่มอัปเดตไม่สำเร็จ" };
}
