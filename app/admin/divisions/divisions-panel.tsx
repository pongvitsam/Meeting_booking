"use client";

import { useActionState, useState } from "react";
import {
  addDivisionAction,
  deleteDivisionAction,
  renameDivisionAction,
  resetDivisionPasswordAction,
  type FormState,
} from "@/lib/actions";

type Division = { id: number; name: string; bookings: number; password: string | null };

function AddForm() {
  const [state, action, pending] = useActionState(addDivisionAction, undefined);
  const [show, setShow] = useState(false);
  return (
    // ช่องกรอกไม่ควบคุมด้วย state: React ล้างช่องให้เองหลังส่ง (เพิ่มสำเร็จแล้วพร้อมเพิ่มกองถัดไป)
    <form action={action} className="card space-y-4 p-5">
      <h2 className="font-semibold">เพิ่มกองใหม่</h2>
      {state?.error && <p className="alert-err">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">ชื่อกอง</span>
          <input name="name" defaultValue={state?.values?.name} required maxLength={100} placeholder="เช่น กองบัญชี" className="input" />
        </label>
        <label className="block">
          <span className="field-label">รหัสผ่านของกอง</span>
          <div className="flex gap-2">
            <input
              name="password"
              defaultValue={state?.values?.password}
              type={show ? "text" : "password"}
              required
              minLength={4}
              maxLength={100}
              autoComplete="new-password"
              className="input"
            />
            <button type="button" className="btn-secondary !px-3" onClick={() => setShow((v) => !v)}>
              {show ? "ซ่อน" : "แสดง"}
            </button>
          </div>
        </label>
      </div>
      <button disabled={pending} className="btn-primary">{pending ? "กำลังเพิ่ม…" : "+ เพิ่มกอง"}</button>
      <p className="text-xs text-slate-400">รหัสผ่านเก็บแบบเข้ารหัส แอดมินดูได้ที่รายการกองด้านล่าง</p>
    </form>
  );
}

function PasswordView({ password }: { password: string | null }) {
  const [show, setShow] = useState(false);
  if (password === null) {
    return <p className="mt-1 text-xs text-amber-700">ยังไม่ทราบรหัสผ่าน (กองเก่า) กด เปลี่ยนรหัสผ่าน เพื่อตั้งใหม่แล้วจะดูได้</p>;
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

function Row({ d }: { d: Division }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resetDivisionPasswordAction, undefined);
  const [renameState, renameAction, renamePending] = useActionState<FormState, FormData>(renameDivisionAction, undefined);
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{d.name}</p>
          <p className="text-xs text-slate-500">การจองทั้งหมด {d.bookings} รายการ</p>
          <PasswordView password={d.password} />
        </div>
        <button type="button" className="btn-secondary" onClick={() => setRenaming((v) => !v)}>แก้ไขชื่อ</button>
        <button type="button" className="btn-secondary" onClick={() => setOpen((v) => !v)}>เปลี่ยนรหัสผ่าน</button>
        {confirmDelete ? (
          <form action={deleteDivisionAction} className="flex items-center gap-2">
            <input type="hidden" name="id" value={d.id} />
            <span className="text-sm text-red-700">ลบกองนี้?</span>
            <button className="btn-danger">ยืนยันลบ</button>
            <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(false)}>ไม่ลบ</button>
          </form>
        ) : (
          <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>ลบกอง</button>
        )}
      </div>
      {confirmDelete && d.bookings > 0 && (
        <p className="text-xs text-amber-700">
          การจองเดิมของกองนี้ยังอยู่ แต่จะเหลือแอดมินเท่านั้นที่แก้ไข/ยกเลิกได้ และผู้ใช้ของกองนี้จะ login ไม่ได้อีก
        </p>
      )}
      {renaming && (
        <form action={renameAction} className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
          <input type="hidden" name="id" value={d.id} />
          <label className="block">
            <span className="field-label">ชื่อกองใหม่</span>
            <input name="name" defaultValue={d.name} required maxLength={100} autoComplete="off" className="input" />
          </label>
          <button disabled={renamePending} className="btn-primary">บันทึก</button>
          <p className="basis-full text-xs text-slate-500">
            การจองเดิมของกองนี้จะแสดงชื่อใหม่ด้วย ไม่ต้อง login ใหม่ ส่วนประวัติการจอง/แก้ไขเก่าคงชื่อเดิมไว้
          </p>
          {renameState?.error && <p className="alert-err basis-full">{renameState.error}</p>}
          {renameState?.ok && <p className="alert-ok basis-full">{renameState.ok}</p>}
        </form>
      )}
      {open && (
        <form action={action} className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
          <input type="hidden" name="id" value={d.id} />
          <label className="block">
            <span className="field-label">รหัสผ่านใหม่</span>
            <input name="password" type="text" required minLength={4} maxLength={100} autoComplete="off" className="input" />
          </label>
          <button disabled={pending} className="btn-primary">บันทึก</button>
          <p className="basis-full text-xs text-slate-500">ทุกเครื่องของกองนี้ที่ login ค้างไว้จะถูกให้ login ใหม่</p>
          {state?.error && <p className="alert-err basis-full">{state.error}</p>}
          {state?.ok && <p className="alert-ok basis-full">{state.ok}</p>}
        </form>
      )}
    </li>
  );
}

export default function DivisionsPanel({ divisions }: { divisions: Division[] }) {
  return (
    <>
      <AddForm />
      <div className="card overflow-hidden">
        <h2 className="border-b border-slate-100 px-5 py-3 font-semibold">กองทั้งหมด ({divisions.length})</h2>
        {divisions.length === 0 ? (
          <p className="p-8 text-center text-slate-500">ยังไม่มีกอง เพิ่มกองด้านบนเพื่อให้ผู้ใช้เข้าสู่ระบบได้</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {divisions.map((d) => (
              <Row key={d.id} d={d} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
