"use client";

import { useActionState, useState } from "react";
import {
  addAdminAction,
  deleteAdminAction,
  resetAdminPasswordAction,
  type FormState,
} from "@/lib/actions";
import PasswordInput from "../../components/password-input";

type Admin = { id: number; username: string; createdAt: string; password: string | null };

function AddForm() {
  const [state, action, pending] = useActionState(addAdminAction, undefined);
  return (
    // ช่องกรอกไม่ควบคุมด้วย state: React ล้างช่องให้เองหลังส่ง (เพิ่มสำเร็จแล้วพร้อมเพิ่มคนถัดไป)
    <form action={action} className="card space-y-4 p-5">
      <h2 className="font-semibold">เพิ่มแอดมินใหม่</h2>
      {state?.error && <p className="alert-err">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">ชื่อผู้ใช้</span>
          <input name="username" defaultValue={state?.values?.username} required maxLength={50} placeholder="เช่น somchai" autoComplete="off" className="input" />
        </label>
        <label className="block">
          <span className="field-label">รหัสผ่าน</span>
          <PasswordInput name="password" defaultValue={state?.values?.password} required minLength={4} maxLength={100} autoComplete="new-password" />
        </label>
      </div>
      <button disabled={pending} className="btn-primary">{pending ? "กำลังเพิ่ม…" : "+ เพิ่มแอดมิน"}</button>
      <p className="text-xs text-slate-400">ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - และต้องไม่ซ้ำกับแอดมินคนอื่น</p>
    </form>
  );
}

function PasswordView({ password }: { password: string | null }) {
  const [show, setShow] = useState(false);
  if (password === null) {
    return <p className="mt-1 text-xs text-amber-700">ยังไม่ทราบรหัสผ่าน กด เปลี่ยนรหัสผ่าน เพื่อตั้งใหม่แล้วจะดูได้</p>;
  }
  return (
    <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
      <span>รหัสผ่าน:</span>
      <code className="rounded bg-slate-100 px-2 py-0.5">{show ? password : "••••••"}</code>
      <button type="button" className="text-xs font-medium text-indigo-600 underline" onClick={() => setShow((v) => !v)}>
        {show ? "ซ่อน" : "แสดง"}
      </button>
    </p>
  );
}

function Row({ a, isSelf, canDelete }: { a: Admin; isSelf: boolean; canDelete: boolean }) {
  const [resetState, resetAction, resetPending] = useActionState<FormState, FormData>(resetAdminPasswordAction, undefined);
  const [delState, delAction, delPending] = useActionState<FormState, FormData>(deleteAdminAction, undefined);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {a.username} {isSelf && <span className="text-xs font-normal text-indigo-600">(คุณ)</span>}
          </p>
          <p className="text-xs text-slate-500">เพิ่มเมื่อ {new Date(a.createdAt).toLocaleDateString("th-TH")}</p>
          <PasswordView password={a.password} />
        </div>
        <button type="button" className="btn-secondary" onClick={() => setOpen((v) => !v)}>เปลี่ยนรหัสผ่าน</button>
        {!isSelf && canDelete &&
          (confirmDelete ? (
            <form action={delAction} className="flex items-center gap-2">
              <input type="hidden" name="id" value={a.id} />
              <span className="text-sm text-red-700">ลบแอดมินนี้?</span>
              <button disabled={delPending} className="btn-danger">ยืนยันลบ</button>
              <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(false)}>ไม่ลบ</button>
            </form>
          ) : (
            <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>ลบ</button>
          ))}
      </div>
      {delState?.error && <p className="alert-err">{delState.error}</p>}
      {open && (
        <form action={resetAction} className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
          <input type="hidden" name="id" value={a.id} />
          <label className="block">
            <span className="field-label">รหัสผ่านใหม่</span>
            <PasswordInput name="password" required minLength={4} maxLength={100} autoComplete="new-password" />
          </label>
          <button disabled={resetPending} className="btn-primary">บันทึก</button>
          <p className="basis-full text-xs text-slate-500">
            {isSelf
              ? "เปลี่ยนรหัสของตัวเองแล้วจะถูกออกจากระบบ ต้อง login ใหม่ด้วยรหัสใหม่"
              : "session ของแอดมินคนนี้ทุกเครื่องจะถูกให้ login ใหม่"}
          </p>
          {resetState?.error && <p className="alert-err basis-full">{resetState.error}</p>}
          {resetState?.ok && <p className="alert-ok basis-full">{resetState.ok}</p>}
        </form>
      )}
    </li>
  );
}

export default function AdminsPanel({ selfId, admins }: { selfId: number; admins: Admin[] }) {
  return (
    <>
      <AddForm />
      <div className="card overflow-hidden">
        <h2 className="border-b border-slate-100 px-5 py-3 font-semibold">แอดมินทั้งหมด ({admins.length})</h2>
        <ul className="divide-y divide-slate-100">
          {admins.map((a) => (
            <Row key={a.id} a={a} isSelf={a.id === selfId} canDelete={admins.length > 1} />
          ))}
        </ul>
      </div>
    </>
  );
}
