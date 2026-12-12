"use client";

import { useActionState } from "react";
import { saveNoticeAction } from "@/lib/actions";

export default function NoticeForm({ notice }: { notice: string }) {
  const [state, action, pending] = useActionState(saveNoticeAction, undefined);
  return (
    <form action={action} className="card space-y-3 p-5">
      <h2 className="font-semibold">ข้อความประกาศหน้าหลัก</h2>
      <label className="block">
        <span className="field-label">ข้อความ (เช่น เบอร์โทรติดต่อหน้าห้อง)</span>
        <textarea name="notice" defaultValue={notice} rows={2} maxLength={300} className="input" />
      </label>
      <p className="text-xs text-slate-400">แสดงในหน้า login (ก่อนเข้าสู่ระบบ) และใต้ชื่อเดือนในหน้าหลัก เว้นว่างไว้เพื่อซ่อนข้อความ</p>
      {state?.error && <p className="alert-err">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <button disabled={pending} className="btn-primary">{pending ? "กำลังบันทึก…" : "บันทึกข้อความ"}</button>
    </form>
  );
}
