-- CreateEnum
CREATE TYPE "finance_kind" AS ENUM ('revenue', 'expense', 'donation', 'contract');

-- CreateEnum
CREATE TYPE "finance_category" AS ENUM ('membership_fees', 'public_funding', 'events', 'sales', 'communication', 'travel', 'staff', 'rent', 'services', 'equipment', 'other');

-- CreateEnum
CREATE TYPE "finance_counterparty" AS ENUM ('organization', 'person');

-- CreateEnum
CREATE TYPE "finance_status" AS ENUM ('pending', 'published', 'voided');

-- CreateTable
CREATE TABLE "finance_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" "finance_kind" NOT NULL,
    "category" "finance_category",
    "occurred_on" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'CVE',
    "counterparty_kind" "finance_counterparty",
    "counterparty_name" VARCHAR(200),
    "description" VARCHAR(1000) NOT NULL,
    "document_id" UUID,
    "status" "finance_status" NOT NULL DEFAULT 'pending',
    "prepared_by_id" UUID,
    "confirmed_by_id" UUID,
    "confirmed_at" TIMESTAMPTZ(3),
    "voided_by_id" UUID,
    "voided_at" TIMESTAMPTZ(3),
    "void_reason" VARCHAR(500),
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "finance_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "finance_entries_status_occurred_on_idx" ON "finance_entries"("status", "occurred_on");

-- CreateIndex
CREATE INDEX "finance_entries_kind_status_occurred_on_idx" ON "finance_entries"("kind", "status", "occurred_on");

-- CreateIndex
CREATE INDEX "finance_entries_document_id_idx" ON "finance_entries"("document_id");

-- CreateIndex
CREATE INDEX "finance_entries_prepared_by_id_idx" ON "finance_entries"("prepared_by_id");

-- CreateIndex
CREATE INDEX "finance_entries_confirmed_by_id_idx" ON "finance_entries"("confirmed_by_id");

-- CreateIndex
CREATE INDEX "finance_entries_voided_by_id_idx" ON "finance_entries"("voided_by_id");

-- AddForeignKey
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_prepared_by_id_fkey" FOREIGN KEY ("prepared_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_confirmed_by_id_fkey" FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Coerência (docs/api.md, Transparência): valor positivo em CVE, descrição não vazia;
-- doações sem nome nem categoria; pessoas singulares nunca com nome; organizações com
-- nome (salvo nas doações).
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_amount_check" CHECK ("amount" > 0);
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_currency_check" CHECK ("currency" = 'CVE');
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_description_check"
  CHECK (length(btrim("description")) > 0);
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_donation_check"
  CHECK ("kind" <> 'donation' OR ("counterparty_kind" IS NOT NULL AND "counterparty_name" IS NULL AND "category" IS NULL));
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_category_check"
  CHECK ("kind" = 'donation' OR "category" IS NOT NULL);
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_counterparty_check"
  CHECK (
    ("counterparty_kind" IS NULL AND "counterparty_name" IS NULL)
    OR ("counterparty_kind" = 'person' AND "counterparty_name" IS NULL)
    OR ("counterparty_kind" = 'organization' AND ("kind" = 'donation' OR length(btrim("counterparty_name")) > 0))
  );

-- Quatro olhos: só fica público confirmado, e quem confirma não é quem preparou.
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_confirmed_check"
  CHECK ("status" = 'pending' OR "confirmed_at" IS NOT NULL);
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_four_eyes_check"
  CHECK ("confirmed_by_id" IS NULL OR "prepared_by_id" IS NULL OR "confirmed_by_id" <> "prepared_by_id");
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_void_check"
  CHECK ("status" <> 'voided' OR ("voided_at" IS NOT NULL AND length(btrim("void_reason")) > 0));

-- Como todas as tabelas: só a API lhe acede (docs/security.md).
ALTER TABLE "finance_entries" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "finance_entries" FROM anon, authenticated;
  END IF;
END $$;
