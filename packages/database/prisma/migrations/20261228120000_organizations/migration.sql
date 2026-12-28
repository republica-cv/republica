-- Organizações (ADR-019, entrega 3B.1): partidos e associações com bases na plataforma.
-- A REPÚBLICA passa a ser a organização n.º 1: todo o conteúdo e todas as adesões atuais
-- passam para ela. Só acrescenta (as rotas atuais continuam a funcionar).

-- CreateEnum
CREATE TYPE "organization_kind" AS ENUM ('party', 'association');

-- CreateEnum
CREATE TYPE "organization_status" AS ENUM ('requested', 'verified', 'rejected', 'suspended', 'archived');

-- CreateEnum
CREATE TYPE "organization_plan" AS ENUM ('free');

-- CreateEnum
CREATE TYPE "organization_member_kind" AS ENUM ('member', 'supporter');

-- AlterTable
ALTER TABLE "consultations" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "diaspora_communities" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "finance_entries" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "local_chapters" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "polls" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "proposals" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- AlterTable
ALTER TABLE "user_roles" ADD COLUMN     "scope_organization_id" UUID;

-- AlterTable
ALTER TABLE "volunteer_opportunities" ADD COLUMN     "organization_id" UUID NOT NULL DEFAULT '00000000-0000-4000-9000-000000000001';

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "kind" "organization_kind" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "acronym" VARCHAR(20),
    "description" VARCHAR(2000),
    "accent_color" CHAR(7),
    "symbol_key" VARCHAR(300),
    "contact_email" VARCHAR(200),
    "website" VARCHAR(300),
    "status" "organization_status" NOT NULL DEFAULT 'requested',
    "registration_ref" VARCHAR(300),
    "registration_proof_key" VARCHAR(300),
    "plan" "organization_plan" NOT NULL DEFAULT 'free',
    "verified_at" TIMESTAMPTZ(3),
    "verified_by_id" UUID,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "org_kind" "organization_kind" NOT NULL DEFAULT 'association',
    "kind" "organization_member_kind" NOT NULL DEFAULT 'member',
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

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("organization_id","user_id")
);

-- Organização n.º 1: a REPÚBLICA (antes das chaves estrangeiras, que a referem por omissão).
INSERT INTO "organizations" ("id", "slug", "kind", "name", "status", "verified_at", "created_at", "updated_at")
VALUES ('00000000-0000-4000-9000-000000000001', 'republica', 'association', 'REPÚBLICA', 'verified', now(), now(), now());

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE INDEX "organizations_status_kind_name_idx" ON "organizations"("status", "kind", "name");

-- CreateIndex
CREATE INDEX "organization_members_organization_id_status_municipality_id_idx" ON "organization_members"("organization_id", "status", "municipality_id");

-- CreateIndex
CREATE INDEX "organization_members_organization_id_status_requested_at_idx" ON "organization_members"("organization_id", "status", "requested_at");

-- CreateIndex
CREATE INDEX "organization_members_user_id_idx" ON "organization_members"("user_id");

-- CreateIndex
CREATE INDEX "consultations_organization_id_idx" ON "consultations"("organization_id");

-- CreateIndex
CREATE INDEX "diaspora_communities_organization_id_idx" ON "diaspora_communities"("organization_id");

-- CreateIndex
CREATE INDEX "documents_organization_id_idx" ON "documents"("organization_id");

-- CreateIndex
CREATE INDEX "events_organization_id_idx" ON "events"("organization_id");

-- CreateIndex
CREATE INDEX "finance_entries_organization_id_idx" ON "finance_entries"("organization_id");

-- CreateIndex
CREATE INDEX "local_chapters_organization_id_idx" ON "local_chapters"("organization_id");

-- CreateIndex
CREATE INDEX "polls_organization_id_idx" ON "polls"("organization_id");

-- CreateIndex
CREATE INDEX "posts_organization_id_idx" ON "posts"("organization_id");

-- CreateIndex
CREATE INDEX "proposals_organization_id_idx" ON "proposals"("organization_id");

-- CreateIndex
CREATE INDEX "user_roles_scope_organization_id_idx" ON "user_roles"("scope_organization_id");

-- CreateIndex
CREATE INDEX "volunteer_opportunities_organization_id_idx" ON "volunteer_opportunities"("organization_id");

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_scope_organization_id_fkey" FOREIGN KEY ("scope_organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "local_chapters" ADD CONSTRAINT "local_chapters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diaspora_communities" ADD CONSTRAINT "diaspora_communities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "polls" ADD CONSTRAINT "polls_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volunteer_opportunities" ADD CONSTRAINT "volunteer_opportunities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ───────────────────── Regras na BD (além do Prisma) ─────────────────────

-- Coerência das organizações: slug, nome e sigla não vazios, cor #RRGGBB, email genérico
-- com forma de email, verificada com data.
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_text_check"
  CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(btrim("name")) > 0
    AND ("acronym" IS NULL OR length(btrim("acronym")) > 0));
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_accent_color_check"
  CHECK ("accent_color" IS NULL OR "accent_color" ~ '^#[0-9A-F]{6}$');
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_email_check"
  CHECK ("contact_email" IS NULL OR "contact_email" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_verified_check"
  CHECK ("status" IN ('requested', 'rejected') OR "verified_at" IS NOT NULL);

-- O tipo de uma organização não muda (as filiações partidárias dependem dele).
CREATE FUNCTION "organizations_kind_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."kind" <> OLD."kind" THEN
    RAISE EXCEPTION 'organizations.kind não muda depois de criado' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "organizations_kind_immutable" BEFORE UPDATE OF "kind" ON "organizations"
  FOR EACH ROW EXECUTE FUNCTION "organizations_kind_immutable"();

-- org_kind vem sempre da organização (nunca do pedido) e não muda.
CREATE FUNCTION "organization_members_org_kind"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."organization_id" <> OLD."organization_id" THEN
    RAISE EXCEPTION 'organization_members.organization_id não muda' USING ERRCODE = 'check_violation';
  END IF;
  SELECT "kind" INTO NEW."org_kind" FROM "organizations" WHERE "id" = NEW."organization_id";
  RETURN NEW;
END $$;
CREATE TRIGGER "organization_members_org_kind" BEFORE INSERT OR UPDATE ON "organization_members"
  FOR EACH ROW EXECUTE FUNCTION "organization_members_org_kind"();

-- Território: exatamente um (concelho OU diáspora) nos filiados, no máximo um nos
-- simpatizantes; país ISO.
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_territory_check"
  CHECK (
    ("diaspora_country" IS NULL OR "diaspora_country" ~ '^[A-Z]{2}$')
    AND NOT ("municipality_id" IS NOT NULL AND "diaspora_country" IS NOT NULL)
    AND ("kind" = 'supporter' OR "municipality_id" IS NOT NULL OR "diaspora_country" IS NOT NULL)
  );

-- Uma só filiação partidária ativa por pessoa (art. 14.º da Lei n.º 102/V/99). Simpatizante
-- de quantas quiser; filiado em quantas associações quiser.
CREATE UNIQUE INDEX "organization_members_one_party_filiation"
  ON "organization_members" ("user_id")
  WHERE "org_kind" = 'party' AND "kind" = 'member' AND "status" IN ('pending', 'approved');

-- As adesões atuais passam para a REPÚBLICA. `memberships` fica só para consulta até a
-- migração das apps terminar (ADR-019, estratégia de migração).
INSERT INTO "organization_members" (
  "organization_id", "user_id", "org_kind", "kind", "status", "municipality_id",
  "diaspora_country", "requested_at", "decided_at", "decided_by_id", "decision_note",
  "onboarding", "is_demo", "created_at", "updated_at"
)
SELECT
  '00000000-0000-4000-9000-000000000001', m."user_id", 'association', 'member', m."status",
  m."municipality_id", m."diaspora_country", m."requested_at", m."decided_at",
  m."decided_by_id", m."decision_note", m."onboarding", m."is_demo", m."created_at", m."updated_at"
FROM "memberships" m;

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_members" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "organizations", "organization_members" FROM anon, authenticated;
  END IF;
END $$;
