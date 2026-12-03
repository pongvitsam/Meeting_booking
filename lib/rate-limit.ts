// จำกัดการเดารหัสผ่าน: ผิด 5 ครั้งจาก IP เดียวกัน ล็อก 10 นาที (เก็บในหน่วยความจำ รีสตาร์ทแล้วรีเซ็ต)
const MAX_FAILS = 5;
const LOCK_MS = 10 * 60 * 1000;
const fails = new Map<string, { n: number; until: number }>();

export function loginLocked(ip: string): boolean {
  const f = fails.get(ip);
  if (!f) return false;
  if (f.until && f.until > Date.now()) return true;
  if (f.until && f.until <= Date.now()) fails.delete(ip);
  return false;
}

export function loginFailed(ip: string) {
  const f = fails.get(ip) ?? { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= MAX_FAILS) {
    f.n = 0;
    f.until = Date.now() + LOCK_MS;
  }
  fails.set(ip, f);
  if (fails.size > 5000) fails.clear();
}

export function loginSucceeded(ip: string) {
  fails.delete(ip);
}
