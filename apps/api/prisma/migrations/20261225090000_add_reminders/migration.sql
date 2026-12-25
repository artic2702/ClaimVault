-- CreateEnum
CREATE TYPE "reminder_email" AS ENUM ('PENDING', 'SENT', 'SKIPPED', 'FAILED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "remind_by_email" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "reminder_days" INTEGER[] DEFAULT ARRAY[30, 7, 1]::INTEGER[];

-- CreateTable
CREATE TABLE "reminder_logs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "warranty_end" DATE NOT NULL,
    "days_before" INTEGER NOT NULL,
    "email" "reminder_email" NOT NULL,
    "emailed_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reminder_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reminder_logs_user_id_created_at_idx" ON "reminder_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "reminder_logs_item_id_idx" ON "reminder_logs"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_logs_user_id_item_id_warranty_end_days_before_key" ON "reminder_logs"("user_id", "item_id", "warranty_end", "days_before");

-- CreateIndex
CREATE INDEX "items_warranty_end_idx" ON "items"("warranty_end");

-- AddForeignKey
ALTER TABLE "reminder_logs" ADD CONSTRAINT "reminder_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_logs" ADD CONSTRAINT "reminder_logs_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "users" ADD CONSTRAINT "users_reminder_days_check" CHECK ("reminder_days" <@ ARRAY[30, 7, 1]);

ALTER TABLE "reminder_logs" ADD CONSTRAINT "reminder_logs_days_before_check" CHECK ("days_before" IN (30, 7, 1));
