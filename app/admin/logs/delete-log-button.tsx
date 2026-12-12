"use client";

import { useState } from "react";
import { deleteLogAction } from "@/lib/actions";

export default function DeleteLogButton({ id }: { id: number }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" className="text-xs font-medium text-slate-400 underline hover:text-red-600" onClick={() => setConfirming(true)}>
        ลบ
      </button>
    );
  }
  return (
    <form action={deleteLogAction} className="flex flex-col items-start gap-1">
      <input type="hidden" name="id" value={id} />
      <span className="text-xs text-red-700">ลบรายการนี้ถาวร?</span>
      <span className="flex gap-1">
        <button className="btn-danger !px-2 !py-1 text-xs">ยืนยัน</button>
        <button type="button" className="btn-secondary !px-2 !py-1 text-xs" onClick={() => setConfirming(false)}>ไม่ลบ</button>
      </span>
    </form>
  );
}
