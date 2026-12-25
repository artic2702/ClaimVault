-- CreateEnum
CREATE TYPE "service_type" AS ENUM ('REPAIR', 'SERVICE', 'CLAIM');

-- AlterEnum
ALTER TYPE "photo_type" ADD VALUE 'SERVICE_BILL';

-- AlterTable
ALTER TABLE "item_photos" ADD COLUMN     "service_record_id" TEXT;

-- CreateTable
CREATE TABLE "service_records" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "created_by_id" TEXT,
    "type" "service_type" NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "cost" DECIMAL(12,2),
    "centre" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_records_item_id_date_idx" ON "service_records"("item_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "item_photos_service_record_id_key" ON "item_photos"("service_record_id");

-- AddForeignKey
ALTER TABLE "service_records" ADD CONSTRAINT "service_records_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_records" ADD CONSTRAINT "service_records_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_photos" ADD CONSTRAINT "item_photos_service_record_id_fkey" FOREIGN KEY ("service_record_id") REFERENCES "service_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "service_records" ADD CONSTRAINT "service_records_cost_check" CHECK ("cost" >= 0);
