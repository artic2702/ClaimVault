-- CreateEnum
CREATE TYPE "photo_type" AS ENUM ('RECEIPT', 'WARRANTY_CARD', 'PRODUCT', 'OTHER');

-- CreateTable
CREATE TABLE "item_photos" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "uploaded_by_id" TEXT,
    "type" "photo_type" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "uploaded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "item_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deleted_files" (
    "storage_key" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deleted_files_pkey" PRIMARY KEY ("storage_key")
);

-- CreateIndex
CREATE UNIQUE INDEX "item_photos_storage_key_key" ON "item_photos"("storage_key");

-- CreateIndex
CREATE INDEX "item_photos_item_id_created_at_idx" ON "item_photos"("item_id", "created_at");

-- AddForeignKey
ALTER TABLE "item_photos" ADD CONSTRAINT "item_photos_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_photos" ADD CONSTRAINT "item_photos_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Remember the file of every deleted photo, however it was deleted. Cascades
-- from items, vaults and users also fire this. FileCleanupService does the rest.
CREATE FUNCTION remember_deleted_file() RETURNS trigger AS $$
BEGIN
  INSERT INTO deleted_files (storage_key, deleted_at)
  VALUES (OLD.storage_key, now() AT TIME ZONE 'UTC')
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER item_photos_remember_deleted_file
AFTER DELETE ON "item_photos"
FOR EACH ROW EXECUTE FUNCTION remember_deleted_file();
