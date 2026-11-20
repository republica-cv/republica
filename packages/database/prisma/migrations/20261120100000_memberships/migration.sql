-- CreateEnum
CREATE TYPE "membership_status" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- CreateTable
CREATE TABLE "memberships" (
    "user_id" UUID NOT NULL,
    "status" "membership_status" NOT NULL DEFAULT 'pending',
    "municipality_id" UUID,
    "diaspora_country" CHAR(2),
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),
    "decided_by_id" UUID,
    "decision_note" VARCHAR(500),
    "onboarding" JSONB NOT NULL DEFAULT '{}',
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "memberships_status_municipality_id_idx" ON "memberships"("status", "municipality_id");

-- CreateIndex
CREATE INDEX "memberships_status_requested_at_idx" ON "memberships"("status", "requested_at");

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Concelho em Cabo Verde OU país da diáspora (exatamente um), país em ISO 3166-1 alfa-2.
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_territory_check"
  CHECK (("municipality_id" IS NULL) <> ("diaspora_country" IS NULL));
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_diaspora_country_check"
  CHECK ("diaspora_country" IS NULL OR "diaspora_country" ~ '^[A-Z]{2}$');

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "memberships" FROM anon, authenticated;
  END IF;
END $$;
