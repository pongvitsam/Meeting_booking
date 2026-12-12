"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { loginAction } from "@/lib/actions";

const KEY = "mb_login";

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

const noop = () => () => {};
type Saved = { who: string; username: string; password: string };
function readSaved(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export default function LoginForm({ divisions }: { divisions: { id: number; name: string }[] }) {
  // อ่านค่าที่จดจำไว้ในเครื่องนี้ (ฝั่งเซิร์ฟเวอร์ได้ null จึงไม่เกิด hydration mismatch)
  const savedRaw = useSyncExternalStore(noop, readSaved, () => null);
  const saved: Saved | null = (() => {
    try {
      const v = JSON.parse(savedRaw ?? "null") as Partial<Record<keyof Saved, unknown>> | null;
      return v && typeof v.who === "string" && typeof v.password === "string"
        ? { who: v.who, username: typeof v.username === "string" ? v.username : "", password: v.password }
        : null;
    } catch {
      return null;
    }
  })();
  return <LoginFields key={saved ? "saved" : "blank"} divisions={divisions} saved={saved} />;
}

function LoginFields({
  divisions,
  saved,
}: {
  divisions: { id: number; name: string }[];
  saved: Saved | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const [who, setWho] = useState(saved?.who ?? "");
  const [username, setUsername] = useState(saved?.username ?? "");
  const [password, setPassword] = useState(saved?.password ?? "");
  const [remember, setRemember] = useState(saved !== null);
  const [show, setShow] = useState(false);
  const isAdminLogin = who === "admin";

  // จดจำ (หรือล้าง) รหัสผ่านในเครื่องเฉพาะเมื่อ login สำเร็จ (รหัสผิดจะไม่ถูกเก็บ)
  function persist() {
    try {
      if (remember) localStorage.setItem(KEY, JSON.stringify({ who, username, password }));
      else localStorage.removeItem(KEY);
    } catch {}
  }

  return (
    // ส่งฟอร์มเองแทน <form action> เพราะ React จะรีเซ็ตฟอร์มหลัง action ทำงาน ทำให้ช่องเลือกกอง (select)
    // เด้งไปเป็นกองแรกในรายการเมื่อรหัสผิด (เคยเกิดบัก: เลือกแอดมินแล้วรหัสผิด กลับกลายเป็นกองอื่น)
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const res = await loginAction(undefined, fd);
          if (res?.error) {
            setError(res.error);
            return;
          }
          persist(); // ต้องทำทันทีที่ได้ผลลัพธ์ เพราะ cookie ใหม่ทำให้หน้านี้ถูกพาไปหน้าแรก (คอมโพเนนต์ถูกถอดออก)
          router.replace("/");
        });
      }}
      className="space-y-5"
    >
      {error && <p className="alert-err">{error}</p>}

      <label className="block">
        <span className="field-label">กอง / ผู้ใช้</span>
        <select name="who" value={who} onChange={(e) => setWho(e.target.value)} required className="input">
          <option value="" disabled>— เลือกกอง —</option>
          {divisions.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
          <option value="admin">🔑 ผู้ดูแลระบบ (แอดมิน)</option>
        </select>
        {divisions.length === 0 && (
          <span className="mt-1.5 block text-xs text-amber-700">ยังไม่มีกองในระบบ ให้แอดมินเข้าสู่ระบบแล้วเพิ่มกองก่อน</span>
        )}
      </label>

      {isAdminLogin && (
        <label className="block">
          <span className="field-label">ชื่อผู้ใช้แอดมิน</span>
          <input
            name="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoComplete="username"
            placeholder="ชื่อผู้ใช้แอดมิน"
            className="input"
          />
        </label>
      )}

      <label className="block">
        <span className="field-label">รหัสผ่าน</span>
        <div className="relative">
          <input
            name="password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            placeholder="รหัสผ่าน"
            className="input !pr-12"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-slate-400 transition hover:text-indigo-600"
          >
            <EyeIcon off={show} />
          </button>
        </div>
      </label>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-600 select-none">
        <input
          type="checkbox"
          name="remember"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
        />
        จดจำรหัสผ่านไว้ในเครื่องนี้
      </label>
      {remember && (
        <p className="-mt-2 text-xs text-slate-400">
          รหัสผ่านจะถูกเก็บในเบราว์เซอร์เครื่องนี้ และอยู่ในระบบนานถึง 1 ปี ไม่ควรเลือกบนเครื่องสาธารณะ
        </p>
      )}

      <button disabled={pending || !who} className="btn-primary w-full py-3 text-base">
        {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
      </button>
    </form>
  );
}
