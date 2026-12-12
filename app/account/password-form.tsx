"use client";

import { useActionState } from "react";
import { changeOwnPasswordAction } from "@/lib/actions";

export default function PasswordForm() {
  const [state, action, pending] = useActionState(changeOwnPasswordAction, undefined);
  return (
    <form action={action} className="card space-y-4 p-5">
      {state?.error && <p className="alert-err">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <label className="block">
        <span className="field-label">รหัสผ่านปัจจุบัน</span>
        <input name="current" type="password" required autoComplete="current-password" className="input" />
      </label>
      <label className="block">
        <span className="field-label">รหัสผ่านใหม่</span>
        <input name="password" type="password" required minLength={4} maxLength={100} autoComplete="new-password" className="input" />
      </label>
      <label className="block">
        <span className="field-label">ยืนยันรหัสผ่านใหม่</span>
        <input name="confirm" type="password" required minLength={4} maxLength={100} autoComplete="new-password" className="input" />
      </label>
      <button disabled={pending} className="btn-primary">{pending ? "กำลังบันทึก…" : "เปลี่ยนรหัสผ่าน"}</button>
      <p className="text-xs text-slate-400">แอดมินสามารถดูรหัสผ่านของกองได้</p>
    </form>
  );
}
