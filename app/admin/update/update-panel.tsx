"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Status = {
  supported: boolean;
  running: boolean;
  current: string;
  latest: string | null;
  hasUpdate: boolean;
  latestError: string | null;
  log: string[];
  progress: { percent: number; step: string } | null;
  versions: string[];
  pinned: string | null;
};

// เทียบเวอร์ชัน x.y.z: <0 เก่ากว่า, >0 ใหม่กว่า
function cmp(a: string, b: string): number {
  const x = a.split(".").map((n) => parseInt(n, 10) || 0);
  const y = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

// phase: idle = ปกติ, starting = เพิ่งกดปุ่ม, updating = update.ps1 ทำงาน/เว็บกำลังรีสตาร์ท (fetch อาจล้มชั่วคราว)
export default function UpdatePanel() {
  const router = useRouter();
  const [st, setSt] = useState<Status | null>(null);
  const [phase, setPhase] = useState<"idle" | "starting" | "updating">("idle");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pick, setPick] = useState(""); // เวอร์ชันที่เลือกจากรายการ (ติดตั้ง/ย้อนกลับ)
  const [confirmingPick, setConfirmingPick] = useState(false);
  const fromVersion = useRef<string | null>(null);
  const sawDown = useRef(false);
  const startedAt = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [down, setDown] = useState(false); // เว็บตอบไม่ได้ชั่วคราว (กำลังรีสตาร์ท)

  const load = useCallback(async (check: boolean) => {
    try {
      const res = await fetch(`/api/admin/update${check ? "" : "?check=0"}`, { cache: "no-store" });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const s = (await res.json()) as Status;
      setSt(s);
      setDown(false);
      // เปิดหน้านี้ระหว่างที่กำลังอัปเดตอยู่ (เช่น งานตอน 03:00 หรือคนอื่นกด) ให้ติดตามสถานะต่อจนจบ
      if (s.running) {
        fromVersion.current ??= s.current;
        startedAt.current ??= Date.now();
        setPhase((p) => (p === "idle" ? "updating" : p));
      }
      return s;
    } catch {
      sawDown.current = true; // เว็บกำลังรีสตาร์ท
      setDown(true);
      return undefined;
    }
  }, [router]);

  useEffect(() => {
    // เรียกผ่าน promise (ไม่ setState ตรง ๆ ในตัว effect)
    const t = setTimeout(() => void load(true), 0);
    return () => clearTimeout(t);
  }, [load]);

  // นับเวลาที่ผ่านไป ใช้ประมาณ % เมื่อสคริปต์ยังไม่รายงานความคืบหน้า
  useEffect(() => {
    if (phase === "idle") return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - (startedAt.current ?? Date.now())) / 1000)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // ระหว่างอัปเดต เช็กสถานะทุก 3 วินาที จนกว่าเว็บกลับมาและ task จบ
  useEffect(() => {
    if (phase !== "updating") return;
    const t = setInterval(async () => {
      const s = await load(false);
      if (!s) return;
      if (!s.running) {
        setPhase("idle");
        const changed = fromVersion.current !== null && s.current !== fromVersion.current;
        if (changed) {
          setMsg({ ok: true, text: `อัปเดตสำเร็จ เวอร์ชัน ${s.current}` });
          setTimeout(() => window.location.reload(), 1500); // โหลดหน้าใหม่ให้ได้ตัวเว็บเวอร์ชันใหม่
        } else {
          setMsg({ ok: !sawDown.current, text: "จบการอัปเดตแล้ว ดูรายละเอียดใน log ด้านล่าง" });
        }
        void load(true);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [phase, load]);

  // version ไม่ส่ง = อัปเดตเป็นล่าสุด (และปลดตรึงเวอร์ชัน)
  async function start(version?: string) {
    setConfirming(false);
    setConfirmingPick(false);
    setMsg(null);
    setPhase("starting");
    fromVersion.current = st?.current ?? null;
    startedAt.current = Date.now();
    setElapsed(0);
    sawDown.current = false;
    try {
      const res = await fetch("/api/admin/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(version ? { version } : {}),
      });
      const j = (await res.json()) as { ok: boolean; message: string };
      if (!j.ok) {
        setMsg({ ok: false, text: j.message });
        setPhase("idle");
        return;
      }
      setPhase("updating");
    } catch {
      setMsg({ ok: false, text: "สั่งอัปเดตไม่สำเร็จ" });
      setPhase("idle");
    }
  }

  if (!st) return <div className="card p-5 text-sm text-slate-500">กำลังตรวจสอบเวอร์ชัน…</div>;

  const busy = phase !== "idle" || st.running;
  const others = st.versions.filter((v) => v !== st.current);

  // แท่ง %: ใช้ค่าจาก update.ps1 ถ้ามี ไม่มี (สคริปต์เก่า) ใช้ค่าประมาณจากเวลา (ราว 90 วินาที)
  const rep = st.progress;
  const reported = rep !== null && rep.step !== "__start";
  const failed = reported && rep.percent < 0;
  const percent = reported ? Math.max(0, Math.min(100, rep.percent)) : Math.min(90, Math.round((elapsed / 90) * 90));
  const stepText = reported ? rep.step : "กำลังดำเนินการ (ประมาณการ)";

  return (
    <div className="space-y-4">
      <div className="card space-y-4 p-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">เวอร์ชันที่ใช้อยู่</dt>
            <dd className="text-xl font-bold">v{st.current}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">เวอร์ชันล่าสุดบน GitHub</dt>
            <dd className="text-xl font-bold">{st.latest ? `v${st.latest}` : "—"}</dd>
            {st.latestError && <dd className="text-xs text-red-600">{st.latestError}</dd>}
          </div>
        </dl>

        {!st.supported && (
          <p className="alert-err">
            เครื่องนี้ยังไม่ได้ตั้งค่าระบบอัปเดต ให้ติดตั้งด้วย install.bat ของเวอร์ชันล่าสุดหนึ่งครั้งก่อน จึงจะใช้ปุ่มนี้ได้
          </p>
        )}
        {msg && <p className={msg.ok ? "alert-ok" : "alert-err"}>{msg.text}</p>}
        {st.supported && st.latest && !st.hasUpdate && phase === "idle" && !st.running && (
          <p className="alert-ok">ใช้เวอร์ชันล่าสุดอยู่แล้ว</p>
        )}
        {st.pinned && (
          <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
            ตรึงเวอร์ชันไว้ที่ <b>v{st.pinned}</b> จึงปิดการอัปเดตอัตโนมัติรายคืนไว้ กดปุ่ม อัปเดตเป็นเวอร์ชันล่าสุด เมื่อต้องการกลับมาอัปเดตตามปกติ
          </p>
        )}
        {busy && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            กำลังอัปเดต… เว็บจะหยุดให้บริการประมาณ 1 นาทีแล้วกลับมาเอง อย่าปิดเครื่องหรือปิดหน้านี้
          </p>
        )}
        {busy && (
          <div className="space-y-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={failed ? "font-medium text-red-700" : "text-slate-700"}>{stepText}</span>
              <span className="font-bold tabular-nums">{failed ? "ล้มเหลว" : `${percent}%`}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all duration-700 ${failed ? "bg-red-500" : "bg-gradient-to-r from-indigo-600 to-violet-600"}`}
                style={{ width: `${failed ? 100 : percent}%` }}
              />
            </div>
            {down && (
              <p className="text-xs text-slate-500">เว็บกำลังรีสตาร์ท หน้านี้จะเชื่อมต่อกลับเองเมื่อติดตั้งเสร็จ</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!confirming ? (
            <button
              className="btn-primary"
              disabled={!st.supported || busy || !st.hasUpdate}
              onClick={() => setConfirming(true)}
            >
              {st.hasUpdate && st.latest ? `อัปเดตเป็น v${st.latest}` : "อัปเดต"}
            </button>
          ) : (
            <>
              <span className="text-sm text-slate-700">เว็บจะหยุดชั่วคราว ยืนยันอัปเดต?</span>
              <button className="btn-primary" onClick={() => void start()}>ยืนยัน</button>
              <button className="btn-secondary" onClick={() => setConfirming(false)}>ยกเลิก</button>
            </>
          )}
          <button className="btn-secondary" disabled={busy} onClick={() => void load(true)}>
            ตรวจสอบอีกครั้ง
          </button>
        </div>
      </div>

      {st.supported && others.length > 0 && (
        <div className="card space-y-3 p-5">
          <div>
            <h2 className="font-semibold">ติดตั้งเวอร์ชันอื่น / ย้อนกลับเวอร์ชันก่อนหน้า</h2>
            <p className="text-sm text-slate-500">
              ใช้เมื่อเวอร์ชันใหม่มีปัญหา ระบบสำรองฐานข้อมูลก่อนทุกครั้ง และย้อนกลับให้เองถ้าติดตั้งไม่สำเร็จ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input !w-auto"
              value={pick}
              disabled={busy}
              onChange={(e) => {
                setPick(e.target.value);
                setConfirmingPick(false);
              }}
            >
              <option value="">— เลือกเวอร์ชัน —</option>
              {others.map((v) => (
                <option key={v} value={v}>
                  v{v}
                  {v === st.latest ? " (ล่าสุด)" : st.latest && v !== st.latest && cmp(v, st.current) < 0 ? " (เก่ากว่าที่ใช้อยู่)" : ""}
                </option>
              ))}
            </select>
            {!confirmingPick ? (
              <button className="btn-secondary" disabled={!pick || busy} onClick={() => setConfirmingPick(true)}>
                ติดตั้งเวอร์ชันนี้
              </button>
            ) : (
              <>
                <span className="text-sm text-slate-700">
                  {cmp(pick, st.current) < 0 ? `ย้อนกลับเป็น v${pick}` : `ติดตั้ง v${pick}`} เว็บจะหยุดชั่วคราว ยืนยัน?
                </span>
                <button className="btn-primary" onClick={() => void start(pick)}>ยืนยัน</button>
                <button className="btn-secondary" onClick={() => setConfirmingPick(false)}>ยกเลิก</button>
              </>
            )}
          </div>
          {pick && pick !== st.latest && (
            <p className="text-xs text-slate-500">
              เลือกเวอร์ชันที่ไม่ใช่ล่าสุด ระบบจะตรึงไว้ที่เวอร์ชันนั้น และไม่อัปเดตอัตโนมัติรายคืนจนกว่าจะกดอัปเดตเป็นล่าสุด
            </p>
          )}
        </div>
      )}

      <div className="card p-5">
        <h2 className="mb-2 font-semibold">บันทึกการอัปเดตล่าสุด</h2>
        {st.log.length === 0 ? (
          <p className="text-sm text-slate-500">ยังไม่มีบันทึก</p>
        ) : (
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">
            {st.log.join("\n")}
          </pre>
        )}
      </div>
    </div>
  );
}
