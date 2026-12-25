-- CreateEnum
CREATE TYPE "warranty_type" AS ENUM ('STANDARD', 'EXTENDED');

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "warranty_end" DATE;

-- CreateTable
CREATE TABLE "warranties" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "type" "warranty_type" NOT NULL,
    "provider" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "coverage" TEXT,
    "claim_phone" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warranties_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "warranties_item_id_type_key" ON "warranties"("item_id", "type");

-- CreateIndex
CREATE INDEX "items_vault_id_warranty_end_idx" ON "items"("vault_id", "warranty_end");

-- AddForeignKey
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "warranties" ADD CONSTRAINT "warranties_dates_check" CHECK ("end_date" >= "start_date");
