"use client";

import { startTransition, useActionState, useState } from "react";
import { cleanupAction } from "@/lib/actions";

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

type Mode = "month" | "year" | "upto";

export default function CleanupForm({ years, thisMonth }: { years: number[]; thisMonth: string }) {
  const [state, action, pending] = useActionState(cleanupAction, undefined);
  const [mode, setMode] = useState<Mode>("month");
  const [year, setYear] = useState(String(years[years.length - 1] ?? years[0]));
  const [mm, setMm] = useState(thisMonth.slice(5, 7));
  const [my, setMy] = useState(thisMonth.slice(0, 4));
  const [confirm, setConfirm] = useState("");

  const modes: { v: Mode; title: string; desc: string }[] = [
    { v: "month", title: "ลบทีละเดือน", desc: "เลือกเดือนและปีที่ต้องการลบ" },
    { v: "year", title: "ลบทั้งปี", desc: "ลบทุกเดือนของปีที่เลือก" },
    { v: "upto", title: "ลบย้อนหลังทั้งหมดถึงปีที่เลือก", desc: "ลบปีที่เลือกและทุกปีก่อนหน้านั้น" },
  ];

  return (
    // ส่งฟอร์มเองแทน <form action> เพราะ React จะรีเซ็ตฟอร์มหลัง action ทำงาน ทำให้ช่องเลือกเดือน/ปีเด้งกลับ
    // ไปค่าแรก ทั้งที่ค่าที่ใช้จริง (state) ยังเป็นเดือนเดิม: หน้าจอบอกเดือนหนึ่งแต่ลบอีกเดือน (อันตราย)
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
        // ล้างช่องยืนยันทุกครั้งที่ส่ง (FormData ถูกอ่านก่อนแล้ว) กันกดลบซ้ำโดยไม่ตั้งใจ
        setConfirm("");
      }}
      className="card space-y-6 p-5 sm:p-7"
    >
      {state?.error && <p className="alert-err">{state.error}</p>}
      {state?.ok && <p className="alert-ok break-words">{state.ok}</p>}

      <fieldset className="space-y-2">
        <legend className="field-label">รูปแบบการลบ</legend>
        {modes.map((m) => (
          <label
            key={m.v}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
              mode === m.v ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            <input type="radio" name="mode" value={m.v} checked={mode === m.v} onChange={() => setMode(m.v)} className="mt-1 accent-indigo-600" />
            <span>
              <span className="block font-semibold">{m.title}</span>
              <span className="text-sm text-slate-500">{m.desc}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {mode === "month" ? (
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="field-label">เดือน</span>
            <select value={mm} onChange={(e) => setMm(e.target.value)} className="input">
              {MONTHS.map((n, i) => (
                <option key={n} value={String(i + 1).padStart(2, "0")}>{n}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">ปี (พ.ศ.)</span>
            <select value={my} onChange={(e) => setMy(e.target.value)} className="input">
              {years.map((y) => (
                <option key={y} value={y}>{y + 543}</option>
              ))}
            </select>
          </label>
          <input type="hidden" name="month" value={`${my}-${mm}`} />
        </div>
      ) : (
        <label className="block">
          <span className="field-label">{mode === "year" ? "ปี (พ.ศ.)" : "ลบถึงปี (พ.ศ.) นี้ รวมปีก่อนหน้าทั้งหมด"}</span>
          <select name="year" value={year} onChange={(e) => setYear(e.target.value)} className="input">
            {years.map((y) => (
              <option key={y} value={y}>{y + 543}</option>
            ))}
          </select>
        </label>
      )}

      <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-bold">⚠ ลบแล้วกู้คืนในระบบไม่ได้</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>ลบการจองทุกรายการ (รวมที่ยกเลิกแล้ว) และประวัติการจอง/แก้ไข/IP ของรายการเหล่านั้นถาวร</li>
          <li>ระบบสำรองฐานข้อมูลอัตโนมัติก่อนลบ หากสำรองไม่สำเร็จจะไม่ลบอะไร</li>
        </ul>
        <label className="block">
          <span className="mb-1 block font-medium">พิมพ์คำว่า ลบ เพื่อยืนยัน</span>
          <input
            name="confirm"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
            placeholder="ลบ"
            className="input max-w-40 !border-red-300"
          />
        </label>
      </div>

      <button disabled={pending || confirm.trim() !== "ลบ"} className="btn-primary !bg-red-600 hover:!bg-red-700">
        {pending ? "กำลังสำรองและลบ…" : "ลบข้อมูล"}
      </button>
    </form>
  );
}
