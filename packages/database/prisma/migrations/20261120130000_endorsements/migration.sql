-- CreateTable
CREATE TABLE "endorsements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "proposal_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "endorsements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "endorsements_proposal_id_idx" ON "endorsements"("proposal_id");

-- CreateIndex
CREATE UNIQUE INDEX "endorsements_user_id_proposal_id_key" ON "endorsements"("user_id", "proposal_id");

-- AddForeignKey
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Exatamente um alvo por apoio (hoje só propostas; novos alvos entram nesta lista).
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_one_target_check"
  CHECK (num_nonnulls("proposal_id") = 1);

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "endorsements" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "endorsements" FROM anon, authenticated;
  END IF;
END $$;
