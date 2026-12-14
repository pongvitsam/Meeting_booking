// ตั้งรหัสผ่านแอดมินใหม่โดยตรงในฐานข้อมูล (ใช้เมื่อแอดมินทุกคนลืมรหัส) ถ้ายังไม่มีชื่อผู้ใช้นี้จะสร้างให้
// ใช้ผ่าน reset-admin.ps1 (โหลด .env และสำรองฐานข้อมูลให้ก่อน) รับค่าทาง env: RESET_ADMIN_USER, RESET_ADMIN_PASSWORD
// ต้องมี DATABASE_URL และ SESSION_SECRET (เหมือนที่เว็บใช้) เพื่อให้รหัสที่เข้ารหัสไว้ให้แอดมินดูถอดได้ตามปกติ
// รูปแบบการเก็บต้องตรงกับ lib/password.ts และ lib/secret-box.ts
const { createCipheriv, createHash, randomBytes, scryptSync } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");

const username = (process.env.RESET_ADMIN_USER || "admin").trim();
const password = process.env.RESET_ADMIN_PASSWORD || "";
const secret = process.env.SESSION_SECRET || "";

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

if (!/^[A-Za-z0-9._-]{2,50}$/.test(username)) fail("ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ความยาว 2-50 ตัวอักษร");
if (password.length < 4 || password.length > 100) fail("รหัสผ่านต้องยาว 4-100 ตัวอักษร");
if (secret.length < 32) fail("SESSION_SECRET ต้องยาวอย่างน้อย 32 ตัวอักษร (ตรวจไฟล์ .env)");

function hashPassword(pw) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(pw, salt, 32).toString("hex")}`;
}

function encryptSecret(plain) {
  const key = createHash("sha256").update("division-password:").update(Buffer.from(secret, "utf8")).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv.toString("hex"), cipher.getAuthTag().toString("hex"), enc.toString("hex")].join(":");
}

(async () => {
  const prisma = new PrismaClient();
  try {
    const data = { passwordHash: hashPassword(password), passwordEnc: encryptSecret(password) };
    const existing = await prisma.admin.findUnique({ where: { username } });
    if (existing) {
      // tokenVersion เพิ่มขึ้น: session เดิมของแอดมินคนนี้ทุกเครื่องใช้ไม่ได้ ต้อง login ใหม่
      await prisma.admin.update({ where: { id: existing.id }, data: { ...data, tokenVersion: { increment: 1 } } });
      console.log(`ตั้งรหัสผ่านใหม่ให้แอดมิน "${username}" แล้ว`);
    } else {
      await prisma.admin.create({ data: { username, ...data } });
      console.log(`สร้างแอดมิน "${username}" ใหม่แล้ว`);
    }
  } finally {
    await prisma.$disconnect();
  }
})().catch((e) => fail("ล้มเหลว: " + (e && e.message ? e.message : e)));
