-- AlterTable
ALTER TABLE "vaults" ADD COLUMN     "invite_code" TEXT,
ADD COLUMN     "invite_expires_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "vaults_invite_code_key" ON "vaults"("invite_code");
