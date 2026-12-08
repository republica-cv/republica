-- CreateEnum
CREATE TYPE "indicator_theme" AS ENUM ('population', 'employment', 'unemployment', 'inflation', 'debt', 'budget', 'education', 'health', 'housing', 'energy', 'water', 'agriculture', 'fisheries', 'tourism', 'productivity', 'environment');

-- CreateEnum
CREATE TYPE "indicator_frequency" AS ENUM ('year', 'quarter', 'month');

-- CreateEnum
CREATE TYPE "indicator_status" AS ENUM ('draft', 'published', 'archived');

-- CreateTable
CREATE TABLE "indicators" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "theme" "indicator_theme" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(2000),
    "unit" VARCHAR(40) NOT NULL,
    "decimals" SMALLINT NOT NULL DEFAULT 1,
    "frequency" "indicator_frequency" NOT NULL DEFAULT 'year',
    "source_name" VARCHAR(200) NOT NULL,
    "source_url" VARCHAR(500) NOT NULL,
    "methodology" VARCHAR(4000) NOT NULL,
    "status" "indicator_status" NOT NULL DEFAULT 'draft',
    "author_id" UUID,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "indicators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicator_values" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "indicator_id" UUID NOT NULL,
    "period_start" DATE NOT NULL,
    "value" DECIMAL(20,6) NOT NULL,
    "note" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "indicator_values_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "indicators_slug_key" ON "indicators"("slug");

-- CreateIndex
CREATE INDEX "indicators_status_theme_idx" ON "indicators"("status", "theme");

-- CreateIndex
CREATE INDEX "indicators_author_id_idx" ON "indicators"("author_id");

-- CreateIndex
CREATE UNIQUE INDEX "indicator_values_indicator_id_period_start_key" ON "indicator_values"("indicator_id", "period_start");

-- AddForeignKey
ALTER TABLE "indicators" ADD CONSTRAINT "indicators_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "indicator_values" ADD CONSTRAINT "indicator_values_indicator_id_fkey" FOREIGN KEY ("indicator_id") REFERENCES "indicators"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Nunca números sem fonte (especificação §18): título, unidade, fonte (https) e
-- metodologia nunca vazios; casas decimais de 0 a 6; cada valor começa no dia 1 do mês.
ALTER TABLE "indicators" ADD CONSTRAINT "indicators_text_check"
  CHECK (length(btrim("title")) > 0 AND length(btrim("unit")) > 0
    AND length(btrim("source_name")) > 0 AND length(btrim("methodology")) > 0);
ALTER TABLE "indicators" ADD CONSTRAINT "indicators_source_url_check"
  CHECK ("source_url" LIKE 'https://_%');
ALTER TABLE "indicators" ADD CONSTRAINT "indicators_decimals_check"
  CHECK ("decimals" BETWEEN 0 AND 6);
ALTER TABLE "indicator_values" ADD CONSTRAINT "indicator_values_period_check"
  CHECK (extract(day FROM "period_start") = 1);

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "indicators" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "indicator_values" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "indicators", "indicator_values" FROM anon, authenticated;
  END IF;
END $$;
