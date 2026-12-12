-- AlterTable: รหัสผ่านกองที่เข้ารหัสถอดได้ (ให้แอดมินดูได้) กองเก่าที่ยังว่างต้องตั้งรหัสใหม่หนึ่งครั้ง
ALTER TABLE "divisions" ADD COLUMN "password_enc" TEXT;
