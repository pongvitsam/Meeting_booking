"use client";

import Link from "next/link";
import { useState } from "react";
import { THAI_DAYS_SHORT, type GridDay } from "@/lib/thai";
import type { BookingDTO } from "@/lib/booking-dto";
import { chipClass } from "@/lib/colors";
import BookingDrawer from "./booking-drawer";

const MAX_CHIPS = 3;

export default function MonthBoard({
  weeks,
  today,
  byDay,
  canBook,
  initialId,
}: {
  weeks: GridDay[][];
  today: string;
  byDay: Record<string, BookingDTO[]>;
  canBook: boolean;
  initialId?: number;
}) {
  const all = Object.values(byDay).flat();
  const [selectedId, setSelectedId] = useState<number | null>(initialId ?? null);
  const selected = all.find((b) => b.id === selectedId) ?? null;
  const close = () => setSelectedId(null);

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row lg:gap-4">
      <div className="card flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="grid shrink-0 grid-cols-7 border-b border-slate-200 bg-slate-50">
          {THAI_DAYS_SHORT.map((d, i) => (
            <div
              key={d}
              className={`py-1.5 text-center text-xs font-semibold sm:py-2 tracking-wide sm:text-sm ${
                i === 0 ? "text-rose-500" : i === 6 ? "text-indigo-500" : "text-slate-600"
              }`}
            >
              {d}
            </div>
          ))}
        </div>

        {/* แถวสัปดาห์แบ่งความสูงที่เหลือเท่า ๆ กัน ให้ปฏิทินพอดีหน้าจอโดยไม่ต้องเลื่อน */}
        <div className="grid min-h-0 flex-1" style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
        {weeks.map((week, wi) => (
          <div key={wi} className="grid min-h-0 grid-cols-7">
            {week.map((cell) => {
              const list = byDay[cell.date] ?? [];
              const isToday = cell.date === today;
              const isPast = cell.date < today;
              return (
                <div
                  key={cell.date}
                  className={`cal-cell group relative min-h-0 overflow-hidden border-b border-r border-slate-100 p-0.5 last:border-r-0 sm:p-1.5 ${
                    cell.inMonth ? (isPast ? "bg-slate-50/70" : "bg-white") : "bg-slate-50"
                  } ${isToday ? "bg-indigo-50/50" : ""}`}
                >
                  <Link
                    href={`/day/${cell.date}`}
                    aria-label={`ดูตารางวันที่ ${cell.day}`}
                    className="absolute inset-0 transition hover:bg-indigo-50/60 focus-visible:outline-2 focus-visible:outline-indigo-400"
                  />
                  <div className="pointer-events-none relative flex items-center justify-between">
                    <span
                      className={`grid h-6 w-6 place-items-center rounded-full text-xs font-semibold sm:h-7 sm:w-7 sm:text-sm ${
                        isToday
                          ? "bg-indigo-600 text-white shadow"
                          : !cell.inMonth
                            ? "text-slate-300"
                            : isPast
                              ? "text-slate-400"
                              : cell.dow === 0
                                ? "text-rose-500"
                                : "text-slate-800"
                      }`}
                    >
                      {cell.day}
                    </span>
                    {list.length > 0 && (
                      <span className="rounded-full bg-indigo-600 px-1.5 text-[11px] font-bold leading-5 text-white sm:group-hover:hidden">
                        {list.length}
                      </span>
                    )}
                    {!isPast && canBook && (
                      <Link
                        href={`/book?date=${cell.date}`}
                        aria-label="จองวันนี้"
                        className="pointer-events-auto relative z-10 hidden h-6 w-6 place-items-center rounded-full bg-indigo-600 text-sm font-bold text-white opacity-0 shadow transition group-hover:opacity-100 focus:opacity-100 sm:grid"
                      >
                        +
                      </Link>
                    )}
                  </div>

                  <div className="pointer-events-none relative mt-0.5 hidden space-y-1 overflow-hidden sm:block">
                    {list.slice(0, MAX_CHIPS).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedId(b.id)}
                        title={`${b.start}–${b.end} ${b.title} (${b.bookerName}${b.divisionName ? ` · ${b.divisionName}` : ""})`}
                        className={`cal-chip pointer-events-auto relative z-10 w-full truncate rounded-md px-1.5 py-0.5 text-left text-xs font-medium transition ${chipClass(b.colorIdx)} ${
                          selectedId === b.id ? "ring-2 ring-indigo-500" : ""
                        }`}
                      >
                        <span className="font-bold">{b.start}</span> {b.title}
                      </button>
                    ))}
                  </div>

                </div>
              );
            })}
          </div>
        ))}
        </div>
      </div>

      <BookingDrawer booking={selected} onClose={close} inline />
    </div>
  );
}
