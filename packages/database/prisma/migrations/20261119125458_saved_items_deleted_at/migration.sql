-- AlterTable
ALTER TABLE "saved_items" ADD COLUMN     "deleted_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "saved_items_user_id_updated_at_idx" ON "saved_items"("user_id", "updated_at");
