-- CreateTable
CREATE TABLE "divisions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "token_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "divisions_name_key" ON "divisions"("name");

-- AlterTable (ใช้ ADD COLUMN เพื่อไม่ให้ trigger กันจองซ้อนของตาราง bookings ถูกลบ)
ALTER TABLE "bookings" ADD COLUMN "division_id" INTEGER REFERENCES "divisions" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "bookings_division_id_idx" ON "bookings"("division_id");
