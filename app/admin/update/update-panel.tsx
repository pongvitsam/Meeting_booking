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
};

// phase: idle = ปกติ, starting = เพิ่งกดปุ่ม, updating = update.ps1 ทำงาน/เว็บกำลังรีสตาร์ท (fetch อาจล้มชั่วคราว)
export default function UpdatePanel() {
  const router = useRouter();
  const [st, setSt] = useState<Status | null>(null);
  const [phase, setPhase] = useState<"idle" | "starting" | "updating">("idle");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const fromVersion = useRef<string | null>(null);
  const sawDown = useRef(false);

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
      // เปิดหน้านี้ระหว่างที่กำลังอัปเดตอยู่ (เช่น งานตอน 03:00 หรือคนอื่นกด) ให้ติดตามสถานะต่อจนจบ
      if (s.running) {
        fromVersion.current ??= s.current;
        setPhase((p) => (p === "idle" ? "updating" : p));
      }
      return s;
    } catch {
      sawDown.current = true; // เว็บกำลังรีสตาร์ท
      return undefined;
    }
  }, [router]);

  useEffect(() => {
    // เรียกผ่าน promise (ไม่ setState ตรง ๆ ในตัว effect)
    const t = setTimeout(() => void load(true), 0);
    return () => clearTimeout(t);
  }, [load]);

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

  async function start() {
    setConfirming(false);
    setMsg(null);
    setPhase("starting");
    fromVersion.current = st?.current ?? null;
    sawDown.current = false;
    try {
      const res = await fetch("/api/admin/update", { method: "POST" });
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
        {busy && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            กำลังอัปเดต… เว็บจะหยุดให้บริการประมาณ 1 นาทีแล้วกลับมาเอง อย่าปิดเครื่องหรือปิดหน้านี้
          </p>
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
              <button className="btn-primary" onClick={start}>ยืนยัน</button>
              <button className="btn-secondary" onClick={() => setConfirming(false)}>ยกเลิก</button>
            </>
          )}
          <button className="btn-secondary" disabled={busy} onClick={() => void load(true)}>
            ตรวจสอบอีกครั้ง
          </button>
        </div>
      </div>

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
