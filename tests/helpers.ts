// ตัวช่วยของชุดทดสอบ: สร้างฐานข้อมูลชั่วคราว (apply migration ทั้งหมด) ไม่แตะฐานข้อมูลจริง
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const TEST_SECRET = "test-session-secret-test-session-secret-0123456789";

export function createTestDb() {
  const dir = mkdtempSync(join(tmpdir(), "mb-test-"));
  const url = `file:${join(dir, "test.db").replace(/\\/g, "/")}?connection_limit=1`;
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "prisma/schema.prisma"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
  return { url, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
