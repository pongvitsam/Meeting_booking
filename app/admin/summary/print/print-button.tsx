"use client";

import { useEffect } from "react";

// ปุ่มพิมพ์ / บันทึกเป็น PDF (เลือก "บันทึกเป็น PDF" ในหน้าต่างพิมพ์ของเบราว์เซอร์) เปิดหน้าต่างพิมพ์ให้เองถ้า auto
export default function PrintButton({ auto }: { auto: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [auto]);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
      <button onClick={() => window.print()} className="btn-primary">🖨 พิมพ์ / บันทึกเป็น PDF</button>
      <span className="text-sm text-slate-500">ในหน้าต่างพิมพ์ เลือกเครื่องพิมพ์เป็น “Save as PDF / บันทึกเป็น PDF”</span>
    </div>
  );
}
