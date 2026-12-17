import "server-only";
import { execFile } from "node:child_process";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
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
  // ความคืบหน้าจาก update.ps1 (percent -1 = ล้มเหลว, step "__start" = สั่งแล้วแต่สคริปต์ยังไม่รายงาน เช่นสคริปต์เวอร์ชันเก่า)
  progress: { percent: number; step: string } | null;
  versions: string[]; // เวอร์ชันที่มี Release บน GitHub (ใหม่ → เก่า) ใช้เลือกติดตั้ง/ย้อนกลับ
  pinned: string | null; // เวอร์ชันที่ตรึงไว้ (อัปเดตอัตโนมัติรายคืนจะข้าม) null = ไม่ตรึง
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

// เรียก GitHub ครั้งเดียวต่อรอบ และจำผลไว้ 5 นาที: ไม่ใส่ token จะถูกจำกัด 60 ครั้ง/ชั่วโมง/IP (เครื่องในออฟฟิศที่ใช้ IP ร่วมกันเต็มง่าย → 403)
// ถ้าเรียกไม่ได้แต่เคยได้ผลมาก่อน ใช้ผลเดิมแทน; มีไฟล์ update.token (token แบบอ่านอย่างเดียว) จะแนบไปด้วย ได้โควตา 5,000 ครั้ง/ชั่วโมง
type Releases = { versions: string[]; latest: string | null; error: string | null };
let relCache: { at: number; data: Releases } | null = null;
const REL_TTL = 5 * 60 * 1000;

async function fetchReleases(): Promise<Releases> {
  if (relCache && Date.now() - relCache.at < REL_TTL) return relCache.data;
  // เรียก API ไม่ได้ (เช่นโดนจำกัดโควตา): ถามหน้า /releases/latest ของ github.com แทน (ไม่นับโควตา API) แล้วรวมกับผลเดิม
  // ถ้าได้เวอร์ชันล่าสุดจากทางนี้ ไม่แสดง error เพราะข้อมูลล่าสุดถูกต้องแล้ว
  const fail = async (error: string): Promise<Releases> => {
    const base: Releases = relCache ? relCache.data : { versions: [], latest: null, error: null };
    try {
      const res = await fetch(`https://github.com/${REPO}/releases/latest`, {
        method: "HEAD",
        redirect: "manual",
        headers: { "User-Agent": "meeting-booking-updater" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      const v = /\/tag\/v?(\d+\.\d+\.\d+)$/.exec(res.headers.get("location") ?? "")?.[1];
      if (v) {
        const data: Releases = { versions: base.versions.includes(v) ? base.versions : [v, ...base.versions], latest: v, error: null };
        relCache = { at: Date.now(), data };
        return data;
      }
    } catch {}
    return { ...base, error: relCache ? `${error} (แสดงข้อมูลที่จำไว้ ซึ่งอาจไม่ใช่ล่าสุด)` : error };
  };
  try {
    const headers: Record<string, string> = { "User-Agent": "meeting-booking-updater", Accept: "application/vnd.github+json" };
    const token = (await readFile(path.join(ROOT, "update.token"), "utf8").catch(() => "")).replace(/\uFEFF/g, "").trim();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {
      headers,
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.status === 404) return { versions: [], latest: null, error: "ยังไม่มี Release บน GitHub" };
    if (res.status === 403 || res.status === 429)
      return await fail(`GitHub ตอบ ${res.status} (เรียกถี่เกินโควตา ลองใหม่ภายใน 1 ชั่วโมง หรือใส่ token ในไฟล์ update.token)`);
    if (!res.ok) return await fail(`GitHub ตอบ ${res.status}`);
    const list = (await res.json()) as { tag_name?: string; draft?: boolean; prerelease?: boolean; assets?: { name?: string }[] }[];
    const ok = list
      .filter((r) => !r.draft && r.assets?.some((a) => a.name === "release.zip"))
      .map((r) => ({ v: (r.tag_name ?? "").replace(/^v/, ""), pre: !!r.prerelease }))
      .filter((r) => /^\d+\.\d+\.\d+$/.test(r.v));
    const data: Releases = { versions: ok.map((r) => r.v), latest: ok.find((r) => !r.pre)?.v ?? null, error: null };
    relCache = { at: Date.now(), data };
    return data;
  } catch {
    return await fail("เชื่อมต่อ GitHub ไม่ได้");
  }
}

async function fetchLatest(): Promise<{ version: string | null; error: string | null }> {
  const r = await fetchReleases();
  return { version: r.latest, error: r.error };
}

async function fetchVersions(): Promise<string[]> {
  return (await fetchReleases()).versions;
}

async function readPin(): Promise<string | null> {
  try {
    const v = (await readFile(path.join(ROOT, "update-pin.txt"), "utf8")).replace(/\uFEFF/g, "").trim();
    return v || null;
  } catch {
    return null;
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

const progressPath = () => path.join(ROOT, "logs", "update-progress.json");

async function readProgress(): Promise<UpdateStatus["progress"]> {
  try {
    const j = JSON.parse((await readFile(progressPath(), "utf8")).replace(/\uFEFF/g, "")) as { percent?: unknown; step?: unknown };
    return typeof j.percent === "number" ? { percent: j.percent, step: String(j.step ?? "") } : null;
  } catch {
    return null;
  }
}

export async function getUpdateStatus(checkGithub = true): Promise<UpdateStatus> {
  const current = process.env.APP_VERSION ?? "dev";
  const [state, latest, log, progress, versions, pinned] = await Promise.all([
    taskState(),
    checkGithub ? fetchLatest() : Promise.resolve({ version: null, error: null }),
    readLog(),
    readProgress(),
    checkGithub ? fetchVersions() : Promise.resolve([] as string[]),
    readPin(),
  ]);
  return {
    supported: state !== null,
    running: state === "Running",
    current,
    latest: latest.version,
    hasUpdate: latest.version ? isNewer(latest.version, current) : false,
    latestError: latest.error,
    log,
    progress,
    versions,
    pinned,
  };
}

// สั่ง Scheduled Task ให้รัน update.ps1 (รันด้วย SYSTEM แยกจากโปรเซสเว็บ จึงไม่ถูกหยุดไปด้วยตอนเว็บรีสตาร์ท)
// version = เวอร์ชันที่เลือก (ติดตั้งหรือย้อนกลับ) ไม่ส่ง = ล่าสุด สคริปต์อ่านคำสั่งจาก update-request.json
export async function startUpdate(version?: string | null): Promise<{ ok: boolean; message: string }> {
  const v = version ? version.replace(/^v/, "") : null;
  if (v && !/^\d+\.\d+\.\d+$/.test(v)) return { ok: false, message: "รูปแบบเวอร์ชันไม่ถูกต้อง" };
  const state = await taskState();
  if (state === null) return { ok: false, message: "เครื่องนี้ยังไม่ได้ตั้งค่าระบบอัปเดต (ต้องติดตั้งด้วย install.bat เวอร์ชันล่าสุด)" };
  if (state === "Running") return { ok: false, message: "กำลังอัปเดตอยู่แล้ว" };
  // เลือกเวอร์ชันที่ไม่ใช่ล่าสุด = ตรึงเวอร์ชันนั้นไว้ (กันอัปเดตอัตโนมัติรายคืนดึงกลับไปล่าสุด)
  let pin = false;
  if (v) {
    const latest = await fetchLatest();
    pin = latest.version === null ? true : latest.version !== v;
  }
  const requestPath = path.join(ROOT, "update-request.json");
  try {
    await writeFile(requestPath, JSON.stringify({ version: v, pin }));
  } catch {
    return { ok: false, message: "เขียนคำสั่งอัปเดตไม่สำเร็จ" };
  }
  // รีเซ็ตแท่ง % ของรอบก่อน (สคริปต์ใหม่จะเขียนทับเอง ถ้าเป็นสคริปต์เก่าจะค้างที่ __start แล้วหน้าเว็บใช้ค่าประมาณ)
  await mkdir(path.dirname(progressPath()), { recursive: true }).catch(() => {});
  await writeFile(progressPath(), JSON.stringify({ percent: 0, step: "__start", at: new Date().toISOString() })).catch(() => {});
  const r = await run([`Start-ScheduledTask -TaskName '${TASK}' -ErrorAction Stop`]);
  if (!r.ok) {
    await unlink(requestPath).catch(() => {});
    return { ok: false, message: "สั่งเริ่มอัปเดตไม่สำเร็จ" };
  }
  return { ok: true, message: v ? `เริ่มติดตั้งเวอร์ชัน ${v} แล้ว` : "เริ่มอัปเดตแล้ว" };
}
