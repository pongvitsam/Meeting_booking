export const CHIP = [
  "bg-indigo-100 text-indigo-800 hover:bg-indigo-200",
  "bg-emerald-100 text-emerald-800 hover:bg-emerald-200",
  "bg-amber-100 text-amber-800 hover:bg-amber-200",
  "bg-rose-100 text-rose-800 hover:bg-rose-200",
  "bg-sky-100 text-sky-800 hover:bg-sky-200",
  "bg-violet-100 text-violet-800 hover:bg-violet-200",
  "bg-teal-100 text-teal-800 hover:bg-teal-200",
  "bg-orange-100 text-orange-800 hover:bg-orange-200",
  "bg-fuchsia-100 text-fuchsia-800 hover:bg-fuchsia-200",
  "bg-lime-100 text-lime-800 hover:bg-lime-200",
  "bg-cyan-100 text-cyan-800 hover:bg-cyan-200",
  "bg-pink-100 text-pink-800 hover:bg-pink-200",
];
export const CHIP_NONE = "bg-slate-100 text-slate-700 hover:bg-slate-200";

export const BLOCK = [
  "border-indigo-300 bg-indigo-100 text-indigo-900",
  "border-emerald-300 bg-emerald-100 text-emerald-900",
  "border-amber-300 bg-amber-100 text-amber-900",
  "border-rose-300 bg-rose-100 text-rose-900",
  "border-sky-300 bg-sky-100 text-sky-900",
  "border-violet-300 bg-violet-100 text-violet-900",
  "border-teal-300 bg-teal-100 text-teal-900",
  "border-orange-300 bg-orange-100 text-orange-900",
  "border-fuchsia-300 bg-fuchsia-100 text-fuchsia-900",
  "border-lime-300 bg-lime-100 text-lime-900",
  "border-cyan-300 bg-cyan-100 text-cyan-900",
  "border-pink-300 bg-pink-100 text-pink-900",
];
export const BLOCK_NONE = "border-slate-300 bg-slate-100 text-slate-800";

export const DOT = [
  "bg-indigo-400",
  "bg-emerald-400",
  "bg-amber-400",
  "bg-rose-400",
  "bg-sky-400",
  "bg-violet-400",
  "bg-teal-400",
  "bg-orange-400",
  "bg-fuchsia-400",
  "bg-lime-400",
  "bg-cyan-400",
  "bg-pink-400",
];
export const DOT_NONE = "bg-slate-300";

// สีของกอง: จัดตามลำดับ id ของกอง (ลำดับที่สร้าง) จึงไม่เปลี่ยนเมื่อเปลี่ยนชื่อกอง และกองที่ต่างกันได้สีต่างกันตราบที่ไม่เกิน 12 กอง
// คืน map ชื่อกอง -> ลำดับสี  การจองที่ไม่มีชื่อกอง/ไม่ตรงกับกองใดใช้ -1 (สีเทา)
export function divisionColorMap(divisions: { id: number; name: string }[]): Record<string, number> {
  const map: Record<string, number> = {};
  [...divisions].sort((a, b) => a.id - b.id).forEach((d, i) => {
    map[d.name] = i % CHIP.length;
  });
  return map;
}

export function colorIndexOf(map: Record<string, number>, divisionName: string): number {
  return Object.hasOwn(map, divisionName) ? map[divisionName] : -1;
}

export const chipClass = (i: number) => (i >= 0 ? CHIP[i % CHIP.length] : CHIP_NONE);
export const blockClass = (i: number) => (i >= 0 ? BLOCK[i % BLOCK.length] : BLOCK_NONE);
export const dotClass = (i: number) => (i >= 0 ? DOT[i % DOT.length] : DOT_NONE);
