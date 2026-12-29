-- Filiados e simpatizantes por organização (ADR-019, entrega 3B.6a): o consentimento passa a
-- ser de uma organização (o de uma não autoriza nada noutra) e os filiados dos partidos
-- guardam quando declararam ser cidadãos cabo-verdianos com 18 anos ou mais (art. 13.º da
-- Lei n.º 102/V/99).

-- AlterTable
ALTER TABLE "consents" ADD COLUMN     "organization_id" UUID;

-- AlterTable
ALTER TABLE "organization_members" ADD COLUMN     "party_declaration_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "consents_user_id_type_organization_id_idx" ON "consents"("user_id", "type", "organization_id");

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- As adesões de antes da Fase 3B são todas do movimento (a organização n.º 1).
UPDATE "consents" SET "organization_id" = '00000000-0000-4000-9000-000000000001'
WHERE "type" = 'membership' AND "organization_id" IS NULL;

-- Nos partidos, nenhum filiado sem a declaração (o tipo vem da organização, por trigger).
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_party_declaration"
  CHECK ("org_kind" <> 'party' OR "kind" <> 'member' OR "party_declaration_at" IS NOT NULL);
