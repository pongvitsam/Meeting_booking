"use client";

import { useActionState } from "react";
import { changeOwnPasswordAction } from "@/lib/actions";
import PasswordInput from "../components/password-input";

export default function PasswordForm() {
  const [state, action, pending] = useActionState(changeOwnPasswordAction, undefined);
  return (
    <form action={action} className="card space-y-4 p-5">
      {state?.error && <p className="alert-err">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <label className="block">
        <span className="field-label">รหัสผ่านปัจจุบัน</span>
        <PasswordInput name="current" required autoComplete="current-password" />
      </label>
      <label className="block">
        <span className="field-label">รหัสผ่านใหม่</span>
        <PasswordInput name="password" required minLength={4} maxLength={100} autoComplete="new-password" />
      </label>
      <label className="block">
        <span className="field-label">ยืนยันรหัสผ่านใหม่</span>
        <PasswordInput name="confirm" required minLength={4} maxLength={100} autoComplete="new-password" />
      </label>
      <button disabled={pending} className="btn-primary">{pending ? "กำลังบันทึก…" : "เปลี่ยนรหัสผ่าน"}</button>
      <p className="text-xs text-slate-400">แอดมินสามารถดูรหัสผ่านของกองได้</p>
    </form>
  );
}
