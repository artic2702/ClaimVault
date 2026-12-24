-- Items move from belonging to a user to belonging to a vault.
-- Existing users each get a personal vault, and their items move into it.

-- Vaults and members
CREATE TYPE "vault_role" AS ENUM ('OWNER', 'MEMBER');

CREATE TABLE "vaults" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "personal_for_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vaults_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "vault_members" (
    "vault_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "vault_role" NOT NULL DEFAULT 'MEMBER',
    "can_delete" BOOLEAN NOT NULL DEFAULT false,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vault_members_pkey" PRIMARY KEY ("vault_id","user_id")
);

CREATE UNIQUE INDEX "vaults_personal_for_user_id_key" ON "vaults"("personal_for_user_id");
CREATE INDEX "vault_members_user_id_idx" ON "vault_members"("user_id");

ALTER TABLE "vaults" ADD CONSTRAINT "vaults_personal_for_user_id_fkey" FOREIGN KEY ("personal_for_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vault_members" ADD CONSTRAINT "vault_members_vault_id_fkey" FOREIGN KEY ("vault_id") REFERENCES "vaults"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vault_members" ADD CONSTRAINT "vault_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One personal vault per existing user
INSERT INTO "vaults" ("id", "name", "personal_for_user_id", "updated_at")
SELECT gen_random_uuid()::text, 'Personal', "id", CURRENT_TIMESTAMP FROM "users";

INSERT INTO "vault_members" ("vault_id", "user_id", "role", "can_delete")
SELECT "id", "personal_for_user_id", 'OWNER', true FROM "vaults";

-- Move items into their owner's personal vault
ALTER TABLE "items" ADD COLUMN "vault_id" TEXT;
UPDATE "items" SET "vault_id" = "vaults"."id"
FROM "vaults" WHERE "vaults"."personal_for_user_id" = "items"."user_id";
ALTER TABLE "items" ALTER COLUMN "vault_id" SET NOT NULL;

-- user_id used to decide access. It now only records who added the item.
ALTER TABLE "items" DROP CONSTRAINT "items_user_id_fkey";
DROP INDEX "items_user_id_created_at_idx";
ALTER TABLE "items" RENAME COLUMN "user_id" TO "created_by_id";
ALTER TABLE "items" ALTER COLUMN "created_by_id" DROP NOT NULL;

CREATE INDEX "items_vault_id_created_at_idx" ON "items"("vault_id", "created_at");
ALTER TABLE "items" ADD CONSTRAINT "items_vault_id_fkey" FOREIGN KEY ("vault_id") REFERENCES "vaults"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Only name, category and purchase date are required
ALTER TABLE "items" ALTER COLUMN "brand" DROP NOT NULL;
ALTER TABLE "items" ALTER COLUMN "price" DROP NOT NULL;

-- Categories: add WASHER and KITCHEN, turn APPLIANCE into OTHER
CREATE TYPE "item_category_new" AS ENUM ('PHONE', 'LAPTOP', 'AC', 'FRIDGE', 'TV', 'WASHER', 'KITCHEN', 'OTHER');
ALTER TABLE "items" ALTER COLUMN "category" TYPE "item_category_new"
USING (CASE WHEN "category"::text = 'APPLIANCE' THEN 'OTHER' ELSE "category"::text END::"item_category_new");
DROP TYPE "item_category";
ALTER TYPE "item_category_new" RENAME TO "item_category";
