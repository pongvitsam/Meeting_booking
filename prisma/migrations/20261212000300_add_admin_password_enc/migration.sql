-- AlterTable: รหัสผ่านแอดมินแบบเข้ารหัสถอดได้ (ให้แอดมินดูได้) แอดมินเดิมที่ยังว่างต้องตั้งรหัสใหม่หนึ่งครั้ง
ALTER TABLE "admins" ADD COLUMN "password_enc" TEXT;
