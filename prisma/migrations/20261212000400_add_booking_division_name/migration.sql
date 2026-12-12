-- AlterTable (ใช้ ADD COLUMN เพื่อไม่ให้ trigger กันจองซ้อนของตาราง bookings ถูกลบ)
ALTER TABLE "bookings" ADD COLUMN "division_name" TEXT NOT NULL DEFAULT '';

-- การจองเดิมของกองที่ login: เติมชื่อกองจากกองเจ้าของการจอง (เดิมชื่อกองถูกเก็บไว้ในช่อง "แผนก")
UPDATE "bookings" SET "division_name" = (SELECT "name" FROM "divisions" WHERE "divisions"."id" = "bookings"."division_id")
WHERE "division_id" IS NOT NULL;

-- เดิมกองที่ login ถูกบังคับให้ช่อง "แผนก" = ชื่อกอง: ล้างค่านั้นออก เพื่อให้ "กอง" กับ "แผนก" แยกกันจริง
UPDATE "bookings" SET "dept" = '' WHERE "division_id" IS NOT NULL AND "dept" = "division_name";
