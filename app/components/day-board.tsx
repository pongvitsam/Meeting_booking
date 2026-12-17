"use client";

import { useState, type ReactNode } from "react";
import { blockClass } from "@/lib/colors";
import DayBlocks, { type DayBlock } from "./day-blocks";

// ตารางรายวัน + แถบสีรายการจองทั้งหมดของวัน
// กดสีใด = แสดงเฉพาะการจองนั้น (กดซ้ำ/กด "ทั้งวัน" = แสดงทั้งหมด)
export default function DayBoard({
  blocks,
  height,
  children,
}: {
  blocks: DayBlock[];
  height: number;
  children: ReactNode; // แถวเวลา + เส้นเวลาปัจจุบัน (เรนเดอร์ฝั่งเซิร์ฟเวอร์)
}) {
  const [filterId, setFilterId] = useState<number | null>(null);
  const active = blocks.some((b) => b.booking.id === filterId) ? filterId : null;
  const shown = active === null ? blocks : blocks.filter((b) => b.booking.id === active);

  return (
    <>
      {blocks.length > 0 && (
        <div className="border-b px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-slate-700">การจองวันนี้ {blocks.length} รายการ</span>
            <button
              type="button"
              onClick={() => setFilterId(null)}
              aria-pressed={active === null}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                active === null ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              ทั้งวัน
            </button>
          </div>
          <div className="flex flex-col gap-1.5">
            {blocks.map(({ booking: b }) => {
              const on = active === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setFilterId(on ? null : b.id)}
                  aria-pressed={on}
                  className={`flex items-center gap-3 rounded-lg border-l-4 px-3 py-1.5 text-left text-sm transition ${blockClass(b.colorIdx)} ${
                    on ? "ring-2 ring-slate-700" : active !== null ? "opacity-50 hover:opacity-90" : "hover:brightness-95"
                  }`}
                >
                  <span className="shrink-0 font-bold tabular-nums">
                    {b.start}–{b.end}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <b>{b.title}</b>
                    <span className="opacity-80">
                      {" · "}
                      {b.bookerName}
                      {b.divisionName ? ` · ${b.divisionName}` : ""}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="relative" style={{ height }}>
        {children}
        <DayBlocks blocks={shown} />
      </div>
    </>
  );
}
