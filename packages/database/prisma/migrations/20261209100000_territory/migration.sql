-- CreateEnum
CREATE TYPE "territory_unit_status" AS ENUM ('draft', 'published', 'archived');

-- AlterTable
ALTER TABLE "local_chapters" ADD COLUMN     "created_by_id" UUID,
ADD COLUMN     "email" VARCHAR(200),
ADD COLUMN     "functions" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "published_at" TIMESTAMPTZ(3),
ADD COLUMN     "status" "territory_unit_status" NOT NULL DEFAULT 'draft',
ALTER COLUMN "description" SET DATA TYPE VARCHAR(2000);

-- CreateTable
CREATE TABLE "diaspora_communities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "country" CHAR(2) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000),
    "email" VARCHAR(200),
    "functions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "territory_unit_status" NOT NULL DEFAULT 'draft',
    "created_by_id" UUID,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "diaspora_communities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "diaspora_communities_slug_key" ON "diaspora_communities"("slug");

-- CreateIndex
CREATE INDEX "diaspora_communities_country_status_idx" ON "diaspora_communities"("country", "status");

-- CreateIndex
CREATE INDEX "diaspora_communities_created_by_id_idx" ON "diaspora_communities"("created_by_id");

-- CreateIndex
CREATE INDEX "local_chapters_status_idx" ON "local_chapters"("status");

-- CreateIndex
CREATE INDEX "local_chapters_created_by_id_idx" ON "local_chapters"("created_by_id");

-- AddForeignKey
ALTER TABLE "local_chapters" ADD CONSTRAINT "local_chapters_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diaspora_communities" ADD CONSTRAINT "diaspora_communities_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Coerência: nome não vazio, até 10 funções (sem nomes de pessoas), email com forma de
-- email (genérico do núcleo ou da comunidade), publicado com data, país ISO.
ALTER TABLE "local_chapters" ADD CONSTRAINT "local_chapters_text_check"
  CHECK (length(btrim("name")) > 0 AND cardinality("functions") <= 10);
ALTER TABLE "local_chapters" ADD CONSTRAINT "local_chapters_email_check"
  CHECK ("email" IS NULL OR "email" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');
ALTER TABLE "local_chapters" ADD CONSTRAINT "local_chapters_published_check"
  CHECK ("status" = 'draft' OR "published_at" IS NOT NULL);
ALTER TABLE "diaspora_communities" ADD CONSTRAINT "diaspora_communities_text_check"
  CHECK (length(btrim("name")) > 0 AND cardinality("functions") <= 10 AND "country" ~ '^[A-Z]{2}$');
ALTER TABLE "diaspora_communities" ADD CONSTRAINT "diaspora_communities_email_check"
  CHECK ("email" IS NULL OR "email" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');
ALTER TABLE "diaspora_communities" ADD CONSTRAINT "diaspora_communities_published_check"
  CHECK ("status" = 'draft' OR "published_at" IS NOT NULL);

-- Como todas as tabelas: só a API lhe acede (docs/security.md).
ALTER TABLE "diaspora_communities" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "diaspora_communities" FROM anon, authenticated;
  END IF;
END $$;
